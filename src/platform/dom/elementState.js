// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

export function getTextSummary(value, limit = 160) {
  return String(value || "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, limit);
}

export function getElementIdentity(element) {
  if (!element) return null;

  return {
    tag: element.tagName ? element.tagName.toLowerCase() : "",
    id: String(element.id || "").slice(0, 120),
    classes: Array.from(element.classList || []).slice(0, 12),
    role: String(element.getAttribute?.("role") || "").slice(0, 80)
  };
}

export function isVisibleBox(element) {
  if (!element) return false;

  const rect = element.getBoundingClientRect();
  const style = getComputedStyle(element);

  return rect.width > 0 &&
    rect.height > 0 &&
    style.display !== "none" &&
    style.visibility !== "hidden" &&
    style.opacity !== "0";
}

export function getElementVisibility(element) {
  if (!element) return null;

  const rect = element.getBoundingClientRect();
  const style = getComputedStyle(element);

  return {
    visible: isVisibleBox(element),
    display: String(style.display || "").slice(0, 80),
    visibility: String(style.visibility || "").slice(0, 80),
    opacity: String(style.opacity || "").slice(0, 40),
    rect: {
      x: Math.round(rect.x),
      y: Math.round(rect.y),
      width: Math.round(rect.width),
      height: Math.round(rect.height)
    }
  };
}

export function getGeneralPositionInfo(element) {
  const parent = element?.parentElement;
  if (!element || !parent) return null;

  const siblings = Array.from(parent.children);
  const visibleSiblings = siblings.filter(isVisibleBox);
  const index = siblings.indexOf(element);
  const visibleIndex = visibleSiblings.indexOf(element);

  return {
    slot: index === -1 ? 0 : index + 1,
    totalSlots: siblings.length,
    visibleSlot: visibleIndex === -1 ? 0 : visibleIndex + 1,
    totalVisibleSlots: visibleSiblings.length,
    parent: getElementIdentity(parent)
  };
}

function getRelevantAttributes(element) {
  const attributes = {};

  for (const name of [
    "aria-label",
    "title",
    "href",
    "role",
    "data-is-mix",
    "overlay-style",
    "list-type",
    "is-playlist"
  ]) {
    const value = element.getAttribute?.(name);
    if (value) attributes[name] = String(value).slice(0, 500);
  }

  return attributes;
}

function getDirectText(element) {
  if (!element?.childNodes) return "";

  return getTextSummary(
    Array.from(element.childNodes)
      .filter(node => node.nodeType === Node.TEXT_NODE)
      .map(node => node.textContent || "")
      .join(" ")
  );
}

export function createStructuralSnapshot(root, maxNodes = 80, maxDepth = 6) {
  if (!root) return null;

  const nodes = [];
  const pending = [{ element: root, parent: -1, depth: 0 }];
  let truncated = false;

  while (pending.length > 0 && nodes.length < maxNodes) {
    const current = pending.shift();
    const nodeIndex = nodes.length;
    const element = current.element;

    nodes.push({
      parent: current.parent,
      depth: current.depth,
      ...getElementIdentity(element),
      attributes: getRelevantAttributes(element),
      text: getDirectText(element)
    });

    if (current.depth >= maxDepth) {
      if (element.children?.length > 0) truncated = true;
      continue;
    }

    Array.from(element.children || []).forEach(child => {
      pending.push({
        element: child,
        parent: nodeIndex,
        depth: current.depth + 1
      });
    });
  }

  if (pending.length > 0) truncated = true;

  return {
    format: "bounded-element-tree-v1",
    capturedNodes: nodes.length,
    truncated,
    nodes
  };
}

export function getFirstText(root, selectors) {
  for (const selector of selectors) {
    const element = root?.querySelector(selector);
    const text = getTextSummary(
      element?.getAttribute("title") ||
      element?.getAttribute("aria-label") ||
      element?.textContent
    );

    if (text) return text;
  }

  return "";
}

export function getAncestorContext(element, limit = 5) {
  const ancestors = [];
  let current = element?.parentElement;

  while (current && current !== document.body && ancestors.length < limit) {
    ancestors.push(getElementIdentity(current));
    current = current.parentElement;
  }

  return ancestors;
}

export function getCompactDomPath(element, boundary = null, limit = 7) {
  const parts = [];
  let current = element;

  while (
    current?.tagName &&
    current !== boundary &&
    current !== document.body &&
    parts.length < limit
  ) {
    const tag = current.tagName.toLowerCase();
    const id = current.id ? `#${String(current.id).slice(0, 60)}` : "";
    const classes = Array.from(current.classList || [])
      .slice(0, 2)
      .map(name => `.${String(name).slice(0, 50)}`)
      .join("");
    const siblings = current.parentElement
      ? Array.from(current.parentElement.children)
        .filter(sibling => sibling.tagName === current.tagName)
      : [];
    const position = siblings.length > 1
      ? `:nth-of-type(${siblings.indexOf(current) + 1})`
      : "";

    parts.unshift(`${tag}${id}${classes}${position}`);
    current = current.parentElement;
  }

  if (boundary?.tagName) {
    parts.unshift(boundary.tagName.toLowerCase());
  }

  return parts.join(" > ").slice(0, 1000);
}
