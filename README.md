# Ніч виборів — Election Night Graphics (MVP)

Веб-система ефірної графіки для вечора виборів: приймає дані ЦВК / соціологів, перевіряє їх на аномалії,
малює графіку в браузері (прозорий фон → vMix / OBS / TriCaster) і керується з веб-пульта режиссёра.
Є ІІ-режисер: текстовий або голосовий промпт → готова сцена в Preview.

```
ЦВК / екзит-поли / кореспонденти ──REST──► Ingestion + Validator ──► State + Predictor (Monte-Carlo)
                                                    │                        │
                                         «Потребує перевірки»          Socket.io
                                                    ▼                        ▼
                                    Director Control Room  ◄──►  render.html (Preview / Program)
                                    (+ AI Copilot, hotkeys)       └► Browser Source у vMix/OBS
```

## Швидкий старт

```bash
cp .env.example .env     # (необов'язково) додайте ANTHROPIC_API_KEY
npm install
npm start                # → http://localhost:3000
npm run simulate         # в іншому терміналі: симулятор ЦВК (з аномаліями)
npm test
```

| URL | Призначення |
|---|---|
| `/control.html` | Пульт продюсера (токен за замовчуванням: `dev`) |
| `/render.html?view=program` | Browser Source для ефіру, 1920×1080, 60 fps, прозорий фон |
| `/render.html?view=preview` | Те саме для Preview |

**vMix/OBS:** додайте Browser Source / Web Browser з URL `render.html?view=program`, розмір 1920×1080, FPS 60.
Вихід далі — NDI/SRT засобами мікшера.

## REST API

```bash
curl -X POST localhost:3000/api/ingest -H 'x-api-key: dev-key' -H 'content-type: application/json' \
  -d '{"region":"LVI","processed":40,"turnout":58.2,"votes":{"A":210000,"B":150000,"C":20000}}'
```
Аномалія (явка > 100 %, сума % ≠ 100, різкий стрибок, зменшення `processed`) → HTTP 202, пакет іде в чергу
модерації, а **TAKE блокується**, доки редактор не підтвердить/відхилить пакет.
`POST /api/exitpoll` — екзит-поли під ембарго до `EXITPOLL_RELEASE_AT`.

## Гарячі клавіші
`Space` TAKE · `Esc` OUT · `/` або `Ctrl+K` промпт · `V` (утримувати) голос · `F1–F5` пресети ·
`T` титр · `L` freeze · `1–9` зум по областях · `Ctrl+Z` відкат · PANIC — утримувати 0.5 с.

## Fail-safe
* Service Worker + `localStorage`: рендер продовжує малювати останні дані при втраті мережі.
* Ручний override: подія `override` на сокеті пульта застосовує цифри в обхід API (журналюється).
* Без ключа LLM ІІ-режисер працює в rule-based режимі.

## Структура
```
server/    index.js (REST+Socket.io) · validator.js · predictor.js · copilot.js · state.js · prompts/
web/       render.html/js (графічне ядро) · control.html/js (пульт) · sw.js · theme.css
scripts/   simulate.js      test/   node --test      docs/   архітектура, воркфлоу, дизайн-система
```

## Що це MVP і що далі
* Карта — схематична тайл-карта; для продакшену підключіть GeoJSON областей + Three.js/R3F екструзію (див. `docs/ARCHITECTURE.md`).
* Прогноз — спрощений Monte-Carlo; замініть байєсівською моделлю (PyMC) окремим сервісом.
* Масштабування на кілька вузлів: Redis adapter для Socket.io.
* Перед ефіром: автентифікація джерел, HTTPS, резервний інстанс, репетиція з симулятором.
* Назви «1+1», логотипи та брендбук — власність каналу; у репозиторії лише нейтральна палітра (`theme.css`).
