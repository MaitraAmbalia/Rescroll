import { useState, type FormEvent } from "react";
import { api, type ReviewCard } from "@/features/feed/local-library";

export function QuestionForm({ bookmarkId, cards, onChange }: {
  bookmarkId: string;
  cards: ReviewCard[];
  onChange: (card: ReviewCard) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function change(path: string, method: string, body: object) {
    setBusy(true);
    setMessage("");
    try {
      const { card } = await api<{ card: ReviewCard }>(path, method, body);
      onChange(card);
      return true;
    } catch (error) {
      setMessage((error as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    if (await change("review-cards", "POST", { bookmarkId, prompt: values.get("prompt"), answer: values.get("answer") })) form.reset();
  }

  return (
    <div className="local-questions">
      {cards.map((card) => (
        <div key={card.id}>
          <p>{card.prompt}</p>
          <button type="button" className="quiet-button" disabled={busy} aria-pressed={card.enabled} onClick={() => {
            void change(`review-cards/${card.id}`, "PATCH", { enabled: !card.enabled });
          }}>{card.enabled ? "Disable review" : "Enable review"}</button>
        </div>
      ))}
      <form className="local-form" aria-label="New review question" onSubmit={create}>
        <label>Question <input name="prompt" required maxLength={500} /></label>
        <label>Answer <textarea name="answer" required maxLength={4000} rows={2} /></label>
        <button type="submit" className="solid-button" disabled={busy}>Save question</button>
      </form>
      {message && <p role="status">{message}</p>}
    </div>
  );
}
