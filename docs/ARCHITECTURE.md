# Архітектура

Чотири незалежні модулі, зв'язані шиною даних (Socket.io; для кластера — Redis adapter).

1. **Data Ingestion Hub** (`server/index.js`, `validator.js`) — REST `/api/ingest` (WebSocket-джерела додаються аналогічно).
   Валідатор позначає пакети «Потребує перевірки редактором» до виходу в ефір. Зараз — правила; ML-детектор аномалій
   підключається в `validatePacket` як ще один генератор флагів.
2. **Web Rendering Engine** (`web/render.*`) — прозорий фон, GSAP, easing `cubic-bezier(.16,1,.3,1)` (`expo.out`),
   «раскрытие из плюса», odometer, імпульс на стрибку. Для 3D-карти замініть `sceneMap` на React Three Fiber.
   Захоплення в мікшері: Browser Source → NDI/SRT (<100 мс).
3. **AI Co-Pilot & Generative Engine** (`server/copilot.js`, `prompts/copilot.md`, `predictor.js`) —
   LLM повертає JSON-сцену; жорсткі правила (модерація, whitelist `scene_type`) виконує сервер, а не модель.
   `predictor.js` — Monte-Carlo «ігла»: коррельований національний зсув + регіональний шум, що спадає зі зростанням % протоколів.
4. **Director Control Room** (`web/control.*`) — Preview (зелений) / Program (червоний), чергa модерації, hotkeys, freeze, panic.

## Фази ночі
* **20:00** — сцена `countdown` (NTP-час сервера через `/api/time`), ембарго екзит-полів знімається на `EXITPOLL_RELEASE_AT`.
* **21:00–04:00** — карта (насиченість ∝ % протоколів), «гонка до 50 %», ігла, ІІ-титри.
* **AR/тотеми** — окремий клієнт `render.html` із даними з того ж сокета + трекінг камер (поза MVP).

## Fail-safe
Service Worker, localStorage-кеш, freeze, ручний override, PANIC, відкат Ctrl+Z.

## Дорожня карта до продакшену
React + R3F, GeoJSON-карта, Redis, PyMC-сервіс прогнозу (`POST /predict` → `{pA}`), автентифікація джерел, LiveKit/WebRTC, Stream Deck (WebSocket → `scene:build`/`take`).
