import { formatTime } from '../board';
import {
  CATEGORY_ORDER,
  CHALLENGES,
  CHALLENGE_BY_ID,
  challengeReward,
} from './catalog';
import { SEASONS } from './dsl';
import { completionKeys, getChallengeStatuses, type TrackerState } from './tracker';
import type { Challenge, ChallengeRecurrence, ChallengeStatus } from './types';

const SEASON_INFO = SEASONS as unknown as Record<string, { title: string; window: string }>;

export const TASKS_TAB_NOW = 'now';

const BACK_ICON = `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M14.5 5.5L8 12l6.5 6.5" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const CHECK_ICON = `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M5 12.5l4.6 4.6L19 7.5" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

const CATEGORY_ICONS: Record<string, string> = {
  path: `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="5" cy="18" r="2.2" stroke="currentColor" stroke-width="2"/><circle cx="19" cy="6" r="2.2" stroke="currentColor" stroke-width="2"/><path d="M7.2 18H12c3 0 3-5 0-5s-3-5 0-5h4.8" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`,
  mastery: `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 3.2l2.6 5.4 5.9.7-4.4 4 1.2 5.8L12 16.3 6.7 19.1l1.2-5.8-4.4-4 5.9-.7z" fill="currentColor"/></svg>`,
  speed: `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M13.2 2.5L5 13.2h5.3L9.4 21.5 19 10.2h-5.6z" fill="currentColor"/></svg>`,
  mechanics: `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 15c3.5-7 5.5 5 9-1s5.5 3 7 0" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><circle cx="4" cy="15" r="1.8" fill="currentColor"/><circle cx="20" cy="14" r="1.8" fill="currentColor"/></svg>`,
  collection: `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M12 3a9 9 0 100 18c1.4 0 2.2-.8 2.2-1.9 0-.5-.2-1-.5-1.4-.3-.4-.5-.8-.5-1.3 0-1 .8-1.8 1.8-1.8H17a4 4 0 004-4C21 6.5 17 3 12 3z" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><circle cx="7.5" cy="11" r="1.3" fill="currentColor"/><circle cx="10" cy="7.5" r="1.3" fill="currentColor"/><circle cx="14.5" cy="7.5" r="1.3" fill="currentColor"/></svg>`,
  calendar: `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15.5" rx="3" stroke="currentColor" stroke-width="2"/><path d="M3.5 10h17M8 3v4M16 3v4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="8.5" cy="14.5" r="1.2" fill="currentColor"/><circle cx="12.5" cy="14.5" r="1.2" fill="currentColor"/><circle cx="16" cy="14.5" r="1.2" fill="currentColor"/></svg>`,
  rhythm: `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4.5 12a7.5 7.5 0 0112.8-5.3M19.5 12a7.5 7.5 0 01-12.8 5.3" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/><path d="M17.3 3.6v3.4h-3.4M6.7 20.4V17h3.4" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  combo: `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1.2 1.2M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1.2-1.2" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>`,
  chain: `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="5" cy="12" r="2.4" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="2.4" stroke="currentColor" stroke-width="2"/><circle cx="19" cy="12" r="2.4" stroke="currentColor" stroke-width="2"/><path d="M7.4 12h2.2M14.4 12h2.2" stroke="currentColor" stroke-width="2"/></svg>`,
  legend: `<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 17.5h16M5 8l3.8 3.6L12 5l3.2 6.6L19 8l-1.4 8.5H6.4z" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
};

const RECURRENCE_ORDER: Record<ChallengeRecurrence, number> = {
  once: 0,
  daily: 1,
  weekly: 2,
  monthly: 3,
  seasonal: 4,
};

const RECURRENCE_PERIOD: Record<ChallengeRecurrence, string> = {
  once: '',
  daily: 'сегодня',
  weekly: 'на этой неделе',
  monthly: 'в этом месяце',
  seasonal: 'в этом сезоне',
};

const RECURRENCE_DONE: Record<ChallengeRecurrence, string> = {
  once: 'выполнено',
  daily: 'сегодня',
  weekly: 'на этой неделе',
  monthly: 'в этом месяце',
  seasonal: 'в этом сезоне',
};

const EMPTY_STATUS: ChallengeStatus = { met: false, value: 0, target: 1, done: false };

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function categoryIcon(category: string): string {
  return CATEGORY_ICONS[category] ?? CATEGORY_ICONS.path;
}

function shortCategoryTitle(title: string): string {
  return title.split(' и ')[0] ?? title;
}

function formatDate(ts: number): string {
  const date = new Date(ts);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(date.getDate())}.${pad(date.getMonth() + 1)}.${date.getFullYear()}`;
}

