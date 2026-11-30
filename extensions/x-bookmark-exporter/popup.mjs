/* global chrome */

const status = document.querySelector("#status");
const open = document.querySelector("#open");
const start = document.querySelector("#start");

try {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  const url = new URL(tab?.url || "about:blank");
  const onBookmarks = ["x.com", "www.x.com", "twitter.com", "www.twitter.com"].includes(url.hostname)
    && /^\/i\/(?:bookmarks|history(?:\/bookmarks)?)\/?$/.test(url.pathname);

  if (onBookmarks) {
    status.textContent = "Select Bookmarks in X History and keep the tab open while the scan runs.";
    start.hidden = false;
    start.addEventListener("click", async () => {
      start.disabled = true;
      try {
        await chrome.scripting.executeScript({
          target: { tabId: tab.id },
          files: ["exporter.js"],
        });
        window.close();
      } catch {
        status.textContent = "Couldn’t start the scan. Reload X Bookmarks and try again.";
        start.disabled = false;
      }
    });
  } else {
    status.textContent = "Open X History, select Bookmarks, then click this extension again.";
    open.hidden = false;
  }
} catch {
  status.textContent = "Open X History, select Bookmarks, then click this extension again.";
  open.hidden = false;
}
