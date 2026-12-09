// Симулятор ЦВК: шлёт пакеты в /api/ingest. Раз в ~25 пакетов — намеренная аномалия.
import { REGIONS } from '../server/regions.js';
const base = process.env.URL || 'http://localhost:3000';
const key = process.env.INGEST_KEY || 'dev-key';
const bias = Object.fromEntries(REGIONS.map((r) => [r.id, 0.3 + Math.random() * 0.45])); // доля А
const prog = Object.fromEntries(REGIONS.map((r) => [r.id, 0]));
let n = 0;
setInterval(async () => {
  const r = REGIONS[Math.floor(Math.random() * REGIONS.length)];
  if (prog[r.id] >= 100) return;
  prog[r.id] = Math.min(100, prog[r.id] + 2 + Math.random() * 8);
  const total = Math.round(r.weight * 0.7 * (prog[r.id] / 100));
  const a = Math.round(total * bias[r.id] * 0.85), b = Math.round(total * (1 - bias[r.id]) * 0.85);
  const packet = { source: 'cvk-sim', region: r.id, processed: +prog[r.id].toFixed(1), turnout: ++n % 25 === 0 ? 104 : 55 + Math.random() * 10,
    votes: { A: a, B: b, C: Math.round(total * 0.07), D: Math.round(total * 0.03), O: Math.round(total * 0.05) } };
  try {
    const res = await fetch(base + '/api/ingest', { method: 'POST', headers: { 'content-type': 'application/json', 'x-api-key': key }, body: JSON.stringify(packet) });
    console.log(res.status, r.name, packet.processed + '%');
  } catch (e) { console.error('server down?', e.message); }
}, 700);
