(function () {
  var KEYS = {
    preview: 'codexia_paywall_preview_v1',
    bank: 'codexia_tiered_bank_v1',
    srs: 'codexia_srs_deck_v1',
    forks: 'codexia_sandbox_forks_v1',
    challenges: 'codexia_lesson_challenges_v1',
    referrals: 'codexia_referrals_v1',
    streakAck: 'codexia_streak_ack_v1',
    supportSeen: 'codexia_support_seen_v1'
  };

  var isRendering = false;
  var syncTimer = null;

  function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, function (m) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m];
    });
  }

  function readJson(k, fb) {
    try {
      var r = localStorage.getItem(k);
      return r ? JSON.parse(r) : fb;
    } catch (_) {
      return fb;
    }
  }

  function writeJson(k, v) {
    try {
      localStorage.setItem(k, JSON.stringify(v));
    } catch (_) {}
  }

  function sbClient() {
    return window.supabaseClient || window.sb || null;
  }

  function userEmail() {
    return ((window.currentUser && window.currentUser.email) || localStorage.getItem('codexia_user_email') || 'guest')
      .trim()
      .toLowerCase();
  }

  function toast(msg, type) {
    if (window.CodexiaNotifications && typeof window.CodexiaNotifications.showInAppToast === 'function') {
      window.CodexiaNotifications.showInAppToast(msg, type || 'info');
    } else if (typeof window.showNotice === 'function') {
      window.showNotice('globalNotice', type === 'warn' ? 'warn' : 'ok', msg);
    }
  }

  // 1) Paywall Preview (أول درس + مذكرة + عينة امتحان)
  window.CodexiaPaywallPreview = {
    buildPreview: function (course) {
      var c = course || {};
      return {
        courseId: c.id || 'course',
        title: c.title || 'كورس Codexia',
        freeLesson: 'الدرس 1 (معاينة مجانية): الأساسيات وبنية المشروع',
        noteExcerpt: 'مقتطف مذكرة: افهم الفارق بين التنفيذ على الخادم والعميل قبل الترقية.',
        sampleQuiz: {
          q: 'ما الهدف الأساسي من RLS في PostgreSQL؟',
          options: ['عزل بيانات المستخدمين', 'ضغط الصور', 'تغيير الخط'],
          answer: 0
        }
      };
    }
  };

  // 2) بنك أسئلة متدرج + تحليل نقاط الضعف
  var TIERED_BANK = [
    {
      id: 't1',
      category: 'concept',
      categoryLabel: 'مفهوم',
      level: 1,
      q: 'ما وظيفة الـ Index في قواعد البيانات؟',
      options: ['تسريع الاستعلام', 'حذف الجداول', 'تشفير كلمة المرور'],
      answer: 0
    },
    {
      id: 't2',
      category: 'code',
      categoryLabel: 'كود',
      level: 2,
      q: 'ماذا تُرجع Promise.allSettled عند فشل أحد الوعود؟',
      options: ['حالة كل وعد (fulfilled/rejected)', 'توقف فوري', 'null'],
      answer: 0
    },
    {
      id: 't3',
      category: 'term',
      categoryLabel: 'مصطلح',
      level: 3,
      q: 'ماذا يعني مصطلح Idempotent في APIs؟',
      options: ['تكرار الطلب بنفس الأثر النهائي', 'طلب مشفر', 'طلب غير متزامن'],
      answer: 0
    }
  ];

  function recordQuestionResult(cat, passed, label) {
    var stats = readJson(KEYS.bank, {
      concept: { label: 'مفهوم', wrong: 0, total: 0 },
      code: { label: 'كود', wrong: 0, total: 0 },
      term: { label: 'مصطلح', wrong: 0, total: 0 }
    });
    if (!stats[cat]) stats[cat] = { label: label || cat, wrong: 0, total: 0 };
    stats[cat].total += 1;
    if (!passed) stats[cat].wrong += 1;
    writeJson(KEYS.bank, stats);
    safeRenderHub();
  }

  function top3WeakCategories() {
    var stats = readJson(KEYS.bank, {});
    return Object.keys(stats)
      .map(function (k) {
        var s = stats[k];
        var pct = s.total ? Math.round((s.wrong / s.total) * 100) : 0;
        return { key: k, label: s.label || k, rate: pct };
      })
      .sort(function (a, b) { return b.rate - a.rate; })
      .slice(0, 3);
  }

  // 3) Spaced Repetition (1d / 3d / 7d) + نطق صوتي + مثال تقني
  var DEFAULT_SRS = [
    { id: 's1', term: 'Latency', meaning: 'زمن استجابة الشبكة', example: 'const t0 = performance.now(); await fetch(url);', intervalDays: 1, dueAt: Date.now(), reps: 0 },
    { id: 's2', term: 'Throughput', meaning: 'معدل إنجاز العمليات في وحدة الزمن', example: 'SELECT count(*) FROM orders;', intervalDays: 1, dueAt: Date.now(), reps: 0 },
    { id: 's3', term: 'Rollback', meaning: 'التراجع عن معاملة قاعدة بيانات', example: 'ROLLBACK TO SAVEPOINT sp1;', intervalDays: 1, dueAt: Date.now(), reps: 0 }
  ];

  function speakTerm(text) {
    try {
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
        var u = new SpeechSynthesisUtterance(text);
        u.lang = 'en-US';
        window.speechSynthesis.speak(u);
      }
    } catch (_) {}
  }

  async function reviewSrsCard(id, quality) {
    var deck = readJson(KEYS.srs, DEFAULT_SRS);
    var card = deck.find(function (x) { return x.id === id; });
    if (!card) return;
    var nextDays = quality === 'hard' ? 1 : (card.intervalDays === 1 ? 3 : 7);
    card.intervalDays = nextDays;
    card.dueAt = Date.now() + nextDays * 86400000;
    card.reps = (card.reps || 0) + 1;
    writeJson(KEYS.srs, deck);

    var sb = sbClient();
    if (sb && typeof sb.from === 'function' && userEmail() !== 'guest') {
      try {
        await sb.from('codexia_srs_reviews').upsert({
          student_email: userEmail(),
          term: card.term,
          example_code: card.example,
          interval_days: nextDays,
          next_review_at: new Date(card.dueAt).toISOString(),
          reps: card.reps
        }, { onConflict: 'student_email,term' });
      } catch (_) {}
    }
    toast('تمت جدولة "' + card.term + '" بعد ' + nextDays + ' أيام.', 'info');
    safeRenderHub();
  }

  // 4) توضيح التشغيل الحقيقي والمحاكاة لـ C++ / C# / Dart
  var RUNTIME_NOTES = {
    cpp: 'محاكاة تعليمية سريعة (Sandbox): حدود زمنية وذاكرة مبسطة؛ لا تدعم مكتبات النظام الثقيلة.',
    csharp: 'محاكاة تعليمية سريعة (Sandbox): مناسبة للخوارزميات وDOTNET الأساسي؛ ليست بيئة إنتاج كاملة.',
    dart: 'محاكاة تعليمية سريعة (Sandbox): تختبر منطق Dart؛ بناء Flutter الكامل يتطلب SDK محلي أو CI.'
  };

  function injectRuntimeDisclaimers() {
    var langSelect = document.getElementById('languageSelect') || document.getElementById('studioLang') || document.querySelector('[data-lang-select]');
    var host = document.getElementById('cxRuntimeDisclaimer');
    if (!host) {
      var studio = document.getElementById('view-studio') || document.getElementById('studioView') || document.querySelector('.studio-panel');
      if (!studio) return;
      host = document.createElement('div');
      host.id = 'cxRuntimeDisclaimer';
      host.style.cssText = 'margin:8px 0;padding:8px 12px;border-radius:10px;border:1px solid rgba(251,191,36,.45);background:rgba(251,191,36,.1);font-size:.82rem;';
      studio.prepend(host);
    }
    var lang = ((langSelect && langSelect.value) || '').toLowerCase();
    var msg = RUNTIME_NOTES[lang] || 'تنبيه التنفيذ: JS و HTML/CSS و Python (Pyodide) يعملون في المتصفح، بينما C++ / C# / Dart تعتمد على محاكٍ تعليمي بحدود واضحة.';
    if (host.textContent !== msg) host.textContent = msg;
  }

  // 5) Forkable Sandbox (انسخ وعدّل + سجل نسخ)
  async function forkCodeSnippet(title, language, code) {
    var forks = readJson(KEYS.forks, []);
    var entry = {
      id: 'fork_' + Date.now(),
      title: title || 'لقطة كود',
      language: language || 'javascript',
      code: code || '',
      createdAt: new Date().toISOString()
    };
    forks.unshift(entry);
    writeJson(KEYS.forks, forks.slice(0, 25));

    var editor = document.getElementById('codeEditor') || document.getElementById('studioCode') || document.querySelector('textarea[data-code-editor]');
    if (editor && code) {
      editor.value = code;
      editor.dispatchEvent(new Event('input', { bubbles: true }));
    }

    var sb = sbClient();
    if (sb && typeof sb.from === 'function') {
      try {
        await sb.from('codexia_sandbox_forks').insert([{
          owner_email: userEmail(),
          source_title: entry.title,
          language: entry.language,
          code: entry.code
        }]);
      } catch (_) {}
    }
    toast('تم نسخ الكود وفتح نسخة قابلة للتعديل.', 'info');
    safeRenderHub();
  }

  // 6) تحديات مرتبطة بالدروس (Auto-Grading gate)
  var origComplete = window.markLessonCompleted;
  window.CodexiaLessonGate = {
    canComplete: function (courseId, lessonId) {
      var map = readJson(KEYS.challenges, {});
      return Boolean(map[courseId + ':' + lessonId]);
    },
    passChallenge: async function (courseId, lessonId, answerIdx, expectedIdx) {
      var passed = Number(answerIdx) === Number(expectedIdx);
      if (!passed) {
        recordQuestionResult('code', false, 'كود');
        toast('إجابة التحدي غير صحيحة؛ أعد المحاولة لإتمام الدرس.', 'warn');
        return false;
      }
      var map = readJson(KEYS.challenges, {});
      map[courseId + ':' + lessonId] = true;
      writeJson(KEYS.challenges, map);
      recordQuestionResult('code', true, 'كود');

      var sb = sbClient();
      if (sb && typeof sb.from === 'function' && userEmail() !== 'guest') {
        try {
          await sb.from('codexia_lesson_challenges').upsert({
            student_email: userEmail(),
            course_id: String(courseId || 'course'),
            lesson_id: String(lessonId || 'lesson'),
            passed: true,
            score_percent: 100,
            updated_at: new Date().toISOString()
          }, { onConflict: 'student_email,course_id,lesson_id' });
        } catch (_) {}
      }
      toast('تم اجتياز التحدي! يمكنك الآن احتساب الدرس مكتملاً.', 'info');
      return true;
    }
  };

  if (typeof origComplete === 'function') {
    window.markLessonCompleted = function (courseId, lessonId) {
      if (!window.CodexiaLessonGate.canComplete(courseId, lessonId)) {
        toast('أكمل تحدي الدرس أولاً قبل احتساب الدرس مكتملاً.', 'warn');
        return false;
      }
      return origComplete.apply(this, arguments);
    };
  }

  // 7) نظام إحالة / دعوة (Referral Codes)
  function getOrCreateReferralCode() {
    var data = readJson(KEYS.referrals, { myCode: '', appliedCode: '', bonusXp: 0, discountPercent: 0 });
    if (!data.myCode) {
      data.myCode = 'CX-' + Math.random().toString(36).slice(2, 7).toUpperCase();
      writeJson(KEYS.referrals, data);
      var sb = sbClient();
      if (sb && typeof sb.from === 'function' && userEmail() !== 'guest') {
        sb.from('codexia_referrals').upsert({
          referrer_email: userEmail(),
          code: data.myCode
        }, { onConflict: 'code' }).catch(function () {});
      }
    }
    return data;
  }

  async function redeemReferralCode(code) {
    var clean = String(code || '').trim().toUpperCase();
    if (!clean) return;
    var data = getOrCreateReferralCode();
    if (clean === data.myCode) return toast('لا يمكنك استخدام كود الدعوة الخاص بك.', 'warn');
    data.appliedCode = clean;
    data.bonusXp = (data.bonusXp || 0) + 150;
    data.discountPercent = 15;
    writeJson(KEYS.referrals, data);
    if (window.state) window.state.xp = (Number(window.state.xp) || 0) + 150;

    var sb = sbClient();
    if (sb && typeof sb.from === 'function' && userEmail() !== 'guest') {
      try {
        await sb.from('codexia_referrals')
          .update({ referred_email: userEmail(), redeemed_at: new Date().toISOString() })
          .eq('code', clean);
      } catch (_) {}
    }
    toast('تم تفعيل كود الدعوة (+150 XP وخصم 15%).', 'info');
    safeRenderHub();
  }

  // 8) ملف أعمال عام (Public Portfolio) بمحتوى فعلي
  function buildPublicPortfolioData() {
    var studioProjects = readJson('codexia_studio_projects_v1', []);
    var certs = readJson('codexia_issued_certs_v1', []);
    var challenges = Object.keys(readJson(KEYS.challenges, {})).length;
    return {
      projectsCount: Array.isArray(studioProjects) ? studioProjects.length : 0,
      certsCount: Array.isArray(certs) ? certs.length : 0,
      challengesSolved: challenges,
      forksCount: readJson(KEYS.forks, []).length
    };
  }

  function renderPublicPortfolioTab() {
    var host = document.getElementById('auxLabContent');
    var title = document.getElementById('auxLabTitle');
    if (!host || !title || !/ملف الأعمال/.test(title.textContent || '')) return;

    var projects = readJson('codexia_studio_projects_v1', []);
    var certs = readJson('codexia_issued_certs_v1', []);
    var challenges = Object.keys(readJson(KEYS.challenges, {}));
    var forks = readJson(KEYS.forks, []);

    var nextHtml =
      '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px;">' +
        '<div class="owner-card"><strong>مشاريع Studio (' + projects.length + ')</strong><div style="font-size:.78rem;margin-top:6px;">' +
          (projects.length
            ? projects.slice(0, 5).map(function (p) { return '<div>• ' + esc(p.name || p.title || 'مشروع') + '</div>'; }).join('')
            : 'لا توجد مشاريع محفوظة بعد.') +
        '</div></div>' +
        '<div class="owner-card"><strong>الشهادات (' + certs.length + ')</strong><div style="font-size:.78rem;margin-top:6px;">' +
          (certs.length
            ? certs.slice(0, 5).map(function (c) { return '<div>• ' + esc(c.track_title || c.verify_code || 'شهادة') + '</div>'; }).join('')
            : 'لا توجد شهادات مصدرة محلياً بعد.') +
        '</div></div>' +
        '<div class="owner-card"><strong>التحديات والنسخ (' + challenges.length + ' / ' + forks.length + ')</strong><div style="font-size:.78rem;margin-top:6px;">' +
          (challenges.length
            ? challenges.slice(0, 5).map(function (id) { return '<div>• ' + esc(id) + '</div>'; }).join('')
            : 'لا توجد تحديات محلولة بعد.') +
        '</div></div>' +
      '</div>';

    if (host.innerHTML !== nextHtml) host.innerHTML = nextHtml;
  }

  // Paywall Preview داخل courseModal
  function mountPaywallPreviewInModal() {
    var modal = document.getElementById('courseModal');
    var body = document.getElementById('courseModalBody');
    if (!modal || !body) return;
    var isOpen = modal.classList.contains('open') || modal.style.display === 'flex' || modal.style.display === 'block';
    if (!isOpen || document.getElementById('cxPaywallPreviewBox')) return;

    var preview = window.CodexiaPaywallPreview.buildPreview({ id: 'course', title: 'معاينة الكورس المدفوع' });
    var box = document.createElement('div');
    box.id = 'cxPaywallPreviewBox';
    box.style.cssText = 'margin-top:12px;padding:12px;border:1px solid var(--border);border-radius:10px;background:var(--bg-surface);display:grid;gap:6px;font-size:.8rem;';
    box.innerHTML =
      '<strong>معاينة ذكية قبل الدفع (Paywall Preview)</strong>' +
      '<div>• ' + esc(preview.freeLesson) + '</div>' +
      '<div>• ' + esc(preview.noteExcerpt) + '</div>' +
      '<div>• عينة امتحان: ' + esc(preview.sampleQuiz.q) + '</div>';
    body.appendChild(box);
  }

  // 9) تنبيهات ذكية للـ Streak + إشعارات تذاكر الدعم
  function runRetentionChecks() {
    var now = new Date();
    var todayKey = now.toISOString().slice(0, 10);
    var ack = readJson(KEYS.streakAck, {});
    if (now.getHours() >= 20 && !ack[todayKey]) {
      ack[todayKey] = true;
      writeJson(KEYS.streakAck, ack);
      toast('تذكير سلسلة التعلم: أكمل درساً أو مراجعة سريعة قبل نهاية اليوم للحفاظ على الـ Streak.', 'info');
    }
    var sb = sbClient();
    if (sb && typeof sb.from === 'function' && userEmail() !== 'guest') {
      sb.from('support_tickets')
        .select('id,reply,updated_at')
        .eq('user_email', userEmail())
        .not('reply', 'is', null)
        .limit(5)
        .then(function (res) {
          var seen = readJson(KEYS.supportSeen, []);
          var rows = (res && res.data) || [];
          rows.forEach(function (r) {
            if (seen.indexOf(r.id) === -1) {
              seen.push(r.id);
              toast('تم الرد على تذكرة الدعم الخاصة بك.', 'info');
            }
          });
          writeJson(KEYS.supportSeen, seen);
        })
        .catch(function () {});
    }
  }

  // Hub موحد داخل لوحة الطالب
  function renderHubSections() {
    var host = document.getElementById('cxFullSuite100');
    if (!host) {
      var target = document.getElementById('cxGrowthHubBox') || document.getElementById('dashContentArea');
      if (!target || !target.parentElement) return;
      host = document.createElement('section');
      host.id = 'cxFullSuite100';
      host.style.cssText = 'margin-top:14px;padding:14px;border:1px solid var(--border);border-radius:12px;background:var(--bg-surface);display:grid;gap:12px;';
      target.parentElement.appendChild(host);
    }

    var weak = top3WeakCategories();
    var deck = readJson(KEYS.srs, DEFAULT_SRS);
    var dueCard = deck.find(function (d) { return d.dueAt <= Date.now(); }) || deck[0];
    var ref = getOrCreateReferralCode();
    var port = buildPublicPortfolioData();
    var forks = readJson(KEYS.forks, []);

    var tieredHtml = TIERED_BANK.map(function (item) {
      return '<div style="padding:8px;border:1px solid var(--border);border-radius:8px;background:var(--bg-surface);margin-top:6px;">' +
        '<div style="font-size:.72rem;color:var(--text-muted);">مستوى ' + item.level + ' • ' + esc(item.categoryLabel) + '</div>' +
        '<div style="font-size:.8rem;font-weight:700;margin:3px 0;">' + esc(item.q) + '</div>' +
        '<div style="display:flex;gap:5px;flex-wrap:wrap;">' +
          item.options.map(function (opt, idx) {
            return '<button type="button" class="btn" style="padding:3px 7px;font-size:.72rem;" data-cx-tiered-answer="' + idx + '" data-q-id="' + esc(item.id) + '">' + esc(opt) + '</button>';
          }).join('') +
        '</div>' +
      '</div>';
    }).join('');

    var nextHtml =
      '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:10px;">' +
        '<div style="padding:10px;border:1px solid var(--border);border-radius:10px;background:var(--bg-card);">' +
          '<strong>بنك الأسئلة المتدرج + أضعف 3 نقاط</strong>' +
          '<div style="font-size:.78rem;color:var(--text-muted);margin:4px 0;">' + weak.map(function (w) { return esc(w.label + ': ' + w.rate + '%'); }).join(' • ') + '</div>' +
          tieredHtml +
        '</div>' +
        '<div style="padding:10px;border:1px solid var(--border);border-radius:10px;background:var(--bg-card);">' +
          '<strong>مراجعة متباعدة (English Lab)</strong>' +
          '<div style="font-size:.84rem;margin-top:4px;"><strong>' + esc(dueCard.term) + '</strong> — ' + esc(dueCard.meaning) + '</div>' +
          '<code style="display:block;font-size:.74rem;margin:4px 0;">' + esc(dueCard.example) + '</code>' +
          '<div style="display:flex;gap:6px;flex-wrap:wrap;">' +
            '<button type="button" class="btn" data-cx-speak="' + esc(dueCard.term) + '">نطق</button>' +
            '<button type="button" class="btn btn-warn" data-cx-srs="' + esc(dueCard.id) + '" data-q="hard">صعب (1d)</button>' +
            '<button type="button" class="btn btn-success" data-cx-srs="' + esc(dueCard.id) + '" data-q="good">متقن (' + (dueCard.intervalDays === 1 ? '3d' : '7d') + ')</button>' +
          '</div>' +
        '</div>' +
        '<div style="padding:10px;border:1px solid var(--border);border-radius:10px;background:var(--bg-card);">' +
          '<strong>الإحالة والملف العام</strong>' +
          '<div style="font-size:.78rem;margin:4px 0;">كودك: <code>' + esc(ref.myCode) + '</code> | خصم نشط: ' + esc(ref.discountPercent) + '%</div>' +
          '<div style="display:flex;gap:6px;margin-bottom:6px;">' +
            '<input id="cxRefInput" placeholder="أدخل كود صديق" style="flex:1;padding:5px 8px;border-radius:8px;border:1px solid var(--border);background:var(--bg-surface);color:var(--text-main);" />' +
            '<button type="button" class="btn btn-primary" id="btnApplyRef">تفعيل</button>' +
          '</div>' +
          '<div style="font-size:.76rem;color:var(--text-muted);">مشاريع Studio: ' + port.projectsCount + ' • شهادات: ' + port.certsCount + ' • تحديات: ' + port.challengesSolved + ' • نسخ: ' + forks.length + '</div>' +
        '</div>' +
      '</div>' +
      '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;padding:8px 10px;border:1px solid var(--border);border-radius:10px;background:var(--bg-card);">' +
        '<span style="font-size:.8rem;"><strong>Forkable Sandbox:</strong> لقطة جاهزة للتجربة مع حفظ سجل النسخ</span>' +
        '<button type="button" class="btn" id="btnForkSample">انسخ وعدّل</button>' +
      '</div>';

    if (host.innerHTML !== nextHtml) host.innerHTML = nextHtml;

    var refBtn = document.getElementById('btnApplyRef');
    if (refBtn) {
      refBtn.onclick = function () {
        redeemReferralCode((document.getElementById('cxRefInput') || {}).value);
      };
    }

    var forkBtn = document.getElementById('btnForkSample');
    if (forkBtn) {
      forkBtn.onclick = function () {
        forkCodeSnippet('Starter Sandbox', 'javascript', 'console.log("Forked from Codexia");');
      };
    }
  }

  function safeRenderHub() {
    if (isRendering) return;
    isRendering = true;
    try {
      injectRuntimeDisclaimers();
      renderHubSections();
      renderPublicPortfolioTab();
      mountPaywallPreviewInModal();
    } finally {
      isRendering = false;
    }
  }

  document.addEventListener('click', function (e) {
    var sp = e.target && e.target.closest('[data-cx-speak]');
    if (sp) return speakTerm(sp.getAttribute('data-cx-speak'));

    var srs = e.target && e.target.closest('[data-cx-srs]');
    if (srs) return reviewSrsCard(srs.getAttribute('data-cx-srs'), srs.getAttribute('data-q'));

    var tieredBtn = e.target && e.target.closest('[data-cx-tiered-answer]');
    if (tieredBtn) {
      var qId = tieredBtn.getAttribute('data-q-id');
      var chosen = Number(tieredBtn.getAttribute('data-cx-tiered-answer'));
      var item = TIERED_BANK.find(function (x) { return x.id === qId; });
      if (!item) return;
      var ok = chosen === item.answer;
      recordQuestionResult(item.category, ok, item.categoryLabel);
      toast(ok ? 'إجابة صحيحة (' + item.categoryLabel + ').' : 'إجابة خاطئة؛ تم تحديث أضعف 3 نقاط.', ok ? 'info' : 'warn');
      return;
    }

    clearTimeout(syncTimer);
    syncTimer = setTimeout(safeRenderHub, 140);
  });

  var langSel = document.getElementById('languageSelect');
  if (langSel) langSel.addEventListener('change', injectRuntimeDisclaimers);

  window.addEventListener('DOMContentLoaded', function () {
    safeRenderHub();
    runRetentionChecks();
  });
})();
