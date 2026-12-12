import React, { memo, useEffect, useLayoutEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useMotionValue, useSpring, useTransform } from "framer-motion";

// One repeating strip of photos: six columns of two, one tall and one wide in
// each. Columns alternate which comes first, so the rows interlock while every
// column ends up the same height (4/3 + 2/3). Photos appear in their column in
// the order listed here.
//
// The strip only moves sideways and is always exactly as tall as its photos
// and captions, so no window size, zoom level or drag can cut one off.
//
// Each photo has two files with the same name: public/images/gallery/ holds a
// small one (640px on its long side) and gallery/large/ a big one (up to
// 1600px) for the viewer, sharp screens and big windows. `w` and `h` are the
// large file's size.
const GALLERY_ITEMS = [
  { id: "canoe", title: "Canoe", aspect: "vertical", src: "canoe.jpg", w: 1200, h: 1600, column: 0 },
  { id: "beachwithfriends", title: "Beach With Friends", aspect: "wide", src: "beachwithfriends.jpg", w: 1600, h: 1050, column: 0 },
  { id: "firsthackathon", title: "First Hackathon", aspect: "wide", src: "firsthackathon.jpg", w: 1600, h: 1066, column: 1 },
  { id: "fishing", title: "Fishing", aspect: "vertical", src: "fishing.jpg", w: 1170, h: 1549, column: 1 },
  { id: "movienight", title: "Movie Night", aspect: "vertical", src: "movienight.jpg", w: 1200, h: 1600, column: 2 },
  { id: "poolparty", title: "Pool Party", aspect: "wide", src: "poolparty.jpg", w: 1600, h: 1200, column: 2 },
  { id: "studentcouncil", title: "Student Council", aspect: "wide", src: "studentcouncil.jpg", w: 1600, h: 1066, column: 3 },
  { id: "sleephackathon", title: "Hackathon Sleep Situation", aspect: "vertical", src: "sleephackathon.jpg", w: 1200, h: 1600, column: 3 },
  { id: "citynight", title: "City Night", aspect: "vertical", src: "citynight.jpg", w: 1200, h: 1600, column: 4 },
  { id: "firstatcursor", title: "1st @ Cursor Toronto Hackathon", aspect: "wide", src: "firstatcursor.jpg", w: 900, h: 600, column: 4 },
  { id: "gamenight", title: "Game Night", aspect: "wide", src: "gamenight.jpg", w: 1600, h: 1200, column: 5 },
  { id: "pokemonripnight", title: "Pokemon Rip Night", aspect: "vertical", src: "pokemonripnight.jpg", w: 1200, h: 1600, column: 5 },
];

const SMALL_LONG_SIDE = 640;

// Lets the browser pick the smaller file that is still sharp at `width` px.
function photoSources(item, width) {
  const smallW = Math.round(item.w * Math.min(1, SMALL_LONG_SIDE / Math.max(item.w, item.h)));
  return {
    src: `/images/gallery/${item.src}`,
    srcSet: `/images/gallery/${item.src} ${smallW}w, /images/gallery/large/${item.src} ${item.w}w`,
    sizes: `${Math.ceil(width)}px`,
  };
}

// Height / width of each photo shape.
const ASPECT_RATIO = { wide: 2 / 3, vertical: 4 / 3 };

// Horizontal cursor drift per column, for a layered feel. Neighbors (the last
// and first included, since the strip repeats) differ by at most 0.3, which at
// BASE_PARALLAX below is well under the column gap, so photos never overlap.
const COLUMN_FACTORS = [0.8, 1.05, 0.9, 1.15, 0.9, 1.1];

// Root font size (px) the parallax distances were tuned at. style.css scales
// the root with the window; scaling by the same ratio keeps them in proportion.
const DESIGN_ROOT_PX = 18.4;

function getPageScale() {
  return parseFloat(getComputedStyle(document.documentElement).fontSize) / DESIGN_ROOT_PX || 1;
}

// How many whole columns fit between the page edges. The opening view shows
// exactly these, flush with the page edge on both sides; the neighbors peek in
// through the gutters.
function columnsInView(width) {
  if (width > 1024) return 4;
  return width >= 600 ? 3 : 2;
}

