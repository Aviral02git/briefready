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
  source: "rules" | "ai";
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
