// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

export const MAX_PASSIVE_CANDIDATES_PER_SCAN = 20;

export function createPassiveCandidateBudget(
  limit = MAX_PASSIVE_CANDIDATES_PER_SCAN
) {
  const safeLimit = Math.max(0, Number(limit) || 0);
  let retained = 0;
  let dropped = 0;

  return {
    hasCapacity() {
      return retained < safeLimit;
    },
    recordDrop() {
      dropped += 1;
    },
    retain(candidate) {
      if (!candidate) return false;
      if (retained >= safeLimit) {
        dropped += 1;
        return false;
      }
      retained += 1;
      return true;
    },
    snapshot() {
      return { dropped, limit: safeLimit, retained };
    }
  };
}
