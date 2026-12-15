// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import { parseYouTubePage } from "../../../shared/youtubeSites.js";

export function canonicalizeDiagnosticPageUrl(value) {
  return parseYouTubePage(value)?.href || "";
}
