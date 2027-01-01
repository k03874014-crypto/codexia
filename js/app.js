let _appRenderDebounce = null;
let _watchSaveDebounce = null;

const DELETED_PUBLISHED_STORAGE_KEYS = [
  "codexia_deleted_published_ids_v1",
  "codexia_deleted_items_v1",
  "codexia_removed_published_v1"
];

function scheduleRenderAll(delay = 70) {
  if (_appRenderDebounce) clearTimeout(_appRenderDebounce);
  _appRenderDebounce = setTimeout(() => {
    renderAll();
  }, delay);
}

function flushLessonWatchSave() {
  if (_watchSaveDebounce) {
    clearTimeout(_watchSaveDebounce);
    _watchSaveDebounce = null;
  }
  try {
    localStorage.setItem("codexia_lesson_watch_v1", JSON.stringify(state.lessonWatchProgress || {}));
  } catch {}
}

function scheduleLessonWatchSave() {
  if (_watchSaveDebounce) clearTimeout(_watchSaveDebounce);
  _watchSaveDebounce = setTimeout(() => {
    flushLessonWatchSave();
  }, 3000);
}

function clearLessonListenTimer() {
  if (window.__lessonListenInterval) {
    clearInterval(window.__lessonListenInterval);
    window.__lessonListenInterval = null;
  }
}

function showNotice(id, type, msg) {
  const el = document.getElementById(id);
  if (!el) return;
  if (!msg) { el.className = "notice"; el.textContent = ""; return; }
  el.className = `notice show ${type}`;
  el.textContent = msg;
}

function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function getDeletedPublishedIdSet() {
  const deleted = new Set();
  if (Array.isArray(state?.deletedPublishedIds)) {
    state.deletedPublishedIds.forEach((id) => { if (id) deleted.add(String(id)); });
  }
  DELETED_PUBLISHED_STORAGE_KEYS.forEach((key) => {
    try {
      const raw = JSON.parse(localStorage.getItem(key) || "[]");
      if (Array.isArray(raw)) {
        raw.forEach((id) => { if (id) deleted.add(String(id)); });
      }
    } catch {}
  });
  return deleted;
}

function markPublishedItemDeletedLocally(itemId) {
  if (!itemId) return;
  const idStr = String(itemId);
  if (!Array.isArray(state.deletedPublishedIds)) state.deletedPublishedIds = [];
  if (!state.deletedPublishedIds.includes(idStr)) {
    state.deletedPublishedIds.push(idStr);
  }
  DELETED_PUBLISHED_STORAGE_KEYS.forEach((key) => {
    try {
      const current = JSON.parse(localStorage.getItem(key) || "[]");
      const arr = Array.isArray(current) ? current : [];
      if (!arr.includes(idStr)) arr.push(idStr);
      localStorage.setItem(key, JSON.stringify(arr));
    } catch {}
  });
}

function getActivePublishedItems() {
  const rawList = typeof getPublishedItems === "function" ? getPublishedItems() : [];
  if (!Array.isArray(rawList)) return [];
  const deletedSet = getDeletedPublishedIdSet();
  const seenIds = new Set();
  const seenSignatures = new Set();

  return rawList.filter((item) => {
    if (!item || typeof item !== "object") return false;
    const itemId = String(item.id || "");
    if (itemId && deletedSet.has(itemId)) return false;
    if (itemId && seenIds.has(itemId)) return false;

    const sig = [
      String(item.title || "").trim(),
      String(item.trackId || "").trim(),
      String(item.subTrack || item.sub_track || "").trim(),
      String(item.videoUrl || item.videoAttachment?.url || "").trim(),
      String(item.pdfAttachment?.name || "").trim()
    ].join("|");

    if (sig && sig !== "||||" && seenSignatures.has(sig)) return false;
    if (itemId) seenIds.add(itemId);
    if (sig && sig !== "||||") seenSignatures.add(sig);
    return true;
  });
}

function setLanguage(lang) {
  if (typeof I18N === "undefined") return;
  state.lang = I18N[lang] ? lang : "ar";
  const dict = I18N[state.lang];
  document.documentElement.lang = state.lang;
  document.documentElement.dir = dict.dir;
  const langEl = document.getElementById("langSwitcher");
  if (langEl) langEl.value = state.lang;
  document.querySelectorAll("[data-i18n]").forEach((el) => {
    const key = el.dataset.i18n;
    if (dict[key]) {
      if (key === "heroTitle") el.innerHTML = dict[key];
      else el.textContent = dict[key];
    }
  });
  persistState();
  scheduleRenderAll(50);
}

function toggleTheme() {
  state.theme = state.theme === "dark" ? "light" : "dark";
  document.body.classList.toggle("light-mode", state.theme === "light");
  const themeBtn = document.getElementById("themeBtn");
  if (themeBtn) themeBtn.textContent = state.theme === "dark" ? "🌙" : "☀️";
  persistState();
}

function toggleMobileNav() {
  const strip = document.getElementById("subnavStrip");
  if (strip) strip.classList.toggle("mobile-open");
}

function switchView(viewName) {
  if (viewName !== "exams" && examActiveInSession) {
    examActiveInSession = false;
    clearTimeout(examBlurGraceTimer);
  }
  clearLessonListenTimer();
  state.view = viewName;
  document.querySelectorAll(".view-section").forEach((s) => s.classList.remove("active"));
  const target = document.getElementById(`view-${viewName}`);
  if (target) target.classList.add("active");
  document.querySelectorAll(".nav-btn").forEach((b) => {
    const dv = b.dataset.view;
    const active = dv === viewName ||
      (viewName === "aux-lab" && ((state.auxMode === "spec" && dv === "spec-lab") || (state.auxMode === "socratic" && dv === "socratic-lab") || (state.auxMode === "portfolio" && dv === "portfolio-lab")));
    b.classList.toggle("active", active);
  });
  const strip = document.getElementById("subnavStrip");
  if (strip && window.innerWidth <= 768) strip.classList.remove("mobile-open");
  window.scrollTo({ top: 0, behavior: "smooth" });
  if (viewName === "courses") renderCoursesCatalog();
  if (viewName === "exams") renderExamsView();
  if (viewName === "dashboard") renderDashboard();
  if (viewName === "owner") {
    if (typeof renderOwnerGate === "function") renderOwnerGate();
    renderOwnerCoursePricing();
  }
  if (viewName === "aux-lab") renderAuxToolView();
}

function switchAuxTool(mode) {
  state.auxMode = mode || "spec";
  switchView("aux-lab");
}

function renderAuxToolView() {
  const mode = state.auxMode || "spec";
  const badge = document.getElementById("auxLabBadge");
  const title = document.getElementById("auxLabTitle");
  const desc = document.getElementById("auxLabDesc");
  const box = document.getElementById("auxLabContent");
  if (!box) return;

  if (mode === "spec") {
    badge.textContent = "Spec-to-Code";
    title.textContent = "تحويل المواصفات البرمجية إلى كود جاهز للتشغيل";
    desc.textContent = "اكتب وصف الفكرة أو الخوارزمية وسنولّد لك كوداً جاهزاً يمكنك إرساله مباشرة إلى Codexia Studio.";
    box.innerHTML = `
      <div class="field"><label>وصف المطلوب (Spec)</label><textarea id="specPromptInput" rows="3" placeholder="مثال: دالة تحسب مجموع الأرقام الزوجية من 1 إلى N وتطبع النتيجة"></textarea></div>
      <button type="button" class="btn btn-primary" onclick="generateSpecIntoStudio()">⚡ توليد الكود وفتحه في Studio</button>
    `;
  } else if (mode === "socratic") {
    badge.textContent = "المساعد السقراطي";
    title.textContent = "المساعد السقراطي للتفكير وحل المسائل خطوة بخطوة";
    desc.textContent = "بدلاً من إعطائك الحل الجاهز فوراً، يطرح عليك أسئلة موجهة تساعدك على الوصول للحل بنفسك.";
    box.innerHTML = `
      <div class="field"><label>ما المشكلة أو السؤال الذي تواجهه؟</label><input type="text" id="socraticQuestionInput" placeholder="مثال: لماذا لا تتوقف الحلقة التكرارية أو كيف أبني دالة بحث؟" /></div>
      <button type="button" class="btn btn-success" onclick="askSocraticCoach()">🧠 اطرح سؤالاً إرشادياً</button>
      <div id="socraticReplyBox" style="margin-top:10px;"></div>
    `;
  } else {
    badge.textContent = "ملف الأعمال العام";
    title.textContent = "ملف الأعمال والإنجازات العامة (Public Portfolio)";
    desc.textContent = "مشاريع Studio المحفوظة، الشهادات الموثقة، والتحديات المحلولة.";
    const totalLessons = INITIAL_COURSES.reduce((s, c) => s + c.lessons.length, 0) + getActivePublishedItems().length;
    const pct = totalLessons ? Math.min(100, Math.round((state.completedLessonIds.length / totalLessons) * 100)) : 0;

    let studioProjects = [];
    let certs = [];
    let challenges = [];
    let forks = [];
    try { studioProjects = JSON.parse(localStorage.getItem("codexia_studio_projects_v1") || "[]"); } catch {}
    try { certs = JSON.parse(localStorage.getItem("codexia_issued_certs_v1") || "[]"); } catch {}
    try { challenges = Object.keys(JSON.parse(localStorage.getItem("codexia_lesson_challenges_v1") || "{}")); } catch {}
    try { forks = JSON.parse(localStorage.getItem("codexia_sandbox_forks_v1") || "[]"); } catch {}

    box.innerHTML = `
      <p style="font-size:0.8rem;"><strong>الاسم:</strong> ${escapeHtml(state.user?.full_name || "طالب Codexia")} • <strong>نسبة الإنجاز:</strong> ${pct}% • <strong>XP:</strong> ${getHudStats().xp}</p>
      <div class="cards-grid" style="margin-top:10px;">
        <div class="course-card">
          <h3>مشاريع Studio (${Array.isArray(studioProjects) ? studioProjects.length : 0})</h3>
          ${(Array.isArray(studioProjects) && studioProjects.length)
            ? studioProjects.slice(0, 5).map((p) => `<div style="font-size:0.76rem;">• ${escapeHtml(p.name || p.title || "مشروع")}</div>`).join("")
            : `<p style="font-size:0.74rem; color:var(--text-muted);">لا توجد مشاريع محفوظة بعد.</p>`}
        </div>
        <div class="course-card">
          <h3>الشهادات (${Array.isArray(certs) ? certs.length : 0})</h3>
          ${(Array.isArray(certs) && certs.length)
            ? certs.slice(0, 5).map((c) => `<div style="font-size:0.76rem;">• ${escapeHtml(c.track_title || c.verify_code || "شهادة")}</div>`).join("")
            : `<p style="font-size:0.74rem; color:var(--text-muted);">لا توجد شهادات محفوظة بعد.</p>`}
        </div>
        <div class="course-card">
          <h3>التحديات والنسخ (${challenges.length} / ${Array.isArray(forks) ? forks.length : 0})</h3>
          ${challenges.length
            ? challenges.slice(0, 5).map((id) => `<div style="font-size:0.76rem;">• ${escapeHtml(id)}</div>`).join("")
            : `<p style="font-size:0.74rem; color:var(--text-muted);">لا توجد تحديات محلولة بعد.</p>`}
        </div>
      </div>
      <div style="margin-top:10px; display:flex; gap:6px; flex-wrap:wrap;">
        <button type="button" class="btn btn-primary" onclick="switchView('dashboard')">فتح لوحة الطالب الكاملة</button>
        <button type="button" class="btn" onclick="switchView('studio')">فتح المعمل</button>
        <a class="btn" href="./verify.html" target="_blank" rel="noopener noreferrer">التحقق من شهادة</a>
      </div>
    `;
  }
}

