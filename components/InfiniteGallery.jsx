import React, { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useMotionValue, useSpring, useTransform } from "framer-motion";

// One repeating "tile" of scattered photos, packed onto a loose 4x3 grid and
// jittered off-axis so it reads as randomly staggered rather than a rigid
// gallery. fx/fy are fractions (0-1) of the tile's own width/height, so the
// layout stays proportional as the tile is resized to the viewport.
//
// `group` clusters 2-4 spatially-adjacent photos (roughly one column each)
// so they share one GROUP_FACTORS entry: photos in the same group always
// move together (never overlap each other), while different groups drift at
// slightly different speeds under cursor parallax for a layered feel. The
// factor spread is kept narrow enough that even the fastest and slowest
// groups never drift far enough to overlap a neighboring photo — see
// GROUP_FACTORS/BASE_PARALLAX below.
// `src` files live in public/images/gallery/ — drop a file in with the
// matching name (jpg/png/etc, just update the extension here if needed) and
// it's picked up automatically, no other wiring required. `title` is derived
// from each file's name.
const GALLERY_ITEMS = [
  { id: "canoe", title: "Canoe", aspect: "vertical", src: "canoe.jpg", fx: 0.105, fy: 0.197, group: "a" },
  { id: "beachwithfriends", title: "Beach With Friends", aspect: "wide", src: "beachwithfriends.jpg", fx: 0.165, fy: 0.52, group: "a" },
  { id: "citynight", title: "City Night", aspect: "vertical", src: "citynight.jpg", fx: 0.145, fy: 0.863, group: "a" },
  { id: "firsthackathon", title: "First Hackathon", aspect: "wide", src: "firsthackathon.jpg", fx: 0.405, fy: 0.147, group: "b" },
  { id: "fishing", title: "Fishing", aspect: "vertical", src: "fishing.jpg", fx: 0.39, fy: 0.46, group: "b" },
  { id: "gamenight", title: "Game Night", aspect: "wide", src: "gamenight.jpg", fx: 0.345, fy: 0.803, group: "b" },
  { id: "movienight", title: "Movie Night", aspect: "vertical", src: "movienight.jpg", fx: 0.615, fy: 0.207, group: "c" },
  { id: "poolparty", title: "Pool Party", aspect: "wide", src: "poolparty.jpg", fx: 0.655, fy: 0.53, group: "c" },
  { id: "pokemonripnight", title: "Pokemon Rip Night", aspect: "vertical", src: "pokemonripnight.jpg", fx: 0.665, fy: 0.853, group: "c" },
  { id: "studentcouncil", title: "Student Council", aspect: "wide", src: "studentcouncil.jpg", fx: 0.895, fy: 0.137, group: "d" },
  { id: "sleephackathon", title: "Hackathon Sleep Situation", aspect: "vertical", src: "sleephackathon.jpg", fx: 0.87, fy: 0.48, group: "d" },
  { id: "firstatcursor", title: "1st @ Cursor Toronto Hackathon", aspect: "wide", src: "firstatcursor.jpg", fx: 0.88, fy: 0.84, group: "d" },
];

// Narrow spread (0.8x-1.35x) so the fastest and slowest groups never drift
// far enough apart to overlap — wide enough to read as distinct depth layers.
const GROUP_FACTORS = { a: 0.8, b: 1.0, c: 1.15, d: 1.35 };

// Sizes bumped ~18% over the previous pass, aspect ratios preserved.
const ASPECT_SIZE = {
  square: { w: 225, h: 225 },
  wide: { w: 270, h: 200 },
  vertical: { w: 200, h: 285 },
};

