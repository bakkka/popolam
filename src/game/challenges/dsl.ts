// @ts-nocheck
// DSL условий, константы и генерация описаний для каталога «Пополам».
// Этот файл — источник правды для структуры condition; challenges.json генерируется из catalog/items/*.mjs.

export const CATEGORIES = {
  path: { title: 'Путь', order: 1, blurb: 'Прохождение уровней и крупные вехи основного марафона.' },
  mastery: { title: 'Мастерство', order: 2, blurb: 'Звёзды, чистота решения, серии и работа над ошибками.' },
  speed: { title: 'Скорость', order: 3, blurb: 'Личные рекорды, быстрые серии, суммарное время и ускоренные забеги.' },
  mechanics: { title: 'Приёмы', order: 4, blurb: 'Обратная засечка, один жест, нестандартные разрезы и особые поля.' },
  collection: { title: 'Коллекция', order: 5, blurb: 'Стили оформления, стили линии, оформление победы, звук и сочетания.' },
  calendar: { title: 'Календарь и пасхалки', order: 6, blurb: 'Время суток, дни недели, праздники, возвращение после паузы и скрытые находки.' },
  rhythm: { title: 'Ритм и постоянство', order: 7, blurb: 'Повторяемые задания дня/недели/месяца/сезона, серии дней и активность.' },
  combo: { title: 'Комбо', order: 8, blurb: 'Скорость вместе с чистотой, редкие сочетания флагов и составные условия.' },
  chain: { title: 'Цепочки и мета', order: 9, blurb: 'Многошаговые цепочки и достижения за количество выполненных заданий.' },
  legend: { title: 'Легенды', order: 10, blurb: 'Долгие капитанские вершины для самых упорных.' },
};

export const DESIGN_STYLES = [
  'classic', 'clay', 'sumi', 'herbarium', 'bauhaus', 'crystals', 'knit', 'aquarium',
  'blueprint', 'toy', 'graffiti', 'cosmos', 'steam', 'origami', 'winter', 'artdeco',
  'arcade', 'neon', 'seabreeze', 'collage', 'confection',
  // new20
  'noir', 'fiesta', 'picnic', 'jungle', 'opart', 'gzhel', 'mail', 'stadium', 'chalkboard', 'rosemaling',
  'provence', 'zellige', 'chess', 'terminal', 'pirates', 'shadow', 'fireflies', 'tiki', 'cinema', 'vitrage',
];

export const LINE_STYLES = [
  'classic', 'ribbon', 'thread', 'dashed', 'bolt', 'chain', 'chalk', 'snake',
  'train', 'water', 'glow', 'laser', 'rainbow', 'aurora', 'vine', 'soap',
  'crystal', 'candy', 'piano', 'metro', 'circuit',
  // третья волна (new-lines-20.ts)
  'zipper', 'paws', 'road', 'brick', 'rope', 'magnet', 'equalizer', 'feather',
  'phone', 'thermometer', 'braid', 'beads', 'dna', 'vitrage', 'honey',
  'garland', 'film', 'puzzle', 'octopus', 'magma',
];

export const WIN_STYLES = ['outline'];

// Биты профиля засчитанного решения. Флаги независимы, но условия с flags_all требуют,
// чтобы все перечисленные флаги относились к ОДНОМУ засчитанному решению.
export const FLAGS = [
  'no_hint',        // hints === 0 (3★)
  'no_undo',        // кнопка «Отменить» не нажималась
  'no_reset',       // кнопка «Заново» не нажималась
  'no_mistake',     // линия ни разу не пришла на вторую засечку с неверным разрезом
  'clean',          // no_hint && no_undo && no_reset && no_mistake
  'from_end',       // старт с засечки level.end (нижней/правой), финиш на level.start
  'one_gesture',    // одно непрерывное касание/зажатие от старта до финиша, без кнопок и подсказок
  'first_try',      // первое засчитанное решение уровня, решённое в первом же засчитанном заходе (v2)
  'upgraded_3star', // засчитанное решение на 3★, поднявшее лучший результат уровня с 1★/2★ до 3★
  'three_star',     // решение выполнено на 3★ (по времени уровня)
];

