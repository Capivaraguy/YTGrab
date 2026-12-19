// ==UserScript==
// @name         YTGrab — YouTube & YouTube Music Downloader Link
// @namespace    https://local.ytgrab/
// @version      1.4.4
// @description  Adds a direct Download with YTGrab link on YouTube videos, playlists, and YouTube Music pages.
// @updateURL    http://127.0.0.1:8766/userscript/ytgrab.user.js
// @downloadURL  http://127.0.0.1:8766/userscript/ytgrab.user.js
// @match        https://www.youtube.com/*
// @match        https://youtube.com/*
// @match        https://music.youtube.com/*
// @match        http://127.0.0.1:8766/*
// @match        http://localhost:8766/*
// @grant        none
// @run-at       document-idle
// ==/UserScript==

(() => {
  "use strict";

  // Signal to the YTGrab web app that the userscript is installed (acts as an OFF switch for the promo banner)
  if (location.hostname === "127.0.0.1" || location.hostname === "localhost") {
    document.documentElement.dataset.ytgrabUserscript = "1";
    const notice = document.getElementById("userscriptNotice");
    if (notice) notice.classList.add("hidden");
    window.dispatchEvent(new CustomEvent("ytgrab-userscript-ready"));
    return;
  }

  const BTN_ID = "ytgrab-userscript-link";
  const PLAYLIST_ROW_ID = `${BTN_ID}-row`;
  const APP_BASE = "http://127.0.0.1:8766";

  const style = document.createElement("style");
  style.textContent = `
    .ytgrab-us-btn {
      display: inline-flex; align-items: center; gap: 6px;
      box-sizing: border-box; padding: 0 12px; height: 36px; min-height: 36px;
      margin-left: 8px; border-radius: 18px;
      background: #d93025;
      color: #fff !important; font: 500 14px/20px Roboto, Arial, sans-serif;
      text-decoration: none !important;
      cursor: pointer; box-shadow: 0 2px 10px rgba(255,59,92,0.35);
      z-index: 9999; flex-shrink: 0;
    }
    .ytgrab-us-btn:hover { filter: brightness(1.08); }
    .ytgrab-us-playlist-row { display: flex; width: 100%; margin-top: 12px; }
    .ytgrab-us-playlist-row .ytgrab-us-btn { margin-left: 0; flex: 0 0 auto; }
  `;
  document.head.appendChild(style);

  let lastHref = "";
  let retryTimer = null;

  function isTargetPage() {
    if (location.hostname === "music.youtube.com") {
      return Boolean(getTargetUrl());
    }
    const p = location.pathname;
    return p.startsWith("/watch") || p.startsWith("/playlist") || p.startsWith("/shorts/");
  }

  function getTargetUrl() {
    if (location.hostname !== "music.youtube.com") {
      return location.href;
    }
    const p = location.pathname;
    const qs = new URLSearchParams(location.search);
    if (p.startsWith("/watch") || p.startsWith("/playlist") || qs.has("v") || qs.has("list")) {
      return location.href;
    }
    // On YouTube Music browse/home pages, resolve the currently playing track from the player bar
    const playerLink = document.querySelector(
      'ytmusic-player-bar a[href*="watch?v="], ytmusic-player-bar a.ytp-title-link'
    );
    if (playerLink && playerLink.href) {
      return playerLink.href;
    }
    return "";
  }

  function labelForPage() {
    if (location.pathname.startsWith("/playlist")) return "Download Playlist";
    if (location.hostname === "music.youtube.com") return "Download Music";
    return "Download with YTGrab";
  }

  async function openApp(pageUrl) {
    if (!pageUrl) return;
    const encoded = encodeURIComponent(pageUrl);
    try {
      const controller = new AbortController();
      const t = setTimeout(() => controller.abort(), 400);
      const res = await fetch(`${APP_BASE}/api/health`, { signal: controller.signal });
      clearTimeout(t);
      if (res.ok) {
        window.open(`${APP_BASE}/?url=${encoded}`, "_blank");
        return;
      }
    } catch {
      // fallback to protocol handler
    }
    window.location.href = `ytgrab://open?url=${encoded}`;
  }

  function findTarget() {
    if (location.hostname === "music.youtube.com") {
      // Playlist pages have their own page header; the player bar may be absent
      // when nothing is playing, so never use it as the playlist mount point.
      if (location.pathname.startsWith("/playlist")) {
        return (
          document.querySelector("ytmusic-responsive-header-renderer .action-buttons") ||
          document.querySelector("ytmusic-detail-header-renderer .actions") ||
          document.querySelector("ytmusic-responsive-header-renderer")
        );
      }
      return (
        document.querySelector("ytmusic-player-bar .right-controls-buttons") ||
        document.querySelector("ytmusic-detail-header-renderer .actions") ||
        document.querySelector("ytmusic-responsive-header-renderer .action-buttons")
      );
    }
    if (location.pathname.startsWith("/playlist")) {
      // Current YouTube playlist pages render their controls in a view-model header;
      // the legacy ytd-playlist-header-renderer can remain present but empty.
      const modernActions =
        document.querySelector("yt-page-header-view-model .ytFlexibleActionsViewModelActionRow") ||
        document.querySelector("yt-page-header-view-model .ytFlexibleActionsViewModelHost");
      if (modernActions) return modernActions;

      const header = document.querySelector("ytd-playlist-header-renderer");
      if (!header) return null;

      // Prefer YouTube's playlist action row when available.
      const target =
        header.querySelector(".yt-flexible-actions-view-model-wiz") ||
        header.querySelector(".metadata-buttons-wrapper") ||
        header.querySelector("#buttons") ||
        header.querySelector("#playlist-actions");
      if (target) return target;

      // Newer YouTube layouts expose the action row through button feedback shapes.
      const fills = [...header.querySelectorAll(".ytSpecTouchFeedbackShapeFill")];
      const views = fills
        .map((fill) => fill.closest("button-view-model, yt-button-view-model, button"))
        .filter(Boolean);
      if (views.length > 1) {
        let ancestor = views[0].parentElement;
        while (ancestor && ancestor !== header) {
          if (views.every((view) => ancestor.contains(view))) return ancestor;
          ancestor = ancestor.parentElement;
        }
      }

      // Fallback for layouts where feedback shapes are hidden or omitted.
      const action = [...header.querySelectorAll("button, [role=button], button-view-model")]
        .find((el) => /share|compartilhar|save playlist|salvar playlist|more actions|mais ações/i
          .test(`${el.getAttribute("aria-label") || ""} ${el.getAttribute("title") || ""} ${el.innerText || ""}`));
      return action?.parentElement?.parentElement || action?.parentElement || null;
    }
    if (location.pathname.startsWith("/watch")) {
      return (
        document.querySelector("#above-the-fold #actions #top-level-buttons-computed") ||
        document.querySelector("#actions #top-level-buttons-computed")
      );
    }
    if (location.pathname.startsWith("/shorts/")) {
      return document.querySelector("ytd-reel-video-renderer[is-active] #actions");
    }
    return null;
  }

  function ensure() {
    const existing = document.getElementById(BTN_ID);
    const playlistRow = document.getElementById(PLAYLIST_ROW_ID);
    const targetUrl = getTargetUrl();
    if (!isTargetPage() || !targetUrl) {
      if (playlistRow) playlistRow.remove();
      else if (existing) existing.remove();
      lastHref = location.href;
      return true;
    }

    const target = findTarget();
    // Wait for YouTube's own action buttons before mounting YTGrab in the row.
    const playlistPage = location.pathname.startsWith("/playlist");
    if (!target || (!playlistPage && target.children.length === 0)) {
      if (playlistRow) playlistRow.remove();
      else if (existing) existing.remove();
      return false;
    }

    let btn = existing;
    if (!btn) {
      btn = document.createElement("a");
      btn.id = BTN_ID;
      btn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        openApp(getTargetUrl());
      });
    }

    const nextHref = `ytgrab://open?url=${encodeURIComponent(targetUrl)}`;
    if (btn.getAttribute("href") !== nextHref) {
      btn.setAttribute("href", nextHref);
    }
    const nextLabel = labelForPage();
    if (btn.textContent !== nextLabel) {
      btn.textContent = nextLabel;
    }

    if (btn.className !== "ytgrab-us-btn") btn.className = "ytgrab-us-btn";
    if (playlistPage) {
      // Keep YTGrab on a dedicated row below YouTube's native playlist controls.
      const actionContainer = location.hostname === "music.youtube.com"
        ? target.closest("ytmusic-responsive-header-renderer") || target
        : target.closest(".ytFlexibleActionsViewModelHost") || target;
      const row = playlistRow || document.createElement("div");
      if (row.id !== PLAYLIST_ROW_ID) row.id = PLAYLIST_ROW_ID;
      if (row.className !== "ytgrab-us-playlist-row") row.className = "ytgrab-us-playlist-row";
      if (row.parentElement !== actionContainer.parentElement || row.previousElementSibling !== actionContainer) {
        actionContainer.insertAdjacentElement("afterend", row);
      }
      if (btn.parentElement !== row) row.appendChild(btn);
    } else {
      if (playlistRow) playlistRow.remove();
      if (btn.parentElement !== target) target.appendChild(btn);
    }
    lastHref = location.href;
    return true;
  }

  function scheduleSync(attemptsLeft = 6) {
    if (retryTimer) clearTimeout(retryTimer);
    const mountedInTarget = ensure();
    if (!mountedInTarget && attemptsLeft > 0) {
      retryTimer = setTimeout(() => scheduleSync(attemptsLeft - 1), 500);
    }
  }

  scheduleSync();
  window.addEventListener("yt-navigate-finish", () => scheduleSync(6));
  window.addEventListener("yt-page-data-updated", () => scheduleSync(4));
  window.addEventListener("popstate", () => scheduleSync(6));

  // YouTube can render the playlist header after its navigation events have fired.
  let observerTimer = null;
  const observer = new MutationObserver((mutations) => {
    if (!location.pathname.startsWith("/playlist")) return;
    const relevant = mutations.some(({ addedNodes, removedNodes }) =>
      [...addedNodes, ...removedNodes].some((node) => {
        if (node.nodeType !== Node.ELEMENT_NODE) return false;
        return node.matches?.("yt-page-header-view-model, .ytFlexibleActionsViewModelActionRow, ytd-playlist-header-renderer, .ytSpecTouchFeedbackShapeFill") ||
          node.querySelector?.("yt-page-header-view-model, .ytFlexibleActionsViewModelActionRow, ytd-playlist-header-renderer, .ytSpecTouchFeedbackShapeFill, #" + BTN_ID);
      })
    );
    if (!relevant) return;
    clearTimeout(observerTimer);
    observerTimer = setTimeout(() => scheduleSync(2), 100);
  });
  observer.observe(document.documentElement, { childList: true, subtree: true });

  // Lightweight fallback check for SPA URL changes (e.g. YouTube Music)
  setInterval(() => {
    const btn = document.getElementById(BTN_ID);
    const activeUrl = getTargetUrl();
    if (location.href !== lastHref || (btn && activeUrl && btn.getAttribute("href") !== `ytgrab://open?url=${encodeURIComponent(activeUrl)}`) || (isTargetPage() && !btn)) {
      scheduleSync(3);
    }
  }, 1500);
})();