function tierDots(tier: number): string {
  const value = Math.max(1, Math.min(5, Math.round(Number(tier) || 1)));
  const dots = Array.from({ length: 5 }, (_, i) => `<i class="${i < value ? 'on' : ''}"></i>`).join('');
  return `<span class="task-tier" role="img" aria-label="Сложность ${value} из 5">${dots}</span>`;
}

interface ProgressView {
  ratio: number;
  text: string;
  ariaNow: number;
}

export function progressView(challenge: Challenge, status?: ChallengeStatus): ProgressView {
  const st = status ?? EMPTY_STATUS;
  if (st.done) {
    return { ratio: 1, text: 'Выполнено', ariaNow: 100 };
  }
  const cond = challenge.condition ?? {};
  if (cond.type === 'time_sum') {
    const covered = Math.max(0, Number(st.covered ?? 0));
    const total = Math.max(0, Number(st.total ?? 0));
    const sum = Math.max(0, Number(st.value ?? 0));
    const maxMs = Math.max(1, Number(cond.max_ms ?? st.target ?? 1));
    if (covered < total) {
      const ratio = total > 0 ? covered / total : 0;
      return {
        ratio,
        text: `${covered} из ${total} ур. · ${formatTime(Math.round(sum))} из ${formatTime(maxMs)}`,
        ariaNow: Math.round(ratio * 100),
      };
    }
    const ratio = sum <= maxMs ? 1 : Math.max(0, Math.min(0.95, maxMs / Math.max(1, sum)));
    return {
      ratio,
      text: `${formatTime(Math.round(sum))} из ${formatTime(maxMs)}`,
      ariaNow: Math.round(ratio * 100),
    };
  }
  const value = Math.max(0, Number(st.value ?? 0));
  const target = Math.max(1, Number(st.target ?? 1));
  const ratio = Math.max(0, Math.min(1, value / target));
  if (cond.type === 'any_of') {
    return {
      ratio,
      text: `${Math.round(ratio * 100)}% лучшего варианта`,
      ariaNow: Math.round(ratio * 100),
    };
  }
  if (cond.type === 'all_of') {
    const met = Math.min(Math.round(value), Math.round(target));
    return {
      ratio,
      text: `${met} из ${Math.round(target)} условий`,
      ariaNow: Math.round(ratio * 100),
    };
  }
  const shown = Math.min(Math.floor(value), Math.floor(target));
  return {
    ratio,
    text: `${shown} / ${Math.floor(target)}`,
    ariaNow: Math.round(ratio * 100),
  };
}

function completionTimestamp(challenge: Challenge, status: ChallengeStatus, tracker: TrackerState): number | null {
  if (challenge.recurrence === 'once') {
    const value = tracker.completedOnce?.[challenge.id];
    return typeof value === 'number' ? value : null;
  }
  if (!status.periodKey) return null;
  const value = tracker.recurringDone?.[`${challenge.id}@${status.periodKey}`];
  return typeof value === 'number' ? value : null;
}

