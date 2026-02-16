const api = (typeof browser !== "undefined") ? browser : chrome;

async function getActiveTabId() {
  return new Promise((resolve) => {
    api.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      resolve(tabs && tabs[0] ? tabs[0].id : null);
    });
  });
}

async function sendMessage(message) {
  return new Promise((resolve) => {
    api.runtime.sendMessage(message, (resp) => resolve(resp));
  });
}

async function refreshOnce() {
  const rssEl = document.getElementById("rss");
  const errEl = document.getElementById("err");
  const metaEl = document.getElementById("meta");

  errEl.textContent = "";
  metaEl.textContent = "";

  const tabId = await getActiveTabId();
  if (!tabId) {
    rssEl.value = "";
    errEl.textContent = "No active tab.";
    return false;
  }

  const data = await sendMessage({ type: "GET_RSS_FOR_ACTIVE_TAB", tabId });

  if (data && data.rssUrl) {
    rssEl.value = data.rssUrl;
    const bits = [];
    if (data.channelId) bits.push(`channel_id: ${data.channelId}`);
    if (data.pageUrl) bits.push(`page: ${new URL(data.pageUrl).pathname}`);
    metaEl.textContent = bits.join(" • ");
    return true;
  } else {
    rssEl.value = "";
    errEl.textContent = (data && data.error) ? data.error : "RSS not available yet.";
    return false;
  }
}

async function refreshWithRetries() {
  for (let i = 0; i < 6; i++) {
    const ok = await refreshOnce();
    if (ok) return;
    await new Promise(r => setTimeout(r, 350));
  }
}

document.getElementById("copy").addEventListener("click", async () => {
  const rss = document.getElementById("rss").value;
  if (!rss) return;
  await navigator.clipboard.writeText(rss);
});

document.getElementById("refresh").addEventListener("click", refreshWithRetries);

refreshWithRetries();