function generateSpecIntoStudio() {
  const spec = (document.getElementById("specPromptInput")?.value || "").trim();
  const generated = `// Generated from Spec: ${spec || "Sum even numbers"}\nfunction sumEvenUpTo(n) {\n  let total = 0;\n  for (let i = 2; i <= n; i += 2) total += i;\n  return total;\n}\nlog("Result (N=10): " + sumEvenUpTo(10));`;
  switchView("studio");
  document.getElementById("languageSelect").value = "javascript";
  document.getElementById("codeEditor").value = generated;
  syncEditorToActiveFile();
  runUserCode();
}

function askSocraticCoach() {
  const q = (document.getElementById("socraticQuestionInput")?.value || "").trim();
  const box = document.getElementById("socraticReplyBox");
  if (!box) return;
  box.innerHTML = `<div class="notice show ok">سؤال سقراطي لـ (${escapeHtml(q || "مسألتك")}): ما هو أصغر مدخل ممكن تجرب به الفكرة يدوياً أولاً، وما الشرط الذي يحدد نهاية العملية؟</div>`;
}

function refreshWelcomeText() {
  const displayName = state.user?.full_name || "طالب Codexia";
  const headingEl = document.getElementById("welcomeBannerHeading");
  if (headingEl) headingEl.textContent = "Hello Hero, I am Eng. Khaled Hussein";
  const dTitle = document.getElementById("dashBannerTitle");
  if (dTitle) dTitle.textContent = `Hello Hero, I am Eng. Khaled Hussein — ${displayName}`;
}

const BADGES_CATALOG = [
  { id: "b1", label: "🚀 بداية قوية" },
  { id: "b2", label: "💻 صديق المعمل" },
  { id: "b3", label: "🔥 مثابرة 8 أيام" },
  { id: "b4", label: "🧠 مفكر سقراطي" },
  { id: "b5", label: "📝 قناص الامتحانات" },
  { id: "b6", label: "🏆 بطل Codexia" }
];

const INSTANT_QUIZ_BANKS = {
  ai_eng: [
    { q: "1. ما الهدف الأساسي من تقنية RAG في أنظمة الذكاء الاصطناعي؟", opts: ["ربط النموذج بمصادر معرفية موثوقة لاسترجاع المعلومات", "زيادة حجم البطارية فقط", "حذف قواعد البيانات", "تعطيل محركات البحث"], ans: 0, exp: "RAG يجمع بين استرجاع الوثائق ذات الصلة وتوليد الإجابة لتقليل الهلوسة." },
    { q: "2. ماذا نعني بـ Grounding عند تقييم مخرجات نموذج لغوي؟", opts: ["استناد الإجابة إلى سياق أو مصدر فعلي مدعوم", "كتابة الكود بلون أخضر", "تشغيل المتصفح بدون إنترنت", "تجاهل المدخلات"], ans: 0, exp: "Grounding يعني أن الادعاءات مدعومة بمصادر حقيقية من السياق." },
    { q: "3. أي من التالي يُعد مؤشراً مهماً عند قياس جودة نظام AI؟", opts: ["دقة المخرجات والالتزام بالتعليمات", "عدد الأيقونات في الشاشة", "لون الخلفية فقط", "سرعة تحريك الماوس"], ans: 0, exp: "تُقاس جودة أنظمة الذكاء الاصطناعي بالدقة والموثوقية والالتزام بالمواصفات." },
    { q: "4. لماذا نختبر الحالات الحدية (Edge Cases) في هندسة البرمجيات والذكاء الاصطناعي؟", opts: ["لاكتشاف الأعطال في المدخلات غير المتوقعة أو الفارغة", "لتقليل عدد الأسطر البرمجية فقط", "لتغيير لغة المتصفح", "لإغلاق قاعدة البيانات"], ans: 0, exp: "اختبار الحالات الحدية يكشف الثغرات التي لا تظهر في الحالات العادية." }
  ],
  pc_coding: [
    { q: "1. ما وظيفة الذاكرة العشوائية (RAM) أثناء تشغيل البرامج؟", opts: ["تخزين البيانات والتعليمات النشطة لسرعة الوصول", "تخزين الملفات بعد إطفاء الجهاز نهائياً", "تبريد الشاشة", "طباعة المستندات"], ans: 0, exp: "RAM توفر وصولاً سريعاً للبيانات والبرامج قيد التشغيل." },
    { q: "2. أي بنية بيانات تعمل بمبدأ LIFO (آخر داخل أول خارج)؟", opts: ["المكدس (Stack)", "الطابور (Queue)", "جدول الألوان", "محرك الصوت"], ans: 0, exp: "المكدس Stack يخرج آخر عنصر أُضيف إليه أولاً." },
    { q: "3. ماذا يفعل الأمر return داخل الدالة؟", opts: ["يُرجع قيمة وينهي تنفيذ الدالة الحالية", "يُعيد تشغيل نظام التشغيل", "يحذف الملف من القرص", "يُوقف الإنترنت"], ans: 0, exp: "return تُعيد ناتج الدالة إلى المستدعي وتنهي تنفيذها." },
    { q: "4. ما فائدة عزل تنفيذ الكود في Sandbox؟", opts: ["حماية الصفحة الرئيسية من الأخطاء أو الحلقات الثقيلة", "زيادة دقة الشاشة", "ترجمة النصوص تلقائياً", "ضغط الصور"], ans: 0, exp: "الـ Sandbox يعزل تنفيذ الكود ليحمي البيئة المضيفة." }
  ],
  english_track: [
    { q: "1. Choose the correct sentence in Present Simple:", opts: ["She writes clean code every day.", "She writing clean code yesterday.", "She write clean code tomorrow ago.", "She written clean code always."], ans: 0, exp: "نستخدم المضارع البسيط للروتين والحقائق المتكررة." },
    { q: "2. What does 'bug' mean in software development?", opts: ["An error or flaw in a program", "A keyboard shortcut", "A cloud server", "A monitor cable"], ans: 0, exp: "Bug تعني خطأً أو خللاً برمجياً يحتاج إلى تتبع وإصلاح." },
    { q: "3. Which word best fits: 'Please ____ the error log before fixing it.'?", opts: ["inspect", "sleep", "paint", "unplug"], ans: 0, exp: "Inspect تعني فحص أو معاينة سجل الأخطاء بدقة." },
    { q: "4. Choose the past tense of 'build':", opts: ["built", "builded", "building", "builds"], ans: 0, exp: "الفعل build غير منتظم وماضيه built." }
  ]
};

function getHudStats() {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEYS.hud) || "null");
    return Object.assign({ xp: 0, streakDays: 0, levelIdx: 0, unlockedBadges: 0, lastStreakClaim: "" }, raw || {});
  } catch {
    return { xp: 0, streakDays: 0, levelIdx: 0, unlockedBadges: 0, lastStreakClaim: "" };
  }
}
function saveHudStats(st) {
  localStorage.setItem(STORAGE_KEYS.hud, JSON.stringify(st));
  if (typeof syncProgressToCloud === "function") syncProgressToCloud();
}

function claimDailyStreak() {
  const st = getHudStats();
  const today = new Date().toISOString().slice(0, 10);
  if (st.lastStreakClaim === today) return showNotice("globalNotice", "ok", "تم تسجيل حضور اليوم بالفعل في سلسلة التعلم 🔥");
  st.streakDays += 1;
  st.xp += 30;
  st.lastStreakClaim = today;
  st.unlockedBadges = Math.min(BADGES_CATALOG.length, st.unlockedBadges + 1);
  saveHudStats(st);
  renderHudAndBadges();
  showNotice("globalNotice", "ok", `تم تسجيل اليوم! سلسلة التعلم الآن ${st.streakDays} أيام (+30 XP).`);
}

function getInstantQuizHistory() {
  try {
    const list = JSON.parse(localStorage.getItem(STORAGE_KEYS.quizHist) || "[]");
    return Array.isArray(list) ? list : [];
  } catch { return []; }
}

function computeAutomaticLearnerLevel(st, completedLessonsCount) {
  const totalLessons = Math.max(1, INITIAL_COURSES.reduce((s, c) => s + c.lessons.length, 0) + getActivePublishedItems().length);
  const watchRatio = Math.min(1, completedLessonsCount / totalLessons);
  const courseRatio = Math.min(1, state.enrolledIds.length / INITIAL_COURSES.length);
  const diligenceRatio = Math.min(1, ((st.streakDays || 0) / 14) * 0.5 + (Math.min(2000, (st.xp || 0) + completedLessonsCount * 25) / 2000) * 0.5);
  const combinedScore = (courseRatio * 0.35 + watchRatio * 0.40 + diligenceRatio * 0.25);
  const pct = Math.min(100, Math.round(combinedScore * 100));

  let label = "مبتدئ (0)";
  if (pct >= 75) label = "متقدم (C1)";
  else if (pct >= 45) label = "متوسط (B1-B2)";
  else if (pct >= 18) label = "أساسي نشط (A2)";

  return {
    label,
    pct,
    detail: `دروس/مشاهدة: ${Math.round(watchRatio * 100)}% • كورسات: ${Math.round(courseRatio * 100)}% • اجتهاد: ${Math.round(diligenceRatio * 100)}%`
  };
}

function renderHudAndBadges() {
  const st = getHudStats();
  const computedXp = st.xp + (state.completedLessonIds.length * 25);
  const levelNum = Math.max(1, Math.floor(computedXp / 300) + 1);
  const remXp = 300 - (computedXp % 300);
  const pctBar = computedXp === 0 ? 0 : Math.max(5, Math.min(100, Math.round(((300 - remXp) / 300) * 100)));

  if (document.getElementById("hudXpValue")) document.getElementById("hudXpValue").textContent = `XP ${computedXp.toLocaleString("en-US")}`;
  if (document.getElementById("hudLevelNum")) document.getElementById("hudLevelNum").textContent = String(levelNum);
  if (document.getElementById("hudXpNext")) document.getElementById("hudXpNext").textContent = `${remXp} XP للمستوى التالي`;
  if (document.getElementById("hudXpBar")) document.getElementById("hudXpBar").style.width = `${pctBar}%`;
  if (document.getElementById("hudStreakDays")) document.getElementById("hudStreakDays").textContent = `${st.streakDays} أيام متتالية`;
  if (document.getElementById("hudStreakBadges")) document.getElementById("hudStreakBadges").textContent = `${st.unlockedBadges} / ${BADGES_CATALOG.length} شارات مفتوحة`;
  if (document.getElementById("badgesProgressText")) document.getElementById("badgesProgressText").textContent = `${st.unlockedBadges} / ${BADGES_CATALOG.length}`;

  const lvl = computeAutomaticLearnerLevel(st, state.completedLessonIds.length);
  if (document.getElementById("hudCurrentLevel")) document.getElementById("hudCurrentLevel").textContent = lvl.label;
  if (document.getElementById("hudAutoLevelPctBadge")) document.getElementById("hudAutoLevelPctBadge").textContent = `${lvl.pct}%`;
  if (document.getElementById("hudAutoLevelBreakdown")) document.getElementById("hudAutoLevelBreakdown").textContent = lvl.detail;
  if (document.getElementById("hudLevelAutoBar")) document.getElementById("hudLevelAutoBar").style.width = `${lvl.pct}%`;

  const elBadgesList = document.getElementById("homeBadgesList");
  if (elBadgesList) {
    elBadgesList.innerHTML = BADGES_CATALOG.map((b, idx) => {
      const unlocked = idx < st.unlockedBadges;
      return `<span class="badge ${unlocked ? "pc-badge" : ""}" style="${unlocked ? "" : "opacity:0.45;"}">${b.label}</span>`;
    }).join("");
  }

  const hist = getInstantQuizHistory();
  const lastBadge = document.getElementById("lastQuizScoreBadge");
  const lastSub = document.getElementById("lastQuizSubtext");
  if (lastBadge && lastSub) {
    if (hist.length > 0) {
      const latest = hist[0];
      lastBadge.textContent = `${latest.score} / ${latest.total} (${latest.pct}%)`;
      lastSub.textContent = `${latest.topicLabel} • ${latest.date}`;
    } else {
      lastBadge.textContent = "--";
      lastSub.textContent = "جاهز لتصحيح الامتحان أدناه";
    }
  }
}

