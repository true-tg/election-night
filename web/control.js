const $ = (s) => document.querySelector(s);
const token = localStorage.getItem('ctl') || prompt('Control token') || '';
localStorage.setItem('ctl', token);
const socket = io('/control', { auth: { token } });
socket.on('connect_error', (e) => { $('#api').textContent = 'API: ' + e.message; localStorage.removeItem('ctl'); });
socket.on('connect', () => ($('#api').textContent = 'API: OK'));
socket.on('disconnect', () => ($('#api').textContent = 'API: OFFLINE'));

// масштаб iframe под размер окна
const fit = () => document.querySelectorAll('.frame').forEach((f) => (f.firstElementChild.style.transform = `scale(${f.clientWidth / 1920})`));
addEventListener('resize', fit); setTimeout(fit, 100);
setInterval(() => ($('#clock').textContent = new Date().toLocaleTimeString('uk-UA')), 250);

let st = { frozen: false };
function renderStatus(s) {
  st = s; $('#freeze').classList.toggle('frozen', s.frozen);
  $('#onair').textContent = s.programScene ? 'ON AIR' : 'OFF AIR'; $('#onair').classList.toggle('on', !!s.programScene);
  $('#alertMsg').textContent = s.previewScene?.alert_message || '';
  $('#alerts').innerHTML = s.pending.map((p) => `<div class="alert">⚡ <b>${p.packet.region}</b>: ${p.flags.join('; ')}<br>
    <button onclick="mod('${p.id}',true)">Підтвердити</button><button onclick="mod('${p.id}',false)">Відхилити</button></div>`).join('');
}
window.mod = (id, approve) => socket.emit('moderation', { id, approve });
socket.on('init', (m) => { renderStatus(m); logData(m.data.log); });
socket.on('status', renderStatus);
socket.on('pending', (p) => renderStatus({ ...st, pending: p }));
socket.on('alert', (a) => new Audio('data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=').play().catch(() => {}));
socket.on('error_msg', (m) => alert(m));
const dataSock = io(); dataSock.on('data', (d) => logData(d.log)); dataSock.on('init', (m) => logData(m.data.log));
function logData(l) { $('#log').innerHTML = (l || []).slice(0, 25).map((x) => `<div>${new Date(x.t).toLocaleTimeString('uk-UA')} ${x.region} ${x.processed}% ${x.source}</div>`).join(''); }

const build = (text) => text && socket.emit('scene:build', text, () => {});
$('#prompt').addEventListener('keydown', (e) => { if (e.key === 'Enter') { build(e.target.value); e.target.value = ''; e.target.blur(); } });
document.querySelectorAll('[data-p]').forEach((b) => (b.onclick = () => build(b.dataset.p)));
$('#take').onclick = () => socket.emit('take'); $('#out').onclick = () => socket.emit('out');
$('#undo').onclick = () => socket.emit('undo'); $('#freeze').onclick = () => socket.emit('freeze');
addEventListener('message', (e) => e.data?.type === 'inline-edit' && socket.emit('inline-edit', e.data));

// PANIC: удержание 0.5 с
let hold; const hb = $('#hold');
hb.onmousedown = () => { hb.querySelector('i').style.transition = 'width .5s linear'; hb.querySelector('i').style.width = '100%';
  hold = setTimeout(() => socket.emit('panic'), 500); };
hb.onmouseup = hb.onmouseleave = () => { clearTimeout(hold); hb.querySelector('i').style.transition = 'none'; hb.querySelector('i').style.width = '0'; };

// голос (Push-to-Talk)
const SR = window.SpeechRecognition || window.webkitSpeechRecognition; let rec;
function voice(on) { if (!SR) return; if (on) { rec = new SR(); rec.lang = 'uk-UA'; rec.onresult = (e) => build(e.results[0][0].transcript); rec.start(); } else rec?.stop(); }

// горячие клавиши
const F = { F1: 'Загальна карта країни', F2: 'Екзит-пол лідерів', F3: 'Гонка до 50%', F4: 'Ігла ймовірності', F5: 'Нижня третина з лідерами' };
addEventListener('keydown', (e) => {
  const typing = ['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName) || document.activeElement.isContentEditable;
  if ((e.key === '/' || (e.ctrlKey && e.key.toLowerCase() === 'k')) && !typing) { e.preventDefault(); $('#prompt').focus(); return; }
  if (e.key === 'Escape') { if (typing) document.activeElement.blur(); else socket.emit('out'); return; }
  if (typing) return;
  if (e.code === 'Space') { e.preventDefault(); socket.emit('take'); }
  else if (F[e.key]) { e.preventDefault(); build(F[e.key]); }
  else if (e.key.toLowerCase() === 't') build(F.F5);
  else if (e.key.toLowerCase() === 'l') socket.emit('freeze');
  else if (e.key.toLowerCase() === 'v' && !e.repeat) voice(true);
  else if (e.ctrlKey && e.key.toLowerCase() === 'z') { e.preventDefault(); socket.emit('undo'); }
  else if (/^[1-9]$/.test(e.key)) { const r = (window.PINNED || ['LVI', 'KYI', 'KHA', 'ODE', 'DNP', 'ZAP', 'DON', 'VIN', 'POL'])[+e.key - 1]; build('Карта області ' + r); }
});
addEventListener('keyup', (e) => e.key.toLowerCase() === 'v' && voice(false));
