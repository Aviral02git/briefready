import type { Category } from "./types";

export interface VagueTerm {
  re: RegExp;
  term: string;
  category: Category;
  note: string;
  question: (quote: string) => string;
  priority: 1 | 2 | 3;
}

const ref = (q: string) =>
  `You said "${q}". Can you share 2 or 3 examples you like (links or screenshots) and say what you like about them?`;

/** Vague wording. Each match becomes an Unclear item. Case-insensitive unless noted. */
export const VAGUE_TERMS: VagueTerm[] = [
  {
    re: /\bmodern\b/gi,
    term: "modern",
    category: "design",
    note: "A style word with no reference. Two people will picture two different designs.",
    question: ref,
    priority: 2,
  },
  {
    re: /\b(?:clean|sleek|stylish|elegant|beautiful|attractive|pretty|nice[- ]looking|good[- ]looking|eye[- ]catching|trendy|fresh|premium|polished|creative|unique|professional|high[- ]quality|wow|trustworthy|classy|fancy|aesthetic|gorgeous|stunning|slick|cool)\b/gi,
    term: "style word",
    category: "design",
    note: "A taste word. It does not say what the result should look like.",
    question: ref,
    priority: 2,
  },
  {
    re: /\b(?:simple|simply|basic|minimal|minimalist)\b/gi,
    term: "simple",
    category: "scope",
    note: "Could mean few features, a plain look, or easy to use. These lead to very different work.",
    question: (q) =>
      `By "${q}", do you mean fewer features, a plain visual style, or that it is easy to use? Which features can be left out?`,
    priority: 2,
  },
  {
    re: /\b(?:user[- ]friendly|intuitive|easy to use|easy-to-use|easy|seamless|smooth)\b/gi,
    term: "easy to use",
    category: "quality",
    note: "A usability goal with no task or user attached.",
    question: (q) => `Who will use it, and which 2 or 3 tasks must feel "${q}" for them?`,
    priority: 2,
  },
  {
    re: /\b(?:asap|as soon as possible|urgent(?:ly)?|right away|immediately|in no time|rush(?:ed)?|tight deadline|quick turnaround|short notice)\b/gi,
    term: "urgency",
    category: "timeline",
    note: "Urgency without a date. It cannot be planned or checked.",
    question: (q) =>
      `You said "${q}". What is the exact date you need it by, and is that date fixed (an event or launch) or flexible?`,
    priority: 1,
  },
  {
    re: /\b(?:quickly|soon|fast|speedy|quick|shortly|before long|in a hurry)\b/gi,
    term: "speed",
    category: "timeline",
    note: "Could mean delivery time or how fast the product runs. Neither is stated as a number.",
    question: (q) =>
      `By "${q}", do you mean a delivery date (which one?) or product speed such as page load time?`,
    priority: 1,
  },
  {
    re: /\b(?:cheap(?:ly)?|affordable|low[- ]cost|low budget|tight budget|budget[- ]friendly|inexpensive|too expensive|expensive|overpay|overspend|too much money|not much money|budget (?:is )?flexible|flexible budget|reasonable (?:price|rate|cost|budget)|competitive (?:price|rate))\b/gi,
    term: "cheap",
    category: "budget",
    note: "A price feeling, not a number.",
    question: (q) => `You said "${q}". What budget range or maximum can you commit to?`,
    priority: 1,
  },
  {
    re: /\b(?:scalable|robust|secure|reliable|powerful|flexible(?! budget)|advanced|high[- ]performance|enterprise[- ]grade|future[- ]proof|world[- ]class)\b/gi,
    term: "quality claim",
    category: "quality",
    note: "A quality claim with no measurable target.",
    question: (q) =>
      `What would count as "${q}" for you? For example a number of users, uptime, or a standard it must meet.`,
    priority: 2,
  },
  {
    re: /\b(?:good|great|best|better|decent|proper|standard|usual|normal|regular|typical|full|complete)\b(?=\s+(?:\w+\s+){0,2}(?:site|website|app|design|ux|ui|logo|system|platform|store|shop|dashboard|features?|functionality|experience|quality|performance|seo|content|brand\w*|look))/gi,
    term: "quality word",
    category: "quality",
    note: "A quality or completeness word that depends on the reader's standard.",
    question: (q) => `What does "${q}" include for you? Please list what must be there when it is done.`,
    priority: 3,
  },
  {
    re: /\b(?:etc\.?|and so on|and more(?=\s*(?:[.,;!]|$))|and stuff|and things|and everything|whatever|something like|stuff|things|wagera|wagaira|vagaira|wagairah|aur bhi)\b/gim,
    term: "open-ended list",
    category: "scope",
    note: "The list stops without saying what else is included.",
    question: (q) => `You wrote "${q}". Can you list everything you expect, even small items?`,
    priority: 2,
  },
  {
    re: /\b(?:a few|a couple(?: of)?|several|many|lots of|a lot of|a bunch of|multiple|various|a number of)\s+(?!(?:time|times|day|days|week|weeks|month|months|hour|hours|minutes?|years?)\b)(?:[a-z-]+)(?:\s[a-z-]+)?/gi,
    term: "vague quantity",
    category: "scope",
    note: "A quantity with no number.",
    question: (q) => `How many exactly for "${q}"?`,
    priority: 2,
  },
  {
    re: /\b(?:jaldi(?:\s+(?:se|karo|chahiye|hai))?|jald)\b/gi,
    term: "urgency (Hinglish)",
    category: "timeline",
    note: "Urgency without a date. It cannot be planned or checked.",
    question: (q) =>
      `You said "${q}". What is the exact date you need it by, and is that date fixed (an event or launch) or flexible?`,
    priority: 1,
  },
  {
    re: /\b(?:sasta|sasti|saste|mehnga|mehngi|mehnge|kam\s+(?:budget|paise|kharcha)|budget\s+(?:(?:thoda|bahut|kaafi)\s+)?(?:kam|zyada nahi|nahi)\b|zyada\s+(?:paise|kharcha|budget|paisa)\s+nahi)\b/gi,
    term: "price feeling (Hinglish)",
    category: "budget",
    note: "A price feeling, not a number.",
    question: (q) => `You said "${q}". What budget range or maximum can you commit to?`,
    priority: 1,
  },
  {
    re: /\b(?:ac?ch[ai]e?\s+(?:sa|si|se)|badhiya|badia|shaandaar|shandar|sundar|ekdum\s+(?:best|top|badhiya))\b/gi,
    term: "quality word (Hinglish)",
    category: "quality",
    note: "A quality word that depends on the reader's standard.",
    question: (q) => `What does "${q}" include for you? Please list what must be there when it is done.`,
    priority: 3,
  },
  {
    re: /\b(?:as discussed|as we discussed|as discussed earlier|as usual|the usual|same as (?:last time|before|always|usual)|as before|like last time|like always|like I (?:said|mentioned)|as I (?:said|mentioned)|you know what I mean|you know the drill|as agreed)\b/gi,
    term: "outside context",
    category: "other",
    note: "Refers to an earlier conversation or habit that is not in this message. Whoever reads only this request cannot know what it means.",
    question: (q) => `You wrote "${q}". Can you spell out the details here so nothing depends on memory or older chats?`,
    priority: 1,
  },
  {
    re: /\b(?:better|faster|cheaper|easier|cleaner|nicer|prettier|lighter|simpler|bigger|smaller|more modern|more professional|more engaging|more attractive)\s+than\s+(?:it|this|that|now|before|currently)\b|\b(?:better|faster|cheaper|easier|cleaner|nicer)\s+than\s+the\s+(?:current|existing|old)\b/gi,
    term: "comparison without a baseline",
    category: "quality",
    note: "A comparison that never says what it is measured against, so the target cannot be checked.",
    question: (q) => `You said "${q}". Compared to what exactly, and how will we measure the improvement?`,
    priority: 2,
  },
];

