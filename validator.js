// ИИ/правила-валидатор входящих пакетов. Возвращает список флагов аномалий.
// Пакет: { region, processed(0-100), turnout(0-100), votes:{A:n,...}, percents?:{A:%,...} }
const sum = (o) => Object.values(o || {}).reduce((a, b) => a + b, 0);

export function validatePacket(p, prev) {
  const flags = [];
  if (!p || typeof p.region !== 'string') return ['Невалідний пакет: немає region'];
  if (typeof p.processed !== 'number' || p.processed < 0 || p.processed > 100)
    flags.push(`Оброблено протоколів поза межами 0–100%: ${p.processed}`);
  if (p.turnout != null && (p.turnout < 0 || p.turnout > 100))
    flags.push(`Явка поза межами 0–100%: ${p.turnout}%`);
  for (const [k, v] of Object.entries(p.votes || {}))
    if (!Number.isFinite(v) || v < 0) flags.push(`Некоректні голоси для ${k}: ${v}`);
  if (p.percents) {
    const s = sum(p.percents);
    if (Math.abs(s - 100) > 0.5) flags.push(`Сума відсотків ${s.toFixed(2)}% ≠ 100% (±0.5)`);
  }
  if (prev) {
    if (p.processed < prev.processed) flags.push(`Оброблено зменшилось: ${prev.processed}% → ${p.processed}%`);
    const prevTotal = sum(prev.votes), newTotal = sum(p.votes);
    if (newTotal < prevTotal) flags.push('Загальна кількість голосів зменшилась');
    if (prev.processed >= 5 && p.processed > prev.processed) {
      const expected = (prevTotal / prev.processed) * (p.processed - prev.processed);
      if (newTotal - prevTotal > 3 * expected + 1000)
        flags.push(`Різкий стрибок голосів: +${newTotal - prevTotal}, очікувалось ≈${Math.round(expected)}`);
    }
  }
  return flags;
}