export const FLAG_BITS = Object.fromEntries(FLAGS.map((f, i) => [f, 1 << i]));
export const CLEAN_MASK = FLAG_BITS.no_hint | FLAG_BITS.no_undo | FLAG_BITS.no_reset | FLAG_BITS.no_mistake;

export const BADGES = [
  'night_owl',     // 00:00–04:59
  'early_bird',    // 05:00–07:59
  'evening',       // 18:00–23:59
  'friday_evening',// пятница 18:00–23:59
  'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday',
  'weekend',       // суббота или воскресенье
  'friday13',      // пятница, 13-е число
  'new_year',      // 31 декабря – 2 января включительно
  'halloween',     // 30 октября – 1 ноября включительно
];

export const SEASONS = {
  winter: { title: 'Зима', window: '1 декабря – последний день февраля', keyPattern: 'winter-YYYY (YYYY — год начала зимы)' },
  spring: { title: 'Весна', window: '1 марта – 31 мая', keyPattern: 'spring-YYYY' },
  summer: { title: 'Лето', window: '1 июня – 31 августа', keyPattern: 'summer-YYYY' },
  autumn: { title: 'Осень', window: '1 сентября – 30 ноября', keyPattern: 'autumn-YYYY' },
};

// Фактическая структура levels.json (проверено по C:\Users\artem\PopolamApp\src\data\levels.json).
export const LEVEL_FACTS = {
  total: 190,
  size4: 30,
  size6: 160,
  firstSix: 11,
  size4Colors3: 17,
  size4Colors4: 13,
  turnsZero: 1,
  turnsLe2: 4,
  turns8: 72,
  steps14: 37,
  lastSize4: 61,
};

// ---------- Конструкторы условий ----------
export const levelFilter = (f = {}) => f;
export const solveFilter = ({ flags, max, ...rest } = {}) => ({
  ...(flags && flags.length ? { flags_all: flags } : {}),
  ...(typeof max === 'number' ? { max_time_ms: max } : {}),
  ...rest,
});

export const lc = (min, filter) => ({ type: 'levels_count', min, ...(filter ? { filter } : {}) });
export const solves = (min, filter) => ({ type: 'solves_count', min, ...(filter ? { filter } : {}) });
export const starsSum = (min) => ({ type: 'stars_sum', min });
export const timeSum = (metric, max_ms, filter) => ({ type: 'time_sum', metric, max_ms, ...(filter ? { filter } : {}) });
export const streak = (min, filter) => ({ type: 'streak', min, ...(filter ? { filter } : {}) });
export const burst = (min, window_min, filter) => ({ type: 'burst', min, window_min, ...(filter ? { filter } : {}) });
export const playDays = (min, consecutive = false) => ({ type: 'play_days', min, consecutive });
export const returnAfterGap = (gap_days, min_solves = 1) => ({ type: 'return_after_gap', gap_days, min_solves });
export const periodCount = (period, scope, min, filter) => ({
  type: 'period_count', period, scope, min, ...(filter ? { filter } : {}),
});
export const stylesUnlocked = (min) => ({ type: 'styles_unlocked', min });
export const linesUnlocked = (min) => ({ type: 'lines_unlocked', min });
export const styleUsed = (min_styles, min_per_style = 1, opts = {}) => ({
  type: 'style_used', min_styles, min_per_style, count_mode: opts.count_mode ?? 'levels',
  ...(opts.styles ? { styles: opts.styles } : {}),
});
export const lineUsed = (min_lines, min_per_line = 1, opts = {}) => ({
  type: 'line_used', min_styles: min_lines, min_per_style: min_per_line, count_mode: opts.count_mode ?? 'levels',
  ...(opts.lines ? { lines: opts.lines } : {}),
});
export const winUsed = (styles, min_per_style = 1) => ({ type: 'win_style_used', styles, min_per_style });
export const pairs = (min) => ({ type: 'style_line_pairs', min });
export const variety = (dimension, min_per_level, min_levels = 1, filter) => ({
  type: 'level_variety', dimension, min_per_level, min_levels, ...(filter ? { filter } : {}),
});
export const calendar = (badge, min = 1) => ({ type: 'calendar_solve', badge, min });
export const allOf = (...conditions) => ({ type: 'all_of', conditions });
export const anyOf = (...conditions) => ({ type: 'any_of', conditions });
export const chainOf = (ids) => ({ type: 'challenges_completed', ids, min: ids.length });
export const chCount = (min) => ({ type: 'challenges_completed', min });