/* ---------------- EXAM LOCK ---------------- */
const EXAM_LOCKED_TOPICS_KEY = "codexia_exam_cancelled_topics_v1";
let examActiveInSession = false;
let examBlurGraceTimer = null;

function getCancelledExamsMap() {
  try {
    const m = JSON.parse(localStorage.getItem(EXAM_LOCKED_TOPICS_KEY) || "{}");
    return m && typeof m === "object" ? m : {};
  } catch { return {}; }
}

function isCurrentExamCancelled() {
  const topic = document.getElementById("instantQuizTopicSelect")?.value || "ai_eng";
  return Boolean(getCancelledExamsMap()[topic]);
}

function handleExamCopyBlocked(e) {
  if (e && typeof e.preventDefault === "function") e.preventDefault();
  showNotice("globalNotice", "err", "🚫 غير مسموح بنسخ أسئلة أو نصوص الامتحان إلى أداة خارجية.");
  return false;
}

function isExamViewCurrentlyActive() {
  const viewExams = document.getElementById("view-exams");
  const quizSec = document.getElementById("instantQuizSection");
  if (!viewExams || !quizSec) return false;
  return viewExams.classList.contains("active") && viewExams.contains(quizSec);
}

function cancelExamForLeavingPage(reasonText) {
  if (!examActiveInSession || !isExamViewCurrentlyActive()) return;
  if (!document.hidden && document.hasFocus && document.hasFocus()) return;
  const topic = document.getElementById("instantQuizTopicSelect")?.value || "ai_eng";
  const map = getCancelledExamsMap();
  map[topic] = { cancelledAt: new Date().toLocaleString(), reason: reasonText || "الخروج من صفحة الامتحان" };
  localStorage.setItem(EXAM_LOCKED_TOPICS_KEY, JSON.stringify(map));
  examActiveInSession = false;
  renderInstantQuizQuestions();
}

function renderInstantQuizQuestions() {
  const topicKey = document.getElementById("instantQuizTopicSelect")?.value || "ai_eng";
  const qs = INSTANT_QUIZ_BANKS[topicKey] || INSTANT_QUIZ_BANKS.ai_eng;
  const box = document.getElementById("instantQuizQuestionsBox");
  if (!box) return;

  if (isCurrentExamCancelled()) {
    const info = getCancelledExamsMap()[topicKey];
    box.innerHTML = `<div class="notice show err">⛔ تم إلغاء الامتحان وحظر إعادة الدخول إليه لأنك خرجت من صفحة الامتحان (${escapeHtml(info?.reason || "مغادرة الصفحة")}).</div>`;
    const submitBtn = document.querySelector('#instantQuizSection button[onclick="gradeInstantQuiz()"]');
    if (submitBtn) submitBtn.disabled = true;
    updateInstantQuizAnsweredCount();
    renderInstantQuizHistory();
    return;
  }

  examActiveInSession = isExamViewCurrentlyActive();
  const submitBtn = document.querySelector('#instantQuizSection button[onclick="gradeInstantQuiz()"]');
  if (submitBtn) submitBtn.disabled = false;

  box.innerHTML = qs.map((item, qIdx) => `
    <div class="quiz-q-item">
      <strong style="font-size:0.8rem;">${escapeHtml(item.q)}</strong>
      <div class="quiz-opts-grid">
        ${item.opts.map((opt, oIdx) => `
          <label class="quiz-opt-label">
            <input type="radio" name="inst_q_${qIdx}" value="${oIdx}" onchange="updateInstantQuizAnsweredCount()" />
            <span>${escapeHtml(opt)}</span>
          </label>
        `).join("")}
      </div>
    </div>
  `).join("");
  if (document.getElementById("instantQuizFeedbackBox")) document.getElementById("instantQuizFeedbackBox").innerHTML = "";
  updateInstantQuizAnsweredCount();
  renderInstantQuizHistory();
}

function updateInstantQuizAnsweredCount() {
  const topicKey = document.getElementById("instantQuizTopicSelect")?.value || "ai_eng";
  const qs = INSTANT_QUIZ_BANKS[topicKey] || INSTANT_QUIZ_BANKS.ai_eng;
  let answered = 0;
  qs.forEach((_, idx) => { if (document.querySelector(`input[name="inst_q_${idx}"]:checked`)) answered++; });
  const lbl = document.getElementById("instantQuizAnsweredCount");
  if (lbl) lbl.textContent = `تمت الإجابة على ${answered} / ${qs.length}`;
}

function resetInstantQuiz() {
  document.querySelectorAll('#instantQuizQuestionsBox input[type="radio"]').forEach((r) => { r.checked = false; });
  if (document.getElementById("instantQuizFeedbackBox")) document.getElementById("instantQuizFeedbackBox").innerHTML = "";
  updateInstantQuizAnsweredCount();
}

function gradeInstantQuiz() {
  if (isCurrentExamCancelled()) {
    showNotice("globalNotice", "err", "⛔ هذا الامتحان ملغي ولا يمكن تصحيحه أو إعادة دخوله.");
    return;
  }
  examActiveInSession = false;

  const sel = document.getElementById("instantQuizTopicSelect");
  const topicKey = sel?.value || "ai_eng";
  const topicLabel = sel?.options[sel.selectedIndex]?.textContent || "امتحان إلكتروني";
  const qs = INSTANT_QUIZ_BANKS[topicKey] || INSTANT_QUIZ_BANKS.ai_eng;

  let score = 0;
  const explanations = [];
  qs.forEach((item, idx) => {
    const chosen = document.querySelector(`input[name="inst_q_${idx}"]:checked`);
    const val = chosen ? Number(chosen.value) : -1;
    const ok = val === item.ans;
    if (ok) score++;
    explanations.push(`<div style="margin-top:3px; font-size:0.74rem; color:${ok ? "#6ee7b7" : "#fca5a5"};">${ok ? "✓" : "✕"} ${escapeHtml(item.q)} — ${escapeHtml(item.exp)}</div>`);
  });

  const pct = Math.round((score / qs.length) * 100);
  const earnedXp = score * 25;
  const st = getHudStats();
  st.xp += earnedXp;
  saveHudStats(st);

  const attempt = { id: "qz_" + Date.now(), topicLabel, score, total: qs.length, pct, earnedXp, date: new Date().toLocaleDateString() };
  const hist = getInstantQuizHistory();
  hist.unshift(attempt);
  localStorage.setItem(STORAGE_KEYS.quizHist, JSON.stringify(hist.slice(0, 10)));

  document.getElementById("instantQuizFeedbackBox").innerHTML = `
    <div class="notice show ok">
      <div>النتيجة: ${score} / ${qs.length} (${pct}%) • تم منح +${earnedXp} XP</div>
      ${explanations.join("")}
    </div>
  `;
  renderHudAndBadges();
  renderInstantQuizHistory();
}

function clearInstantQuizHistory() {
  localStorage.removeItem(STORAGE_KEYS.quizHist);
  renderHudAndBadges();
  renderInstantQuizHistory();
}

function renderInstantQuizHistory() {
  const box = document.getElementById("instantQuizHistoryList");
  if (!box) return;
  const hist = getInstantQuizHistory();
  if (!hist.length) {
    box.innerHTML = `<span style="font-size:0.72rem; color:var(--text-muted);">لا توجد محاولات محفوظة بعد.</span>`;
    return;
  }
  box.innerHTML = hist.map((h) => `
    <div style="padding:6px 10px; border:1px solid var(--border); border-radius:8px; background:rgba(7,13,25,0.65); display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px; font-size:0.72rem;">
      <strong>${escapeHtml(h.topicLabel)}</strong>
      <span class="badge pc-badge">${h.score} / ${h.total} (${h.pct}%) • +${h.earnedXp} XP • ${escapeHtml(h.date)}</span>
    </div>
  `).join("");
}

/* ---------------- COURSES, TRACK PAGES & EXAMS ---------------- */
function courseTitle(c) {
  return state.lang === "ar" ? (c.title_ar || c.title_en || "") : (c.title_en || c.title_ar || "");
}
function courseDesc(c) {
  return state.lang === "ar" ? (c.description_ar || c.description_en || "") : (c.description_en || c.description_ar || "");
}
function subTrackTitle(st) {
  return state.lang === "ar" ? (st.title_ar || st.title_en || "") : (st.title_en || st.title_ar || "");
}
function getBadgeStyle(c) {
  if (c.section_type === "exams") return "en-badge";
  if (c.division === "pc") return "pc-badge";
  if (c.division === "ai") return "ai-badge";
  if (c.division === "english") return "en-badge";
  return "";
}

function getEffectiveCoursePricing(courseId) {
  const course = INITIAL_COURSES.find((c) => c.id === courseId);
  if (!course) return { isPaid: false, amount: 0, currency: "USD" };

  let isPaid = Number(course.price_cents || 0) > 0;
  let amount = Number(course.price_cents || 0) / 100;
  let currency = course.currency || "USD";

  if (typeof getCustomCoursePricingMap === "function") {
    const pMap = getCustomCoursePricingMap();
    if (pMap && Object.prototype.hasOwnProperty.call(pMap, courseId)) {
      const entry = pMap[courseId] || {};
      const amt = Number(entry.amount ?? 0);
      isPaid = Boolean(entry.isPaid ?? entry.is_paid) && amt > 0;
      amount = isPaid ? amt : 0;
      currency = entry.currency || currency;
    }
  } else if (typeof resolveCourseCheckoutMeta === "function") {
    const meta = resolveCourseCheckoutMeta(course);
    if (meta) {
      isPaid = Boolean(meta.isPaid) && Number(meta.amount || 0) > 0;
      amount = Number(meta.amount || 0);
      currency = meta.currency || currency;
    }
  }

  return { isPaid, amount, currency };
}

function buildCoursePaywallPreviewHtml(course, pricing) {
  const firstLesson = Array.isArray(course?.lessons) && course.lessons[0]
    ? course.lessons[0].title
    : "الدرس 1: مقدمة عملية وبنية المسار";
  const noteExcerpt = courseDesc(course) || "مقتطف مذكرة: فهم الأساسيات والحدود العملية قبل الترقية.";
  const preview = window.CodexiaPaywallPreview?.buildPreview
    ? window.CodexiaPaywallPreview.buildPreview(course)
    : null;
  const sampleQ = preview?.sampleQuiz?.q || "ما الهدف الأساسي من RLS في قواعد البيانات؟";

  return `
    <div class="notice show warn" style="margin-bottom:8px; display:grid; gap:5px;">
      <div>🔒 <strong>معاينة ذكية قبل الدفع (${pricing.amount.toFixed(2)} ${escapeHtml(pricing.currency)})</strong></div>
      <div style="font-size:0.74rem;">• <strong>أول درس مجاني (معاينة):</strong> ${escapeHtml(firstLesson)}</div>
      <div style="font-size:0.74rem;">• <strong>مقتطف من المذكرة:</strong> ${escapeHtml(noteExcerpt)}</div>
      <div style="font-size:0.74rem;">• <strong>عينة امتحان:</strong> ${escapeHtml(sampleQ)}</div>
    </div>
  `;
}

