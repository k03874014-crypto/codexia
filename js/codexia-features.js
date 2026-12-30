(function () {
  const FEATURE_KEYS = {
    certs: "codexia_certs_v1",
    weakness: "codexia_weakness_attempts_v1",
    srs: "codexia_srs_items_v1",
    capstones: "codexia_capstone_submissions_v1",
    forks: "codexia_studio_forks_v1",
    lessonGates: "codexia_lesson_challenges_v1",
    referrals: "codexia_referrals_state_v1",
    supportTickets: "codexia_support_tickets_v1"
  };

  function readStore(key, fallback) {
    if (typeof safeJsonParse === "function") return safeJsonParse(localStorage.getItem(key), fallback);
    try {
      const parsed = JSON.parse(localStorage.getItem(key) || "null");
      return parsed ?? fallback;
    } catch {
      return fallback;
    }
  }

  function writeStore(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch {}
  }

  function esc(str) {
    if (typeof escapeHtml === "function") return escapeHtml(str);
    return String(str ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }

  function currentOwnerKey() {
    return typeof getInvoiceOwnerKey === "function" ? getInvoiceOwnerKey() : "guest";
  }

  const CodexiaCertificates = {
    list() { return Array.isArray(readStore(FEATURE_KEYS.certs, [])) ? readStore(FEATURE_KEYS.certs, []) : []; },
    async issue({ trackId, trackTitle, scorePercent = 100, studentName = "" }) {
      if (Number(scorePercent) < 70) return { ok: false, message: "الحد الأدنى لإصدار الشهادة هو 70%." };
      const ownerKey = currentOwnerKey();
      const name = studentName || (typeof state !== "undefined" && state.user && (state.user.full_name || state.user.name || state.user.email)) || "طالب Codexia";
      const verifyCode = "CX-" + new Date().getFullYear() + "-" + Math.random().toString(36).slice(2, 6).toUpperCase() + "-" + Date.now().toString().slice(-4);
      const cert = { id: "cert_" + Date.now(), verify_code: verifyCode, owner_key: ownerKey, student_name: name, track_id: trackId || "general", track_title: trackTitle || "مسار Codexia", score_percent: Number(scorePercent), issued_at: new Date().toISOString(), status: "Issued" };
      writeStore(FEATURE_KEYS.certs, [cert, ...this.list()]);
      if (typeof supabaseClient !== "undefined" && supabaseClient && PLATFORM_CONFIG?.certificatesTable) {
        try { await supabaseClient.from(PLATFORM_CONFIG.certificatesTable).upsert(cert, { onConflict: "verify_code" }); } catch {}
      }
      this.renderWidget();
      return { ok: true, cert };
    },
    verify(code) {
      const clean = String(code || "").trim().toUpperCase();
      return this.list().find((c) => String(c.verify_code).toUpperCase() === clean) || null;
    },
    buildVerifyUrl(verifyCode) { return `${location.origin}${location.pathname}?verify_cert=${encodeURIComponent(verifyCode)}`; },
    buildLinkedInShareUrl(cert) { return `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(this.buildVerifyUrl(cert.verify_code))}`; },
    downloadPng(cert) {
      const canvas = document.createElement("canvas");
      canvas.width = 1200; canvas.height = 800;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      const grad = ctx.createLinearGradient(0, 0, 1200, 800);
      grad.addColorStop(0, "#070d19"); grad.addColorStop(1, "#0f2744");
      ctx.fillStyle = grad; ctx.fillRect(0, 0, 1200, 800);
      ctx.strokeStyle = "#38bdf8"; ctx.lineWidth = 6; ctx.strokeRect(36, 36, 1128, 728);
      ctx.fillStyle = "#38bdf8"; ctx.font = "bold 28px Cairo, sans-serif"; ctx.textAlign = "center";
      ctx.fillText("CODEXIA VERIFIED CERTIFICATE", 600, 140);
      ctx.fillStyle = "#f8fafc"; ctx.font = "bold 54px Cairo, sans-serif"; ctx.fillText(cert.student_name, 600, 290);
      ctx.fillStyle = "#94a3b8"; ctx.font = "28px Cairo, sans-serif"; ctx.fillText(`Completed Track: ${cert.track_title} (${cert.score_percent}%)`, 600, 385);
      ctx.fillStyle = "#10b981"; ctx.font = "bold 26px monospace"; ctx.fillText(`Verification ID: ${cert.verify_code}`, 600, 520);
      const link = document.createElement("a");
      link.download = `${cert.verify_code}.png`; link.href = canvas.toDataURL("image/png"); link.click();
    },
    renderWidget() {
      const box = document.getElementById("cxCertAndWeakBox");
      if (!box) return;
      const certs = this.list();
      const weakTop3 = CodexiaQuestionBank.getTopWeakAreas(3);
      const certsHtml = certs.length ? certs.slice(0, 3).map((c) => `<div style="padding:8px 10px;border:1px solid var(--border);border-radius:9px;background:var(--bg-card);margin-bottom:6px;"><div style="display:flex;justify-content:space-between;gap:6px;flex-wrap:wrap;"><strong>${esc(c.track_title)}</strong><span class="badge pc-badge">${esc(c.verify_code)}</span></div><div style="display:flex;gap:6px;margin-top:6px;flex-wrap:wrap;"><button type="button" class="btn btn-primary" onclick='CodexiaCertificates.downloadPng(${JSON.stringify(c)})'>تحميل PNG</button><a class="btn" target="_blank" rel="noopener noreferrer" href="${esc(this.buildLinkedInShareUrl(c))}">مشاركة LinkedIn</a></div></div>`).join("") : `<p style="font-size:0.76rem;color:var(--text-muted);">لا توجد شهادات صادرة بعد.</p>`;
      const weakHtml = weakTop3.length ? weakTop3.map((w) => `<span class="cx-weak-pill">${esc(w.label)} (${w.wrong}/${w.total})</span>`).join(" ") : `<span style="font-size:0.75rem;color:var(--text-muted);">لا توجد بيانات كافية بعد.</span>`;
      box.innerHTML = `<div style="display:grid;gap:10px;"><div><strong style="font-size:0.84rem;">🎓 الشهادات القابلة للتحقق</strong><div style="margin-top:6px;">${certsHtml}</div></div><div><strong style="font-size:0.84rem;">📉 أضعف 3 نقاط عندك حالياً</strong><div style="margin-top:6px;display:flex;gap:6px;flex-wrap:wrap;">${weakHtml}</div></div></div>`;
    }
  };

  const CodexiaPaywall = {
    openPreview(courseIdOrObj) {
      const meta = typeof resolveCourseCheckoutMeta === "function" ? resolveCourseCheckoutMeta(courseIdOrObj) : { courseId: String(courseIdOrObj), title: "كورس Codexia", formattedAmount: "مدفوع" };
      const modalBody = document.getElementById("courseModalBody");
      const modalBackdrop = document.getElementById("courseModal");
      if (!modalBody || !modalBackdrop) return;
      modalBody.innerHTML = `<button type="button" class="btn" style="position:absolute;top:10px;inset-inline-end:10px;" onclick="closeModal('courseModal')">✕</button><span class="badge en-badge">👀 معاينة مجانية قبل الدفع</span><h3 style="margin:8px 0 4px;">${esc(meta.title)}</h3><div style="padding:10px;border:1px solid var(--border);border-radius:10px;background:var(--bg-card);margin:8px 0;font-size:0.78rem;"><strong>الدرس التمهيدي المفتوح:</strong> فهم البنية الأساسية وخطة التطبيق العملي.</div><div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px;"><button type="button" class="btn btn-success" onclick="closeModal('courseModal');requestPaidCourseViaWhatsapp('${esc(meta.courseId)}');">متابعة التفعيل (${esc(meta.formattedAmount)})</button><button type="button" class="btn" onclick="closeModal('courseModal')">إغلاق</button></div>`;
      modalBackdrop.classList.add("open");
    }
  };

  const CATEGORY_LABELS = { concept: "مفهوم (Concept)", code: "كود (Code)", term: "مصطلح (Term)" };
  const CodexiaQuestionBank = {
    recordAttempt(questionId, category, isCorrect) {
      const cat = CATEGORY_LABELS[category] ? category : "concept";
      const attempts = readStore(FEATURE_KEYS.weakness, []);
      attempts.unshift({ questionId, category: cat, isCorrect: Boolean(isCorrect), at: new Date().toISOString() });
      writeStore(FEATURE_KEYS.weakness, attempts.slice(0, 500));
      CodexiaCertificates.renderWidget();
    },
    getTopWeakAreas(limit = 3) {
      const attempts = readStore(FEATURE_KEYS.weakness, []);
      const stats = {};
      attempts.forEach((a) => {
        if (!stats[a.category]) stats[a.category] = { category: a.category, wrong: 0, total: 0 };
        stats[a.category].total += 1;
        if (!a.isCorrect) stats[a.category].wrong += 1;
      });
      return Object.values(stats).filter((s) => s.wrong > 0).sort((a, b) => (b.wrong / b.total) - (a.wrong / a.total) || b.wrong - a.wrong).slice(0, limit).map((s) => ({ ...s, label: CATEGORY_LABELS[s.category] || s.category }));
    }
  };

  const CodexiaSRS = {
    intervalsDays: [1, 3, 7],
    getItems() { return Array.isArray(readStore(FEATURE_KEYS.srs, [])) ? readStore(FEATURE_KEYS.srs, []) : []; },
    addWord({ term, meaning, example }) {
      const item = { id: "srs_" + Date.now(), term, meaning, example: example || "", stage: 0, nextReviewAt: Date.now() + 86400000 };
      writeStore(FEATURE_KEYS.srs, [item, ...this.getItems()]);
      return item;
    },
    review(id, remembered) {
      const now = Date.now();
      writeStore(FEATURE_KEYS.srs, this.getItems().map((it) => {
        if (it.id !== id) return it;
        const stage = remembered ? Math.min(it.stage + 1, this.intervalsDays.length - 1) : 0;
        return { ...it, stage, nextReviewAt: now + (this.intervalsDays[stage] || 1) * 86400000 };
      }));
    },
    dueItems() { return this.getItems().filter((it) => Number(it.nextReviewAt || 0) <= Date.now()); },
    speak(text) {
      if (!("speechSynthesis" in window)) return false;
      const utter = new SpeechSynthesisUtterance(String(text || ""));
      utter.lang = "en-US";
      window.speechSynthesis.cancel(); window.speechSynthesis.speak(utter);
      return true;
    }
  };

  const CodexiaCapstone = {
    list() { return Array.isArray(readStore(FEATURE_KEYS.capstones, [])) ? readStore(FEATURE_KEYS.capstones, []) : []; },
    async submit({ trackId, title, repoUrl, demoUrl, notes, rubricChecks = [] }) {
      const ownerKey = currentOwnerKey();
      const item = { id: "cap_" + Date.now(), owner_key: ownerKey, student_name: (typeof state !== "undefined" && state.user?.email) || ownerKey, student_email: (typeof state !== "undefined" && state.user?.email) || "", track_id: trackId || "coding-learn", title, repo_url: repoUrl || "", demo_url: demoUrl || "", notes: notes || "", rubric_checks: rubricChecks, status: "Pending", feedback: "", submitted_at: new Date().toISOString() };
      writeStore(FEATURE_KEYS.capstones, [item, ...this.list()]);
      if (typeof supabaseClient !== "undefined" && supabaseClient && PLATFORM_CONFIG?.capstonesTable) {
        try { await supabaseClient.from(PLATFORM_CONFIG.capstonesTable).upsert(item, { onConflict: "id" }); } catch {}
      }
      return { ok: true, item };
    }
  };

  const CodexiaStudioUpgrade = {
    getRuntimeNote(language) {
      const lang = String(language || "javascript").toLowerCase();
      if (lang === "javascript" || lang === "js" || lang === "html") return { mode: "real", label: "تشغيل حقيقي داخل المتصفح" };
      return { mode: "simulated", label: `محاكٍ تعليمي لـ ${language.toUpperCase()} وليس كومبايلر كامل.` };
    },
    forkSnippet({ title, code, author = "community" }) {
      const entry = { id: "fork_" + Date.now(), title: title || "نسخة محفوظة من Studio", code: String(code || ""), author, forkedAt: new Date().toISOString() };
      writeStore(FEATURE_KEYS.forks, [entry, ...this.getForks()].slice(0, 100));
      return entry;
    },
    getForks() { return Array.isArray(readStore(FEATURE_KEYS.forks, [])) ? readStore(FEATURE_KEYS.forks, []) : []; },
    passLessonChallenge(lessonId, requiredSnippet = "") {
      const code = document.getElementById("codeEditor")?.value || "";
      if (requiredSnippet && !code.includes(requiredSnippet)) return { ok: false, message: `أضف المقطع المطلوب: ${requiredSnippet}` };
      const gates = readStore(FEATURE_KEYS.lessonGates, {});
      gates[String(lessonId)] = { passed: true, at: new Date().toISOString() };
      writeStore(FEATURE_KEYS.lessonGates, gates);
      if (typeof state !== "undefined" && Array.isArray(state.completedLessonIds) && !state.completedLessonIds.includes(String(lessonId))) {
        state.completedLessonIds.push(String(lessonId));
        if (typeof persistState === "function") persistState();
      }
      return { ok: true };
    },
    bindForkButton() {
      const btn = document.getElementById("btnForkSnippet");
      if (!btn || btn.dataset.cxBound) return;
      btn.dataset.cxBound = "1";
      btn.addEventListener("click", () => {
        const code = document.getElementById("codeEditor")?.value || "";
        const forked = this.forkSnippet({ title: "Forked Lab Snippet", code });
        if (typeof showNotice === "function") showNotice("globalNotice", "ok", `تم حفظ نسخة قابلة للتعديل (${forked.id}).`);
      });
    }
  };

  const CodexiaReferrals = {
    getMyCode() {
      const ownerKey = currentOwnerKey();
      const s = readStore(FEATURE_KEYS.referrals, {});
      if (!s[ownerKey]) {
        s[ownerKey] = { code: "CX-" + Math.random().toString(36).slice(2, 7).toUpperCase(), appliedCode: "", bonusXp: 0, discountPercent: 0 };
        writeStore(FEATURE_KEYS.referrals, s);
      }
      return s[ownerKey];
    },
    async applyCode(code) {
      const clean = String(code || "").trim().toUpperCase();
      if (!clean) return { ok: false, message: "أدخل كود إحالة صحيح." };
      const ownerKey = currentOwnerKey();
      const s = readStore(FEATURE_KEYS.referrals, {});
      const mine = this.getMyCode();
      if (clean === mine.code) return { ok: false, message: "لا يمكنك استخدام كود الإحالة الخاص بك." };
      mine.appliedCode = clean; mine.bonusXp = (mine.bonusXp || 0) + 150; mine.discountPercent = Math.max(mine.discountPercent || 0, 15);
      s[ownerKey] = mine; writeStore(FEATURE_KEYS.referrals, s);
      if (typeof supabaseClient !== "undefined" && supabaseClient && PLATFORM_CONFIG?.referralsTable) {
        try { await supabaseClient.from(PLATFORM_CONFIG.referralsTable).upsert({ id: "ref_" + Date.now(), referral_code: clean, referrer_owner_key: clean, referred_owner_key: ownerKey, reward_status: "Applied" }, { onConflict: "referral_code" }); } catch {}
      }
      return { ok: true, state: mine };
    }
  };

  const CodexiaPortfolio = {
    buildData() {
      const forks = CodexiaStudioUpgrade.getForks();
      const certs = CodexiaCertificates.list();
      const gates = readStore(FEATURE_KEYS.lessonGates, {});
      return { forks, certs, solvedChallenges: Object.keys(gates).filter((k) => gates[k]?.passed) };
    },
    renderInto(containerId) {
      const el = document.getElementById(containerId);
      if (!el) return;
      const { forks, certs, solvedChallenges } = this.buildData();
      el.innerHTML = `<div class="cards-grid"><div class="course-card"><span class="badge pc-badge">Studio</span><h3>مشاريع ونسخ محفوظة</h3><p>${forks.length} مشروع</p></div><div class="course-card"><span class="badge en-badge">Certificates</span><h3>الشهادات الموثقة</h3><p>${certs.length} شهادة</p></div><div class="course-card"><span class="badge ai-badge">Challenges</span><h3>تحديات محلولة</h3><p>${solvedChallenges.length} تحدٍ</p></div></div>`;
    }
  };

  const CodexiaRetention = {
    checkStreakReminder() {
      const hud = readStore(STORAGE_KEYS?.hud || "codexia_hud_stats_v1", {});
      if (hud.lastStreakClaim !== new Date().toISOString().slice(0, 10) && typeof showNotice === "function") {
        showNotice("globalNotice", "warn", "تذكير سريع: أكمل درساً أو مراجعة SRS اليوم للحفاظ على سلسلة التعلم.");
      }
    },
    notifySupportReplies() {
      const tickets = readStore(FEATURE_KEYS.supportTickets, []);
      const seen = new Set(readStore(STORAGE_KEYS?.seenTicketReplies || "codexia_seen_ticket_replies_v1", []));
      const unread = tickets.filter((t) => t.reply && !seen.has(t.id));
      if (unread.length && typeof showNotice === "function") showNotice("globalNotice", "ok", `لديك ${unread.length} رد جديد على تذاكر الدعم الفني.`);
    }
  };

  Object.assign(window, { CodexiaCertificates, CodexiaPaywall, CodexiaQuestionBank, CodexiaSRS, CodexiaCapstone, CodexiaStudioUpgrade, CodexiaReferrals, CodexiaPortfolio, CodexiaRetention });

  window.addEventListener("DOMContentLoaded", () => {
    CodexiaStudioUpgrade.bindForkButton();
    CodexiaCertificates.renderWidget();
    CodexiaRetention.checkStreakReminder();
    CodexiaRetention.notifySupportReplies();
    const certCode = new URLSearchParams(location.search).get("verify_cert");
    if (certCode) {
      const found = CodexiaCertificates.verify(certCode);
      if (typeof showNotice === "function") showNotice("globalNotice", found ? "ok" : "warn", found ? `شهادة موثقة: ${found.student_name} — ${found.track_title}` : `لم يتم العثور على شهادة بالكود ${certCode}.`);
    }
  });
})();
