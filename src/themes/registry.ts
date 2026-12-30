import type { DesignStyleId } from '../game/settings';

/**
 * Ленивая загрузка CSS тем: в DOM одновременно живёт только одна тема (активная).
 * Все 40 не-классических тем разбиваются сборщиком на отдельные чанки и
 * подтягиваются при выборе стиля — стартовая страница не парсит ~1 МБ чужого CSS,
 * а пересчёт стилей клеток во время игры не матчит правила 40 неактивных тем.
 */

type CssModule = { default: string };
type CssLoader = () => Promise<CssModule>;

const THEME_LOADERS: Record<Exclude<DesignStyleId, 'classic'>, CssLoader> = {
  // 20 прежних тем
  clay: () => import('./clay.css?inline'),
  sumi: () => import('./sumi.css?inline'),
  herbarium: () => import('./herbarium.css?inline'),
  bauhaus: () => import('./bauhaus.css?inline'),
  crystals: () => import('./crystals.css?inline'),
  knit: () => import('./knit.css?inline'),
  aquarium: () => import('./aquarium.css?inline'),
  blueprint: () => import('./blueprint.css?inline'),
  toy: () => import('./toy.css?inline'),
  graffiti: () => import('./graffiti.css?inline'),
  cosmos: () => import('./cosmos.css?inline'),
  steam: () => import('./steam.css?inline'),
  origami: () => import('./origami.css?inline'),
  winter: () => import('./winter.css?inline'),
  artdeco: () => import('./artdeco.css?inline'),
  arcade: () => import('./arcade.css?inline'),
  neon: () => import('./neon.css?inline'),
  seabreeze: () => import('./seabreeze.css?inline'),
  collage: () => import('./collage.css?inline'),
  confection: () => import('./confection.css?inline'),
  // 20 новых тем (используют общий слой new20-shared.css)
  noir: () => import('./noir.css?inline'),
  fiesta: () => import('./fiesta.css?inline'),
  picnic: () => import('./picnic.css?inline'),
  jungle: () => import('./jungle.css?inline'),
  opart: () => import('./opart.css?inline'),
  gzhel: () => import('./gzhel.css?inline'),
  mail: () => import('./mail.css?inline'),
  stadium: () => import('./stadium.css?inline'),
  chalkboard: () => import('./chalkboard.css?inline'),
  rosemaling: () => import('./rosemaling.css?inline'),
  provence: () => import('./provence.css?inline'),
  zellige: () => import('./zellige.css?inline'),
  chess: () => import('./chess.css?inline'),
  terminal: () => import('./terminal.css?inline'),
  pirates: () => import('./pirates.css?inline'),
  shadow: () => import('./shadow.css?inline'),
  fireflies: () => import('./fireflies.css?inline'),
  tiki: () => import('./tiki.css?inline'),
  cinema: () => import('./cinema.css?inline'),
  vitrage: () => import('./vitrage.css?inline'),
};

const NEW20_THEMES: ReadonlySet<string> = new Set([
  'noir',
  'fiesta',
  'picnic',
  'jungle',
  'opart',
  'gzhel',
  'mail',
  'stadium',
  'chalkboard',
  'rosemaling',
  'provence',
  'zellige',
  'chess',
  'terminal',
  'pirates',
  'shadow',
  'fireflies',
  'tiki',
  'cinema',
  'vitrage',
]);

const cssCache = new Map<string, string>();
const cssPromises = new Map<string, Promise<string>>();
let sharedCssPromise: Promise<string> | null = null;

function loadSharedCss(): Promise<string> {
  if (!sharedCssPromise) {
    sharedCssPromise = import('./new20-shared.css?inline').then((m) => m.default);
  }
  return sharedCssPromise;
}

async function fetchThemeCss(id: DesignStyleId): Promise<string> {
  if (id === 'classic') return '';
  const loader = THEME_LOADERS[id as Exclude<DesignStyleId, 'classic'>];
  if (!loader) return '';
  let css: string;
  if (NEW20_THEMES.has(id)) {
    const [shared, theme] = await Promise.all([loadSharedCss(), loader()]);
    css = `${shared}\n${theme.default}`;
  } else {
    css = (await loader()).default;
  }
  cssCache.set(id, css);
  cssPromises.delete(id);
  return css;
}

/** Текст CSS для темы ('' для «Классики»). Результат и параллельные запросы кэшируются. */
export function loadThemeCss(id: DesignStyleId): Promise<string> {
  if (id === 'classic') return Promise.resolve('');
  const cached = cssCache.get(id);
  if (cached !== undefined) return Promise.resolve(cached);
  let pending = cssPromises.get(id);
  if (!pending) {
    pending = fetchThemeCss(id).catch((err) => {
      // Не кэшируем ошибку загрузки: при следующем выборе стиля чанк запросится заново.
      cssPromises.delete(id);
      throw err;
    });
    cssPromises.set(id, pending);
  }
  return pending;
}

/**
 * Фоновая предзагрузка CSS всех тем (только строки в память, в DOM по-прежнему
 * попадает лишь активная тема). Вызывается при открытии окна коллекции, чтобы
 * переключение стилей было мгновенным.
 */
let preloadStarted = false;
export function preloadAllThemeCss(): void {
  if (preloadStarted) return;
  preloadStarted = true;
  const ids = Object.keys(THEME_LOADERS) as Array<Exclude<DesignStyleId, 'classic'>>;
  // Небольшими пачками, чтобы не создавать пик из 40 запросов и разбора JS в момент открытия окна.
  let i = 0;
  const next = (): void => {
    const end = Math.min(ids.length, i + 5);
    for (; i < end; i++) void loadThemeCss(ids[i]).catch(() => {});
    if (i < ids.length) setTimeout(next, 30);
  };
  next();
}

/** Есть ли уже загруженный CSS темы (для отладки/QA). */
export function isThemeCssCached(id: DesignStyleId): boolean {
  return id === 'classic' || cssCache.has(id);
}
