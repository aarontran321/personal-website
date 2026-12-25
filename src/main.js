import { Stage, ROOMS } from "./scene/stage.js";
import { Spring, clamp, damp } from "./scene/physics.js";
import { PROJECTS } from "./data.js";
import * as sound from "./sound.js";
import { inject } from "@vercel/analytics";

const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];
const root = document.documentElement, calm = matchMedia("(prefers-reduced-motion: reduce)").matches, ids = PROJECTS.map((p) => p.id);
const EMAIL = "aaron99tran@gmail.com";

/* ---------- words ---------- */
$("#work").innerHTML = PROJECTS.map((p) => `<article id="p-${p.id}"><h2>${p.name}</h2><p class="what">${p.what}</p><p class="line">${p.line}</p><p class="links">${p.links.map(([t, u]) => `<a href="${u}">${t === "code" ? "Code" : "Visit"}</a>`).join("")}</p></article>`).join("");
$("#index").innerHTML = `<b></b>` + PROJECTS.map((p) => `<a href="#${p.id}" aria-label="${p.name}">${p.name}</a>`).join("");
const home = $("#home"), cards = $$("#work article"), marks = $$("#index a"), knot = $("#index b");
$$(".lead, dt, dd, .social > *").forEach((el, i) => { el.classList.add("rise"); el.style.setProperty("--n", i); });
$$('a[href^="http"], a[href$=".pdf"]').forEach((a) => { a.target = "_blank"; a.rel = "noopener"; });
const say = (t) => { $("#say").textContent = t; };

/* ---------- the room (the lettering is drawn onto the pieces, so it has to be loaded first) ---------- */
await Promise.all(['16px "Gasoek One"', '16px "Stick"', '600 16px "Rethink Sans"'].map((f) => document.fonts.load(f, "WORK 8").catch(() => {})));
let stage = null;
try { stage = new Stage($("#room"), { calm }); } catch (e) { console.warn("No WebGL, so the page stays words only.", e); root.classList.add("flat"); }
const m = stage?.mobile;

/* ---------- words that hang: a flick of the pointer sets them swinging from their nail ---------- */
const hung = $$("[data-focus]:not(button), .tab, .plates i").map((el) => ({ el, s: new Spring(0, 150, 7.5), plate: el.parentElement.className === "plates" }));
let vx = 0, vy = 0, lx = 0, ly = 0, lt = 0;
for (const h of hung) h.el.addEventListener("pointerenter", () => { if (!calm) h.s.v += clamp(vx * 0.12, -170, 170) || 60; });

