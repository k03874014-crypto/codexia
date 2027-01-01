(function () {
  "use strict";

  const KEYS = {
    certs: "codexia_issued_certs_v1",
    challenges: "codexia_lesson_challenges_v1",
    forks: "codexia_sandbox_forks_v1",
    studioProjects: "codexia_studio_projects_v1",
    quizAnalytics: "codexia_quiz_analytics_v1",
    srs: "codexia_english_srs_v1",
    capstones: "codexia_capstone_submissions_v1",
    referrals: "codexia_referral_state_v1",
    tickets: "codexia_tickets_v1",
    seenTicketReplies: "codexia_seen_ticket_replies_v1",
    streakDismissed: "codexia_streak_alert_day_v1"
  };

  function readJson(key, fallback) {
    try {
      const raw = JSON.parse(localStorage.getItem(key) || "null");
      return raw ?? fallback;
    } catch {
      return fallback;
    }
  }

  function writeJson(key, val) {
    try {
      localStorage.setItem(key, JSON.stringify(val));
    } catch {}
  }

  function esc(v) {
    return String(v ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function notify(type, msg) {
    if (typeof window.showNotice === "function") {
      window.showNotice("globalNotice", type, msg);
    }
  }

  function getSupabase() {
    return window.supabaseClient || window.sb || null;
  }

  /* 1. Verification ID + PNG + PDF + LinkedIn + Supabase */
  const CodexiaCertificates = {
    async issue(payload) {
      const list = readJson(KEYS.certs, []);
      const code = payload.verify_code || `CDX-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
      const cert = {
        verify_code: code,
        student_name: payload.student_name || window.state?.user?.full_name || "طالب Codexia",
        student_email: payload.student_email || window.state?.user?.email || "",
        track_id: payload.track_id || "general",
        track_title: payload.track_title || "مسار Codexia",
        score_pct: Number(payload.score_pct ?? 100),
        issued_at: new Date().toISOString().slice(0, 10),
        verify_url: `${location.origin}${location.pathname.replace(/[^/]*$/, "")}verify.html?code=${encodeURIComponent(code)}`
      };
      list.unshift(cert);
      writeJson(KEYS.certs, list.slice(0, 100));

      const sb = getSupabase();
      if (sb) {
        await sb.from("codexia_certificates").upsert(cert, { onConflict: "verify_code" }).catch(() => {});
      }
      CodexiaPortfolio.publishPublicSnapshot().catch(() => {});
      return cert;
    },
    list() {
      const raw = readJson(KEYS.certs, []);
      return Array.isArray(raw) ? raw : [];
    },
    exportPng(cert) {
      const canvas = document.createElement("canvas");
      canvas.width = 1200;
      canvas.height = 760;
      const ctx = canvas.getContext("2d");
      const grad = ctx.createLinearGradient(0, 0, 1200, 760);
      grad.addColorStop(0, "#070d19");
      grad.addColorStop(1, "#1e3a8a");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 1200, 760);
      ctx.strokeStyle = "#38bdf8";
      ctx.lineWidth = 6;
      ctx.strokeRect(36, 36, 1128, 688);
      ctx.fillStyle = "#f8fafc";
      ctx.font = "bold 46px sans-serif";
      ctx.fillText("Codexia Verified Certificate", 90, 150);
      ctx.font = "bold 56px sans-serif";
      ctx.fillStyle = "#6ee7b7";
      ctx.fillText(cert.student_name, 90, 290);
      ctx.fillStyle = "#e2e8f0";
      ctx.font = "32px sans-serif";
      ctx.fillText(`Track: ${cert.track_title}  |  Score: ${cert.score_pct}%`, 90, 380);
      ctx.font = "26px monospace";
      ctx.fillStyle = "#93c5fd";
      ctx.fillText(`Verification ID: ${cert.verify_code}`, 90, 520);
      ctx.fillText(`Issued: ${cert.issued_at}`, 90, 570);
      const a = document.createElement("a");
      a.href = canvas.toDataURL("image/png");
      a.download = `codexia-cert-${cert.verify_code}.png`;
      a.click();
    },
    exportPdf(cert) {
      const win = window.open("", "_blank", "noopener,noreferrer,width=900,height=650");
      if (!win) return notify("warn", "اسمح بالنوافذ المنبثقة لتصدير الشهادة كـ PDF.");
      win.document.write(`<!DOCTYPE html><html lang="ar" dir="rtl"><head><meta charset="UTF-8"><title>Certificate ${esc(cert.verify_code)}</title>
      <style>body{font-family:Cairo,sans-serif;background:#f8fafc;padding:40px;display:grid;place-items:center}
      .card{width:100%;max-width:780px;background:#0f172a;color:#f8fafc;border:6px solid #38bdf8;border-radius:18px;padding:36px}
      .code{color:#93c5fd;font-family:monospace;margin-top:18px}.score{color:#6ee7b7;font-size:22px;font-weight:800}</style></head>
      <body><div class="card"><h1>شهادة إتمام معتمدة — Codexia</h1><h2>${esc(cert.student_name)}</h2>
      <p>أتم بنجاح: <strong>${esc(cert.track_title)}</strong></p><p class="score">النتيجة: ${esc(cert.score_pct)}%</p>
      <p class="code">Verification ID: ${esc(cert.verify_code)} | التاريخ: ${esc(cert.issued_at)}</p>
      <p style="font-size:13px;color:#cbd5e1">رابط التحقق: ${esc(cert.verify_url)}</p></div>
      <script>window.onload=()=>setTimeout(()=>window.print(),250)<\/script></body></html>`);
      win.document.close();
    },
    linkedinShareUrl(cert) {
      const text = `حصلت على شهادة ${cert.track_title} (${cert.score_pct}%) برقم تحقق ${cert.verify_code}`;
      return `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(cert.verify_url)}&summary=${encodeURIComponent(text)}`;
    }
  };

  /* 2. Smart Paywall Preview */
  const GRADUATED_BANK = [
    { id: "q1", level: 1, category: "مفهوم", q: "ما الفرق بين Stack و Queue؟", opts: ["LIFO مقابل FIFO", "متشابهان", "قاعدة بيانات", "بروتوكول"], ans: 0 },
    { id: "q2", level: 2, category: "كود", q: "ما ناتج [1,2,3].map(x => x * 2)؟", opts: ["[2,4,6]", "[1,2,3]", "6", "Error"], ans: 0 },
    { id: "q3", level: 2, category: "مصطلح", q: "ماذا يعني Idempotent في واجهات API؟", opts: ["تكرار الطلب يعطي نفس الأثر", "تشفير البيانات", "ضغط الصور", "إيقاف الخادم"], ans: 0 },
    { id: "q4", level: 3, category: "كود", q: "أي تعقيد زمني يناسب البحث الثنائي؟", opts: ["O(log n)", "O(n^2)", "O(n!)", "O(1) دائماً"], ans: 0 }
  ];

  const CodexiaPaywallPreview = {
    buildPreview(course) {
      const firstLesson = course?.lessons?.[0]?.title || "الدرس 1: مقدمة عملية";
      const bank = Array.isArray(course?.quiz_bank) ? course.quiz_bank : [];
      const picked = bank[0] || GRADUATED_BANK[0];
      return {
        firstLesson,
        noteExcerpt: course?.description_ar || course?.description_en || "مقتطف مذكرة تمهيدية.",
        sampleQuiz: { tag: picked.category || "مفهوم", q: picked.q }
      };
    }
  };

  /* 3. Graduated Question Bank + Weakness Analysis */
  const CodexiaQuestionBank = {
    getQuestions(maxLevel = 3) {
      return GRADUATED_BANK.filter((q) => q.level <= maxLevel);
    },
    recordAttempt(category, correct) {
      const cat = category || "مفهوم";
      const stats = readJson(KEYS.quizAnalytics, {
        مفهوم: { right: 0, wrong: 0 },
        كود: { right: 0, wrong: 0 },
        مصطلح: { right: 0, wrong: 0 }
      });
      const bucket = stats[cat] || { right: 0, wrong: 0 };
      if (correct) bucket.right += 1;
      else bucket.wrong += 1;
      stats[cat] = bucket;
      writeJson(KEYS.quizAnalytics, stats);
    },
    getWeakestThree() {
      const stats = readJson(KEYS.quizAnalytics, {});
      return Object.entries(stats)
        .map(([category, v]) => {
          const total = (v.right || 0) + (v.wrong || 0);
          const errorRate = total ? (v.wrong || 0) / total : 0;
          return { category, errorRate, total, wrong: v.wrong || 0 };
        })
        .sort((a, b) => b.errorRate - a.errorRate || b.wrong - a.wrong)
        .slice(0, 3);
    }
  };

  /* 4. Spaced Repetition (SRS) */
  const SRS_INTERVALS_DAYS = [1, 3, 7];
  const CodexiaEnglishSRS = {
    defaultCards: [
      { id: "en-1", term: "latency", example: "High API latency degrades user experience.", meaning: "زمن الاستجابة / الكمون" },
      { id: "en-2", term: "deployment", example: "Automated CI/CD speeds up deployment.", meaning: "نشر وإطلاق النظام" },
      { id: "en-3", term: "refactor", example: "We refactored the module for readability.", meaning: "إعادة هيكلة الكود" }
    ],
    getSchedule() {
      const map = readJson(KEYS.srs, {});
      const now = Date.now();
      return this.defaultCards.map((c) => {
        const entry = map[c.id] || { stage: 0, nextReviewAt: now };
        return { ...c, stage: entry.stage, due: now >= entry.nextReviewAt, nextReviewAt: entry.nextReviewAt };
      });
    },
    reviewCard(cardId, remembered) {
      const map = readJson(KEYS.srs, {});
      const cur = map[cardId] || { stage: 0, nextReviewAt: Date.now() };
      const nextStage = remembered ? Math.min(SRS_INTERVALS_DAYS.length - 1, cur.stage + 1) : 0;
      const days = SRS_INTERVALS_DAYS[nextStage];
      map[cardId] = { stage: nextStage, nextReviewAt: Date.now() + days * 86400000 };
      writeJson(KEYS.srs, map);
      return map[cardId];
    },
    speak(text) {
      if (!("speechSynthesis" in window)) return;
      const u = new SpeechSynthesisUtterance(text);
      u.lang = "en-US";
      speechSynthesis.cancel();
      speechSynthesis.speak(u);
    }
  };

  /* 5. Capstone Checkpoints + Owner Review + Supabase */
  const CodexiaCapstone = {
    rubric: ["وضوح البنية وتقسيم الملفات", "معالجة الحالات الحدية والأخطاء", "توثيق README وتشغيل المشروع"],
    async submit(trackId, submission) {
      const all = readJson(KEYS.capstones, {});
      const key = trackId || "general";
      const record = {
        trackId: key,
        githubUrl: (submission.githubUrl || "").trim(),
        studioProjectName: (submission.studioProjectName || "").trim(),
        notes: (submission.notes || "").trim(),
        status: "submitted_for_review",
        reviewedAt: "",
        submittedAt: new Date().toLocaleString()
      };
      all[key] = record;
      writeJson(KEYS.capstones, all);

      const sb = getSupabase();
      if (sb) {
        await sb.from("codexia_capstones").insert({
          student_email: window.state?.user?.email || null,
          student_name: window.state?.user?.full_name || "طالب Codexia",
          track_id: record.trackId,
          github_url: record.githubUrl || null,
          studio_project_name: record.studioProjectName || null,
          notes: record.notes || null,
          status: record.status
        }).catch(() => {});
      }
      return record;
    },
    async review(trackId, status) {
      const all = readJson(KEYS.capstones, {});
      const cur = all[trackId];
      if (!cur) return null;
      cur.status = status === "approved" ? "approved" : "rejected";
      cur.reviewedAt = new Date().toLocaleString();
      all[trackId] = cur;
      writeJson(KEYS.capstones, all);

      const sb = getSupabase();
      if (sb) {
        await sb.from("codexia_capstones").update({ status: cur.status }).eq("track_id", trackId).catch(() => {});
      }
      if (cur.status === "approved") {
        const cert = await CodexiaCertificates.issue({
          track_id: trackId,
          track_title: `Capstone: ${trackId}`,
          score_pct: 100
        });
        notify("ok", `تم اعتماد Capstone وإصدار الشهادة ${cert.verify_code}`);
      } else {
        notify("warn", `تم رفض تسليم Capstone لـ ${trackId} للمراجعة.`);
      }
      return cur;
    },
    list() {
      return Object.values(readJson(KEYS.capstones, {}));
    }
  };

  /* 6. Real vs Simulated Execution Disclosure */
  const RUNTIME_DISCLOSURES = {
    javascript: { mode: "real", label: "تشغيل حقيقي (Sandboxed JS)", note: "يُنفّذ داخل iframe معزول." },
    html: { mode: "real", label: "تشغيل حقيقي (Live DOM)", note: "يُعرض مباشرة داخل إطار معزول." },
    python: { mode: "real", label: "تشغيل حقيقي (Pyodide WASM)", note: "مفسر بايثون حقيقي في المتصفح." },
    cpp: { mode: "simulated", label: "محاكاة تعليمية سريعة (C++)", note: "ليست مترجم GCC كاملاً؛ الخوارزميات الثقيلة أو المكتبات الخارجية قد لا تعمل." },
    csharp: { mode: "simulated", label: "محاكاة تعليمية سريعة (C#)", note: "ليست بيئة .NET كاملة؛ مخصصة لمعاينة المخرجات السريعة." },
    dart: { mode: "simulated", label: "محاكاة تعليمية سريعة (Dart)", note: "ليست بيئة Flutter SDK كاملة." }
  };

  function renderRuntimeDisclosure(lang) {
    const info = RUNTIME_DISCLOSURES[lang] || RUNTIME_DISCLOSURES.javascript;
    const el = document.getElementById("runtimeDisclosureBox");
    if (!el) return;
    el.className = `notice show ${info.mode === "simulated" ? "warn" : "ok"}`;
    el.innerHTML = `<strong>${esc(info.label)}:</strong> ${esc(info.note)}`;
  }

  /* 7. Forkable Sandbox */
  const CodexiaForks = {
    fork(title, code, lang = "javascript", author = "shared") {
      const list = readJson(KEYS.forks, []);
      const item = {
        id: `fork_${Date.now()}`,
        title: title || "لقطة كود منسوخة",
        lang,
        author,
        code: String(code || ""),
        createdAt: new Date().toLocaleString()
      };
      list.unshift(item);
      writeJson(KEYS.forks, list.slice(0, 40));
      if (typeof window.switchView === "function") window.switchView("studio");
      const ed = document.getElementById("codeEditor");
      if (ed) {
        const langSel = document.getElementById("languageSelect");
        if (langSel && window.LANGUAGE_TEMPLATES?.[lang]) langSel.value = lang;
        ed.value = item.code;
        if (typeof window.syncEditorToActiveFile === "function") window.syncEditorToActiveFile();
        if (typeof window.runUserCode === "function") window.runUserCode();
      }
      notify("ok", `تم نسخ اللقطة "${item.title}" وتحميلها في Studio.`);
      return item;
    },
    list() {
      const raw = readJson(KEYS.forks, []);
      return Array.isArray(raw) ? raw : [];
    }
  };

  /* 8. Lesson-Linked Auto-Grading Gate + Default Core Validators */
  const CodexiaLessonGate = {
    keyFor(courseId, lessonId) {
      return `${courseId}::${lessonId}`;
    },
    registerChallenge(courseId, lessonId, validatorFn) {
      const registry = window.__codexiaChallengeValidators || (window.__codexiaChallengeValidators = {});
      registry[this.keyFor(courseId, lessonId)] = validatorFn;
    },
    async runChallenge(courseId, lessonId, userCode) {
      const key = this.keyFor(courseId, lessonId);
      const src = String(userCode || "").trim();
      const fn = window.__codexiaChallengeValidators?.[key];
      let passed = false;
      if (typeof fn === "function") {
        passed = Boolean(await fn(src));
      } else {
        const hasLogic = /(function\s+\w+|=>|return\b|console\.log|for\s*\(|if\s*\(|def\s+\w+|print\()/i.test(src);
        let syntaxOk = true;
        if (/function|=>|console\.log|for\s*\(|if\s*\(/.test(src)) {
          try { new Function(src); } catch { syntaxOk = false; }
        }
        passed = src.length >= 12 && hasLogic && syntaxOk;
      }
      const saved = readJson(KEYS.challenges, {});
      saved[key] = { passed, updatedAt: new Date().toISOString() };
      writeJson(KEYS.challenges, saved);
      return passed;
    },
    canComplete(courseId, lessonId) {
      const saved = readJson(KEYS.challenges, {});
      return Boolean(saved[this.keyFor(courseId, lessonId)]?.passed);
    }
  };

  function registerDefaultValidators() {
    CodexiaLessonGate.registerChallenge("coding-basics", "js-sum", (code) => {
      try {
        const fn = new Function(`${code}; return typeof sum === "function" ? sum(2, 3) : null;`);
        return fn() === 5;
      } catch {
        return false;
      }
    });
    CodexiaLessonGate.registerChallenge("coding-basics", "js-even", (code) => {
      try {
        const fn = new Function(`${code}; return typeof isEven === "function" ? (isEven(4) === true && isEven(5) === false) : false;`);
        return Boolean(fn());
      } catch {
        return false;
      }
    });
  }

  function injectLessonChallengeUi(courseId, lessonId) {
    const player = document.getElementById(`trackPlayer_${courseId}`);
    if (!player || document.getElementById(`lessonGate_${lessonId}`)) return;
    const alreadyPassed = CodexiaLessonGate.canComplete(courseId, lessonId);
    const wrap = document.createElement("div");
    wrap.id = `lessonGate_${lessonId}`;
    wrap.className = "course-card";
    wrap.style.marginTop = "8px";
    wrap.innerHTML = `
      <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px;">
        <strong style="font-size:0.78rem;">🧪 تحدي إتمام الدرس (Auto-Grading Gate)</strong>
        <span class="badge ${alreadyPassed ? "pc-badge" : "en-badge"}" id="lessonGateBadge_${lessonId}">${alreadyPassed ? "✓ مجتاز" : "مطلوب قبل الإتمام"}</span>
      </div>
      <textarea id="lessonGateCode_${lessonId}" rows="3" dir="ltr" placeholder="function solve(x){ return x * 2; } console.log(solve(3));" style="width:100%; font-family:monospace; font-size:0.74rem; padding:6px; border-radius:8px; margin-top:6px;"></textarea>
      <div style="display:flex; gap:6px; flex-wrap:wrap; margin-top:6px;">
        <button type="button" class="btn btn-primary" onclick="CodexiaFeatureHub.verifyLessonGate('${esc(courseId)}','${esc(lessonId)}')">✅ تحقق من التحدي</button>
        <button type="button" class="btn" onclick="CodexiaForks.fork('تحدي ${esc(lessonId)}', document.getElementById('lessonGateCode_${lessonId}')?.value || '', 'javascript')">🍴 افتح في Studio</button>
      </div>
      <div id="lessonGateMsg_${lessonId}" style="margin-top:5px; font-size:0.72rem;"></div>
    `;
    player.appendChild(wrap);
  }

  function patchLessonGateHooks() {
    if (typeof window.openTrackLessonPlayer === "function" && !window.openTrackLessonPlayer.__gatePatched) {
      const origOpen = window.openTrackLessonPlayer;
      window.openTrackLessonPlayer = function (courseId, lessonId) {
        const res = origOpen.apply(this, arguments);
        setTimeout(() => injectLessonChallengeUi(courseId, lessonId), 30);
        return res;
      };
      window.openTrackLessonPlayer.__gatePatched = true;
    }
    if (typeof window.refreshLessonCompletionEligibility === "function" && !window.refreshLessonCompletionEligibility.__gatePatched) {
      const origRefresh = window.refreshLessonCompletionEligibility;
      window.refreshLessonCompletionEligibility = function (lessonId, requiredSecs = 12, courseId = "") {
        const res = origRefresh.apply(this, arguments);
        const btn = document.getElementById("finishLessonAfterListenBtn");
        if (btn && courseId && !CodexiaLessonGate.canComplete(courseId, lessonId)) {
          btn.disabled = true;
          btn.textContent = "🔒 اجتز تحدي الدرس أولاً لإتمامه";
        }
        return res;
      };
      window.refreshLessonCompletionEligibility.__gatePatched = true;
    }
  }

  /* 9. Referral Codes + Supabase */
  const CodexiaReferrals = {
    getMyCode() {
      const st = readJson(KEYS.referrals, null);
      if (st?.code) return st.code;
      const code = `CDX-${(window.state?.user?.full_name || "HERO").replace(/\s+/g, "").slice(0, 5).toUpperCase()}-25`;
      writeJson(KEYS.referrals, { code, appliedCode: "", bonusXp: 0, discountPct: 0 });
      return code;
    },
    getState() {
      return readJson(KEYS.referrals, { code: this.getMyCode(), appliedCode: "", bonusXp: 0, discountPct: 0 });
    },
    async applyCode(code) {
      const clean = String(code || "").trim().toUpperCase();
      if (!clean || clean === this.getMyCode()) return { ok: false, msg: "أدخل كود دعوة صالحاً من صديق." };
      const st = this.getState();
      if (st.appliedCode) return { ok: false, msg: "تم تطبيق كود دعوة مسبقاً." };

      const sb = getSupabase();
      if (sb) {
        const email = window.state?.user?.email || `guest_${st.code}`;
        const { error } = await sb.from("codexia_referrals").insert({
          referrer_code: clean,
          referred_email: email,
          bonus_xp: 100,
          discount_pct: 15
        });
        if (error) return { ok: false, msg: "تعذر تسجيل الإحالة أو تم استخدامها مسبقاً." };
      }

      st.appliedCode = clean;
      st.bonusXp += 100;
      st.discountPct = 15;
      writeJson(KEYS.referrals, st);
      if (typeof window.getHudStats === "function" && typeof window.saveHudStats === "function") {
        const hud = window.getHudStats();
        hud.xp = (hud.xp || 0) + 100;
        window.saveHudStats(hud);
      }
      return { ok: true, msg: "تم تفعيل كود الدعوة (+100 XP وخصم 15%).", state: st };
    },
    discountedAmount(amount) {
      const st = this.getState();
      const pct = Number(st.discountPct || 0);
      return Number((Number(amount || 0) * (1 - pct / 100)).toFixed(2));
    }
  };

  /* 10. Public Portfolio Snapshot + Public Share URL */
  const CodexiaPortfolio = {
    getSlug() {
      const base = (window.state?.user?.email || CodexiaReferrals.getMyCode())
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
      return base || "codexia-hero";
    },
    getPublicUrl() {
      return `${location.origin}${location.pathname.replace(/[^/]*$/, "")}verify.html?portfolio=${encodeURIComponent(this.getSlug())}`;
    },
    getSnapshot() {
      return {
        slug: this.getSlug(),
        student_name: window.state?.user?.full_name || "طالب Codexia",
        studioProjects: readJson(KEYS.studioProjects, []),
        certs: CodexiaCertificates.list(),
        challengesSolved: Object.keys(readJson(KEYS.challenges, {})),
        forks: CodexiaForks.list()
      };
    },
    async publishPublicSnapshot() {
      const sb = getSupabase();
      if (!sb) return;
      const snap = this.getSnapshot();
      await sb.from("codexia_public_portfolios").upsert({
        slug: snap.slug,
        student_name: snap.student_name,
        headline: "Codexia Verified Builder",
        projects_json: snap.studioProjects,
        certs_json: snap.certs,
        challenges_json: snap.challengesSolved,
        updated_at: new Date().toISOString()
      }, { onConflict: "slug" }).catch(() => {});
    }
  };

  function buildExtrasHubHtml() {
    const ref = CodexiaReferrals.getState();
    const srsCards = CodexiaEnglishSRS.getSchedule();
    const forks = CodexiaForks.list();
    const studioProjects = readJson(KEYS.studioProjects, []);
    const certs = CodexiaCertificates.list();
    const capstones = CodexiaCapstone.list();
    const snap = CodexiaPortfolio.getSnapshot();
    const publicUrl = CodexiaPortfolio.getPublicUrl();

    return `
      <div style="margin-top:14px; display:grid; grid-template-columns:repeat(auto-fit,minmax(260px,1fr)); gap:10px;">
        <div class="course-card">
          <h3>🔁 مراجعة متباعدة (English SRS)</h3>
          ${srsCards.map((c) => `
            <div style="padding:6px 0; border-bottom:1px solid var(--border); font-size:0.74rem;">
              <strong>${esc(c.term)}</strong> — ${esc(c.meaning)}
              <div style="color:var(--text-muted); font-size:0.7rem;">${esc(c.example)}</div>
              <div style="display:flex; gap:4px; margin-top:4px; flex-wrap:wrap;">
                <button type="button" class="btn" style="padding:2px 6px; font-size:0.68rem;" onclick="CodexiaEnglishSRS.speak('${esc(c.term)}')">🔊 نطق</button>
                <button type="button" class="btn btn-success" style="padding:2px 6px; font-size:0.68rem;" onclick="CodexiaFeatureHub.reviewSrs('${c.id}', true)">أتقنتها</button>
                <button type="button" class="btn" style="padding:2px 6px; font-size:0.68rem;" onclick="CodexiaFeatureHub.reviewSrs('${c.id}', false)">أعدها</button>
              </div>
            </div>
          `).join("")}
        </div>

        <div class="course-card">
          <h3>🏁 تسليم مشروع Capstone</h3>
          <input id="capTrackInput" type="text" placeholder="اسم المسار (مثال: ai-learn)" style="margin-bottom:6px;" />
          <input id="capGithubInput" type="url" placeholder="رابط GitHub للمشروع" style="margin-bottom:6px;" />
          <input id="capStudioInput" type="text" value="${esc(studioProjects[0]?.name || "")}" placeholder="اسم مشروع Studio" style="margin-bottom:6px;" />
          <button type="button" class="btn btn-primary" onclick="CodexiaFeatureHub.submitCapstone()">تسليم للمراجعة</button>
          <div style="font-size:0.69rem; color:var(--text-muted); margin-top:6px;">المعايير: ${CodexiaCapstone.rubric.map(esc).join(" • ")}</div>
          ${capstones.length ? `<div style="margin-top:6px; font-size:0.72rem;">آخر تسليم: <strong>${esc(capstones[capstones.length - 1].trackId)}</strong> (${esc(capstones[capstones.length - 1].status)})</div>` : ""}
        </div>

        <div class="course-card">
          <h3>🎁 الإحالة والملف العام</h3>
          <div style="font-size:0.74rem; margin-bottom:6px;">كودك: <strong>${esc(ref.code)}</strong> • الخصم: <strong>${esc(ref.discountPct)}%</strong></div>
          <div style="display:flex; gap:5px;">
            <input id="refApplyInput" type="text" placeholder="أدخل كود صديق" />
            <button type="button" class="btn btn-success" onclick="CodexiaFeatureHub.applyReferral()">تفعيل</button>
          </div>
          <div style="margin-top:8px; font-size:0.72rem; display:flex; justify-content:space-between; align-items:center; gap:6px; flex-wrap:wrap;">
            <span>ملف عام: <code>${esc(snap.slug)}</code></span>
            <a class="btn" style="padding:2px 7px; font-size:0.68rem; text-decoration:none;" target="_blank" rel="noopener noreferrer" href="${esc(publicUrl)}">فتح الرابط العام</a>
          </div>
          <h4 style="margin-top:10px; font-size:0.78rem;">🍴 نسخ Sandbox (${forks.length})</h4>
          ${forks.slice(0, 3).map((f) => `<div style="font-size:0.72rem; display:flex; justify-content:space-between; gap:4px; margin-top:4px;"><span>${esc(f.title)}</span><button type="button" class="btn" style="padding:2px 6px; font-size:0.66rem;" onclick="CodexiaForks.fork('${esc(f.title)}', ${JSON.stringify(f.code).replace(/"/g, "&quot;")}, '${esc(f.lang)}')">انسخ وعدّل</button></div>`).join("") || `<span style="font-size:0.72rem; color:var(--text-muted);">لا توجد نسخ بعد.</span>`}
        </div>
      </div>
      ${certs.length ? `
        <div class="course-card" style="margin-top:10px;">
          <h3>🏅 شهاداتك الصادرة</h3>
          ${certs.slice(0, 5).map((c) => `
            <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px; padding:6px 0; border-bottom:1px solid var(--border); font-size:0.74rem;">
              <span><strong>${esc(c.track_title)}</strong> — ID: <code>${esc(c.verify_code)}</code> (${c.score_pct}%)</span>
              <div style="display:flex; gap:5px; flex-wrap:wrap;">
                <button type="button" class="btn" style="padding:3px 7px; font-size:0.68rem;" onclick='CodexiaCertificates.exportPng(${JSON.stringify(c)})'>PNG</button>
                <button type="button" class="btn" style="padding:3px 7px; font-size:0.68rem;" onclick='CodexiaCertificates.exportPdf(${JSON.stringify(c)})'>PDF</button>
                <a class="btn" style="padding:3px 7px; font-size:0.68rem; text-decoration:none;" target="_blank" rel="noopener noreferrer" href="./verify.html?code=${encodeURIComponent(c.verify_code)}">تحقق</a>
                <a class="btn btn-primary" style="padding:3px 7px; font-size:0.68rem; text-decoration:none;" target="_blank" rel="noopener noreferrer" href="${esc(CodexiaCertificates.linkedinShareUrl(c))}">LinkedIn</a>
              </div>
            </div>
          `).join("")}
        </div>
      ` : ""}
    `;
  }

  function renderWeaknessCardIntoDashboard() {
    const area = document.getElementById("dashContentArea");
    if (!area || document.getElementById("weaknessAnalysisBox")) return;
    const weak = CodexiaQuestionBank.getWeakestThree();
    const box = document.createElement("div");
    box.id = "weaknessAnalysisBox";
    box.className = "course-card";
    box.style.marginTop = "12px";
    box.innerHTML = `
      <h3>📉 أضعف 3 نقاط عندك حالياً</h3>
      <div style="display:flex; gap:6px; flex-wrap:wrap; margin-top:6px;">
        ${weak.map((w) => `<span class="badge en-badge">${esc(w.category)} • أخطاء: ${w.wrong}/${w.total}</span>`).join("")}
      </div>
    `;
    area.appendChild(box);
  }

  function renderOwnerCapstonesList() {
    const el = document.getElementById("ownerCapstonesList");
    if (!el) return;
    const list = CodexiaCapstone.list();
    el.innerHTML = list.length
      ? list.map((item) => `
          <div style="padding:7px 9px; border:1px solid var(--border); border-radius:8px; font-size:0.74rem; display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px;">
            <div>
              <strong>${esc(item.trackId)}</strong> — ${esc(item.githubUrl || item.studioProjectName || "بدون رابط")}
              <span class="badge" style="margin-inline-start:6px;">${esc(item.status)}</span>
            </div>
            <div style="display:flex; gap:4px;">
              <button type="button" class="btn btn-success" style="padding:2px 7px; font-size:0.68rem;" onclick="CodexiaFeatureHub.reviewCapstone('${esc(item.trackId)}','approved')">اعتماد</button>
              <button type="button" class="btn" style="padding:2px 7px; font-size:0.68rem;" onclick="CodexiaFeatureHub.reviewCapstone('${esc(item.trackId)}','rejected')">رفض</button>
            </div>
          </div>
        `).join("")
      : `<span style="font-size:0.74rem; color:var(--text-muted);">لا توجد تسليمات بعد.</span>`;
  }

  async function replyToSupportTicket(ticketKey, replyText) {
    const clean = String(replyText || "").trim();
    if (!clean) return;
    const tickets = readJson(KEYS.tickets, []);
    const target = tickets.find((t, i) => String(t?.id || t?.ticket_code || i) === String(ticketKey));
    if (target) {
      target.reply = clean;
      target.replied_at = new Date().toISOString();
      writeJson(KEYS.tickets, tickets);
    }
    const sb = getSupabase();
    if (sb && target?.ticket_code) {
      await sb.from("codexia_support_tickets")
        .update({ reply: clean, replied_at: target.replied_at })
        .eq("ticket_code", target.ticket_code)
        .catch(() => {});
    }
    notify("ok", "تم إرسال الرد على التذكرة وتسجيل وقت الرد.");
  }

  function patchHooks() {
    if (typeof window.loadPreset === "function" && !window.loadPreset.__patched) {
      const orig = window.loadPreset;
      window.loadPreset = function () {
        const res = orig.apply(this, arguments);
        renderRuntimeDisclosure(document.getElementById("languageSelect")?.value || "javascript");
        return res;
      };
      window.loadPreset.__patched = true;
    }

    if (typeof window.gradeInstantQuiz === "function" && !window.gradeInstantQuiz.__patched) {
      const orig = window.gradeInstantQuiz;
      window.gradeInstantQuiz = function () {
        const topic = document.getElementById("instantQuizTopicSelect")?.value || "ai_eng";
        const bank = window.INSTANT_QUIZ_BANKS?.[topic] || GRADUATED_BANK;
        bank.forEach((item, idx) => {
          const chosen = document.querySelector(`input[name="inst_q_${idx}"]:checked`);
          const val = chosen ? Number(chosen.value) : -1;
          const cat = item.category || (topic === "english_track" ? "مصطلح" : idx % 2 === 0 ? "مفهوم" : "كود");
          CodexiaQuestionBank.recordAttempt(cat, val === item.ans);
        });
        const res = orig.apply(this, arguments);
        const hist = typeof window.getInstantQuizHistory === "function" ? window.getInstantQuizHistory() : [];
        const latest = hist[0];
        if (latest && latest.pct >= 75) {
          CodexiaCertificates.issue({ track_title: latest.topicLabel, score_pct: latest.pct }).then((cert) => {
            notify("ok", `🎉 تم إصدار شهادة برقم تحقق ${cert.verify_code}`);
          });
        }
        return res;
      };
      window.gradeInstantQuiz.__patched = true;
    }

    if (typeof window.renderAuxToolView === "function" && !window.renderAuxToolView.__patched) {
      const orig = window.renderAuxToolView;
      window.renderAuxToolView = function () {
        const res = orig.apply(this, arguments);
        const box = document.getElementById("auxLabContent");
        if (box && window.state?.auxMode === "portfolio" && !box.querySelector("[data-extras-hub]")) {
          const wrap = document.createElement("div");
          wrap.setAttribute("data-extras-hub", "1");
          wrap.innerHTML = buildExtrasHubHtml();
          box.appendChild(wrap);
        }
        return res;
      };
      window.renderAuxToolView.__patched = true;
    }

    if (typeof window.renderDashboard === "function" && !window.renderDashboard.__patched) {
      const orig = window.renderDashboard;
      window.renderDashboard = function () {
        const res = orig.apply(this, arguments);
        renderWeaknessCardIntoDashboard();
        return res;
      };
      window.renderDashboard.__patched = true;
    }

    if (typeof window.getEffectiveCoursePricing === "function" && !window.getEffectiveCoursePricing.__patched) {
      const orig = window.getEffectiveCoursePricing;
      window.getEffectiveCoursePricing = function () {
        const p = orig.apply(this, arguments);
        if (!p || !p.isPaid) return p;
        return Object.assign({}, p, { originalAmount: p.amount, amount: CodexiaReferrals.discountedAmount(p.amount) });
      };
      window.getEffectiveCoursePricing.__patched = true;
    }

    patchLessonGateHooks();

    const refreshBtn = document.getElementById("btnRefreshOwnerCapstones");
    if (refreshBtn && !refreshBtn.__bound) {
      refreshBtn.addEventListener("click", renderOwnerCapstonesList);
      refreshBtn.__bound = true;
    }
    renderOwnerCapstonesList();
  }

  async function initSmartNotifications() {
    const today = new Date().toISOString().slice(0, 10);
    const hour = new Date().getHours();
    const hud = typeof window.getHudStats === "function" ? window.getHudStats() : null;
    if (hud && hud.lastStreakClaim !== today && hour >= 18 && readJson(KEYS.streakDismissed, "") !== today) {
      notify("warn", "⏳ تذكير سريع: لم تسجل حضور اليوم بعد للحفاظ على سلسلة التعلم (Streak).");
      writeJson(KEYS.streakDismissed, today);
    }

    const sb = getSupabase();
    let tickets = readJson(KEYS.tickets, []);
    if (sb && window.state?.user?.email) {
      const { data } = await sb.from("codexia_support_tickets").select("*").eq("sender_email", window.state.user.email).catch(() => ({}));
      if (Array.isArray(data) && data.length) {
        tickets = data;
        writeJson(KEYS.tickets, tickets);
      }
    }
    const seen = readJson(KEYS.seenTicketReplies, []);
    const newReplies = tickets.filter((t, i) => t && t.reply && !seen.includes(t.id || t.ticket_code || i));
    if (newReplies.length) {
      notify("ok", `📩 يوجد ${newReplies.length} رد جديد على تذاكر الدعم الفني.`);
      writeJson(KEYS.seenTicketReplies, seen.concat(newReplies.map((t, i) => t.id || t.ticket_code || i)));
    }
  }

  const CodexiaFeatureHub = {
    reviewSrs(cardId, ok) {
      CodexiaEnglishSRS.reviewCard(cardId, ok);
      if (typeof window.renderAuxToolView === "function") window.renderAuxToolView();
      notify("ok", ok ? "تمت جدولة المراجعة المتباعدة التالية." : "أعدنا الكارت للمراجعة القريبة.");
    },
    async submitCapstone() {
      const trackId = document.getElementById("capTrackInput")?.value || "general";
      const githubUrl = document.getElementById("capGithubInput")?.value || "";
      const studioProjectName = document.getElementById("capStudioInput")?.value || "";
      await CodexiaCapstone.submit(trackId, { githubUrl, studioProjectName });
      renderOwnerCapstonesList();
      if (typeof window.renderAuxToolView === "function") window.renderAuxToolView();
      notify("ok", "تم تسجيل مشروع Capstone للمراجعة.");
    },
    async reviewCapstone(trackId, status) {
      await CodexiaCapstone.review(trackId, status);
      renderOwnerCapstonesList();
      if (typeof window.renderAuxToolView === "function") window.renderAuxToolView();
    },
    replyToSupportTicket,
    async applyReferral() {
      const code = document.getElementById("refApplyInput")?.value || "";
      const r = await CodexiaReferrals.applyCode(code);
      notify(r.ok ? "ok" : "warn", r.msg);
      if (r.ok && typeof window.renderAuxToolView === "function") window.renderAuxToolView();
    },
    async verifyLessonGate(courseId, lessonId) {
      const code = document.getElementById(`lessonGateCode_${lessonId}`)?.value || "";
      const passed = await CodexiaLessonGate.runChallenge(courseId, lessonId, code);
      const badge = document.getElementById(`lessonGateBadge_${lessonId}`);
      const msg = document.getElementById(`lessonGateMsg_${lessonId}`);
      if (passed) {
        if (badge) { badge.className = "badge pc-badge"; badge.textContent = "✓ مجتاز"; }
        if (msg) msg.innerHTML = `<span style="color:#6ee7b7;">🎉 تم اجتياز التحدي! يمكنك الآن إتمام الدرس.</span>`;
        if (typeof window.refreshLessonCompletionEligibility === "function") {
          window.refreshLessonCompletionEligibility(lessonId, 12, courseId);
        }
        notify("ok", "تم اجتياز تحدي الدرس بنجاح.");
      } else {
        if (msg) msg.innerHTML = `<span style="color:#fca5a5;">✕ اكتب دالة أو منطقاً برمجياً صحيحاً (بدون أخطاء نحوية).</span>`;
      }
    }
  };

  document.addEventListener("DOMContentLoaded", () => {
    registerDefaultValidators();
    const langSel = document.getElementById("languageSelect");
    if (langSel) {
      renderRuntimeDisclosure(langSel.value);
      langSel.addEventListener("change", () => renderRuntimeDisclosure(langSel.value));
    }
    patchHooks();
    setTimeout(() => {
      patchHooks();
      initSmartNotifications();
    }, 600);
  });

  window.CodexiaCertificates = CodexiaCertificates;
  window.CodexiaPaywallPreview = CodexiaPaywallPreview;
  window.CodexiaQuestionBank = CodexiaQuestionBank;
  window.CodexiaEnglishSRS = CodexiaEnglishSRS;
  window.CodexiaCapstone = CodexiaCapstone;
  window.CodexiaForks = CodexiaForks;
  window.CodexiaLessonGate = CodexiaLessonGate;
  window.CodexiaReferrals = CodexiaReferrals;
  window.CodexiaPortfolio = CodexiaPortfolio;
  window.CodexiaFeatureHub = CodexiaFeatureHub;
  window.renderRuntimeDisclosure = renderRuntimeDisclosure;
})();