export const once = (spec) => ({ ...spec, recurrence: 'once' });
export const recurring = (recurrence, condition, spec = {}) => {
  const base = recurrence === 'weekly'
    ? { period: 'week', weekStartsOn: 1 }
    : { period: recurrence === 'daily' ? 'day' : recurrence === 'monthly' ? 'month' : 'season' };
  return {
    ...spec, condition, recurrence,
    schedule: { ...base, ...(spec.schedule ?? {}) },
  };
};

// ---------- Человекочитаемые описания ----------
export const STYLE_NAMES = {
  classic: 'Классика', clay: 'Глина и глазурь', sumi: 'Суми-э', herbarium: 'Гербарий', bauhaus: 'Баухаус',
  crystals: 'Кристаллы', knit: 'Бабушкин плед', aquarium: 'Аквариум', blueprint: 'Чертёж', toy: 'Деревянная игрушка',
  graffiti: 'Уличное граффити', cosmos: 'Космическая одиссея', steam: 'Паровая мастерская', origami: 'Бумажное оригами',
  winter: 'Зимняя сказка', artdeco: 'Ар-деко', arcade: 'Пиксельная аркада', neon: 'Ночной неон', seabreeze: 'Морской бриз',
  collage: 'Бумажный коллаж', confection: 'Конфетная лавка',
};
export const LINE_NAMES = {
  classic: 'Классика', ribbon: 'Лента', thread: 'Золотая нить', dashed: 'Пунктир', bolt: 'Молния', chain: 'Цепь',
  chalk: 'Мелок', snake: 'Змейка', train: 'Паровозик', water: 'Ручей', glow: 'Свет', laser: 'Лазер', rainbow: 'Радуга',
  aurora: 'Аврора', vine: 'Лоза', soap: 'Мыльная', crystal: 'Кристалл', candy: 'Конфета', piano: 'Пианино',
  metro: 'Метро', circuit: 'Схема',
};
export const WIN_NAMES = { channel: 'Тёмный канал', outline: 'Контур' };
export const FLAG_NAMES = {
  no_hint: 'без подсказок', no_undo: 'без отмен', no_reset: 'без сброса', no_mistake: 'без промахов',
  clean: 'чисто', from_end: 'с обратной засечки', one_gesture: 'одним жестом', first_try: 'с первой попытки',
  upgraded_3star: 'апгрейд до 3★',
};
export const BADGE_NAMES = {
  night_owl: 'ночь, 00:00–04:59', early_bird: 'раннее утро, 05:00–07:59', evening: 'вечер, 18:00–23:59',
  friday_evening: 'пятничный вечер, 18:00–23:59', monday: 'понедельник', tuesday: 'вторник', wednesday: 'среда',
  thursday: 'четверг', friday: 'пятница', saturday: 'суббота', sunday: 'воскресенье', weekend: 'выходные',
  friday13: 'пятница, 13-е', new_year: 'новогодние дни, 31 декабря – 2 января', halloween: 'хэллоуинские дни, 30 октября – 1 ноября',
};

const num = (n) => new Intl.NumberFormat('ru-RU').format(n);
export const fmtMs = (ms) => {
  const total = Math.round(ms / 1000);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return m > 0 ? `${m} мин ${String(s).padStart(2, '0')} с` : `${s} с`;
};

function plural(n, one, few, many) {
  const a = Math.abs(n) % 100;
  const b = a % 10;
  if (a > 10 && a < 20) return many;
  if (b === 1) return one;
  if (b >= 2 && b <= 4) return few;
  return many;
}
export const pluralRu = plural;

export function levelPropsText(f = {}) {
  const p = [];
  if (f.size) p.push(`размер ${f.size}×${f.size}`);
  if (f.colors) p.push(`${f.colors} ${plural(f.colors, 'цвет', 'цвета', 'цветов')}`);
  if (f.ids) p.push(f.ids.length === 1 ? `уровень ${f.ids[0]}` : `уровни ${f.ids.join(', ')}`);
  if (f.id_min || f.id_max) p.push(`уровни ${f.id_min ?? 1}–${f.id_max ?? LEVEL_FACTS.total}`);
  if (typeof f.min_turns === 'number') p.push(`поворотов ≥ ${f.min_turns}`);
  if (typeof f.max_turns === 'number') p.push(`поворотов ≤ ${f.max_turns}`);
  if (typeof f.min_steps === 'number') p.push(`отрезков ≥ ${f.min_steps}`);
  if (typeof f.max_steps === 'number') p.push(`отрезков ≤ ${f.max_steps}`);
  return p.join(', ');
}

