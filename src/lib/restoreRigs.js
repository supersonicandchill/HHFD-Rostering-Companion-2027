// One-tap "Restore its rigs" for a station that has lost all of its apparatus.
// Seat ids are the ORIGINAL ids, so day boards and rotation entries saved against them line up again.
// Station 22 is restored as it was on screen on 2026-12-20 (Medic 22, Engine 22 with Drive and Jump, Squad 22).
// The Drive seat asks for the Operator cert and Jump asks for none. That is an assumption: change it with Edit seats.
// Other stations are restored to the app's standard rigs.
import { DEFAULT_STATIONS } from "./core.js";

const clone = (x) => JSON.parse(JSON.stringify(x));

export function standardRigs(stationId) {
  const def = DEFAULT_STATIONS.find((s) => s.id === stationId);
  if (!def) return null;
  const units = clone(def.units);
  if (stationId === "s22") {
    return units.filter((u) => u.id !== "u_bat22").map((u) => u.id !== "u_e22" ? u : {
      ...u, minSlots: 2,
      slots: [{ id: "sl_e22p", label: "Drive", requiredCert: "operator" }, { id: "sl_e22f", label: "Jump", requiredCert: null }],
    });
  }
  return units;
}
