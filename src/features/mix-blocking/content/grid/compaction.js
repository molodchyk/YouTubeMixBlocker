// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import { isVisibleBox } from "../../../../platform/dom/elementState.js";
import { isWatchPage } from "../surface.js";

export function shouldSoftCollapse(element) {
  const tagName = element.tagName.toLowerCase();

  if (window.location.pathname === "/" && tagName === "ytd-rich-item-renderer") {
    return true;
  }

  return isWatchPage() && [
    "ytd-compact-video-renderer",
    "ytd-video-renderer",
    "yt-lockup-view-model",
    "ytd-compact-radio-renderer"
  ].includes(tagName);
}

function isEmptyRichGridSlot(element) {
  if (element?.tagName.toLowerCase() !== "ytd-rich-item-renderer") return false;

  const content = element.querySelector(":scope > #content");

  return Boolean(
    content &&
    content.children.length === 0 &&
    content.querySelectorAll("a[href], img, yt-img-shadow, ytd-thumbnail").length === 0 &&
    content.textContent.trim() === ""
  );
}

function normalizeRoots(value) {
  return Array.isArray(value) ? value : [value];
}

export function removeEmptyRichGridSlots(rootOrRoots = document) {
  if (window.location.pathname !== "/") return 0;

  const slots = new Set();
  normalizeRoots(rootOrRoots).forEach(root => {
    if (root?.matches?.("ytd-rich-item-renderer")) slots.add(root);
    root?.querySelectorAll?.("ytd-rich-item-renderer").forEach(slot => {
      slots.add(slot);
    });
  });
  let removed = 0;

  slots.forEach(slot => {
    if (isEmptyRichGridSlot(slot)) {
      slot.remove();
      removed++;
    }
  });

  if (removed) console.log("Empty Mix slots removed:", removed);
  return removed;
}

function getItemsPerRow(gridContents) {
  const richItem = gridContents.querySelector("ytd-rich-item-renderer[items-per-row]");
  const renderer = gridContents.closest("ytd-rich-grid-renderer");
  const itemValue = richItem &&
    Number.parseInt(richItem.getAttribute("items-per-row"), 10);
  const cssValue = renderer &&
    Number.parseInt(
      getComputedStyle(renderer).getPropertyValue("--ytd-rich-grid-items-per-row"),
      10
    );

  return Math.max(1, itemValue || cssValue || 1);
}

function isSoftBlockedItem(element) {
  return element.tagName.toLowerCase() === "ytd-rich-item-renderer" &&
    element.getAttribute("data-mix-blocked") === "true";
}

function isReadyItem(element) {
  if (element.tagName.toLowerCase() !== "ytd-rich-item-renderer") return true;
  if (!isVisibleBox(element)) return false;

  const thumbnail = element.querySelector(
    "a#thumbnail, ytd-thumbnail, yt-image, yt-img-shadow, img"
  );
  const titleLink = element.querySelector(
    "a#video-title-link, a#video-title, h3 a[href], a[href]"
  );

  return Boolean(
    titleLink &&
    isVisibleBox(titleLink) &&
    (!thumbnail || isVisibleBox(thumbnail))
  );
}

function isUnavailableItem(element) {
  return element.tagName.toLowerCase() === "ytd-rich-item-renderer" &&
    (isSoftBlockedItem(element) || !isReadyItem(element));
}

function clearOrder(gridContents) {
  gridContents.querySelectorAll("[data-ymb-grid-order]").forEach(child => {
    child.style.removeProperty("order");
    child.removeAttribute("data-ymb-grid-order");
  });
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

  const children = Array.from(gridContents.children);
  const itemsPerRow = getItemsPerRow(gridContents);
  const maxCompactedItems = itemsPerRow * 3;
  const topChildren = [];
  let topItemCount = 0;

  for (const child of children) {
    topChildren.push(child);

    if (
      child.tagName.toLowerCase() === "ytd-rich-item-renderer" &&
      !isUnavailableItem(child)
    ) {
      topItemCount++;
    }

    if (topItemCount >= maxCompactedItems) break;
  }

  if (!topChildren.some(isUnavailableItem)) {
    clearOrder(gridContents);
    return;
  }

  let visibleItemCount = 0;
  const baseOrder = -10000;
  const desiredOrders = new Map();

  topChildren.forEach(child => {
    const tagName = child.tagName.toLowerCase();
    if (isUnavailableItem(child)) return;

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

export function compactHomeGrids(rootOrRoots = document) {
  if (window.location.pathname !== "/") return;

  const grids = new Set();
  normalizeRoots(rootOrRoots).forEach(root => {
    const nearestGrid = root?.closest?.("ytd-rich-grid-renderer #contents");
    if (nearestGrid) {
      grids.add(nearestGrid);
      return;
    }
    if (root?.matches?.("ytd-rich-grid-renderer #contents")) grids.add(root);
    root?.querySelectorAll?.("ytd-rich-grid-renderer #contents")
      .forEach(grid => grids.add(grid));
  });

  grids.forEach(compactGridContents);
}

export function maintainHomeGrids(rootOrRoots = document) {
  if (window.location.pathname !== "/") return;

  removeEmptyRichGridSlots(rootOrRoots);
  compactHomeGrids(rootOrRoots);
  window.requestAnimationFrame(() => {
    removeEmptyRichGridSlots(rootOrRoots);
    compactHomeGrids(rootOrRoots);
  });
}
