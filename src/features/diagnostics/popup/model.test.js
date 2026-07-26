// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import assert from "node:assert/strict";
import test from "node:test";
import { createPageLog } from "./model.js";

test("bounds page-controlled active-tab fields in copied logs", () => {
  const log = createPageLog({
    state: {},
    activeTab: {
      title: "t".repeat(5000),
      url: `https://www.youtube.com/watch?v=abc&payload=${"u".repeat(5000)}`
    },
    manifest: {}
  });

  assert.equal(log.activeTab.title.length, 240);
  assert.equal(log.activeTab.url.length, 1000);
});
