// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import assert from "node:assert/strict";
import test from "node:test";
import { initializePageDiagnostics } from "../core/model.js";

function createSessionStorage() {
  const values = {};

  return {
    values,
    api: {
      async get(keys) {
        if (keys == null) return structuredClone(values);
        const names = Array.isArray(keys) ? keys : [keys];
        return Object.fromEntries(
          names
            .filter(name => Object.hasOwn(values, name))
            .map(name => [name, structuredClone(values[name])])
        );
      },
      async set(items) {
        await Promise.resolve();
        Object.assign(values, structuredClone(items));
      },
      async remove(keys) {
        const names = Array.isArray(keys) ? keys : [keys];
        names.forEach(name => delete values[name]);
      }
    }
  };
}

function createDetails(id) {
  return initializePageDiagnostics({
    session: { id },
    build: { version: "1.5.3" },
    page: { url: "https://www.youtube.com/" }
  });
}

test("persists independent per-tab records across module restarts", async () => {
  const storage = createSessionStorage();
  globalThis.chrome = { storage: { session: storage.api } };
  const writer = await import(`./storage.js?writer=${Date.now()}`);

  await Promise.all([
    writer.setPageDiagnostics(11, createDetails("session-11")),
    writer.setPageDiagnostics(22, createDetails("session-22"))
  ]);

  const reader = await import(`./storage.js?reader=${Date.now()}`);
  assert.equal((await reader.getPageDiagnostics(11)).session.id, "session-11");
  assert.equal((await reader.getPageDiagnostics(22)).session.id, "session-22");
  assert.ok(storage.values["tabDiagnostics:11"]);
  assert.ok(storage.values["tabDiagnostics:22"]);

  const tabIds = await reader.clearAllPageDiagnostics();
  assert.deepEqual(tabIds.sort((a, b) => a - b), [11, 22]);
  assert.equal(Object.keys(storage.values).length, 0);
});

test("reads legacy map storage into the schema-v2 model", async () => {
  const storage = createSessionStorage();
  storage.values.tabBlockedDetails = {
    33: {
      count: 1,
      items: [{ listId: "RDlegacy", label: "Legacy Mix" }]
    }
  };
  globalThis.chrome = { storage: { session: storage.api } };
  const reader = await import(`./storage.js?legacy=${Date.now()}`);
  const details = await reader.getPageDiagnostics(33);

  assert.equal(details.schemaVersion, 2);
  assert.equal(details.count, 1);
  assert.equal(details.events[0].type, "card-blocked");
});
