// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import assert from "node:assert/strict";
import test from "node:test";

import { createPassiveCandidateBudget } from "./passiveBudget.js";

test("bounds passive candidate construction and reports dropped records", () => {
  const budget = createPassiveCandidateBudget(20);
  const retained = [];

  for (let index = 0; index < 100; index += 1) {
    if (!budget.hasCapacity()) {
      budget.recordDrop();
      continue;
    }

    const candidate = { fingerprint: `candidate-${index}` };
    if (budget.retain(candidate)) retained.push(candidate);
  }

  assert.equal(retained.length, 20);
  assert.deepEqual(budget.snapshot(), {
    dropped: 80,
    limit: 20,
    retained: 20
  });
});
