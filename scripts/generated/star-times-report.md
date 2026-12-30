# Star time thresholds — model and summary

Generated: 2026-12-30T14:27:04.460Z
Data: `scripts/generated/star-times.json` (330 entries, ids 1..330).

Thresholds are **3★ / 2★ / 1★ completion-time limits in milliseconds** (faster than the limit earns that many stars). All values are integers in ms, strictly `three < two < one`.

## 1. Model (how 3★ seconds are computed)

The model estimates a **first-time human solve time on a phone** (reading the board + finding the cut + tracing it), from the board's actual structure:

```
pathWork = 1.4·steps + 5.0·turns + 1.5·upSteps
T3(s)    = READ[size] + pathWork · SCALE[size] · COLOR[colors] · MODE · NEAR
```

* **steps / turns** — taken from the reference `solution`; for «Натрое» both lines (`cuts[0]` + `cuts[1]`) are **summed** (the player must draw both before any feedback).
* **upSteps** — steps that go *against* the start→end direction (backtracking/snaking; small extra penalty, 0–3 per level).
* **READ[size]** — fixed orientation/scan overhead before any path work: 3×3 = 4.5 s, 4×4 = 7.0 s, 6×6 = 9.0 s, 8×8 = 17.0 s.
* **SCALE[size]** — scales path work by board search space / touch precision: 3×3 = 0.70, 4×4 = 0.60, 6×6 = 1.00, 8×8 = 1.86. (Equal-area cut counts between the notches: 4×4 ≈ 1–4, 6×6 classic ≈ 540–1890, 6×6 monoliths ≈ 20–720, 8×8 ≈ 0.12–58 million.)
* **COLOR[colors]** — 2 → 0.86, 3 → 0.94, 4 → 1.00, 5 → 1.14 (each extra color is one more balance constraint to track; 5-color levels have small 3/4/5-cell counts per half and were not penalised in the old `difficulty`).
* **MODE**:
  * classic: `1`
  * blocks (monoliths): `1 + 0.08·blocks + 0.12·loadBearing − 0.025·anchors` (each monolith adds routing constraints; `loadBearing` = the board without monoliths has 2+ cuts, so the player must actively use the monoliths to eliminate alternatives; `anchorBlocks` = monolith holding exactly half of one color, which fixes that color's allocation and helps).
  * tri («Натрое»): `1.24` base (planning two non-crossing lines and three-way balance, with validation only after both lines are complete), `×0.93` if either line is straight (0 turns), `×1.05` if the colour split into thirds is non-uniform (e.g. 5/4/3 or 4/3/3/2).
* **NEAR** (classic & monoliths only): `1 + 0.06 · clamp(log10(1 + nearMiss) − groupMean, ±1.2)`, where **nearMiss** is the number of equal-area cuts between the notches that miss balance by exactly one cell in one direction in a single pair of colours (one colour +1, another −1) — DP-counted for every non-tri level (274 levels; validated against brute-force enumeration on all eight 4×4 levels). It is normalised to the mean of the level's `size | mode | colours` group, so it gives at most ±7% and mostly separates levels with otherwise identical metrics (e.g. #270 vs #271, #320 vs #322). «Натрое» has no NEAR term.

### 2★ and 1★ multipliers

```
r2(t) = clamp(1.88 − 0.0011·(t − 10), 1.62, 1.88)   → two = ceil(three · r2, 0.5 s)
r1(t) = clamp(3.05 − 0.0028·(t − 10), 2.50, 3.05)   → one = ceil(three · r1, 1 s)
```

Ratios shrink gently as the level gets longer: easy levels ×1.88 / ×3.05, typical 6×6 (60 s) ×1.83 / ×2.91, 8×8 (150 s) ×1.73 / ×2.66, hardest (240 s) ×1.63 / ×2.50. Across all 330 levels: 2★/3★ ∈ [1.63, 1.92], 1★/3★ ∈ [2.50, 3.14]. 3★ is rounded to the nearest 0.5 s; 2★ is rounded **up** to 0.5 s and 1★ **up** to 1 s (so the ratios never dip below the intended multipliers), then stored in ms.

### Calibration anchors (3★)

| Anchor | Target | Model result |
|---|---|---|
| Trivial 4×4 straight cut (id 1) | 10–20 s | **12 s** (manual, model 10.2 s) |
| Other 4×4 classic (ids 2–4) | — | 28–31.5 s |
| 4×4 monoliths (ids 5–8) | — | 29–36 s |
| 3×3 «Натрое» (ids 9–10) | ~10–15 s | 10.5–11 s |
| Average 6×6 classic | 45–75 s | 4-colour medians 52.5 / 60 / 67 s by chapter; 5-colour median 68.3 s; overall 6×6 classic range 33–88.5 s |
| Hard 6×6: tri / monoliths / five-colour | 90–150 s | tri 81–150 s (median 113); monoliths 63.5–123.5 s (median 88.5); five-colour up to 88.5 s (median 68.3) |
| 8×8 | 100–200 s+ | 98–239 s (medians by group: 131.5 / 147.3 / 154 s) |
| Global 3★ range | 8–600 s | 10.5 s (id 10) … 239 s (id 330) |

## 2. Group summaries (seconds; min / median / max)

### By board size and mode (with colour count)

| Group | n | 3★ min / med / max | 2★ min / med / max | 1★ min / med / max |
|---|---:|---|---|---|
| 3×3 · tri | 2 | 10.5 / 10.8 / 11 | 20 / 20.5 / 21 | 33 / 33.5 / 34 |
| 4×4 · classic · 3 цв. | 2 | 12 / 20 / 28 | 23 / 37.8 / 52.5 | 37 / 60.5 / 84 |
| 4×4 · classic · 4 цв. | 1 | 31.5 / 31.5 / 31.5 | 58.5 / 58.5 / 58.5 | 95 / 95 / 95 |
| 4×4 · classic · 5 цв. | 1 | 28.5 / 28.5 / 28.5 | 53.5 / 53.5 / 53.5 | 86 / 86 / 86 |
| 4×4 · blocks · 3 цв. | 3 | 29 / 33.5 / 36 | 54 / 62.5 / 67 | 87 / 100 / 108 |
| 4×4 · blocks · 4 цв. | 1 | 35 / 35 / 35 | 65 / 65 / 65 | 105 / 105 / 105 |
| 6×6 · classic · 4 цв. | 160 | 33 / 61 / 72 | 61.5 / 111.5 / 130.5 | 99 / 178 / 208 |
| 6×6 · classic · 5 цв. | 24 | 33 / 68.3 / 88.5 | 61.5 / 124 / 159 | 99 / 197.5 / 251 |
| 6×6 · blocks · 3 цв. | 6 | 75.5 / 93 / 113.5 | 137 / 166.5 / 200.5 | 217 / 262.5 / 314 |
| 6×6 · blocks · 4 цв. | 15 | 63.5 / 88.5 / 123.5 | 116 / 159 / 217 | 185 / 251 / 338 |
| 6×6 · tri | 54 | 81 / 113 / 150 | 146 / 199.8 / 259 | 231 / 312.5 / 399 |
| 8×8 · classic · 4 цв. | 25 | 98 / 131.5 / 208 | 175 / 230 / 346 | 275 / 357 / 520 |
| 8×8 · classic · 5 цв. | 24 | 111 / 147.3 / 239 | 196.5 / 254.8 / 389.5 | 308 / 393 / 598 |
| 8×8 · blocks · 4 цв. | 12 | 110 / 154 / 212.5 | 195 / 265.5 / 352.5 | 305 / 408 / 532 |

### By chapter

| Chapter | n | 3★ min / med / max | 2★ min / med / max | 1★ min / med / max |
|---|---:|---|---|---|
| 1 · Первые шаги (4×4 classic) | 4 | 12 / 28.3 / 31.5 | 23 / 53 / 58.5 | 37 / 85 / 95 |
| 2 · Монолиты 4×4 | 4 | 29 / 34.3 / 36 | 54 / 63.8 / 67 | 87 / 102.5 / 108 |
| 3 · Натрое 3×3 | 2 | 10.5 / 10.8 / 11 | 20 / 20.5 / 21 | 33 / 33.5 / 34 |
| 4 · 6×6: основы | 80 | 33 / 54.3 / 129 | 61.5 / 99.5 / 226 | 99 / 159.5 / 351 |
| 5 · 6×6: тонкости | 79 | 48 / 64.5 / 140 | 88.5 / 117.5 / 243.5 | 142 / 187 / 377 |
| 6 · 6×6: мастерство | 79 | 57.5 / 68.5 / 150 | 105.5 / 124.5 / 259 | 168 / 198 / 399 |
| 7 · Монолиты 6×6 (глава) | 21 | 63.5 / 88.5 / 123.5 | 116 / 159 / 217 | 185 / 251 / 338 |
| 8 · Большое поле 8×8 | 61 | 98 / 147 / 239 | 175 / 254.5 / 389.5 | 275 / 392 / 598 |

## 3. Difficulty field, outliers and manual adjustments

**What the existing `difficulty` field is (and why it was not used as the primary driver):**
`difficulty` is a deterministic formula over steps, turns, colour count and monolith flags (0.35/step, 0.22/turn on 6×6, +0.5 for ≥4 colours, +0.5…+1.3 for monoliths; 8×8 starts from 5.4). It ignores board size beyond a base offset, counts one turn as only ~1.6 steps (0.22 vs 0.35), whereas players branch at **turns** (here 5.0 s/turn vs 1.4 s/step ≈ 3.6 steps per turn), has no 5-colour premium, no notion of near-miss cuts and no notion of two lines. It was used only as a cross-check (levels are ordered by it inside each chapter).

**«Натрое» difficulty is a formula artifact.** Tri `difficulty` was produced by linearly stretching a narrow raw score to 4.0–7.2 (3×3 tri: 1.0/1.2), computed only from the *first* cut plus weak turn weight, with −0.25 per straight line and −0.9 for 2 colours. As a result ids **11–12** (two winding 10-step lines, 6+8 turns, 3 colours) carry `difficulty 3.2` but are structurally as hard as the last tri levels (123–129 s for 3★), whereas ids **13–14** (one straight 6-step line) get 81–95.5 s despite higher `difficulty`. No adjustment was made — the thresholds follow both lines' length/turns, colours, straight-line help and non-uniform thirds. The same artifact explains the 32 adjacent-order inversions of T3 vs `difficulty` (difficulty rises while T3 falls): 17 sit at tri↔classic boundaries inside chapters 4–6 (e.g. id 15 tri 86.5 s → id 16 classic 33 s); the other 15 are tri-internal or mode-boundary cases: #4→#5 (classic/4c 31.5→29 s), #7→#8 (blocks/3c 36→35 s), #12→#13 (tri/3c 129→81 s), #14→#15 (tri/4c 95.5→86.5 s), #35→#36 (tri/2c 103→96.5 s), #53→#54 (tri/3c 95→92.5 s), #219→#220 (tri/4c 123.5→110.5 s), #247→#248 (tri/4c 149.5→146 s), #259→#260 (blocks/3c 100.5→87.5 s), #261→#262 (blocks/4c 90→88.5 s), #279→#280 (classic/5c 115.5→110 s), #298→#299 (classic/5c 149→135 s), #300→#301 (classic/5c 153.5→144.5 s), #314→#315 (classic/5c 173.5→148.5 s), #318→#319 (blocks/4c 182.5→181.5 s).

**`meta.attempts` is not a solution count.** For classic levels it is the number of random generation attempts until a unique-solution board was found (e.g. id 117: 1 attempt, id 57: 3257 attempts; all 274 non-tri levels were re-verified by DP to have exactly 1 valid cut). It was deliberately not used.

**Outlier handling that is already in the model (no manual edits):**
* Long but low-turn 6×6 classic paths — ids **131–134** (14 steps, 4 turns, d 6.0) get ~48–48.5 s, below 6-turn peers (~59–62 s, d 6.1): a long staircase is easier to trace than a tight zigzag. Conversely tight high-turn paths with few steps — ids **85–88** (10 steps, 8 turns, d 5.5 → ~63 s) and 5-colour zigzags **218**, **246** (10 turns, d 6.6/7.0 → 84–89 s) sit above their `difficulty` neighbours.
* 8×8 monolith **320** (3 monoliths incl. a 6×1 bar; only 122k equal-area cuts, 14 near-misses → NEAR −7.2%) lands at 178 s, below 3-block 12-turn **322** (212.5 s) and slightly below 10-turn **319** (181.5 s), although all three are labelled `difficulty 10`.
* Largest NEAR shifts: #320 -7.2%, #271 -6.9%, #312 +6.6%, #318 +5.8%, #287 -5.4%, #275 -5.2% (clamped at ±7.2%). Other examples: #270 105.5 s vs #271 98 s (identical steps/turns/colours, near-miss counts 7289 vs 241; #271 is also the minimum 8×8).
* Hardest 6×6 monoliths **267–269** (16 steps, 12 turns, 3 monoliths, load-bearing) reach 113.5–123.5 s; the hardest classic 6×6 is **246** (88.5 s). Tri maximum is **172** (150 s), tri minimum **13** (81 s).

**Manual adjustment (1 level):**
* **id 1** — model 10.2 s → **12.0 s** (2★ 23 s, 1★ 37 s). It is the first level of the game: the model value sits at the very bottom edge of the 10–20 s anchor, and a first-time player also discovers the drag gesture here. (Model values were kept for all other 329 levels.)

## 4. Validation

* `star-times.json`: version 1, 330 entries, ids exactly 1..330 (unique, sorted), all fields integers, `three < two < one` for every level.
* 3★ range 10500 … 239000 ms (10.5–239 s); no value below 8 s or above 600 s; 2★ max 389.5 s; 1★ max 598 s.
* Ratios: 2★/3★ 1.63–1.92; 1★/3★ 2.50–3.14.
* Every 3★/2★ value is a multiple of 500 ms, every 1★ value is a whole number of seconds.
* Independent checks performed while building the model: DP `valid = 1` for all 274 non-tri levels; near-miss counts matched exhaustive subset enumeration on all eight 4×4 levels.

## Appendix — 3★ thresholds (s) for all ids

1:12 · 2:28.5 · 3:28 · 4:31.5 · 5:29 · 6:33.5 · 7:36 · 8:35 · 9:11 · 10:10.5
11:123 · 12:129 · 13:81 · 14:95.5 · 15:86.5 · 16:33 · 17:35 · 18:33 · 19:109 · 20:107.5
21:44 · 22:42.5 · 23:43 · 24:43 · 25:42.5 · 26:43 · 27:43 · 28:44 · 29:42.5 · 30:43
31:43 · 32:43 · 33:48 · 34:91 · 35:103 · 36:96.5 · 37:44 · 38:45 · 39:49.5 · 40:114.5
41:106 · 42:53 · 43:54 · 44:54 · 45:52.5 · 46:52.5 · 47:52 · 48:52.5 · 49:52.5 · 50:53
51:53.5 · 52:89 · 53:95 · 54:92.5 · 55:45.5 · 56:46 · 57:46.5 · 58:46.5 · 59:47 · 60:52
61:101.5 · 62:104 · 63:108.5 · 64:90 · 65:55.5 · 66:54 · 67:54.5 · 68:54 · 69:54.5 · 70:54.5
71:54 · 72:54 · 73:54 · 74:54.5 · 75:54.5 · 76:54.5 · 77:55 · 78:56 · 79:62.5 · 80:64.5
81:107.5 · 82:105 · 83:107.5 · 84:103 · 85:63 · 86:63 · 87:62 · 88:63 · 89:119 · 90:118.5
91:56 · 92:56 · 93:55 · 94:55.5 · 95:55.5 · 96:55.5 · 97:55.5 · 98:57 · 99:55.5 · 100:55.5
101:57 · 102:56 · 103:57.5 · 104:56 · 105:63 · 106:113.5 · 107:103.5 · 108:109 · 109:120 · 110:64.5
111:62.5 · 112:63.5 · 113:64 · 114:64 · 115:64 · 116:64 · 117:65 · 118:65.5 · 119:66.5 · 120:66.5
121:72.5 · 122:121 · 123:140 · 124:112.5 · 125:129 · 126:124.5 · 127:129 · 128:124.5 · 129:124.5 · 130:120
131:48 · 132:48 · 133:48.5 · 134:49 · 135:117 · 136:117 · 137:56 · 138:58.5 · 139:58.5 · 140:60
141:58.5 · 142:60 · 143:57.5 · 144:58.5 · 145:57.5 · 146:57.5 · 147:59.5 · 148:58.5 · 149:61.5 · 150:66.5
151:65 · 152:129 · 153:68 · 154:67.5 · 155:65.5 · 156:65.5 · 157:64.5 · 158:65 · 159:65.5 · 160:65
161:66 · 162:67.5 · 163:66.5 · 164:67 · 165:67 · 166:67.5 · 167:67.5 · 168:69 · 169:69.5 · 170:73.5
171:102 · 172:150 · 173:57.5 · 174:61 · 175:58.5 · 176:58 · 177:58.5 · 178:61 · 179:61.5 · 180:61.5
181:61.5 · 182:58.5 · 183:59 · 184:61.5 · 185:62 · 186:61 · 187:65.5 · 188:120 · 189:111 · 190:109
191:66.5 · 192:66 · 193:66 · 194:66.5 · 195:66.5 · 196:66.5 · 197:66.5 · 198:66.5 · 199:66.5 · 200:66.5
201:66.5 · 202:66.5 · 203:67 · 204:67 · 205:68.5 · 206:67.5 · 207:68 · 208:69.5 · 209:68 · 210:68.5
211:68.5 · 212:74.5 · 213:74.5 · 214:75.5 · 215:74.5 · 216:126 · 217:126 · 218:84 · 219:123.5 · 220:110.5
221:117 · 222:70 · 223:119 · 224:69 · 225:68 · 226:68 · 227:69.5 · 228:69.5 · 229:69.5 · 230:68
231:71.5 · 232:68.5 · 233:70 · 234:69 · 235:68.5 · 236:70 · 237:70.5 · 238:72 · 239:71 · 240:69.5
241:71.5 · 242:71.5 · 243:76 · 244:77.5 · 245:79.5 · 246:88.5 · 247:149.5 · 248:146 · 249:63.5 · 250:75.5
251:75 · 252:88 · 253:78 · 254:83 · 255:82.5 · 256:80.5 · 257:89.5 · 258:80 · 259:100.5 · 260:87.5
261:90 · 262:88.5 · 263:98 · 264:101.5 · 265:103.5 · 266:106.5 · 267:113.5 · 268:115 · 269:123.5 · 270:105.5
271:98 · 272:103.5 · 273:103 · 274:100 · 275:111 · 276:113 · 277:121 · 278:113.5 · 279:115.5 · 280:110
281:109.5 · 282:120 · 283:122.5 · 284:120 · 285:122.5 · 286:126.5 · 287:124.5 · 288:129 · 289:130 · 290:131.5
291:131 · 292:142.5 · 293:142.5 · 294:144.5 · 295:143.5 · 296:139.5 · 297:145.5 · 298:149 · 299:135 · 300:153.5
301:144.5 · 302:147 · 303:159.5 · 304:148.5 · 305:158.5 · 306:151.5 · 307:156 · 308:158 · 309:155.5 · 310:169
311:165.5 · 312:180.5 · 313:172.5 · 314:173.5 · 315:148.5 · 316:159.5 · 317:176.5 · 318:182.5 · 319:181.5 · 320:178
321:196 · 322:212.5 · 323:181 · 324:205.5 · 325:169.5 · 326:192 · 327:193 · 328:215 · 329:208 · 330:239
