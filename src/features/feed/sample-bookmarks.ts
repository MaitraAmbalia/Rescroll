import { Binary, Blocks, Globe2, Network, Timer, type LucideIcon } from "lucide-react";

export const bookmarks: Bookmark[] = [
  {
    id: "event-loop", topic: "JavaScript", source: "MDN Web Docs", Icon: Network, theme: "violet", time: 4,
    title: "JavaScript's event loop",
    description: "Follow a task from the call stack to the queue and see how JavaScript stays responsive while asynchronous work happens.",
    url: "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Event_loop",
    question: {
      prompt: "When can the event loop run the next queued task?",
      answer: "When the current JavaScript job has run to completion and any queued microtasks have been drained.",
    },
  },
  {
    id: "react-state", topic: "React", source: "React Docs", Icon: Blocks, theme: "pink", time: 5,
    title: "State as a snapshot",
    description: "Explore why updating state schedules a render and why event handlers still see the state from the render that created them.",
    url: "https://react.dev/learn/state-as-a-snapshot",
    question: {
      prompt: "What state does an event handler see after calling a state setter?",
      answer: "It still sees the state snapshot from its current render. The setter schedules a new render with the updated state.",
    },
  },
  {
    id: "http-cache", topic: "Web fundamentals", source: "MDN Web Docs", Icon: Globe2, theme: "blue", time: 6,
    title: "How the browser caches HTTP responses",
    description: "Learn when the browser can reuse a response and when it needs to ask the server whether the response has changed.",
    url: "https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/Caching",
  },
  {
    id: "binary-search", topic: "Algorithms", source: "CP-Algorithms", Icon: Binary, theme: "green", time: 5,
    title: "Binary search beyond sorted arrays",
    description: "Start with finding a value in a sorted array, then use the same idea to find where a monotonic condition changes.",
    url: "https://cp-algorithms.com/num_methods/binary_search.html",
    question: {
      prompt: "What makes a condition suitable for binary search?",
      answer: "Across an ordered search space, the condition changes truth value at most once. This lets each check discard half the remaining search space.",
    },
  },
  {
    id: "web-performance", topic: "Performance", source: "web.dev", Icon: Timer, theme: "orange", time: 4,
    title: "The three Core Web Vitals",
    description: "Understand how loading speed, interaction responsiveness, and visual stability shape the experience of a page.",
    url: "https://web.dev/articles/vitals",
  },
];

export type Bookmark = {
  id: string;
  topic: string;
  source: string;
  Icon: LucideIcon;
  theme: string;
  time?: number;
  title: string;
  description: string;
  url: string;
  question?: { prompt: string; answer: string };
  /** Claude's one-line takeaway, when the item has been summarized. */
  takeaway?: string;
  /** Where the bookmark came from, such as "WhatsApp" or "@user on X". */
  origin?: string;
  /** Short display date for when the item was posted or saved. */
  date?: string;
  /** Source kind used by Library filters. */
  kind?: "manual" | "whatsapp" | "reddit" | "x";
};