function renderOwnerCoursePricing() {
  const container = document.getElementById("ownerCoursePricingList");
  if (!container || typeof INITIAL_COURSES === "undefined") return;

  const courses = INITIAL_COURSES.filter((c) => c.section_type !== "exams");
  container.innerHTML = courses.map((c) => {
    const pricing = getEffectiveCoursePricing(c.id);
    return `
      <div data-course-id="${escapeHtml(c.id)}" style="display:flex; justify-content:space-between; align-items:center; gap:8px; padding:8px; border:1px solid var(--border); border-radius:9px; background:var(--bg-card); flex-wrap:wrap;">
        <div style="flex:1; min-width:160px;">
          <strong style="font-size:0.78rem; display:block;">${escapeHtml(courseTitle(c))}</strong>
          <span style="font-size:0.68rem; color:var(--text-muted);">${pricing.isPaid ? `مدفوع: ${pricing.amount.toFixed(2)} ${escapeHtml(pricing.currency)}` : "مجاني"}</span>
        </div>
        <div style="display:flex; gap:5px; align-items:center; flex-wrap:wrap;">
          <input id="ownerPriceAmt_${escapeHtml(c.id)}" type="number" min="0" step="0.01" value="${pricing.amount}" style="width:78px; padding:4px 6px; font-size:0.74rem;" />
          <select id="ownerPriceCur_${escapeHtml(c.id)}" style="padding:4px 6px; font-size:0.74rem;">
            <option value="USD" ${pricing.currency === "USD" ? "selected" : ""}>USD</option>
            <option value="EGP" ${pricing.currency === "EGP" ? "selected" : ""}>EGP</option>
            <option value="SAR" ${pricing.currency === "SAR" ? "selected" : ""}>SAR</option>
          </select>
          <button type="button" class="btn btn-success" style="padding:4px 8px; font-size:0.7rem;" onclick="saveCoursePricingFromOwner('${c.id}', true)">حفظ كمدفوع</button>
          <button type="button" class="btn" style="padding:4px 8px; font-size:0.7rem;" onclick="saveCoursePricingFromOwner('${c.id}', false)">جعله مجاني</button>
        </div>
      </div>
    `;
  }).join("");
  if (typeof injectDeleteButtonsOnce === "function") injectDeleteButtonsOnce();
}

async function saveCoursePricingFromOwner(courseId, makePaid) {
  const amtEl = document.getElementById(`ownerPriceAmt_${courseId}`);
  const curEl = document.getElementById(`ownerPriceCur_${courseId}`);
  const rawAmt = Number(amtEl?.value || 0);
  const amount = makePaid ? Math.max(0.01, rawAmt) : 0;
  const currency = curEl?.value || "USD";

  const modeSel = document.getElementById(`priceMode_${courseId}`);
  const amtInp = document.getElementById(`priceAmt_${courseId}`);
  const curSel = document.getElementById(`priceCur_${courseId}`);
  if (modeSel) modeSel.value = makePaid ? "paid" : "free";
  if (amtInp) {
    amtInp.value = amount.toFixed(2);
    amtInp.disabled = !makePaid;
  }
  if (curSel) curSel.value = currency;

  const ownerSecret = localStorage.getItem("codexia_owner_sync_secret") || "";
  if (typeof PLATFORM_CONFIG !== "undefined" && PLATFORM_CONFIG?.supabaseUrl && ownerSecret) {
    try {
      const res = await fetch(`${PLATFORM_CONFIG.supabaseUrl}/functions/v1/upsert-course-price`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-owner-secret": ownerSecret
        },
        body: JSON.stringify({
          courseId,
          amountCents: Math.round(amount * 100),
          currency,
          active: makePaid && amount > 0
        })
      });
      if (!res.ok) {
        showNotice("globalNotice", "err", "تعذر مزامنة السعر مع قاعدة البيانات.");
        return;
      }
    } catch {
      showNotice("globalNotice", "err", "تعذر الاتصال بخدمة مزامنة الأسعار.");
      return;
    }
  }

  if (typeof updateCoursePricingFromOwner === "function") {
    await updateCoursePricingFromOwner(courseId);
  }
  renderOwnerCoursePricing();
  scheduleRenderAll(40);
}

function isCourseLockedForCurrentUser(courseId) {
  const pricing = getEffectiveCoursePricing(courseId);
  if (!pricing.isPaid) return false;
  const paidActivated = Array.isArray(state.paidUnlockedIds)
    ? state.paidUnlockedIds.includes(courseId)
    : false;
  return !paidActivated;
}

function hasCourseAccess(courseId) {
  const pricing = getEffectiveCoursePricing(courseId);
  if (!pricing.isPaid) {
    return Array.isArray(state.enrolledIds) && state.enrolledIds.includes(courseId);
  }
  return Array.isArray(state.paidUnlockedIds) && state.paidUnlockedIds.includes(courseId);
}

function renderCourseCard(c) {
  const lockedCourse = isCourseLockedForCurrentUser(c.id);
  const owned = !lockedCourse && hasCourseAccess(c.id);
  const pricing = getEffectiveCoursePricing(c.id);
  const publishedExtra = getActivePublishedItems().filter((p) => p.trackId === c.id).length;
  const priceHtml = !pricing.isPaid
    ? `<span class="free-tag">مجاني</span>`
    : `<span class="price-tag">${pricing.amount.toFixed(2)} ${pricing.currency}</span>`;

  const isExamCourse = c.section_type === "exams";
  const countLabel = (pricing.isPaid && !owned && !isExamCourse)
    ? "🔒 محتوى مقفل (مدفوع)"
    : `📌 ${publishedExtra} محتوى مضاف`;

  return `
    <article class="course-card">
      <span class="badge ${getBadgeStyle(c)}">${isExamCourse ? "📝 الامتحانات" : "📚 دروس وتعلّم"}</span>
      <h3>${escapeHtml(courseTitle(c))}</h3>
      <p style="color:var(--text-muted); font-size:0.76rem; line-height:1.5;">${escapeHtml(courseDesc(c))}</p>
      <div style="display:flex; justify-content:space-between; align-items:center; margin-top:auto; padding-top:7px; border-top:1px solid var(--border);">
        <div>
          ${priceHtml}
          <span style="font-size:0.68rem; color:var(--text-muted); display:block;">${countLabel}</span>
        </div>
        <button type="button" class="btn ${owned ? "btn-success" : "btn-primary"}" onclick="${isExamCourse ? `openExamItem('${c.id}')` : `openTrackPage('${c.division}', '${c.id}')`}">
          ${isExamCourse ? "بدء الامتحان ←" : (owned ? "دخول الدروس ←" : (!pricing.isPaid ? "عرض المسار والكورسات ←" : "🔒 شراء / فتح"))}
        </button>
      </div>
    </article>
  `;
}

function selectEnglishSubTrack(subTrackId) {
  state.activeEnglishSubTrack = subTrackId || "english-vocabulary";
  renderTrackPageSection();
}

function publishedItemMatchesSubTrack(pub, subTrackObj, defaultFirstSubTrackId = "english-vocabulary") {
  if (!pub || !subTrackObj) return false;
  const tid = String(pub.trackId || pub.track_id || "").trim().toLowerCase();
  const rawSub = String(pub.subTrack || pub.sub_track || pub.category || "").trim().toLowerCase();
  const subId = String(subTrackObj.id || "").trim().toLowerCase();
  const subKey = String(subTrackObj.key || "").trim().toLowerCase();

  if (tid === subId) return true;
  if (rawSub && (rawSub === subId || rawSub === subKey || (subKey && rawSub.endsWith(`-${subKey}`)))) return true;
  if (subKey && tid.endsWith(`-${subKey}`)) return true;

  if (!rawSub && tid === "english-learn") {
    return subId === String(defaultFirstSubTrackId || "").toLowerCase();
  }
  return false;
}

function renderPublishedItemCard(pub) {
  const vidHref = pub.videoAttachment?.url || pub.videoUrl || "";
  const pdfHref = pub.pdfAttachment?.url || "";
  const extraHref = pub.extraAttachment?.url || "";
  return `
    <div style="background:var(--bg-card); border:1px solid var(--border-strong); border-radius:9px; padding:9px; margin-bottom:6px;">
      <strong style="font-size:0.8rem;">👑 ${escapeHtml(pub.title)}</strong>
      <p style="font-size:0.74rem; color:var(--text-muted); margin:3px 0;">${escapeHtml(pub.desc)}</p>
      <div style="display:flex; gap:5px; flex-wrap:wrap;">
        ${vidHref ? `<a class="attachment-chip" href="${escapeHtml(vidHref)}" target="_blank" rel="noopener noreferrer">🎬 مشاهدة الفيديو</a>` : ""}
        ${pdfHref ? `<a class="attachment-chip" href="${escapeHtml(pdfHref)}" target="_blank" rel="noopener noreferrer" download="${escapeHtml(pub.pdfAttachment?.name || "document.pdf")}">📄 عرض/تحميل PDF</a>` : ""}
        ${extraHref ? `<a class="attachment-chip" href="${escapeHtml(extraHref)}" target="_blank" rel="noopener noreferrer" download="${escapeHtml(pub.extraAttachment?.name || "attachment")}">📎 ملف مرفق</a>` : ""}
      </div>
    </div>
  `;
}

function renderEnglishSubTracksSection(course, owned, activePublished) {
  const subTracks = Array.isArray(course.sub_tracks) && course.sub_tracks.length
    ? course.sub_tracks
    : [
        { id: "english-vocabulary", key: "vocabulary", icon: "📖", title_ar: "دورة الكلمات (Vocabulary)", title_en: "Vocabulary Course", lessons: [] },
        { id: "english-grammar", key: "grammar", icon: "📐", title_ar: "دورة القواعد (Grammar)", title_en: "Grammar Course", lessons: [] },
        { id: "english-idioms", key: "idioms", icon: "💬", title_ar: "دورة المصطلحات والتعبيرات (Idioms)", title_en: "Idioms & Expressions Course", lessons: [] }
      ];

  const firstSubId = subTracks[0].id;
  const selectedId = state.activeEnglishSubTrack && subTracks.some((s) => s.id === state.activeEnglishSubTrack)
    ? state.activeEnglishSubTrack
    : firstSubId;
  state.activeEnglishSubTrack = selectedId;

  const activeSub = subTracks.find((s) => s.id === selectedId) || subTracks[0];
  const staticLessons = Array.isArray(activeSub.lessons) ? activeSub.lessons : [];
  const subPublished = activePublished.filter((p) => publishedItemMatchesSubTrack(p, activeSub, firstSubId));

  const tabsHtml = `
    <div style="display:grid; grid-template-columns:repeat(auto-fit, minmax(190px, 1fr)); gap:8px; margin-bottom:12px;">
      ${subTracks.map((st) => {
        const isSelected = st.id === activeSub.id;
        const stPubCount = activePublished.filter((p) => publishedItemMatchesSubTrack(p, st, firstSubId)).length;
        const totalCount = (Array.isArray(st.lessons) ? st.lessons.length : 0) + stPubCount;
        return `
          <button type="button" class="btn ${isSelected ? "btn-primary" : ""}" style="display:flex; justify-content:space-between; align-items:center; padding:10px 12px; text-align:right; border-radius:10px;" onclick="selectEnglishSubTrack('${escapeHtml(st.id)}')">
            <span>${escapeHtml(st.icon || "📁")} <strong>${escapeHtml(subTrackTitle(st))}</strong></span>
            <span class="badge" style="font-size:0.68rem;">${totalCount} درس</span>
          </button>
        `;
      }).join("")}
    </div>
  `;

  const staticLessonsHtml = staticLessons.map((lesson, idx) => {
    const lId = lesson.id || `${activeSub.id}-l-${idx + 1}`;
    const vidUrl = lesson.videoUrl || lesson.video_url || lesson.url || "";
    const done = state.completedLessonIds.includes(lId);
    return `
      <div style="background:var(--bg-card); border:1px solid var(--border); border-radius:9px; padding:9px; margin-bottom:6px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
        <div>
          <strong style="font-size:0.8rem;">${done ? "✅" : "🎬"} ${escapeHtml(lesson.title || `درس ${idx + 1}`)}</strong>
          ${lesson.desc ? `<p style="font-size:0.74rem; color:var(--text-muted); margin:3px 0;">${escapeHtml(lesson.desc)}</p>` : ""}
        </div>
        <div style="display:flex; gap:5px; flex-wrap:wrap; align-items:center;">
          ${vidUrl ? `<a class="attachment-chip" href="${escapeHtml(vidUrl)}" target="_blank" rel="noopener noreferrer">▶️ فتح الفيديو</a>` : `<span style="font-size:0.7rem; color:var(--text-muted);">لا يوجد رابط فيديو بعد</span>`}
          <button type="button" class="btn" style="padding:4px 8px; font-size:0.72rem;" onclick="toggleLessonDone('${escapeHtml(lId)}', '${escapeHtml(course.id)}')">${done ? "إلغاء الإتمام" : "تحديد كمكتمل"}</button>
        </div>
      </div>
    `;
  }).join("");

  const pubHtml = subPublished.map(renderPublishedItemCard).join("");
  const bodyHtml = (staticLessonsHtml + pubHtml) || `<p style="font-size:0.74rem; color:var(--text-muted);">لا توجد دروس أو روابط مضافة في خانة <strong>${escapeHtml(subTrackTitle(activeSub))}</strong> حتى الآن.</p>`;

  return `
    <div style="border:1px solid var(--border-strong); border-radius:11px; padding:10px; margin-bottom:10px; background:rgba(7,13,25,0.35);">
      <div style="font-size:0.76rem; font-weight:800; margin-bottom:8px;">اختر القسم الفرعي داخل المسار (${escapeHtml(subTrackTitle(activeSub))}):</div>
      ${tabsHtml}
      ${bodyHtml}
    </div>
  `;
}