// Positions every photo. `frame` is the .gallery-keys element, whose box in
// style.css marks the page edges and whose gaps are the gaps between photos.
// Captions are measured as they really render at this column width, so one
// that wraps onto a second line gets the room it needs.
function measureLayout(canvas, frame) {
  const scale = getPageScale();
  const viewW = canvas.clientWidth;
  const originX = frame.offsetLeft;
  const styles = getComputedStyle(frame);
  const gapX = parseFloat(styles.columnGap) || 0;
  const gapY = parseFloat(styles.rowGap) || 0;

  const shown = columnsInView(viewW);
  const w = (frame.offsetWidth - gapX * (shown - 1)) / shown;

  const probe = document.createElement("div");
  probe.className = "gallery-card-caption";
  probe.style.cssText = `position:absolute;visibility:hidden;width:${w}px`;
  frame.appendChild(probe);
  const nextY = COLUMN_FACTORS.map(() => 0);
  const cells = GALLERY_ITEMS.map((item, index) => {
    probe.textContent = item.title;
    const h = w * ASPECT_RATIO[item.aspect];
    const y = nextY[item.column];
    const bottom = y + h + probe.offsetHeight;
    nextY[item.column] = bottom + gapY;
    return { index, x: item.column * (w + gapX), y, w, h };
  });
  probe.remove();

  const bleed = PARALLAX_BLEED * scale;
  const tileW = COLUMN_FACTORS.length * (w + gapX);
  return {
    scale, viewW, originX, cells, bleed, tileW,
    height: Math.ceil(Math.max(...nextY) - gapY),
    // Only as many copies as it takes to cover the canvas wherever it is panned.
    copies: Math.ceil((viewW + 2 * bleed) / tileW) + 1,
  };
}

// Passive cursor parallax: how far (px) photos shift with the cursor at the
// canvas edge, multiplied per column by COLUMN_FACTORS.
const BASE_PARALLAX = 30;
// Spare margin either side of the canvas so a parallax shift never uncovers an
// empty strip: more than BASE_PARALLAX times the largest column factor.
const PARALLAX_BLEED = 40;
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

// Remainder that is always positive, e.g. mod(-10, 100) is 90.
function mod(value, size) {
  return ((value % size) + size) % size;
}

// Wraps into [-size/2, size/2): the shortest way round a repeating grid.
function wrap(value, size) {
  return mod(value + size / 2, size) - size / 2;
}

// Where the first tile copy is drawn for a given pan: always between one tile
// and zero tiles off the left, so copies to its right cover the canvas. Shifting by a whole tile is invisible in a repeating grid. Applied
// only to the rendered (post-spring) position, never to the raw drag target,
// otherwise the spring would chase the wrap seam.
function tilePosition(value, size, bleed) {
  return mod(value + bleed, size) - size - bleed;
}

