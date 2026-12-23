// Page auto-scroll while a name is being dragged with a finger.
// The touch drag library ships an add-on for this, but it only scrolls an element that has
// overflow:auto or overflow:scroll, and this app scrolls the page itself, so nothing ever moved.
// This replaces that add-on: hold the dragged name near the top or bottom of the visible area
// (below the sticky header) and the page scrolls; the dragged name is kept under the finger.
export const EDGE = 90;      // px, size of the scroll zone at each edge of the visible area
export const MAX_STEP = 12;  // px per frame at the very edge

// Pure helper (unit tested): how far to scroll this frame. Negative = up, positive = down, 0 = none.
export function scrollStep(y, top, bottom, edge = EDGE, maxStep = MAX_STEP) {
  if (y < top + edge) {
    const d = Math.min(1, (top + edge - y) / edge);
    return -Math.max(1, Math.round(maxStep * d * d));
  }
  if (y > bottom - edge) {
    const d = Math.min(1, (y - (bottom - edge)) / edge);
    return Math.max(1, Math.round(maxStep * d * d));
  }
  return 0;
}

// Top of the area the person can actually see: just under the sticky header, if there is one.
function visibleTop() {
  const h = document.querySelector(".hdr");
  if (!h) return 0;
  const pos = getComputedStyle(h).position;
  if (pos !== "sticky" && pos !== "fixed") return 0;
  const b = h.getBoundingClientRect().bottom;
  return b > 0 && b < window.innerHeight / 2 ? b : 0;
}

let coords = null, raf = 0;

// Keep the dragged copy under the finger while the page scrolls beneath a finger that is not moving.
// The library's own helper for this (the translate function it passes to the hook) also shifts the finger position it
// uses to find the drop target, so after a few frames it points off the screen and the library crashes. The copy is
// positioned in page coordinates, so shifting it by the scrolled distance is all that is needed; the next real finger
// move puts it back from the event itself.
export function shiftGhost(dy, doc = document) {
  const g = doc.querySelector(".dnd-poly-drag-image");
  if (!g) return;
  const t = g.style.transform || "";
  const m = t.match(/translate3d\(\s*(-?[\d.]+)px,\s*(-?[\d.]+)px/);
  if (m) g.style.transform = t.replace(m[0], `translate3d(${m[1]}px, ${+m[2] + dy}px`);
}

function tick() {
  raf = 0;
  if (!coords) return;
  const step = scrollStep(coords.y, visibleTop(), window.innerHeight);
  if (!step) return; // out of the zone: stop until the finger moves again
  const before = window.scrollY;
  window.scrollBy(0, step);
  const moved = window.scrollY - before;
  if (moved) shiftGhost(moved); // the dragged name rides along with the page
  raf = requestAnimationFrame(tick);
}

function stop() {
  coords = null;
  if (raf) { cancelAnimationFrame(raf); raf = 0; }
}

// Plugs into the library's dragImageTranslateOverride hook. Called on every finger move while dragging,
// and once with no arguments when the drag ends.
export function pageAutoScroll(event, c) {
  if (!event || !c) { stop(); return; }
  coords = { x: c.x, y: c.y };
  if (!raf && scrollStep(coords.y, visibleTop(), window.innerHeight)) raf = requestAnimationFrame(tick);
}

// Mouse (laptop / desktop) drag. A mouse drag is the browser's own drag and drop, which never calls the touch
// library, so the code above never ran for it and the page did not scroll while a name was held near an edge.
// The browser keeps firing "dragover" while a name is held, so read the pointer from that. Only real browser events
// count (isTrusted); the touch library fires its own pretend dragover events, and those already go through
// pageAutoScroll, so counting them here would scroll twice.
export function installMouseAutoScroll(doc = document) {
  doc.addEventListener("dragover", (e) => {
    if (!e.isTrusted) return;
    coords = { x: e.clientX, y: e.clientY };
    if (!raf && scrollStep(coords.y, visibleTop(), window.innerHeight)) raf = requestAnimationFrame(tick);
  }, true);
  for (const type of ["dragend", "drop"]) doc.addEventListener(type, (e) => { if (e.isTrusted) stop(); }, true);
}
