import React from "react";
import { createRoot } from "react-dom/client";
import { polyfill } from "mobile-drag-drop";
import { scrollBehaviourDragImageTranslateOverride } from "mobile-drag-drop/scroll-behaviour";
import "mobile-drag-drop/default.css";
import { registerSW } from "virtual:pwa-register";
import App from "./App.jsx";

// Touch drag & drop: phones and tablets don't fire real drag events from a finger,
// so this adds them (press and hold ~0.2s on a name, then drag). Mouse is unaffected.
// The library's default target-finder reads event.composedPath(), which is empty by the time the
// 0.2s hold finishes, so drags never started. Walk up from event.target instead.
function findDraggable(e) {
  let el = e.target;
  while (el && el !== document.body) {
    if (el.nodeType === 1 && el.getAttribute("draggable") === "true") return el;
    el = el.parentNode;
  }
  return undefined;
}
polyfill({ dragImageTranslateOverride: scrollBehaviourDragImageTranslateOverride, holdToDrag: 200, tryFindDraggableTarget: findDraggable });
window.addEventListener("touchmove", () => {}, { passive: false }); // iOS Safari needs this

registerSW({ immediate: true }); // makes the app work offline after the first load

createRoot(document.getElementById("root")).render(<App />);
