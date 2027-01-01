(function () {
  const KEYS = {
    certs: "codexia_certs_v1",
    weakness: "codexia_weakness_attempts_v1",
    srs: "codexia_srs_items_v1",
    capstones: "codexia_capstone_submissions_v1",
    forks: "codexia_studio_forks_v1",
    forkTree: "codexia_fork_tree_v1",
    gates: "codexia_lesson_challenges_v1",
    referrals: "codexia_referrals_state_v1",
    refLedger: "codexia_referral_ledger_v1",
    tickets: "codexia_support_tickets_v1",
    readTickets: "codexia_read_tickets_v1"
  };

  const read = (k, fb) => {
    try {
      const v = JSON.parse(localStorage.getItem(k) || "null");
      return v ?? fb;
    } catch {
      return fb;
    }
  };
  const write = (k, v) => {
    try {
      localStorage.setItem(k, JSON.stringify(v));
    } catch {}
  };
  const esc = (s) =>
    String(s ?? "").replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));

  const ownerKey = () => (typeof getInvoiceOwnerKey === "function" ? getInvoiceOwnerKey() : localStorage.getItem("codexia_user_email") || "guest");

  const toast = (msg, type = "info") => {
    if (window.CodexiaNotifications?.showInAppToast) return CodexiaNotifications.showInAppToast(msg, type);
    if (typeof showNotice === "function") showNotice("globalNotice", type === "warn" ? "warn" : "ok", msg);
  };

  async function tryCloudUpsert(table, row, conflict) {
    if (!table || typeof supabaseClient === "undefined" || !supabaseClient) return { synced: false };
    try {
      const { error } = await supabaseClient.from(table).upsert(row, conflict ? { onConflict: conflict } : undefined);
      return { synced: !error, error: error?.message || "" };
    } catch (e) {
      return { synced: false, error: String(e?.message || e) };
    }
  }

  // 1) Certificates (PNG + Printable PDF + LinkedIn + Verify)
  const Certs = {
    list: () => (Array.isArray(read(KEYS.certs, [])) ? read(KEYS.certs, []) : []),
    verify: (code) => {
      const c = String(code || "").trim().toUpperCase();
      return Certs.list().find((x) => String(x.verify_code).toUpperCase() === c) || null;
    },
    verifyUrl: (code) => `${location.origin}${location.pathname}?verify=${encodeURIComponent(code)}`,
    linkedinUrl: (code) => `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(Certs.verifyUrl(code))}`,
    async issue({ trackId = "track", trackTitle = "Codexia Track", scorePercent = 90, studentName = "" }) {
      if (Number(scorePercent) < 70) return { ok: false, message: "الحد الأدنى للشهادة 70%." };
      const code = `CX-${new Date().getFullYear()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}-${Date.now().toString().slice(-4)}`;
      const cert = {
        id: "cert_" + Date.now(),
        verify_code: code,
        owner_key: ownerKey(),
        student_name: studentName || state?.user?.full_name || state?.user?.email || "طالب Codexia",
        track_id: trackId,
        track_title: trackTitle,
        score_percent: Number(scorePercent),
        issued_at: new Date().toISOString(),
        status: "Issued"
      };
      write(KEYS.certs, [cert, ...Certs.list()]);
      const cloud = await tryCloudUpsert(window.PLATFORM_CONFIG?.certificatesTable, cert, "verify_code");
      return { ok: true, cert, synced: cloud.synced };
    },
    openPdfPrint(cert) {
      const w = window.open("", "_blank", "width=960,height=680");
      if (!w) return;
      w.document.write(`<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><title>${esc(cert.verify_code)}</title>
      <style>body{font-family:Cairo,sans-serif;background:#0b1220;color:#f8fafc;display:grid;place-items:center;min-height:100vh;margin:0}
      .card{width:820px;border:4px solid #38bdf8;border-radius:20px;padding:42px;text-align:center;background:#0f172a}
      .code{color:#34d399;font-family:monospace;font-size:1.1rem;margin-top:18px}@media print{body{background:#fff}.card{border-color:#0f172a}}</style></head>
      <body><div class="card"><div>CODEXIA VERIFIED CERTIFICATE</div><h1 style="font-size:2.2rem;margin:16px 0">${esc(cert.student_name)}</h1>
      <p style="font-size:1.2rem;color:#cbd5e1">أتم بنجاح: <strong>${esc(cert.track_title)}</strong> — الدرجة: ${esc(cert.score_percent)}%</p>
      <div class="code">Verification ID: ${esc(cert.verify_code)}</div><div style="font-size:.85rem;color:#94a3b8;margin-top:6px">${esc(Certs.verifyUrl(cert.verify_code))}</div>
      <button onclick="window.print()" style="margin-top:24px;padding:10px 22px;border-radius:10px;border:0;background:#38bdf8;color:#020617;font-weight:800;cursor:pointer">طباعة / حفظ PDF</button></div></body></html>`);
      w.document.close();
    }
  };

  // 2) Smart Paywall Preview
  const Paywall = {
    openPreview(courseId) {
      const meta = typeof resolveCourseCheckoutMeta === "function" ? resolveCourseCheckoutMeta(courseId) : { courseId: String(courseId), title: "كورس Codexia", formattedAmount: "مدفوع" };
      const body = document.getElementById("courseModalBody");
      const modal = document.getElementById("courseModal");
      if (!body || !modal) return;
      const ref = Referrals.getMyCode();
      const discountNote = ref.discountPercent > 0 ? ` (خصم إحالة ${ref.discountPercent}% مفعّل)` : "";
      body.innerHTML = `<button type="button" class="btn" style="position:absolute;top:10px;inset-inline-end:10px" onclick="closeModal('courseModal')">✕</button>
        <span class="badge en-badge">👀 معاينة ذكية قبل الدفع</span>
        <h3 style="margin:8px 0 4px">${esc(meta.title)}</h3>
        <div style="padding:10px;border:1px solid var(--border);border-radius:10px;background:var(--bg-card);margin:8px 0;font-size:.78rem">
          <strong>الدرس الأول المفتوح:</strong> شرح الخريطة العامة + مثال عملي تطبيقي.
        </div>
        <div style="padding:10px;border:1px solid var(--border);border-radius:10px;background:var(--bg-card);margin:8px 0;font-size:.78rem">
          <strong>عينة امتحان:</strong> ما الفرق الجوهري بين التنفيذ الفعلي في المتصفح والمحاكاة؟
        </div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px">
          <button type="button" class="btn btn-success" onclick="closeModal('courseModal');requestPaidCourseViaWhatsapp('${esc(meta.courseId)}')">متابعة التفعيل (${esc(meta.formattedAmount)}${esc(discountNote)})</button>
          <button type="button" class="btn" onclick="closeModal('courseModal')">إغلاق</button>
        </div>`;
      modal.classList.add("open");
    }
  };

  // 3) Question Bank & Top 3 Weak Areas
  const CATS = { concept: "مفهوم", code: "كود", term: "مصطلح" };
  const WeakBank = {
    record(id, category, isCorrect) {
      const cat = CATS[category] ? category : "concept";
      const list = read(KEYS.weakness, []);
      list.unshift({ id, category: cat, isCorrect: Boolean(isCorrect), at: new Date().toISOString() });
      write(KEYS.weakness, list.slice(0, 500));
    },
    top3() {
      const map = {};
      read(KEYS.weakness, []).forEach((a) => {
        map[a.category] ??= { category: a.category, wrong: 0, total: 0 };
        map[a.category].total++;
        if (!a.isCorrect) map[a.category].wrong++;
      });
      return Object.values(map)
        .filter((x) => x.wrong > 0)
        .sort((a, b) => b.wrong / b.total - a.wrong / a.total || b.wrong - a.wrong)
        .slice(0, 3)
        .map((x) => ({ ...x, label: CATS[x.category], errorRate: Math.round((x.wrong / x.total) * 100) }));
    }
  };

  // 4) SRS (1d / 3d / 7d + TTS)
  const SRS = {
    days: [1, 3, 7],
    list: () => (Array.isArray(read(KEYS.srs, [])) ? read(KEYS.srs, []) : []),
    due: () => SRS.list().filter((i) => Number(i.nextReviewAt || 0) <= Date.now()),
    add({ term, meaning, example }) {
      const item = { id: "srs_" + Date.now(), term, meaning, example: example || "", stage: 0, nextReviewAt: Date.now() + 86400000 };
      write(KEYS.srs, [item, ...SRS.list()]);
      return item;
    },
    review(id, ok) {
      const now = Date.now();
      write(KEYS.srs, SRS.list().map((it) => {
        if (it.id !== id) return it;
        const stage = ok ? Math.min((it.stage || 0) + 1, SRS.days.length - 1) : 0;
        return { ...it, stage, nextReviewAt: now + SRS.days[stage] * 86400000 };
      }));
    },
    speak(text) {
      if (!("speechSynthesis" in window)) return false;
      const u = new SpeechSynthesisUtterance(String(text || ""));
      u.lang = "en-US";
      speechSynthesis.cancel();
      speechSynthesis.speak(u);
      return true;
    }
  };

  // 5) Capstones
  const Capstones = {
    list: () => (Array.isArray(read(KEYS.capstones, [])) ? read(KEYS.capstones, []) : []),
    async submit({ trackId = "coding-learn", title, repoUrl = "", demoUrl = "", notes = "", rubric = [] }) {
      const row = {
        id: "cap_" + Date.now(),
        owner_key: ownerKey(),
        student_name: state?.user?.email || ownerKey(),
        student_email: state?.user?.email || "",
        track_id: trackId,
        title,
        repo_url: repoUrl,
        demo_url: demoUrl,
        notes,
        rubric_checks: rubric,
        status: "Pending",
        feedback: "",
        submitted_at: new Date().toISOString()
      };
      write(KEYS.capstones, [row, ...Capstones.list()]);
      const cloud = await tryCloudUpsert(window.PLATFORM_CONFIG?.capstonesTable, row, "id");
      return { ok: true, row, synced: cloud.synced };
    }
  };

  // 6, 7, 8) Studio Runtime Notice + Fork Tree + Lesson Challenge Gate
  const Studio = {
    runtimeNote(lang) {
      const l = String(lang || "javascript").toLowerCase();
      if (["javascript", "js", "html", "python"].includes(l)) return { simulated: false, label: `تشغيل مباشر (${l.toUpperCase()})` };
      return { simulated: true, label: `محاكٍ تعليمي لـ ${l.toUpperCase()} — لا يدعم كل المكتبات أو الخوارزميات الثقيلة.` };
    },
    forks: () => (Array.isArray(read(KEYS.forks, [])) ? read(KEYS.forks, []) : []),
    forkTree: () => (Array.isArray(read(KEYS.forkTree, [])) ? read(KEYS.forkTree, []) : []),
    fork({ title, code, parentId = "root", author = "student" }) {
      const entry = { id: "fork_" + Date.now(), title: title || "Snippet Fork", code: String(code || ""), parentId, author, at: new Date().toISOString() };
      write(KEYS.forks, [entry, ...Studio.forks()].slice(0, 100));
      write(KEYS.forkTree, [{ id: entry.id, parentId, title: entry.title, author, at: entry.at }, ...Studio.forkTree()].slice(0, 200));
      return entry;
    },
    passLessonGate(lessonId, required = "") {
      const code = document.getElementById("codeEditor")?.value || "";
      if (required && !code.includes(required)) return { ok: false, message: `المطلوب في الكود: ${required}` };
      const g = read(KEYS.gates, {});
      g[String(lessonId)] = { passed: true, at: new Date().toISOString() };
      write(KEYS.gates, g);
      return { ok: true };
    }
  };

  // 9) Referrals + Checkout Discount Ledger
  const Referrals = {
    getMyCode() {
      const k = ownerKey();
      const s = read(KEYS.referrals, {});
      if (!s[k]) {
        s[k] = { code: "CX-" + Math.random().toString(36).slice(2, 7).toUpperCase(), appliedCode: "", bonusXp: 0, discountPercent: 0 };
        write(KEYS.referrals, s);
      }
      return s[k];
    },
    async apply(code) {
      const clean = String(code || "").trim().toUpperCase();
      if (!clean) return { ok: false, message: "أدخل كود إحالة صحيح." };
      const k = ownerKey();
      const s = read(KEYS.referrals, {});
      const mine = Referrals.getMyCode();
      if (clean === mine.code) return { ok: false, message: "لا يمكن استخدام كودك الخاص." };
      mine.appliedCode = clean;
      mine.bonusXp = (mine.bonusXp || 0) + 150;
      mine.discountPercent = Math.max(mine.discountPercent || 0, 15);
      s[k] = mine;
      write(KEYS.referrals, s);
      const cloud = await tryCloudUpsert(window.PLATFORM_CONFIG?.referralsTable, { id: "ref_" + Date.now(), referral_code: clean, referrer_owner_key: clean, referred_owner_key: k, reward_status: "Applied" }, "referral_code");
      return { ok: true, state: mine, synced: cloud.synced };
    },
    recordDiscountUsage(courseId) {
      const ref = Referrals.getMyCode();
      if (!ref.discountPercent) return null;
      const entry = { courseId: String(courseId), code: ref.appliedCode, discountPercent: ref.discountPercent, at: new Date().toISOString() };
      write(KEYS.refLedger, [entry, ...read(KEYS.refLedger, [])].slice(0, 100));
      return entry;
    }
  };

  // 10) Public Portfolio
  const Portfolio = {
    renderInto(targetId) {
      const el = document.getElementById(targetId);
      if (!el) return;
      const forks = Studio.forks();
      const certs = Certs.list();
      const solved = Object.keys(read(KEYS.gates, {})).filter((k) => read(KEYS.gates, {})[k]?.passed);
      el.innerHTML = `<div class="cards-grid">
        <div class="course-card"><span class="badge pc-badge">Studio</span><h3>المشاريع والنسخ (${forks.length})</h3>${forks.slice(0, 4).map((f) => `<div style="font-size:.75rem">• ${esc(f.title)}</div>`).join("") || `<div style="font-size:.75rem;color:var(--text-muted)">لا توجد نسخ بعد</div>`}</div>
        <div class="course-card"><span class="badge en-badge">Certificates</span><h3>الشهادات (${certs.length})</h3>${certs.slice(0, 4).map((c) => `<div style="font-size:.75rem">• ${esc(c.track_title)} (${esc(c.verify_code)})</div>`).join("") || `<div style="font-size:.75rem;color:var(--text-muted)">لا توجد شهادات بعد</div>`}</div>
        <div class="course-card"><span class="badge ai-badge">Challenges</span><h3>التحديات المحلولة (${solved.length})</h3>${solved.slice(0, 5).map((id) => `<div style="font-size:.75rem">• تحدي الدرس ${esc(id)}</div>`).join("") || `<div style="font-size:.75rem;color:var(--text-muted)">لا توجد تحديات محلولة بعد</div>`}</div>
      </div>`;
    }
  };

  // 11) Retention (Streak + Support Unread/Read)
  const Retention = {
    unreadTickets: () => {
      const readSet = new Set(read(KEYS.readTickets, []).map(String));
      return read(KEYS.tickets, []).filter((t) => t?.reply && !readSet.has(String(t.id)));
    },
    markTicketsRead(ids = []) {
      const set = new Set(read(KEYS.readTickets, []).map(String));
      ids.forEach((id) => set.add(String(id)));
      write(KEYS.readTickets, Array.from(set));
    },
    runChecks() {
      const hud = read(window.STORAGE_KEYS?.hud || "codexia_hud_stats_v1", {});
      const today = new Date().toISOString().slice(0, 10);
      if (hud.lastStreakClaim !== today) toast("تذكير: أكمل درساً أو مراجعة SRS اليوم للحفاظ على الـ Streak.", "warn");
      const unread = Retention.unreadTickets();
      if (unread.length) toast(`لديك ${unread.length} رد جديد على تذاكر الدعم.`, "info");
    }
  };

  // Hooks into app/studio helpers
  function installHooks() {
    if (typeof window.gradeInstantQuiz === "function" && !window.gradeInstantQuiz._cx100) {
      const orig = window.gradeInstantQuiz;
      window.gradeInstantQuiz = function (...a) {
        const r = orig.apply(this, a);
        const topic = document.getElementById("instantQuizTopicSelect")?.value || "concept";
        const cat = topic.includes("coding") ? "code" : topic.includes("english") ? "term" : "concept";
        const pct = parseFloat(document.getElementById("lastQuizScoreBadge")?.textContent || "");
        if (!Number.isNaN(pct)) WeakBank.record("quiz_" + topic, cat, pct >= 70);
        return r;
      };
      window.gradeInstantQuiz._cx100 = true;
    }

    const checkoutFn = ["requestPaidCourseViaWhatsapp", "createCourseInvoice"].find((n) => typeof window[n] === "function");
    if (checkoutFn && !window[checkoutFn]._cx100) {
      const orig = window[checkoutFn];
      window[checkoutFn] = function (courseId, ...rest) {
        const applied = Referrals.recordDiscountUsage(courseId);
        if (applied) toast(`تم تسجيل خصم الإحالة (${applied.discountPercent}%) على الطلب.`, "info");
        return orig.apply(this, [courseId, ...rest]);
      };
      window[checkoutFn]._cx100 = true;
    }

    const lessonFn = ["completeLesson", "markLessonCompleted"].find((n) => typeof window[n] === "function");
    if (lessonFn && !window[lessonFn]._cx100) {
      const orig = window[lessonFn];
      window[lessonFn] = function (lessonId, ...rest) {
        const gates = read(KEYS.gates, {});
        if (lessonId && !gates[String(lessonId)]?.passed) {
          const ok = confirm("هذا الدرس مرتبط بتحدٍ عملي. هل تؤكد اجتياز التحدي قبل احتساب الإتمام؟");
          if (!ok) {
            toast("أكمل التحدي أولاً لاحتساب الدرس مكتملاً.", "warn");
            return;
          }
          Studio.passLessonGate(lessonId);
        }
        return orig.apply(this, [lessonId, ...rest]);
      };
      window[lessonFn]._cx100 = true;
    }
  }

  Object.assign(window, {
    CodexiaComplete: { Certs, Paywall, WeakBank, SRS, Capstones, Studio, Referrals, Portfolio, Retention },
    CodexiaCertificates: Certs,
    CodexiaPaywall: Paywall,
    CodexiaQuestionBank: WeakBank,
    CodexiaSRS: SRS,
    CodexiaCapstone: Capstones,
    CodexiaStudioUpgrade: Studio,
    CodexiaReferrals: Referrals,
    CodexiaPortfolio: Portfolio,
    CodexiaRetention: Retention
  });

  window.addEventListener("DOMContentLoaded", () => {
    installHooks();
    Retention.runChecks();
    const langSel = document.getElementById("languageSelect");
    const banner = document.getElementById("runtimeStatusBanner");
    if (langSel && banner) {
      const syncBanner = () => {
        const info = Studio.runtimeNote(langSel.value);
        banner.textContent = info.label;
        banner.style.display = "block";
      };
      langSel.addEventListener("change", syncBanner);
      syncBanner();
    }
    if (document.getElementById("cxPortfolioDetails")) Portfolio.renderInto("cxPortfolioDetails");
  });
})();
