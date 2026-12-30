import type { LineStyleId } from './settings';

/**
 * Ленивая загрузка CSS стилей линии разреза. Базовые classic/ribbon/thread/dashed
 * живут в style.css; три волны (lines-extra.css, new-lines.css, new-lines-20.css)
 * подключаются отдельными чанками и в DOM остаётся CSS только активной волны.
 */

type CssModule = { default: string };
const loaders = {
  extra: () => import('../lines-extra.css?inline'),
  new10: () => import('../new-lines.css?inline'),
  new20: () => import('../new-lines-20.css?inline'),
} satisfies Record<string, () => Promise<CssModule>>;

const EXTRA_STYLES = new Set(['bolt', 'chain', 'chalk', 'snake', 'train', 'water', 'glow']);
const NEW10_STYLES = new Set(['laser', 'rainbow', 'aurora', 'vine', 'soap', 'crystal', 'candy', 'piano', 'metro', 'circuit']);
const NEW20_STYLES = new Set([
  'zipper',
  'paws',
  'road',
  'brick',
  'rope',
  'magnet',
  'equalizer',
  'feather',
  'phone',
  'thermometer',
  'braid',
  'beads',
  'dna',
  'vitrage',
  'honey',
  'garland',
  'film',
  'puzzle',
  'octopus',
  'magma',
]);

const waveCache: Partial<Record<keyof typeof loaders, string>> = {};
const wavePromises: Partial<Record<keyof typeof loaders, Promise<string>>> = {};

function waveOf(style: LineStyleId): keyof typeof loaders | null {
  if (EXTRA_STYLES.has(style)) return 'extra';
  if (NEW10_STYLES.has(style)) return 'new10';
  if (NEW20_STYLES.has(style)) return 'new20';
  return null;
}

function loadWave(wave: keyof typeof loaders): Promise<string> {
  const cached = waveCache[wave];
  if (cached !== undefined) return Promise.resolve(cached);
  let pending = wavePromises[wave];
  if (!pending) {
    pending = loaders[wave]().then(
      (m) => {
        waveCache[wave] = m.default;
        delete wavePromises[wave];
        return m.default;
      },
      (err) => {
        delete wavePromises[wave];
        throw err;
      },
    );
    wavePromises[wave] = pending;
  }
  return pending;
}

/** CSS-текст для активного стиля линии ('' для встроенных classic/ribbon/thread/dashed). */
export function loadLineCss(style: LineStyleId): Promise<string> {
  const wave = waveOf(style);
  return wave ? loadWave(wave) : Promise.resolve('');
}

/** Заранее подтянуть все три чанка CSS линий (вызывается при открытии коллекции). */
export function preloadAllLineCss(): void {
  for (const wave of Object.keys(loaders) as Array<keyof typeof loaders>) {
    void loadWave(wave).catch(() => {});
  }
}
