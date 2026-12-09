// Упрощённая «игла вероятности»: Monte Carlo поверх уже посчитанных протоколов.
// Для продакшена замените на байесовскую иерархическую модель (PyMC) — см. docs/ARCHITECTURE.md.
const gauss = () => { let u = 0, v = 0; while (!u) u = Math.random(); while (!v) v = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
const tot = (o) => Object.values(o).reduce((a, b) => a + b, 0);

export function nationalTotals(regions) {
  const t = {};
  for (const r of Object.values(regions)) for (const [k, v] of Object.entries(r.votes)) t[k] = (t[k] || 0) + v;
  return t;
}

// P(A обгонит B) при заданных данных. runs=2000 достаточно для 60 FPS-иглы.
export function winProbability(regions, regionMeta, runs = 2000, a = 'A', b = 'B') {
  const nat = nationalTotals(regions), natAB = (nat[a] || 0) + (nat[b] || 0);
  if (natAB === 0) return { pA: 0.5, simulated: 0 };
  const natShare = (nat[a] || 0) / natAB;
  let wins = 0;
  for (let i = 0; i < runs; i++) {
    const swing = gauss() * 0.015; // коррелированный общенациональный сдвиг
    let va = 0, vb = 0;
    for (const m of regionMeta) {
      const r = regions[m.id] || { processed: 0, votes: {} };
      const ca = r.votes[a] || 0, cb = r.votes[b] || 0, counted = ca + cb;
      va += ca; vb += cb;
      const remainingFrac = (100 - r.processed) / 100;
      const expectedAB = r.processed > 0 ? (counted / r.processed) * (100 - r.processed) : m.weight * 0.75;
      if (remainingFrac <= 0 || expectedAB <= 0) continue;
      const base = counted > 0 ? ca / counted : natShare;
      const sd = 0.12 / Math.sqrt(1 + r.processed / 5); // чем больше посчитано, тем меньше неопределённость
      const s = Math.min(1, Math.max(0, base + swing + gauss() * sd));
      va += expectedAB * s; vb += expectedAB * (1 - s);
    }
    if (va > vb) wins++;
  }
  return { pA: wins / runs, simulated: runs };
}
export { tot };