/* ---------- views ---------- */
let view = "home", index = 0, scroll = 0, still = 0;
const shown = (on) => { home.classList.toggle("in", on); home.classList.toggle("out", !on); };
function go(id, instant = calm) {
  const work = id === "work" || ids.includes(id), i = Math.max(0, ids.indexOf(id));
  if (work && view === "work") { travel(i); return; }
  if ((work ? "work" : "home") === view && !instant) return;
  view = work ? "work" : "home"; root.dataset.view = view; focus(null); scrollTo({ top: 0, behavior: instant ? "auto" : "smooth" });
  if (work) { index = i; scroll = i * (m?.cell.period || 1); if (stage) { stage.scroll = scroll; stage.workLayout(); scroll = stage.scroll = i * m.cell.period; } mark(true); }
  home.inert = work; shown(!work); m?.setOpen(work, work ? i : index, instant); say(work ? `Work. ${PROJECTS[i].name}` : "Home");
}
const travel = (i) => { index = clamp(i, 0, ids.length - 1); scroll = index * (m?.cell.period || 1); still = 9; mark(); };
function mark(quiet) {
  marks.forEach((a, i) => { a.classList.toggle("on", i === index); a.toggleAttribute("aria-current", i === index); }); cards.forEach((c, i) => (c.inert = !!stage && i !== index));
  if (!quiet) { sound.tick(); say(PROJECTS[index].name); }
  if (view === "work" && !stage) cards[index].scrollIntoView({ block: "center" });
  if (view === "work") history.replaceState(null, "", `#${ids[index]}`);
}
addEventListener("click", (e) => {
  const a = e.target.closest("a, button"); if (!a) return;
  if (a.dataset.copy) return copy();
  const h = a.getAttribute("href") || ""; if (!h.startsWith("#")) return; e.preventDefault();
  if (a.hasAttribute("data-tab")) return leave(view === "home" ? "work" : "");
  if (a.hasAttribute("data-home")) return leave("");
  if (h === "#" && a.dataset.focus && m) return m.play(m.pieces[a.dataset.focus]);
  leave(h.slice(1));
});
function leave(id) { if (id !== (view === "home" ? "" : ids[index])) history.pushState(null, "", id ? `#${id}` : location.pathname + location.search); go(id); }
addEventListener("popstate", () => go(location.hash.slice(1)));
addEventListener("hashchange", () => go(location.hash.slice(1)));
async function copy() { let ok = true; try { await navigator.clipboard.writeText(EMAIL); } catch { ok = false; } const b = $("[data-copy]"); b.textContent = ok ? "Copied" : EMAIL; label(ok ? "Copied my email" : EMAIL, 1900); say(ok ? "Email address copied" : EMAIL); clearTimeout(copy.t); copy.t = setTimeout(() => (b.textContent = "Email"), 1900); }

/* ---------- light and sound ---------- */
const rooms = Object.keys(ROOMS), NAMES = { day: "Daylight", gold: "Magic hour", night: "Night" };
function room(name) { root.dataset.room = name; stage?.setRoom(name); $("#light").setAttribute("aria-label", `Light: ${NAMES[name]}. Change it`); try { sessionStorage.room = name; } catch {} }
const nextRoom = () => { const n = rooms[(rooms.indexOf(root.dataset.room) + 1) % 3]; room(n); return n; };
$("#light").onclick = () => { sound.lightswitch(); nextRoom(); };
$("#sound").onclick = (e) => { const b = e.currentTarget, v = b.getAttribute("aria-pressed") !== "true"; b.setAttribute("aria-pressed", v); sound.setSound(v); };

