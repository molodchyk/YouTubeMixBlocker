// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import { isVisibleBox } from "../../../../platform/dom/elementState.js";

const pendingGrids = new Map();
let frameScheduled = false;

function getItemsPerRow(gridContents) {
  const richItem = gridContents.querySelector("ytd-rich-item-renderer[items-per-row]");
  const itemValue = Number.parseInt(richItem?.getAttribute("items-per-row"), 10);
  if (itemValue > 0) return itemValue;

  const renderer = gridContents.closest("ytd-rich-grid-renderer");
  const cssValue = renderer &&
    Number.parseInt(
      getComputedStyle(renderer).getPropertyValue("--ytd-rich-grid-items-per-row"),
      10
    );

  return Math.max(1, cssValue || 1);
}

function isReadyRichItem(element) {
  if (element.getAttribute("data-mix-blocked") === "true") return false;

  const titleLink = element.querySelector(
    "a#video-title-link, a#video-title, h3 a[href], a[href]"
  );
  if (!titleLink || !isVisibleBox(element) || !isVisibleBox(titleLink)) {
    return false;
  }

  const thumbnail = element.querySelector(
    "a#thumbnail, ytd-thumbnail, yt-image, yt-img-shadow, img"
  );
  return !thumbnail || isVisibleBox(thumbnail);
}

function clearOrder(gridContents) {
  gridContents.querySelectorAll("[data-ymb-grid-order]").forEach(child => {
    child.style.removeProperty("order");
    child.removeAttribute("data-ymb-grid-order");
  });
}

export function clearHomeGridOrder() {
  pendingGrids.clear();
  clearOrder(document);
}

function setOrder(element, order) {
  const value = String(order);

  if (element.style.getPropertyValue("order") !== value) {
    element.style.setProperty("order", value);
  }
  element.setAttribute("data-ymb-grid-order", "true");
}

function compactGridContents(gridContents) {
  if (!gridContents) return;

  const itemsPerRow = getItemsPerRow(gridContents);
  const maxCompactedItems = itemsPerRow * 3;
  const maxInspectedChildren = Math.min(120, Math.max(24, itemsPerRow * 12));
  const topChildren = [];
  let inspectedChildren = 0;
  let readyItemCount = 0;
  let hasUnavailableItems = false;

  for (const child of gridContents.children) {
    if (inspectedChildren++ >= maxInspectedChildren) break;
    if (child.tagName.toLowerCase() === "ytd-rich-item-renderer") {
      if (!isReadyRichItem(child)) {
        hasUnavailableItems = true;
        continue;
      }
      readyItemCount++;
    }
    topChildren.push(child);
    if (readyItemCount >= maxCompactedItems) break;
  }

  if (!hasUnavailableItems) {
    clearOrder(gridContents);
    return;
  }

  let visibleItemCount = 0;
  const baseOrder = -10000;
  const desiredOrders = new Map();

  topChildren.forEach(child => {
    const tagName = child.tagName.toLowerCase();
    if (tagName === "ytd-rich-item-renderer") {
      desiredOrders.set(child, baseOrder + (visibleItemCount * 2));
      visibleItemCount++;
      return;
    }

    if (tagName === "ytd-continuation-item-renderer") return;

    const nextBoundary = Math.max(
      itemsPerRow,
      Math.ceil(visibleItemCount / itemsPerRow) * itemsPerRow
    );
    desiredOrders.set(child, baseOrder + ((nextBoundary * 2) - 1));
  });

  gridContents.querySelectorAll("[data-ymb-grid-order]").forEach(child => {
    if (!desiredOrders.has(child)) {
      child.style.removeProperty("order");
      child.removeAttribute("data-ymb-grid-order");
    }
  });

  desiredOrders.forEach((order, child) => setOrder(child, order));
}

function collectHomeGrids(rootOrRoots) {
  const roots = Array.isArray(rootOrRoots) ? rootOrRoots : [rootOrRoots];
  const grids = new Set();
  roots.forEach(root => {
    const nearestGrid = root?.closest?.("ytd-rich-grid-renderer #contents");
    if (nearestGrid) {
      grids.add(nearestGrid);
      return;
    }
    if (root?.matches?.("ytd-rich-grid-renderer #contents")) grids.add(root);
    root?.querySelectorAll?.("ytd-rich-grid-renderer #contents")
      .forEach(grid => grids.add(grid));
  });

  return grids;
}

export function maintainHomeGrids(rootOrRoots = document, isEnabled = () => true) {
  if (window.location.pathname !== "/" || !isEnabled()) return;

  collectHomeGrids(rootOrRoots).forEach(grid => pendingGrids.set(grid, isEnabled));
  if (!pendingGrids.size || frameScheduled) return;
  frameScheduled = true;
  window.requestAnimationFrame(() => {
    frameScheduled = false;
    const grids = [...pendingGrids];
    pendingGrids.clear();
    if (window.location.pathname !== "/") return;
    for (const [grid, enabled] of grids) {
      if (grid.isConnected !== false && enabled()) compactGridContents(grid);
    }
  });
}
