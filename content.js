(function () {
  const api = (typeof browser !== "undefined") ? browser : chrome;

  function isWatchPage(url = location) {
    return url.pathname === "/watch" && new URLSearchParams(url.search).has("v");
  }

  function looksLikeChannelPage(url = location) {
    const p = url.pathname;
    if (p.startsWith("/@")) return true;
    if (p.startsWith("/channel/")) return true;
    if (p.startsWith("/c/")) return true;
    if (p.startsWith("/user/")) return true;
    return false;
  }

  function normalizeRssUrl(href) {
    if (!href) return null;
    try {
      return new URL(href, "https://www.youtube.com").toString();
    } catch (e) {
      return null;
    }
  }

  function tryGetRssFromLinkTag() {
    const link = document.querySelector('link[rel="alternate"][type="application/rss+xml"]');
    if (link && link.getAttribute("href")) return normalizeRssUrl(link.getAttribute("href"));
    return null;
  }

  function buildRss(channelId) {
    if (!channelId) return null;
    return `https://www.youtube.com/feeds/videos.xml?channel_id=${channelId}`;
  }

  function tryGetChannelIdFromUrl(url = location) {
    const parts = url.pathname.split("/").filter(Boolean);
    if (parts[0] === "channel" && parts[1] && /^UC[A-Za-z0-9_-]+$/.test(parts[1])) return parts[1];
    return null;
  }

  function tryGetChannelIdFromMeta() {
    const meta = document.querySelector('meta[itemprop="channelId"][content]');
    const cid = meta ? meta.getAttribute("content") : null;
    if (cid && /^UC[A-Za-z0-9_-]+$/.test(cid)) return cid;
    return null;
  }

  function tryGetChannelIdFromInitialObjects() {
    try {
      const pr = window.ytInitialPlayerResponse;
      const cid = pr && pr.videoDetails && pr.videoDetails.channelId;
      if (cid && /^UC[A-Za-z0-9_-]+$/.test(cid)) return cid;
    } catch (e) {}

    try {
      const d = window.ytInitialData;
      const cid = d?.metadata?.channelMetadataRenderer?.externalId;
      if (cid && /^UC[A-Za-z0-9_-]+$/.test(cid)) return cid;
    } catch (e) {}

    return null;
  }

  function tryGetChannelIdByScanningScripts() {
    try {
      const scripts = document.scripts;
      for (const s of scripts) {
        const t = s.textContent;
        if (!t || t.length < 50) continue;

        let m = t.match(/"channelId"\s*:\s*"(UC[A-Za-z0-9_-]+)"/);
        if (m && m[1]) return m[1];

        m = t.match(/"externalId"\s*:\s*"(UC[A-Za-z0-9_-]+)"/);
        if (m && m[1]) return m[1];
      }
    } catch (e) {}
    return null;
  }

  async function collectAndSend() {
    const url = new URL(location.href);
    if (!isWatchPage(url) && !looksLikeChannelPage(url)) return;

    let rssUrl = tryGetRssFromLinkTag();
    let channelId = null;

    if (!rssUrl) {
      channelId =
        tryGetChannelIdFromUrl(url) ||
        tryGetChannelIdFromMeta() ||
        tryGetChannelIdFromInitialObjects() ||
        tryGetChannelIdByScanningScripts();

      rssUrl = buildRss(channelId);
    }

    api.runtime.sendMessage({
      type: "YT_RSS_FROM_PAGE",
      pageUrl: location.href,
      isWatch: isWatchPage(url),
      isChannelLike: looksLikeChannelPage(url),
      channelId: channelId || null,
      rssUrl: rssUrl || null,
      ts: Date.now()
    });
  }

  async function collectAndSendWithRetries() {
    for (let i = 0; i < 10; i++) {
      await collectAndSend();
      const rss = tryGetRssFromLinkTag();
      if (rss) return;
      const cid = tryGetChannelIdFromMeta() || tryGetChannelIdFromInitialObjects() || tryGetChannelIdFromUrl(new URL(location.href));
      if (cid) return;
      await new Promise(r => setTimeout(r, 300));
    }
  }

  let lastHref = location.href;
  function tick() {
    if (location.href !== lastHref) {
      lastHref = location.href;
      setTimeout(collectAndSendWithRetries, 200);
    }
  }

  window.addEventListener("popstate", () => setTimeout(collectAndSendWithRetries, 200));

  setTimeout(collectAndSendWithRetries, 200);
  setInterval(tick, 500);
})();
