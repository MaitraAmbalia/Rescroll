import { useState, type ChangeEvent, type FormEvent } from "react";
import { api } from "@/features/feed/local-library";
import { parseTelegramHtml, parseXCsv, type Candidate } from "./parse";

type Format = "urls" | "whatsapp" | "chat-html" | "x-csv";
type Result = { added: number; duplicates: number; invalid: number };

const formats: Record<Format, { label: string; accept?: string; multiple?: boolean; hint: string }> = {
  urls: { label: "Pasted links", hint: "Paste one URL per line." },
  whatsapp: { label: "WhatsApp text export", accept: ".txt,text/plain", hint: "Choose the .txt file from WhatsApp’s Export chat." },
  "chat-html": {
    label: "Chat HTML export (Telegram or WhatsApp via Telegram)", accept: ".html,text/html", multiple: true,
    hint: "Choose every messages*.html file from the export folder. Files are read in your browser and only links with nearby text are sent to the app.",
  },
  "x-csv": { label: "X bookmarks CSV", accept: ".csv,text/csv", hint: "Choose the CSV from the X Bookmark Exporter extension." },
};

// Keep each request well under the API's 1 MiB body limit.
function batches(items: Candidate[]) {
  const groups: Candidate[][] = [];
  let group: Candidate[] = [];
  let size = 0;
  for (const item of items) {
    const itemSize = JSON.stringify(item).length;
    if (group.length && (group.length >= 500 || size + itemSize > 600_000)) {
      groups.push(group);
      group = [];
      size = 0;
    }
    group.push(item);
    size += itemSize;
  }
  if (group.length) groups.push(group);
  return groups;
}

export function ImportForm({ onImported }: { onImported: () => Promise<void> }) {
  const [format, setFormat] = useState<Format>("urls");
  const [text, setText] = useState("");
  const [parsed, setParsed] = useState<Candidate[]>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const config = formats[format];
  const usesItems = format === "chat-html" || format === "x-csv";

  async function chooseFiles(event: ChangeEvent<HTMLInputElement>) {
    const files = [...(event.target.files ?? [])];
    setMessage("");
    setParsed(undefined);
    setText("");
    if (!files.length) return;
    try {
      if (format === "whatsapp") {
        if (files[0].size > 1024 * 1024) throw new Error("Choose an export smaller than 1 MiB.");
        setText(await files[0].text());
        return;
      }
      const candidates: Candidate[] = [];
      for (const file of files) {
        const result = format === "x-csv" ? parseXCsv(await file.text()) : parseTelegramHtml(await file.text());
        if (!result.recognized) {
          throw new Error(format === "x-csv"
            ? `${file.name} has no url column. Use the CSV from the X Bookmark Exporter.`
            : `${file.name} is not a chat HTML export. Choose the messages.html files.`);
        }
        candidates.push(...result.candidates);
      }
      setParsed(candidates);
      const withText = candidates.filter(({ rawText }) => rawText).length;
      setMessage(`Found ${candidates.length} links in ${files.length} ${files.length === 1 ? "file" : "files"} (${withText} with surrounding text).`);
    } catch (error) {
      setMessage((error as Error).message || "Could not read the export.");
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setBusy(true);
    const total: Result = { added: 0, duplicates: 0, invalid: 0 };
    let sent = 0;
    try {
      if (usesItems && parsed) {
        const groups = batches(parsed);
        for (const [index, items] of groups.entries()) {
          setMessage(`Importing batch ${index + 1} of ${groups.length}…`);
          const result = await api<Result>("imports", "POST", {
            format: "items",
            source: format === "x-csv" ? "x" : "whatsapp",
            items: items.map(({ url, rawText, title, author, postedAt }) => ({
              url, rawText, title, author, postedAt: postedAt?.toISOString() ?? null,
            })),
          });
          total.added += result.added;
          total.duplicates += result.duplicates;
          total.invalid += result.invalid;
          sent++;
        }
      } else {
        Object.assign(total, await api<Result>("imports", "POST", { format, text }));
        sent++;
      }
      await onImported().catch(() => undefined);
      setMessage(`${total.added} added · ${total.duplicates} duplicates · ${total.invalid} invalid`);
      setText("");
      setParsed(undefined);
      form.reset();
    } catch (error) {
      const progress = sent ? ` ${total.added} links were added before the error.` : "";
      setMessage(`${(error as Error).message}${progress}`);
      // Some batches may have been saved before the error.
      if (sent) await onImported().catch(() => undefined);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="local-form" onSubmit={submit} aria-label="Import bookmarks">
      <h2>Import bookmarks</h2>
      <label>Import format
        <select value={format} disabled={busy} onChange={(event) => {
          setFormat(event.target.value as Format);
          setText("");
          setParsed(undefined);
          setMessage("");
        }}>
          {Object.entries(formats).map(([value, { label }]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
      <p className="form-hint">{config.hint}</p>
      {config.accept && <label>{config.multiple ? "Choose files" : "Choose a file"}
        <input key={format} type="file" accept={config.accept} multiple={config.multiple} disabled={busy} onChange={chooseFiles} />
      </label>}
      {!usesItems && <label>{format === "urls" ? "URLs, one per line" : "Export text"}
        <textarea required value={text} disabled={busy} onChange={(event) => setText(event.target.value)} rows={3} />
      </label>}
      <button type="submit" className="solid-button" disabled={busy || (usesItems ? !parsed?.length : !text.trim())}>
        {busy ? "Importing…" : "Import"}
      </button>
      {message && <p role="status">{message}</p>}
    </form>
  );
}
