// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import assert from "node:assert/strict";
import test from "node:test";
import { sizeTouchControls } from "./touchControls.js";

test("touch targets work on Android with a fine pointer and stay compact on mouse-only desktops", () => {
  for (const [points, coarse, expected] of [[5, false, true], [0, true, true], [0, false, false]]) {
    const calls = [];
    sizeTouchControls({
      navigator: { maxTouchPoints: points },
      matchMedia: query => ({ matches: coarse && query === "(pointer: coarse)" }),
      document: { documentElement: { toggleAttribute: (...args) => calls.push(args) } }
    });
    assert.deepEqual(calls, [["data-touch", expected]]);
  }
});
