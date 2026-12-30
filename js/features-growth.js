/// Codexia Phase 1 Growth: Paywall Preview, Verifiable Certificates, Referral Codes
(function (global) {
  'use strict';

  const STORAGE_REF_KEY = 'codexia_applied_referral_v1';

  function getSupabaseClient() {
    if (global.supabaseClient) return global.supabaseClient;
    if (global.CODEXIA_CLOUD && global.CODEXIA_CLOUD.client) return global.CODEXIA_CLOUD.client;
    return null;
  }

  function generateVerificationCode(prefix = 'CX') {
    const rand = Math.random().toString(36).substring(2, 6).toUpperCase();
    const timePart = Date.now().toString(36).slice(-4).toUpperCase();
    return `${prefix}-${timePart}${rand}`;
  }

  function buildPaywallPreview(course = {}) {
    const title = course.title || 'مسار تدريبي';
    const previewLessons = Array.isArray(course.previewLessons) && course.previewLessons.length
      ? course.previewLessons.slice(0, 1)
      : [{ title: 'مقدمة مجانية ومعاينة المنهج', duration: '06:30' }];

    const sampleQuestion = course.sampleQuestion || {
      prompt: 'سؤال تجريبي: ما الهدف الأساسي من فصل طبقة البيانات عن الواجهة؟',
      options: ['تقليل الصيانة وتسهيل التوسع', 'زيادة حجم الملفات', 'إلغاء التحقق'],
      answerIndex: 0
    };

    return {
      courseTitle: title,
      previewLessons,
      notesExcerpt: course.notesExcerpt || 'ملخص سريع لأهم المفاهيم الأساسية قبل الاشتراك الكامل.',
      sampleQuestion,
      isLockedForFullAccess: true
    };
  }

  function renderPaywallPreviewHTML(course = {}) {
    const preview = buildPaywallPreview(course);
    const optionsHtml = preview.sampleQuestion.options
      .map(
        (opt, idx) =>
          `<button type="button" class="cx-preview-opt" data-preview-opt="${idx}" data-correct="${idx === preview.sampleQuestion.answerIndex}">${escapeHtml(opt)}</button>`
      )
      .join('');

    return `
      <section class="cx-paywall-preview" dir="rtl">
        <div class="cx-paywall-badge">معاينة مجانية قبل الدفع</div>
        <h3>${escapeHtml(preview.courseTitle)}</h3>
        <p class="cx-paywall-notes">${escapeHtml(preview.notesExcerpt)}</p>
        <div class="cx-preview-lesson">
          <strong>أول درس مفتوح:</strong> ${escapeHtml(preview.previewLessons[0].title)}
          <span>(${escapeHtml(preview.previewLessons[0].duration || 'معاينة')})</span>
        </div>
        <div class="cx-preview-quiz">
          <p><strong>عينة امتحان:</strong> ${escapeHtml(preview.sampleQuestion.prompt)}</p>
          <div class="cx-preview-options">${optionsHtml}</div>
          <div class="cx-preview-feedback" aria-live="polite"></div>
        </div>
      </section>
    `;
  }

  async function issueCertificate({ studentEmail, studentName, trackTitle, scorePercent = 100, metadata = {} }) {
    if (!studentEmail || !studentName || !trackTitle) {
      throw new Error('بيانات الشهادة غير مكتملة');
    }

    const verificationCode = generateVerificationCode('CX');
    const payload = {
      verification_code: verificationCode,
      student_email: String(studentEmail).trim().toLowerCase(),
      student_name: String(studentName).trim(),
      track_title: String(trackTitle).trim(),
      score_percent: Number(scorePercent) || 0,
      metadata
    };

    const client = getSupabaseClient();
    if (client) {
      const { data, error } = await client
        .from('codexia_certificates')
        .insert(payload)
        .select()
        .single();
      if (!error && data) return data;
    }

    return {
      ...payload,
      issued_at: new Date().toISOString(),
      verify_url: getVerifyUrl(verificationCode),
      offline: true
    };
  }

  async function verifyCertificate(code) {
    const cleanCode = String(code || '').trim().toUpperCase();
    if (!cleanCode) return { valid: false, reason: 'EMPTY_CODE' };

    const client = getSupabaseClient();
    if (!client) return { valid: false, reason: 'NO_CLIENT' };

    const { data, error } = await client
      .from('codexia_certificates')
      .select('*')
      .eq('verification_code', cleanCode)
      .maybeSingle();

    if (error || !data) {
      return { valid: false, reason: 'NOT_FOUND' };
    }

    return { valid: true, certificate: data, verify_url: getVerifyUrl(data.verification_code) };
  }

  function getVerifyUrl(code) {
    const url = new URL(global.location.href);
    url.searchParams.set('verify', String(code || '').trim().toUpperCase());
    return url.toString();
  }

  function openPrintableCertificate(cert) {
    const verifyUrl = cert.verify_url || getVerifyUrl(cert.verification_code);
    const win = global.open('', '_blank', 'width=860,height=620');
    if (!win) return false;

    const issuedDate = cert.issued_at ? new Date(cert.issued_at).toLocaleDateString('ar-EG') : '';
    win.document.write(`
      <!doctype html>
      <html lang="ar" dir="rtl">
      <head>
        <meta charset="utf-8" />
        <title>شهادة إتمام - ${escapeHtml(cert.verification_code)}</title>
        <style>
          body { font-family: system-ui, -apple-system, sans-serif; background: #f4f6f9; padding: 32px; }
          .cert { max-width: 760px; margin: auto; background: #fff; border: 6px solid #1e293b; border-radius: 16px; padding: 40px; text-align: center; }
          .code { font-family: monospace; background: #f1f5f9; padding: 6px 12px; border-radius: 8px; display: inline-block; margin-top: 12px; }
          .meta { color: #475569; margin-top: 20px; font-size: 14px; }
          @media print { body { background: #fff; padding: 0; } .no-print { display: none; } }
        </style>
      </head>
      <body>
        <div class="cert">
          <h1>شهادة إتمام مسار تعليمي</h1>
          <p>تُمنح هذه الشهادة إلى</p>
          <h2>${escapeHtml(cert.student_name)}</h2>
          <p>عن إتمام مسار <strong>${escapeHtml(cert.track_title)}</strong> بنسبة <strong>${escapeHtml(String(cert.score_percent))}%</strong></p>
          <div class="code">Verification ID: ${escapeHtml(cert.verification_code)}</div>
          <div class="meta">تاريخ الإصدار: ${escapeHtml(issuedDate)} | رابط التحقق: ${escapeHtml(verifyUrl)}</div>
          <div class="no-print" style="margin-top:24px;">
            <button onclick="window.print()">طباعة / حفظ PDF</button>
          </div>
        </div>
      </body>
      </html>
    `);
    win.document.close();
    return true;
  }

  async function createOrGetReferralCode(referrerEmail, discountPercent = 10, rewardXp = 150) {
    const email = String(referrerEmail || '').trim().toLowerCase();
    if (!email) throw new Error('البريد الإلكتروني مطلوب لإنشاء كود الإحالة');

    const client = getSupabaseClient();
    if (client) {
      const { data: existing } = await client
        .from('codexia_referrals')
        .select('*')
        .eq('referrer_email', email)
        .limit(1)
        .maybeSingle();
      if (existing) return existing;

      const code = generateVerificationCode('REF');
      const { data, error } = await client
        .from('codexia_referrals')
        .insert({
          referral_code: code,
          referrer_email: email,
          discount_percent: discountPercent,
          reward_xp: rewardXp,
          status: 'pending'
        })
        .select()
        .single();
      if (!error && data) return data;
    }

    return {
      referral_code: generateVerificationCode('REF'),
      referrer_email: email,
      discount_percent: discountPercent,
      reward_xp: rewardXp,
      status: 'pending'
    };
  }

  async function applyReferralCode(code, referredEmail) {
    const cleanCode = String(code || '').trim().toUpperCase();
    if (!cleanCode) return { ok: false, message: 'أدخل كود الإحالة أولاً' };

    const client = getSupabaseClient();
    if (client) {
      const { data: refRow, error } = await client
        .from('codexia_referrals')
        .select('*')
        .eq('referral_code', cleanCode)
        .maybeSingle();

      if (error || !refRow) {
        return { ok: false, message: 'كود الإحالة غير صحيح' };
      }

      if (referredEmail && refRow.referrer_email === String(referredEmail).trim().toLowerCase()) {
        return { ok: false, message: 'لا يمكن استخدام كود الإحالة الخاص بك' };
      }

      await client
        .from('codexia_referrals')
        .update({
          referred_email: referredEmail ? String(referredEmail).trim().toLowerCase() : refRow.referred_email,
          status: 'redeemed',
          redeemed_at: new Date().toISOString()
        })
        .eq('id', refRow.id);

      localStorage.setItem(STORAGE_REF_KEY, JSON.stringify(refRow));
      return { ok: true, referral: refRow };
    }

    return { ok: false, message: 'تعذر التحقق من كود الإحالة حالياً' };
  }

  function getAppliedReferral() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_REF_KEY) || 'null');
    } catch {
      return null;
    }
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  document.addEventListener('click', (event) => {
    const optBtn = event.target.closest('[data-preview-opt]');
    if (!optBtn) return;
    const container = optBtn.closest('.cx-paywall-preview');
    const feedback = container && container.querySelector('.cx-preview-feedback');
    if (!feedback) return;

    const isCorrect = optBtn.getAttribute('data-correct') === 'true';
    feedback.textContent = isCorrect
      ? 'إجابة صحيحة — هذا أسلوب الأسئلة التفاعلية داخل الكورس.'
      : 'محاولة جيدة — راجع الشرح التفصيلي داخل الكورس الكامل.';
  });

  global.CodexiaGrowth = {
    buildPaywallPreview,
    renderPaywallPreviewHTML,
    issueCertificate,
    verifyCertificate,
    getVerifyUrl,
    openPrintableCertificate,
    createOrGetReferralCode,
    applyReferralCode,
    getAppliedReferral
  };
})(window);