export function flagsText(flags) {
  return flags.map((f) => FLAG_NAMES[f] ?? f).join(' + ');
}

/** Родительный падеж после «≥ N»: 1 уровня, 2 уровней, 21 уровня. */
function genCount(n, one, many) {
  const a = Math.abs(n) % 100;
  const b = a % 10;
  return b === 1 && a !== 11 ? one : many;
}

export function solveFilterText(f = {}) {
  const p = [];
  const lp = levelPropsText(f);
  if (lp) p.push(lp);
  if (f.flags_all?.length) p.push(flagsText(f.flags_all));
  if (typeof f.max_time_ms === 'number') p.push(`время ≤ ${fmtMs(f.max_time_ms)}`);
  if (f.design_style) p.push(`стиль «${STYLE_NAMES[f.design_style]}»`);
  if (f.line_style) p.push(`линия «${LINE_NAMES[f.line_style]}»`);
  if (f.win_style) p.push(`победа «${WIN_NAMES[f.win_style]}»`);
  if (f.sound === false) p.push('звук выключен');
  if (f.sound === true) p.push('звук включён');
  return p.join(', ');
}

export function recordFilterText(f = {}) {
  const p = [];
  const lp = levelPropsText(f);
  if (lp) p.push(lp);
  if (f.min_stars) p.push(`лучший результат ≥ ${f.min_stars}★`);
  if (f.max_stars) p.push(`лучший результат ≤ ${f.max_stars}★`);
  if (f.solve) {
    const s = [];
    if (f.solve.flags_all?.length) s.push(flagsText(f.solve.flags_all));
    if (typeof f.solve.max_time_ms === 'number') s.push(`время ≤ ${fmtMs(f.solve.max_time_ms)}`);
    p.push(`есть засчитанное решение: ${s.join(', ')}`);
  }
  return p.join('; ');
}

function periodWord(period) {
  return { day: 'день', week: 'неделю', month: 'месяц', season: 'сезон' }[period] ?? period;
}