export function taskCardMarkup(
  challenge: Challenge,
  status: ChallengeStatus | undefined,
  tracker: TrackerState,
  _now: number = Date.now(),
): string {
  const st = status ?? EMPTY_STATUS;
  const done = Boolean(st.done);
  const secret = challenge.hidden && !done;
  const inactive = !secret && challenge.recurrence === 'seasonal' && st.active === false;
  const title = secret ? 'Скрытое задание' : challenge.title;
  const short = secret
    ? 'Условие откроется после выполнения.'
    : challenge.short || challenge.description;
  const reward = challengeReward(challenge.id);
  const pv = progressView(challenge, st);
  const pct = Math.round(pv.ratio * 100);
  const icon = categoryIcon(challenge.category);
  const classes = ['task-card', `cat-${challenge.category}`];
  if (done) classes.push('done');
  if (inactive) classes.push('inactive');
  if (secret) classes.push('secret');

  let stateText: string;
  let stateClass = '';
  if (secret) {
    stateText = 'Скрыто';
  } else if (done) {
    stateClass = 'done';
    if (challenge.recurrence === 'once') {
      const when = completionTimestamp(challenge, st, tracker);
      const dateText = when ? formatDate(when) : '';
      stateText = dateText ? `Выполнено · ${dateText}` : 'Выполнено';
    } else {
      stateText = `Выполнено · ${RECURRENCE_DONE[challenge.recurrence]}`;
    }
  } else if (inactive) {
    const season = SEASON_INFO[challenge.schedule?.season ?? '']?.title;
    stateText = season ? `Не сейчас · ${season.toLowerCase()}` : 'Не сейчас';
  } else {
    const suffix = RECURRENCE_PERIOD[challenge.recurrence];
    stateText = suffix ? `${challenge.difficulty} · ${suffix}` : challenge.difficulty;
  }

  const ariaLabel = secret
    ? 'Скрытое задание. Условие откроется после выполнения.'
    : `${challenge.title}. ${challenge.short}`;

  const hiddenClass = secret ? ' secret' : '';
  const tier = secret ? '' : tierDots(challenge.tier);
  const rewardText = secret
    ? '<span class="task-reward hidden-reward">Награда скрыта</span>'
    : `<span class="task-reward" title="Награда: ${reward} монет"><i class="coin-dot" aria-hidden="true"></i><b>${reward}</b><small>монет</small></span>`;

  const progressMarkup = secret
    ? `<div class="task-secret-line">Условие и прогресс появятся после выполнения</div>`
    : `<div class="task-progress">
        <div class="task-bar" role="progressbar" aria-label="Прогресс задания: ${escapeHtml(done ? challenge.title : challenge.title)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"><i style="width:${pct}%"></i></div>
        <span class="task-value">${escapeHtml(pv.text)}</span>
      </div>`;

  const check = done ? `<span class="task-check" aria-hidden="true">${CHECK_ICON}</span>` : '';

  return `<article class="${classes.join(' ')}" data-task-id="${escapeHtml(challenge.id)}" aria-label="${escapeHtml(ariaLabel)}">
    <div class="task-top">
      <span class="task-ico" aria-hidden="true">${icon}</span>
      <div class="task-copy">
        <div class="task-title-row">
          <b class="task-title">${escapeHtml(title)}</b>
          ${tier}
        </div>
        <p class="task-short">${escapeHtml(short)}</p>
      </div>
      ${check}
    </div>
    ${progressMarkup}
    <div class="task-foot${hiddenClass}">
      <span class="task-state ${stateClass}">${escapeHtml(stateText)}</span>
      ${rewardText}
    </div>
  </article>`;
}

function sectionMarkup(title: string, subtitle: string, cardsHtml: string): string {
  return `<section class="tasks-section">
    <div class="tasks-section-head"><h2>${escapeHtml(title)}</h2><span>${escapeHtml(subtitle)}</span></div>
    <div class="tasks-cards">${cardsHtml}</div>
  </section>`;
}

