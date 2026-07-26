// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import { createPageLog } from "./model.js";

export async function writePageLogToClipboard({
  state,
  activeTab,
  manifest
}) {
  const log = createPageLog({ state, activeTab, manifest });
  await navigator.clipboard.writeText(JSON.stringify(log, null, 2));
}
