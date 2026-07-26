// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

export function addCoalescedRoot(roots, root) {
  if (!root) return { added: false, covered: false, removed: 0 };

  for (const existing of roots) {
    if (existing === root || existing.contains?.(root)) {
      return { added: false, covered: true, removed: 0 };
    }
  }

  let removed = 0;
  for (const existing of [...roots]) {
    if (root.contains?.(existing)) {
      roots.delete(existing);
      removed += 1;
    }
  }

  roots.add(root);
  return { added: true, covered: false, removed };
}

export function takeConnectedRoots(roots) {
  const connected = [...roots].filter(root => (
    root === globalThis.document ||
    root?.isConnected !== false
  ));
  roots.clear();
  return connected;
}
