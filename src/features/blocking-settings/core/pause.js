// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

export const BLOCKING_PAUSE_DURATION = 15 * 60 * 1000;
export const PAUSED_UNTIL_RESUMED = -1;

export function getActivePause(value, now = Date.now()) {
  if (value === PAUSED_UNTIL_RESUMED) return value;
  return Number.isSafeInteger(value) &&
    value > now &&
    value <= now + BLOCKING_PAUSE_DURATION ? value : 0;
}

export function createPauseTimer(onEnd) {
  let timer;
  return deadline => {
    clearTimeout(timer);
    const now = Date.now();
    const activeDeadline = getActivePause(deadline, now);
    if (activeDeadline > 0) timer = setTimeout(onEnd, activeDeadline - now);
  };
}
