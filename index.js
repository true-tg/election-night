import express from 'express';
import http from 'node:http';
import { Server } from 'socket.io';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { REGIONS } from './regions.js';
import { validatePacket } from './validator.js';
import { applyPacket, getRegion, hasRegion, snapshot, setExitpoll, releaseExitpoll } from './state.js';
import { buildScene } from './copilot.js';

const PORT = process.env.PORT || 3000;
const INGEST_KEY = process.env.INGEST_KEY || 'dev-key';
const CONTROL_TOKEN = process.env.CONTROL_TOKEN || 'dev';

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { origin: '*' } });
app.use(express.json({ limit: '1mb' }));
app.use(express.static(join(dirname(fileURLToPath(import.meta.url)), '../web')));

// ---- эфирное состояние ----
let preview = null, program = null, frozen = false, frozenSnap = null, seq = 0;
const history = [];                 // стек для Ctrl+Z
const pending = new Map();          // id -> { packet, flags }
const pendingList = () => [...pending.entries()].map(([id, v]) => ({ id, ...v }));
const liveSnap = () => (frozen ? frozenSnap : snapshot());
const broadcastData = () => io.emit('data', liveSnap());
const control = io.of('/control');
control.use((s, next) => (s.handshake.auth?.token === CONTROL_TOKEN ? next() : next(new Error('unauthorized'))));
const status = () => ({ frozen, pending: pendingList(), previewScene: preview, programScene: program });

// ---- REST: приём данных ----
app.post('/api/ingest', (req, res) => {
  if (req.get('x-api-key') !== INGEST_KEY) return res.status(401).json({ error: 'bad key' });
  const p = req.body;
  if (!hasRegion(p?.region)) return res.status(400).json({ error: 'unknown region' });
  const flags = validatePacket(p, getRegion(p.region));
  if (flags.length) {
    const id = `p${++seq}`;
    pending.set(id, { packet: p, flags, ts: Date.now() });
    control.emit('alert', { id, region: p.region, flags });
    control.emit('pending', pendingList());
    return res.status(202).json({ status: 'requires_moderation', id, flags });
  }
  applyPacket(p, p.source || 'api');
  broadcastData();
  res.json({ status: 'accepted' });
});

app.post('/api/exitpoll', (req, res) => {
  if (req.get('x-api-key') !== INGEST_KEY) return res.status(401).json({ error: 'bad key' });
  setExitpoll(req.body);           // данные под эмбарго до EXITPOLL_RELEASE_AT
  res.json({ status: 'embargoed' });
});

app.get('/api/state', (_q, r) => r.json(liveSnap()));
app.get('/api/time', (_q, r) => r.json({ now: Date.now() })); // для синхронизации таймера в браузерах

// эмбарго экзит-полов: проверка раз в 100 мс (точность < 1 с при NTP-синхронизированном сервере)
let released = false;
setInterval(() => {
  const at = process.env.EXITPOLL_RELEASE_AT && Date.parse(process.env.EXITPOLL_RELEASE_AT);
  if (at && !released && Date.now() >= at) { released = true; releaseExitpoll(); broadcastData(); control.emit('log', 'Екзит-поли розблоковано'); }
}, 100);

// ---- рендер-клиенты (browser source) ----
io.on('connection', (s) => {
  s.emit('init', { data: liveSnap(), preview, program });
});

// ---- пульт режиссёра ----
control.on('connection', (s) => {
  s.emit('init', { data: liveSnap(), ...status() });

  s.on('scene:build', async (prompt, ack) => {
    const scene = await buildScene(String(prompt || ''), snapshot(), pending.size);
    preview = scene; io.emit('scene', { view: 'preview', scene }); control.emit('status', status());
    ack?.(scene);
  });
  s.on('scene:set', (scene) => { preview = scene; io.emit('scene', { view: 'preview', scene }); control.emit('status', status()); });

  s.on('take', () => {
    if (!preview) return;
    if (preview.requires_moderation && pending.size) return s.emit('error_msg', 'Є непідтверджені дані — TAKE заблоковано');
    if (program) history.push(program);
    program = preview; io.emit('scene', { view: 'program', scene: program });
    control.emit('status', status());
  });
  s.on('out', () => { if (program) history.push(program); program = null; io.emit('scene', { view: 'program', scene: null }); control.emit('status', status()); });
  s.on('undo', () => { const prev = history.pop(); if (prev) { program = prev; io.emit('scene', { view: 'program', scene: program }); control.emit('status', status()); } });
  s.on('panic', () => { program = null; preview = null; io.emit('scene', { view: 'program', scene: null }); io.emit('scene', { view: 'preview', scene: null }); control.emit('status', status()); });

  s.on('freeze', (on) => {
    frozen = on ?? !frozen; frozenSnap = frozen ? structuredClone(snapshot()) : null;
    broadcastData(); control.emit('status', status());
  });

  // ручной оверрайд: правка цифр с клавиатуры в обход API (журналируется)
  s.on('override', (p, ack) => {
    if (!hasRegion(p?.region)) return ack?.({ error: 'unknown region' });
    applyPacket(p, 'manual-override'); broadcastData(); ack?.({ ok: true });
  });
  s.on('moderation', ({ id, approve }) => {
    const item = pending.get(id); if (!item) return;
    if (approve) { applyPacket(item.packet, 'moderated'); broadcastData(); }
    pending.delete(id); control.emit('pending', pendingList()); control.emit('status', status());
  });
  s.on('inline-edit', ({ path, value }) => { // правка текста прямо в Preview
    if (!preview) return;
    const [a, b] = path.split('.'); if (preview[a]) preview[a][b] = value;
    io.emit('scene', { view: 'preview', scene: preview });
  });
});

server.listen(PORT, () => {
  console.log(`Ніч виборів → http://localhost:${PORT}/control.html  (token: ${CONTROL_TOKEN})`);
  console.log(`Browser Source для vMix/OBS → http://localhost:${PORT}/render.html?view=program`);
});
