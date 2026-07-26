// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import assert from "node:assert/strict";
import test from "node:test";
import { canonicalizeDiagnosticPageUrl } from "./pageIdentity.js";

test("canonicalizes exact YouTube page URLs and rejects other hosts", () => {
  assert.equal(
    canonicalizeDiagnosticPageUrl(
      "https://www.youtube.com:443/watch?v=abc#player"
    ),
    "https://www.youtube.com/watch?v=abc#player"
  );
  assert.equal(
    canonicalizeDiagnosticPageUrl("https://music.youtube.com/watch?v=abc"),
    ""
  );
  assert.equal(canonicalizeDiagnosticPageUrl("chrome://extensions"), "");
});
