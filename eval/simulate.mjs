// Day-by-day model of how many pens a course actually consumes.
// Deliberately written without the engine's closed-form arithmetic: it opens a pen when the last one
// is empty or past its in-use window, so a disagreement with the engine is a real disagreement.
export function simulatePens(mol, strengthMg, weeks) {
  const pres = mol.presentations.find((p) => p.strengthMg === strengthMg);
  if (!pres) throw new Error(`no presentation for ${mol.id} at ${strengthMg} mg`);
  const weekly = mol.frequency === "weekly";
  let pens = 0;
  let dosesLeft = 0;
  let daysSinceOpen = 0;
  for (let week = 0; week < weeks; week++) {
    for (let d = 0; d < 7; d++) {
      if (weekly && d !== 0) continue;
      const expired = pres.inUseDays !== null && daysSinceOpen >= pres.inUseDays;
      if (dosesLeft <= 0 || expired) {
        pens += 1;
        dosesLeft = pres.dosesPerPen;
        daysSinceOpen = 0;
      }
      dosesLeft -= 1;
      daysSinceOpen += weekly ? 7 : 1;
    }
  }
  return pens;
}

export function simulatePlan(mol, path) {
  return path.map(([strengthMg, weeks]) => [strengthMg, weeks, simulatePens(mol, strengthMg, weeks)]);
}
