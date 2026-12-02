let _appRenderDebounce = null;
let _watchSaveDebounce = null;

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
  if (viewName === "dashboard") renderDashboard();
  if (viewName === "owner") renderOwnerGate();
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
    desc.textContent = "ملخص المسارات الملتحق بها والدروس المكتملة ونتائج الاختبارات المحفوظة.";
    const totalLessons = INITIAL_COURSES.reduce((s, c) => s + c.lessons.length, 0) + getPublishedItems().length;
    const pct = totalLessons ? Math.min(100, Math.round((state.completedLessonIds.length / totalLessons) * 100)) : 0;
    box.innerHTML = `
      <p style="font-size:0.8rem;"><strong>الاسم:</strong> ${escapeHtml(state.user?.full_name || "طالب Codexia")}</p>
      <p style="margin-top:4px; font-size:0.8rem;"><strong>نسبة الإنجاز:</strong> ${pct}% (${state.completedLessonIds.length} / ${totalLessons})</p>
      <p style="margin-top:4px; font-size:0.8rem;"><strong>نقاط الخبرة (XP):</strong> ${getHudStats().xp} XP</p>
      <div style="margin-top:10px; display:flex; gap:6px; flex-wrap:wrap;">
        <button type="button" class="btn btn-primary" onclick="switchView('dashboard')">فتح لوحة الطالب الكاملة</button>
        <button type="button" class="btn" onclick="switchView('studio')">فتح المعمل</button>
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
  { id: "b5", label: "📝 قناص الاختبارات" },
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
  syncProgressToCloud();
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
  const totalLessons = Math.max(1, INITIAL_COURSES.reduce((s, c) => s + c.lessons.length, 0) + getPublishedItems().length);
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
      lastSub.textContent = "جاهز لتصحيح الاختبار أدناه";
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

function cancelExamForLeavingPage(reasonText) {
  if (!examActiveInSession) return;
  if (document.hasFocus && document.hasFocus() && !document.hidden) return;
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

  examActiveInSession = true;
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
  const topicLabel = sel?.options[sel.selectedIndex]?.textContent || "اختبار إلكتروني";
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

/* ---------------- COURSES & STRICT PAID LOCKING ---------------- */
function courseTitle(c) {
  return state.lang === "ar" ? (c.title_ar || c.title_en || "") : (c.title_en || c.title_ar || "");
}
function courseDesc(c) {
  return state.lang === "ar" ? (c.description_ar || c.description_en || "") : (c.description_en || c.description_ar || "");
}
function getBadgeStyle(c) {
  if (c.section_type === "tasks") return "task-badge";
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

  if (typeof resolveCourseCheckoutMeta === "function") {
    const meta = resolveCourseCheckoutMeta(course);
    if (meta) {
      isPaid = Boolean(meta.isPaid) && Number(meta.amount || 0) > 0;
      amount = Number(meta.amount || 0);
      currency = meta.currency || currency;
    }
  } else if (typeof getCustomCoursePricingMap === "function") {
    const pMap = getCustomCoursePricingMap();
    if (pMap && Object.prototype.hasOwnProperty.call(pMap, courseId)) {
      const entry = pMap[courseId];
      isPaid = Boolean(entry.isPaid) && Number(entry.amount || 0) > 0;
      amount = Number(entry.amount || 0);
      currency = entry.currency || currency;
    }
  }

  return { isPaid, amount, currency };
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
  const publishedExtra = getPublishedItems().filter((p) => p.trackId === c.id).length;
  const totalItems = c.lessons.length + publishedExtra;
  const priceHtml = !pricing.isPaid
    ? `<span class="free-tag">مجاني</span>`
    : `<span class="price-tag">${pricing.amount.toFixed(2)} ${pricing.currency}</span>`;

  return `
    <article class="course-card">
      <span class="badge ${getBadgeStyle(c)}">${c.section_type === "tasks" ? "القسم 2 • التدريب والتاسكات" : "القسم 1 • التعليم والدروس"}</span>
      <h3>${escapeHtml(courseTitle(c))}</h3>
      <p style="color:var(--text-muted); font-size:0.76rem; line-height:1.5;">${escapeHtml(courseDesc(c))}</p>
      <div style="display:flex; justify-content:space-between; align-items:center; margin-top:auto; padding-top:7px; border-top:1px solid var(--border);">
        <div>
          ${priceHtml}
          <span style="font-size:0.68rem; color:var(--text-muted); display:block;">📌 ${totalItems} محتوى ${publishedExtra ? `(+${publishedExtra} مضاف)` : ""}</span>
        </div>
        <button type="button" class="btn ${owned ? "btn-success" : "btn-primary"}" onclick="openCourseModal('${c.id}')">
          ${owned ? "دخول المحتوى ✓" : (!pricing.isPaid ? "التحاق مجاني" : "🔒 شراء / فتح")}
        </button>
      </div>
    </article>
  `;
}

function renderHomeDivisions() {
  const container = document.getElementById("homeDivisionsContainer");
  if (!container || typeof DIVISIONS_META === "undefined") return;
  container.innerHTML = DIVISIONS_META.map((div) => {
    const divCourses = INITIAL_COURSES.filter((c) => c.division === div.id);
    return `
      <div class="track-slot-wrapper">
        <div class="track-slot-header ${div.accent}">
          <h3>${escapeHtml(state.lang === "ar" ? div.titleAr : div.titleEn)}</h3>
          <span class="badge">تعليم + تدريب وتاسكات</span>
        </div>
        <div class="two-col-grid">${divCourses.map(renderCourseCard).join("")}</div>
      </div>
    `;
  }).join("");
}

function filterCourseDivision(div, btnEl) {
  state.divisionFilter = div;
  document.querySelectorAll(".filter-chips .chip").forEach((c) => c.classList.remove("active"));
  if (btnEl) btnEl.classList.add("active");
  renderCoursesCatalog();
}

function renderCoursesCatalog() {
  const grid = document.getElementById("coursesCatalogGrid");
  if (!grid || typeof DIVISIONS_META === "undefined") return;
  const orderMap = Object.fromEntries(DIVISIONS_META.map((d, idx) => [d.id, idx]));
  const list = (state.divisionFilter === "all"
    ? [...INITIAL_COURSES]
    : INITIAL_COURSES.filter((c) => c.division === state.divisionFilter)
  ).sort((a, b) => (orderMap[a.division] ?? 99) - (orderMap[b.division] ?? 99));
  grid.innerHTML = list.map(renderCourseCard).join("");
}

function updateMetrics() {
  const published = getPublishedItems();
  const totalLessons = INITIAL_COURSES.reduce((s, c) => s + c.lessons.length, 0) + published.length;
  const completed = state.completedLessonIds.length;
  const pct = totalLessons ? Math.min(100, Math.round((completed / totalLessons) * 100)) : 0;

  if (document.getElementById("homeEnrolledCount")) document.getElementById("homeEnrolledCount").textContent = state.enrolledIds.length;
  if (document.getElementById("homeCompletedCount")) document.getElementById("homeCompletedCount").textContent = completed;
  if (document.getElementById("homeProgressPct")) document.getElementById("homeProgressPct").textContent = `${pct}%`;
  if (document.getElementById("homePublishedCount")) document.getElementById("homePublishedCount").textContent = published.length;
}

function openCourseModal(courseId) {
  clearLessonListenTimer();
  const course = INITIAL_COURSES.find((c) => c.id === courseId);
  if (!course) return;
  const pricing = getEffectiveCoursePricing(course.id);
  const lockedCourse = isCourseLockedForCurrentUser(course.id);
  const owned = !lockedCourse && hasCourseAccess(course.id);
  const publishedForTrack = lockedCourse ? [] : getPublishedItems().filter((p) => p.trackId === course.id);

  const pubHtml = publishedForTrack.map((pub) => {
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
  }).join("");

  const lessonsHtml = course.lessons.map((l) => {
    const done = !lockedCourse && state.completedLessonIds.includes(l.id);
    const lessonLocked = lockedCourse || (!pricing.isPaid && !owned && !l.preview);
    return `
      <div style="display:flex; justify-content:space-between; align-items:center; padding:8px 10px; border:1px solid var(--border); border-radius:9px; margin-bottom:6px; gap:6px; flex-wrap:wrap;">
        <div>
          <strong style="font-size:0.8rem;">${escapeHtml(l.title)}</strong>
          <div style="font-size:0.68rem; color:var(--text-muted);">${escapeHtml(l.type.toUpperCase())} ${!lockedCourse && !pricing.isPaid && !owned && l.preview ? "• معاينة متاحة" : ""}</div>
        </div>
        <div style="display:flex; gap:5px;">
          <button type="button" class="btn" ${lessonLocked ? "disabled" : ""} onclick="openProtectedLesson('${course.id}', '${l.id}')">${lessonLocked ? "🔒 مقفل" : "فتح ومتابعة"}</button>
          <button type="button" class="btn ${done ? "btn-success" : ""}" disabled onclick="toggleLessonDone('${l.id}', '${course.id}')">${done ? "✓ مكتمل" : "🔒 إتمام"}</button>
        </div>
      </div>
    `;
  }).join("");

  const actionBtn = owned
    ? `<span class="badge pc-badge">✓ ملتحق ومفعّل في حسابك</span>`
    : `<button type="button" class="btn btn-primary" onclick="enrollOrPurchaseCourse('${course.id}')">
        ${!pricing.isPaid ? "التحاق مجاني الآن" : `🔒 إتمام الشراء (${pricing.amount.toFixed(2)} ${pricing.currency})`}
      </button>`;

  const paidNoticeHtml = lockedCourse
    ? `<div class="notice show err" style="margin-bottom:8px;">🔒 هذا الكورس مدفوع (${pricing.amount.toFixed(2)} ${pricing.currency}) ومغلق تماماً؛ اضغط "إتمام الشراء" لإنشاء فاتورة ثم فعّلها من قسم الفواتير في لوحة المالك.</div>`
    : "";

  document.getElementById("courseModalBody").innerHTML = `
    <button type="button" class="btn" style="position:absolute; top:10px; inset-inline-end:10px;" onclick="closeModal('courseModal')">✕</button>
    <span class="badge ${getBadgeStyle(course)}">${escapeHtml(course.division.toUpperCase())}</span>
    <h3 style="margin:6px 0 4px; font-size:0.95rem;">${escapeHtml(courseTitle(course))}</h3>
    <p style="color:var(--text-muted); font-size:0.78rem; margin-bottom:10px; line-height:1.55;">${escapeHtml(courseDesc(course))}</p>
    ${paidNoticeHtml}
    <div style="display:flex; gap:6px; flex-wrap:wrap; margin-bottom:10px;">
      ${actionBtn}
      ${!lockedCourse ? `<button type="button" class="btn" onclick="closeModal('courseModal'); switchView('studio'); loadPreset('${course.preset}');">🧪 تطبيق في المعمل</button>` : ""}
    </div>
    <div id="lessonPlayerBox" style="margin-bottom:8px;"></div>
    ${pubHtml}
    <h4 style="margin:8px 0 6px; font-size:0.84rem;">الدروس والتاسكات</h4>
    ${lessonsHtml}
  `;
  document.getElementById("courseModal").classList.add("open");
}

function enrollOrPurchaseCourse(courseId) {
  const course = INITIAL_COURSES.find((c) => c.id === courseId);
  if (!course) return;

  const pricing = getEffectiveCoursePricing(courseId);
  const isPaidCourse = pricing.isPaid;

  if (isPaidCourse) {
    let checkoutRes = null;
    if (typeof requestPaidCourseViaWhatsapp === "function") {
      checkoutRes = requestPaidCourseViaWhatsapp(course);
    } else {
      const studentName = state.user?.full_name || state.user?.name || "طالب زائر";
      const studentEmail = state.user?.email || "غير مسجل (زائر)";
      const ownerKey = typeof getInvoiceOwnerKey === "function" ? getInvoiceOwnerKey() : "guest";
      const invoiceNumber = `INV-${Date.now().toString().slice(-6)}`;
      const amountStr = `${pricing.amount.toFixed(2)} ${pricing.currency}`;

      const invoiceRecord = {
        invoiceNumber,
        courseId: course.id,
        courseTitle: courseTitle(course),
        amount: amountStr,
        status: "Pending WhatsApp Payment",
        studentName,
        studentEmail,
        ownerKey,
        date: new Date().toLocaleString()
      };
      addUserInvoice(invoiceRecord);
      persistState();
      if (typeof renderOwnerInvoicesManager === "function") renderOwnerInvoicesManager();

      const msg = [
        "مرحباً فريق Codexia،",
        "أود شراء الكورس التالي وتفعيله على حسابي:",
        `• اسم الكورس: ${courseTitle(course)}`,
        `• السعر: ${amountStr}`,
        `• رقم الفاتورة: ${invoiceNumber}`,
        `• اسم الطالب: ${studentName}`,
        `• البريد الإلكتروني في المنصة: ${studentEmail}`,
        `• معرّف الحساب: ${ownerKey}`,
        "",
        "برجاء إرسال طرق الدفع المتاحة لتفعيل الكورس لحسابي فقط."
      ].join("\n");

      window.open(`https://wa.me/201200958177?text=${encodeURIComponent(msg)}`, "_blank", "noopener,noreferrer");
      checkoutRes = { invoice: invoiceRecord };
    }

    const invNum = checkoutRes?.invoice?.invoiceNumber || "";
    const playerBox = document.getElementById("lessonPlayerBox");
    if (playerBox) {
      playerBox.innerHTML = `<div class="notice show ok">✅ تم إنشاء الفاتورة رقم <strong>${escapeHtml(invNum)}</strong> وإرسالها إلى قسم الفواتير في لوحة المالك. بعد تأكيد الدفع من لوحة المالك سيتم فتح الكورس لحسابك.</div>`;
    }
    showNotice("globalNotice", "ok", `تم تسجيل الفاتورة (${invNum}) في لوحة المالك بانتظار التفعيل.`);
    return;
  }

  const cTitle = courseTitle(course);
  if (!state.enrolledIds.includes(course.id)) state.enrolledIds.push(course.id);
  addUserInvoice({
    invoiceNumber: `INV-${Date.now().toString().slice(-6)}`,
    courseId: course.id,
    courseTitle: cTitle,
    amount: "0.00 USD (Free)",
    status: "Enrolled",
    date: new Date().toLocaleDateString()
  });
  persistState();
  scheduleRenderAll(50);
  openCourseModal(course.id);
}

