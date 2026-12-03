// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

export const BLOCKING_PAUSE_DURATION = 15 * 60 * 1000;

export function getActivePauseDeadline(value, now = Date.now()) {
  return Number.isSafeInteger(value) &&
    value > now &&
    value <= now + BLOCKING_PAUSE_DURATION ? value : 0;
}

export function createPauseTimer(onEnd) {
  let timer;
  return deadline => {
    clearTimeout(timer);
    const now = Date.now();
    const activeDeadline = getActivePauseDeadline(deadline, now);
    if (activeDeadline) timer = setTimeout(onEnd, activeDeadline - now);
  };
}
