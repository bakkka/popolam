---
name: Popolam Figma Board
description: Загрузка и синхронизация материалов игры «Пополам» (варианты дизайна, панели цветов, линии разреза, постеры, киллер-фичи, идеи игр) в Figma-доску «Пополам — лаборатория» через Figma MCP. Использовать, когда пользователь просит «загрузи в Figma», «добавь новые варианты на доску», пишет /figma-sync, «продолжи загрузку в Figma» или спрашивает про Figma-лабораторию «Пополам».
---

# Figma-доска «Пополам — лаборатория»

Единая доска со всеми материалами «Пополам»: обзор, дизайны, панели, линии, киллер-фичи и идеи игр.

## Где что лежит

- Конфиг: `C:\Users\artem\PopolamApp\scripts\figma\config.json` — `board.fileKey`, `board.fileUrl`, `pages.hub/lab/howto`, пути к папкам.
- Скрипты: `C:\Users\artem\PopolamApp\scripts\figma\`: `prepare.mjs`, `upload-assets.mjs`, `record.mjs`, `status.mjs`, `lib/*`.
- Состояние (не коммитится, в `.gitignore`): `scripts\figma\.state\` — `manifest.json`, `plan.json`, `scripts\*.js`, `pages\*.json`, `images.json`, `uploaded.json`.
- MCP-сервер `figma` (`https://mcp.figma.com/mcp`, OAuth) настроен глобально в `C:\Users\artem\.config\opencode\opencode.json`. Инструменты: `whoami`, `use_figma`, `upload_assets`, `create_new_file`, `get_screenshot` и др. (в Code Mode — `tools.figma.*`, искать через `search({ namespace: 'figma' })`).

## Раскладка файла (Figma Starter = 3 страницы на файл)

- `00 · Обзор` — страница-хаб (pageId в `config.pages.hub`).
- `Лаборатория · материалы` — одна страница, на ней **SECTION-секции**: `01 · Дизайны · 10`, `02 · Панели цветов · 6`, `03 · Линии разреза · 6`, `04 · Киллер-фичи · 10`, `05 · Идеи игр · 19`; новые материалы → новые секции `07 · …`, `08 · …` внизу этой страницы.
- `06 · Как пополнять` — страница-инструкция (pageId в `config.pages.howto`).

Файл уже создан — **не вызывай `create_new_file`**, пока доска доступна. Новые материалы добавляются секцией на «Лаборатория · материалы», а не новой страницей (на Starter больше 3 страниц не создать).

## Процедура

### 0. Проверь MCP и статус

1. Убедись, что инструменты `figma` доступны (`tools.figma.whoami()`). Если сервер не подключён или ошибка авторизации — скажи пользователю: открыть `/mcps` → `figma` → войти в Figma и нажать «Allow access». Не выдумывай токены.
2. `node C:\Users\artem\PopolamApp\scripts\figma\status.mjs` — покажет страницы/секции, число изображений и очередь шагов.
3. Если видишь ошибку **«You've reached the Figma MCP tool call limit on the Starter plan»** — остановись и действуй по разделу «Лимит Figma Starter» ниже.

### 1. Подготовь план (офлайн, без Figma)

- Новая папка (или несколько):
  `node C:\Users\artem\PopolamApp\scripts\figma\prepare.mjs add "C:\Users\artem\PopolamNewPanels" [--title "Название раздела"]`
- Продолжение / пересборка стартовых страниц и секций:
  `node C:\Users\artem\PopolamApp\scripts\figma\prepare.mjs init`

`prepare.mjs` печатает шаги и пишет `.state\plan.json`, `.state\scripts\*.js`, `.state\pages\*.json`, `.state\manifest.json`. Уже загруженные страницы/секции (по `uploaded.json`) пропускаются; прерванные — повторяются с начала секции (секция пересоздаётся, это безопасно).

### 2. Выполни шаги из `plan.json` по порядку

Перед первым `use_figma` загрузи официальные skills Figma (установлены глобально в `~/.config/opencode/skills/`): `figma-use` (обязательно), `figma-generate-design`, а при создании файла — `figma-create-new-file`. В `use_figma` передавай `skillNames: "figma-use,figma-generate-design"`.

Один раз создай сессию: `create_session({ fileKey, description: "<задача>" })` → `sessionId`; передавай этот `sessionId` во все вызовы `use_figma` / `upload_assets` / `get_screenshot`.

Для каждого шага `s` из `plan.json`:

1. **Прочитай скрипт** `.state\scripts\<s.script>` — это готовый код для `use_figma` (JSON-spec + runtime уже внутри, файл ≤ ~47 КБ).
2. **Вызови** `use_figma({ sessionId, fileKey, code: <содержимое файла>, description: s.description, skillNames: "figma-use,figma-generate-design" })`.
   - Результат: `{ ok, pageId, frameId, sectionId?, sectionName?, groups[], images[{hash,nodeId,ref}], ... }`.
   - Ошибка `safeToRetryWithoutCanvasRead: true` (например, `no such property` в runtime) — поправь `lib\runtime.mjs`, перегенерируй скрипты (`prepare.mjs init` или `prepare.mjs add …`; для уже начатой страницы/секции — `prepare.mjs reset-plan` не пересоберёт код, поэтому используй `init`/`add`) и повтори шаг.
   - `op: "create"` создаёт страницу (если `pageId` не задан) или секцию внутри страницы `pageId` (если в spec `mode: "section"`); при `clearPage: true` страница-владелец предварительно очищается.
3. **Если в результате есть `images[]`** (непустой массив):
   - `upload_assets({ sessionId, fileKey, currentPageId: pageId из результата, count: images.length, nodeIds: images.map(i => i.nodeId), scaleMode: "FILL" })` → `{ uploads: [{ submitUrl, targetNodeId }] }` в том же порядке;
   - запиши `mapping.json`:
     ```json
     { "items": [ { "hash": "<images[i].hash>", "submitUrl": "<uploads[i].submitUrl>" }, … ] }
     ```
     (порядок строго совпадает; пути к PNG скрипт найдёт сам по хешу в `.state\images.json`);
   - выполни `node C:\Users\artem\PopolamApp\scripts\figma\upload-assets.mjs mapping.json` и убедись, что «Итого: N из N загружено».
   - `submitUrl` одноразовые и живут 10 минут — загружай сразу. PNG попадают в прямоугольники-заглушки `IMG::<sha1>` как image-fill.
4. **Запиши результат** в состояние: создай `result.json` и выполни `node C:\Users\artem\PopolamApp\scripts\figma\record.mjs result.json`:
   ```json
   {
     "page": "<id из plan.json, например designs или new-popolamx>",
     "pageId": "<pageId из результата>",
     "pageName": "<pageName из spec/результата>",
     "frameId": "<frameId из результата>",
     "sectionId": "<sectionId из результата, если есть>",
     "sectionName": "<sectionName из spec, если есть>",
     "images": [ { "hash": "…", "nodeId": "…", "ref": "…" } ]
   }
   ```
   Для шага `finalize` добавь `"done": true`, `"width"`, `"height"`, `"groups"` и (если есть) `"sectionWidth"`, `"sectionHeight"`, `"sectionX"`, `"sectionY"` (координаты из `pages\<id>.json` → `position`). Пока `finalize` не записан с `done: true`, `plan.json` будет считать страницу/секцию незавершённой.
5. Переходи к следующему шагу. `finalize` всегда последний.

### 3. Проверь и отчитайся

- `node C:\Users\artem\PopolamApp\scripts\figma\status.mjs` — все страницы/секции `✓`, очередь шагов пуста.
- При желании — `get_screenshot` секции/страницы для визуальной проверки.
- Итог пользователю: ссылка `board.fileUrl` из `config.json`, что добавлено (секция, число карточек и изображений), что осталось (если что-то не загрузилось).

## Лимит Figma Starter

- Текст ошибки: `You've reached the Figma MCP tool call limit on the Starter plan. Upgrade your plan for more tool calls`.
- На Starter действует месячный лимит: **20 вызовов MCP в месяц** на аккаунт (считаются `use_figma`, `get_screenshot`, чтения и т. п.; `create_new_file`, `whoami`, `upload_assets` — как правило, нет). Лимит общий для всех файлов и команд аккаунта.
- При исчерпании лимита: **не** пересоздавай файл, ничего не удаляй; план и скрипты остаются в `.state\`. Сообщи пользователю: нужен апгрейд Figma (Professional и выше) или ожидание сброса месячного лимита; затем `/figma-sync resume` (или «продолжи загрузку в Figma») доделает оставшиеся шаги с того же места. `upload_assets` может продолжать работать, но без `use_figma` новые узлы не создать — не трать вызовы впустую.

## Правила

- Не трогай файлы игры (`src/`, `android/`, `dist/`, `qa/`); изменения допустимы только в `scripts\figma\` (`.state\` — генерируемое) и в глобальных `~/.config/opencode/`.
- Не храни токены в репозитории: OAuth-токены Figma MCP хранит OpenCode.
- Не создавай новых страниц сверх 3 на Starter: новые материалы → секции на «Лаборатория · материалы».
- Изображения добавляй только через `upload_assets` (не `figma.createImage` внутри `use_figma`).
- Не удаляй существующие секции и карточки без явной просьбы пользователя.
