// ─── Auto-fill: START the day from the unit on duty ──────────────────────────
// Puts everyone in the shift unit (who is not absent) on duty, then seats them by
// HOME STATION. It never touches backup units (like Medic 24). You adjust afterwards.
import { meetsReq, rankPower, isOfficerRank, RULES } from "./core.js";

export function autoFillDay(roster, stations, shiftUnitKey, existingNotes = "") {
  const crew = roster.filter((e) => e.unit === shiftUnitKey && !e.absence);
  const onDuty = crew.map((e) => e.id);
  const assignments = {};
  const used = new Set();

  stations.forEach((st) => {
    const units = st.units.filter((u) => !u.backup && u.autoFill !== false);
    // people who live at this station, plus rank-restricted units (e.g. Battalion = BC) pull by rank
    const stationPool = crew.filter((e) => e.rank !== "BC" && st.code && String(e.station) === String(st.code));

    // 1) rank-restricted units first (Battalion Chief)
    units.filter((u) => u.onlyRanks?.length).forEach((u) => {
      u.slots.forEach((sl) => {
        const pick = crew.find((e) => !used.has(e.id) && u.onlyRanks.includes(e.rank) && meetsReq(e, sl.requiredCert));
        if (pick) { assignments[sl.id] = pick.id; used.add(pick.id); }
      });
    });

    // 2) everything else: fill the hardest-to-fill seat first
    const open = [];
    units.filter((u) => !u.onlyRanks?.length).forEach((u) => u.slots.forEach((sl) => open.push(sl)));
    const pool = stationPool.filter((e) => !used.has(e.id));
    const okFor = (e, sl) => {
      if (!meetsReq(e, sl.requiredCert)) return false;
      if (!RULES.autoFill?.officersFillOtherSlots && isOfficerRank(e.rank) && sl.requiredCert !== "officer") return false;
      return true;
    };
    while (open.length) {
      const free = pool.filter((e) => !used.has(e.id));
      if (!free.length) break;
      // seat with the fewest possible people goes first
      let bestSlot = null, bestCount = Infinity;
      open.forEach((sl) => {
        const n = free.filter((e) => okFor(e, sl)).length;
        if (n > 0 && n < bestCount) { bestCount = n; bestSlot = sl; }
      });
      if (!bestSlot) break;
      const cands = free.filter((e) => okFor(e, bestSlot));
      const flex = (e) => open.filter((s) => s.id !== bestSlot.id && okFor(e, s)).length;
      cands.sort((a, b) => {
        if (bestSlot.requiredCert === "officer") return rankPower(b.rank) - rankPower(a.rank); // senior officer takes the officer seat
        return flex(a) - flex(b) || rankPower(a.rank) - rankPower(b.rank);                    // keep flexible/senior people free
      });
      const pick = cands[0];
      assignments[bestSlot.id] = pick.id; used.add(pick.id);
      open.splice(open.indexOf(bestSlot), 1);
    }
  });
  return { onDuty, assignments, notes: existingNotes || "" };
}
