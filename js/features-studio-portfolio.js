/// Codexia Phase 2-3 Studio & Portfolio: Simulation Limits, Forkable Sandbox, Capstones, Public Portfolio
(function (global) {
  'use strict';

  const SIMULATION_NOTES = {
    cpp: 'محاكاة تعليمية سريعة لـ C++: مناسبة للخوارزميات الأساسية، وقد تختلف حدود الذاكرة أو المكتبات الخارجية عن الكومبايلر المحلي.',
    csharp: 'محاكاة تعليمية سريعة لـ C#: تدعم المنطق الأساسي، ولا تعادل بيئة .NET الكاملة أو مشاريع الواجهات.',
    dart: 'محاكاة تعليمية سريعة لـ Dart: مناسبة لاختبار الدوال والمنطق، وليست بيئة تشغيل كاملة لتطبيقات Flutter.'
  };

  function getSupabaseClient() {
    if (global.supabaseClient) return global.supabaseClient;
    if (global.CODEXIA_CLOUD && global.CODEXIA_CLOUD.client) return global.CODEXIA_CLOUD.client;
    return null;
  }

  function getSimulationNotice(language) {
    const key = String(language || '').trim().toLowerCase();
    if (key === 'c++' || key === 'cpp') return { simulated: true, message: SIMULATION_NOTES.cpp };
    if (key === 'c#' || key === 'cs' || key === 'csharp') return { simulated: true, message: SIMULATION_NOTES.csharp };
    if (key === 'dart' || key === 'flutter') return { simulated: true, message: SIMULATION_NOTES.dart };
    return { simulated: false, message: '' };
  }

  function generateSlug(prefix = 'snip') {
    const rand = Math.random().toString(36).substring(2, 7);
    const time = Date.now().toString(36).slice(-4);
    return `${prefix}-${time}${rand}`;
  }

  async function saveSnippet({ language, title, code, authorName = 'Student', authorEmail = null, forkedFrom = null }) {
    if (!code || !language) throw new Error('اللغة والكود مطلوبان لحفظ اللقطة');

    const slug = generateSlug('snip');
    const payload = {
      share_slug: slug,
      forked_from: forkedFrom || null,
      author_name: String(authorName || 'Student').trim(),
      author_email: authorEmail ? String(authorEmail).trim().toLowerCase() : null,
      language: String(language).trim().toLowerCase(),
      title: String(title || 'Untitled Snippet').trim(),
      code: String(code),
      fork_count: 0
    };

    const client = getSupabaseClient();
    if (client) {
      const { data, error } = await client
        .from('codexia_snippets')
        .insert(payload)
        .select()
        .single();
      if (!error && data) {
        return { ...data, share_url: buildSnippetUrl(data.share_slug) };
      }
    }

    return { ...payload, share_url: buildSnippetUrl(slug), offline: true };
  }

  async function loadSnippet(shareSlug) {
    const cleanSlug = String(shareSlug || '').trim();
    if (!cleanSlug) return null;

    const client = getSupabaseClient();
    if (!client) return null;

    const { data, error } = await client
      .from('codexia_snippets')
      .select('*')
      .eq('share_slug', cleanSlug)
      .maybeSingle();

    return error ? null : data;
  }

  async function forkSnippet(shareSlug, newAuthorName = 'Student', newAuthorEmail = null) {
    const source = await loadSnippet(shareSlug);
    if (!source) throw new Error('اللقطة المطلوبة غير موجودة');

    const forked = await saveSnippet({
      language: source.language,
      title: `${source.title} (Fork)`,
      code: source.code,
      authorName: newAuthorName,
      authorEmail: newAuthorEmail,
      forkedFrom: source.id
    });

    const client = getSupabaseClient();
    if (client && source.id) {
      const nextCount = (Number(source.fork_count) || 0) + 1;
      await client
        .from('codexia_snippets')
        .update({ fork_count: nextCount })
        .eq('id', source.id);
    }

    return forked;
  }

  function buildSnippetUrl(shareSlug) {
    const url = new URL(global.location.href);
    url.searchParams.set('snippet', shareSlug);
    return url.toString();
  }

  async function submitCapstone({ studentEmail, trackSlug, githubUrl = '', snippetSlug = '', notes = '' }) {
    if (!studentEmail || !trackSlug) throw new Error('البريد الإلكتروني والمسار مطلوبان');
    if (!githubUrl && !snippetSlug) throw new Error('أدخل رابط GitHub أو كود لقطة من Studio');

    const payload = {
      student_email: String(studentEmail).trim().toLowerCase(),
      track_slug: String(trackSlug).trim(),
      github_url: githubUrl ? String(githubUrl).trim() : null,
      snippet_slug: snippetSlug ? String(snippetSlug).trim() : null,
      notes: String(notes || '').trim(),
      status: 'pending'
    };

    const client = getSupabaseClient();
    if (client) {
      const { data, error } = await client
        .from('codexia_capstone_submissions')
        .insert(payload)
        .select()
        .single();
      if (!error && data) return data;
    }

    return { ...payload, submitted_at: new Date().toISOString(), offline: true };
  }

  async function getPublicPortfolioData(studentEmail) {
    const email = String(studentEmail || '').trim().toLowerCase();
    const client = getSupabaseClient();
    if (!client || !email) {
      return { email, certificates: [], snippets: [], capstones: [] };
    }

    const [certsRes, snippetsRes, capstonesRes] = await Promise.all([
      client.from('codexia_certificates').select('*').eq('student_email', email).order('issued_at', { ascending: false }),
      client.from('codexia_snippets').select('*').eq('author_email', email).order('created_at', { ascending: false }),
      client.from('codexia_capstone_submissions').select('*').eq('student_email', email).order('submitted_at', { ascending: false })
    ]);

    return {
      email,
      certificates: certsRes.data || [],
      snippets: snippetsRes.data || [],
      capstones: capstonesRes.data || []
    };
  }

  global.CodexiaStudioPortfolio = {
    getSimulationNotice,
    saveSnippet,
    loadSnippet,
    forkSnippet,
    buildSnippetUrl,
    submitCapstone,
    getPublicPortfolioData
  };
})(window);