function openProtectedLesson(courseId, lessonId) {
  clearLessonListenTimer();
  const course = INITIAL_COURSES.find((c) => c.id === courseId);
  const lesson = course?.lessons.find((l) => l.id === lessonId);
  const box = document.getElementById("lessonPlayerBox");
  if (!box || !lesson) return;

  if (isCourseLockedForCurrentUser(courseId)) {
    const pricing = getEffectiveCoursePricing(courseId);
    box.innerHTML = `<div class="notice show err">🔒 هذا الكورس مدفوع (${pricing.amount.toFixed(2)} ${pricing.currency}) ومغلق تماماً ولا يمكن فتح دروسه أو إتمامها قبل الشراء وتأكيد الفاتورة.</div>`;
    return;
  }

  const pricing = getEffectiveCoursePricing(courseId);
  const owned = hasCourseAccess(courseId);

  if (!pricing.isPaid && !owned && !lesson?.preview) {
    box.innerHTML = `<div class="notice show err">هذا المحتوى محمي — اضغط التحاق لفتحه.</div>`;
    return;
  }

  const alreadyDone = state.completedLessonIds.includes(lessonId);
  const watchMap = state.lessonWatchProgress || {};
  const savedSecs = Number(watchMap[lessonId]?.activeSeconds || 0);
  const requiredSecs = 12;
  const timerMet = alreadyDone || savedSecs >= requiredSecs;

  box.innerHTML = `
    <div class="notice show ok" style="display:flex; flex-direction:column; gap:8px;">
      <div>🎧 متابعة الدرس: <strong>${escapeHtml(lesson.title)}</strong> — يتطلب متابعة فعلية لمدة ${requiredSecs} ثوانٍ ثم تأكيد إتمام المحتوى أو مراجعة الفيديو الخارجي.</div>
      <div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center;">
        <button type="button" class="btn" id="externalVideoOpenedBtn" onclick="markExternalVideoReviewed('${lessonId}', '${courseId}')">▶️ فتح / تأكيد مشاهدة الفيديو الخارجي</button>
        <label style="display:inline-flex; align-items:center; gap:5px; font-size:0.74rem; font-weight:800; cursor:pointer;">
          <input type="checkbox" id="lessonUnderstoodCheckbox" onchange="refreshLessonCompletionEligibility('${lessonId}', ${requiredSecs}, '${courseId}')" />
          <span>أؤكد أنني راجعت محتوى الدرس والتطبيق العملي</span>
        </label>
      </div>
      <div style="display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap;">
        <span id="lessonListenTimerText" style="font-size:0.74rem; font-weight:800;">${timerMet ? "✅ اكتمل وقت المتابعة المطلوب" : `⏳ وقت المتابعة النشط: ${savedSecs} / ${requiredSecs} ثوانٍ`}</span>
        <button type="button" class="btn btn-success" id="finishLessonAfterListenBtn" disabled onclick="markLessonCompletedAfterEnd('${lessonId}', '${courseId}')">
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
  clearLessonListenTimer();
  flushLessonWatchSave();
  if (isCourseLockedForCurrentUser(courseId)) {
    return showNotice("globalNotice", "err", "🔒 لا يمكن إتمام درس في كورس مدفوع قبل تفعيله.");
  }
  if (!state.enrolledIds.includes(courseId)) state.enrolledIds.push(courseId);
  if (!state.completedLessonIds.includes(lessonId)) {
    state.completedLessonIds.push(lessonId);
  }
  persistState();
  scheduleRenderAll(50);
  openCourseModal(courseId);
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
  openCourseModal(courseId);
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
  const totalLessons = INITIAL_COURSES.reduce((s, c) => s + c.lessons.length, 0) + getPublishedItems().length;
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
    const invList = getUserInvoices();
    area.innerHTML = `
      <h3 style="margin-bottom:10px; font-size:0.92rem;">💳 المدفوعات والفواتير (Pending WhatsApp Payment)</h3>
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
      <h3 style="margin-bottom:10px; font-size:0.92rem;">📝 الاختبارات والتاسكات العملية</h3>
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
/* ---------------- AUTH WITH STRICT SUPABASE VERIFICATION ---------------- */
let pendingVerificationEmail = "";
let pendingVerificationPassword = "";

function isUserEmailVerified(userObj) {
  if (!userObj) return false;
  return Boolean(userObj.email_confirmed_at || userObj.confirmed_at || userObj.emailVerified);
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

function showPendingVerificationStage(email, password = "", customMsg = "") {
  pendingVerificationEmail = String(email || "").trim().toLowerCase();
  if (password) pendingVerificationPassword = password;

  const loginForm = document.getElementById("loginForm");
  const registerForm = document.getElementById("registerForm");
  if (loginForm) loginForm.style.display = "none";
  if (registerForm) registerForm.style.display = "none";

  const authNotice = document.getElementById("authNotice");
  let verifyBox = document.getElementById("otpVerificationBox");

  if (!verifyBox && authNotice && authNotice.parentElement) {
    verifyBox = document.createElement("div");
    verifyBox.id = "otpVerificationBox";
    verifyBox.style.cssText = "margin-top:10px; padding:12px; border:1px solid var(--border); border-radius:10px; background:var(--bg-card);";
    authNotice.parentElement.appendChild(verifyBox);
  }

  if (verifyBox) {
    verifyBox.style.display = "block";
    verifyBox.innerHTML = `
      <h4 style="margin:0 0 6px; font-size:0.86rem;">⏳ بانتظار التحقق من البريد الإلكتروني</h4>
      <p style="font-size:0.74rem; color:var(--text-muted); margin-bottom:8px;">
        تم إرسال رسالة التحقق إلى <strong>${escapeHtml(pendingVerificationEmail)}</strong> (تحقق أيضاً من مجلد Spam / Junk). أدخل رمز التحقق إن وصلك أو أعد الإرسال.
      </p>
      <div class="field" style="margin-bottom:8px;">
        <label>رمز التحقق (OTP)</label>
        <input type="text" id="otpCodeInput" inputmode="numeric" autocomplete="one-time-code" placeholder="أدخل رمز التحقق" />
      </div>
      <div style="display:flex; gap:6px; flex-wrap:wrap;">
        <button type="button" class="btn btn-success" onclick="confirmSignupOtpCode()">✅ تأكيد الرمز</button>
        <button type="button" class="btn btn-primary" onclick="checkEmailVerificationStatus()">🔄 تحققت من الرابط / تحديث الحالة</button>
        <button type="button" class="btn" onclick="resendSignupVerification()">✉️ إعادة إرسال الرمز</button>
      </div>
    `;
  }

  showNotice(
    "authNotice",
    "warn",
    customMsg || `الحساب بانتظار تأكيد البريد الإلكتروني (${pendingVerificationEmail}). لن يتم تفعيل الجلسة الكاملة قبل التحقق.`
  );
}

async function confirmSignupOtpCode() {
  const code = String(document.getElementById("otpCodeInput")?.value || "").trim();
  const email = pendingVerificationEmail;
  if (!email) {
    return showNotice("authNotice", "err", "لا يوجد بريد إلكتروني قيد التحقق حالياً.");
  }
  if (!code) {
    return showNotice("authNotice", "err", "من فضلك أدخل رمز التحقق أولاً.");
  }
  if (!supabaseClient?.auth?.verifyOtp) {
    return showNotice("authNotice", "err", "خدمة التحقق غير متاحة حالياً.");
  }

  try {
    let res = await supabaseClient.auth.verifyOtp({ email, token: code, type: "signup" });
    if (res.error) {
      res = await supabaseClient.auth.verifyOtp({ email, token: code, type: "email" });
    }
    if (res.error || !res.data?.user) {
      return showNotice("authNotice", "err", res.error?.message || "رمز التحقق غير صحيح أو منتهي الصلاحية.");
    }

    const u = res.data.user;
    state.user = {
      id: u.id,
      email: (u.email || email).toLowerCase(),
      full_name: u.user_metadata?.full_name || (u.email || email).split("@")[0],
      phone: u.user_metadata?.phone || "",
      major: u.user_metadata?.major || "",
      email_confirmed_at: u.email_confirmed_at || new Date().toISOString(),
      authVerified: true
    };
    pendingVerificationEmail = "";
    pendingVerificationPassword = "";
    persistState();
    updateAuthBar();
    refreshWelcomeText();
    closeModal("authModal");
    if (state.view === "dashboard") renderDashboard();
    showNotice("globalNotice", "ok", `تم تأكيد البريد الإلكتروني وتفعيل حسابك (${state.user.email}) بنجاح.`);
  } catch (err) {
    showNotice("authNotice", "err", err?.message || "تعذر التحقق من الرمز الآن.");
  }
}

async function checkEmailVerificationStatus() {
  const email = pendingVerificationEmail;
  const pw = pendingVerificationPassword;
  if (!email || !pw || !supabaseClient?.auth?.signInWithPassword) {
    return showNotice("authNotice", "warn", "بعد الضغط على رابط التأكيد في بريدك، أدخل بريدك وكلمة المرور في تبويب تسجيل الدخول.");
  }

  try {
    const { data, error } = await supabaseClient.auth.signInWithPassword({ email, password: pw });
    if (error || !data?.user) {
      return showNotice("authNotice", "err", "لم يتم تأكيد البريد بعد أو البيانات غير مطابقة.");
    }
    if (!isUserEmailVerified(data.user)) {
      return showNotice("authNotice", "warn", "البريد الإلكتروني لم يُؤكَّد بعد. افتح رسالة التحقق أولاً ثم أعد المحاولة.");
    }

    state.user = {
      id: data.user.id,
      email: (data.user.email || email).toLowerCase(),
      full_name: data.user.user_metadata?.full_name || email.split("@")[0],
      phone: data.user.user_metadata?.phone || "",
      major: data.user.user_metadata?.major || "",
      email_confirmed_at: data.user.email_confirmed_at,
      authVerified: true
    };
    pendingVerificationEmail = "";
    pendingVerificationPassword = "";
    persistState();
    updateAuthBar();
    refreshWelcomeText();
    closeModal("authModal");
    if (state.view === "dashboard") renderDashboard();
    showNotice("globalNotice", "ok", `تم تأكيد الحساب وتسجيل الدخول بنجاح (${state.user.email}).`);
  } catch (err) {
    showNotice("authNotice", "err", err?.message || "تعذر التحقق من حالة البريد الآن.");
  }
}

async function resendSignupVerification() {
  const email = pendingVerificationEmail;
  if (!email) {
    return showNotice("authNotice", "err", "لا يوجد بريد إلكتروني لإعادة الإرسال.");
  }
  if (!supabaseClient?.auth?.resend) {
    return showNotice("authNotice", "err", "إعادة الإرسال غير مدعومة في النسخة الحالية.");
  }

  try {
    const { error } = await supabaseClient.auth.resend({ type: "signup", email });
    if (error) {
      return showNotice("authNotice", "err", error.message || "تعذر إعادة إرسال رسالة التحقق.");
    }
    showNotice("authNotice", "ok", `تمت إعادة إرسال رسالة التحقق إلى ${email}. راجع الـ Inbox والـ Spam.`);
  } catch (err) {
    showNotice("authNotice", "err", err?.message || "حدث خطأ أثناء إعادة الإرسال.");
  }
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
      return showNotice("authNotice", "err", "البريد الإلكتروني أو كلمة المرور غير صحيحة.");
    }

    const u = data.user;
    if (!isUserEmailVerified(u)) {
      await supabaseClient.auth.signOut().catch(() => {});
      state.user = null;
      localStorage.removeItem("codexia_active_user");
      updateAuthBar();
      return showPendingVerificationStage(
        rawEmail,
        pw,
        "هذا الحساب لم يؤكد بريده الإلكتروني بعد؛ لا يمكن اعتباره حساباً مفعّلاً قبل التحقق."
      );
    }

    state.user = {
      id: u.id,
      email: (u.email || rawEmail).toLowerCase(),
      full_name: u.user_metadata?.full_name || rawEmail.split("@")[0],
      phone: u.user_metadata?.phone || "",
      major: u.user_metadata?.major || "",
      email_confirmed_at: u.email_confirmed_at,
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
    const hasActiveSession = Boolean(data?.session);

    if (!createdUser || !hasActiveSession || !isUserEmailVerified(createdUser)) {
      if (hasActiveSession) {
        await supabaseClient.auth.signOut().catch(() => {});
      }
      state.user = null;
      localStorage.removeItem("codexia_active_user");
      updateAuthBar();
      return showPendingVerificationStage(
        regEmail,
        p1,
        `تم إنشاء طلب الحساب لـ (${regEmail}) وهو الآن في مرحلة "بانتظار التحقق من البريد".`
      );
    }

    state.user = {
      id: createdUser.id,
      email: (createdUser.email || regEmail).toLowerCase(),
      full_name: resolvedName,
      phone: regPhone,
      major: regMajor,
      email_confirmed_at: createdUser.email_confirmed_at,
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
  const verifiedUser = Boolean(state.user && state.user.email && isUserEmailVerified(state.user));
  if (document.getElementById("guestActions")) document.getElementById("guestActions").style.display = verifiedUser ? "none" : "flex";
  if (document.getElementById("authActions")) document.getElementById("authActions").style.display = verifiedUser ? "flex" : "none";
  if (verifiedUser && document.getElementById("headerUserName")) {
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
    policy: { tag: "المحتوى والاسترجاع", title: "سياسة الوصول والاسترجاع", items: ["1. المسارات المجانية متاحة للجميع فوراً، والكورسات المدفوعة تُفعّل بعد مراجعة وتأكيد الدفع اليدوي عبر واتساب.", "2. يمكن طلب استرجاع خلال 14 يوماً إذا لم يتم استهلاك أكثر من 20% من محتوى الكورس."] }
  };
  const d = docs[type] || docs.terms;
  document.getElementById("legalModalTag").textContent = d.tag;
  document.getElementById("legalModalTitle").textContent = d.title;
  document.getElementById("legalModalBody").innerHTML = d.items.map((p) => `<p>${p}</p>`).join("");
  document.getElementById("legalModal").classList.add("open");
}

const TOUR_STEPS = [
  { title: "1. تقسيم واضح للمنصة", desc: "تنقّل بسهولة بين الرئيسية، المسارات والكورسات، لوحة الطالب، معمل الأكواد، والدعم الفني." },
  { title: "2. لوحة الطالب المتكاملة", desc: "تابع نسبة إنجازك، كورساتك المسجلة، فواتيرك، واختباراتك من مكان واحد." },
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
    state.enrolledIds = state.enrolledIds.filter((cid) => {
      const pricing = getEffectiveCoursePricing(cid);
      if (!pricing.isPaid) return true;
      return Array.isArray(state.paidUnlockedIds) && state.paidUnlockedIds.includes(cid);
    });
  }
  renderHomeDivisions();
  renderCoursesCatalog();
  renderHudAndBadges();
  updateMetrics();
  updateAuthBar();
  updateOwnerHeaderState();
  refreshWelcomeText();
  if (state.view === "dashboard") renderDashboard();
  if (state.view === "aux-lab") renderAuxToolView();
  if (state.view === "owner") renderOwnerGate();
}

document.addEventListener("copy", (e) => {
  if (e.target && e.target.closest && e.target.closest("#instantQuizSection")) {
    handleExamCopyBlocked(e);
  }
}, true);

document.addEventListener("keydown", (e) => {
  const targetInExam = e.target && e.target.closest && e.target.closest("#instantQuizSection");
  if (targetInExam && (e.ctrlKey || e.metaKey) && ["c", "x", "a", "u", "s"].includes(String(e.key).toLowerCase())) {
    handleExamCopyBlocked(e);
  }
}, true);

document.addEventListener("visibilitychange", () => {
  if (document.hidden && examActiveInSession) {
    cancelExamForLeavingPage("تبديل التبويب أو الخروج من صفحة الامتحان");
  }
});

window.addEventListener("blur", () => {
  if (!examActiveInSession) return;
  clearTimeout(examBlurGraceTimer);
  examBlurGraceTimer = setTimeout(() => {
    if (examActiveInSession && (document.hidden || (document.hasFocus && !document.hasFocus()))) {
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
  if (typeof renderFileTabs === "function") renderFileTabs();
  if (typeof selectChallenge === "function") selectChallenge("sum");
  setLanguage(state.lang);
  if (typeof loadPreset === "function") loadPreset("pcSim");
  if (typeof loadSharedProjectFromHash === "function") loadSharedProjectFromHash();
  renderAll();
  if (!localStorage.getItem("codexia_welcome_seen_v1")) {
    openKickoffIntro();
  }
  if (typeof hydrateCloudStateOnStartup === "function") {
    hydrateCloudStateOnStartup().then(() => {
      try {
        localStorage.setItem("codexia_enrolled_ids", JSON.stringify(state.enrolledIds || []));
        localStorage.setItem("codexia_completed_lessons", JSON.stringify(state.completedLessonIds || []));
        localStorage.setItem("codexia_lesson_watch_v1", JSON.stringify(state.lessonWatchProgress || {}));
      } catch {}
      scheduleRenderAll(100);
    });
  }
})();