function openTrackPage(divisionId, selectedCourseId = "") {
  state.activeTrackDivision = divisionId;
  state.activeTrackCourseId = selectedCourseId || "";
  if (divisionId === "english" && !state.activeEnglishSubTrack) {
    state.activeEnglishSubTrack = "english-vocabulary";
  }
  switchView("courses");
  renderTrackPageSection();
}

function closeTrackPage() {
  state.activeTrackDivision = "";
  state.activeTrackCourseId = "";
  const sec = document.getElementById("trackDetailSection");
  if (sec) sec.style.display = "none";
  const catalog = document.getElementById("coursesCatalogGrid");
  if (catalog) catalog.style.display = "grid";
}

function renderTrackPageSection() {
  const sec = document.getElementById("trackDetailSection");
  const grid = document.getElementById("activeTrackCoursesGrid");
  const catalog = document.getElementById("coursesCatalogGrid");
  if (!sec || !grid || typeof DIVISIONS_META === "undefined") return;

  const divId = state.activeTrackDivision;
  if (!divId) {
    sec.style.display = "none";
    if (catalog) catalog.style.display = "grid";
    return;
  }

  const divMeta = DIVISIONS_META.find((d) => d.id === divId);
  const trackCourses = INITIAL_COURSES.filter((c) => c.division === divId && c.section_type !== "exams");
  const activePublished = getActivePublishedItems();
  const publishedForDiv = activePublished.filter(
    (p) => String(p.trackId || "").startsWith(`${divId}-`) && !String(p.trackId || "").endsWith("-exams") && p.contentType !== "exam"
  );

  document.getElementById("activeTrackBadge").textContent = "📚 دروس وتعلّم • صفحة المسار";
  document.getElementById("activeTrackTitle").textContent = state.lang === "ar" ? (divMeta?.titleAr || divId) : (divMeta?.titleEn || divId);
  document.getElementById("activeTrackDesc").textContent = divId === "english"
    ? "اختر الكورس ثم انتقل بين خانات الكلمات والقواعد والمصطلحات والتعبيرات."
    : "اختر أي كورس داخل هذا المسار لبدء المشاهدة والتعلّم مباشرة.";

  const coursesHtml = trackCourses.map((course) => {
    const pricing = getEffectiveCoursePricing(course.id);
    const lockedCourse = isCourseLockedForCurrentUser(course.id);
    const owned = !lockedCourse && hasCourseAccess(course.id);

    const hasSubTracks = Array.isArray(course.sub_tracks) && course.sub_tracks.length > 0;
    const subTrackIds = hasSubTracks ? course.sub_tracks.map((s) => String(s.id || "").toLowerCase()) : [];

    const directPublished = activePublished.filter((p) => {
      const tid = String(p.trackId || "").trim().toLowerCase();
      if (tid !== String(course.id || "").trim().toLowerCase()) return false;
      if (hasSubTracks && String(p.subTrack || p.sub_track || "").trim()) return false;
      return true;
    });

    const allCoursePublishedCount = activePublished.filter((p) => {
      const tid = String(p.trackId || "").trim().toLowerCase();
      return tid === String(course.id || "").trim().toLowerCase() || subTrackIds.includes(tid);
    }).length;

    const pubItemsHtml = owned
      ? (directPublished.length
          ? directPublished.map(renderPublishedItemCard).join("")
          : (!hasSubTracks ? `<p style="font-size:0.74rem; color:var(--text-muted);">لا توجد دروس منشورة في هذا الكورس حالياً.</p>` : ""))
      : `${buildCoursePaywallPreviewHtml(course, pricing)}<div class="notice show warn" style="margin-bottom:6px;">🔒 محتوى هذا الكورس (${allCoursePublishedCount} مادة/درس) مقفل لأن الكورس مدفوع (${pricing.amount.toFixed(2)} ${pricing.currency}). اضغط «شراء» لإتمام الدفع وتفعيل الكورس.</div>`;

    const actionBtn = owned
      ? `<span class="badge pc-badge">✓ ملتحق ومفعّل</span>`
      : `
        <button type="button" class="btn btn-primary" onclick="enrollOrPurchaseCourse('${course.id}', 'stripe')">${!pricing.isPaid ? "التحاق مجاني الآن" : `🌍 دفع عالمي (${pricing.amount.toFixed(2)} ${pricing.currency})`}</button>
        ${pricing.isPaid ? `<button type="button" class="btn btn-success" onclick="enrollOrPurchaseCourse('${course.id}', 'paymob')">🇪🇬 دفع محلي (محافظ/ميزة)</button>` : ""}
      `;

    return `
      <div class="course-card" style="grid-column: 1 / -1;">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px; margin-bottom:6px;">
          <div>
            <span class="badge ${getBadgeStyle(course)}">📚 دروس وتعلّم</span>
            <h3 style="margin-top:4px;">${escapeHtml(courseTitle(course))}</h3>
          </div>
          <div style="display:flex; gap:6px; align-items:center; flex-wrap:wrap;">
            ${actionBtn}
            ${owned ? `<button type="button" class="btn" onclick="switchView('studio'); loadPreset('${course.preset}');">🧪 تطبيق في المعمل</button>` : ""}
          </div>
        </div>
        <p style="color:var(--text-muted); font-size:0.78rem; margin-bottom:10px;">${escapeHtml(courseDesc(course))}</p>
        <div id="trackPlayer_${course.id}" style="margin-bottom:8px;"></div>
        ${owned && hasSubTracks ? renderEnglishSubTracksSection(course, owned, activePublished) : ""}
        ${pubItemsHtml}
      </div>
    `;
  }).join("");

  const standalonePubHtml = publishedForDiv
    .filter((p) => !trackCourses.some((c) => c.id === p.trackId || (Array.isArray(c.sub_tracks) && c.sub_tracks.some((s) => s.id === p.trackId))))
    .filter((p) => {
      const parentCourse = trackCourses.find((c) => String(p.trackId || "").startsWith(c.id));
      if (!parentCourse) return true;
      return !isCourseLockedForCurrentUser(parentCourse.id) && hasCourseAccess(parentCourse.id);
    })
    .map((pub) => {
      const vidHref = pub.videoAttachment?.url || pub.videoUrl || "";
      const pdfHref = pub.pdfAttachment?.url || "";
      return `
        <div class="course-card">
          <span class="badge pc-badge">📚 محتوى مضاف</span>
          <h3>${escapeHtml(pub.title)}</h3>
          <p style="color:var(--text-muted); font-size:0.76rem;">${escapeHtml(pub.desc)}</p>
          <div style="display:flex; gap:5px; flex-wrap:wrap; margin-top:auto;">
            ${vidHref ? `<a class="attachment-chip" href="${escapeHtml(vidHref)}" target="_blank" rel="noopener noreferrer">🎬 مشاهدة</a>` : ""}
            ${pdfHref ? `<a class="attachment-chip" href="${escapeHtml(pdfHref)}" target="_blank" rel="noopener noreferrer">📄 PDF</a>` : ""}
          </div>
        </div>
      `;
    }).join("");

  grid.innerHTML = coursesHtml + standalonePubHtml;
  sec.style.display = "block";
  if (catalog) catalog.style.display = "none";
}

function openTrackLessonPlayer(courseId, lessonId) {
  const playerContainer = document.getElementById(`trackPlayer_${courseId}`);
  if (!playerContainer) {
    openCourseModal(courseId);
    openProtectedLesson(courseId, lessonId);
    return;
  }
  clearLessonListenTimer();
  const course = INITIAL_COURSES.find((c) => c.id === courseId);
  const subLessons = Array.isArray(course?.sub_tracks)
    ? course.sub_tracks.flatMap((s) => (Array.isArray(s.lessons) ? s.lessons : []))
    : [];
  const lesson = (course?.lessons || []).concat(subLessons).find((l) => l.id === lessonId);
  if (!lesson) return;

  if (isCourseLockedForCurrentUser(courseId)) {
    const pricing = getEffectiveCoursePricing(courseId);
    playerContainer.innerHTML = `${buildCoursePaywallPreviewHtml(course, pricing)}<div class="notice show err">🔒 هذا الكورس مدفوع (${pricing.amount.toFixed(2)} ${pricing.currency}) ومغلق تماماً قبل الشراء وتأكيد الفاتورة.</div>`;
    return;
  }

  const alreadyDone = state.completedLessonIds.includes(lessonId);
  const watchMap = state.lessonWatchProgress || {};
  const savedSecs = Number(watchMap[lessonId]?.activeSeconds || 0);
  const requiredSecs = 12;
  const timerMet = alreadyDone || savedSecs >= requiredSecs;

  playerContainer.innerHTML = `
    <div class="notice show ok" style="display:flex; flex-direction:column; gap:8px;">
      <div>🎧 متابعة الدرس: <strong>${escapeHtml(lesson.title)}</strong> — يتطلب متابعة فعلية لمدة ${requiredSecs} ثوانٍ ثم تأكيد إتمام المحتوى.</div>
      <div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center;">
        <button type="button" class="btn" onclick="markExternalVideoReviewed('${lessonId}', '${courseId}')">▶️ فتح / تأكيد مشاهدة الفيديو الخارجي</button>
        <label style="display:inline-flex; align-items:center; gap:5px; font-size:0.74rem; font-weight:800; cursor:pointer;">
          <input type="checkbox" id="lessonUnderstoodCheckbox" onchange="refreshLessonCompletionEligibility('${lessonId}', ${requiredSecs}, '${courseId}')" />
          <span>أؤكد أنني راجعت محتوى الدرس والتطبيق العملي</span>
        </label>
      </div>
      <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap;">
        <span id="lessonListenTimerText" style="font-size:0.74rem; font-weight:800;">${timerMet ? "✅ اكتمل وقت المتابعة المطلوب" : `⏳ وقت المتابعة النشط: ${savedSecs} / ${requiredSecs} ثوانٍ`}</span>
        <button type="button" class="btn btn-success" id="finishLessonAfterListenBtn" disabled onclick="markLessonCompletedInTrack('${lessonId}', '${courseId}')">
          ${alreadyDone ? "✓ مكتمل مسبقاً (إعادة تسجيل)" : "🔒 إتمام الدرس (أكمل المتابعة والتأكيد)"}
        </button>
      </div>
    </div>
  `;

  refreshLessonCompletionEligibility(lessonId, requiredSecs, courseId);

  window.__lessonListenInterval = setInterval(() => {
    if (isCourseLockedForCurrentUser(courseId)) {
      clearLessonListenTimer();
      return;
    }
    const lbl = document.getElementById("lessonListenTimerText");
    if (!lbl) {
      clearLessonListenTimer();
      return;
    }
    if (document.hidden) {
      lbl.textContent = "⏸️ المتابعة متوقفة لأن التبويب غير نشط — عد إلى التبويب لاستكمال الوقت.";
      return;
    }
    const curMap = state.lessonWatchProgress || {};
    const currentSecs = Number(curMap[lessonId]?.activeSeconds || 0) + 1;
    curMap[lessonId] = Object.assign({}, curMap[lessonId], { activeSeconds: currentSecs });
    state.lessonWatchProgress = curMap;
    scheduleLessonWatchSave();

    if (currentSecs >= requiredSecs) {
      lbl.textContent = `✅ اكتمل وقت المتابعة النشط (${currentSecs}/${requiredSecs} ثوانٍ)! فعّل التأكيد أعلاه لإتمام الدرس.`;
    } else {
      lbl.textContent = `⏳ وقت المتابعة النشط: ${currentSecs} / ${requiredSecs} ثوانٍ`;
    }
    refreshLessonCompletionEligibility(lessonId, requiredSecs, courseId);
  }, 1000);
}

