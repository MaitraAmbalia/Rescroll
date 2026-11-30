export type Candidate = {
  url: string;
  rawText: string | null;
  title?: string | null;
  author?: string | null;
  postedAt?: Date | null;
};

export type XPost = { url: string; text?: string | null; author?: string | null; postedAt?: string | null };

const messageHeader = /^(?:\[\d{1,4}[/.\-]\d{1,2}[/.\-]\d{1,4},?\s+\d{1,2}:\d{2}(?::\d{2})?\s*(?:[ap]\.?m\.?)?\]\s*|\d{1,4}[/.\-]\d{1,2}[/.\-]\d{1,4},?\s+\d{1,2}:\d{2}(?::\d{2})?\s*(?:[ap]\.?m\.?)?\s+[-–]\s+)/i;
const formattingMarks = /[\u200e\u200f\ufeff]/g;

export function parsePastedLinks(text: string): Candidate[] {
  return text.split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((url) => ({ url, rawText: null }));
}

export function parseWhatsApp(text: string) {
  const candidates: Candidate[] = [];
  let message: string[] | null = null;
  let recognized = false;

  function addMessage(lines: string[]) {
    const text = lines.join("\n").trim();
    const urls = [...text.matchAll(/https?:\/\/[^\s<>"']+/gi)].map(([url]) => {
      const link = url.replace(/[.,!?;]+$/, "");
      const trailing = link.match(/\)+$/)?.[0].length ?? 0;
      if (trailing === 0) return link;
      const excess = link.split(")").length - link.split("(").length;
      const remove = Math.min(trailing, Math.max(0, excess));
      return link.slice(0, link.length - remove);
    });
    const rawText = text.replace(/https?:\/\/[^\s<>"']+/gi, "").trim().slice(0, 4000);
    for (const url of urls) candidates.push({ url, rawText: rawText || null });
  }

  for (const line of text.replace(formattingMarks, "").split(/\r?\n/)) {
    const header = line.match(messageHeader);
    if (header) {
      if (message) addMessage(message);
      const body = line.slice(header[0].length);
      // WhatsApp prefixes user messages with "Sender: ". Avoid retaining it.
      const sender = body.match(/^[^:\n]{1,120}:\s+/);
      message = [sender ? body.slice(sender[0].length) : body];
      recognized = true;
    } else if (message) {
      message.push(line);
    }
  }
  if (message) addMessage(message);

  return { candidates, recognized };
}

export function canonicalizeUrl(input: string) {
  if (input.length > 2048 || /\s/.test(input) || !/^https?:\/\//i.test(input)) return null;

  try {
    const url = new URL(input);
    if (!url.hostname || url.username || url.password) return null;

    const host = url.hostname.replace(/^(?:www\.|m\.|mobile\.)/, "");
    // Share and search-context parameters that do not change the content.
    const siteTracking = host === "youtube.com" || host === "youtu.be" ? /^(?:si|pp|feature)$/i
      : host === "x.com" || host === "twitter.com" ? /^(?:s|t|ref_src)$/i
      : null;
    const query = url.search.slice(1).split("&").filter((segment) => {
      const [key] = new URLSearchParams(segment).keys();
      if (siteTracking?.test(key ?? "")) return false;
      return !/^(?:utm_(?:source|medium|campaign|term|content|id)|fbclid|gclid)$/i.test(key ?? "");
    }).join("&");
    if (query !== url.search.slice(1)) url.search = query;
    return url.href;
  } catch {
    return null;
  }
}

// RFC 4180 rows: quoted fields may contain commas, doubled quotes, and line breaks.
function parseCsvRows(text: string) {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let index = 0; index < text.length; index++) {
    const char = text[index];
    if (quoted) {
      if (char === '"' && text[index + 1] === '"') { field += '"'; index++; }
      else if (char === '"') quoted = false;
      else field += char;
    } else if (char === '"') quoted = true;
    else if (char === ",") { row.push(field); field = ""; }
    else if (char === "\n" || char === "\r") {
      if (char === "\r" && text[index + 1] === "\n") index++;
      row.push(field);
      if (row.some(Boolean)) rows.push(row);
      row = [];
      field = "";
    } else field += char;
  }
  row.push(field);
  if (row.some(Boolean)) rows.push(row);
  return rows;
}

// The exporter prefixes formula-like cells with an apostrophe for spreadsheet safety.
const unprotect = (value: string) => /^'(?:[\t\r\n]|\s*[=+\-@])/.test(value) ? value.slice(1) : value;

/** Builds a bookmark candidate from one X post, keeping the post text as the excerpt. */
export function xPostCandidate(post: XPost): Candidate {
  const text = post.text?.trim().slice(0, 4000) || null;
  const handle = post.author?.trim().replace(/^@/, "").slice(0, 64);
  const author = handle ? `@${handle}` : null;
  const firstLine = text?.split(/\r?\n/)[0].slice(0, 120) ?? null;
  const postedAt = post.postedAt ? new Date(post.postedAt) : null;
  return {
    url: post.url.trim(),
    rawText: text,
    author,
    title: firstLine ? (author ? `${author}: ${firstLine}` : firstLine) : author ? `Post by ${author}` : null,
    postedAt: postedAt && !Number.isNaN(postedAt.getTime()) ? postedAt : null,
  };
}

/** Parses the CSV written by extensions/x-bookmark-exporter. */
export function parseXCsv(text: string) {
  const [header, ...rows] = parseCsvRows(text.replace(/^﻿/, ""));
  const columns = header?.map((name) => name.trim().toLowerCase()) ?? [];
  const column = (name: string) => columns.indexOf(name);
  const url = column("url");
  if (url < 0) return { candidates: [], recognized: false };
  const pick = (row: string[], index: number) => index < 0 ? null : unprotect(row[index] ?? "");
  const candidates = rows.map((row) => xPostCandidate({
    url: pick(row, url) ?? "",
    text: pick(row, column("text")),
    author: pick(row, column("author")),
    postedAt: pick(row, column("posted_at")),
  })).filter(({ url }) => url);
  return { candidates, recognized: true };
}

const entities: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

function decodeEntities(text: string) {
  return text.replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (match, entity: string) => {
    if (entity[0] === "#") {
      const code = entity[1].toLowerCase() === "x" ? parseInt(entity.slice(2), 16) : parseInt(entity.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : match;
    }
    return entities[entity.toLowerCase()] ?? match;
  });
}

function htmlToText(html: string) {
  return decodeEntities(html.replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, "")).trim();
}

// "17.09.2024 07:48:00 UTC+05:30" -> Date
function parseTelegramDate(title: string | undefined) {
  const match = title?.match(/^(\d{2})\.(\d{2})\.(\d{4}) (\d{2}):(\d{2}):(\d{2})(?: UTC([+-]\d{2}):?(\d{2}))?/);
  if (!match) return null;
  const [, day, month, year, hour, minute, second, zoneHour = "+00", zoneMinute = "00"] = match;
  const date = new Date(`${year}-${month}-${day}T${hour}:${minute}:${second}${zoneHour}:${zoneMinute}`);
  return Number.isNaN(date.getTime()) ? null : date;
}

// Pasted source code mentions script and stylesheet URLs that are not bookmarks.
const pastedCode = /<(?:!doctype|html|head|script|link|style|body|div)\b/i;

type ChatMessage = { sender: string; postedAt: Date | null; text: string; urls: string[] };

/**
 * Parses a Telegram Desktop HTML export (messages.html, messages2.html, ...).
 * This is also the format produced when a WhatsApp chat is imported into Telegram and exported.
 * Sender names are used only to group neighbouring messages and are never stored.
 */
export function parseTelegramHtml(html: string) {
  if (!/class="message default/.test(html)) return { candidates: [], recognized: false };
  const messages: ChatMessage[] = [];
  let lastSender = "";

  for (const block of html.split(/<div class="message default[^"]*"/).slice(1)) {
    const names = [...block.matchAll(/<div class="from_name">\s*([^<\n]*)/g)].map(([, name]) => name.trim());
    // Joined messages omit the outer sender, so carry it forward. Prefer the original (forwarded) author.
    const sender = names.at(-1) || lastSender;
    lastSender = sender;
    const dates = [...block.matchAll(/class="(?:pull_right )?date details" title="([^"]+)"/g)].map(([, title]) => title);
    const textHtml = block.match(/<div class="text">([\s\S]*?)<\/div>/)?.[1] ?? "";
    const text = htmlToText(textHtml);
    const urls = pastedCode.test(text) ? []
      : [...textHtml.matchAll(/<a href="(https?:\/\/[^"]+)"/gi)].map(([, href]) => decodeEntities(href));
    messages.push({ sender, postedAt: parseTelegramDate(dates.at(-1) ?? dates[0]), text, urls });
  }

  const candidates: Candidate[] = [];
  messages.forEach((message, index) => {
    if (!message.urls.length) return;
    let context = message.text;
    for (const url of message.urls) context = context.split(url).join(" ");
    context = context.replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
    if (!context) {
      // A bare link is often explained by the same person in the next message.
      const next = messages[index + 1];
      const near = next && message.postedAt && next.postedAt
        && Math.abs(next.postedAt.getTime() - message.postedAt.getTime()) <= 10 * 60_000;
      if (next && near && next.sender === message.sender && !next.urls.length && !pastedCode.test(next.text)) context = next.text;
    }
    for (const url of new Set(message.urls)) {
      candidates.push({ url, rawText: context.slice(0, 4000) || null, postedAt: message.postedAt });
    }
  });
  return { candidates, recognized: true };
}