// Sideways pan needed to bring a photo fully into view (0 if it is).
function panIntoView(start, length, view, period, margin) {
  const visibleAt = margin + mod(start - margin, period);
  if (visibleAt + length <= view - margin) return 0;
  return wrap((view - length) / 2 - start, period);
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

// Memoized so opening the lightbox or moving focus doesn't re-render every copy.
const GalleryCard = memo(function GalleryCard({ item, index, rect, focused, parallaxX }) {
  const factor = COLUMN_FACTORS[item.column];
  const px = useTransform(parallaxX, (v) => v * factor);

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
      style={{ left: rect.x, top: rect.y, width: rect.w, x: px }}
    >
      <div
        ref={frameRef}
        className={focused ? "gallery-card-frame is-focused" : "gallery-card-frame"}
        style={{ height: rect.h }}
        data-gallery-index={index}
        onPointerEnter={handlePointerEnter}
        onPointerLeave={handlePointerLeave}
      >
        <img
          loading="lazy"
          {...photoSources(item, rect.w)}
          alt=""
          draggable={false}
        />
      </div>
      <figcaption className="gallery-card-caption">
        <span className="gallery-card-title">{item.title}</span>
      </figcaption>
    </motion.figure>
  );
});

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
// place rather than a swap. The image is the largest that fits maxW/maxH in
// its own proportions (never stretched to fill a fixed box) so there's no
// letterboxing — every photo, whatever its aspect ratio, shows edge to edge
// with nothing but its own drop shadow around it.
function LightboxSlide({ item, role, dir, slot, maxW, maxH, onSelect }) {
  const photoW = Math.round(Math.min(maxW, (maxH * item.w) / item.h));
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
        {...photoSources(item, photoW)}
        alt={item.title}
        draggable={false}
        style={{ width: photoW, aspectRatio: `${item.w} / ${item.h}` }}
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
  const rootRef = useRef(null);
  // Move focus into the viewer so Tab and screen readers start here. Onto the
  // viewer itself, not a button: Safari would ring the button even after a tap.
  useEffect(() => {
    rootRef.current?.focus();
  }, []);

  useEffect(() => {
    function handleKeyDown(e) {
      if (e.key === "Tab") {
        // Keep Tab inside the viewer: the page behind it is covered.
        const buttons = [...rootRef.current.querySelectorAll("button")];
        const step = e.shiftKey ? -1 : 1;
        e.preventDefault();
        // The viewer itself has focus at first: go to its first button, or its last
        const at = buttons.indexOf(document.activeElement);
        const next = at < 0 ? (e.shiftKey ? -1 : 0) : at + step;
        buttons[wrapIndex(next, buttons.length)].focus();
      } else if (e.key === "Escape") onClose();
      else if (e.key === "ArrowRight") onNav(1);
      else if (e.key === "ArrowLeft") onNav(-1);
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose, onNav]);

  const { w: vw, h: vh } = useViewportSize();
  // These are caps on the main photo's own size, not a box it gets fitted into,
  // so different aspect ratios just render at different actual widths/heights
  // up to these bounds. Wider screens keep room beside the stage for the
  // arrows; phones give the photo the full width and style.css moves the
  // arrows below it. The height always leaves room for caption and controls.
  const phone = vw <= 767;
  // the photo grows with the page on big or zoomed-out windows, never below its base size
  const scale = Math.max(1, getPageScale());
  const frameW = phone ? vw - 40 : clamp(Math.round(vw * 0.64), 240, 840 * scale);
  const frameH = Math.min(840 * scale, Math.round(vh * 0.8), vh - (phone ? 240 : 128));
  const slot = frameW * PEEK_SLOT_RATIO;

  const prevIndex = wrapIndex(index - 1, items.length);
  const nextIndex = wrapIndex(index + 1, items.length);
  const windowSlides = [
    { item: items[prevIndex], role: "prev" },
    { item: items[index], role: "main" },
    { item: items[nextIndex], role: "next" },
  ];

  // Letting go of a swipe also fires a click, which must not close the viewer.
  const draggedRef = useRef(false);

  function handleDragEnd(_e, info) {
    setTimeout(() => {
      draggedRef.current = false;
    }, 50);
    if (info.offset.x <= -SWIPE_OFFSET_THRESHOLD || info.velocity.x <= -SWIPE_VELOCITY_THRESHOLD) {
      onNav(1);
    } else if (info.offset.x >= SWIPE_OFFSET_THRESHOLD || info.velocity.x >= SWIPE_VELOCITY_THRESHOLD) {
      onNav(-1);
    }
  }

  return (
    <motion.div
      ref={rootRef}
      className="gallery-lightbox"
      role="dialog"
      tabIndex={-1}
      aria-modal="true"
      aria-label={`Photo: ${items[index].title}`}
      onClick={() => {
        if (!draggedRef.current) onClose();
      }}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.22 }}
    >
      <button className="gallery-lightbox-close" onClick={onClose} aria-label="Close">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <path d="M6 6l12 12M18 6L6 18" />
        </svg>
      </button>

      <div
        className="gallery-lightbox-stage"
        style={{ width: frameW, height: frameH }}
      >
        <button
          className="gallery-lightbox-arrow gallery-lightbox-arrow-prev"
          onClick={(e) => {
            e.stopPropagation();
            onNav(-1);
          }}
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
          onDragStart={() => {
            draggedRef.current = true;
          }}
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
          onClick={(e) => {
            e.stopPropagation();
            onNav(1);
          }}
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
  const keysRef = useRef(null);
  // Null until the canvas has been measured, so photos never flash in at a
  // wrong size.
  const [layout, setLayout] = useState(null);

  useLayoutEffect(() => {
    const el = containerRef.current;
    const recalc = () => setLayout(measureLayout(el, keysRef.current));
    recalc();
    let raf = null;
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(recalc);
    });
    observer.observe(el);
    // Text takes a different width once the web font arrives.
    document.fonts?.ready.then(recalc);
    return () => {
      observer.disconnect();
      cancelAnimationFrame(raf);
    };
  }, []);

  // Raw, unwrapped drag target driven by the pointer/momentum loop. The
  // rendered pan chases this through a light, stiff spring so the canvas
  // feels snappy and responds immediately to the pointer. 0,0 is the composed
  // opening view: first photo at the page edge.
  const panTargetX = useMotionValue(0);
  const panX = useSpring(panTargetX, PAN_SPRING);

  // Passive cursor parallax: springed for a gentle feel, and scaled per column
  // inside GalleryCard.
  const parallaxTargetX = useMotionValue(0);
  const parallaxX = useSpring(parallaxTargetX, PARALLAX_SPRING);

  const worldX = useTransform(panX, (v) =>
    layout ? tilePosition(v + layout.originX, layout.tileW, layout.bleed) : 0
  );
  // Drag/momentum bookkeeping lives in a ref so it never triggers re-renders.
  const drag = useRef({ active: false, lastX: 0, lastT: 0, vx: 0, startX: 0, startY: 0, downTarget: null });
  const momentumRaf = useRef(null);

  // Flipped true once a drag moves past a small threshold (see
  // handlePointerMove) and reset on the next pointerdown. Cards read this to
  // tell an intentional click from the click that fires after a drag
  // release.
  const dragSuppressRef = useRef(false);

  const [lightboxIndex, setLightboxIndex] = useState(null);
  // Photo currently focused by keyboard (see .gallery-keys below).
  const [focusedIndex, setFocusedIndex] = useState(null);
  // Keyboard button that opened the lightbox, to hand focus back on close.
  const openerRef = useRef(null);
  // Which way the last navigation moved (1 = next, -1 = prev, 0 = the
  // lightbox was just opened). LightboxSlide reads this to decide which
  // direction a newly-mounted photo should slide in from — see Lightbox.
  const [lightboxDir, setLightboxDir] = useState(0);

  const openLightbox = (idx) => {
    setLightboxDir(0);
    setLightboxIndex(idx);
  };
  const closeLightbox = () => {
    setLightboxIndex(null);
    openerRef.current?.focus({ preventScroll: true });
    openerRef.current = null;
  };
  const navLightbox = (dir) => {
    setLightboxDir(dir);
    setLightboxIndex((i) => (i === null ? i : (i + dir + GALLERY_ITEMS.length) % GALLERY_ITEMS.length));
  };

  // Lock page scroll behind the full-screen lightbox. <html> is the element
  // that scrolls here (style.css sets overflow on it), so that is what to lock.
  const lightboxOpen = lightboxIndex !== null;
  useEffect(() => {
    if (!lightboxOpen) return;
    const root = document.documentElement;
    const prev = root.style.overflow;
    root.style.overflow = "hidden";
    return () => {
      root.style.overflow = prev;
    };
  }, [lightboxOpen]);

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
      if (Math.abs(d.vx) < VELOCITY_STOP) {
        momentumRaf.current = null;
        return;
      }
      panTargetX.set(panTargetX.get() + d.vx);
      d.vx *= FRICTION;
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
      lastT: performance.now(),
      vx: 0,
      startX: e.clientX,
      startY: e.clientY,
      // A finger may be about to scroll the page: wait until it moves
      // sideways before panning. A mouse pans right away.
      waiting: e.pointerType === "touch",
      downTarget,
    };
    // Ease the passive-hover offset back to 0 (not an instant jump) so a
    // click/drag start never causes a visible snap — it just blends into
    // uniform pan over the next few frames as the spring settles.
    parallaxTargetX.set(0);
  };

  const handleKeyFocus = (e, index) => {
    // Only for keyboard focus, not focus handed back after a mouse click.
    if (!layout || !e.currentTarget.matches(":focus-visible")) return;
    const { cells, viewW, originX, tileW } = layout;
    const r = cells.find((cell) => cell.index === index);
    stopMomentum();
    const x = panTargetX.get();
    panTargetX.set(x + panIntoView(r.x + originX + x, r.w, viewW, tileW, 8));
    setFocusedIndex(index);

    // Scroll the page to the photo too: centred in the space under the fixed
    // header, or its top there if it is taller than that space. A frame later,
    // after the browser's own scroll to the (much smaller) focused button.
    requestAnimationFrame(() => {
      const header = document.querySelector(".site-header")?.offsetHeight ?? 0;
      const room = window.innerHeight - header;
      const top = containerRef.current.getBoundingClientRect().top + r.y;
      const margin = 16;
      if (top >= header + margin && top + r.h <= window.innerHeight - margin) return;
      window.scrollBy({ top: top - header - Math.max(margin, (room - r.h) / 2), behavior: "instant" });
    });
  };

  // Defensive cleanup: if a context menu (or anything else) ever manages to
  // swallow the pointerup that would normally end a drag, this guarantees
  // `active` and pointer capture both get released instead of sticking.
  const handleContextMenu = () => {
    const d = drag.current;
    if (!d.active) return;
    d.active = false;
    d.vx = 0;
    stopMomentum();
  };

  const handlePointerMove = (e) => {
    const d = drag.current;
    if (!d.active) return;
    if (!dragSuppressRef.current && Math.hypot(e.clientX - d.startX, e.clientY - d.startY) > CLICK_MOVE_THRESHOLD) {
      dragSuppressRef.current = true;
    }
    const now = performance.now();
    if (d.waiting) {
      if (Math.abs(e.clientX - d.startX) <= CLICK_MOVE_THRESHOLD) return;
      // Start from here, so the canvas doesn't jump by the distance waited.
      d.waiting = false;
      d.lastX = e.clientX;
      d.lastT = now;
      return;
    }
    const dt = Math.max(1, now - d.lastT);
    // Scale the raw pointer delta down so the canvas covers less ground per
    // physical movement — this is what makes dragging feel tight instead of loose.
    const dx = (e.clientX - d.lastX) * DRAG_SENSITIVITY;

    panTargetX.set(panTargetX.get() + dx);

    // Exponential smoothing, weighted toward the latest sample so a quick
    // flick registers its full velocity instead of being averaged down, then
    // capped so an extreme flick can't launch the canvas too far.
    d.vx = clamp(d.vx * 0.5 + (dx / dt) * 16 * 0.5, -MAX_VELOCITY, MAX_VELOCITY);
    d.lastX = e.clientX;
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

  // The browser took the gesture over to scroll the page (touch-action: pan-y
  // in style.css). Not a tap and not a flick, so nothing opens or coasts.
  const handlePointerCancel = () => {
    drag.current.active = false;
    drag.current.vx = 0;
  };

  const handleMouseMoveParallax = (e) => {
    const el = containerRef.current;
    if (!el || !layout || e.pointerType === "touch") return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const rect = el.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width - 0.5;
    parallaxTargetX.set(-nx * BASE_PARALLAX * layout.scale * 2);
  };

  const handleMouseLeave = () => {
    parallaxTargetX.set(0);
  };

  const items = GALLERY_ITEMS;

  return (
    <>
      <div
        ref={containerRef}
        className="gallery-canvas"
        style={layout ? { height: layout.height } : undefined}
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
        onPointerCancel={handlePointerCancel}
        onContextMenu={handleContextMenu}
        onMouseLeave={handleMouseLeave}
      >
        {/* The photos repeat, so every copy is hidden from keyboards and screen
            readers; the single list of buttons below stands in for them. */}
        <motion.div className="gallery-world" style={{ x: worldX }} aria-hidden="true">
          {layout &&
            Array.from({ length: layout.copies }, (_, n) => (
              <div
                key={n}
                className="gallery-tile"
                style={{ transform: `translateX(${n * layout.tileW}px)`, width: layout.tileW }}
              >
                {layout.cells.map((cell) => (
                  <GalleryCard
                    key={cell.index}
                    item={items[cell.index]}
                    index={cell.index}
                    rect={cell}
                    focused={focusedIndex === cell.index}
                    parallaxX={parallaxX}
                  />
                ))}
              </div>
            ))}
        </motion.div>

        {/* One invisible button per photo. Focusing one pans its photo into
            view and outlines it. Also the box measureLayout reads. */}
        <div ref={keysRef} className="gallery-keys">
          {items.map((item, idx) => (
            <button
              key={item.id}
              type="button"
              aria-label={`Open photo: ${item.title}`}
              onFocus={(e) => handleKeyFocus(e, idx)}
              onBlur={() => setFocusedIndex(null)}
              onClick={(e) => {
                openerRef.current = e.currentTarget;
                openLightbox(idx);
              }}
            />
          ))}
        </div>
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