function markLessonCompletedInTrack(lessonId, courseId) {
  clearLessonListenTimer();
  flushLessonWatchSave();
  if (isCourseLockedForCurrentUser(courseId)) {
    return showNotice("globalNotice", "err", "🔒 لا يمكن إتمام درس في كورس مدفوع قبل تفعيله.");
  }
  if (window.CodexiaLessonGate && typeof window.CodexiaLessonGate.hasAnyChallengeForLesson === "function") {
    if (window.CodexiaLessonGate.hasAnyChallengeForLesson(courseId, lessonId) && !window.CodexiaLessonGate.canComplete(courseId, lessonId)) {
      return showNotice("globalNotice", "warn", "أكمل تحدي الدرس أولاً قبل احتساب الدرس مكتملاً.");
    }
  }
  if (!state.enrolledIds.includes(courseId)) state.enrolledIds.push(courseId);
  if (!state.completedLessonIds.includes(lessonId)) {
    state.completedLessonIds.push(lessonId);
  }
  persistState();
  scheduleRenderAll(50);
  renderTrackPageSection();
}

function renderHomeDivisions() {
  const container = document.getElementById("homeDivisionsContainer");
  if (!container || typeof DIVISIONS_META === "undefined") return;
  container.innerHTML = `<div class="cards-grid">${DIVISIONS_META.map((div) => {
    const divCourses = INITIAL_COURSES.filter((c) => c.division === div.id && c.section_type !== "exams");
    const publishedCount = getActivePublishedItems().filter((p) => String(p.trackId || "").startsWith(`${div.id}-`) && !String(p.trackId || "").endsWith("-exams")).length;
    return `
      <article class="course-card" style="cursor:pointer;" onclick="openTrackPage('${div.id}')">
        <span class="badge ${div.id === "pc" ? "pc-badge" : div.id === "ai" ? "ai-badge" : div.id === "english" ? "en-badge" : ""}">📚 مسار دروس وتعلّم</span>
        <h3>${escapeHtml(state.lang === "ar" ? div.titleAr : div.titleEn)}</h3>
        <p style="color:var(--text-muted); font-size:0.76rem; line-height:1.5;">يضم ${divCourses.length} كورس و ${publishedCount} محتوى منشور. اضغط لفتح صفحة المسار والكورسات الخاصة به.</p>
        <div style="display:flex; justify-content:space-between; align-items:center; margin-top:auto; padding-top:7px; border-top:1px solid var(--border);">
          <span class="free-tag">دخول صفحة المسار</span>
          <button type="button" class="btn btn-primary" onclick="event.stopPropagation(); openTrackPage('${div.id}')">فتح المسار ←</button>
        </div>
      </article>
    `;
  }).join("")}</div>`;
}

function filterCourseDivision(div, btnEl) {
  state.divisionFilter = div;
  state.activeTrackDivision = "";
  document.querySelectorAll(".filter-chips .chip").forEach((c) => c.classList.remove("active"));
  if (btnEl) btnEl.classList.add("active");
  renderCoursesCatalog();
}

function renderCoursesCatalog() {
  const grid = document.getElementById("coursesCatalogGrid");
  if (!grid || typeof DIVISIONS_META === "undefined") return;
  if (state.activeTrackDivision) {
    renderTrackPageSection();
    return;
  }
  const sec = document.getElementById("trackDetailSection");
  if (sec) sec.style.display = "none";
  grid.style.display = "grid";

  const orderMap = Object.fromEntries(DIVISIONS_META.map((d, idx) => [d.id, idx]));
  const learnCourses = INITIAL_COURSES.filter((c) => c.section_type !== "exams");
  const list = (state.divisionFilter === "all"
    ? [...learnCourses]
    : learnCourses.filter((c) => c.division === state.divisionFilter)
  ).sort((a, b) => (orderMap[a.division] ?? 99) - (orderMap[b.division] ?? 99));
  grid.innerHTML = list.map(renderCourseCard).join("");
}

function openExamItem(examCourseId) {
  switchView("exams");
  const topicMap = {
    "ai-exams": "ai_eng",
    "pc-exams": "pc_coding",
    "coding-exams": "pc_coding",
    "english-exams": "english_track"
  };
  const sel = document.getElementById("instantQuizTopicSelect");
  if (sel && topicMap[examCourseId]) {
    sel.value = topicMap[examCourseId];
    renderInstantQuizQuestions();
  }
}

function renderExamsView() {
  const listEl = document.getElementById("examsCatalogList");
  const hostEl = document.getElementById("examsInteractiveHost");
  const quizEl = document.getElementById("instantQuizSection");

  if (hostEl && quizEl && !hostEl.contains(quizEl)) {
    hostEl.appendChild(quizEl);
  }

  if (!listEl) return;
  const publishedExams = getActivePublishedItems().filter(
    (p) => p.contentType === "exam" || String(p.trackId || "").endsWith("-exams")
  );
  const baseExams = INITIAL_COURSES.filter((c) => c.section_type === "exams");

  const publishedHtml = publishedExams.map((ex) => {
    const link = ex.videoUrl || ex.pdfAttachment?.url || ex.extraAttachment?.url || "";
    return `
      <article class="course-card">
        <span class="badge en-badge">📝 امتحان منشور</span>
        <h3>${escapeHtml(ex.title)}</h3>
        <p style="color:var(--text-muted); font-size:0.76rem; line-height:1.5;">${escapeHtml(ex.desc || "امتحان تقييمي للطلاب")}</p>
        <div style="display:flex; justify-content:space-between; align-items:center; margin-top:auto; padding-top:7px; border-top:1px solid var(--border);">
          <span class="badge pc-badge">${escapeHtml(ex.trackId || "عام")}</span>
          ${link ? `<a class="btn btn-primary" href="${escapeHtml(link)}" target="_blank" rel="noopener noreferrer">فتح الامتحان ←</a>` : `<button type="button" class="btn btn-primary" onclick="document.getElementById('instantQuizSection')?.scrollIntoView({behavior:'smooth'})">بدء الاختبار الإلكتروني</button>`}
        </div>
      </article>
    `;
  }).join("");

  const baseHtml = baseExams.map(renderCourseCard).join("");
  listEl.innerHTML = publishedHtml + baseHtml;
  renderInstantQuizQuestions();
}

function updateMetrics() {
  const published = getActivePublishedItems();
  const totalLessons = INITIAL_COURSES.reduce((s, c) => s + c.lessons.length, 0) + published.length;
  const completed = state.completedLessonIds.length;
  const pct = totalLessons ? Math.min(100, Math.round((completed / totalLessons) * 100)) : 0;

  if (document.getElementById("homeEnrolledCount")) document.getElementById("homeEnrolledCount").textContent = state.enrolledIds.length;
  if (document.getElementById("homeCompletedCount")) document.getElementById("homeCompletedCount").textContent = completed;
  if (document.getElementById("homeProgressPct")) document.getElementById("homeProgressPct").textContent = `${pct}%`;
  if (document.getElementById("homePublishedCount")) document.getElementById("homePublishedCount").textContent = published.length;
}

function openCourseModal(courseId) {
  const course = INITIAL_COURSES.find((c) => c.id === courseId);
  if (!course) return;
  if (course.section_type === "exams") {
    openExamItem(course.id);
    return;
  }
  openTrackPage(course.division, course.id);
}

async function refreshUnlockedCoursesFromCloud() {
  if (!supabaseClient || !state.user?.id) return;
  try {
    const { data, error } = await supabaseClient
      .from("user_course_unlocks")
      .select("course_id")
      .eq("user_id", state.user.id);

    if (!error && Array.isArray(data)) {
      const cloudIds = data.map((r) => r.course_id).filter(Boolean);
      state.paidUnlockedIds = Array.from(new Set([...(state.paidUnlockedIds || []), ...cloudIds]));
      state.enrolledIds = Array.from(new Set([...(state.enrolledIds || []), ...cloudIds]));
      if (typeof persistState === "function") persistState();
      scheduleRenderAll(60);
    }
  } catch {}
}

async function startAutomatedCourseCheckout(course, provider = "stripe") {
  if (!supabaseClient?.functions?.invoke) return false;
  if (!state.user?.id) {
    openAuthModal("login");
    showNotice("globalNotice", "warn", "سجّل دخولك أولاً لإتمام الدفع وربط التفعيل بحسابك.");
    return true;
  }

  const fnName = provider === "paymob" ? "create-paymob-intent" : "create-checkout";
  try {
    const { data, error } = await supabaseClient.functions.invoke(fnName, {
      body: { courseId: course.id }
    });
    if (error || !data?.checkoutUrl) return false;
    window.location.assign(data.checkoutUrl);
    return true;
  } catch {
    return false;
  }
}

async function enrollOrPurchaseCourse(courseId, provider = "stripe") {
  const course = INITIAL_COURSES.find((c) => c.id === courseId);
  if (!course) return;

  const pricing = getEffectiveCoursePricing(courseId);

  if (pricing.isPaid) {
    const redirected = await startAutomatedCourseCheckout(course, provider);
    if (redirected) return;

    const checkoutCourse = {
      ...course,
      title_ar: courseTitle(course),
      title: courseTitle(course)
    };
    const res = typeof requestPaidCourseViaWhatsapp === "function"
      ? requestPaidCourseViaWhatsapp(checkoutCourse)
      : null;
    const invNum = res?.invoice?.invoiceNumber || "";
    const playerBox = document.getElementById(`trackPlayer_${course.id}`) || document.getElementById("lessonPlayerBox");
    if (playerBox && invNum) {
      playerBox.innerHTML = `<div class="notice show ok">✅ تم إنشاء الفاتورة رقم <strong>${escapeHtml(invNum)}</strong> وإرسالها إلى قسم الفواتير في لوحة المالك.</div>`;
    }
    showNotice("globalNotice", "ok", `تم تسجيل الفاتورة (${invNum || "جديدة"}) في لوحة المالك بانتظار التفعيل.`);
    scheduleRenderAll(60);
    return;
  }

  const cTitle = courseTitle(course);
  if (!state.enrolledIds.includes(course.id)) state.enrolledIds.push(course.id);
  if (typeof addUserInvoice === "function") {
    addUserInvoice({
      invoiceNumber: `INV-${Date.now().toString().slice(-6)}`,
      courseId: course.id,
      courseTitle: cTitle,
      amount: "0.00 USD (Free)",
      status: "Enrolled",
      date: new Date().toLocaleDateString()
    });
  }
  persistState();
  showNotice("globalNotice", "ok", `تم التحاقك بالكورس المجاني (${cTitle}) بنجاح.`);
  scheduleRenderAll(50);
  if (state.activeTrackDivision) renderTrackPageSection();
}

function openProtectedLesson(courseId, lessonId) {
  openTrackLessonPlayer(courseId, lessonId);
}

function markExternalVideoReviewed(lessonId, courseId = "") {
  if (courseId && isCourseLockedForCurrentUser(courseId)) {
    return showNotice("globalNotice", "err", "🔒 لا يمكن تأكيد مشاهدة درس في كورس مدفوع قبل تفعيله.");
  }
  const curMap = state.lessonWatchProgress || {};
  curMap[lessonId] = Object.assign({}, curMap[lessonId], { externalReviewed: true, activeSeconds: Math.max(Number(curMap[lessonId]?.activeSeconds || 0), 12) });
  state.lessonWatchProgress = curMap;
  flushLessonWatchSave();
  const chk = document.getElementById("lessonUnderstoodCheckbox");
  if (chk) chk.checked = true;
  refreshLessonCompletionEligibility(lessonId, 12, courseId);
  showNotice("globalNotice", "ok", "تم تسجيل مراجعة الفيديو الخارجي وتحديث حالة المتابعة.");
}

