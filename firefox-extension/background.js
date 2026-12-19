const APP_BASE = "http://127.0.0.1:8766";

async function isServerRunning() {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 500);
  try {
    const res = await fetch(`${APP_BASE}/api/health`, { signal: controller.signal });
    return res.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

async function openInYTGrab(pageUrl) {
  if (!pageUrl) return;
  const encoded = encodeURIComponent(pageUrl);
  const running = await isServerRunning();

  if (running) {
    const targetUrl = `${APP_BASE}/?url=${encoded}`;
    const existing = await browser.tabs.query({ url: `${APP_BASE}/*` });
    if (existing.length > 0) {
      await browser.tabs.update(existing[0].id, { url: targetUrl, active: true });
      await browser.windows.update(existing[0].windowId, { focused: true });
    } else {
      await browser.tabs.create({ url: targetUrl });
    }
    return;
  }

  // Server not running yet: trigger Windows ytgrab:// protocol handler to launch it
  const protocolUrl = `ytgrab://open?url=${encoded}`;
  await browser.tabs.create({ url: protocolUrl, active: false });
}

browser.runtime.onMessage.addListener((msg, sender) => {
  if (msg && msg.type === "OPEN_YTGRAB") {
    const url = msg.url || (sender.tab && sender.tab.url);
    return openInYTGrab(url);
  }
});

browser.browserAction.onClicked.addListener((tab) => {
  if (tab && tab.url) {
    openInYTGrab(tab.url);
  }
});
