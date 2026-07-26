// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

export function createKeyedQueue() {
  const queues = new Map();

  function run(key, task) {
    const previous = queues.get(key) || Promise.resolve();
    const next = previous
      .catch(() => {})
      .then(task);

    queues.set(key, next);
    const cleanUp = () => {
      if (queues.get(key) === next) queues.delete(key);
    };
    next.then(cleanUp, cleanUp);
    return next;
  }

  function wait(key) {
    return queues.get(key)?.catch(() => {}) || Promise.resolve();
  }

  function waitAll() {
    return Promise.all(
      Array.from(queues.values(), operation => operation.catch(() => {}))
    );
  }

  return { run, wait, waitAll };
}