export function tasksListMarkup(
  tab: string,
  statuses: Record<string, ChallengeStatus>,
  tracker: TrackerState,
  now: number = Date.now(),
): string {
  if (tab === TASKS_TAB_NOW) {
    const indexed = CHALLENGES.map((challenge, index) => ({ challenge, index }));
    const recurring = indexed
      .filter(({ challenge }) => challenge.recurrence !== 'once' && statuses[challenge.id]?.active !== false)
      .sort(
        (a, b) =>
          RECURRENCE_ORDER[a.challenge.recurrence] - RECURRENCE_ORDER[b.challenge.recurrence] ||
          a.index - b.index,
      )
      .map(({ challenge }) => taskCardMarkup(challenge, statuses[challenge.id], tracker, now));
    const nearest = indexed
      .filter(
        ({ challenge }) =>
          challenge.recurrence === 'once' &&
          !statuses[challenge.id]?.done &&
          !challenge.hidden,
      )
      .map(({ challenge, index }) => ({
        challenge,
        index,
        ratio: progressView(challenge, statuses[challenge.id]).ratio,
      }))
      .sort((a, b) => b.ratio - a.ratio || a.index - b.index)
      .slice(0, 6)
      .map(({ challenge }) => taskCardMarkup(challenge, statuses[challenge.id], tracker, now));

    const parts: string[] = [];
    if (recurring.length) {
      parts.push(sectionMarkup('Сейчас', 'Повторяемые задания текущего периода', recurring.join('')));
    }
    if (nearest.length) {
      parts.push(sectionMarkup('Ближайшие разовые', 'С чего продолжить', nearest.join('')));
    }
    if (!parts.length) {
      parts.push('<div class="tasks-empty">Все задания выполнены — можно просто играть в своё удовольствие.</div>');
    }
    return parts.join('');
  }

  const category = CATEGORY_ORDER.find((item) => item.id === tab) ?? CATEGORY_ORDER[0];
  const list = CHALLENGES.filter((challenge) => challenge.category === category.id);
  const cards = list.map((challenge) => taskCardMarkup(challenge, statuses[challenge.id], tracker, now)).join('');
  return `<div class="tasks-cat-intro"><b>${escapeHtml(category.title)}</b><span>${escapeHtml(category.blurb)}</span></div>
    <div class="tasks-cards">${cards}</div>`;
}

function chipsMarkup(
  activeTab: string,
  statuses: Record<string, ChallengeStatus>,
): string {
  const chips: string[] = [
    `<button type="button" class="task-chip ${activeTab === TASKS_TAB_NOW ? 'active' : ''}" data-tab="${TASKS_TAB_NOW}" role="tab" aria-selected="${activeTab === TASKS_TAB_NOW}">Сейчас</button>`,
  ];
  for (const category of CATEGORY_ORDER) {
    const list = CHALLENGES.filter((challenge) => challenge.category === category.id);
    const done = list.filter((challenge) => statuses[challenge.id]?.done).length;
    const active = activeTab === category.id;
    chips.push(
      `<button type="button" class="task-chip ${active ? 'active' : ''}" data-tab="${category.id}" role="tab" aria-selected="${active}">${escapeHtml(shortCategoryTitle(category.title))}<small>${done}/${list.length}</small></button>`,
    );
  }
  return chips.join('');
}

export interface TasksScreenArgs {
  statuses: Record<string, ChallengeStatus>;
  tracker: TrackerState;
  activeTab: string;
  now: number;
  unseenCount?: number;
}