// Tile sized just enough larger than the viewport to guarantee the 3x3 copy
// grid below always covers it, while staying as small as possible so photos
// read as tightly packed rather than spread across a wide-open field. Grown
// in step with the larger card sizes above so the tighter spacing doesn't
// tip into overcrowding.
// Shrunk ~13% from the previous pass to pull photos closer together — a
// few of the tightest-margin fx values above (fishing/movienight/
// sleephackathon) were nudged outward first so this shrink doesn't reopen
// the overlaps a plain resize would cause between those pairs.
const MIN_TILE_W = 1350;
const MIN_TILE_H = 1090;
const TILE_MULT_W = 0.97;
const TILE_MULT_H = 1.22;
// Upper bound on tile size, set to what TILE_MULT_W/H produce at a 1920x1080
// viewport (the size this was tuned to look right at). Without a cap, wider
// monitors (2560px+) grow the tile — and therefore the empty space between
// photos, since card sizes in ASPECT_SIZE stay fixed px — proportionally
// larger, reading as oddly sparse. Capping it means larger screens simply
// reveal more repeats of the same tightly-packed tile instead of stretching
// it out.
const MAX_TILE_W = 1865;
const MAX_TILE_H = 1320;

// Root font size (px) the card and tile sizes above were tuned at. style.css
// shrinks the root on smaller desktop windows; scaling by the same ratio keeps
// the photos in proportion with the rest of the page.
const DESIGN_ROOT_PX = 18.4;

function getPageScale() {
  return parseFloat(getComputedStyle(document.documentElement).fontSize) / DESIGN_ROOT_PX || 1;
}

// Passive cursor parallax baseline (multiplied per-card by GROUP_FACTORS
// above). Sized so that even the fastest group's max offset stays well
// inside the jitter margins between neighboring photos.
const BASE_PARALLAX = 40;
// Light and stiff: the canvas tracks the cursor/pointer almost immediately
// (snappy, responsive drag) and settles quickly with minimal overshoot.
const PAN_SPRING = { stiffness: 220, damping: 26, mass: 0.5 };
// Stiff enough to settle to 0 quickly when a drag starts (see
// handlePointerDown), so the hand-off to uniform pan motion is fast, while
// still easing smoothly during normal passive hover-follow.
const PARALLAX_SPRING = { stiffness: 60, damping: 24, mass: 1 };

// Scales raw pointer movement before it's applied to the pan target — 1.0
// means a given hand/finger movement covers exactly that much canvas
// distance (doubled from the previous 0.5, i.e. 100% more pan per drag).
const DRAG_SENSITIVITY = 1.0;
// Cap on release velocity (px per ~16ms frame): raised so a real flick can
// carry the canvas noticeably further after release.
const MAX_VELOCITY = 14;
// Per-frame velocity retention for the post-release momentum coast. Raised
// further so letting go produces a longer, more noticeable slide, while
// MAX_VELOCITY above still keeps even a hard flick from going too far.
const FRICTION = 0.93;
const VELOCITY_STOP = 0.05;
const TILE_COPIES = [-1, 0, 1];

// Grace period before the zoom class is removed on pointer-leave. Passive
// parallax keeps nudging cards under the cursor (see BASE_PARALLAX above),
// so a card's edge can cross the cursor several times a second even while
// the user is just holding still near it — without this delay each crossing
// restarts the CSS transition and the zoom never settles (stutters or gets
// stuck mid-animation). Short enough to still feel immediate.
const HOVER_LEAVE_DELAY = 100;

// Below this many px of total travel since pointerdown, a drag still reads
// as a click that should open the lightbox — small enough that an
// intentional click never accidentally pans, large enough to absorb natural
// hand jitter. See dragSuppressRef in InfiniteGallery.
const CLICK_MOVE_THRESHOLD = 5;