function refreshLessonCompletionEligibility(lessonId, requiredSecs = 12, courseId = "") {
  const finishBtn = document.getElementById("finishLessonAfterListenBtn");
  if (!finishBtn) return;
  if (courseId && isCourseLockedForCurrentUser(courseId)) {
    finishBtn.disabled = true;
    finishBtn.textContent = "🔒 مقفل (يلزم تفعيل الكورس المدفوع)";
    return;
  }
  const curMap = state.lessonWatchProgress || {};
  const secs = Number(curMap[lessonId]?.activeSeconds || 0);
  const extReviewed = Boolean(curMap[lessonId]?.externalReviewed);
  const checked = Boolean(document.getElementById("lessonUnderstoodCheckbox")?.checked);
  const eligible = (secs >= requiredSecs || extReviewed) && checked;
  finishBtn.disabled = !eligible;
  finishBtn.textContent = eligible ? "✅ إتمام الدرس الآن" : "🔒 إتمام الدرس (أكمل المتابعة والتأكيد)";
}

function markLessonCompletedAfterEnd(lessonId, courseId) {
  markLessonCompletedInTrack(lessonId, courseId);
}

function toggleLessonDone(lessonId, courseId) {
  if (isCourseLockedForCurrentUser(courseId)) {
    return showNotice("globalNotice", "err", "🔒 هذا الكورس مدفوع ومغلق حتى يتم التفعيل.");
  }
  if (!state.completedLessonIds.includes(lessonId)) {
    openProtectedLesson(courseId, lessonId);
    return;
  }
  state.completedLessonIds = state.completedLessonIds.filter((id) => id !== lessonId);
  persistState();
  scheduleRenderAll(50);
  if (state.activeTrackDivision) renderTrackPageSection();
}

/* ---------------- DASHBOARD ---------------- */
function switchDashTab(tab) {
  state.dashTab = tab;
  document.querySelectorAll(".dash-nav-btn").forEach((b) => b.classList.toggle("active", b.dataset.dash === tab));
  renderDashboard();
}

