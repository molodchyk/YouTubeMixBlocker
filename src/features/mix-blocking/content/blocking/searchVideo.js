// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk


import { getMixUrlDetails } from "../../core/mixUrl.js";

// A hover preview can replace one action before the duration appears.
// Remember only a complete pair on this exact renderer. Detached anchors and
// channel nodes must be collectable even while YouTube reuses the outer card.
const confirmed = new WeakMap();

export function forgetSearchVideo(element) {
  confirmed.delete(element);
}

export function isRadioLinkedSearchVideo(element, link, { videoId, listId }, remember) {
  if (!element?.matches?.("ytd-video-renderer")) return false;
  const previous = confirmed.get(element);
  if (!videoId || listId !== "RD" + videoId) {
    if (remember) forgetSearchVideo(element);
    return false;
  }
  const channel = element.querySelector("ytd-channel-name");
  const title = element.querySelector("a#video-title[href]");
  const thumbnail = element.querySelector("ytd-thumbnail a#thumbnail[href]");
  if (channel && title && thumbnail && title !== thumbnail && [title, thumbnail].every(action => {
    const details = getMixUrlDetails(action.href);
    return details.videoId === videoId && details.listId === listId;
  })) {
    if (remember && !(previous?.videoId === videoId && previous.nodes.has(channel) &&
        previous.nodes.has(title) && previous.nodes.has(thumbnail))) {
      confirmed.set(element, { videoId, nodes: new WeakSet([channel, title, thumbnail]) });
    }
    return true;
  }

  // Never infer a song from a single new link, another channel or a reused ID.
  if (channel && (!title || !thumbnail) && link === (title || thumbnail) &&
      previous?.videoId === videoId && previous.nodes.has(channel) && previous.nodes.has(link)) {
    return true;
  }
  if (remember) forgetSearchVideo(element);
  return false;
}
