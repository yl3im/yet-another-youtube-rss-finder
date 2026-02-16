const api = (typeof browser !== "undefined") ? browser : chrome;
const cache = {};

function showNotification(title, message) {
  if (!api.notifications) return;
  try {
    api.notifications.create({
      type: "basic",
      iconUrl: "icons/icon-96.png",
      title,
      message
    });
  } catch (e) {}
}

// Create context menu on install/startup.
try {
  api.contextMenus.removeAll(() => {
    api.contextMenus.create({
      id: "yt-rss-copy",
      title: "Copy YouTube RSS feed URL",
      contexts: ["page"],
      documentUrlPatterns: [
        "https://www.youtube.com/*",
        "https://youtube.com/*"
      ]
    });
  });
} catch (e) {}

api.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId !== "yt-rss-copy") return;
  const tabId = tab && tab.id;
  const data = (tabId != null && cache[tabId]) ? cache[tabId] : (cache._last || null);

  if (data && data.rssUrl) {
    // Use the extension clipboardWrite permission: write via an offscreen technique isn't needed in MV2.
    // In Firefox, background pages can write to clipboard using navigator.clipboard only in secure contexts;
    // but clipboardWrite permission allows document.execCommand fallback.
    try {
      const textarea = document.createElement("textarea");
      textarea.value = data.rssUrl;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand("copy");
      document.body.removeChild(textarea);
      showNotification("YouTube RSS", "Copied RSS URL to clipboard.");
    } catch (e) {
      showNotification("YouTube RSS", "Could not copy automatically. Open the popup to copy.");
    }
  } else {
    showNotification("YouTube RSS", "RSS not available yet. Open the popup once, or wait a moment and try again.");
  }
});

// MV2: use sendResponse for compatibility.
api.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  try {
    if (msg && msg.type === "YT_RSS_FROM_PAGE") {
      const tabId = sender && sender.tab && sender.tab.id;

      const payload = msg.rssUrl
        ? { rssUrl: msg.rssUrl, channelId: msg.channelId || null, error: null, updatedAt: Date.now(), pageUrl: msg.pageUrl }
        : { rssUrl: null, channelId: msg.channelId || null, error: "RSS not available yet. Wait a moment and reopen the popup.", updatedAt: Date.now(), pageUrl: msg.pageUrl };

      if (tabId == null) cache._last = payload;
      else cache[tabId] = payload;

      sendResponse({ ok: true });
      return;
    }

    if (msg && msg.type === "GET_RSS_FOR_ACTIVE_TAB") {
      const tabId = msg.tabId;
      const data = cache[tabId] || cache._last || { rssUrl: null, error: "Open a YouTube watch or channel page first." };
      sendResponse(data);
      return;
    }
  } catch (e) {
    sendResponse({ rssUrl: null, error: String(e && e.message ? e.message : e) });
    return;
  }
});