// Wraps a value into a range centered on 0, e.g. wrap(x, 1000) stays within
// [-500, 500) — shifting by a whole tile is invisible in a repeating grid,
// so this is applied only to the rendered (post-spring) position, never to
// the raw drag target, otherwise the spring would chase the wrap seam.
function wrap(value, size) {
  const half = size / 2;
  return ((((value + half) % size) + size) % size) - half;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function GalleryCard({ item, index, scale, tileW, tileH, parallaxX, parallaxY }) {
  const size = ASPECT_SIZE[item.aspect];
  const factor = GROUP_FACTORS[item.group];
  const px = useTransform(parallaxX, (v) => v * factor);
  const py = useTransform(parallaxY, (v) => v * factor);

  // Zoom is toggled directly on the DOM node (not via React state) so a
  // burst of enter/leave events near a card's edge never forces a
  // re-render — only the debounce timer itself is state.
  const frameRef = useRef(null);
  const leaveTimer = useRef(null);

  const handlePointerEnter = () => {
    clearTimeout(leaveTimer.current);
    frameRef.current?.classList.add("is-zoomed");
  };

  const handlePointerLeave = () => {
    clearTimeout(leaveTimer.current);
    leaveTimer.current = setTimeout(() => {
      frameRef.current?.classList.remove("is-zoomed");
    }, HOVER_LEAVE_DELAY);
  };

  useEffect(() => () => clearTimeout(leaveTimer.current), []);

  return (
    <motion.figure
      className="gallery-card"
      style={{ left: item.fx * tileW, top: item.fy * tileH, width: size.w * scale, x: px, y: py }}
    >
      <div
        ref={frameRef}
        className="gallery-card-frame"
        style={{ height: size.h * scale }}
        data-gallery-index={index}
        onPointerEnter={handlePointerEnter}
        onPointerLeave={handlePointerLeave}
      >
        <img
          src={`/images/gallery/${item.src}`}
          alt={item.title}
          draggable={false}
          loading="lazy"
        />
      </div>
      <figcaption className="gallery-card-caption">
        <span className="gallery-card-title">{item.title}</span>
      </figcaption>
    </motion.figure>
  );
}

// How far (in px) the peeking prev/next photos sit from dead center, as a
// fraction of the main frame's own width — wide enough that they clear the
// main frame at its peek scale (see PEEK_SCALE) without touching it.
const PEEK_SLOT_RATIO = 0.82;
const PEEK_SCALE = 0.46;
const PEEK_OPACITY = 0.4;
const STAGE_TRANSITION = { duration: 0.46, ease: [0.22, 1, 0.36, 1] };
// Centers a photo on its own transform origin (no wrapper element needed):
// framer-motion builds `generated` from the x/scale motion values below, this
// just prepends the static centering offset ahead of it.
const centerTransform = (_latest, generated) => `translate(-50%, -50%) ${generated}`;

// Wraps an index into [0, length).
function wrapIndex(i, length) {
  return ((i % length) + length) % length;
}

function useViewportSize() {
  const [size, setSize] = useState(() => ({
    w: typeof window !== "undefined" ? window.innerWidth : 1200,
    h: typeof window !== "undefined" ? window.innerHeight : 800,
  }));
  useEffect(() => {
    function onResize() {
      setSize({ w: window.innerWidth, h: window.innerHeight });
    }
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);
  return size;
}

// One photo within the lightbox stage — prev/main/next all render this same
// component so the transform (position + scale + opacity) is the only thing
// that changes as a photo's role changes, which is what makes the role
// change read as one photo smoothly growing/shrinking and sliding into
// place rather than a swap. The image itself is sized intrinsically (capped
// by maxW/maxH, never stretched to fill a fixed box) so there's no
// letterboxing — every photo, whatever its aspect ratio, shows edge to edge
// with nothing but its own drop shadow around it.
function LightboxSlide({ item, role, dir, slot, maxW, maxH, onSelect }) {
  const variants = {
    main: { x: 0, scale: 1, opacity: 1, zIndex: 3 },
    prev: { x: -slot, scale: PEEK_SCALE, opacity: PEEK_OPACITY, zIndex: 2 },
    next: { x: slot, scale: PEEK_SCALE, opacity: PEEK_OPACITY, zIndex: 2 },
    enterRight: { x: slot * 1.9, scale: PEEK_SCALE * 0.85, opacity: 0, zIndex: 1 },
    enterLeft: { x: -slot * 1.9, scale: PEEK_SCALE * 0.85, opacity: 0, zIndex: 1 },
    exitRight: { x: slot * 1.9, scale: PEEK_SCALE * 0.85, opacity: 0, zIndex: 1 },
    exitLeft: { x: -slot * 1.9, scale: PEEK_SCALE * 0.85, opacity: 0, zIndex: 1 },
  };

  return (
    <motion.figure
      className={`gallery-lightbox-slide gallery-lightbox-slide-${role}`}
      variants={variants}
      initial={dir === 1 ? "enterRight" : dir === -1 ? "enterLeft" : false}
      animate={role}
      exit={dir === 1 ? "exitLeft" : "exitRight"}
      transition={STAGE_TRANSITION}
      transformTemplate={centerTransform}
      onClick={(e) => {
        e.stopPropagation();
        if (role !== "main") onSelect();
      }}
    >
      <img
        className="gallery-lightbox-photo"
        src={`/images/gallery/${item.src}`}
        alt={item.title}
        draggable={false}
        style={{ maxWidth: maxW, maxHeight: maxH }}
      />
      <AnimatePresence>
        {role === "main" && (
          <motion.figcaption
            className="gallery-lightbox-caption"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 6 }}
            transition={{ duration: 0.22, delay: 0.14 }}
          >
            <span className="gallery-lightbox-title">{item.title}</span>
          </motion.figcaption>
        )}
      </AnimatePresence>
    </motion.figure>
  );
}

