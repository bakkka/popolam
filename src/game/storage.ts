import type { Progress } from './types';

const KEY = 'popolam.progress.v1';

const DEFAULT_PROGRESS: Progress = { completed: {} };

export function loadProgress(): Progress {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { ...DEFAULT_PROGRESS, completed: {} };
    const parsed = JSON.parse(raw) as Partial<Progress>;
    return {
      completed: parsed.completed && typeof parsed.completed === 'object' ? parsed.completed : {},
      demoUnlockAll: Boolean(parsed.demoUnlockAll),
    };
  } catch {
    return { ...DEFAULT_PROGRESS, completed: {} };
  }
}

export function saveProgress(progress: Progress): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(progress));
  } catch {
    // localStorage may be unavailable — ignore, progress just won't persist
  }
}