// ---------- Прогресс ----------
export function progressFor(cond, ctx = {}) {
  switch (cond.type) {
    case 'levels_count': {
      const what = cond.filter ? recordFilterText(cond.filter) : 'все уровни';
      return `Счётчик подходящих уровней (${what}): X / ${cond.min}. Уровень засчитывается один раз.`;
    }
    case 'solves_count': {
      const what = cond.filter ? solveFilterText(cond.filter) : 'любые засчитанные решения';
      return `Счётчик засчитанных решений (${what}): X / ${cond.min}. Повторы считаются отдельными событиями.`;
    }
    case 'stars_sum':
      return `Сумма лучших звёзд по всем уровням: X / ${cond.min}.`;
    case 'time_sum': {
      const scope = levelPropsText(cond.filter) || 'все уровни';
      const metricName = { fastest: 'любое решение', no_hint: 'решение без подсказок', clean: 'чистое решение' }[cond.metric];
      return `Сначала нужны все уровни (${scope}) с метрикой «${metricName}»: N / M; затем сумма лучших времён ≤ ${fmtMs(cond.max_ms)} (показывать сумму и дефицит).`;
    }
    case 'streak': {
      const what = cond.filter ? solveFilterText(cond.filter) : 'любое решение';
      return `Лучшая серия подряд (${what}): X / ${cond.min}.`;
    }
    case 'burst': {
      const what = cond.filter ? solveFilterText(cond.filter) : 'любые решения';
      return `Максимум решений за скользящее окно ${cond.window_min} мин (${what}): X / ${cond.min}.`;
    }
    case 'play_days':
      return cond.consecutive
        ? `Лучшая серия дней подряд с хотя бы одним решением: X / ${cond.min}.`
        : `Всего активных календарных дней: X / ${cond.min}.`;
    case 'return_after_gap':
      return `Максимальная подтверждённая пауза перед возвращением: X / ${cond.gap_days} дн.; после возвращения нужно решений: ${cond.min_solves ?? 1}.`;
    case 'period_count': {
      const what = cond.filter ? solveFilterText(cond.filter) : 'любые решения';
      if (cond.scope === 'best') {
        return `Лучший результат за один ${periodWord(cond.period)} (${what}): X / ${cond.min}.`;
      }
      const reset = { day: 'в 00:00', week: 'в понедельник 00:00', month: '1-го числа в 00:00', season: 'с началом сезона' }[cond.period];
      return `Счётчик за текущий ${periodWord(cond.period)} (${what}): X / ${cond.min}; сбрасывается ${reset} по местному времени.`;
    }
    case 'styles_unlocked':
      return `Открыто стилей оформления по штатным правилам: X / ${cond.min} (всего 21; старт — 2).`;
    case 'lines_unlocked':
      return `Открыто стилей линии по штатным правилам: X / ${cond.min} (всего 21; старт — 3).`;
    case 'style_used': {
      const scope = cond.styles ? ` из набора [${cond.styles.map((s) => STYLE_NAMES[s] ?? s).join(', ')}]` : '';
      const unit = cond.count_mode === 'solves' ? genCount(cond.min_per_style, 'решения', 'решений') : (cond.min_per_style === 1 ? 'уровня' : 'разных уровней');
      return `Стилей${scope}, в которых набрано ≥ ${cond.min_per_style} ${unit}: X / ${cond.min_styles}.`;
    }
    case 'line_used': {
      const scope = cond.lines ? ` из набора [${cond.lines.map((s) => LINE_NAMES[s] ?? s).join(', ')}]` : '';
      const unit = cond.count_mode === 'solves' ? genCount(cond.min_per_style, 'решения', 'решений') : (cond.min_per_style === 1 ? 'уровня' : 'разных уровней');
      return `Линий${scope}, которыми набрано ≥ ${cond.min_per_style} ${unit}: X / ${cond.min_styles}.`;
    }
    case 'win_style_used': {
      const names = cond.styles.map((s) => WIN_NAMES[s] ?? s).join(', ');
      return `Оформлений победы из [${names}] с ≥ ${cond.min_per_style} засчитанными решениями: X / ${cond.styles.length}.`;
    }
    case 'style_line_pairs':
      return `Уникальных пар «стиль оформления + стиль линии»: X / ${cond.min}.`;
    case 'level_variety': {
      const dim = { design_styles: 'стилей оформления', line_styles: 'стилей линии', win_styles: 'оформлений победы' }[cond.dimension];
      const dimIn = { design_styles: 'стилях оформления', line_styles: 'стилях линии', win_styles: 'оформлениях победы' }[cond.dimension];
      const scope = cond.filter ? ` (${levelPropsText(cond.filter)})` : '';
      return cond.min_levels <= 1
        ? `Максимум разных ${dim} на одном уровне${scope}: X / ${cond.min_per_level}.`
        : `Уровней${scope}, решённых минимум в ${cond.min_per_level} разных ${dimIn}: X / ${cond.min_levels}.`;
    }
    case 'calendar_solve':
      return `Решений с календарной отметкой «${BADGE_NAMES[cond.badge] ?? cond.badge}»: X / ${cond.min}.`;
    case 'all_of': {
      const steps = cond.conditions.length;
      return ctx.progressAllOf ?? `Пройдено шагов: X / ${steps} (шаги засчитываются независимо, прогресс — число выполненных шагов).`;
    }
    case 'any_of':
      return 'Выполнено, если достигнут порог хотя бы в одном из альтернативных условий; для прогресса берётся максимум относительного прогресса альтернатив.';
    case 'challenges_completed': {
      if (cond.ids) return `Выполнено звеньев цепочки: X / ${cond.ids.length}.`;
      return `Выполнено разовых заданий (кроме текущего, пока он не выполнен): X / ${cond.min}. Повторяемые задания не учитываются.`;
    }
    default:
      return 'Прогресс по условию.';
  }
}

