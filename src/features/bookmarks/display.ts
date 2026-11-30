import {
  Bookmark as BookmarkIcon, Code2, Github, Linkedin, MessageCircle, Newspaper, Trophy, Twitter, Youtube, type LucideIcon,
} from "lucide-react";

export type Site = { label: string; Icon: LucideIcon; theme: string };

const sites: [RegExp, Site][] = [
  [/(^|\.)(youtube\.com|youtu\.be)$/, { label: "YouTube", Icon: Youtube, theme: "red" }],
  [/(^|\.)(linkedin\.com|lnkd\.in)$/, { label: "LinkedIn", Icon: Linkedin, theme: "blue" }],
  [/(^|\.)(x\.com|twitter\.com)$/, { label: "X", Icon: Twitter, theme: "ink" }],
  [/(^|\.)github\.com$/, { label: "GitHub", Icon: Github, theme: "ink" }],
  [/(^|\.)(reddit\.com|redd\.it)$/, { label: "Reddit", Icon: Newspaper, theme: "orange" }],
  [/(^|\.)(codeforces\.com|leetcode\.com|codechef\.com|atcoder\.jp|cses\.fi)$/, { label: "Practice", Icon: Trophy, theme: "amber" }],
  [/(^|\.)(geeksforgeeks\.org|stackoverflow\.com|dev\.to)$/, { label: "Dev", Icon: Code2, theme: "teal" }],
];

export function hostOf(url: string) {
  try {
    return new URL(url).hostname.replace(/^(www|m|mobile)\./, "");
  } catch {
    return url;
  }
}

export function siteOf(url: string, source?: string): Site {
  const host = hostOf(url);
  const match = sites.find(([pattern]) => pattern.test(host));
  if (match) return match[1];
  if (source === "whatsapp") return { label: "Link", Icon: MessageCircle, theme: "green" };
  return { label: "Link", Icon: BookmarkIcon, theme: "violet" };
}

function humanize(segment: string) {
  let text = segment;
  try {
    text = decodeURIComponent(segment);
  } catch {
    // Keep the raw segment when it is not valid percent-encoding.
  }
  text = text.replace(/\.(html?|php|aspx?|pdf)$/i, "").replace(/[-_+]+/g, " ").replace(/\s+/g, " ").trim();
  if (!text) return "";
  const sentence = text[0].toUpperCase() + text.slice(1);
  return sentence.length > 90 ? sentence.slice(0, 87).replace(/\s+\S*$/, "") + "…" : sentence;
}

// Path segments that identify a record rather than describe it.
const isIdentifier = (segment: string) => /^(\d+|[0-9a-f]{8,}|[A-Za-z0-9_-]{20,})$/.test(segment) && !/[-_].*[-_]/.test(segment);

/** A readable title for a bookmark that has no saved title. */
export function titleFromUrl(url: string): string {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return url;
  }
  const host = hostOf(url);
  const parts = parsed.pathname.split("/").filter(Boolean);

  if (/youtube\.com$|youtu\.be$/.test(host)) {
    if (parts[0]?.startsWith("@")) return `${parts[0]} on YouTube`;
    return parts[0] === "shorts" ? "YouTube Short" : parts[0] === "playlist" ? "YouTube playlist" : parts[0] === "live" ? "YouTube live stream" : "YouTube video";
  }
  if (/(^|\.)x\.com$|twitter\.com$/.test(host)) {
    return parts[1] === "status" ? `Post by @${parts[0]}` : parts[0] ? `@${parts[0]} on X` : "X";
  }
  if (host === "linkedin.com" && parts[0] === "safety") {
    const target = parsed.searchParams.get("url");
    if (target) return hostOf(target);
  }
  if (host === "linkedin.com") {
    if (parts[0] === "posts" && parts[1]) {
      const [author, ...rest] = parts[1].split("_");
      const slug = rest.join("_").replace(/-(share|activity|ugcPost)-.*$/i, "").replace(/-\d{10,}.*$/, "");
      return humanize(slug) || `LinkedIn post by ${humanize(author)}`;
    }
    if (parts[0] === "in" && parts[1]) return `${humanize(parts[1].replace(/-[0-9a-f]{6,}$/, ""))} on LinkedIn`;
    if (parts[0] === "jobs") return "LinkedIn job";
    return "LinkedIn";
  }
  if (host === "lnkd.in") return "LinkedIn link";
  if (host === "github.com" && parts.length >= 2) return `${parts[0]}/${parts[1]}`;
  if (host === "codeforces.com") {
    const problem = parsed.pathname.match(/(?:problemset\/problem|contest|gym)\/(\d+)(?:\/problem)?\/([A-Z]\d?)/i);
    if (problem) return `Codeforces ${problem[1]}${problem[2].toUpperCase()}`;
    if (parts[0] === "blog") return "Codeforces blog post";
  }
  if (host === "leetcode.com" && parts[0] === "problems" && parts[1]) return humanize(parts[1]);
  if (/reddit\.com$/.test(host)) {
    const comment = parsed.pathname.match(/\/r\/([^/]+)\/comments\/[^/]+\/([^/]+)/);
    if (comment) return `${humanize(comment[2])} · r/${comment[1]}`;
    if (parts[0] === "r" && parts[1]) return `r/${parts[1]}`;
  }
  if (host === "play.google.com" && parsed.searchParams.get("id")) {
    const app = parsed.searchParams.get("id")!.split(".").at(-1) ?? "";
    return `${humanize(app)} on Google Play`;
  }
  if (host === "gemini.google.com") return "Gemini conversation";
  if (host === "chatgpt.com" || host === "chat.openai.com") return "ChatGPT conversation";
  if (host === "meet.google.com") return "Google Meet link";
  if (host === "docs.google.com") return parts[0] === "spreadsheets" ? "Google Sheet" : parts[0] === "forms" ? "Google Form" : "Google Doc";

  for (const segment of [...parts].reverse()) {
    if (isIdentifier(segment) || /^(details|app|index|home|view|watch|go|search|en|share|p|s)$/i.test(segment)) continue;
    const cleaned = segment.replace(/-[0-9a-f]{8,12}$/i, "");
    const title = humanize(cleaned);
    if (title.length > 2) return /\s/.test(title) ? title : `${title} · ${host}`;
  }
  return host;
}

/** Splits saved post text into a short headline and the remaining body. */
export function headlineFrom(text: string) {
  const trimmed = text.trim();
  const [first, ...rest] = trimmed.split(/\r?\n/);
  const firstLine = first.trim();
  if (firstLine.length <= 110) return { headline: firstLine, body: rest.join("\n").trim() };
  const sentence = firstLine.match(/^.{20,110}?[.!?](\s|$)/)?.[0].trim();
  const headline = sentence ?? firstLine.slice(0, 100).replace(/\s+\S*$/, "") + "…";
  return { headline, body: trimmed.slice(headline.replace(/…$/, "").length).trim() };
}

export function formatDate(value: string | null | undefined) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const sameYear = date.getFullYear() === new Date().getFullYear();
  return date.toLocaleDateString(undefined, { day: "numeric", month: "short", ...(sameYear ? {} : { year: "numeric" }) });
}
