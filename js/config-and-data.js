const PLATFORM_CONFIG = {
  name: "Codexia",
  supportEmail: "support@codexia.dev",
  supabaseUrl: (window.__CODEXIA_ENV__ && window.__CODEXIA_ENV__.SUPABASE_URL) || "",
  supabaseAnonKey: (window.__CODEXIA_ENV__ && window.__CODEXIA_ENV__.SUPABASE_ANON_KEY) || "",
  // Optional backend RPC / Edge Function endpoint for server-side owner verification:
  // e.g. "https://uiykywwhytjeopudlwhe.supabase.co/functions/v1/verify-owner"
  ownerAuthEndpoint: (window.__CODEXIA_ENV__ && window.__CODEXIA_ENV__.OWNER_AUTH_ENDPOINT) || "",
  ownerVerifyRpc: (window.__CODEXIA_ENV__ && window.__CODEXIA_ENV__.OWNER_VERIFY_RPC) || "verify_codexia_owner",
  storageBucket: (window.__CODEXIA_ENV__ && window.__CODEXIA_ENV__.STORAGE_BUCKET) || "codexia-media",
  supabaseTable: "codexia_published_items",
  ticketsTable: "support_tickets",
  progressTable: "codexia_user_progress",
  invoicesTable: "codexia_invoices",
  pricingTable: "codexia_course_pricing",
  // Set to true ONLY during clean local staging if an explicit reset is desired:
  enableFreshZeroResetOnce: false
};

const SOCIAL_ACCOUNTS = [
  { name: "واتساب (WhatsApp)", icon: "💬", url: "https://wa.me/201200958177" },
  { name: "فيسبوك (Facebook)", icon: "📘", url: "https://www.facebook.com/share/1CPKQj7WbW/" },
  { name: "إنستغرام (Instagram)", icon: "📸", url: "https://www.instagram.com/khaledhassan7856?bqrl=aHJiMTNna2J2a3Nq" },
  { name: "تيليجرام (Telegram)", icon: "✈️", url: "https://t.me/+201200958177" },
  { name: "لينكدإن (LinkedIn)", icon: "💼", url: "https://www.linkedin.com/in/khaled-hassan-31b765435" },
  { name: "يوتيوب (YouTube)", icon: "▶️", url: "https://www.youtube.com/@CodexiaK" }
];

const DIVISIONS_META = [
  { id: "english", accent: "english-accent", titleAr: "🇬🇧 خانة المسار الأول: مسار تعليم اللغة الإنجليزية", titleEn: "🇬🇧 Track 1: English Language Track" },
  { id: "pc", accent: "pc-accent", titleAr: "🖥️ خانة المسار الثاني: تعليم أساسيات الكمبيوتر وطرق التشغيل", titleEn: "🖥️ Track 2: Computer Fundamentals & Operation" },
  { id: "coding", accent: "coding-accent", titleAr: "💻 خانة المسار الثالث: مسارات البرمجة وهندسة الأنظمة", titleEn: "💻 Track 3: Programming & Software Systems" },
  { id: "ai", accent: "ai-accent", titleAr: "🤖 خانة المسار الرابع: مسارات الذكاء الاصطناعي وتعلم الآلة", titleEn: "🤖 Track 4: Artificial Intelligence & ML" }
];

