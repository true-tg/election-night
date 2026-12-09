import { REGIONS, CANDIDATES } from './regions.js';
import { winProbability, nationalTotals } from './predictor.js';

const regions = Object.fromEntries(REGIONS.map((r) => [r.id, { processed: 0, turnout: 0, votes: {}, updatedAt: null }]));
const log = [];
let exitpoll = null;          // { groups:[{name, values:{A:%,...}}], released:boolean }
let lastPrediction = { pA: 0.5 };

export const getRegion = (id) => regions[id];
export const hasRegion = (id) => id in regions;

export function applyPacket(p, source = 'api') {
  regions[p.region] = { processed: p.processed, turnout: p.turnout ?? regions[p.region].turnout,
    votes: { ...p.votes }, updatedAt: Date.now() };
  log.unshift({ t: Date.now(), region: p.region, processed: p.processed, source });
  if (log.length > 200) log.pop();
  lastPrediction = winProbability(regions, REGIONS, 1500);
}

export function setExitpoll(data) { exitpoll = { ...data, released: false }; }
export function releaseExitpoll() { if (exitpoll) exitpoll.released = true; return exitpoll; }

export function snapshot() {
  return {
    ts: Date.now(),
    candidates: CANDIDATES,
    regionMeta: REGIONS,
    regions,
    national: nationalTotals(regions),
    prediction: lastPrediction,
    exitpoll: exitpoll?.released ? exitpoll : null,
    log: log.slice(0, 30)
  };
}