// ---------- Что хранить / считать ----------
export function trackingFor(cond, ctx = {}) {
  const out = [];
  const add = (s) => { if (!out.includes(s)) out.push(s); };
  const visit = (c) => {
    switch (c.type) {
      case 'levels_count':
        add('perLevel[id]: флаги-достижения и профили засчитанных решений (маска флагов → минимальное время), лучшие звёзды, число засчитанных решений');
        if (c.filter?.solve) add('Для levels_count с filter.solve проверять ОДНО решение: существует маска профиля, содержащая все flags_all, с временем ≤ max_time_ms');
        if (c.filter?.min_stars) add('Лучшие звёзды уровня из verified-best (не из demo-режима)');
        break;
      case 'solves_count':
      case 'streak':
      case 'burst':
        add('Журнал/счётчики засчитанных решений: время, флаги профиля, размер, стиль, линия, оформление победы, звук, timestamp');
        break;
      case 'period_count':
        add('События засчитанных решений по местным датам/времени (для текущего периода и/или пиковых значений)');
        add('Границы периодов по локальному календарю: день 00:00, неделя с понедельника, месяц с 1-го числа, сезон по schedule');
        break;
      case 'play_days':
        add('activeDates: множество локальных дат YYYY-MM-DD с хотя бы одним засчитанным решением');
        break;
      case 'return_after_gap':
        add('activeDates: локальные даты решений для вычисления паузы между активными днями');
        break;
      case 'style_used':
      case 'line_used':
        add('perLevel[id].styleMask / lineMask (какие стили/линии применялись к уровню) и счётчики решений по стилям/линиям');
        break;
      case 'win_style_used':
        add('Счётчики засчитанных решений по winStyle (channel/outline)');
        break;
      case 'style_line_pairs':
        add('Множество встреченных пар (designStyle, lineStyle)');
        break;
      case 'level_variety':
        add('perLevel[id]: битовые маски использованных design-стилей, line-стилей и оформлений победы');
        break;
      case 'calendar_solve':
        add('badgeCounts: счётчики решений по календарным отметкам, вычисляемым в момент решения по локальным дате/времени');
        break;
      case 'time_sum':
        add('Минимальное время решения уровня отдельно для метрик fastest / no_hint / clean; покрытие всех уровней выборки');
        break;
      case 'stars_sum':
        add('Сумма лучших звёзд verified-completed');
        break;
      case 'all_of':
      case 'any_of':
        c.conditions.forEach(visit);
        break;
      case 'challenges_completed':
        add('Множество id уже выполненных разовых заданий (completedChallenges)');
        break;
      default:
        break;
    }
  };
  visit(cond);
  add('Глобально: события только при demoUnlockAll=false; v1 completed импортируется как baseline по правилам миграции');
  return out;
}

// ---------- Граничные случаи ----------
const GLOBAL_EDGE = 'Тестовый режим: решения, совершённые при demoUnlockAll=true, не засчитываются и не меняют статистику задания.';
const LEGACY_EDGE = 'Ретроактивность: при миграции из v1 берутся только факты completed (звёзды, время, hints=0); отмены, сбросы, промахи, стили, линии, даты, one_gesture и first_try задним числом не восстанавливаются.';

