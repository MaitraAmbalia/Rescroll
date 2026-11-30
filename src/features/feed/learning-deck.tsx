"use client";

import {
  ArrowDownLeft, ArrowLeft, ArrowRight, ArrowUpRight, Bookmark as BookmarkIcon,
  Check, CircleHelp, Clock3, Flame, Layers3, RotateCcw, Sparkles, Target, Zap,
} from "lucide-react";
import {
  useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type PointerEvent,
} from "react";
import { ClaudePanel } from "@/features/bookmarks/claude-panel";
import { ImportForm } from "@/features/imports/import-form";
import { QuestionForm } from "@/features/revision/question-form";
import { api, toDeckBookmark, useLocalLibrary, type ReviewCard, type SavedBookmark } from "./local-library";
import { bookmarks as sampleBookmarks, type Bookmark } from "./sample-bookmarks";
import { DAILY_GOAL, XP_PER_BOOKMARK, dayKey, emptyProgress, getReadingStats, type Progress } from "./progress";

const storageKey = "bookmark-learning-v1";
const progressChanged = "bookmark-progress-changed";
const tabs = [
  { id: "learn", label: "Learn", Icon: Layers3 },
  { id: "library", label: "Library", Icon: BookmarkIcon },
  { id: "review", label: "Review", Icon: RotateCcw },
] as const;

function subscribe(onChange: () => void) {
  window.addEventListener("storage", onChange);
  window.addEventListener(progressChanged, onChange);
  return () => {
    window.removeEventListener("storage", onChange);
    window.removeEventListener(progressChanged, onChange);
  };
}

function readProgress(key: string) {
  try {
    return window.localStorage.getItem(key) ?? "";
  } catch {
    return "";
  }
}

function parseProgress(saved: string): Progress {
  try {
    return saved ? JSON.parse(saved) : emptyProgress;
  } catch {
    return emptyProgress;
  }
}

function TopicArt({ bookmark }: { bookmark: Bookmark }) {
  const { Icon } = bookmark;
  return (
    <div className={`topic-art theme-${bookmark.theme}`}>
      <span aria-hidden="true" className="art-orbit orbit-outer" />
      <span aria-hidden="true" className="art-orbit orbit-inner" />
      <span aria-hidden="true" className="art-node node-top" />
      <span aria-hidden="true" className="art-node node-right" />
      <span aria-hidden="true" className="art-node node-bottom" />
      <Sparkles aria-hidden="true" className="art-star star-left" size={25} />
      <Sparkles aria-hidden="true" className="art-star star-right" size={18} />
      <div className="art-tile" aria-hidden="true"><Icon size={54} strokeWidth={1.55} /></div>
      <span className="art-topic"><span />{bookmark.topic}</span>
    </div>
  );
}

function ProgressPanel({ stats }: { stats: ReturnType<typeof getReadingStats> }) {
  return (
    <aside className="progress-panel" aria-label="Your progress">
      <section className="goal-panel">
        <div className="panel-heading">
          <span className="panel-icon goal-icon"><Target size={20} /></span>
          <h2>Daily goal</h2>
        </div>
        <p>Finish {DAILY_GOAL} bookmarks today.</p>
        <div className="goal-total"><strong>{stats.today}<span> / {DAILY_GOAL}</span></strong><span>bookmarks</span></div>
        <progress aria-label="Daily reading goal" max={DAILY_GOAL} value={stats.today} />
        {stats.today >= DAILY_GOAL && <p className="goal-reached"><Check size={16} /> Goal reached</p>}
      </section>
      <section className="stats-panel" aria-label="Streak and experience">
        <div><span className="panel-icon fire-icon"><Flame size={21} /></span><span><strong>{stats.streak} {stats.streak === 1 ? "day" : "days"}</strong><small>Current streak</small></span></div>
        <div><span className="panel-icon xp-icon"><Zap size={21} /></span><span><strong>{stats.xp} XP</strong><small>Total earned</small></span></div>
      </section>
      <section className="hint-panel">
        <div className="panel-heading"><CircleHelp size={18} /><h2>How to swipe</h2></div>
        <p><kbd><ArrowLeft size={14} /></kbd> Left for Later</p>
        <p><kbd><ArrowRight size={14} /></kbd> Right for Done</p>
      </section>
    </aside>
  );
}