/** Brand references need the brand in capitals: "like Uber", "Same as Practo". Cue words match any case; the brand still requires a capital letter so ordinary words never match. */
export const BRAND_REFERENCE = /\b(?:[Ll]ike|[Ss]imilar to|[Aa]s good as|[Cc]lone of|[Jj]ust like|[Ss]ame as|[Ii]nspired by)\s+(?:the\s+)?(?:[A-Z][\w]*(?:\.[a-z]{2,4})?(?:[ ][A-Z][\w]*)?)/g;

/** All-caps shouting variant: "AN APP LIKE ZOMATO". Brand part still requires capitals so ordinary words never match. */
export const BRAND_REFERENCE_CAPS = /\b(?:LIKE|SIMILAR TO|CLONE OF|SAME AS)\s+(?:THE\s+)?([A-Z]{2,}[\w.]*)/g;

export interface NamedPattern {
  key: string;
  name: string;
  re: RegExp;
}

export interface DeliverablePattern extends NamedPattern {
  /** Decision topics this kind of deliverable always raises. */
  topics: string[];
}

export const DELIVERABLES: DeliverablePattern[] = [
  {
    key: "ecommerce",
    name: "Online store",
    re: /\b(?:e-?commerce(?: (?:site|website|store|platform))?|online (?:store|shop)|web ?shop|store ?front|shopify store)\b/i,
    topics: ["ecommerce"],
  },
  {
    key: "mobile-app",
    name: "Mobile app",
    re: /\b(?:mobile app(?:lication)?|android app|ios app|iphone app|android and ios|ios and android)\b/i,
    topics: ["mobile"],
  },
  {
    key: "app",
    name: "App",
    re: /\b(?:app|application)\b/i,
    topics: ["app"],
  },
  {
    key: "web-app",
    name: "Web application",
    re: /\b(?:web ?app(?:lication)?|portal|platform|marketplace|crm|booking (?:system|platform))\b/i,
    topics: ["webapp"],
  },
  {
    key: "dashboard",
    name: "Dashboard or reports",
    re: /\b(?:dashboard|admin (?:panel|dashboard)|analytics (?:dashboard|report)|reporting tool)\b/i,
    topics: ["data"],
  },
  {
    key: "landing-page",
    name: "Landing page",
    re: /\b(?:landing page|one[- ]page(?: site| website)?|microsite)\b/i,
    topics: ["website"],
  },
  {
    key: "website",
    name: "Website",
    re: /\b(?:web ?site|web ?pages?|company site|portfolio site|blog site)\b/i,
    topics: ["website"],
  },
  {
    key: "logo",
    name: "Logo or brand identity",
    re: /\b(?:logo|brand(?:ing)? identity|brand guidelines|brand kit|style guide|visual identity)\b/i,
    topics: ["logo"],
  },
  {
    key: "ui-design",
    name: "UI/UX design",
    re: /\b(?:ui\/ux|ux\/ui|ui design|ux design|mock-?ups?|wire-?frames?|prototype|figma designs?)\b/i,
    topics: ["design"],
  },
  {
    key: "content",
    name: "Written content",
    re: /\b(?:copy-?writing|blog posts?|articles?|product descriptions?|newsletter content|website copy|content writing|case stud(?:y|ies))\b/i,
    topics: ["writing"],
  },
  {
    key: "social",
    name: "Social media content",
    re: /\b(?:social media (?:posts?|content|management|marketing|handles?|pages?)|instagram (?:posts?|reels?|page)|linkedin (?:posts?|content))\b/i,
    topics: ["social"],
  },
  {
    key: "marketing",
    name: "Marketing work",
    re: /\b(?:seo|ad campaigns?|google ads|facebook ads|email campaigns?|marketing (?:plan|campaign|strategy))\b/i,
    topics: ["marketing"],
  },
  {
    key: "video",
    name: "Video or animation",
    re: /\b(?:video|explainer|animation|motion graphics|reels?)\b/i,
    topics: ["video"],
  },
  {
    key: "api",
    name: "Backend, API or automation",
    re: /\b(?:api|backend|back-end|database|chat ?bot|automation|scraper|integration|plugin|extension)\b/i,
    topics: ["backend"],
  },
  {
    key: "document",
    name: "Document or presentation",
    re: /\b(?:pitch deck|presentation|slides|white ?paper|documentation|business plan)\b/i,
    topics: ["document"],
  },
];

