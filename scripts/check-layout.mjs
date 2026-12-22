// Opens every page at many window sizes and fails if anything looks broken:
// cut-off or overlapping text, content off the shared page edge, sideways
// scrolling, unreadably small text, images that don't load, script errors.
//
//   npm run check:layout                  builds the site, checks the build
//   npm run check:layout -- http://...    checks a server that is already up
//
// Uses the Chrome installed on this computer. Zooming out in a browser is the
// same as a bigger window (67% on a 1536px screen is 2293px wide), so the big
// sizes below cover zoom as well.
import { chromium } from "playwright-core";
import { build, preview } from "vite";

const PAGES = ["index.html", "about.html", "playground.html"];
const SIZES = [
  [320, 640], [360, 740], [390, 844], [430, 932], // phones
  [600, 900], [768, 1024], [820, 1180], [900, 700], [1024, 768], // tablets, half screens
  [1025, 700], [1100, 700], [1280, 720], [1440, 800], [1440, 900], [1536, 780], // laptops
  [1800, 1000], [1920, 1080], [2293, 1120], [2560, 1300], [2560, 1080], [3072, 1560], [3840, 2160], // big or zoomed out
];

// Visitors can set a larger text size in their browser (16 is the default)
const LARGE_TEXT = 24;
const LARGE_TEXT_SIZES = [[390, 844], [768, 1024], [1025, 700], [1440, 900], [2293, 1120]];

