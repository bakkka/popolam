---
description: Загрузить новые материалы «Пополам» в Figma-доску «Пополам — лаборатория» или продолжить незавершённую загрузку
agent: build
---

Загрузи skill `popolam-figma-board` и выполни его процедуру для аргументов: $ARGUMENTS

Как понять аргументы:
- Пусто, `resume`, `продолжить` или `--resume` → режим продолжения: проверь статус (`node C:\Users\artem\PopolamApp\scripts\figma\status.mjs`), при необходимости выполни `node C:\Users\artem\PopolamApp\scripts\figma\prepare.mjs init` и выполни оставшиеся шаги из `C:\Users\artem\PopolamApp\scripts\figma\.state\plan.json`.
- Один или несколько путей к папкам → выполни `node C:\Users\artem\PopolamApp\scripts\figma\prepare.mjs add <папки…>` (флаг `--title "…"` можно передать как есть) и загрузи новые секции по плану.

Figma MCP `figma` уже настроен (OAuth, https://mcp.figma.com/mcp). Если он не подключён — скажи пользователю открыть `/mcps` → `figma` → войти и нажать «Allow access»; не выдумывай токены. При ошибке лимита Figma Starter остановись и объясни, что нужно пользователю. В конце покажи ссылку на доску из `config.json`, что добавлено и что осталось.
