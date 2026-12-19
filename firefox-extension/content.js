(() => {
  const BTN_ID = "ytgrab-injected-link";
  const FLOAT_ID = "ytgrab-floating-link";
  const PLAYLIST_ROW_ID = "ytgrab-extension-playlist-row";

  let lastHref = "";
  let retryTimer = null;

  function isTargetPage() {
    const host = location.hostname;
    const path = location.pathname;
    if (host === "music.youtube.com") return true;
    if (host.includes("youtube.com")) {
      return (
        path.startsWith("/watch") ||
        path.startsWith("/playlist") ||
        path.startsWith("/shorts/")
      );
    }
    return false;
  }

  function getPageLabel() {
    if (location.pathname.startsWith("/playlist")) return "Download Playlist";
    if (location.hostname === "music.youtube.com") return "Download Music";
    return "Download with YTGrab";
  }

  function createLinkElement(id, isFloating = false) {
    const a = document.createElement("a");
    a.id = id;
    a.className = isFloating ? "ytgrab-btn ytgrab-floating" : "ytgrab-btn";
    a.href = `ytgrab://open?url=${encodeURIComponent(location.href)}`;
    a.title = "Open this page in YTGrab to choose quality, cut sections, or select playlist items";
    a.innerHTML = `
      <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M12 3v12"/>
        <path d="m7 11 5 5 5-5"/>
        <path d="M5 20h14"/>
      </svg>
      <span class="ytgrab-btn-text">${getPageLabel()}</span>
    `;
    a.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      browser.runtime.sendMessage({ type: "OPEN_YTGRAB", url: location.href });
    });
    return a;
  }

  function updateLink(el) {
    const href = `ytgrab://open?url=${encodeURIComponent(location.href)}`;
    if (el.getAttribute("href") !== href) {
      el.setAttribute("href", href);
    }
    const label = getPageLabel();
    const span = el.querySelector(".ytgrab-btn-text");
    if (span && span.textContent !== label) {
      span.textContent = label;
    }
  }

  function findMountTarget() {
    const host = location.hostname;
    const path = location.pathname;

    if (host === "music.youtube.com" && path.startsWith("/playlist")) {
      return (
        document.querySelector("ytmusic-responsive-header-renderer .action-buttons") ||
        document.querySelector("ytmusic-detail-header-renderer .actions") ||
        document.querySelector("ytmusic-responsive-header-renderer")
      );
    }

    if (host === "music.youtube.com") {
      return (
        document.querySelector("ytmusic-player-bar .right-controls-buttons") ||
        document.querySelector("ytmusic-player-bar #right-controls") ||
        document.querySelector("ytmusic-detail-header-renderer .actions") ||
        document.querySelector("ytmusic-responsive-header-renderer .action-buttons")
      );
    }

    if (path.startsWith("/playlist")) {
      return (
        document.querySelector("yt-page-header-view-model .ytFlexibleActionsViewModelActionRow") ||
        document.querySelector("yt-page-header-view-model .ytFlexibleActionsViewModelHost") ||
        document.querySelector(".yt-flexible-actions-view-model-wiz") ||
        document.querySelector("ytd-playlist-header-renderer .metadata-buttons-wrapper") ||
        document.querySelector("ytd-playlist-header-renderer #buttons") ||
        document.querySelector("#playlist-actions")
      );
    }

    if (path.startsWith("/watch")) {
      return (
        document.querySelector("#above-the-fold #actions #top-level-buttons-computed") ||
        document.querySelector("#actions #top-level-buttons-computed") ||
        document.querySelector("#above-the-fold #actions")
      );
    }

    if (path.startsWith("/shorts/")) {
      return document.querySelector("ytd-reel-video-renderer[is-active] #actions");
    }

    return null;
  }

  function ensureInjected() {
    const existingInline = document.getElementById(BTN_ID);
    const existingFloat = document.getElementById(FLOAT_ID);

    if (!isTargetPage()) {
      if (existingInline) existingInline.remove();
      if (existingFloat) existingFloat.remove();
      document.getElementById(PLAYLIST_ROW_ID)?.remove();
      lastHref = location.href;
      return true;
    }

    const target = findMountTarget();
    if (target) {
      let btn = existingInline || createLinkElement(BTN_ID, false);
      if (location.pathname.startsWith("/playlist")) {
        const anchor = location.hostname === "music.youtube.com"
          ? target.closest("ytmusic-responsive-header-renderer") || target
          : target.closest(".ytFlexibleActionsViewModelHost") || target;
        let row = document.getElementById(PLAYLIST_ROW_ID);
        if (!row) {
          row = document.createElement("div");
          row.id = PLAYLIST_ROW_ID;
          row.className = "ytgrab-extension-playlist-row";
        }
        if (row.parentElement !== anchor.parentElement || row.previousElementSibling !== anchor) {
          anchor.insertAdjacentElement("afterend", row);
        }
        if (btn.parentElement !== row) row.appendChild(btn);
      } else {
        document.getElementById(PLAYLIST_ROW_ID)?.remove();
        if (btn.parentElement !== target) target.appendChild(btn);
      }
      if (existingFloat) existingFloat.remove();
      updateLink(btn);
      lastHref = location.href;
      return true;
    }

    let floatBtn = existingFloat;
    document.getElementById(PLAYLIST_ROW_ID)?.remove();
    if (!floatBtn) {
      floatBtn = createLinkElement(FLOAT_ID, true);
      document.body.appendChild(floatBtn);
    }
    updateLink(floatBtn);
    return false;
  }

  function scheduleSync(attemptsLeft = 6) {
    if (retryTimer) clearTimeout(retryTimer);
    const mounted = ensureInjected();
    if (!mounted && attemptsLeft > 0) {
      retryTimer = setTimeout(() => scheduleSync(attemptsLeft - 1), 500);
    }
  }

  scheduleSync();
  window.addEventListener("yt-navigate-finish", () => scheduleSync(6));
  window.addEventListener("yt-page-data-updated", () => scheduleSync(4));
  window.addEventListener("popstate", () => scheduleSync(6));

  setInterval(() => {
    const hasBtn = document.getElementById(BTN_ID) || document.getElementById(FLOAT_ID);
    if (location.href !== lastHref || (isTargetPage() && (!hasBtn || !hasBtn.isConnected))) {
      scheduleSync(3);
    }
  }, 1500);
})();