// Runs inside the page. Returns a list of problems.
function inspect({ afterDrag }) {
  const problems = [];
  const name = (el) => {
    const text = el.textContent.trim().replace(/\s+/g, " ").slice(0, 40);
    const cls = typeof el.className === "string" && el.className ? "." + el.className.split(" ")[0] : el.tagName.toLowerCase();
    return `${cls} "${text}"`;
  };

  const over = document.documentElement.scrollWidth - innerWidth;
  if (over > 0) problems.push(`page scrolls sideways by ${over}px`);

  // Everything that directly holds visible text
  const textEls = [...document.querySelectorAll("body *")].filter((el) => {
    if (el.closest("svg, script, style, noscript")) return false;
    if (![...el.childNodes].some((n) => n.nodeType === 3 && n.data.trim())) return false;
    return el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  });

  const lineBoxes = new Map();
  for (const el of textEls) {
    const size = parseFloat(getComputedStyle(el).fontSize);
    if (size < 11) problems.push(`${name(el)} is only ${size.toFixed(1)}px`);

    const range = document.createRange();
    const rects = [];
    for (const n of el.childNodes) {
      if (n.nodeType !== 3 || !n.data.trim()) continue;
      range.selectNodeContents(n);
      rects.push(...[...range.getClientRects()].filter((r) => r.width > 1));
    }
    lineBoxes.set(el, rects);

    // Text must be fully inside every box that clips it. The photo strip runs
    // off both sides of the screen on purpose, so only its top and bottom count.
    for (let box = el; box && box !== document.body; box = box.parentElement) {
      const cs = getComputedStyle(box);
      const b = box.getBoundingClientRect();
      const clipsX = cs.overflowX !== "visible" && !el.closest(".gallery-canvas");
      const clipsY = cs.overflowY !== "visible";
      for (const r of rects) {
        // a line box is taller than its letters, so allow the spare leading
        const slack = r.height * 0.2;
        if (clipsY && (r.top < b.top - slack || r.bottom > b.bottom + slack)) problems.push(`${name(el)} is cut off at the top or bottom by ${name(box).split(" ")[0]}`);
        if (clipsX && (r.left < b.left - 2 || r.right > b.right + 2)) problems.push(`${name(el)} is cut off at the side by ${name(box).split(" ")[0]}`);
      }
      if (cs.position === "fixed") break;
    }
    if (!el.closest(".gallery-canvas")) {
      for (const r of rects) if (r.left < -1 || r.right > innerWidth + 1) problems.push(`${name(el)} runs off the screen`);
    }
  }

  // No two pieces of text on top of each other (the fixed header floats on purpose)
  const all = [...lineBoxes].filter(([el]) => !el.closest(".site-header, .cursor-tooltip"));
  for (let i = 0; i < all.length; i++) {
    for (let j = i + 1; j < all.length; j++) {
      const [a, ra] = all[i], [b, rb] = all[j];
      if (a.contains(b) || b.contains(a)) continue;
      const hit = ra.some((p) => rb.some((q) =>
        Math.min(p.right, q.right) - Math.max(p.left, q.left) > 2 &&
        Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > Math.min(p.height, q.height) * 0.35));
      if (hit) problems.push(`${name(a)} overlaps ${name(b)}`);
    }
  }

  // Gallery: every photo and its caption inside the strip, nothing painted over
  const canvas = document.querySelector(".gallery-canvas");
  if (canvas) {
    const c = canvas.getBoundingClientRect();
    const cards = [...canvas.querySelectorAll(".gallery-card")];
    if (!cards.length) problems.push("gallery has no photos");
    for (const card of cards) {
      const r = card.getBoundingClientRect();
      if (r.top < c.top - 1 || r.bottom > c.bottom + 1) problems.push(`gallery card "${card.textContent}" sticks out of the gallery`);
    }
    for (const pseudo of ["::before", "::after"]) {
      const p = getComputedStyle(canvas, pseudo);
      if (p.content !== "none" && p.content !== "normal") problems.push(`gallery has a ${pseudo} layer painted over its photos`);
    }
    const foot = document.querySelector(".site-footer").getBoundingClientRect();
    if (c.bottom > foot.top) problems.push("gallery runs into the footer");
  }
  if (afterDrag) return [...new Set(problems)];

  // One left edge for everything (the home hero text is centred on purpose)
  const edges = [".site-name", "#projectsHeading", ".bento-card", ".about-hero-title", ".gallery-section h2", ".footer-heading"]
    .map((q) => [q, document.querySelector(q)?.getBoundingClientRect().left])
    .filter(([, x]) => x !== undefined);
  for (const [q, x] of edges) if (Math.abs(x - edges[0][1]) > 1) problems.push(`${q} starts at ${x.toFixed(1)}px, the header at ${edges[0][1].toFixed(1)}px`);

  // Footer rhythm: content to footer matches links row to copyright line, and
  // the space above the heading matches the space below the copyright line
  const box = (q) => document.querySelector(q).getBoundingClientRect();
  const footer = box(".site-footer");
  const contentEnd = Math.max(...[...document.querySelectorAll(".bento-card, .gallery-canvas, .trail-controls")].map((el) => el.getBoundingClientRect().bottom));
  // Above the footer is --footer-gap; inside it, links row to copyright is the tighter --space-5
  const space = (v) => { const d = document.body.appendChild(document.createElement("div")); d.style.height = `var(${v})`; const h = d.getBoundingClientRect().height; d.remove(); return h; };
  const gaps = [[footer.top - contentEnd, space("--footer-gap")], [box(".footer-subtext").top - box(".footer-top").bottom, space("--space-5")]];
  if (gaps.some(([got, want]) => Math.abs(got - want) > 12)) problems.push(`footer gaps off: ${gaps.map(([g, w]) => `${Math.round(g)} (want ${Math.round(w)})`).join(", ")}px`);
  const pads = [box(".footer-top").top - footer.top, footer.bottom - box(".footer-subtext").bottom];
  if (Math.abs(pads[0] - pads[1]) > 12) problems.push(`uneven footer padding, top and bottom: ${pads.map(Math.round).join(", ")}px`);

  // ... and nothing in the header or footer past the matching right edge
  const rightEdge = document.documentElement.clientWidth - edges[0][1];
  for (const el of document.querySelectorAll(".site-nav-link, .footer-nav a, .footer-email-btn")) {
    const range = document.createRange();
    range.selectNodeContents(el);
    const right = el.matches("button") ? el.getBoundingClientRect().right : range.getBoundingClientRect().right;
    if (right > rightEdge + 1) problems.push(`${name(el)} ends ${Math.round(right - rightEdge)}px past the right page edge`);
  }

  // The scroll hint is only useful whole, on the first screen, clear of the list
  const hint = document.querySelector(".scroll-indicator")?.getBoundingClientRect();
  if (hint?.height) {
    if (hint.bottom + scrollY > innerHeight) problems.push("scroll hint falls below the first screen");
    if (hint.top - box(".hero-bullets").bottom < 16) problems.push("scroll hint crowds the list above it");
  }

  for (const img of document.images) if (img.getAttribute("src") && img.complete && !img.naturalWidth) problems.push(`image failed to load: ${img.src}`);

  return [...new Set(problems)];
}