export function tasksScreenMarkup(args: TasksScreenArgs): string {
  const { statuses, tracker, activeTab, now } = args;
  const onceChallenges = CHALLENGES.filter((challenge) => challenge.recurrence === 'once');
  const onceDone = onceChallenges.filter((challenge) => statuses[challenge.id]?.done).length;
  const activeRecurring = CHALLENGES.filter(
    (challenge) => challenge.recurrence !== 'once' && statuses[challenge.id]?.active !== false,
  );
  const doneRecurring = activeRecurring.filter((challenge) => statuses[challenge.id]?.done).length;
  const pct = onceChallenges.length ? Math.round((onceDone / onceChallenges.length) * 100) : 0;
  const ringR = 24;
  const ringC = 2 * Math.PI * ringR;
  const ringOffset = ringC * (1 - pct / 100);

  return `<div class="phone home tasks-screen" data-tab="${escapeHtml(activeTab)}">
    <header class="tasks-top">
      <button class="icon-btn tasks-back" id="btnTasksBack" aria-label="Назад">${BACK_ICON}</button>
      <div class="tasks-head-copy">
        <h1 class="tasks-heading">Задания</h1>
        <div class="tasks-sub">Разовые: ${onceDone} из ${onceChallenges.length} · повторяемые сейчас: ${doneRecurring} из ${activeRecurring.length}</div>
      </div>
      <div class="tasks-ring" role="img" aria-label="Выполнено разовых заданий: ${onceDone} из ${onceChallenges.length}">
        <svg viewBox="0 0 56 56" aria-hidden="true">
          <circle class="tasks-ring-bg" cx="28" cy="28" r="${ringR}"/>
          <circle class="tasks-ring-fg" cx="28" cy="28" r="${ringR}" stroke-dasharray="${ringC.toFixed(2)}" stroke-dashoffset="${ringOffset.toFixed(2)}" transform="rotate(-90 28 28)"/>
        </svg>
        <span><b>${onceDone}</b><small>/${onceChallenges.length}</small></span>
      </div>
    </header>
    <div class="tasks-overall" role="progressbar" aria-label="Общий прогресс разовых заданий" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}"><i style="width:${pct}%"></i></div>
    <div class="tasks-chips" id="tasksChips" role="tablist" aria-label="Категории заданий">${chipsMarkup(activeTab, statuses)}</div>
    <div class="tasks-scroll" id="tasksScroll">
      <div class="tasks-list" id="tasksList">${tasksListMarkup(activeTab, statuses, tracker, now)}</div>
    </div>
  </div>`;
}

export interface HomeTasksModel {
  onceTotal: number;
  doneOnce: number;
  activeRepeat: number;
  doneRepeat: number;
  unseen: number;
  homeNote: string;
}

export function buildHomeTasksModel(
  tracker: TrackerState,
  seenCompletions: string[],
  now: number = Date.now(),
): HomeTasksModel {
  const statuses = getChallengeStatuses(tracker, now);
  let onceTotal = 0;
  let doneOnce = 0;
  let activeRepeat = 0;
  let doneRepeat = 0;
  let closestTitle = '';
  let closestRatio = -1;

  for (const challenge of CHALLENGES) {
    const st = statuses[challenge.id];
    if (challenge.recurrence === 'once') {
      onceTotal++;
      if (st?.done) {
        doneOnce++;
        continue;
      }
      if (challenge.hidden) continue;
      const ratio = progressView(challenge, st).ratio;
      if (ratio > closestRatio) {
        closestRatio = ratio;
        closestTitle = challenge.title;
      }
    } else if (st?.active !== false) {
      activeRepeat++;
      if (st?.done) doneRepeat++;
    }
  }

  const seen = new Set(seenCompletions);
  const unseen = completionKeys(tracker).filter((key) => !seen.has(key)).length;

  let homeNote: string;
  if (unseen > 0) homeNote = `Новых выполнений: ${unseen}`;
  else if (onceTotal > 0 && doneOnce === onceTotal) homeNote = 'Все разовые задания выполнены';
  else if (closestRatio > 0 && closestTitle) homeNote = `Ближе всего: «${closestTitle}»`;
  else homeNote = 'Открой список испытаний';

  return {
    onceTotal,
    doneOnce,
    activeRepeat,
    doneRepeat,
    unseen,
    homeNote,
  };
}

/** Текст задания по id для окна результата. */
export function challengeTitle(challengeId: string): string {
  return CHALLENGE_BY_ID[challengeId]?.title ?? challengeId;
}
