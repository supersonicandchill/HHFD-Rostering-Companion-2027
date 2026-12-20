// Logo: the bundled HHFD badge, or a custom image the user uploads (stored on this device).
// The print window is a separate blank page, so the logo is kept as a data: URL it can use offline.
import { load, save } from "./core.js";
const KEY = "hhfd_v3_logo";
let cached = null;
export async function preloadLogo() {
  const custom = load(KEY, null);
  if (custom) { cached = custom; return cached; }
  try {
    const res = await fetch(import.meta.env.BASE_URL + "logo.png");
    const blob = await res.blob();
    cached = await new Promise((ok, no) => { const fr = new FileReader(); fr.onload = () => ok(fr.result); fr.onerror = no; fr.readAsDataURL(blob); });
  } catch { cached = null; }
  return cached;
}
export const getLogoSync = () => cached;
export const hasCustomLogo = () => !!load(KEY, null);
export function setCustomLogo(dataUrl) { save(KEY, dataUrl); cached = dataUrl; }
export async function clearCustomLogo() { try { localStorage.removeItem(KEY); } catch {} cached = null; return preloadLogo(); }
