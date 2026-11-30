(() => {
  "use strict";

  const xHosts = ["x.com", "www.x.com", "twitter.com", "www.twitter.com"];
  const onBookmarkRoute = () => xHosts.includes(location.hostname)
    && /^\/i\/(?:bookmarks|history(?:\/bookmarks)?)\/?$/.test(location.pathname);
  const primaryColumn = () => document.querySelector('[data-testid="primaryColumn"]');
  const panelId = "rescroll-x-bookmark-export";
  if (!onBookmarkRoute() || !document.body) return;

  const existingPanel = document.getElementById(panelId);
  if (existingPanel) {
    existingPanel.focus();
    return;
  }

  const posts = new Map();
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const host = document.createElement("div");
  host.id = panelId;
  host.tabIndex = -1;

  const shadow = host.attachShadow({ mode: "closed" });
  const style = new CSSStyleSheet();
  style.replaceSync(`
    :host {
      all: initial;
      position: fixed;
      z-index: 2147483647;
      right: 16px;
      bottom: 16px;
      width: min(330px, calc(100vw - 32px));
      color: #f8fafc;
      font: 14px/1.45 system-ui, sans-serif;
    }
    section {
      padding: 14px;
      border: 1px solid #475569;
      border-radius: 12px;
      background: #172033;
      box-shadow: 0 8px 24px #0005;
    }
    header { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
    h2 { margin: 0; font-size: 15px; }
    p { color: #e2e8f0; margin: 5px 0 12px; }
    footer { display: flex; gap: 8px; }
    button {
      padding: 6px 10px;
      border: 1px solid #64748b;
      border-radius: 6px;
      background: transparent;
      color: inherit;
      font: inherit;
      cursor: pointer;
    }
    button:focus-visible { outline: 2px solid #bfdbfe; outline-offset: 2px; }
    .download { background: #bfdbfe; border-color: #bfdbfe; color: #172033; font-weight: 650; }
    .close { border: 0; font-size: 18px; line-height: 1; }
    button[hidden] { display: none; }
  `);
  shadow.adoptedStyleSheets = [style];
  const section = document.createElement("section");
  const header = document.createElement("header");
  const title = document.createElement("h2");
  title.id = "export-title";
  title.textContent = "Export X bookmarks";
  section.setAttribute("aria-labelledby", title.id);

  function makeButton(label) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = label;
    return button;
  }

  const close = makeButton("×");
  close.className = "close";
  close.setAttribute("aria-label", "Close export panel");
  header.append(title, close);

  const status = document.createElement("p");
  status.setAttribute("role", "status");
  status.textContent = "Loading bookmarks…";
  const footer = document.createElement("footer");
  const stop = makeButton("Stop scan");
  const download = makeButton("Download CSV");
  download.className = "download";
  download.hidden = true;
  footer.append(stop, download);
  section.append(header, status, footer);
  shadow.append(section);
  document.body.append(host);
  stop.focus({ preventScroll: true });

  let stopped = false;

  function finish(message) {
    status.textContent = message;
    stop.hidden = true;
    download.hidden = posts.size === 0;
  }

  function count() {
    return `${posts.size.toLocaleString()} bookmark${posts.size === 1 ? "" : "s"}`;
  }

  stop.addEventListener("click", () => {
    stopped = true;
    finish(`Scan stopped. Found ${count()}.`);
    if (!download.hidden) download.focus();
  });

  close.addEventListener("click", () => {
    stopped = true;
    host.remove();
  });

  download.addEventListener("click", () => {
    const headers = ["url", "source", "external_id", "author", "text", "posted_at"];
    const rows = [...posts.values()].map((post) => headers.map((key) => csvCell(post[key])).join(","));
    const csv = ["\uFEFF" + headers.join(","), ...rows, ""].join("\r\n");
    const href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = href;
    link.download = "x-bookmarks-" + new Date().toISOString().slice(0, 10) + ".csv";
    shadow.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(href), 30_000);
  });

  function csvCell(value) {
    // Prevent spreadsheet apps from treating user-authored text as a formula.
    const safe = /^[\t\r\n]|^\s*[=+\-@]/u.test(value) ? "'" + value : value;
    return '"' + safe.replaceAll('"', '""') + '"';
  }

  function belongsToPost(element, article) {
    if (element.closest("article") !== article) return false;
    const card = element.closest('div[role="link"], [data-testid="quoteTweet"]');
    return !card || card === article || !article.contains(card);
  }

  function postLink(anchor) {
    const url = new URL(anchor.href);
    if (!xHosts.includes(url.hostname)) return null;
    const match = url.pathname.match(/^\/(?:([a-z0-9_]{1,15})|i\/web)\/status\/(\d+)\/?$/i);
    if (!match) return null;
    return {
      url: "https://x.com" + url.pathname.replace(/\/$/, ""),
      external_id: match[2],
      author: match[1] || "",
      posted_at: anchor.querySelector("time")?.dateTime || "",
    };
  }

  function visibleText(node) {
    if (!node) return "";
    if (node.nodeType === Node.TEXT_NODE) return node.textContent;
    if (node.nodeName === "IMG") return node.alt;
    if (node.nodeName === "BR") return "\n";
    return [...node.childNodes].map(visibleText).join("");
  }

  function collect(column) {
    for (const article of column.querySelectorAll('article[data-testid="tweet"]')) {
      if (article.parentElement.closest("article") || article.closest('[hidden], [aria-hidden="true"]')) continue;
      const links = [...article.querySelectorAll('a[href*="/status/"]')]
        .filter((anchor) => belongsToPost(anchor, article))
        .map(postLink)
        .filter(Boolean);
      const post = links.find(({ posted_at }) => posted_at) || links[0];
      if (!post || posts.has(post.external_id)) continue;
      const text = [...article.querySelectorAll('[data-testid="tweetText"]')]
        .find((element) => belongsToPost(element, article));
      posts.set(post.external_id, { ...post, source: "x", text: visibleText(text).trim() });
    }
  }

  function bookmarksSelected(column) {
    if (/^\/i\/bookmarks\/?$/.test(location.pathname)) return true;

    const selectedTabs = column?.querySelectorAll(
      '[role="tab"][aria-selected="true"], a[aria-current="page"]',
    ) ?? [];
    return [...selectedTabs].some((tab) => {
      const label = tab.getAttribute("aria-label") || tab.textContent;
      const path = tab.pathname ?? tab.querySelector("a[href]")?.pathname;
      return /^bookmarks$/i.test(label.trim())
        || /^\/i\/(?:bookmarks|history(?:\/bookmarks)?)\/?$/.test(path ?? "");
    });
  }

  async function scan() {
    // History can show Likes without a full navigation. Check the selected tab
    // before collecting any posts and again on every scan iteration.
    if (!bookmarksSelected(primaryColumn())) {
      finish("Select Bookmarks in X History, close this panel, then start the scan again.");
      return;
    }

    const scroller = document.scrollingElement;
    window.scrollTo({ top: 0, behavior: "instant" });
    let lastChange = performance.now();
    let previousHeight = -1;
    let previousCount = 0;

    while (!stopped && host.isConnected) {
      const column = primaryColumn();
      if (!onBookmarkRoute() || !bookmarksSelected(column)) {
        finish(`Left X Bookmarks. Found ${count()}.`);
        return;
      }

      if (column) collect(column);
      const height = scroller.scrollHeight;
      const viewport = scroller.clientHeight;
      const top = scroller.scrollTop;
      if (height !== previousHeight || posts.size !== previousCount) {
        lastChange = performance.now();
        previousHeight = height;
        previousCount = posts.size;
        if (posts.size) status.textContent = `Scanning… ${count()} found.`;
      }

      if (top + viewport < height - 2) {
        window.scrollTo({ top: top + Math.max(1, Math.floor(viewport * 0.7)), behavior: "instant" });
        if (scroller.scrollTop > top) lastChange = performance.now();
      }

      const loading = column?.querySelector('[role="progressbar"]');
      const idleLimit = loading ? 30_000 : posts.size ? 8_000 : 15_000;
      if (performance.now() - lastChange >= idleLimit) {
        if (posts.size === 0) {
          finish("No bookmarks found. Check that X shows your saved posts, then try again.");
        } else if (loading || top + viewport < height - 2) {
          finish(`X stopped loading or scrolling. Found ${count()} so far.`);
        } else {
          finish(`X stopped showing new posts. Found ${count()}.`);
        }
        return;
      }
      await wait(400);
    }
  }

  void scan().catch(() => finish(`The scan ended early. Found ${count()}.`));
})();