// Swipe thresholds for the draggable track below: a swipe commits to
// navigating once it clears either enough distance or enough speed, so a
// short-but-fast flick and a slow-but-long drag both register naturally.
const SWIPE_OFFSET_THRESHOLD = 70;
const SWIPE_VELOCITY_THRESHOLD = 450;

// Full-screen viewer opened by clicking a card. Modeled on Instagram's story
// viewer: the current photo sits centered and full-size, the previous/next
// photos peek in from either side at reduced scale, and navigating smoothly
// grows/shrinks and slides photos between those roles rather than cutting.
// All three (plus whichever photo is entering/exiting) are mounted at once
// and keyed by photo id — see LightboxSlide — so a photo whose role changes
// keeps its identity across the transition instead of being swapped out.
// The whole slide group also drags as one with the pointer/finger (see
// gallery-lightbox-track below); releasing past either threshold commits to
// onNav, and the role-based slide animation above takes it from there —
// otherwise the track's own drag constraints spring it back to center.
function Lightbox({ items, index, dir, onClose, onNav }) {
  useEffect(() => {
    function handleKeyDown(e) {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowRight") onNav(1);
      else if (e.key === "ArrowLeft") onNav(-1);
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose, onNav]);

  const { w: vw, h: vh } = useViewportSize();
  // Sized as a fraction of viewport (rather than a flat px minimum) so the
  // arrows — anchored just outside the stage — always have room beside it,
  // even on narrow phones. These are caps on the main photo's own size, not
  // a box it gets fitted into, so different aspect ratios just render at
  // different actual widths/heights up to these bounds.
  const frameW = clamp(Math.round(vw * 0.64), 240, 640);
  const frameH = clamp(Math.round(vh * 0.76), 360, 760);
  const slot = frameW * PEEK_SLOT_RATIO;

  const prevIndex = wrapIndex(index - 1, items.length);
  const nextIndex = wrapIndex(index + 1, items.length);
  const windowSlides = [
    { item: items[prevIndex], role: "prev" },
    { item: items[index], role: "main" },
    { item: items[nextIndex], role: "next" },
  ];

  function handleDragEnd(_e, info) {
    if (info.offset.x <= -SWIPE_OFFSET_THRESHOLD || info.velocity.x <= -SWIPE_VELOCITY_THRESHOLD) {
      onNav(1);
    } else if (info.offset.x >= SWIPE_OFFSET_THRESHOLD || info.velocity.x >= SWIPE_VELOCITY_THRESHOLD) {
      onNav(-1);
    }
  }

  return (
    <motion.div
      className="gallery-lightbox"
      onClick={onClose}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.22 }}
    >
      <button className="gallery-lightbox-close" onClick={onClose} aria-label="Close">
        &times;
      </button>

      <div
        className="gallery-lightbox-stage"
        style={{ width: frameW, height: frameH }}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          className="gallery-lightbox-arrow gallery-lightbox-arrow-prev"
          onClick={() => onNav(-1)}
          aria-label="Previous photo"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <polyline points="15 6 9 12 15 18" />
          </svg>
        </button>

        <motion.div
          className="gallery-lightbox-track"
          drag="x"
          dragConstraints={{ left: 0, right: 0 }}
          dragElastic={1}
          onDragEnd={handleDragEnd}
        >
          <AnimatePresence initial={false}>
            {windowSlides.map(({ item, role }) => (
              <LightboxSlide
                key={item.id}
                item={item}
                role={role}
                dir={dir}
                slot={slot}
                maxW={frameW}
                maxH={frameH}
                onSelect={() => onNav(role === "prev" ? -1 : 1)}
              />
            ))}
          </AnimatePresence>
        </motion.div>

        <button
          className="gallery-lightbox-arrow gallery-lightbox-arrow-next"
          onClick={() => onNav(1)}
          aria-label="Next photo"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <polyline points="9 6 15 12 9 18" />
          </svg>
        </button>
      </div>
    </motion.div>
  );
}

