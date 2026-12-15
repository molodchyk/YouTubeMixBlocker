// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

// Firefox on Android can report a fine pointer even on a touchscreen.
// Check the device's touch support as well as the current primary pointer.
export function sizeTouchControls(view = window) {
  const touch = view.navigator.maxTouchPoints > 0 ||
    view.matchMedia("(pointer: coarse)").matches;
  view.document.documentElement.toggleAttribute("data-touch", touch);
}
