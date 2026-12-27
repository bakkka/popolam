// Специальные страницы доски: 00 · Обзор (хаб) и 06 · Как пополнять.
import path from 'node:path';
import { todayRu } from './util.mjs';

const A = { y: '#F2B94C', r: '#EE6B5C', t: '#3F98A4', b: '#4F75C4', ink: '#1A2030' };

export function buildHubSpec(cfg, ctx) {
  const F = cfg.folders;
  const thumb = (key, file, caption, displayW = 480) => {
    const im = ctx.addImage(path.join(F[key], file));
    return { ...im, displayW, caption };
  };
  const multi = {
    gap: 32,
    row: [
      thumb('designs', 'overview.png', 'Дизайны · 10 направлений'),
      thumb('panels', 'overview.png', 'Панели цветов · 6 вариантов'),
      thumb('lines', 'overview.png', 'Линии разреза · 6 стилей'),
      thumb('killer', 'top3-poster.png', 'Киллер-фичи · топ-3'),
    ],
  };
  const toc = [
    {
      id: 'toc-designs', accent: A.y, kicker: '01 · PopolamDesigns10', title: 'Дизайны',
      stat: { value: '10', label: 'визуальных направлений', statColor: '#B07A12' },
      blocks: [{ text: 'Глина и глазурь, суми-э, гербарий, баухаус, кристаллы, плед, аквариум, синька, деревянная игрушка, граффити. Обзорный лист 2756×2280 и 10 экранов 1080×1920 с палитрой, линией разреза и панелью цветов.' }],
      chips: ['раздел 01', '10 экранов · 1 обзор'],
    },
    {
      id: 'toc-panels', accent: A.r, kicker: '02 · PopolamPanelVariants', title: 'Панели цветов',
      stat: { value: '6', label: 'вариантов нижней панели', statColor: '#C4453A' },
      blocks: [{ text: 'Две плитки, Весы, Два стаканчика, Пирог пополам, Мозаика 2×2, Набор ×2. Обзор 1800×1947, шесть полных экранов и крупные планы каждой панели. В игре сейчас стоит «Набор» — вариант 6 без ×2.' }],
      chips: ['раздел 02', '6 экранов · 6 крупных планов'],
    },
    {
      id: 'toc-lines', accent: A.t, kicker: '03 · PopolamLineVariants', title: 'Линии разреза',
      stat: { value: '6', label: 'стилей линии', statColor: '#2C7883' },
      blocks: [{ text: 'Мелок, Цепь, Молния, Ручей, Змейка, Паровозик — характер, анимация, материал и палитра каждого стиля. Обзорный лист 1800×1642 и 6 игровых экранов 1080×1920.' }],
      chips: ['раздел 03', '6 экранов · 1 обзор'],
    },
    {
      id: 'toc-killer', accent: A.b, kicker: '04 · PopolamKillerIdeas', title: 'Киллер-фичи',
      stat: { value: '10', label: 'идей для рекламы и коротких видео', statColor: '#3A5AA0' },
      blocks: [{ text: 'Топ-3: Желейный разрез, Внутри плитки, Два пальца. Мастер-постер 2400×1600, три вертикальных шита 1200×2400, бонус-карта всех 10 идей и карточки с питчами, крючками и встраиванием в игру.' }],
      chips: ['раздел 04', '5 постеров · 10 идей'],
    },
    {
      id: 'toc-ideas', accent: A.y, kicker: '05 · PopolamGameIdeas', title: 'Идеи игр',
      stat: { value: '19', label: 'идей на каркасе «Пополам»', statColor: '#B07A12' },
      blocks: [{ text: 'Новые правила разреза, миры и тактильность, аркада и мета, эксперимент. Топ-5, стратегия портфеля, смелые идеи на вырост: у каждой идеи — механика, каркас, риски и шанс стрельнуть.' }],
      chips: ['раздел 05', '19 идей · топ-5 · стратегия'],
    },
    {
      id: 'toc-howto', accent: A.t, kicker: 'Процесс · третья страница', title: 'Как пополнять',
      stat: { value: '+1', label: 'команда на новую папку', statColor: '#2C7883' },
      blocks: [{ text: 'Новая папка с вариантами или идеями добавляется на доску одной командой в чате OpenCode — /figma-sync <папка>. Скрипты, конфиг и правила лежат в PopolamApp/scripts/figma и ~/.config/opencode.' }],
      chips: ['страница «Как пополнять»', '/figma-sync <папка>'],
    },
  ];
  const principles = [
    {
      id: 'hub-game', accent: A.ink, kicker: 'Инвариант', title: 'Один момент игры — во всех материалах',
      blocks: [
        { label: 'Поле', text: 'Уровень 11 · поле 6×6 · 4 цвета · таймер 00:43. Строки: YYRBBR / BRYYTB / BRYYTY / BRRBTR / BYRTTR / YYTTTR.' },
        { label: 'Разрез', text: '[2,0] → [2,1] → [2,2] → [2,3] → [3,3] → [3,4] → [4,4] → [5,4] → [5,5]; старт [2,0], финиш [4,6]; продолжение [4,5] → [4,6].' },
        { label: 'Баланс', text: 'В каждой половине по 5 жёлтых, 5 красных, 4 бирюзовых и 4 синих клеток.' },
      ],
      palette: [{ hex: '#F2B94C', name: 'жёлтый' }, { hex: '#EE6B5C', name: 'красный' }, { hex: '#3F98A4', name: 'бирюзовый' }, { hex: '#4F75C4', name: 'синий' }],
    },
    {
      id: 'hub-usage', accent: A.y, kicker: 'Навигация', title: 'Как пользоваться лабораторией',
      blocks: [
        { text: '• Файл состоит из трёх страниц (лимит Figma Starter — 3 страницы на файл): «00 · Обзор», «Лаборатория · материалы» и «Как пополнять».\n• На странице «Лаборатория · материалы» пять разделов-секций: 01 Дизайны, 02 Панели цветов, 03 Линии разреза, 04 Киллер-фичи, 05 Идеи игр. Секции видны в панели слоёв слева; в каждой сначала обзорный лист или постер, затем карточки с описанием.\n• Карточка = изображение из исходной папки + краткий текст из README (суть, палитра, линия, панель, метрики, риски).\n• Полные исходники (HTML, README, скрипты сборки) лежат в папках C:\\Users\\artem\\Popolam* — доска их дополняет и собирает в одном месте.\n• Новые материалы: команда /figma-sync в OpenCode добавляет новую секцию «07 · …» на страницу «Лаборатория · материалы» — подробности на странице «Как пополнять».' },
      ],
    },
  ];
  return {
    id: 'hub',
    pageName: '00 · Обзор',
    pageW: 2256,
    header: {
      kicker: 'Пополам · лаборатория · 00',
      title: 'Пополам — лаборатория',
      titleSize: 92,
      lede: 'Одно место, где собраны все визуальные и продуктовые материалы игры «Пополам»: 10 арт-направлений, 6 панелей цветов, 6 линий разреза, 10 киллер-фич для рекламы и 19 идей новых игр — с обзорными листами, экранами, постерами и текстами.',
      meta: [
        { value: '5 разделов', label: 'на одной доске' },
        { value: '30 PNG', label: 'обзоры, экраны, постеры' },
        { value: '4 документа', label: 'README и идеи' },
        { value: todayRu(), label: 'дата сборки' },
      ],
    },
    heroes: [multi],
    groups: [
      { id: 'toc', kicker: 'Содержание', title: 'Разделы лаборатории', subtitle: 'Пять разделов живут секциями на странице «Лаборатория · материалы» (в файле три страницы — лимит Figma Starter). Внутри каждого раздела — обзор, визуальные материалы и текстовые описания из исходных папок.', columns: 3, cardW: 640, gap: 48, rowGap: 48, cards: toc },
      { id: 'principles', kicker: 'Общее', title: 'Инвариант и навигация', columns: 2, cardW: 984, gap: 48, rowGap: 48, cards: principles },
    ],
    footer: { left: 'Пополам — лаборатория · 00 · Обзор · исходники: C:\\Users\\artem\\PopolamDesigns10, PopolamPanelVariants, PopolamLineVariants, PopolamKillerIdeas, PopolamGameIdeas', right: (cfg.board && cfg.board.fileUrl ? cfg.board.fileUrl.replace('https://www.', '') : '') },
  };
}