const INITIAL_COURSES = [
  {
    id: "english-learn", division: "english", section_type: "learn", preset: "english", price_cents: 0, currency: "USD",
    title_ar: "التعليم والدروس: أساسيات اللغة الإنجليزية والتقنية",
    title_en: "Learn & Lessons: Core & Tech English",
    description_ar: "بناء قاعدة متينة في الأزمنة، المفردات اليومية، ومصطلحات البرمجة والذكاء الاصطناعي وقراءة التوثيق التقني.",
    description_en: "Build a solid foundation in tenses, daily vocabulary, and computing/AI terminology.",
    lessons: [
      { id: "en-l1", title: "1. Present, Past & Future Foundations", type: "video", preview: true },
      { id: "en-l2", title: "2. Programming & AI English Vocabulary", type: "pdf", preview: true },
      { id: "en-l3", title: "3. Reading Docs & Tech Communication", type: "video", preview: true }
    ]
  },
  {
    id: "english-tasks", division: "english", section_type: "tasks", preset: "english", price_cents: 0, currency: "USD",
    title_ar: "التدريب والتاسكات: تطبيقات الترجمة والمحادثة العملية",
    title_en: "Practice & Tasks: Translation & Fluency Drills",
    description_ar: "تاسكات عملية لترجمة رسائل الأخطاء، صياغة جمل احترافية، وتدريبات الفهم السريع في المعمل.",
    description_en: "Practical tasks for translating error logs, writing clear sentences, and reading comprehension.",
    lessons: [
      { id: "en-t1", title: "Task 1: Translate Core Tech & Error Terms", type: "task", preview: true },
      { id: "en-t2", title: "Task 2: Tense Transformation Drills", type: "task", preview: false },
      { id: "en-t3", title: "Task 3: Summarize Technical Passage", type: "task", preview: false }
    ]
  },
  {
    id: "pc-learn", division: "pc", section_type: "learn", preset: "pcSim", price_cents: 0, currency: "USD",
    title_ar: "التعليم والدروس: تشغيل الكمبيوتر وإدارة الملفات والأمان",
    title_en: "Learn & Lessons: PC Operation, Files & Security",
    description_ar: "شرح واضح لتشغيل الجهاز بأمان، تنظيم الملفات والمجلدات، اختصارات الكيبورد، وحماية الحسابات والشبكات.",
    description_en: "Clear lessons on safe startup, file management, keyboard shortcuts, and digital safety.",
    lessons: [
      { id: "pc-l1", title: "1. Safe Startup, Folders & File Types", type: "video", preview: true },
      { id: "pc-l2", title: "2. Productivity Shortcuts & System Health", type: "pdf", preview: true },
      { id: "pc-l3", title: "3. Wi-Fi, Browser & Account Protection", type: "video", preview: true }
    ]
  },
  {
    id: "pc-tasks", division: "pc", section_type: "tasks", preset: "pcSim", price_cents: 0, currency: "USD",
    title_ar: "التدريب والتاسكات: مختبر تشغيل الأنظمة وحل المشكلات",
    title_en: "Practice & Tasks: System Operations Lab",
    description_ar: "تطبيقات عملية لترتيب مشاريعك، فحص أداء الجهاز، واكتشاف الروابط والحسابات غير الآمنة.",
    description_en: "Hands-on labs for project folders, system inspection, and safe link/account checks.",
    lessons: [
      { id: "pc-t1", title: "Task 1: Organize Workspace & Backups", type: "task", preview: true },
      { id: "pc-t2", title: "Task 2: Diagnose Slowdown & Storage", type: "task", preview: true },
      { id: "pc-t3", title: "Task 3: Security & Phishing Checklist", type: "task", preview: true }
    ]
  },
  {
    id: "coding-learn", division: "coding", section_type: "learn", preset: "algo", price_cents: 0, currency: "USD",
    title_ar: "التعليم والدروس: المنطق البرمجي واللغات وبناء الواجهات",
    title_en: "Learn & Lessons: Logic, Languages & UI",
    description_ar: "إتقان المتغيرات والشروط والحلقات والدوال، مع تطبيقات مباشرة في JavaScript و HTML/CSS و Python.",
    description_en: "Master variables, conditions, loops, and functions with live JS, HTML/CSS, and Python labs.",
    lessons: [
      { id: "cod-l1", title: "1. Variables, Conditions, Loops & Functions", type: "video", preview: true },
      { id: "cod-l2", title: "2. Debugging Errors & Clean Structure", type: "pdf", preview: true },
      { id: "cod-l3", title: "3. Canvas Animation & Interactive UI", type: "video", preview: true }
    ]
  },
  {
    id: "coding-tasks", division: "coding", section_type: "tasks", preset: "arcade", price_cents: 0, currency: "USD",
    title_ar: "التدريب والتاسكات: مشاريع كود حية وألعاب تفاعلية",
    title_en: "Practice & Tasks: Live Coding & Arcade Labs",
    description_ar: "تحديات برمجية عملية لتعديل فيزياء الحركة، معالجة الأخطاء، وبناء ألعاب وتجارب تفاعلية في الاستوديو.",
    description_en: "Coding challenges to tune motion physics, fix bugs, and run interactive simulations.",
    lessons: [
      { id: "cod-t1", title: "Task 1: Collision & Physics Tuning", type: "task", preview: true },
      { id: "cod-t2", title: "Task 2: Fix Runtime & Logic Bugs", type: "task", preview: false },
      { id: "cod-t3", title: "Task 3: Build & Run Arcade Game Loop", type: "task", preview: false }
    ]
  },
  {
    id: "ai-learn", division: "ai", section_type: "learn", preset: "ai", price_cents: 0, currency: "USD",
    title_ar: "التعليم والدروس: هندسة الموجهات وتقييم النماذج و RAG",
    title_en: "Learn & Lessons: AI Evaluation & RAG Systems",
    description_ar: "فهم كيفية عمل النماذج اللغوية، قياس دقة المخرجات والهلوسة، وبناء أنظمة الاسترجاع المعزز RAG.",
    description_en: "Understand LLM behavior, measure accuracy & hallucination, and build RAG retrieval workflows.",
    lessons: [
      { id: "ai-l1", title: "1. Prompting, Accuracy & Grounding", type: "video", preview: true },
      { id: "ai-l2", title: "2. Retrieval-Augmented Generation (RAG)", type: "pdf", preview: true },
      { id: "ai-l3", title: "3. Verification & Quality Rubrics", type: "video", preview: true }
    ]
  },
  {
    id: "ai-tasks", division: "ai", section_type: "tasks", preset: "rag", price_cents: 0, currency: "USD",
    title_ar: "التدريب والتاسكات: تقييم مخرجات AI وبناء استعلامات RAG",
    title_en: "Practice & Tasks: AI Scoring & RAG Labs",
    description_ar: "تاسكات تطبيقية لتقييم إجابات النماذج، حساب المتوسطات، واختبار ترتيب نتائج البحث RAG في المعمل.",
    description_en: "Hands-on tasks to grade AI responses, compute averages, and test RAG keyword ranking.",
    lessons: [
      { id: "ai-t1", title: "Task 1: Score Model Outputs & Grounding", type: "task", preview: true },
      { id: "ai-t2", title: "Task 2: Tune RAG Search & Relevance", type: "task", preview: false },
      { id: "ai-t3", title: "Task 3: Audit Edge Cases & Hallucinations", type: "task", preview: false }
    ]
  }
];

