// SPDX-License-Identifier: GPL-3.0-only
// Copyright (C) 2023-2026 Oleksandr Molodchyk

import { isVisibleBox } from "../../../../platform/dom/elementState.js";
import { getCardLinkKind, getPrimaryCardLink } from "../evidence.js";
import { PLAYLIST_RENDERER_SELECTOR } from "../targetResolver.js";

const COLLECTION_CARD_SELECTOR = PLAYLIST_RENDERER_SELECTOR + ", yt-collection-thumbnail-view-model";

export function isPlaylistCardAction(link, renderer) {
  if (
    !renderer.matches(PLAYLIST_RENDERER_SELECTOR) &&
    !renderer.querySelector(COLLECTION_CARD_SELECTOR)
  ) return false;

  const kind = getCardLinkKind(link, getPrimaryCardLink(renderer));
  return ["primary", "title", "thumbnail"].includes(kind) && isVisibleBox(link);
}
