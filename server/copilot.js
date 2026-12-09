import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const SYSTEM = readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'prompts/copilot.md'), 'utf8');
const SCENES = ['3d_map_zoom', 'split_screen', 'exit_poll_bars', 'lower_third', 'probability_needle', 'race_bar', 'countdown'];

function compact(snap, pendingCount) {
  const regions = snap.regionMeta.map((m) => {
    const r = snap.regions[m.id], t = Object.values(r.votes).reduce((a, b) => a + b, 0);
    const shares = Object.fromEntries(Object.entries(r.votes).map(([k, v]) => [k, t ? +(v / t * 100).toFixed(2) : 0]));
    return { id: m.id, name: m.name, processed: r.processed, turnout: r.turnout, shares };
  });
  return { regions, national: snap.national, prediction: snap.prediction, pending_moderation: pendingCount };
}

const pct = (n) => (Number.isFinite(n) ? n.toFixed(1) : '0.0');

// Резервный режим без LLM: ключевые слова → шаблон. Гарантирует работу эфира без интернета/ключа.
function fallback(prompt, snap, pendingCount) {
  const p = prompt.toLowerCase();
  const tot = Object.values(snap.national).reduce((a, b) => a + b, 0);
  const lead = Object.entries(snap.national).sort((a, b) => b[1] - a[1])[0] || ['A', 0];
  const region = snap.regionMeta.find((m) => p.includes(m.name.toLowerCase().slice(0, 5)) || p.split(/\s+/).includes(m.id.toLowerCase()));
  let scene = 'exit_poll_bars';
  if (/карт|област|регіон|регион/.test(p) || region) scene = '3d_map_zoom';
  if (/порівн|сравн|split/.test(p)) scene = 'split_screen';
  if (/голк|игл|ймовір|вероят/.test(p)) scene = 'probability_needle';
  if (/гонк|50/.test(p)) scene = 'race_bar';
  if (/титр|нижн|lower/.test(p)) scene = 'lower_third';
  const procAvg = snap.regionMeta.reduce((a, m) => a + snap.regions[m.id].processed * m.weight, 0) /
    snap.regionMeta.reduce((a, m) => a + m.weight, 0);
  const name = (id) => snap.candidates.find((c) => c.id === id)?.name || id;
  return {
    scene_type: scene,
    requires_moderation: pendingCount > 0,
    alert_message: pendingCount > 0 ? `Є ${pendingCount} пакет(ів), що потребують перевірки редактором` : '',
    on_air_texts: {
      headline: (region ? region.name : 'ХІД ПІДРАХУНКУ').toUpperCase().slice(0, 40),
      subheadline: `Оброблено ≈${pct(procAvg)}% протоколів`.slice(0, 70),
      ticker_text: tot ? `${name(lead[0])} лідирує: ${pct((lead[1] / tot) * 100)}% голосів • оброблено ≈${pct(procAvg)}% протоколів` : 'Очікуємо перші дані ЦВК'
    },
    visual_config: { focus_region: region?.id || 'ALL', highlight_candidate: lead[0], animation_style: 'smooth_morph', color_scheme: 'default_brand' },
    data_payload: {}
  };
}

export async function buildScene(prompt, snap, pendingCount) {
  const key = process.env.ANTHROPIC_API_KEY;
  let out = null;
  if (key) {
    try {
      const res = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        signal: AbortSignal.timeout(6000),
        headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
        body: JSON.stringify({
          model: process.env.AI_MODEL || 'claude-sonnet-4-5', max_tokens: 800, system: SYSTEM,
          messages: [{ role: 'user', content: JSON.stringify({ live_election_data: compact(snap, pendingCount), producer_prompt: prompt }) }]
        })
      });
      const j = await res.json();
      const text = j.content?.[0]?.text?.replace(/```json|```/g, '').trim();
      out = JSON.parse(text);
      if (!SCENES.includes(out.scene_type)) out = null;
    } catch (e) { console.warn('[copilot] LLM недоступен, fallback:', e.message); }
  }
  out ||= fallback(prompt, snap, pendingCount);
  if (pendingCount > 0) out.requires_moderation = true; // жёсткое правило независимо от LLM
  return out;
}