export function buildHowtoSpec(cfg) {
  const steps = [
    {
      id: 'howto-folder', accent: A.y, kicker: 'Шаг 1', title: 'Собрать папку с новыми материалами',
      blocks: [
        { label: 'Куда класть', text: 'C:\\Users\\artem\\Popolam<Название>\\ — например, PopolamNewPanels или PopolamIdeas20. Внутри: PNG-экраны, при желании overview.png (обзорный лист), README.md с заголовками и описаниями, при желании подпапка posters/.' },
        { label: 'Что подхватится автоматически', text: '• overview*.png → обзорный лист вверху новой страницы\n• остальные PNG → карточки с подписями из README.md (по разделам или по имени файла)\n• README.md: H1 → название страницы, первый абзац → вступление, разделы → тексты карточек\n• PNG из подпапки posters/ → отдельная группа «Постеры»' },
        { label: 'Если папка похожа на одну из пяти', text: 'Для папок с именами PopolamDesigns*, PopolamPanelVariants*, PopolamLineVariants*, PopolamKillerIdeas*, PopolamGameIdeas* используется соответствующий детальный разбор (палитры, таблицы, стили линий и т. п.).' },
      ],
    },
    {
      id: 'howto-command', accent: A.r, kicker: 'Шаг 2', title: 'Одна команда в чате OpenCode',
      blocks: [
        { label: 'В основном чате (рабочая папка C:\\Users\\artem)', text: '/figma-sync C:\\Users\\artem\\PopolamNewPanels\n\nМожно и словами: «загрузи новые материалы из C:\\Users\\artem\\PopolamNewPanels в Figma». Агент сам подхватит skill popolam-figma-board.' },
        { label: 'Что произойдёт', text: '1. prepare.mjs просканирует папку и соберёт section-spec + готовые скрипты в scripts/figma/.state.\n2. Агент вызовет Figma MCP: use_figma (новая секция «07 · …» на странице «Лаборатория · материалы»: шапка, обзор, карточки) → upload_assets (PNG на созданные узлы).\n3. Результат запишется в .state/uploaded.json, внизу страницы «Лаборатория · материалы» появится новая секция.' },
        { label: 'Только подготовка, без Figma', text: 'node C:\\Users\\artem\\PopolamApp\\scripts\\figma\\prepare.mjs add C:\\Users\\artem\\PopolamNewPanels\n\nСоздаст .state/plan.json и .state/scripts/*.js — их можно выполнить позже.' },
      ],
    },
    {
      id: 'howto-check', accent: A.t, kicker: 'Шаг 3', title: 'Проверить результат',
      blocks: [
        { label: 'На доске', text: 'Открыть файл «Пополам — лаборатория» → страница «Лаборатория · материалы» → новая секция внизу (видна в панели слоёв слева как SECTION «07 · …»). Сверху обзорный лист, под ним карточки с изображениями и описаниями.' },
        { label: 'Командой', text: 'node C:\\Users\\artem\\PopolamApp\\scripts\\figma\\status.mjs\n\nПокажет страницы, число карточек, загруженные изображения и незавершённые шаги из plan.json.' },
        { label: 'Если что-то не загрузилось', text: 'Повторите /figma-sync с той же папкой: уже загруженные хеши пропускаются, недостающие шаги повторяются. Ничего не удаляется автоматически.' },
      ],
    },
    {
      id: 'howto-rules', accent: A.b, kicker: 'Правила', title: 'Безопасность и ограничения',
      blocks: [
        { label: 'Секреты', text: 'Figma MCP работает через OAuth OpenCode (https://mcp.figma.com/mcp) — токены хранит OpenCode, в git и config.json их нет. В config.json только fileKey, имя файла и пути к папкам.' },
        { label: 'Доступ', text: 'Если в /mcps у figma написано needs authentication — войдите в Figma и нажмите «Allow access». Инструменты записи (use_figma, upload_assets, create_new_file) доступны на аккаунте artemzrnkov@gmail.com.' },
        { label: 'Игровой проект', text: 'Скрипты доски ничего не меняют в src/, android/ и других файлах игры. Всё лежит в PopolamApp/scripts/figma (+ глобальные command и skill OpenCode).' },
      ],
    },
  ];
  const files = [
    {
      id: 'howto-files', accent: A.ink, kicker: 'Файлы', title: 'Что где лежит',
      blocks: [
        { text: 'Страницы файла «Пополам — лаборатория»:\n• 00 · Обзор — хаб и содержание\n• Лаборатория · материалы — секции 01–05\n• 06 · Как пополнять — эта инструкция\n(Figma Starter разрешает 3 страницы на файл, поэтому новые разделы добавляются секциями.)\n\nPopolamApp/scripts/figma/:\n• config.json — fileKey доски, pageId страниц, пути к папкам\n• prepare.mjs — сканирование папок, section-spec, plan.json и скрипты .state/scripts/*.js\n• upload-assets.mjs — POST PNG на submitUrl из upload_assets\n• record.mjs — запись pageId/sectionId/nodeId/хешей в .state/uploaded.json\n• status.mjs — статус разделов и загрузок\n• lib/sources.mjs — адаптеры папок и универсальный разбор новых\n• lib/runtime.mjs — Plugin API-код для use_figma\n\n~/.config/opencode/commands/figma-sync.md — команда /figma-sync\n~/.config/opencode/skills/popolam-figma-board/SKILL.md — skill с процедурой\n~/.config/opencode/skills/figma-*/ — официальные skills Figma (figma-use и др.)' },
      ],
    },
    {
      id: 'howto-manual', accent: A.t, kicker: 'Вручную', title: 'Если MCP временно недоступен',
      blocks: [
        { label: 'Подготовить', text: 'node scripts/figma/prepare.mjs add <папка> — создаст план и скрипты, Figma не нужна.' },
        { label: 'Загрузить позже', text: 'Когда figma снова connected: /figma-sync <папка> или /figma-sync resume — агент выполнит оставшиеся шаги из .state/plan.json.' },
        { label: 'Без агента', text: 'Можно открыть доску в Figma и загрузить PNG вручную (Place image), либо выполнить скрипты из .state/scripts через любой MCP-клиент с Figma remote MCP.' },
      ],
    },
  ];
  return {
    id: 'howto',
    defaultPageName: '06 · Как пополнять',
    pageW: 2256,
    header: {
      kicker: 'Пополам · лаборатория · 06',
      title: 'Как пополнять доску',
      lede: 'Постоянный процесс: новая папка с вариантами или идеями → одна команда в чате OpenCode → новая секция на странице «Лаборатория · материалы» с обзором, изображениями и текстом. Без ручного переноса файлов и без секретов в репозитории.',
      meta: [
        { value: '/figma-sync', label: 'команда в чате OpenCode' },
        { value: 'scripts/figma', label: 'скрипты в PopolamApp' },
        { value: '3 страницы', label: 'лимит Figma Starter · новые разделы — секциями' },
      ],
    },
    heroes: [],
    groups: [
      { id: 'howto-steps', kicker: 'Процесс', title: 'Три шага', columns: 2, cardW: 984, gap: 48, rowGap: 48, cards: steps },
      { id: 'howto-files', kicker: 'Справочник', title: 'Файлы и запасной путь', columns: 2, cardW: 984, gap: 48, rowGap: 48, cards: files },
    ],
    footer: { left: 'Пополам — лаборатория · 06 · Как пополнять · скрипты: C:\\Users\\artem\\PopolamApp\\scripts\\figma', right: (cfg.board && cfg.board.fileUrl ? cfg.board.fileUrl.replace('https://www.', '') : '') },
  };
}
