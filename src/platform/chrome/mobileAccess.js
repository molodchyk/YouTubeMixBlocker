// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import { MOBILE_ORIGIN, parseYouTubePage } from "../../shared/youtubeSites.js";

export const MOBILE_ACCESS = {
  origins: [MOBILE_ORIGIN + "/*"],
  permissions: ["scripting"]
};

// An in-flight navigation can get both the registered and immediate scripts.
// Each component may subscribe only once in the extension's isolated world.
export function claimDocumentPart(part, world = globalThis) {
  const marker = Symbol.for("ymb." + part);
  if (!parseYouTubePage(world.location?.href) || world[marker]) return false;
  world[marker] = true;
  return true;
}