/* ---------- pointer ---------- */
const canvas = $("#room"), tip = $("#tip"), text = $("#tip span"), T = { x: 0, y: 0, tx: 0, ty: 0, until: 0 };
const TIPS = { goose: "Honk", bucket: "Open the work", tag: "Turn it over", volleyball: "Volley", koi: "Make some wind", print: "See it" };
const tipFor = (p) => p.name === "tag" && p.api.turned ? "Turn it back" : p.name === "sun" ? { day: "Magic hour", gold: "Night", night: "Daylight" }[root.dataset.room] : p.project && p.name !== "print" ? "Try it" : TIPS[p.name];
function label(t, hold = 0) { if (t) { text.textContent = t; if (!tip.classList.contains("on")) { T.x = T.tx; T.y = T.ty; } } tip.classList.toggle("on", !!t); T.until = hold ? performance.now() + hold : 0; }
let hot = null, down = null;
function focus(name) { m?.focusOn(name); }
function over(p) {
  if (p === hot) return; hot = p; if (m) m.looking = p; canvas.classList.toggle("over", !!p);
  if (p) { if (!calm) m.brush(p, vx, vy); sound.tick(Math.hypot(vx, vy)); }
  if (view === "home") focus(p?.name || null); if (performance.now() > T.until) label(p ? tipFor(p) : null);
  clearTimeout(over.t); if (view === "home" && m.pieces.tag.api.turned && p?.name !== "tag") over.t = setTimeout(() => m.pieces.tag.api.close(), 900);
}
/** the back of the tag is a list: which name is the pointer on? */
const row = (px, py) => { const t = m.pieces.tag; return view === "home" && t.api.turned ? t.api.row(stage.ray(px, py)) : null; };
let name = null;
addEventListener("pointermove", (e) => {
  const dt = Math.max(4, e.timeStamp - lt); if (dt < 90) { vx = vx * 0.5 + ((e.clientX - lx) / dt) * 500; vy = vy * 0.5 + ((e.clientY - ly) / dt) * 500; } else vx = vy = 0; lx = e.clientX; ly = e.clientY; lt = e.timeStamp;
  T.tx = clamp(e.clientX + 16, 8, innerWidth - text.offsetWidth - 10); T.ty = clamp(e.clientY + 20, 8, innerHeight - 44); if (!stage) return;
  const r = canvas.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top; Object.assign(stage.pointer, { x: (px / r.width) * 2 - 1, y: (py / r.height) * 2 - 1, px, py, on: e.pointerType !== "touch" });
  if (down) {
    const dx = e.clientX - down.x, dy = e.clientY - down.y; if (Math.hypot(dx, dy) > 7) down.moved = true;
    if (view === "work") { const u = stage.c.vh / stage.H; scroll = clamp(down.scroll - dx * u * 1.15, -1.2, (ids.length - 1) * m.cell.period + 1.2); still = 0; }
    else if (m.grab) m.grab.at.copy(stage.at(px, py)); return;
  }
  if (e.pointerType === "touch") return; const on = e.target === canvas; over(on ? stage.pick(px, py) : null);
  const n = on && hot?.name === "tag" ? row(px, py) : null; if (n !== name) { name = n; if (n) sound.tick(); label(n ? (n === "Email" ? "Copy my email" : `Open ${n}`) : hot ? tipFor(hot) : null); }
});
canvas.addEventListener("pointerdown", (e) => {
  if (!stage || e.button) return; const r = canvas.getBoundingClientRect(), px = e.clientX - r.left, py = e.clientY - r.top, p = stage.pick(px, py); down = { x: e.clientX, y: e.clientY, p, scroll, t: e.timeStamp }; vx = vy = 0;
  if (view === "home" && p?.bob && e.pointerType !== "touch") { m.hold(p, stage.at(px, py)); } if (p || view === "work") { canvas.setPointerCapture(e.pointerId); canvas.classList.add("grab"); }
});
const up = (e) => {
  if (!down) return; const d = down; down = null; canvas.classList.remove("grab"); m.letGo();
  if (view === "work" && d.moved) { const u = stage.c.vh / stage.H, throwTo = scroll - (vx / 1000) * u * 260; const i = Math.round(throwTo / m.cell.period); travel(clamp(i === index && Math.abs(vx) > 350 ? index - Math.sign(vx) : i, index - 2, index + 2)); return; }
  if (e.type !== "pointerup" || d.moved) return;
  const r = canvas.getBoundingClientRect(), n = row(e.clientX - r.left, e.clientY - r.top);
  if (n) return n === "Email" ? copy() : $$(".social > *").find((a) => a.textContent.trim() === n)?.click();
  if (d.p) press(d.p);
};
canvas.addEventListener("pointerup", up); canvas.addEventListener("pointercancel", up);
function press(p) {
  if (p.name === "print") { const a = $(`#p-${p.project.id} .links a`); return a.click(); }
  if (p.name === "bucket") { label(null); return leave("work"); }
  m.play(p);
  if (p.name === "sun") { const n = nextRoom(); label(NAMES[n], 900); } if (p.name === "tag") label(null);
  if (p.name === "dowey") stage.prints[p.i].tilt.v += 6;
}
document.addEventListener("pointerleave", () => { over(null); if (stage) stage.pointer.on = false; });
$$("[data-focus]").forEach((el) => { const n = el.dataset.focus; for (const [a, b] of [["pointerenter", n], ["focus", n], ["pointerleave", null], ["blur", null]]) el.addEventListener(a, () => view === "home" && focus(b)); });

$(".social").addEventListener("pointerenter", () => view === "home" && focus("tag")); $(".social").addEventListener("pointerleave", () => view === "home" && focus(null));

