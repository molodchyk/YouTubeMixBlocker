// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import assert from "node:assert/strict";
import test from "node:test";
import { createKeyedQueue } from "./keyedQueue.js";

test("serializes a key and recovers after a rejected operation", async () => {
  const queue = createKeyedQueue();
  const order = [];

  const first = queue.run("tab", async () => {
    order.push("first");
    throw new Error("expected");
  });
  const second = queue.run("tab", async () => {
    order.push("second");
    return 2;
  });

  await assert.rejects(first, /expected/);
  assert.equal(await second, 2);
  await queue.waitAll();
  assert.deepEqual(order, ["first", "second"]);
});