let base = process.argv[2];
let server;
if (!base) {
  await build({ logLevel: "warn" });
  server = await preview({ preview: { port: 4199, open: false }, logLevel: "warn" });
  base = server.resolvedUrls.local[0];
}
base = base.replace(/\/$/, "");

const browser = await chromium.launch({ channel: "chrome" });
const largeTextBrowser = await chromium.launch({ channel: "chrome", args: [`--blink-settings=defaultFontSize=${LARGE_TEXT}`] });
const RUNS = [
  ...SIZES.map((size) => ({ size, from: browser, note: "" })),
  ...LARGE_TEXT_SIZES.map((size) => ({ size, from: largeTextBrowser, note: " large text" })),
];
let failures = 0;
for (const page of PAGES) {
  for (const { size: [width, height], from, note } of RUNS) {
    const touch = width <= 1024;
    const context = await from.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch });
    const tab = await context.newPage();
    const problems = [];
    tab.on("pageerror", (e) => problems.push(`script error: ${e.message}`));
    await tab.goto(`${base}/${page}`);
    await tab.evaluate(() => document.fonts.ready);
    const gallery = tab.locator(".gallery-canvas");
    if (await tab.locator("#about-gallery-root").count()) {
      await tab.locator("#about-gallery-root").scrollIntoViewIfNeeded();
      await gallery.locator(".gallery-card").first().waitFor({ state: "attached" });
    }
    await tab.waitForTimeout(page === "index.html" ? 3000 : 700); // the headline fades in
    problems.push(...(await tab.evaluate(inspect, { afterDrag: false })));

    if (await gallery.count()) {
      // Drag it about, up and down included, and look again
      for (const [dx, dy] of [[-260, -180], [180, 220]]) {
        await gallery.evaluate((el) => window.scrollTo({ top: el.getBoundingClientRect().top + scrollY - 80, behavior: "instant" }));
        const x = width / 2, y = height / 2;
        await tab.mouse.move(x, y);
        await tab.mouse.down();
        await tab.mouse.move(x + dx / 2, y + dy / 2, { steps: 6 });
        await tab.mouse.move(x + dx, y + dy, { steps: 6 });
        await tab.mouse.up();
        await tab.waitForTimeout(500);
        problems.push(...(await tab.evaluate(inspect, { afterDrag: true })).map((p) => `after a drag: ${p}`));
      }

      // Open a photo: it must be bigger than its card and whole, caption included
      const card = await tab.evaluate(() => {
        const boxes = [...document.querySelectorAll(".gallery-card-frame")].map((el) => el.getBoundingClientRect());
        const inner = (r) => ({ x: (Math.max(r.left, 0) + Math.min(r.right, innerWidth)) / 2, y: (Math.max(r.top, 90) + Math.min(r.bottom, innerHeight)) / 2, width: r.width });
        return inner(boxes.filter((r) => r.right > 60 && r.left < innerWidth - 60 && r.bottom > 160 && r.top < innerHeight - 60)[0]);
      });
      await tab.mouse.click(card.x, card.y);
      await tab.waitForTimeout(900);
      problems.push(...(await tab.evaluate((cardWidth) => {
        const photo = document.querySelector(".gallery-lightbox-slide-main img")?.getBoundingClientRect();
        if (!photo) return ["clicking a photo does not open the viewer"];
        const caption = document.querySelector(".gallery-lightbox-caption").getBoundingClientRect();
        const found = [];
        if (photo.width <= cardWidth && innerHeight > 600) found.push(`viewer photo (${Math.round(photo.width)}px) is no bigger than its card (${Math.round(cardWidth)}px)`);
        if (photo.top < 0 || photo.left < 0 || photo.right > innerWidth || caption.bottom > innerHeight) found.push("viewer photo or caption runs off the screen");
        return found;
      }, card.width)));
    }
    await context.close();
    failures += problems.length;
    console.log(`${problems.length ? "FAIL" : "ok  "} ${page} ${width}x${height}${note}`);
    for (const p of problems) console.log(`       ${p}`);
  }
}
await browser.close();
await largeTextBrowser.close();
await server?.close();
console.log(failures ? `\n${failures} problem${failures === 1 ? "" : "s"}` : `\nAll ${PAGES.length * RUNS.length} page and size combinations pass`);
process.exit(failures ? 1 : 0);