function renderDashboard() {
  refreshWelcomeText();
  const area = document.getElementById("dashContentArea");
  if (!area) return;
  const totalLessons = INITIAL_COURSES.reduce((s, c) => s + c.lessons.length, 0) + getActivePublishedItems().length;
  const pct = totalLessons ? Math.min(100, Math.round((state.completedLessonIds.length / totalLessons) * 100)) : 0;

  if (document.getElementById("dashSidebarName")) document.getElementById("dashSidebarName").textContent = state.user?.full_name || "طالب Codexia";
  if (document.getElementById("dashSidebarEmail")) document.getElementById("dashSidebarEmail").textContent = state.user?.email || "وضع المتابعة السحابية/المحلية";

  const accessibleCourses = INITIAL_COURSES.filter((c) => hasCourseAccess(c.id));

  if (state.dashTab === "overview") {
    area.innerHTML = `
      <h3 style="font-size:0.92rem;">📊 نظرة عامة على تقدمك</h3>
      <p style="color:var(--text-muted); font-size:0.76rem; margin-top:3px;">Hello Hero, I am Eng. Khaled Hussein — هذه خلاصة إنجازك في المنصة.</p>
      <div style="margin:12px 0; padding:11px; background:var(--bg-card); border:1px solid var(--border); border-radius:10px;">
        <div style="display:flex; justify-content:space-between; font-weight:800; font-size:0.78rem;">
          <span>نسبة الإنجاز الكلية</span>
          <span style="color:var(--success);">${pct}% (${state.completedLessonIds.length} / ${totalLessons})</span>
        </div>
        <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
      </div>
      <h4 style="margin-bottom:8px; font-size:0.84rem;">متابعة المسارات المفعّلة (${accessibleCourses.length})</h4>
      <div class="cards-grid">${accessibleCourses.map(renderCourseCard).join("") || "<p style='color:var(--text-muted); font-size:0.76rem;'>لا توجد مسارات مفعّلة بعد.</p>"}</div>
    `;
  } else if (state.dashTab === "my-courses") {
    area.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:10px;">
        <h3 style="font-size:0.92rem;">📚 كورساتي ومساراتي (${accessibleCourses.length})</h3>
        <button type="button" class="btn btn-primary" onclick="switchView('courses')">+ إضافة مسار</button>
      </div>
      <div class="cards-grid">${accessibleCourses.map(renderCourseCard).join("")}</div>
    `;
  } else if (state.dashTab === "payments") {
    const invList = typeof getUserInvoices === "function" ? getUserInvoices() : [];
    area.innerHTML = `
      <h3 style="margin-bottom:10px; font-size:0.92rem;">💳 المدفوعات والفواتير</h3>
      ${invList.length ? invList.map((inv) => `
        <div style="padding:9px 11px; border:1px solid var(--border); border-radius:9px; margin-bottom:6px; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px; font-size:0.76rem;">
          <div><strong>${escapeHtml(inv.invoiceNumber)}</strong> — ${escapeHtml(inv.courseTitle)} <span style="color:var(--text-muted); font-size:0.7rem;">(${escapeHtml(inv.date)})</span></div>
          <span class="badge pc-badge">${escapeHtml(inv.amount)} • ${escapeHtml(inv.status)}</span>
        </div>
      `).join("") : "<p style='color:var(--text-muted); font-size:0.76rem;'>لا توجد فواتير مسجلة حتى الآن.</p>"}
    `;
  } else if (state.dashTab === "quizzes") {
    const hist = getInstantQuizHistory();
    area.innerHTML = `
      <h3 style="margin-bottom:10px; font-size:0.92rem;">📝 الامتحانات والاختبارات</h3>
      ${hist.length ? hist.map((h) => `
        <div style="padding:9px 11px; border:1px solid var(--border); border-radius:9px; margin-bottom:6px; display:flex; justify-content:space-between; align-items:center; font-size:0.76rem;">
          <strong>${escapeHtml(h.topicLabel)}</strong>
          <span class="badge pc-badge">${h.score}/${h.total} (${h.pct}%) • ${escapeHtml(h.date)}</span>
        </div>
      `).join("") : state.quizzes.map((q) => `
        <div style="padding:9px 11px; border:1px solid var(--border); border-radius:9px; margin-bottom:6px; display:flex; justify-content:space-between; align-items:center; font-size:0.76rem;">
          <strong>${escapeHtml(q.title)}</strong>
          <span class="badge">${escapeHtml(q.status)} • ${escapeHtml(q.score)}</span>
        </div>
      `).join("")}
    `;
  } else if (state.dashTab === "profile") {
    const displayName = state.user?.full_name || "طالب Codexia";
    const displayPhone = state.user?.phone || "—";
    const displayMajor = state.user?.major || "الكمبيوتر والبرمجة والذكاء الاصطناعي";
    area.innerHTML = `
      <h3 style="margin-bottom:10px; font-size:0.92rem;">👤 الملف الشخصي للطالب</h3>
      <div style="display:grid; gap:8px; max-width:520px; background:var(--bg-card); padding:12px; border-radius:10px; border:1px solid var(--border); font-size:0.78rem;">
        <p><strong>الاسم الكامل:</strong> ${escapeHtml(displayName)}</p>
        <p><strong>البريد الإلكتروني:</strong> ${escapeHtml(state.user?.email || "student@codexia.edu")}</p>
        <p><strong>رقم الهاتف:</strong> ${escapeHtml(displayPhone)}</p>
        <p><strong>التخصص / المسار:</strong> ${escapeHtml(displayMajor)}</p>
      </div>
    `;
  }
}

/* ---------------- AUTH (EMAIL VERIFICATION DISABLED) ---------------- */
let pendingVerificationEmail = "";
let pendingVerificationPassword = "";

function isUserEmailVerified(userObj) {
  return Boolean(userObj && (userObj.id || userObj.email));
}

function openAuthModal(tab = "login") {
  setAuthTab(tab);
  document.getElementById("authModal").classList.add("open");
}

function closeModal(id) {
  if (id === "courseModal") {
    clearLessonListenTimer();
    flushLessonWatchSave();
  }
  const el = document.getElementById(id);
  if (el) el.classList.remove("open");
}

function setAuthTab(tab) {
  const isLogin = tab === "login";
  const tabLogin = document.getElementById("tabLogin");
  const tabRegister = document.getElementById("tabRegister");
  const loginForm = document.getElementById("loginForm");
  const registerForm = document.getElementById("registerForm");
  const verifyBox = document.getElementById("otpVerificationBox");

  if (tabLogin) tabLogin.className = isLogin ? "btn btn-primary" : "btn";
  if (tabRegister) tabRegister.className = !isLogin ? "btn btn-primary" : "btn";
  if (loginForm) loginForm.style.display = isLogin ? "block" : "none";
  if (registerForm) registerForm.style.display = !isLogin ? "block" : "none";
  if (verifyBox) verifyBox.style.display = "none";
  showNotice("authNotice", "", "");
}

async function handleLoginSubmit(e) {
  e.preventDefault();
  const rawEmail = String(document.getElementById("loginEmail")?.value || "").trim().toLowerCase();
  const pw = String(document.getElementById("loginPassword")?.value || "");

  if (!rawEmail || !rawEmail.includes("@")) {
    return showNotice("authNotice", "err", "من فضلك أدخل بريداً إلكترونياً صحيحاً.");
  }
  if (!pw) {
    return showNotice("authNotice", "err", "من فضلك أدخل كلمة المرور.");
  }
  if (!supabaseClient?.auth?.signInWithPassword) {
    return showNotice("authNotice", "err", "تعذر الاتصال بنظام المصادقة حالياً. تأكد من إعدادات Supabase.");
  }

  try {
    const { data, error } = await supabaseClient.auth.signInWithPassword({ email: rawEmail, password: pw });
    if (error || !data?.user) {
      state.user = null;
      localStorage.removeItem("codexia_active_user");
      updateAuthBar();
      return showNotice("authNotice", "err", error?.message || "البريد الإلكتروني أو كلمة المرور غير صحيحة.");
    }

    const u = data.user;
    state.user = {
      id: u.id,
      email: (u.email || rawEmail).toLowerCase(),
      full_name: u.user_metadata?.full_name || rawEmail.split("@")[0],
      phone: u.user_metadata?.phone || "",
      major: u.user_metadata?.major || "",
      email_confirmed_at: u.email_confirmed_at || new Date().toISOString(),
      authVerified: true
    };
    persistState();
    updateAuthBar();
    refreshWelcomeText();
    closeModal("authModal");
    if (state.view === "dashboard") renderDashboard();
    showNotice("globalNotice", "ok", `تم تسجيل الدخول بنجاح (${state.user.email}).`);
  } catch (err) {
    showNotice("authNotice", "err", err?.message || "تعذر إتمام تسجيل الدخول الآن.");
  }
}

async function handleRegisterSubmit(e) {
  e.preventDefault();
  const p1 = String(document.getElementById("regPassword")?.value || "");
  const p2 = String(document.getElementById("regConfirmPassword")?.value || "");
  if (p1.length < 6) {
    return showNotice("authNotice", "err", "كلمة المرور يجب ألا تقل عن 6 أحرف.");
  }
  if (p1 !== p2) {
    return showNotice("authNotice", "err", "كلمة المرور وتأكيدها غير متطابقين.");
  }

  const fullName = [
    document.getElementById("regFirstName")?.value.trim(),
    document.getElementById("regMiddleName")?.value.trim(),
    document.getElementById("regLastName")?.value.trim()
  ].filter(Boolean).join(" ").trim();
  const regEmail = String(document.getElementById("regEmail")?.value || "").trim().toLowerCase();
  const regPhone = String(document.getElementById("regPhone")?.value || "").trim();
  const regMajor = String(document.getElementById("regMajor")?.value || "").trim();

  if (!regEmail || !regEmail.includes("@")) {
    return showNotice("authNotice", "err", "من فضلك أدخل بريداً إلكترونياً صحيحاً.");
  }
  if (!supabaseClient?.auth?.signUp) {
    return showNotice("authNotice", "err", "تعذر الاتصال بنظام إنشاء الحساب حالياً.");
  }

  try {
    const resolvedName = fullName || regEmail.split("@")[0] || "طالب Codexia";
    const { data, error } = await supabaseClient.auth.signUp({
      email: regEmail,
      password: p1,
      options: {
        data: { full_name: resolvedName, phone: regPhone, major: regMajor }
      }
    });

    if (error) {
      return showNotice("authNotice", "err", error.message || "تعذر إنشاء الحساب الآن.");
    }

    const createdUser = data?.user || null;
    if (!createdUser) {
      return showNotice("authNotice", "err", "تعذر إتمام إنشاء الحساب الآن.");
    }

    state.user = {
      id: createdUser.id,
      email: (createdUser.email || regEmail).toLowerCase(),
      full_name: resolvedName,
      phone: regPhone,
      major: regMajor,
      email_confirmed_at: createdUser.email_confirmed_at || new Date().toISOString(),
      authVerified: true
    };
    persistState();
    updateAuthBar();
    refreshWelcomeText();
    closeModal("authModal");
    if (state.view === "dashboard") renderDashboard();
    showNotice("globalNotice", "ok", `تم إنشاء الحساب وتفعيله بنجاح (${state.user.email}).`);
  } catch (err) {
    showNotice("authNotice", "err", err?.message || "حدث خطأ أثناء إنشاء الحساب.");
  }
}

async function signOutUser() {
  if (supabaseClient?.auth?.signOut) {
    try { await supabaseClient.auth.signOut(); } catch {}
  }
  pendingVerificationEmail = "";
  pendingVerificationPassword = "";
  state.user = null;
  localStorage.removeItem("codexia_active_user");
  persistState();
  updateAuthBar();
  refreshWelcomeText();
  if (state.view === "dashboard") renderDashboard();
}

function updateAuthBar() {
  const activeUser = Boolean(state.user && (state.user.id || state.user.email));
  if (document.getElementById("guestActions")) document.getElementById("guestActions").style.display = activeUser ? "none" : "flex";
  if (document.getElementById("authActions")) document.getElementById("authActions").style.display = activeUser ? "flex" : "none";
  if (activeUser && document.getElementById("headerUserName")) {
    document.getElementById("headerUserName").textContent = `✓ ${state.user.full_name || state.user.email}`;
  }
}

function renderSocialLinks() {
  if (typeof SOCIAL_ACCOUNTS === "undefined") return;
  const supWrap = document.getElementById("supportSocialButtons");
  const footWrap = document.getElementById("footerSocialLinks");
  const html = SOCIAL_ACCOUNTS.map((s) => `<a class="social-pill" href="${escapeHtml(s.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(s.icon)} ${escapeHtml(s.name)}</a>`).join("");
  if (supWrap) supWrap.innerHTML = html;
  if (footWrap) footWrap.innerHTML = html;
}

async function submitSupportTicket(e) {
  e.preventDefault();
  const name = document.getElementById("ticketName").value.trim();
  const email = document.getElementById("ticketEmail").value.trim();
  const msg = document.getElementById("ticketMessage").value.trim();
  const ticket = { name, email, msg, date: new Date().toLocaleDateString() };
  const tickets = JSON.parse(localStorage.getItem("codexia_tickets_v1") || "[]");
  tickets.unshift(ticket);
  localStorage.setItem("codexia_tickets_v1", JSON.stringify(tickets));

  if (supabaseClient && PLATFORM_CONFIG?.ticketsTable) {
    try {
      await supabaseClient.from(PLATFORM_CONFIG.ticketsTable).insert({
        name: ticket.name,
        email: ticket.email,
        message: ticket.msg,
        created_label: ticket.date
      });
    } catch {}
  }

  showNotice("supportNotice", "ok", `تم تسجيل طلب الدعم لـ (${name}) بنجاح.`);
  e.target.reset();
  renderTickets();
}

function renderTickets() {
  const box = document.getElementById("ticketsList");
  if (!box) return;
  const tickets = JSON.parse(localStorage.getItem("codexia_tickets_v1") || "[]");
  box.innerHTML = tickets.map((t) => `
    <div style="padding:7px 9px; border:1px solid var(--border); border-radius:8px; font-size:0.74rem;">
      <strong>${escapeHtml(t.name)}</strong> <span style="color:var(--text-muted);">(${escapeHtml(t.date)})</span>
      <p style="color:var(--text-muted); margin-top:2px;">${escapeHtml(t.msg)}</p>
    </div>
  `).join("");
}

function openLegalModal(type) {
  const docs = {
    terms: { tag: "الشروط والأحكام", title: "الشروط والأحكام لاستخدام منصة Codexia", items: ["1. يتيح استخدام منصة Codexia الوصول إلى المسارات التعليمية ومعمل تشغيل الأكواد للأغراض التعليمية الشخصية.", "2. جميع الدروس والمواد المنشورة محمية بحقوق الملكية الفكرية ويُحظر إعادة بيعها أو نشرها دون إذن."] },
    privacy: { tag: "سياسة الخصوصية", title: "سياسة الخصوصية وحماية بيانات الطلاب", items: ["1. نجمع فقط البيانات اللازمة لحفظ حسابك وتقدمك الدراسي وفواتيرك.", "2. لا نبيع أو نشارك بياناتك الشخصية مع أي أطراف تسويقية خارجية."] },
    policy: { tag: "المحتوى والاسترجاع", title: "سياسة الوصول والاسترجاع", items: ["1. المسارات المجانية متاحة للجميع فوراً، والكورسات المدفوعة تُفعّل تلقائياً بعد تأكيد الدفع أو عبر المراجعة اليدوية عند الحاجة.", "2. يمكن طلب استرجاع خلال 14 يوماً إذا لم يتم استهلاك أكثر من 20% من محتوى الكورس."] }
  };
  const d = docs[type] || docs.terms;
  document.getElementById("legalModalTag").textContent = d.tag;
  document.getElementById("legalModalTitle").textContent = d.title;
  document.getElementById("legalModalBody").innerHTML = d.items.map((p) => `<p>${p}</p>`).join("");
  document.getElementById("legalModal").classList.add("open");
}

const TOUR_STEPS = [
  { title: "1. تقسيم واضح للمنصة", desc: "تنقّل بسهولة بين الرئيسية، دروس وتعلّم، الامتحانات، لوحة الطالب، معمل الأكواد، والدعم الفني." },
  { title: "2. لوحة الطالب المتكاملة", desc: "تابع نسبة إنجازك، كورساتك المسجلة، فواتيرك، وامتحاناتك من مكان واحد." },
  { title: "3. معمل تشغيل مباشر (Codexia Studio)", desc: "اكتب وشغّل أكواد JavaScript و HTML/CSS و Python و C++ / C# / Dart مباشرة في المتصفح." }
];
let tourIdx = 0;

function openKickoffIntro() {
  tourIdx = 0;
  renderTourStep();
  document.getElementById("kickoffModal").style.display = "flex";
}
function renderTourStep() {
  const s = TOUR_STEPS[tourIdx] || TOUR_STEPS[0];
  document.getElementById("tourStepTitle").textContent = s.title;
  document.getElementById("tourStepDesc").textContent = s.desc;
  document.getElementById("btnPrevTour").disabled = tourIdx === 0;
}
function stepKickoffTour(d) {
  const next = tourIdx + d;
  if (next < 0) return;
  if (next >= TOUR_STEPS.length) return finishKickoff(false);
  tourIdx = next;
  renderTourStep();
}
function finishKickoff(openReg) {
  localStorage.setItem("codexia_welcome_seen_v1", "1");
  document.getElementById("kickoffModal").style.display = "none";
  if (openReg) openAuthModal("register");
}

function renderAll() {
  if (typeof INITIAL_COURSES === "undefined") return;
  if (Array.isArray(state.enrolledIds)) {
    const beforeLen = state.enrolledIds.length;
    state.enrolledIds = state.enrolledIds.filter((cid) => {
      const pricing = getEffectiveCoursePricing(cid);
      if (!pricing.isPaid) return true;
      return Array.isArray(state.paidUnlockedIds) && state.paidUnlockedIds.includes(cid);
    });
    if (state.enrolledIds.length !== beforeLen && typeof persistState === "function") {
      persistState();
    }
  }
  renderHomeDivisions();
  renderCoursesCatalog();
  renderExamsView();
  renderHudAndBadges();
  updateMetrics();
  updateAuthBar();
  if (typeof updateOwnerHeaderState === "function") updateOwnerHeaderState();
  refreshWelcomeText();
  renderOwnerCoursePricing();
  if (state.view === "dashboard") renderDashboard();
  if (state.view === "aux-lab") renderAuxToolView();
  if (state.view === "owner" && typeof renderOwnerGate === "function") renderOwnerGate();
}

document.addEventListener("copy", (e) => {
  if (isExamViewCurrentlyActive() && e.target && e.target.closest && e.target.closest("#instantQuizSection")) {
    handleExamCopyBlocked(e);
  }
}, true);

document.addEventListener("keydown", (e) => {
  const targetInExam = isExamViewCurrentlyActive() && e.target && e.target.closest && e.target.closest("#instantQuizSection");
  if (targetInExam && (e.ctrlKey || e.metaKey) && ["c", "x", "a", "u", "s"].includes(String(e.key).toLowerCase())) {
    handleExamCopyBlocked(e);
  }
}, true);

document.addEventListener("visibilitychange", () => {
  if (document.hidden && examActiveInSession && isExamViewCurrentlyActive()) {
    cancelExamForLeavingPage("تبديل التبويب أو الخروج من صفحة الامتحان");
  }
});

window.addEventListener("blur", () => {
  if (!examActiveInSession || !isExamViewCurrentlyActive()) return;
  clearTimeout(examBlurGraceTimer);
  examBlurGraceTimer = setTimeout(() => {
    if (examActiveInSession && isExamViewCurrentlyActive() && (document.hidden || (document.hasFocus && !document.hasFocus()))) {
      cancelExamForLeavingPage("مغادرة نافذة الامتحان");
    }
  }, 600);
});

window.addEventListener("focus", () => {
  clearTimeout(examBlurGraceTimer);
});

window.addEventListener("beforeunload", () => {
  flushLessonWatchSave();
});

if (typeof applyCustomCoursePricingToInitialCourses === "function") {
  applyCustomCoursePricingToInitialCourses();
}

(function init() {
  if (state.theme === "light") {
    document.body.classList.add("light-mode");
    const themeBtn = document.getElementById("themeBtn");
    if (themeBtn) themeBtn.textContent = "☀️";
  }
  renderSocialLinks();
  refreshWelcomeText();
  renderInstantQuizQuestions();
  renderTickets();
  renderOwnerCoursePricing();
  if (typeof renderFileTabs === "function") renderFileTabs();
  if (typeof selectChallenge === "function") selectChallenge("sum");
  setLanguage(state.lang);
  if (typeof loadPreset === "function") loadPreset("pcSim");
  if (typeof loadSharedProjectFromHash === "function") loadSharedProjectFromHash();
  renderAll();
  if (!localStorage.getItem("codexia_welcome_seen_v1")) {
    openKickoffIntro();
  }
  const params = new URLSearchParams(window.location.search);
  const checkoutStatus = params.get("checkout");
  if (checkoutStatus === "success") {
    showNotice("globalNotice", "ok", "تم إتمام الدفع، جاري تحديث صلاحيات الكورس...");
    refreshUnlockedCoursesFromCloud();
  } else if (checkoutStatus === "cancel") {
    showNotice("globalNotice", "warn", "تم إلغاء عملية الدفع.");
  }
  if (typeof hydrateCloudStateOnStartup === "function") {
    hydrateCloudStateOnStartup().then(() => {
      try {
        localStorage.setItem("codexia_enrolled_ids", JSON.stringify(state.enrolledIds || []));
        localStorage.setItem("codexia_completed_lessons", JSON.stringify(state.completedLessonIds || []));
        localStorage.setItem("codexia_lesson_watch_v1", JSON.stringify(state.lessonWatchProgress || {}));
      } catch {}
      refreshUnlockedCoursesFromCloud();
      scheduleRenderAll(100);
    });
  }
})();
