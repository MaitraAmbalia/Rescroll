import { formatDate, headlineFrom, hostOf, siteOf, titleFromUrl } from "@/features/bookmarks/display";
import { useCallback, useEffect, useState } from "react";
import type { Bookmark } from "./sample-bookmarks";

export type SavedBookmark = {
  id: string;
  url: string;
  title: string | null;
  source: "manual" | "whatsapp" | "reddit" | "x";
  rawText: string | null;
  summary: string | null;
  takeaway: string | null;
  author: string | null;
  enrichedAt: string | null;
  postedAt: string | null;
  createdAt: string;
  status: "inbox" | "learning" | "completed" | "archived";
  topics: { id: string; name: string }[];
};

export type ReviewCard = {
  id: string;
  bookmarkId: string;
  prompt: string;
  answer: string;
  enabled: boolean;
  dueAt: string | null;
};

export async function api<T>(path: string, method = "GET", body?: unknown): Promise<T> {
  const response = await fetch(`/api/${path}`, {
    method,
    cache: "no-store",
    ...(body === undefined ? {} : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error ?? "The local service is unavailable.");
  return result as T;
}

async function listBookmarks() {
  const items: SavedBookmark[] = [];
  for (let offset = 0; ; offset += 100) {
    const { bookmarks } = await api<{ bookmarks: SavedBookmark[] }>(`bookmarks?limit=100&offset=${offset}`);
    items.push(...bookmarks);
    if (bookmarks.length < 100) return items;
  }
}

type Library = { items: SavedBookmark[]; feed: string[]; cards: ReviewCard[] };

export function useLocalLibrary() {
  const [library, setLibrary] = useState<Library>();
  const [loadError, setLoadError] = useState("");

  const refresh = useCallback(async () => {
    const [items, feed, cards] = await Promise.all([
      listBookmarks(),
      api<{ bookmarks: SavedBookmark[] }>("feed?target=30"),
      api<{ cards: ReviewCard[] }>("review-cards?limit=100"),
    ]);
    setLibrary({ items, feed: feed.bookmarks.map(({ id }) => id), cards: cards.cards });
    setLoadError("");
  }, []);

  const reload = useCallback(() => {
    void refresh().catch((error: Error) => setLoadError(error.message));
  }, [refresh]);

  useEffect(() => {
    const timer = window.setTimeout(reload, 0);
    return () => window.clearTimeout(timer);
  }, [reload]);

  function updateItem(item: SavedBookmark, reopen = false) {
    setLibrary((current) => current && {
      ...current,
      items: current.items.map((previous) => previous.id === item.id ? item : previous),
      feed: reopen ? [item.id, ...current.feed.filter((id) => id !== item.id)] : current.feed,
    });
  }

  function updateCard(card: ReviewCard) {
    setLibrary((current) => {
      if (!current) return current;
      const cards = current.cards.some(({ id }) => id === card.id)
        ? current.cards.map((previous) => previous.id === card.id ? card : previous)
        : [...current.cards, card];
      return { ...current, cards };
    });
  }

  const [aiEnabled, setAiEnabled] = useState(false);
  useEffect(() => {
    api<{ ai: { enabled: boolean } }>("status").then(({ ai }) => setAiEnabled(ai.enabled), () => setAiEnabled(false));
  }, []);

  return { library, loadError, reload, refresh, updateItem, updateCard, aiEnabled };
}

const sourceLabels = { manual: "Saved link", whatsapp: "WhatsApp", reddit: "Reddit", x: "X" };

export function toDeckBookmark(item: SavedBookmark, question?: ReviewCard): Bookmark {
  const site = siteOf(item.url, item.source);
  const text = item.rawText?.trim() ?? "";
  // Posts carry their own words, so lead with them instead of the link.
  const fromText = !item.summary && item.source === "x" && text ? headlineFrom(text) : null;
  const title = fromText?.headline || (item.title && !(item.source === "x" && item.title.startsWith("@")) ? item.title : titleFromUrl(item.url));
  const description = item.summary ?? (fromText ? fromText.body : text);
  const origin = item.source === "x" && item.author ? `${item.author} on X` : sourceLabels[item.source];
  return {
    id: item.id,
    topic: item.topics[0]?.name ?? site.label,
    source: hostOf(item.url),
    title,
    description,
    takeaway: item.takeaway ?? undefined,
    origin,
    date: formatDate(item.postedAt ?? item.createdAt),
    kind: item.source,
    url: item.url,
    Icon: site.Icon,
    theme: site.theme,
    question,
  };
}
