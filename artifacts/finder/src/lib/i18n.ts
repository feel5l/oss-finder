export const ARABIC_RE = /[\u0600-\u06FF]/;

export function detectLang(text: string): "ar" | "en" {
  return ARABIC_RE.test(text) ? "ar" : "en";
}

export type Lang = "ar" | "en";

const dict = {
  appName: { ar: "مكتشف المصادر المفتوحة", en: "OSS Finder" },
  tagline: {
    ar: "اكتشف، قيّم، وشغّل أي مشروع مفتوح المصدر محلياً بأمر واحد.",
    en: "Discover, evaluate, and run any open-source project locally — in one command.",
  },
  search: { ar: "بحث", en: "Search" },
  searching: { ar: "جاري البحث…", en: "Searching…" },
  searchPlaceholder: {
    ar: "صف ما تحتاج إليه — مثال: نظام إدارة محتوى خفيف بـ Node.js",
    en: "Describe what you need — e.g. a lightweight Node.js CMS with markdown",
  },
  examples: { ar: "أمثلة", en: "Try" },
  recentSearches: { ar: "أبحاث حديثة", en: "Recent searches" },
  noResults: { ar: "لا توجد نتائج", en: "No results yet" },
  startQuery: {
    ar: "اكتب هدفك بالأعلى لتبدأ — سيقوم الذكاء الاصطناعي بترتيب المشاريع لك.",
    en: "Type your goal above to begin — AI will rank projects against your intent.",
  },
  install: { ar: "تثبيت محلي", en: "Install locally" },
  installing: { ar: "جاري التثبيت", en: "Installing" },
  view: { ar: "عرض", en: "View" },
  details: { ar: "تفاصيل", en: "Details" },
  health: { ar: "الصحة", en: "Health" },
  relevance: { ar: "الملاءمة", en: "Relevance" },
  finalScore: { ar: "النتيجة", en: "Score" },
  stars: { ar: "نجوم", en: "Stars" },
  forks: { ar: "تفرعات", en: "Forks" },
  issues: { ar: "قضايا", en: "Issues" },
  language: { ar: "اللغة", en: "Language" },
  license: { ar: "الترخيص", en: "License" },
  minStars: { ar: "حد أدنى للنجوم", en: "Min stars" },
  filters: { ar: "تصفية", en: "Filters" },
  sortBy: { ar: "ترتيب", en: "Sort" },
  sortRelevance: { ar: "الأكثر ملاءمة", en: "Best match" },
  sortStars: { ar: "الأكثر نجوماً", en: "Most stars" },
  sortRecent: { ar: "الأكثر حداثة", en: "Most recent" },
  sortHealth: { ar: "الأكثر صحة", en: "Healthiest" },
  installs: { ar: "التثبيتات", en: "Installs" },
  search_: { ar: "البحث", en: "Search" },
  history: { ar: "السجل", en: "History" },
  noInstalls: { ar: "لا توجد تثبيتات بعد", en: "No installs yet" },
  startSearching: { ar: "ابحث عن مشروع لتثبته بنقرة واحدة.", en: "Search a project to install it in one click." },
  liveTerminal: { ar: "الطرفية الحية", en: "Live terminal" },
  status: { ar: "الحالة", en: "Status" },
  type: { ar: "النوع", en: "Type" },
  path: { ar: "المسار", en: "Path" },
  run: { ar: "تشغيل", en: "Run" },
  stop: { ar: "إيقاف", en: "Stop" },
  reinstall: { ar: "إعادة تثبيت", en: "Re-install" },
  open: { ar: "فتح", en: "Open" },
  back: { ar: "عودة", en: "Back" },
  deployToReplit: { ar: "نشر على Replit", en: "Deploy to Replit" },
  contributors: { ar: "المساهمون", en: "Contributors" },
  latestRelease: { ar: "آخر إصدار", en: "Latest release" },
  readme: { ar: "اقرأني", en: "Readme" },
  total: { ar: "الإجمالي", en: "Total" },
  installed: { ar: "مُثبّت", en: "Installed" },
  failed: { ar: "فشل", en: "Failed" },
  running: { ar: "يعمل الآن", en: "Running" },
  archived: { ar: "مؤرشف", en: "Archived" },
  loading: { ar: "تحميل…", en: "Loading…" },
  error: { ar: "خطأ", en: "Error" },
  rationale: { ar: "تحليل الذكاء الاصطناعي", en: "AI rationale" },
  pushedAgo: { ar: "آخر تحديث", en: "Pushed" },
} as const;

export type DictKey = keyof typeof dict;

export function t(key: DictKey, lang: Lang): string {
  return dict[key][lang];
}

export const examplesEn = [
  "headless CMS for a small SaaS",
  "rust web framework for high-perf APIs",
  "React component library for dashboards",
  "self-hosted analytics like Plausible",
  "AI agent framework with tool use",
];
export const examplesAr = [
  "نظام إدارة محتوى لمشروع ناشئ",
  "إطار ويب بلغة Rust لأداء عالٍ",
  "مكتبة مكونات React للوحات التحكم",
  "بديل ذاتي الاستضافة لـ Google Analytics",
  "إطار عمل لوكلاء ذكاء اصطناعي",
];
