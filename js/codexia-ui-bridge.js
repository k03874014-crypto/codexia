(function () {
  function el(id) {
    return document.getElementById(id);
  }

  function esc(v) {
    if (typeof escapeHtml === "function") return escapeHtml(v);
    return String(v ?? "").replace(/[&<>"']/g, (m) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[m]));
  }

  function notify(msg, type = "info") {
    if (window.CodexiaNotifications && typeof CodexiaNotifications.showInAppToast === "function") {
      CodexiaNotifications.showInAppToast(msg, type);
    } else if (typeof showNotice === "function") {
      showNotice("globalNotice", type === "warn" ? "warn" : "ok", msg);
    }
  }

  // 1) Paywall Preview hook on course cards / modals
  function enhancePaywallButtons() {
    document.querySelectorAll("[data-course-id], .course-card").forEach((card) => {
      if (card.dataset.cxPreviewHooked) return;
      const text = card.textContent || "";
      if (!/مدفوع|paid|اشترك|شراء/i.test(text)) return;
      const footer = card.querySelector(".card-actions, .course-actions, div:last-child");
      if (!footer || footer.querySelector(".cx-preview-btn")) return;

      const courseId = card.dataset.courseId || card.getAttribute("data-id") || "paid-course";
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "btn cx-preview-btn";
      btn.textContent = "👀 معاينة مجانية";
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        if (window.CodexiaPaywall && typeof CodexiaPaywall.openPreview === "function") {
          CodexiaPaywall.openPreview(courseId);
        } else {
          notify("المعاينة المجانية متاحة قبل التفعيل.", "info");
        }
      });
      footer.prepend(btn);
      card.dataset.cxPreviewHooked = "1";
    });
  }

  // 2) Record quiz attempts into QuestionBank for Top 3 Weak Areas
  function hookQuizGrading() {
    if (typeof window.gradeInstantQuiz === "function" && !window.gradeInstantQuiz._cxHooked) {
      const orig = window.gradeInstantQuiz;
      window.gradeInstantQuiz = function (...args) {
        const res = orig.apply(this, args);
        try {
          const topic = el("instantQuizTopicSelect")?.value || "concept";
          const cat = topic.includes("coding") ? "code" : topic.includes("english") ? "term" : "concept";
          const badgeText = el("lastQuizScoreBadge")?.textContent || "";
          const pct = parseFloat(badgeText);
          if (!Number.isNaN(pct) && window.CodexiaQuestionBank) {
            CodexiaQuestionBank.recordAttempt("instant_" + topic, cat, pct >= 70);
          }
        } catch {}
        return res;
      };
      window.gradeInstantQuiz._cxHooked = true;
    }
  }

  // 3) Lesson Challenge Gate (blocks completion until challenge passes)
  function hookLessonCompletionGate() {
    const targetName = ["completeLesson", "markLessonCompleted", "toggleLessonComplete"].find(
      (fn) => typeof window[fn] === "function"
    );
    if (!targetName || window[targetName]._cxGateHooked) return;

    const orig = window[targetName];
    window[targetName] = function (lessonId, ...rest) {
      const gates = JSON.parse(localStorage.getItem("codexia_lesson_challenges_v1") || "{}");
      if (lessonId && !gates[String(lessonId)]?.passed) {
        const ok = confirm("هذا الدرس مرتبط بتحدٍ عملي. هل تؤكد اجتياز التحدي أو فتح Studio للتحقق الآن؟");
        if (!ok) {
          notify("أكمل التحدي أو تأكيد الفهم أولاً لاحتساب الدرس مكتملاً.", "warn");
          return;
        }
        if (window.CodexiaStudioUpgrade) {
          window.CodexiaStudioUpgrade.passLessonChallenge(lessonId);
        }
      }
      return orig.apply(this, [lessonId, ...rest]);
    };
    window[targetName]._cxGateHooked = true;
  }

  // 4) Capstone Submission + SRS Add Form + Public Portfolio Renderer inside Dashboard / Aux Lab
  function mountWorkspacePanels() {
    const dashArea = el("dashContentArea");
    if (dashArea && !el("cxCapstoneAndSrsPanel")) {
      const panel = document.createElement("div");
      panel.id = "cxCapstoneAndSrsPanel";
      panel.style.cssText = "margin-top:14px;padding:12px;border:1px solid var(--border);border-radius:12px;background:var(--bg-surface);display:grid;gap:12px;";
      panel.innerHTML = `
        <div>
          <strong style="font-size:0.88rem;">🚀 تسليم مشروع Capstone (معايير التقييم)</strong>
          <div style="font-size:0.72rem;color:var(--text-muted);margin:3px 0 8px;">
            المعايير: 1) رابط GitHub أو كود واضح  2) تشغيل بدون أخطاء  3) شرح مختصر للمعمارية
          </div>
          <div style="display:grid;gap:6px;">
            <input id="cxCapTitle" placeholder="عنوان المشروع النهائي" style="padding:6px 8px;border-radius:8px;border:1px solid var(--border);background:var(--bg-card);color:var(--text-main);" />
            <input id="cxCapRepo" placeholder="رابط GitHub أو Demo (اختياري)" style="padding:6px 8px;border-radius:8px;border:1px solid var(--border);background:var(--bg-card);color:var(--text-main);" />
            <textarea id="cxCapNotes" rows="2" placeholder="ملاحظات التسليم..." style="padding:6px 8px;border-radius:8px;border:1px solid var(--border);background:var(--bg-card);color:var(--text-main);"></textarea>
            <button type="button" class="btn btn-primary" id="cxBtnSubmitCapstone">إرسال مشروع Capstone</button>
          </div>
          <div id="cxCapList" style="margin-top:8px;font-size:0.75rem;"></div>
        </div>

        <div style="padding-top:10px;border-top:1px solid var(--border);">
          <strong style="font-size:0.88rem;">📚 إضافة كلمة لمراجعة SRS (1d / 3d / 7d)</strong>
          <div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:6px;">
            <input id="cxSrsTerm" placeholder="الكلمة أو المصطلح" style="flex:1;min-width:130px;padding:6px 8px;border-radius:8px;border:1px solid var(--border);background:var(--bg-card);color:var(--text-main);" />
            <input id="cxSrsMeaning" placeholder="المعنى" style="flex:1;min-width:130px;padding:6px 8px;border-radius:8px;border:1px solid var(--border);background:var(--bg-card);color:var(--text-main);" />
            <input id="cxSrsExample" placeholder="مثال تقني" style="flex:1.4;min-width:160px;padding:6px 8px;border-radius:8px;border:1px solid var(--border);background:var(--bg-card);color:var(--text-main);" />
            <button type="button" class="btn btn-success" id="cxBtnAddSrs">+ إضافة</button>
          </div>
        </div>
      `;
      dashArea.parentElement.appendChild(panel);

      const renderCapstones = () => {
        const list = window.CodexiaCapstone ? window.CodexiaCapstone.list() : [];
        const box = el("cxCapList");
        if (!box) return;
        box.innerHTML = list.length
          ? list.slice(0, 3).map((c) => `<div style="padding:6px 8px;border:1px solid var(--border);border-radius:8px;margin-bottom:4px;"><strong>${esc(c.title)}</strong> — <span class="badge pc-badge">${esc(c.status)}</span></div>`).join("")
          : `<span style="color:var(--text-muted);">لا توجد مشاريع مرسلة بعد.</span>`;
      };
      renderCapstones();

      el("cxBtnSubmitCapstone")?.addEventListener("click", async () => {
        const title = el("cxCapTitle")?.value.trim();
        if (!title) return notify("اكتب عنوان المشروع أولاً.", "warn");
        const repoUrl = el("cxCapRepo")?.value.trim() || "";
        const notes = el("cxCapNotes")?.value.trim() || "";
        if (window.CodexiaCapstone) {
          await window.CodexiaCapstone.submit({ title, repoUrl, notes, rubricChecks: ["repo", "runtime", "docs"] });
          el("cxCapTitle").value = "";
          el("cxCapRepo").value = "";
          el("cxCapNotes").value = "";
          renderCapstones();
          notify("تم تسجيل مشروع Capstone بنجاح.", "info");
        }
      });

      el("cxBtnAddSrs")?.addEventListener("click", () => {
        const term = el("cxSrsTerm")?.value.trim();
        const meaning = el("cxSrsMeaning")?.value.trim();
        const example = el("cxSrsExample")?.value.trim();
        if (!term || !meaning) return notify("أدخل الكلمة والمعنى.", "warn");
        if (window.CodexiaSRS) {
          window.CodexiaSRS.addWord({ term, meaning, example });
          el("cxSrsTerm").value = "";
          el("cxSrsMeaning").value = "";
          el("cxSrsExample").value = "";
          const countEl = el("cxSrsDueCount");
          if (countEl) countEl.textContent = String(window.CodexiaSRS.dueItems().length);
          notify("تمت إضافة المصطلح إلى جدول المراجعة المتباعدة.", "info");
        }
      });
    }

    const auxContent = el("auxLabContent");
    const auxTitle = el("auxLabTitle");
    if (auxContent && auxTitle && /portfolio|أعمال/i.test(auxTitle.textContent || "") && window.CodexiaPortfolio) {
      if (!el("cxPortfolioDetails")) {
        const wrap = document.createElement("div");
        wrap.id = "cxPortfolioDetails";
        wrap.style.marginTop = "12px";
        auxContent.appendChild(wrap);
      }
      window.CodexiaPortfolio.renderInto("cxPortfolioDetails");
    }
  }

  window.addEventListener("DOMContentLoaded", () => {
    enhancePaywallButtons();
    hookQuizGrading();
    hookLessonCompletionGate();
    mountWorkspacePanels();

    const obs = new MutationObserver(() => {
      enhancePaywallButtons();
      mountWorkspacePanels();
    });
    obs.observe(document.body, { childList: true, subtree: true });
  });
})();