export function edgeCasesFor(cond, ctx = {}) {
  const out = [GLOBAL_EDGE];
  const add = (s) => { if (s && !out.includes(s)) out.push(s); };
  const types = new Set();
  const collect = (c) => { types.add(c.type); if (c.conditions) c.conditions.forEach(collect); };
  collect(cond);

  if (types.has('levels_count')) {
    add('Повтор уровня не увеличивает счётчик: уровень учитывается один раз, даже если решён несколько раз.');
    add('Ухудшающий повтор (меньше звёзд или больше времени) не отнимает уже засчитанные флаги и лучшие результаты; улучшающий — дополняет их.');
    add(LEGACY_EDGE);
  }
  if (types.has('solves_count') || types.has('streak') || types.has('burst')) {
    add('Повторные решения засчитываются как новые события (если это не ограничено отдельно); ухудшающий повтор тоже является событием.');
    add(LEGACY_EDGE);
  }
  if (types.has('streak')) {
    add('Серия прерывается любым засчитанным решением, не подходящим под фильтр; незавершённые попытки, выход в меню и паузы серию не сбрасывают.');
  }
  if (types.has('burst')) {
    add('Окно скользящее: учитываются временные метки засчитанных решений; часы устройства должны идти вперёд, ручной перевод назад может исказить окно.');
  }
  if (types.has('stars_sum')) {
    add(LEGACY_EDGE);
    add('Звёзды хранятся как лучший результат по уровню; перепрохождение с меньшим числом звёзд не уменьшает сумму.');
  }
  if (types.has('time_sum')) {
    add('Сумма считается по лучшему времени каждого уровня в выбранной метрике; пока покрыты не все уровни выборки, условие не выполнено.');
    add('Время решения — elapsedMs игры (стартует с первого касания поля или подсказки, останавливается на победе); время вне поля до первого действия не входит.');
    add(LEGACY_EDGE);
  }
  if (types.has('play_days') || types.has('return_after_gap')) {
    add('Календарные дни считаются по локальной дате устройства; смена часового пояса может сдвинуть границу дня.');
    add(LEGACY_EDGE);
  }
  if (types.has('return_after_gap')) {
    add('Пауза = число полных календарных дней без засчитанных решений между двумя активными днями; возврат в тот же день паузой не считается.');
  }
  if (types.has('period_count')) {
    if (cond.scope === 'best') {
      add('Пик считается по истории v2; legacy-решения без дат в пик не входят.');
    } else {
      add('Отсчёт периода идёт по локальному календарю; на границе периода прогресс сбрасывается, а факт выполнения фиксируется за ключ периода.');
      add('Смена часового пояса или перевод часов может изменить границу периода; повторное выполнение в уже засчитанный период не оплачивается повторно.');
    }
  }
  if (types.has('style_used') || types.has('line_used') || types.has('win_style_used') || types.has('style_line_pairs') || types.has('level_variety')) {
    add('Стиль/линия/оформление победы фиксируются в момент засчитанного решения; последующая смена настроек не переписывает историю.');
    add('Стиль или линия должны быть открыты по штатным правилам (тестовый режим не открывает их для заданий).');
    add(LEGACY_EDGE);
  }
  if (types.has('styles_unlocked') || types.has('lines_unlocked')) {
    add('Открытие считается по тем же правилам STYLE_UNLOCKS / LINE_UNLOCKS, что и в игре, но только по verified-прогрессу; demoUnlockAll игнорируется.');
    add('После отключения тестового режима настройки нормализуются, но уже открытые по правилам стили остаются открытыми.');
  }
  if (types.has('calendar_solve')) {
    add('Отметка вычисляется в момент решения по локальным дате и времени устройства; праздничные окна могут наступать раз в год.');
    add(LEGACY_EDGE);
  }
  if (types.has('challenges_completed')) {
    add('Учитываются только выполненные разовые задания (recurrence="once"); повторяемые дневные/недельные/сезонные задания и их повторные выполнения не увеличивают счётчик.');
    add('Чек-лист цепочки не требует порядка: звенья можно закрывать в любом порядке; текущее задание не считается выполненным до собственного зачёта.');
  }
  if (types.has('any_of')) {
    add('Задание засчитывается при выполнении любой альтернативы; прогресс для UI — максимум относительного прогресса альтернатив.');
  }
  if (ctx.requiresFirstTry || (JSON.stringify(cond).includes('first_try'))) {
    add('first_try: первым засчитанным заходом считается первый startLevel уровня после включения статистики заданий (v2); для уровней, пройденных до v2, это первый заход в v2, а не самая первая попытка в старой версии.');
    add('Если первый заход v2 завершён и уровень решён — флаг first_try получен; если игрок вышел из уровня или не решил его с первой попытки, флаг first_try на этом уровне уже не получить.');
  }
  return out;
}

export function difficultyLabel(tier) {
  return { 1: 'Новичок', 2: 'Уверенный', 3: 'Опытный', 4: 'Мастер', 5: 'Легенда' }[tier];
}

export function defaultCoin(tier, recurrence) {
  if (recurrence === 'daily') return 3;
  if (recurrence === 'weekly') return 10;
  if (recurrence === 'monthly') return 20;
  if (recurrence === 'seasonal') return 25;
  return { 1: 8, 2: 15, 3: 25, 4: 40, 5: 65 }[tier];
}
