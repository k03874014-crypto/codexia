const PLATFORM_CONFIG = {
  name: "Codexia",
  supportEmail: "support@codexia.dev",
  whatsappNumber: (window.__CODEXIA_ENV__ && window.__CODEXIA_ENV__.WHATSAPP_NUMBER) || "201200958177",
  supabaseUrl: (window.__CODEXIA_ENV__ && window.__CODEXIA_ENV__.SUPABASE_URL) || "",
  supabaseAnonKey: (window.__CODEXIA_ENV__ && window.__CODEXIA_ENV__.SUPABASE_ANON_KEY) || "",
  ownerAuthEndpoint: (window.__CODEXIA_ENV__ && window.__CODEXIA_ENV__.OWNER_AUTH_ENDPOINT) || "",
  ownerVerifyRpc: (window.__CODEXIA_ENV__ && window.__CODEXIA_ENV__.OWNER_VERIFY_RPC) || "verify_codexia_owner",
  storageBucket: (window.__CODEXIA_ENV__ && window.__CODEXIA_ENV__.STORAGE_BUCKET) || "codexia-media",
  supabaseTable: "codexia_published_items",
  ticketsTable: "support_tickets",
  progressTable: "codexia_user_progress",
  invoicesTable: "codexia_invoices",
  pricingTable: "codexia_course_pricing",
  paymentMethodsTable: "codexia_payment_methods",
  hiddenCoursesTable: "codexia_hidden_courses",
  certificatesTable: "codexia_certificates",
  questionBankTable: "codexia_question_bank",
  quizAttemptsTable: "codexia_quiz_attempts",
  snippetsTable: "codexia_snippets",
  referralsTable: "codexia_referrals",
  capstonesTable: "codexia_capstone_submissions",
  srsQueueTable: "codexia_srs_queue",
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
  { id: "english", accent: "english-accent", titleAr: "🇬🇧 مسار تعليم اللغة الإنجليزية", titleEn: "🇬🇧 English Language Track" },
  { id: "pc", accent: "pc-accent", titleAr: "🖥️ مسار أساسيات الكمبيوتر وطرق التشغيل", titleEn: "🖥️ Computer Fundamentals & Operation" },
  { id: "coding", accent: "coding-accent", titleAr: "💻 مسار البرمجة وهندسة الأنظمة", titleEn: "💻 Programming & Software Systems" },
  { id: "ai", accent: "ai-accent", titleAr: "🤖 مسار الذكاء الاصطناعي وتعلم الآلة", titleEn: "🤖 Artificial Intelligence & ML" }
];

const INITIAL_COURSES = [
  {
    id: "english-learn", division: "english", section_type: "learn", preset: "english", price_cents: 0, currency: "USD",
    title_ar: "دروس وتعلّم: أساسيات اللغة الإنجليزية والتقنية",
    title_en: "Lessons & Learning: Core & Tech English",
    description_ar: "بناء قاعدة متينة في الكلمات، القواعد، والمصطلحات والتعبيرات، ومصطلحات البرمجة والذكاء الاصطناعي.",
    description_en: "Build a solid foundation in vocabulary, grammar, idioms, and computing/AI terminology.",
    sub_tracks: [
      {
        id: "english-vocabulary",
        key: "vocabulary",
        icon: "📖",
        title_ar: "دورة الكلمات (Vocabulary)",
        title_en: "Vocabulary Course",
        lessons: []
      },
      {
        id: "english-grammar",
        key: "grammar",
        icon: "📐",
        title_ar: "دورة القواعد (Grammar)",
        title_en: "Grammar Course",
        lessons: []
      },
      {
        id: "english-idioms",
        key: "idioms",
        icon: "💬",
        title_ar: "دورة المصطلحات والتعبيرات (Idioms)",
        title_en: "Idioms & Expressions Course",
        lessons: []
      }
    ],
    lessons: []
  },
  {
    id: "english-exams", division: "english", section_type: "exams", preset: "english", price_cents: 0, currency: "USD",
    title_ar: "الامتحانات: اختبارات اللغة الإنجليزية التقنية",
    title_en: "Exams: Tech English Assessments",
    description_ar: "اختبارات تقييمية لقياس استيعاب المفردات التقنية، الأزمنة، وفهم النصوص التقنية.",
    description_en: "Assessments for tech vocabulary, tenses, and technical reading comprehension.",
    lessons: []
  },
  {
    id: "pc-learn", division: "pc", section_type: "learn", preset: "pcSim", price_cents: 0, currency: "USD",
    title_ar: "دروس وتعلّم: تشغيل الكمبيوتر وإدارة الملفات والأمان",
    title_en: "Lessons & Learning: PC Operation, Files & Security",
    description_ar: "شرح واضح لتشغيل الجهاز بأمان، تنظيم الملفات والمجلدات، اختصارات الكيبورد، وحماية الحسابات والشبكات.",
    description_en: "Clear lessons on safe startup, file management, keyboard shortcuts, and digital safety.",
    lessons: []
  },
  {
    id: "pc-exams", division: "pc", section_type: "exams", preset: "pcSim", price_cents: 0, currency: "USD",
    title_ar: "الامتحانات: اختبارات تشغيل الأنظمة والأمان الرقمي",
    title_en: "Exams: System Operations & Security Tests",
    description_ar: "اختبارات عملية لاختبار فهم إدارة الملفات، صيانة الأداء، وأساسيات الأمان الرقمي.",
    description_en: "Tests covering file management, performance maintenance, and digital security basics.",
    lessons: []
  },
  {
    id: "coding-learn", division: "coding", section_type: "learn", preset: "algo", price_cents: 0, currency: "USD",
    title_ar: "دروس وتعلّم: المنطق البرمجي واللغات وبناء الواجهات",
    title_en: "Lessons & Learning: Logic, Languages & UI",
    description_ar: "إتقان المتغيرات والشروط والحلقات والدوال، مع تطبيقات مباشرة في JavaScript و HTML/CSS و Python.",
    description_en: "Master variables, conditions, loops, and functions with live JS, HTML/CSS, and Python labs.",
    lessons: []
  },
  {
    id: "coding-exams", division: "coding", section_type: "exams", preset: "arcade", price_cents: 0, currency: "USD",
    title_ar: "الامتحانات: اختبارات المنطق البرمجي وتتبع الأكواد",
    title_en: "Exams: Programming Logic & Code Tracing",
    description_ar: "امتحانات لقياس القدرة على قراءة الأكواد، تتبع المخرجات، واكتشاف الأخطاء المنطقية.",
    description_en: "Exams to evaluate code reading, output tracing, and logic error detection.",
    lessons: []
  },
  {
    id: "ai-learn", division: "ai", section_type: "learn", preset: "ai", price_cents: 0, currency: "USD",
    title_ar: "دروس وتعلّم: هندسة الموجهات وتقييم النماذج و RAG",
    title_en: "Lessons & Learning: AI Evaluation & RAG Systems",
    description_ar: "فهم كيفية عمل النماذج اللغوية، قياس دقة المخرجات والهلوسة، وبناء أنظمة الاسترجاع المعزز RAG.",
    description_en: "Understand LLM behavior, measure accuracy & hallucination, and build RAG retrieval workflows.",
    lessons: []
  },
  {
    id: "ai-exams", division: "ai", section_type: "exams", preset: "rag", price_cents: 0, currency: "USD",
    title_ar: "الامتحانات: اختبارات تقييم النماذج وأنظمة RAG",
    title_en: "Exams: AI Evaluation & RAG Assessments",
    description_ar: "اختبارات لقياس فهم تقييم مخرجات الذكاء الاصطناعي، جودة الاسترجاع، ومعالجة الحالات الحدية.",
    description_en: "Assessments for evaluating AI outputs, retrieval quality, and edge cases.",
    lessons: []
  }
];