/* ---------- moving along the wire ---------- */
addEventListener("wheel", (e) => {
  if (view !== "work" || !stage || e.ctrlKey) return; e.preventDefault(); const d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
  scroll = clamp(scroll + d * (e.deltaMode ? 16 : 1) * 0.0125, -0.8, (ids.length - 1) * m.cell.period + 0.8); still = 0;
}, { passive: false });
addEventListener("keydown", (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (view === "work") { const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (d) { e.preventDefault(); travel(index + d); } if (e.key === "Escape") leave(""); }
});

/* ---------- every frame ---------- */
const u = new Spring(0, 260, 22); let before = performance.now();
function frame(now) {
  const dt = clamp((now - before) / 1000, 0, 0.05); before = now;
  for (const h of hung) { if (Math.abs(h.s.v) + Math.abs(h.s.x) < 0.02) continue; h.s.step(dt); h.el.style.transform = `rotate(${(-clamp(h.s.x, -16, 16)).toFixed(2)}deg)`; }
  if (T.until && now > T.until) { T.until = 0; label(hot ? tipFor(hot) : null); }
  T.x = damp(T.x, T.tx, 16, dt); T.y = damp(T.y, T.ty, 16, dt); tip.style.transform = `translate(${T.x}px, ${T.y}px)`;
  if (stage) {
    if (view === "work") {
      const P = m.cell.period; still += dt; const i = clamp(Math.round(scroll / P), 0, ids.length - 1); if (i !== index) { index = i; mark(); }
      if (still > 0.16 && !down) scroll = damp(scroll, index * P, 5, dt);     // it settles on whichever is closest
      stage.scroll = scroll;
    }
    stage.update(dt); if (view === "work") place(dt);
  }
}
function place(dt) {
  const [tx, ty] = stage.work.text, P = m.cell.period, unit = stage.H / stage.c.vh, open = clamp((m.openT - 0.75) / 0.5);
  cards.forEach((c, i) => {
    const off = Math.abs(i * P - stage.c.x) / P, vis = off < 0.95 && open > 0; c.style.visibility = vis ? "visible" : "hidden"; if (!vis) return;
    const x = stage.W / 2 + (i * P + tx - stage.c.x) * unit, y = stage.H / 2 - (ty - stage.c.y) * unit + (1 - open) * 16;
    c.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`; c.style.opacity = open * clamp(1.6 - off * 2.4);
  });
  const a = marks[index]; u.to = a.offsetLeft + (stage.wide ? 5 : 6); u.step(dt); knot.style.transform = `translateX(${u.x.toFixed(1)}px)`;
}
function fit() {
  if (!stage) return; const W = canvas.clientWidth, H = canvas.clientHeight, at = view === "work" ? index : 0; let area = null;
  if (W >= 900) { const r = home.getBoundingClientRect(), x = r.right + W * 0.015; area = { x, y: 0, w: W - x - W * 0.012, h: H }; } else area = { x: 0, y: 58, w: W, h: H * 0.42 + 8 };
  stage.resize(area); root.style.setProperty("--w", stage.wide ? `${Math.round((3.1 * stage.H) / stage.work.vh)}px` : `${W - 44}px`);
  if (view === "work") { scroll = stage.scroll = at * m.cell.period; if (stage.c) stage.c.x = scroll; }
}
addEventListener("resize", fit);
try { if (ROOMS[sessionStorage.room]) room(sessionStorage.room); } catch {}
fit(); go(location.hash.slice(1), true); if (view === "home") requestAnimationFrame(() => setTimeout(() => shown(true), 120));
const loop = (t) => { frame(t); if (!window.__hold) requestAnimationFrame(loop); }; requestAnimationFrame(loop);
if (location.hostname.endsWith("aarontran.net")) inject();
if (import.meta.env.DEV) window.__site = { stage, m, go, frame, press, focus, room };