export default function InfiniteGallery() {
  const containerRef = useRef(null);
  const [tile, setTile] = useState({ w: MIN_TILE_W, h: MIN_TILE_H, scale: 1 });

  useEffect(() => {
    function recalc() {
      const el = containerRef.current;
      const w = el ? el.clientWidth : window.innerWidth;
      const h = el ? el.clientHeight : window.innerHeight;
      const scale = getPageScale();
      setTile({
        // never under half the container, or the 3x3 copies stop covering it
        // on very wide, short windows
        w: Math.max(
          clamp(Math.round(w * TILE_MULT_W), MIN_TILE_W * scale, MAX_TILE_W * scale),
          Math.ceil(w / 2)
        ),
        h: clamp(Math.round(h * TILE_MULT_H), MIN_TILE_H * scale, MAX_TILE_H * scale),
        scale,
      });
    }
    recalc();
    let raf = null;
    const onResize = () => {
      if (raf) cancelAnimationFrame(raf);
      raf = requestAnimationFrame(recalc);
    };
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("resize", onResize);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  // Raw, unwrapped drag target driven by the pointer/momentum loop. The
  // rendered pan chases this through a light, stiff spring so the canvas
  // feels snappy and responds immediately to the pointer.
  const panTargetX = useMotionValue(0);
  const panTargetY = useMotionValue(0);
  const panX = useSpring(panTargetX, PAN_SPRING);
  const panY = useSpring(panTargetY, PAN_SPRING);

  // Passive cursor parallax: springed for a gentle feel, scaled per-card by
  // GROUP_FACTORS (applied inside GalleryCard) rather than on the world
  // container, so photos follow the cursor at slightly different speeds
  // instead of all panning by one shared vector.
  const parallaxTargetX = useMotionValue(0);
  const parallaxTargetY = useMotionValue(0);
  const parallaxX = useSpring(parallaxTargetX, PARALLAX_SPRING);
  const parallaxY = useSpring(parallaxTargetY, PARALLAX_SPRING);

  const worldX = useTransform(panX, (v) => wrap(v, tile.w));
  const worldY = useTransform(panY, (v) => wrap(v, tile.h));

  // Drag/momentum bookkeeping lives in a ref so it never triggers re-renders.
  const drag = useRef({ active: false, lastX: 0, lastY: 0, lastT: 0, vx: 0, vy: 0, startX: 0, startY: 0, downTarget: null });
  const momentumRaf = useRef(null);

  // Flipped true once a drag moves past a small threshold (see
  // handlePointerMove) and reset on the next pointerdown. Cards read this to
  // tell an intentional click from the click that fires after a drag
  // release.
  const dragSuppressRef = useRef(false);

  const [lightboxIndex, setLightboxIndex] = useState(null);
  // Which way the last navigation moved (1 = next, -1 = prev, 0 = the
  // lightbox was just opened). LightboxSlide reads this to decide which
  // direction a newly-mounted photo should slide in from — see Lightbox.
  const [lightboxDir, setLightboxDir] = useState(0);

  const openLightbox = (idx) => {
    setLightboxDir(0);
    setLightboxIndex(idx);
  };
  const closeLightbox = () => setLightboxIndex(null);
  const navLightbox = (dir) => {
    setLightboxDir(dir);
    setLightboxIndex((i) => (i === null ? i : (i + dir + GALLERY_ITEMS.length) % GALLERY_ITEMS.length));
  };

  // Lock page scroll behind the full-screen lightbox.
  useEffect(() => {
    if (lightboxIndex === null) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [lightboxIndex]);

  const stopMomentum = () => {
    if (momentumRaf.current) {
      cancelAnimationFrame(momentumRaf.current);
      momentumRaf.current = null;
    }
  };

  const runMomentum = () => {
    stopMomentum();
    const step = () => {
      const d = drag.current;
      if (Math.abs(d.vx) < VELOCITY_STOP && Math.abs(d.vy) < VELOCITY_STOP) {
        momentumRaf.current = null;
        return;
      }
      panTargetX.set(panTargetX.get() + d.vx);
      panTargetY.set(panTargetY.get() + d.vy);
      d.vx *= FRICTION;
      d.vy *= FRICTION;
      momentumRaf.current = requestAnimationFrame(step);
    };
    momentumRaf.current = requestAnimationFrame(step);
  };

  useEffect(() => stopMomentum, []);

  const handlePointerDown = (e) => {
    // Only the primary button starts a drag — a right-click (button 2) or
    // middle-click otherwise still grabs pointer capture, and the browser's
    // context menu can swallow the matching pointerup, leaving `active`
    // stuck true so the very next mousemove (with no button held) reads as
    // an ongoing drag and pans the canvas.
    if (e.button !== 0) return;
    stopMomentum();
    const el = containerRef.current;
    // Captured *before* setPointerCapture below — once capture is active,
    // Chromium/Firefox retarget the matching pointerup (and its
    // compatibility mouseup/click) to this container instead of whatever's
    // visually under the cursor, so a native onClick on the card never
    // fires. Recording the real target now, while it's still accurate, is
    // what lets handlePointerUp open the right card.
    const downTarget = e.target.closest(".gallery-card-frame");
    el.setPointerCapture(e.pointerId);
    dragSuppressRef.current = false;
    drag.current = {
      active: true,
      lastX: e.clientX,
      lastY: e.clientY,
      lastT: performance.now(),
      vx: 0,
      vy: 0,
      startX: e.clientX,
      startY: e.clientY,
      downTarget,
    };
    // Ease the passive-hover offset back to 0 (not an instant jump) so a
    // click/drag start never causes a visible snap — it just blends into
    // uniform pan over the next few frames as the spring settles.
    parallaxTargetX.set(0);
    parallaxTargetY.set(0);
  };

  // Defensive cleanup: if a context menu (or anything else) ever manages to
  // swallow the pointerup that would normally end a drag, this guarantees
  // `active` and pointer capture both get released instead of sticking.
  const handleContextMenu = () => {
    const d = drag.current;
    if (!d.active) return;
    d.active = false;
    d.vx = 0;
    d.vy = 0;
    stopMomentum();
  };

  const handlePointerMove = (e) => {
    const d = drag.current;
    if (!d.active) return;
    if (!dragSuppressRef.current && Math.hypot(e.clientX - d.startX, e.clientY - d.startY) > CLICK_MOVE_THRESHOLD) {
      dragSuppressRef.current = true;
    }
    const now = performance.now();
    const dt = Math.max(1, now - d.lastT);
    // Scale the raw pointer delta down so the canvas covers less ground per
    // physical movement — this is what makes dragging feel tight instead of loose.
    const dx = (e.clientX - d.lastX) * DRAG_SENSITIVITY;
    const dy = (e.clientY - d.lastY) * DRAG_SENSITIVITY;

    panTargetX.set(panTargetX.get() + dx);
    panTargetY.set(panTargetY.get() + dy);

    // Exponential smoothing, weighted toward the latest sample so a quick
    // flick registers its full velocity instead of being averaged down, then
    // capped so an extreme flick can't launch the canvas too far.
    d.vx = clamp(d.vx * 0.5 + (dx / dt) * 16 * 0.5, -MAX_VELOCITY, MAX_VELOCITY);
    d.vy = clamp(d.vy * 0.5 + (dy / dt) * 16 * 0.5, -MAX_VELOCITY, MAX_VELOCITY);
    d.lastX = e.clientX;
    d.lastY = e.clientY;
    d.lastT = now;
  };

  const handlePointerUp = (e) => {
    const d = drag.current;
    if (!d.active) return;
    d.active = false;
    const el = containerRef.current;
    if (el && el.hasPointerCapture(e.pointerId)) el.releasePointerCapture(e.pointerId);
    // Movement never crossed the click threshold and the press started on a
    // card — treat it as a tap and open that card, rather than depending on
    // a native click event (see the pointer-capture note in
    // handlePointerDown for why that doesn't reliably reach the card).
    if (!dragSuppressRef.current && d.downTarget) {
      const idx = Number(d.downTarget.getAttribute("data-gallery-index"));
      if (!Number.isNaN(idx)) openLightbox(idx);
    }
    runMomentum();
  };

  const handleMouseMoveParallax = (e) => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    const ny = (e.clientY - rect.top) / rect.height - 0.5;
    parallaxTargetX.set(-nx * BASE_PARALLAX * tile.scale * 2);
    parallaxTargetY.set(-ny * BASE_PARALLAX * tile.scale * 2);
  };

  const handleMouseLeave = () => {
    parallaxTargetX.set(0);
    parallaxTargetY.set(0);
  };

  const items = useMemo(() => GALLERY_ITEMS, []);

  return (
    <>
      <div className="gallery-indicator">DRAG TO EXPLORE</div>

      <div
        ref={containerRef}
        className="gallery-canvas"
        onPointerDown={handlePointerDown}
        onPointerMove={(e) => {
          // While actively dragging, pan is the only thing moving the
          // canvas — passive parallax is suspended so all photos stay
          // perfectly in sync with the drag.
          if (drag.current.active) {
            handlePointerMove(e);
          } else {
            handleMouseMoveParallax(e);
          }
        }}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onContextMenu={handleContextMenu}
        onMouseLeave={handleMouseLeave}
      >
        <motion.div className="gallery-world" style={{ x: worldX, y: worldY }}>
          {TILE_COPIES.map((ix) =>
            TILE_COPIES.map((iy) => (
              <div
                key={`${ix}-${iy}`}
                className="gallery-tile"
                style={{ transform: `translate(${ix * tile.w}px, ${iy * tile.h}px)`, width: tile.w, height: tile.h }}
              >
                {items.map((item, idx) => (
                  <GalleryCard
                    key={item.id}
                    item={item}
                    index={idx}
                    scale={tile.scale}
                    tileW={tile.w}
                    tileH={tile.h}
                    parallaxX={parallaxX}
                    parallaxY={parallaxY}
                  />
                ))}
              </div>
            ))
          )}
        </motion.div>
      </div>

      <AnimatePresence>
        {lightboxIndex !== null && (
          <Lightbox
            items={items}
            index={lightboxIndex}
            dir={lightboxDir}
            onClose={closeLightbox}
            onNav={navLightbox}
          />
        )}
      </AnimatePresence>
    </>
  );
}
