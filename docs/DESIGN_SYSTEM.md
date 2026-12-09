# Дизайн-система «Пульс демократії»

**Метафора:** координатна сітка / приціл; знак «+» — модульний елемент. **Тон:** безсторонній, читабельний зі смартфона і 65″ ТВ.

## Кольори
| Роль | HEX |
|---|---|
| Primary Dark | `#0A0E17` |
| Surface Glass | `#141B29` @85 % + blur 20px |
| Text / Secondary | `#FFFFFF` / `#94A3B8` |
| Brand Red (LIVE, голка) | `#E30613` |
| Broadcast Blue | `#0057B8` |
| Кандидати 1–4 / Інші | `#0072CE` `#FF6B00` `#00A88F` `#8B5CF6` / `#475569` |

UI пульта: фон `#121417`, Preview `#00C853`, Program `#FF1744`, ІІ-інсайт `#FFAB00`, Freeze `#D500F9`.

## Типографіка
Montserrat ExtraBold (заголовки, uppercase) · Roboto Mono/Inter SemiBold з `tabular-nums` (цифри) · Inter Medium 28px (ticker).

## Компоненти
* **Lower Third:** червоний тег + графітовий ярус із білою рамкою 1px, safe area 5 %.
* **Карта:** 0 % — графіт; 1–50 % — колір лідера 40 %; 51–99 % — 80 %; 100 % — 100 % + ✓.
* **Motion:** `cubic-bezier(.16,1,.3,1)`, без відскоків; вхід «з плюса» 0.25 с; odometer 0.4 с + flash.

## Prompt для концепт-арту (Midjourney/Flux)
```
Broadcast TV graphics package for Ukrainian election night show "NICH VYBORIV", sleek modern newsroom style,
deep dark navy background #0A0E17, glassmorphism UI cards, bold red accents #E30613, glowing 3D extruded map of Ukraine
divided by regions in cobalt blue and bright orange, clean geometric sans-serif, data charts, live vote counter,
probability needle gauge, ultra-sharp broadcast design, 16:9
```