const I18N = {
  ar: {
    dir: "rtl",
    navHome: "الرئيسية", navCourses: "دروس وتعلّم", navExams: "الامتحانات", navDashboard: "لوحة الطالب", navStudio: "المعمل (Studio)", navSupport: "الدعم والأسئلة",
    login: "دخول", register: "ابدأ مجاناً", logout: "خروج",
    heroTitle: "ابدأ من <span>الكمبيوتر والبرمجة والذكاء الاصطناعي</span> وأتقن الإنجليزية",
    heroDesc: "تصفّح المسارات التعليمية وادخل مباشرة إلى كورسات كل مسار في صفحة منظمة، مع اختبارات إلكترونية وتشغيل مباشر للأكواد.",
    exploreCourses: "دروس وتعلّم والمسارات", openDashboard: "فتح لوحة الطالب", openStudio: "افتح Codexia Studio",
    mEnrolled: "مسارات ملتحق بها", mCompleted: "دروس مكتملة", mProgress: "نسبة الإنجاز", mPublished: "محتوى مضاف من المالك",
    viewAll: "صفحة الدروس والكورسات ←", coursesTitle: "دروس وتعلّم — المسارات والكورسات", supportHeading: "الدعم الفني والأسئلة الشائعة والسياسات",
    paymentMethodsSummary: "تحويل محلي (محافظ / فيزا) • تأكيد الفواتير"
  },
  en: {
    dir: "ltr",
    navHome: "Home", navCourses: "Lessons & Learning", navExams: "Exams", navDashboard: "Student Portal", navStudio: "Studio", navSupport: "Support & FAQ",
    login: "Log in", register: "Get started", logout: "Log out",
    heroTitle: "Master <span>Computer, Programming, AI</span> & English",
    heroDesc: "Structured platform with track pages, Lessons & Learning, dedicated Exams, Student Dashboard, and Live Coding Studio.",
    exploreCourses: "Lessons & Tracks", openDashboard: "Open Student Portal", openStudio: "Open Codexia Studio",
    mEnrolled: "Enrolled Tracks", mCompleted: "Completed Lessons", mProgress: "Completion", mPublished: "Owner Content",
    viewAll: "Full Catalog →", coursesTitle: "Lessons & Learning Tracks", supportHeading: "Support, FAQ & Legal Policies",
    paymentMethodsSummary: "Local Transfer (Wallets / Visa) • Invoice Verification"
  }
};

const STORAGE_KEYS = {
  hud: "codexia_hud_stats_v1",
  quizHist: "codexia_instant_quiz_history_v1",
  appliedReferral: "codexia_applied_referral_v1",
  completedLessons: "codexia_completed_lessons_v1",
  quizAttemptsLocal: "codexia_quiz_attempts_local_v1",
  streakState: "codexia_streak_state_v1",
  seenTicketReplies: "codexia_seen_ticket_replies_v1"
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