export function LearningDeck() {
  const [sample, setSample] = useState(false);
  const key = sample ? storageKey : storageKey + "-local";
  const saved = useSyncExternalStore(subscribe, () => readProgress(key), () => "");
  const { library, loadError, reload, refresh, updateItem, updateCard, aiEnabled } = useLocalLibrary();
  const [questionBookmark, setQuestionBookmark] = useState<string>();
  const [pending, setPending] = useState(false);
  const [temporaryProgress, setTemporaryProgress] = useState<Progress>();
  const progress = temporaryProgress ?? parseProgress(saved);
  const [tab, setTab] = useState<(typeof tabs)[number]["id"]>("learn");
  const [libraryFilter, setLibraryFilter] = useState<"all" | "later">("all");
  const [revealed, setRevealed] = useState(false);
  const [tried, setTried] = useState<string[]>([]);
  const [announcement, setAnnouncement] = useState("");
  const [dragX, setDragX] = useState(0);
  const [dragging, setDragging] = useState(false);
  const card = useRef<HTMLElement>(null);
  const gesture = useRef<{ id: number; x: number; y: number; horizontal: boolean } | null>(null);
  const animating = useRef(false);

  const now = new Date();
  const today = dayKey(now);
  const stats = getReadingStats(progress.decisions, now);
  const bookmarks = sample ? sampleBookmarks : (library?.items ?? []).map((item) => toDeckBookmark(item));
  const done = new Set(sample
    ? progress.decisions.filter(({ action }) => action === "done").map(({ id }) => id)
    : library?.items.filter(({ status }) => status === "completed").map(({ id }) => id));
  const later = new Set(progress.decisions.filter(({ action }) => action === "later").map(({ id }) => id));
  const session = progress.decisions.slice(progress.sessionStart);
  const seen = new Set(session.map(({ id }) => id));
  const byId = new Map(bookmarks.map((bookmark) => [bookmark.id, bookmark]));
  const eligible = sample ? bookmarks : (library?.feed ?? []).flatMap((id) => {
    const bookmark = byId.get(id);
    return bookmark ? [bookmark] : [];
  });
  const queue = eligible.filter(({ id }) => !done.has(id) && !seen.has(id))
    .slice(0, Math.max(0, DAILY_GOAL - session.length));
  const active = queue[0];
  const sessionSize = session.length + queue.length;
  const sampleDue = sample ? bookmarks.filter(({ id, question }) => question && progress.review[id] && progress.review[id] <= today)
    .sort((first, second) => tried.indexOf(first.id) - tried.indexOf(second.id)) : [];
  const realDue = sample ? [] : (library?.cards ?? []).filter((entry) => entry.enabled && entry.dueAt &&
    Date.parse(entry.dueAt) <= now.getTime() && byId.has(entry.bookmarkId));
  const realReview = realDue[0];
  const reviewBookmark = realReview && byId.get(realReview.bookmarkId);
  const reviewCard = reviewBookmark ? { ...reviewBookmark, question: realReview } : sampleDue[0];
  const dueCount = sampleDue.length + realDue.length;
  const reviewCount = sample ? Object.keys(progress.review).length : (library?.cards ?? []).filter(({ enabled }) => enabled).length;
  const shown = tab === "learn" ? active : tab === "review" ? reviewCard : undefined;
  const canSwipe = !pending && (tab === "learn" ? Boolean(active) : tab === "review" && revealed && Boolean(reviewCard));
  const negativeLabel = tab === "review" ? "Again" : "Later";
  const positiveLabel = tab === "review" ? "Got it" : "Done";

  function save(next: Progress) {
    try {
      window.localStorage.setItem(key, JSON.stringify(next));
      window.dispatchEvent(new Event(progressChanged));
    } catch {
      setTemporaryProgress(next);
    }
  }

  function toggleReview(bookmark: Bookmark) {
    if (!bookmark.question) return;
    const review = { ...progress.review };
    if (review[bookmark.id]) {
      delete review[bookmark.id];
      setAnnouncement("Removed from review.");
    } else {
      review[bookmark.id] = today;
      setAnnouncement("Added to review.");
    }
    save({ ...progress, review });
  }

  function choose(positive: boolean) {
    if (!canSwipe || !shown || animating.current) return;
    const bookmark = shown;
    const finish = async () => {
      try {
        if (tab === "learn") {
          const previousStatus = library?.items.find(({ id }) => id === bookmark.id)?.status;
          if (!sample && positive) {
            setPending(true);
            const { bookmark: updated } = await api<{ bookmark: SavedBookmark }>(`bookmarks/${bookmark.id}`, "PATCH", { status: "completed" });
            updateItem(updated);
          }
          save({ ...progress, decisions: [...progress.decisions, {
            id: bookmark.id, day: today, action: positive ? "done" : "later",
            previousStatus: previousStatus === "learning" ? "learning" : "inbox",
          }] });
          setAnnouncement(positive ? `+${XP_PER_BOOKMARK} XP · Bookmark completed` : "Saved for later.");
        } else {
          if (realReview) {
            setPending(true);
            const { card: updated } = await api<{ card: ReviewCard }>(`review-cards/${realReview.id}`, "PATCH", { rating: positive ? "got-it" : "again" });
            updateCard(updated);
            setAnnouncement(positive ? "Reviewed. This card returns in 24 hours." : "This card returns in 10 minutes.");
          } else if (positive) {
            save({ ...progress, review: { ...progress.review, [bookmark.id]: dayKey(now, 1) } });
            setAnnouncement("Reviewed. This card returns tomorrow.");
          } else {
            setTried((previous) => [...previous.filter((id) => id !== bookmark.id), bookmark.id]);
            setAnnouncement("This card stays in today’s review queue.");
          }
          setRevealed(false);
        }
      } catch (error) {
        setAnnouncement((error as Error).message);
      } finally {
        animating.current = false;
        setPending(false);
        setDragX(0);
      }
    };

    if (!card.current || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      animating.current = true;
      void finish();
      return;
    }

    animating.current = true;
    const direction = positive ? 1 : -1;
    const animation = card.current.animate([
      { transform: `translateX(${dragX}px) rotate(${dragX * 0.045}deg)`, opacity: 1 },
      { transform: `translateX(${direction * 200}px) rotate(${direction * 13}deg)`, opacity: 0 },
    ], { duration: 180, easing: "ease-in", fill: "forwards" });
    void animation.finished.then(() => {
      animation.cancel();
      return finish();
    }, finish);
  }

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.repeat || !canSwipe) return;
      if (event.target instanceof Element && event.target.closest("input, textarea, select, [contenteditable]")) return;
      if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        event.preventDefault();
        choose(event.key === "ArrowRight");
      }
    }

    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  function beginDrag(event: PointerEvent<HTMLElement>) {
    if (!canSwipe || animating.current || !event.isPrimary || event.button !== 0) return;
    if ((event.target as Element).closest("a, button")) return;
    gesture.current = { id: event.pointerId, x: event.clientX, y: event.clientY, horizontal: false };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function moveDrag(event: PointerEvent<HTMLElement>) {
    const pointer = gesture.current;
    if (!pointer || pointer.id !== event.pointerId) return;
    const x = event.clientX - pointer.x;
    const y = event.clientY - pointer.y;
    if (!pointer.horizontal && Math.abs(x) < 8) return;
    if (!pointer.horizontal && Math.abs(y) > Math.abs(x)) return;
    pointer.horizontal = true;
    setDragging(true);
    setDragX(x);
  }

  function endDrag(event: PointerEvent<HTMLElement>) {
    const pointer = gesture.current;
    if (!pointer || pointer.id !== event.pointerId) return;
    gesture.current = null;
    setDragging(false);
    const distance = event.clientX - pointer.x;
    if (event.type === "pointerup" && pointer.horizontal && Math.abs(distance) >= 75) {
      choose(distance > 0);
    } else {
      setDragX(0);
    }
  }

  function selectTab(next: typeof tab) {
    if (animating.current || pending) return;
    gesture.current = null;
    setDragX(0);
    setDragging(false);
    setTab(next);
    setRevealed(false);
    setAnnouncement("");
  }

  async function undo() {
    const decision = session.at(-1);
    if (!decision || animating.current || pending) return;
    setPending(true);
    try {
      if (!sample && decision.action === "done") {
        const { bookmark: updated } = await api<{ bookmark: SavedBookmark }>(`bookmarks/${decision.id}`, "PATCH", { status: decision.previousStatus ?? "inbox" });
        updateItem(updated, true);
      }
      save({ ...progress, decisions: progress.decisions.slice(0, -1) });
      setAnnouncement("Last swipe undone.");
    } catch (error) {
      setAnnouncement((error as Error).message);
    } finally {
      setPending(false);
    }
  }

  async function restart() {
    setPending(true);
    try {
      if (!sample) await refresh();
      save({ ...progress, sessionStart: progress.decisions.length });
      setAnnouncement("");
    } catch (error) {
      setAnnouncement((error as Error).message);
    } finally {
      setPending(false);
    }
  }

  function changeMode(nextSample: boolean) {
    setTemporaryProgress(undefined);
    setSample(nextSample);
    setQuestionBookmark(undefined);
    selectTab(nextSample ? "learn" : "library");
  }

  function openQuestions(id: string) {
    setQuestionBookmark(id);
    setLibraryFilter("all");
    selectTab("library");
  }

  const hasMore = sample ? done.size < bookmarks.length
    : (library?.items ?? []).some(({ status }) => status === "inbox" || status === "learning");
  const ready = sample || Boolean(library);
  const isEmpty = ready && !bookmarks.length;
  const titles = { learn: "Today’s Deck", library: "Your Library", review: "Review" };
  const subtitles = {
    learn: "Work through a few saved ideas, one swipe at a time.",
    library: "Find a source, revisit something saved for later, or add a question to review.",
    review: "Recall what you learned, then check your answer.",
  };

  return (
    <div className="app-shell">
      <header className="sidebar">
        <div className="brand"><span className="brand-mark"><BookmarkIcon size={21} fill="currentColor" /></span>Bookmark<span>.</span></div>
        <nav className="main-nav" aria-label="Main navigation">
          {tabs.map(({ id, label, Icon }) => (
            <button key={id} type="button" aria-current={tab === id ? "page" : undefined} onClick={() => selectTab(id)}>
              <Icon size={20} aria-hidden="true" /><span>{label}</span>
              {id === "review" && dueCount > 0 && <small>{dueCount}</small>}
            </button>
          ))}
        </nav>
        {sample && <div className="sample-label"><span />Sample deck</div>}
        <div className="mobile-stats" aria-label="Current streak and experience"><span><Flame size={17} />{stats.streak}</span><span><Zap size={17} />{stats.xp} XP</span></div>
      </header>

      <main className="workspace">
        <header className="workspace-heading">
          {sample && <span className="mobile-sample">Sample deck</span>}
          <h1>{titles[tab]}</h1>
          <p>{subtitles[tab]}</p>
        </header>

        <div className={`workspace-grid ${tab !== "learn" ? "single-panel" : ""}`}>
          <div className="primary-panel">
            {tab === "learn" && ready && !isEmpty && sessionSize > 0 && (
              <section className="deck-progress" aria-label="Session progress">
                <div><span>Session progress</span><strong>{session.length} <span>/ {sessionSize}</span></strong></div>
                <div className="progress-steps" role="progressbar" aria-label="Cards worked through" aria-valuemin={0} aria-valuemax={sessionSize || 1} aria-valuenow={session.length}>
                  {Array.from({ length: sessionSize || DAILY_GOAL }, (_, index) => (
                    <span key={index} className={index < session.length ? "filled" : ""} />
                  ))}
                </div>
              </section>
            )}

            {!ready && !loadError && <p className="library-empty" role="status">Loading local bookmarks…</p>}
            {!sample && loadError && (
              <section className="empty-panel">
                <h2>Couldn’t load the local library</h2>
                <p>{loadError}</p>
                <div>
                  <button className="solid-button" type="button" onClick={reload}>Try again</button>
                  <button className="quiet-button" type="button" onClick={() => changeMode(true)}>Try sample deck</button>
                </div>
              </section>
            )}
            {tab === "library" && ready && (
              <section className="library-panel" aria-label="Bookmarks">
                {!sample && <ImportForm onImported={refresh} />}
                <div className="library-filters" aria-label="Filter bookmarks">
                  <button type="button" aria-pressed={libraryFilter === "all"} onClick={() => setLibraryFilter("all")}>All bookmarks</button>
                  <button type="button" aria-pressed={libraryFilter === "later"} onClick={() => setLibraryFilter("later")}>For later</button>
                </div>
                <ul className="library-list">
                  {bookmarks.filter(({ id }) => libraryFilter === "all" || (later.has(id) && !done.has(id))).map((bookmark) => (
                    <li key={bookmark.id}>
                      <div className="library-row">
                      <span className={`library-icon theme-${bookmark.theme}`}><bookmark.Icon size={21} /></span>
                      <div><p>{bookmark.topic} · {done.has(bookmark.id) ? "Done" : later.has(bookmark.id) ? "For later" : "Unread"}</p>
                        <a href={bookmark.url} target="_blank" rel="noreferrer">{bookmark.title}<ArrowUpRight size={15} /></a>
                      </div>
                      {sample && bookmark.question && <button type="button" className="review-toggle" aria-label={`Review ${bookmark.title}`} aria-pressed={Boolean(progress.review[bookmark.id])} onClick={() => toggleReview(bookmark)}><RotateCcw size={15} /><span>Review</span></button>}
                        {!sample && <button type="button" className="review-toggle" aria-label={`Questions for ${bookmark.title}`} aria-expanded={questionBookmark === bookmark.id} onClick={() => setQuestionBookmark(questionBookmark === bookmark.id ? undefined : bookmark.id)}><CircleHelp size={15} /><span>Questions</span></button>}
                      </div>
                      {!sample && questionBookmark === bookmark.id && (() => {
                        const item = library?.items.find(({ id }) => id === bookmark.id);
                        return <>
                          {aiEnabled && item && <ClaudePanel item={item} onBookmark={updateItem} onCard={updateCard} />}
                          <QuestionForm bookmarkId={bookmark.id} cards={(library?.cards ?? []).filter(({ bookmarkId }) => bookmarkId === bookmark.id)} onChange={updateCard} />
                        </>;
                      })()}
                    </li>
                  ))}
                </ul>
                {sample && <button className="quiet-button" type="button" onClick={() => changeMode(false)}>Back to local library</button>}
                {libraryFilter === "later" && !bookmarks.some(({ id }) => later.has(id) && !done.has(id)) && <p className="library-empty">Bookmarks you swipe left on will appear here.</p>}
              </section>
            )}

            {tab !== "library" && shown && (
              <>
                {tab === "review" && <p className="review-count">{dueCount} due today</p>}
                <div className="card-stack">
                  <article
                    key={tab === "review" && realReview ? realReview.id : shown.id}
                    ref={card}
                    className={`deck-card ${canSwipe ? "swipeable" : ""} ${dragging ? "dragging" : ""}`}
                    style={{ "--drag-x": `${dragX}px`, "--drag-angle": `${dragX * 0.045}deg` } as CSSProperties}
                    onPointerDown={beginDrag}
                    onPointerMove={moveDrag}
                    onPointerUp={endDrag}
                    onPointerCancel={endDrag}
                    onLostPointerCapture={endDrag}
                  >
                    <TopicArt bookmark={shown} />
                    {Math.abs(dragX) > 22 && <span className={`swipe-stamp ${dragX > 0 ? "stamp-positive" : "stamp-negative"}`} aria-hidden="true">{dragX > 0 ? positiveLabel : negativeLabel}</span>}
                    <div className="card-content">
                      {tab === "learn" ? (
                        <>
                          <div className="card-meta"><span>{shown.source}</span>{shown.time && <span><Clock3 size={15} />{shown.time} min read</span>}</div>
                          <h2>{shown.title}</h2>
                          {shown.description && <p>{shown.description}</p>}
                          <div className="card-links">
                            <a href={shown.url} target="_blank" rel="noreferrer">Open source <ArrowUpRight size={17} /></a>
                            {sample && shown.question && <button type="button" className="review-toggle" aria-label="Review this bookmark" aria-pressed={Boolean(progress.review[shown.id])} onClick={() => toggleReview(shown)}><RotateCcw size={15} /><span>Review</span></button>}
                            {!sample && <button type="button" className="review-toggle" onClick={() => openQuestions(shown.id)}><CircleHelp size={15} /><span>Questions</span></button>}
                          </div>
                        </>
                      ) : shown.question && (
                        <>
                          <div className="card-meta"><span>{shown.title}</span></div>
                          <h2>{shown.question.prompt}</h2>
                          {revealed ? <p>{shown.question.answer}</p> : <button className="solid-button" type="button" onClick={() => setRevealed(true)}>Reveal answer</button>}
                        </>
                      )}
                    </div>
                  </article>
                </div>
                {(tab === "learn" || revealed) && <div className="deck-actions">
                  <button type="button" className="swipe-button later-button" disabled={pending} onClick={() => choose(false)}><ArrowDownLeft size={21} />{negativeLabel}</button>
                  {tab === "learn" && <button type="button" className="undo-button" disabled={!session.length || pending} aria-label="Undo last swipe" title="Undo last swipe" onClick={undo}><RotateCcw size={20} /></button>}
                  <button type="button" className="swipe-button done-button" disabled={pending} onClick={() => choose(true)}><Check size={21} />{positiveLabel}</button>
                </div>}
              </>
            )}

            {tab === "learn" && ready && !active && (
              <section className="empty-panel">
                <span className="empty-icon"><Sparkles size={34} /></span>
                <h2>{isEmpty ? "Build your first deck" : hasMore ? "Session complete!" : "You cleared the deck!"}</h2>
                <p>{isEmpty ? "Import saved links, a WhatsApp or Telegram chat export, or your X bookmarks to get started."
                  : `${session.filter(({ action }) => action === "done").length} finished · ${session.filter(({ action }) => action === "later").length} saved for later`}</p>
                <div>
                  {hasMore && <button className="solid-button" type="button" disabled={pending} onClick={restart}>{sample ? "Revisit later cards" : "Start next session"}</button>}
                  <button className={isEmpty ? "solid-button" : "quiet-button"} type="button" onClick={() => selectTab("library")}>{isEmpty ? "Import bookmarks" : "View library"}</button>
                  {isEmpty && <button className="quiet-button" type="button" onClick={() => changeMode(true)}>Try sample deck</button>}
                  {session.length > 0 && <button className="quiet-button" type="button" disabled={pending} onClick={undo}>Undo last swipe</button>}
                </div>
              </section>
            )}

            {tab === "review" && ready && !reviewCard && (
              <section className="empty-panel">
                <span className="empty-icon"><RotateCcw size={32} /></span>
                <h2>{reviewCount ? "You’re caught up!" : "Build your review queue"}</h2>
                <p>{reviewCount ? "Reviewed questions return on their next due day." : "Open a bookmark’s questions in the library and enable review when you want to practice."}</p>
                <button className="solid-button" type="button" onClick={() => selectTab("library")}>Open library</button>
              </section>
            )}

            <p className={`action-feedback ${announcement.startsWith("+") ? "xp-feedback" : ""}`} role="status">
              {announcement || (tab === "learn" && active ? "Swipe the card or use the buttons" : "")}
            </p>
          </div>
          {tab === "learn" && <ProgressPanel stats={stats} />}
        </div>
      </main>
    </div>
  );
}
