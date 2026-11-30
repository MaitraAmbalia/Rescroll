import { Sparkles } from "lucide-react";
import { useState } from "react";
import { api, type ReviewCard, type SavedBookmark } from "@/features/feed/local-library";

/** Claude actions for one bookmark. Nothing is sent until the user clicks a button. */
export function ClaudePanel({ item, onBookmark, onCard }: {
  item: SavedBookmark;
  onBookmark: (item: SavedBookmark) => void;
  onCard: (card: ReviewCard) => void;
}) {
  const [excerpt, setExcerpt] = useState("");
  const [busy, setBusy] = useState<"summary" | "question">();
  const [message, setMessage] = useState("");
  const hasText = Boolean(item.rawText?.trim());

  async function summarize() {
    setBusy("summary");
    setMessage("");
    try {
      const body = excerpt.trim() ? { excerpt: excerpt.trim() } : {};
      const { bookmark } = await api<{ bookmark: SavedBookmark }>(`bookmarks/${item.id}/enrich`, "POST", body);
      onBookmark(bookmark);
      setExcerpt("");
      setMessage("Summary and topics saved.");
    } catch (error) {
      setMessage((error as Error).message);
    } finally {
      setBusy(undefined);
    }
  }

  async function draftQuestion() {
    setBusy("question");
    setMessage("");
    try {
      const { card } = await api<{ card: ReviewCard }>(`bookmarks/${item.id}/question`, "POST", {});
      onCard(card);
      setMessage("Question drafted. Enable review when you want to practice it.");
    } catch (error) {
      setMessage((error as Error).message);
    } finally {
      setBusy(undefined);
    }
  }

  return (
    <div className="claude-panel">
      {item.summary && <p><strong>Summary:</strong> {item.summary}</p>}
      {item.takeaway && <p><strong>Takeaway:</strong> {item.takeaway}</p>}
      {hasText && <details><summary>Text Claude will read</summary><p className="claude-source">{item.rawText}</p></details>}
      <label>{hasText ? "Replace the excerpt (optional)" : "Paste an excerpt from the source so Claude has something to read"}
        <textarea value={excerpt} rows={2} maxLength={20_000} disabled={Boolean(busy)} onChange={(event) => setExcerpt(event.target.value)} />
      </label>
      <div>
        <button type="button" className="solid-button" disabled={Boolean(busy) || (!hasText && !excerpt.trim())} onClick={summarize}>
          <Sparkles size={15} />{busy === "summary" ? "Summarizing…" : item.enrichedAt ? "Summarize again" : "Summarize with Claude"}
        </button>
        <button type="button" className="quiet-button" disabled={Boolean(busy) || !hasText} onClick={draftQuestion}>
          {busy === "question" ? "Drafting…" : "Draft a question"}
        </button>
      </div>
      {message && <p role="status">{message}</p>}
    </div>
  );
}
