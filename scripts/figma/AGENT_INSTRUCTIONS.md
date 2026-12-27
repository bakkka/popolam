# Figma-лаборатория «Пополам» — инструкция для агента (подключена глобально в OpenCode)

- Доска: файл **«Пополам — лаборатория»** (`https://www.figma.com/design/fJXYd5ATVlYLRSzlOIiVDz`), ключ и pageId — в `C:\Users\artem\PopolamApp\scripts\figma\config.json`.
- Figma MCP-сервер `figma` (`https://mcp.figma.com/mcp`, OAuth) подключён глобально в `C:\Users\artem\.config\opencode\opencode.json`; официальные skills Figma (`figma-use`, `figma-generate-design`, `figma-create-new-file`, `figma-use-figjam`) установлены в `C:\Users\artem\.config\opencode\skills\`.
- Когда пользователь просит загрузить новые материалы / варианты / идеи «Пополам» в Figma, пишет `/figma-sync …` или «продолжи загрузку в Figma» — загрузи skill **`popolam-figma-board`** и следуй ему. Скрипты и план: `C:\Users\artem\PopolamApp\scripts\figma\` (`prepare.mjs`, `upload-assets.mjs`, `record.mjs`, `status.mjs`, состояние в `.state\`).
- Раскладка файла: 3 страницы (лимит Figma Starter) — «00 · Обзор», «Лаборатория · материалы» (секции 01–05 и новые секции 07+), «06 · Как пополнять». Новые материалы добавляются секцией на «Лаборатория · материалы», не новой страницей.
- Игровые файлы в `C:\Users\artem\PopolamApp` не изменяй; секретов в git нет (токены Figma MCP хранит OpenCode). При ошибке лимита Figma Starter («tool call limit on the Starter plan») остановись и объясни пользователю, что делать.