export const FEATURES: NamedPattern[] = [
  { key: "auth", name: "User accounts and login", re: /\b(?:log-?in|sign-?up|sign-?in|user accounts?|authentication|registration|user profiles?)\b/i },
  { key: "payments", name: "Online payments", re: /\b(?:payments?|payment gateway|checkout|stripe|razorpay|paypal|upi|pay online)\b/i },
  { key: "contact", name: "Contact form", re: /\b(?:contact form|contact us|enquiry form|inquiry form|get in touch form)\b/i },
  { key: "booking", name: "Booking or scheduling", re: /\b(?:bookings?|book (?:classes|sessions|appointments|tables|rooms|slots|tickets|services)|appointments?|reservations?|scheduling|calendar)\b/i },
  { key: "search", name: "Search", re: /\b(?:search(?: bar| function(?:ality)?| feature)?|filters?)\b/i },
  { key: "chat", name: "Chat or messaging", re: /\b(?:live chat|chat ?bot|messaging|whatsapp)\b/i },
  { key: "i18n", name: "Multiple languages", re: /\b(?:multi-?lingual|multi-?language|translations?|(?:hindi|english|spanish|french|german|arabic) and (?:hindi|english|spanish|french|german|arabic))\b/i },
  { key: "newsletter", name: "Newsletter signup", re: /\b(?:newsletter|subscribe|mailing list)\b/i },
  { key: "analytics", name: "Analytics", re: /\b(?:analytics|tracking|google analytics|heatmaps?)\b/i },
  { key: "notifications", name: "Notifications", re: /\b(?:notifications?|push alerts?|email alerts?|reminders?)\b/i },
  { key: "cart", name: "Cart or wishlist", re: /\b(?:shopping cart|cart|wish ?list)\b/i },
  { key: "cms", name: "Admin or content management", re: /\b(?:admin (?:panel|area|login)|cms|content management|edit (?:the )?content myself|update (?:the )?content myself)\b/i },
  { key: "reviews", name: "Reviews or ratings", re: /\b(?:reviews?|ratings?|testimonials?)\b/i },
  { key: "dark-mode", name: "Dark mode", re: /\bdark mode\b/i },
  { key: "responsive", name: "Mobile friendly layout", re: /\b(?:responsive|mobile[- ]friendly|mobile[- ]responsive|works? on (?:mobile|phones?)|(?:mobile|phones?)\s+(?:pe|par))\b/i },
  { key: "social-share", name: "Social links or sharing", re: /\b(?:social links?|social sharing|share buttons?|social media (?:links?|integration))\b/i },
  { key: "maps", name: "Maps or location", re: /\b(?:google maps?|maps?|store locator|location finder)\b/i },
  { key: "upload", name: "File upload", re: /\b(?:file uploads?|upload (?:files?|photos?|images?|documents?|resumes?))\b/i },
  { key: "export", name: "Export or download", re: /\b(?:export(?:s)?|download (?:pdf|csv|reports?)|pdf export|csv export)\b/i },
  { key: "roles", name: "Roles and permissions", re: /\b(?:roles?|permissions?|admin and (?:user|customer|staff))\b/i },
  { key: "gallery", name: "Gallery or portfolio", re: /\b(?:gallery|portfolio|showcase)\b/i },
  { key: "blog", name: "Blog", re: /\b(?:blog section|blog page|a blog|blog)\b/i },
  { key: "seo", name: "Search engine optimisation", re: /\bseo\b/i },
];

export const TECH: NamedPattern[] = [
  "WordPress", "Shopify", "Wix", "Squarespace", "Webflow", "React", "Next.js", "Vue", "Angular",
  "Node.js", "Django", "Flask", "Laravel", "PHP", "Python", "Flutter", "React Native", "Swift",
  "Kotlin", "Firebase", "Supabase", "MongoDB", "PostgreSQL", "MySQL", "AWS", "Vercel", "Figma",
  "Canva", "Tailwind", "Bootstrap", "Stripe", "Razorpay", "PayPal", "Zapier", "Google Analytics",
].map((name) => ({
  key: name.toLowerCase(),
  name,
  re: new RegExp(`(?<![\\w.])${name.replace(/[.+*?^$()[\]{}|\\]/g, "\\$&")}(?![\\w])`, "i"),
}));

export const NUMBER_WORDS: Record<string, number> = {
  a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
  ten: 10, eleven: 11, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, fifty: 50, hundred: 100,
};
