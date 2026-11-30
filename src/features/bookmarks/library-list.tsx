import { ChevronDown, ExternalLink, Plus, Search, X as Close } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import type { Bookmark } from "@/features/feed/sample-bookmarks";

export type ReadingState = "unread" | "later" | "done";

const PAGE = 30;
const statusFilters = [["all", "All"], ["unread", "Unread"], ["later", "For later"], ["done", "Done"]] as const;
const sourceFilters = [["all", "All sources"], ["whatsapp", "WhatsApp"], ["x", "X"], ["other", "Links"]] as const;
const stateLabels: Record<ReadingState, string> = { unread: "Unread", later: "For later", done: "Done" };

export function LibraryList({ bookmarks, stateOf, openId, onToggle, renderDetails, renderAction, importPanel, importOpenByDefault }: {
  bookmarks: Bookmark[];
  stateOf: (id: string) => ReadingState;
  openId?: string;
  onToggle: (id: string) => void;
  renderDetails?: (bookmark: Bookmark) => ReactNode;
  renderAction?: (bookmark: Bookmark) => ReactNode;
  importPanel?: ReactNode;
  importOpenByDefault?: boolean;
}) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<(typeof statusFilters)[number][0]>("all");
  const [source, setSource] = useState<(typeof sourceFilters)[number][0]>("all");
  const [shown, setShown] = useState(PAGE);
  const [importOpen, setImportOpen] = useState(Boolean(importOpenByDefault));

  const sourceOf = (bookmark: Bookmark) => bookmark.kind === "whatsapp" || bookmark.kind === "x" ? bookmark.kind : "other";
  const counts = useMemo(() => {
    const result: Record<string, number> = { all: bookmarks.length, whatsapp: 0, x: 0, other: 0 };
    for (const bookmark of bookmarks) result[sourceOf(bookmark)]++;
    return result;
  }, [bookmarks]);
  const showSources = (counts.whatsapp > 0 ? 1 : 0) + (counts.x > 0 ? 1 : 0) + (counts.other > 0 ? 1 : 0) > 1;

  const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
  const filtered = bookmarks.filter((bookmark) => {
    if (status !== "all" && stateOf(bookmark.id) !== status) return false;
    if (source !== "all" && sourceOf(bookmark) !== source) return false;
    if (!terms.length) return true;
    const haystack = [bookmark.title, bookmark.description, bookmark.url, bookmark.topic, bookmark.origin, bookmark.takeaway].join(" ").toLowerCase();
    return terms.every((term) => haystack.includes(term));
  });
  const visible = filtered.slice(0, shown);

  function reset<T>(setter: (value: T) => void) {
    return (value: T) => {
      setter(value);
      setShown(PAGE);
    };
  }

  return (
    <section className="library-panel" aria-label="Bookmarks">
      <div className="library-toolbar">
        <label className="search-field">
          <Search size={18} aria-hidden="true" />
          <span className="visually-hidden">Search bookmarks</span>
          <input type="search" value={query} placeholder={`Search ${bookmarks.length} bookmarks`} onChange={(event) => reset(setQuery)(event.target.value)} />
          {query && <button type="button" aria-label="Clear search" onClick={() => reset(setQuery)("")}><Close size={16} /></button>}
        </label>
        {importPanel && (
          <button type="button" className="quiet-button import-toggle" aria-label="Import bookmarks" aria-expanded={importOpen} onClick={() => setImportOpen(!importOpen)}>
            <Plus size={18} aria-hidden="true" /><span className="import-label">Import</span>
          </button>
        )}
      </div>
      {importPanel && importOpen && <div className="import-panel">{importPanel}</div>}

      <div className="filter-row" role="group" aria-label="Filter by reading state">
        {statusFilters.map(([value, label]) => (
          <button key={value} type="button" className="chip" aria-pressed={status === value} onClick={() => reset(setStatus)(value)}>{label}</button>
        ))}
      </div>
      {showSources && (
        <div className="filter-row" role="group" aria-label="Filter by source">
          {sourceFilters.filter(([value]) => value === "all" || counts[value] > 0).map(([value, label]) => (
            <button key={value} type="button" className="chip chip-quiet" aria-pressed={source === value} onClick={() => reset(setSource)(value)}>
              {label}<span className="chip-count">{counts[value]}</span>
            </button>
          ))}
        </div>
      )}

      <p className="library-summary" role="status">
        {filtered.length === bookmarks.length ? `${bookmarks.length} bookmarks` : `${filtered.length} of ${bookmarks.length} bookmarks`}
      </p>

      <ul className="library-list">
        {visible.map((bookmark) => {
          const state = stateOf(bookmark.id);
          const open = openId === bookmark.id;
          const snippet = bookmark.takeaway || bookmark.description;
          return (
            <li key={bookmark.id} className={open ? "is-open" : undefined}>
              <div className="library-row">
                <span className={`library-icon theme-${bookmark.theme}`} aria-hidden="true"><bookmark.Icon size={19} /></span>
                <div className="library-main">
                  <a className="library-title" href={bookmark.url} target="_blank" rel="noreferrer">
                    {bookmark.title}<ExternalLink size={14} aria-label="opens in a new tab" />
                  </a>
                  <p className="library-meta">
                    <span className={`state-dot state-${state}`}>{stateLabels[state]}</span>
                    {bookmark.origin && <span>{bookmark.origin}</span>}
                    <span className="meta-host">{bookmark.source}</span>
                    {bookmark.date && <span>{bookmark.date}</span>}
                  </p>
                  {snippet && <p className="library-snippet">{snippet}</p>}
                </div>
                <div className="library-actions">
                  {renderAction?.(bookmark)}
                  {renderDetails && (
                    <button type="button" className="icon-button" aria-expanded={open} aria-label={`${open ? "Hide" : "Show"} details for ${bookmark.title}`} onClick={() => onToggle(bookmark.id)}>
                      <ChevronDown size={18} />
                    </button>
                  )}
                </div>
              </div>
              {open && renderDetails && <div className="library-details">{renderDetails(bookmark)}</div>}
            </li>
          );
        })}
      </ul>

      {!filtered.length && (
        <p className="library-empty">
          {terms.length ? "No bookmarks match that search." : status === "later" ? "Bookmarks you swipe left on appear here." : "Nothing here yet."}
        </p>
      )}
      {filtered.length > shown && (
        <button type="button" className="quiet-button show-more" onClick={() => setShown(shown + PAGE)}>
          Show {Math.min(PAGE, filtered.length - shown)} more
        </button>
      )}
    </section>
  );
}
