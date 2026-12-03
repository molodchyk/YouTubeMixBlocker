// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { cleanCurrentMixUrl } from "./cleaner.js";

const originalUrl = "https://www.youtube.com/watch?v=first&list=RDfirst&t=20s";
let replacement;
let finishReporting;

beforeEach(() => {
  replacement = undefined;
  const reporting = new Promise(resolve => { finishReporting = resolve; });
  globalThis.window = {
    location: {
      href: originalUrl,
      pathname: "/watch",
      replace(url) { replacement = url; }
    }
  };
  globalThis.document = {
    title: "Test",
    documentElement: { lang: "en" },
    readyState: "complete"
  };
  globalThis.chrome = {
    runtime: { id: "local-test", sendMessage: () => reporting }
  };
});

test("cleans the current Mix while preserving its timestamp", async () => {
  const cleaning = cleanCurrentMixUrl();
  finishReporting({ ok: true });

  assert.equal(await cleaning, true);
  assert.equal(replacement, "https://www.youtube.com/watch?v=first&t=20s");
});

test("an older cleanup leaves a newer video alone", async () => {
  const cleaning = cleanCurrentMixUrl();
  window.location.href = "https://www.youtube.com/watch?v=second";
  finishReporting({ ok: true });

  assert.equal(await cleaning, false);
  assert.equal(replacement, undefined);
});

test("a pending cleanup stops if the rule changes before redirect", async () => {
  let enabled = true;
  const cleaning = cleanCurrentMixUrl(() => enabled);
  enabled = false;
  finishReporting({ ok: true });

  assert.equal(await cleaning, false);
  assert.equal(replacement, undefined);
});
