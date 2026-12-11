export type Label = "confirmed" | "unclear" | "missing";

export type Category =
  | "deliverable"
  | "feature"
  | "scope"
  | "constraint"
  | "technology"
  | "timeline"
  | "budget"
  | "responsibility"
  | "audience"
  | "content"
  | "design"
  | "acceptance"
  | "revisions"
  | "hosting"
  | "payment"
  | "quality"
  | "other";

export type Priority = 1 | 2 | 3;

/**
 * Where a point came from: the built-in rules, the language model, a client's
 * answer in the round-trip link, or an earlier review that already settled it.
 */
export type Source = "rules" | "ai" | "client" | "carried";

export interface Item {
  id: string;
  label: Label;
  category: Category;
  /** Short human readable title. */
  title: string;
  /** Exact phrase from the pasted request. Always present for confirmed and unclear items. */
  quote?: string;
  start?: number;
  end?: number;
  /** Why the item has this label. */
  note: string;
  /** Question for the client (unclear and missing items). */
  question?: string;
  priority: Priority;
  source: Source;
  /** Message in a pasted thread that stated this point (1-based). */
  message?: number;
  /** Speaker of that message. */
  speaker?: string;
  /** Set on a point a client confirmed through the answer link: the question it answers. */
  answeredQuestion?: string;
  /** Set when the earlier review settled this point with different words. */
  previous?: string;
}

export interface BriefSection {
  key: string;
  title: string;
  body: string;
}

export interface ChecklistEntry {
  id: string;
  text: string;
  /** "confirmed" entries come from the request. "tbc" entries are open decisions. */
  status: "confirmed" | "tbc";
  done: boolean;
}

export interface QuestionEntry {
  id: string;
  priority: Priority;
  text: string;
  /** The client wording the question refers to, if any. */
  about?: string;
}

export interface Review {
  text: string;
  items: Item[];
}

export interface Outputs {
  brief: BriefSection[];
  checklist: ChecklistEntry[];
  questions: QuestionEntry[];
}

/**
 * Decisions that hold one value at a time (one budget, one deadline, one
 * platform). One settled answer closes the area, which is not true of scope or
 * feature lists.
 */
export const SINGLE_VALUE_CATEGORIES: Category[] = [
  "budget", "timeline", "technology", "hosting", "payment", "revisions", "acceptance", "design", "deliverable", "audience", "content", "responsibility",
];