const I18N = {
  ar: {
    dir: "rtl",
    navHome: "الرئيسية", navCourses: "المسارات والكورسات", navDashboard: "لوحة الطالب", navStudio: "المعمل (Studio)", navSupport: "الدعم والأسئلة",
    login: "دخول", register: "ابدأ مجاناً", logout: "خروج",
    heroTitle: "ابدأ من <span>الكمبيوتر والبرمجة والذكاء الاصطناعي</span> وأتقن الإنجليزية",
    heroDesc: "كل مسار يضم قسمين متكاملين: التعليم والدروس لفهم المنهج، والتدريب والتاسكات للتطبيق العملي مع تشغيل مباشر لـ HTML/CSS و JS و Python و C++ و C# و Dart.",
    exploreCourses: "استعراض المسارات والكورسات", openDashboard: "فتح لوحة الطالب", openStudio: "افتح Codexia Studio",
    mEnrolled: "مسارات ملتحق بها", mCompleted: "دروس وتاسكات مكتملة", mProgress: "نسبة الإنجاز", mPublished: "محتوى مضاف من المالك",
    viewAll: "صفحة الكورسات الكاملة ←", coursesTitle: "الكورسات والمسارات التعليمية", supportHeading: "الدعم الفني والأسئلة الشائعة والسياسات",
    paymentMethodsSummary: "الدفع اليدوي عبر واتساب • التحقق من الفواتير"
  },
  en: {
    dir: "ltr",
    navHome: "Home", navCourses: "Courses & Tracks", navDashboard: "Student Portal", navStudio: "Studio", navSupport: "Support & FAQ",
    login: "Log in", register: "Get started", logout: "Log out",
    heroTitle: "Master <span>Computer, Programming, AI</span> & English",
    heroDesc: "Structured platform with 4 track slots (Learn + Practice & Tasks), Student Dashboard with progress & invoices, and Live Coding Studio.",
    exploreCourses: "Explore Courses", openDashboard: "Open Student Portal", openStudio: "Open Codexia Studio",
    mEnrolled: "Enrolled Tracks", mCompleted: "Completed Items", mProgress: "Completion", mPublished: "Owner Content",
    viewAll: "Full Catalog →", coursesTitle: "Courses & Learning Tracks", supportHeading: "Support, FAQ & Legal Policies",
    paymentMethodsSummary: "Pending WhatsApp Payment • Manual Verification"
  }
};

const STORAGE_KEYS = {
  hud: "codexia_hud_stats_v1",
  quizHist: "codexia_instant_quiz_history_v1"
};

if (PLATFORM_CONFIG.enableFreshZeroResetOnce) {
  (function ensureFreshZeroResetOnce() {
    const resetFlag = "codexia_zero_reset_v4_done";
    if (!localStorage.getItem(resetFlag)) {
      localStorage.setItem(STORAGE_KEYS.hud, JSON.stringify({ xp: 0, streakDays: 0, levelIdx: 0, unlockedBadges: 0, lastStreakClaim: "" }));
      localStorage.setItem("codexia_enrolled_ids", "[]");
      localStorage.setItem("codexia_completed_lessons", "[]");
      localStorage.setItem(resetFlag, "1");
    }
  })();
}
