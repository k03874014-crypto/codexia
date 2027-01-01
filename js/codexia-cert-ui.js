(function () {
  var CAP_STORAGE_KEY = 'codexia_capstones_v1';
  var WEAK_STORAGE_KEY = 'codexia_weak_areas_v1';
  var QUIZ_HISTORY_KEY = 'codexia_instant_quiz_history_v1';
  var PASS_SCORE_PERCENT = 70;

  var isRendering = false;
  var observerTimer = null;
  var approvedCapstoneTracks = {};

  function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, function (m) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m];
    });
  }

  function readJson(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (_) {
      return fallback;
    }
  }

  function writeJson(key, val) {
    try {
      localStorage.setItem(key, JSON.stringify(val));
    } catch (_) {}
  }

  function notify(msg, type) {
    if (window.CodexiaNotifications && typeof window.CodexiaNotifications.showInAppToast === 'function') {
      window.CodexiaNotifications.showInAppToast(msg, type || 'info');
    } else if (typeof window.showNotice === 'function') {
      window.showNotice('globalNotice', type === 'warn' ? 'warn' : 'ok', msg);
    } else {
      alert(msg);
    }
  }

  function getSupabaseClient() {
    return window.supabaseClient || window.sb || null;
  }

  function buildVerifyUrl(verifyCode) {
    var base = window.location.origin + window.location.pathname.replace(/[^/]*$/, '');
    return base + 'verify.html?verify=' + encodeURIComponent(verifyCode);
  }

  function getVerifiedStudentName() {
    if (window.currentUser) {
      var metaName = window.currentUser.user_metadata && window.currentUser.user_metadata.full_name;
      if (metaName) return String(metaName).trim();
      if (window.currentUser.email) return String(window.currentUser.email).trim();
    }
    if (window.state && window.state.user) {
      if (window.state.user.full_name) return String(window.state.user.full_name).trim();
      if (window.state.user.email) return String(window.state.user.email).trim();
    }
    return '';
  }

  function findCourseCatalogMatch(idOrTitle) {
    var pools = [];
    if (window.state && Array.isArray(window.state.courses)) pools = pools.concat(window.state.courses);
    if (Array.isArray(window.courses)) pools = pools.concat(window.courses);
    for (var i = 0; i < pools.length; i++) {
      var c = pools[i];
      if (!c) continue;
      if (c.id === idOrTitle || c.title === idOrTitle || c.name === idOrTitle) return c;
    }
    return null;
  }

  function getTrackCatalog() {
    var list = [];
    var seen = {};
    var pools = [];
    if (window.state && Array.isArray(window.state.courses)) pools = pools.concat(window.state.courses);
    if (Array.isArray(window.courses)) pools = pools.concat(window.courses);
    for (var i = 0; i < pools.length; i++) {
      var c = pools[i];
      if (!c) continue;
      var id = String(c.id || c.slug || c.title || '');
      if (!id || seen[id]) continue;
      seen[id] = true;
      list.push({ id: id, title: String(c.title || c.name || id) });
    }
    return list;
  }

  function isCapstoneApproved(trackId, title) {
    var keys = [trackId, title].filter(Boolean).map(function (v) { return String(v).toLowerCase(); });
    for (var i = 0; i < keys.length; i++) {
      if (approvedCapstoneTracks[keys[i]]) return true;
    }
    var localCaps = readJson(CAP_STORAGE_KEY, []);
    return localCaps.some(function (cap) {
      if (!cap || String(cap.status || '').toLowerCase() !== 'approved') return false;
      var capTrack = String(cap.track_id || '').toLowerCase();
      var capTitle = String(cap.title || '').toLowerCase();
      return keys.indexOf(capTrack) !== -1 || (title && capTitle === String(title).toLowerCase());
    });
  }

  function getVerifiedAchievements() {
    var items = [];
    var seen = {};

    var completed = (window.state && Array.isArray(window.state.completedCourses))
      ? window.state.completedCourses
      : [];

    for (var i = completed.length - 1; i >= 0; i--) {
      var entry = completed[i];
      if (!entry) continue;
      var id = typeof entry === 'string' ? entry : (entry.id || entry.courseId || ('course_' + i));
      var matched = typeof entry === 'object' ? entry : findCourseCatalogMatch(entry);
      var title = (matched && (matched.title || matched.name)) || (typeof entry === 'string' ? entry : '');
      if (!title) continue;
      var key = 'course:' + id;
      if (seen[key]) continue;
      seen[key] = true;
      items.push({
        type: 'course',
        id: String(id),
        title: String(title),
        scorePercent: matched && matched.scorePercent != null ? Number(matched.scorePercent) : 100,
        capstoneApproved: isCapstoneApproved(id, title)
      });
    }

    var quizHistory = readJson(QUIZ_HISTORY_KEY, []);
    if (Array.isArray(quizHistory)) {
      for (var q = 0; q < quizHistory.length; q++) {
        var attempt = quizHistory[q];
        if (!attempt) continue;
        var pct = Number(attempt.percent != null ? attempt.percent : attempt.scorePercent);
        if (Number.isNaN(pct) || pct < PASS_SCORE_PERCENT) continue;
        var qId = String(attempt.topic || attempt.id || ('quiz_' + q));
        var qTitle = String(attempt.topicLabel || attempt.title || attempt.topic || 'امتحان معتمد');
        var qKey = 'quiz:' + qId;
        if (seen[qKey]) continue;
        seen[qKey] = true;
        items.push({
          type: 'exam',
          id: qId,
          title: qTitle,
          scorePercent: Math.round(pct),
          capstoneApproved: isCapstoneApproved(qId, qTitle)
        });
      }
    }

    return items;
  }

  async function refreshApprovedCapstones() {
    var sb = getSupabaseClient();
    var email = ((window.currentUser && window.currentUser.email) || localStorage.getItem('codexia_user_email') || '').toLowerCase();
    if (!sb || typeof sb.from !== 'function' || !email) return;
    try {
      var res = await sb
        .from('codexia_capstones')
        .select('track_id,title,status')
        .eq('status', 'approved')
        .ilike('student_email', email);
      if (!res.error && Array.isArray(res.data)) {
        approvedCapstoneTracks = {};
        res.data.forEach(function (row) {
          if (row.track_id) approvedCapstoneTracks[String(row.track_id).toLowerCase()] = true;
          if (row.title) approvedCapstoneTracks[String(row.title).toLowerCase()] = true;
        });
      }
    } catch (_) {}
  }

  window.openColoredCertificate = function (cert) {
    var c = cert || {};
    var courseName = c.track_title || c.course_title || c.track_id || 'كورس Codexia';
    var studentName = c.student_name || 'طالب Codexia';
    var score = c.score_percent != null ? c.score_percent : 0;
    var verifyCode = c.verify_code || c.verification_code || '';
    if (!verifyCode) {
      return notify('لا يمكن فتح شهادة بدون رمز تحقق معتمد من الخادم.', 'warn');
    }
    var verifyUrl = c.verify_url || buildVerifyUrl(verifyCode);
    var issuedDate = c.issued_at ? new Date(c.issued_at).toLocaleDateString('ar-EG') : new Date().toLocaleDateString('ar-EG');

    var w = window.open('', '_blank', 'width=1040,height=740');
    if (!w) {
      alert('اسمح بالنوافذ المنبثقة (Pop-ups) لهذا الموقع لفتح الشهادة.');
      return;
    }

    var extraMeta = '<div style="margin-top:12px;font-size:.82rem;color:#93c5fd;">رابط التحقق العام: <a href="' + esc(verifyUrl) + '" target="_blank" style="color:#38bdf8">' + esc(verifyUrl) + '</a></div>';
    if (c.signature) {
      extraMeta += '<div style="margin-top:4px;font-size:.72rem;color:#94a3b8;word-break:break-all;">HMAC: ' + esc(String(c.signature).slice(0, 32)) + '...</div>';
    }

    var doc = '<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8">' +
      '<title>' + esc(verifyCode) + ' - ' + esc(courseName) + '</title>' +
      '<link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800;900&display=swap" rel="stylesheet">' +
      '<style>' +
      '*{box-sizing:border-box;-webkit-print-color-adjust:exact!important;print-color-adjust:exact!important}' +
      'body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px;font-family:"Cairo",sans-serif;background:radial-gradient(circle at top right,#1d4ed8 0%,#091326 52%,#050a14 100%);color:#f8fafc}' +
      '.frame{width:920px;max-width:100%;padding:14px;border-radius:28px;background:linear-gradient(135deg,#38bdf8,#a855f7,#f59e0b,#10b981)}' +
      '.card{position:relative;overflow:hidden;border-radius:20px;padding:44px 48px;background:linear-gradient(160deg,#0b1730 0%,#102447 55%,#0c192e 100%);text-align:center}' +
      '.ribbon{display:inline-block;padding:6px 18px;border-radius:999px;font-weight:800;color:#061021;background:linear-gradient(90deg,#fbbf24,#38bdf8)}' +
      '.student{margin:20px auto 10px;font-size:2.4rem;font-weight:900;color:#fde68a}' +
      '.course-box{margin:14px auto 24px;padding:16px 24px;border-radius:16px;max-width:680px;background:rgba(56,189,248,0.16);border:1.5px solid rgba(251,191,36,0.7)}' +
      '.course-name{font-size:1.6rem;font-weight:900;color:#fff;margin-top:4px}' +
      '.meta{display:flex;justify-content:center;gap:12px;flex-wrap:wrap}' +
      '.pill{padding:8px 14px;border-radius:12px;background:rgba(15,23,42,0.8);border:1px solid rgba(148,163,184,0.35)}' +
      '.btn-print{margin-top:24px;padding:10px 24px;border-radius:12px;border:0;font-weight:800;cursor:pointer;background:linear-gradient(90deg,#10b981,#38bdf8);color:#04101d}' +
      '@media print{.btn-print{display:none}}' +
      '</style></head><body><div class="frame"><div class="card">' +
      '<span class="ribbon">CODEXIA • شهادة إتمام معتمدة</span>' +
      '<h1 style="margin:16px 0 6px;font-size:2rem">شهادة إتمام وإتقان</h1>' +
      '<p style="color:#cbd5e1;margin:0">تشهد منصة Codexia بأن الطالب</p>' +
      '<div class="student">' + esc(studentName) + '</div>' +
      '<p style="color:#cbd5e1;margin:0">قد أتم بنجاح متطلبات الكورس التالي:</p>' +
      '<div class="course-box"><div style="color:#fde68a;font-size:.85rem">اسم الكورس / المسار</div><div class="course-name">' + esc(courseName) + '</div></div>' +
      '<div class="meta"><span class="pill">الدرجة: <strong>' + esc(score) + '%</strong></span><span class="pill">التاريخ: <strong>' + esc(issuedDate) + '</strong></span><span class="pill">ID: ' + esc(verifyCode) + '</span></div>' +
      extraMeta +
      '<button class="btn-print" onclick="window.print()">طباعة / حفظ PDF ملون</button>' +
      '</div></div></body></html>';

    w.document.open();
    w.document.write(doc);
    w.document.close();
  };

  function computeWeakAreas() {
    var map = readJson(WEAK_STORAGE_KEY, {});
    var quizHistory = readJson(QUIZ_HISTORY_KEY, []);

    if (Array.isArray(quizHistory)) {
      quizHistory.forEach(function (item) {
        if (!item) return;
        var topic = item.topicLabel || item.topic || 'امتحان عام';
        var pct = Number(item.percent != null ? item.percent : item.scorePercent);
        if (Number.isNaN(pct)) return;
        if (!map[topic]) map[topic] = { label: topic, attempts: 0, wrongWeight: 0 };
        map[topic].attempts += 1;
        map[topic].wrongWeight += Math.max(0, 100 - pct);
      });
    }

    var list = Object.keys(map).map(function (k) {
      var entry = map[k];
      var avgWrong = entry.attempts ? Math.round(entry.wrongWeight / entry.attempts) : 0;
      return { label: entry.label, attempts: entry.attempts, errorRate: Math.min(100, Math.max(0, avgWrong)) };
    });

    list.sort(function (a, b) { return b.errorRate - a.errorRate; });
    return list.slice(0, 3);
  }

  function renderWeakAreas() {
    var weakEl = document.getElementById('cxWeakAreasText');
    if (!weakEl) return;
    var top3 = computeWeakAreas();
    var nextText = top3.length
      ? 'أضعف 3 نقاط: ' + top3.map(function (w) { return w.label + ' (' + w.errorRate + '%)'; }).join(' • ')
      : 'لا توجد بيانات كافية بعد.';
    if (weakEl.textContent !== nextText) weakEl.textContent = nextText;
  }

  function renderAchievementsSummary() {
    var selectEl = document.getElementById('cxVerifiedCertSelect');
    var issueBtn = document.getElementById('btnIssueCertUi');
    var trackSelect = document.getElementById('cxCapTrackSelect');
    var achievements = getVerifiedAchievements();
    var eligible = achievements.filter(function (a) { return a.capstoneApproved; });

    if (trackSelect) {
      var catalog = getTrackCatalog();
      var options = catalog.length
        ? catalog.map(function (t) { return '<option value="' + esc(t.id) + '">' + esc(t.title) + '</option>'; }).join('')
        : achievements.map(function (a) { return '<option value="' + esc(a.id) + '">' + esc(a.title) + '</option>'; }).join('');
      if (options && trackSelect.innerHTML !== options) trackSelect.innerHTML = options;
    }

    if (selectEl) {
      var nextHtml = !achievements.length
        ? '<option value="">لا يوجد كورس أو امتحان مكتمل بعد</option>'
        : achievements.map(function (a, idx) {
            var capTag = a.capstoneApproved ? 'Capstone معتمد' : 'بانتظار اعتماد Capstone';
            return '<option value="' + idx + '">' + esc(a.title) + ' — ' + esc(capTag) + ' (' + esc(a.scorePercent) + '%)</option>';
          }).join('');
      var nextDisabled = eligible.length === 0;
      if (selectEl.innerHTML !== nextHtml) selectEl.innerHTML = nextHtml;
      if (selectEl.disabled !== nextDisabled) selectEl.disabled = nextDisabled;
    }

    if (issueBtn) {
      var btnDisabled = eligible.length === 0;
      if (issueBtn.disabled !== btnDisabled) issueBtn.disabled = btnDisabled;
      issueBtn.title = eligible.length ? '' : 'يجب إتمام المسار واعتماد مشروع Capstone من المالك أولاً';
    }
  }

  function getCapstones() {
    return readJson(CAP_STORAGE_KEY, []);
  }

  function renderCapstones() {
    var listEl = document.getElementById('cxCapSubmissionsList');
    if (!listEl) return;
    var items = getCapstones();
    if (!items.length) {
      listEl.innerHTML = '<span style="color:var(--text-muted);">لم يتم إرسال مشاريع أو روابط GitHub بعد.</span>';
      return;
    }
    listEl.innerHTML = items.slice(0, 6).map(function (c) {
      var safeTitle = esc(c.title || 'مشروع');
      var safeTrack = esc(c.track_id || 'عام');
      var safeStatus = esc(c.status || 'submitted');
      var repoHtml = c.repoUrl
        ? ' <a href="' + esc(c.repoUrl) + '" target="_blank" rel="noopener noreferrer" style="color:#38bdf8;text-decoration:underline;">GitHub / Demo</a>'
        : '';
      return '<div style="padding:7px 9px;border:1px solid var(--border);border-radius:8px;background:var(--bg-card);display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">' +
        '<div><strong>' + safeTitle + '</strong> <small style="color:var(--text-muted);">(' + safeTrack + ')</small>' + repoHtml + '</div>' +
        '<span class="badge pc-badge">' + safeStatus + '</span></div>';
    }).join('');
  }

  async function syncCapstoneToSupabase(payload) {
    var sb = getSupabaseClient();
    if (!sb || typeof sb.from !== 'function') return false;
    try {
      var res = await sb.from('codexia_capstones').insert([payload]);
      return !res.error;
    } catch (_) {
      return false;
    }
  }

  async function updateCapstoneStatus(id, status) {
    var sb = getSupabaseClient();
    if (!sb || typeof sb.from !== 'function') return;
    try {
      var res = await sb.from('codexia_capstones').update({ status: status }).eq('id', id);
      if (res.error) {
        notify('تعذر تحديث الحالة: ' + res.error.message, 'warn');
        return;
      }
      notify('تم تحديث حالة التسليمة إلى ' + status, 'info');
      await refreshApprovedCapstones();
      safeRefreshUi();
      loadOwnerCapstones();
    } catch (_) {}
  }

  async function loadOwnerCapstones() {
    var host = document.getElementById('ownerCapstonesList');
    if (!host) return;
    var sb = getSupabaseClient();
    if (!sb || typeof sb.from !== 'function') {
      host.textContent = 'عميل Supabase غير جاهز.';
      return;
    }

    try {
      var res = await sb
        .from('codexia_capstones')
        .select('id,student_email,track_id,title,repo_url,notes,status,created_at')
        .order('created_at', { ascending: false })
        .limit(30);

      if (res.error) {
        host.textContent = 'تعذر تحميل التسليمات: ' + res.error.message;
        return;
      }

      var rows = res.data || [];
      if (!rows.length) {
        host.textContent = 'لا توجد تسليمات حتى الآن.';
        return;
      }

      host.innerHTML = rows.map(function (r) {
        var link = r.repo_url
          ? '<a href="' + esc(r.repo_url) + '" target="_blank" rel="noopener noreferrer" style="color:#38bdf8;text-decoration:underline;">GitHub / Demo</a>'
          : 'بدون رابط';
        return '<div style="padding:8px;border:1px solid var(--border);border-radius:8px;background:var(--bg-card);display:flex;flex-direction:column;gap:4px;">' +
          '<div><strong>' + esc(r.title || '') + '</strong> — <span>' + esc(r.student_email || '') + '</span></div>' +
          '<small>المسار: ' + esc(r.track_id || '-') + ' | ' + link + ' | الحالة: ' + esc(r.status || 'submitted') + '</small>' +
          (r.notes ? '<div style="font-size:0.75rem;color:var(--text-muted);">' + esc(r.notes) + '</div>' : '') +
          '<div style="display:flex;gap:6px;margin-top:4px;">' +
            '<button type="button" class="btn btn-success" data-cap-id="' + esc(r.id) + '" data-cap-status="approved">اعتماد</button>' +
            '<button type="button" class="btn btn-warn" data-cap-id="' + esc(r.id) + '" data-cap-status="revision">طلب تعديل</button>' +
          '</div>' +
        '</div>';
      }).join('');
    } catch (_) {}
  }

  function mountDashboardHub() {
    var dashHost = document.getElementById('dashContentArea');
    if (!dashHost || !dashHost.parentElement || document.getElementById('cxGrowthHubBox')) return;

    var box = document.createElement('div');
    box.id = 'cxGrowthHubBox';
    box.style.cssText = 'margin-top:14px;padding:12px;border:1px solid var(--border);border-radius:12px;background:var(--bg-surface);display:flex;flex-direction:column;gap:12px;';

    box.innerHTML =
      '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">' +
        '<div><strong style="font-size:0.86rem;">الشهادات الموثقة (يتطلب اعتماد Capstone)</strong><div id="cxWeakAreasText" style="font-size:0.74rem;color:var(--text-muted);margin-top:2px;">جاري احتساب أضعف 3 نقاط...</div></div>' +
        '<div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">' +
          '<select id="cxVerifiedCertSelect" style="padding:6px 8px;border-radius:8px;border:1px solid var(--border);background:var(--bg-card);color:var(--text-main);font-size:0.76rem;"></select>' +
          '<button type="button" class="btn btn-success" id="btnIssueCertUi" disabled>إصدار شهادة إتمام</button>' +
        '</div>' +
      '</div>' +
      '<div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;">' +
        '<input type="text" id="cxWeakTopicInput" placeholder="موضوع للتدريب / خطأ (مثال: Async JS)" style="flex:1;min-width:160px;padding:5px 8px;border-radius:8px;border:1px solid var(--border);background:var(--bg-card);color:var(--text-main);" />' +
        '<input type="number" id="cxWeakErrorInput" min="0" max="100" placeholder="نسبة الخطأ %" style="width:110px;padding:5px 8px;border-radius:8px;border:1px solid var(--border);background:var(--bg-card);color:var(--text-main);" />' +
        '<button type="button" class="btn" id="btnLogWeakArea">تحديث نقاط الضعف</button>' +
      '</div>' +
      '<div style="padding-top:10px;border-top:1px solid var(--border);display:grid;gap:8px;">' +
        '<strong style="font-size:0.84rem;">تسليمات مشروع Capstone (شرط أساسي لإتمام المسار)</strong>' +
        '<select id="cxCapTrackSelect" style="padding:6px 8px;border-radius:8px;border:1px solid var(--border);background:var(--bg-card);color:var(--text-main);"></select>' +
        '<input type="text" id="cxCapTitle" placeholder="عنوان المشروع النهائي (مثال: Codexia)" style="padding:6px 8px;border-radius:8px;border:1px solid var(--border);background:var(--bg-card);color:var(--text-main);" />' +
        '<input type="url" id="cxCapRepo" placeholder="رابط GitHub أو Demo (https://github.com/...)" style="padding:6px 8px;border-radius:8px;border:1px solid var(--border);background:var(--bg-card);color:var(--text-main);" />' +
        '<textarea id="cxCapNotes" rows="2" placeholder="شرح مختصر للتسليمة أو ملاحظات..." style="padding:6px 8px;border-radius:8px;border:1px solid var(--border);background:var(--bg-card);color:var(--text-main);"></textarea>' +
        '<button type="button" class="btn btn-primary" id="btnSubmitCapstone">إرسال التسليمة</button>' +
        '<div id="cxCapSubmissionsList" style="display:grid;gap:6px;font-size:0.75rem;"></div>' +
      '</div>';

    dashHost.parentElement.appendChild(box);
    renderCapstones();

    var weakBtn = document.getElementById('btnLogWeakArea');
    if (weakBtn) {
      weakBtn.addEventListener('click', function () {
        var topic = ((document.getElementById('cxWeakTopicInput') || {}).value || '').trim();
        var errVal = Number((document.getElementById('cxWeakErrorInput') || {}).value);
        if (!topic || Number.isNaN(errVal)) return notify('أدخل اسم الموضوع ونسبة الخطأ.', 'warn');
        var map = readJson(WEAK_STORAGE_KEY, {});
        map[topic] = { label: topic, attempts: 1, wrongWeight: Math.min(100, Math.max(0, errVal)) };
        writeJson(WEAK_STORAGE_KEY, map);
        safeRefreshUi();
        notify('تم تحديث نقاط الضعف.', 'info');
      });
    }

    var submitBtn = document.getElementById('btnSubmitCapstone');
    if (submitBtn) {
      submitBtn.addEventListener('click', async function () {
        var trackId = ((document.getElementById('cxCapTrackSelect') || {}).value || '').trim();
        var title = ((document.getElementById('cxCapTitle') || {}).value || '').trim();
        var repoUrl = ((document.getElementById('cxCapRepo') || {}).value || '').trim();
        var notes = ((document.getElementById('cxCapNotes') || {}).value || '').trim();
        if (!title) return notify('اكتب عنوان المشروع أولاً.', 'warn');

        var studentEmail = (window.currentUser && window.currentUser.email) || localStorage.getItem('codexia_user_email') || 'guest';
        var entry = {
          id: 'cap_' + Date.now(),
          student_email: studentEmail,
          track_id: trackId || 'general',
          title: title,
          repoUrl: repoUrl,
          notes: notes,
          status: 'submitted',
          created_at: new Date().toISOString()
        };

        var list = readJson(CAP_STORAGE_KEY, []);
        list.unshift(entry);
        writeJson(CAP_STORAGE_KEY, list);

        var synced = await syncCapstoneToSupabase({
          student_email: studentEmail,
          track_id: trackId || 'general',
          title: title,
          repo_url: repoUrl,
          notes: notes,
          status: 'submitted'
        });

        document.getElementById('cxCapTitle').value = '';
        document.getElementById('cxCapRepo').value = '';
        document.getElementById('cxCapNotes').value = '';
        renderCapstones();
        if (synced) loadOwnerCapstones();
        notify(synced ? 'تم إرسال التسليمة ومزامنتها مع Supabase.' : 'تم حفظ التسليمة محلياً.', 'info');
      });
    }
  }

  function safeRefreshUi() {
    if (isRendering) return;
    isRendering = true;
    try {
      mountDashboardHub();
      renderWeakAreas();
      renderAchievementsSummary();
    } finally {
      isRendering = false;
    }
  }

  document.addEventListener('click', async function (e) {
    var statusBtn = e.target && e.target.closest('[data-cap-id][data-cap-status]');
    if (statusBtn) {
      await updateCapstoneStatus(statusBtn.getAttribute('data-cap-id'), statusBtn.getAttribute('data-cap-status'));
      return;
    }

    if (e.target && e.target.closest('#btnRefreshOwnerCapstones')) {
      loadOwnerCapstones();
      return;
    }

    if (e.target && e.target.closest('[data-view="owner"], #navOwnerBtn')) {
      setTimeout(loadOwnerCapstones, 150);
    }

    if (e.target && e.target.closest('[data-view="dashboard"], .nav-btn')) {
      setTimeout(async function () {
        await refreshApprovedCapstones();
        safeRefreshUi();
      }, 80);
    }

    var btn = e.target && e.target.closest('#btnIssueCertUi');
    if (!btn) return;
    e.preventDefault();

    var studentName = getVerifiedStudentName();
    if (!studentName) return notify('سجّل الدخول بحسابك أولاً لإصدار شهادة معتمدة.', 'warn');

    var achievements = getVerifiedAchievements();
    var selectEl = document.getElementById('cxVerifiedCertSelect');
    var selectedIdx = selectEl ? Number(selectEl.value) : 0;
    var chosen = achievements[selectedIdx] || achievements[0];
    if (!chosen) return notify('لا يوجد مسار مؤهل لإصدار شهادة.', 'warn');

    await refreshApprovedCapstones();
    if (!isCapstoneApproved(chosen.id, chosen.title)) {
      return notify('لا يمكن إصدار الشهادة قبل اعتماد مشروع Capstone لهذا المسار من المالك.', 'warn');
    }

    var sb = getSupabaseClient();
    if (!sb || !sb.functions || typeof sb.functions.invoke !== 'function') {
      return notify('خدمة إصدار الشهادات غير متاحة حالياً.', 'warn');
    }

    var fnRes = await sb.functions.invoke('verify-and-issue-cert', {
      body: { track_id: chosen.id, student_name: studentName }
    });

    var payload = fnRes && fnRes.data;
    var code = payload && payload.cert && (payload.cert.verify_code || payload.cert.verification_code);
    if (fnRes.error || !payload || !payload.ok || !code) {
      var msg = (payload && payload.error) || (fnRes.error && fnRes.error.message) || 'تعذر التحقق من الإتمام في قاعدة البيانات.';
      return notify(msg, 'warn');
    }

    var certObj = Object.assign({}, payload.cert, { verify_url: payload.cert.verify_url || buildVerifyUrl(code) });
    window.openColoredCertificate(certObj);
    notify('تم إصدار الشهادة الموثقة: ' + code, 'info');
  });

  window.addEventListener('DOMContentLoaded', async function () {
    await refreshApprovedCapstones();
    safeRefreshUi();
    if (document.body) {
      var observer = new MutationObserver(function () {
        if (isRendering) return;
        clearTimeout(observerTimer);
        observerTimer = setTimeout(safeRefreshUi, 350);
      });
      observer.observe(document.body, { childList: true, subtree: true });
    }
  });
})();
