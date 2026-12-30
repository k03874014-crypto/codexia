// Codexia Phase 2 Learning: Question Bank & Weak Areas, Lesson Auto-Grading, English Lab SRS
(function (global) {
  'use strict';

  const STORAGE_COMPLETED_LESSONS_KEY = 'codexia_completed_lessons_v1';
  const STORAGE_LOCAL_ATTEMPTS_KEY = 'codexia_quiz_attempts_local_v1';

  function getSupabaseClient() {
    if (global.supabaseClient) return global.supabaseClient;
    if (global.CODEXIA_CLOUD && global.CODEXIA_CLOUD.client) return global.CODEXIA_CLOUD.client;
    return null;
  }

  function normalizeEmail(email) {
    return String(email || '').trim().toLowerCase();
  }

  function getLocalAttempts() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_LOCAL_ATTEMPTS_KEY) || '[]');
    } catch {
      return [];
    }
  }

  function saveLocalAttempt(attempt) {
    const list = getLocalAttempts();
    list.push(attempt);
    localStorage.setItem(STORAGE_LOCAL_ATTEMPTS_KEY, JSON.stringify(list.slice(-500)));
  }

  async function recordQuizAttempt({ studentEmail, questionId, category = 'concept', isCorrect }) {
    const cleanCategory = ['concept', 'code', 'term'].includes(category) ? category : 'concept';
    const attempt = {
      student_email: normalizeEmail(studentEmail || 'guest'),
      question_id: questionId || null,
      category: cleanCategory,
      is_correct: Boolean(isCorrect),
      attempted_at: new Date().toISOString()
    };

    saveLocalAttempt(attempt);

    const client = getSupabaseClient();
    if (client && questionId && studentEmail) {
      await client.from('codexia_quiz_attempts').insert({
        student_email: attempt.student_email,
        question_id: questionId,
        category: cleanCategory,
        is_correct: attempt.is_correct
      });
    }

    return attempt;
  }

  function computeWeakAreas(attempts = [], topN = 3) {
    const stats = {
      concept: { total: 0, wrong: 0, label: 'المفاهيم النظرية' },
      code: { total: 0, wrong: 0, label: 'كتابة وقراءة الكود' },
      term: { total: 0, wrong: 0, label: 'المصطلحات التقنية' }
    };

    for (const row of attempts) {
      const cat = stats[row.category] ? row.category : 'concept';
      stats[cat].total += 1;
      if (!row.is_correct) stats[cat].wrong += 1;
    }

    return Object.entries(stats)
      .map(([category, s]) => ({
        category,
        label: s.label,
        total: s.total,
        wrong: s.wrong,
        errorRate: s.total > 0 ? Math.round((s.wrong / s.total) * 100) : 0
      }))
      .sort((a, b) => b.errorRate - a.errorRate || b.wrong - a.wrong)
      .slice(0, topN);
  }

  async function getWeakAreasForStudent(studentEmail, topN = 3) {
    const email = normalizeEmail(studentEmail);
    const client = getSupabaseClient();

    if (client && email) {
      const { data, error } = await client
        .from('codexia_quiz_attempts')
        .select('category, is_correct')
        .eq('student_email', email);

      if (!error && Array.isArray(data) && data.length > 0) {
        return computeWeakAreas(data, topN);
      }
    }

    const localFiltered = email
      ? getLocalAttempts().filter((item) => item.student_email === email)
      : getLocalAttempts();

    return computeWeakAreas(localFiltered, topN);
  }

  function evaluateLessonChallenge(challenge = {}, studentAnswer = '') {
    const mode = challenge.type || 'choice';
    const normalized = String(studentAnswer || '').trim().toLowerCase();

    if (mode === 'choice') {
      const expected = String(challenge.expected || '').trim().toLowerCase();
      return { passed: normalized === expected, reason: normalized === expected ? 'PASSED' : 'MISMATCH' };
    }

    if (mode === 'output') {
      const expectedLines = String(challenge.expectedOutput || '')
        .trim()
        .replace(/\r\n/g, '\n')
        .toLowerCase();
      const actualLines = String(studentAnswer || '')
        .trim()
        .replace(/\r\n/g, '\n')
        .toLowerCase();
      return { passed: actualLines === expectedLines, reason: actualLines === expectedLines ? 'PASSED' : 'OUTPUT_DIFF' };
    }

    if (mode === 'code_contains') {
      const requiredTokens = Array.isArray(challenge.requiredTokens) ? challenge.requiredTokens : [];
      const passed = requiredTokens.every((tok) => normalized.includes(String(tok).toLowerCase()));
      return { passed, reason: passed ? 'PASSED' : 'MISSING_TOKEN' };
    }

    return { passed: normalized.length > 0, reason: 'ACK' };
  }

  function getCompletedLessons() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_COMPLETED_LESSONS_KEY) || '[]');
    } catch {
      return [];
    }
  }

  function completeLessonWithChallenge(lessonId, challenge, studentAnswer) {
    const cleanId = String(lessonId || '').trim();
    if (!cleanId) return { ok: false, message: 'معرف الدرس غير صالح' };

    const result = evaluateLessonChallenge(challenge, studentAnswer);
    if (!result.passed) {
      return { ok: false, passed: false, message: 'لم يجتز التحدي بعد — راجع المطلوب وأعد المحاولة.' };
    }

    const list = new Set(getCompletedLessons());
    list.add(cleanId);
    const updated = Array.from(list);
    localStorage.setItem(STORAGE_COMPLETED_LESSONS_KEY, JSON.stringify(updated));

    return { ok: true, passed: true, completedLessons: updated };
  }

  function calculateNextSrsSchedule(current = {}, quality = 4) {
    const q = Math.max(0, Math.min(5, Number(quality) || 0));
    let repetitions = Number(current.repetitions) || 0;
    let intervalDays = Number(current.interval_days) || 1;
    let easeFactor = Number(current.ease_factor) || 2.5;

    if (q < 3) {
      repetitions = 0;
      intervalDays = 1;
    } else {
      if (repetitions === 0) intervalDays = 1;
      else if (repetitions === 1) intervalDays = 3;
      else if (repetitions === 2) intervalDays = 7;
      else intervalDays = Math.round(intervalDays * easeFactor);
      repetitions += 1;
    }

    easeFactor = Math.max(
      1.3,
      Number((easeFactor + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02))).toFixed(2))
    );

    const nextReviewAt = new Date(Date.now() + intervalDays * 24 * 60 * 60 * 1000).toISOString();
    return {
      repetitions,
      interval_days: intervalDays,
      ease_factor: easeFactor,
      next_review_at: nextReviewAt
    };
  }

  async function upsertSrsTerm({ studentEmail, termKey, term, definitionAr, exampleEn = '', quality = 4 }) {
    const email = normalizeEmail(studentEmail);
    const client = getSupabaseClient();
    let existing = null;

    if (client && email) {
      const { data } = await client
        .from('codexia_srs_queue')
        .select('*')
        .eq('student_email', email)
        .eq('term_key', termKey)
        .maybeSingle();
      existing = data;
    }

    const schedule = calculateNextSrsSchedule(existing || {}, quality);
    const row = {
      student_email: email || 'guest',
      term_key: termKey,
      term,
      definition_ar: definitionAr,
      example_en: exampleEn,
      ...schedule,
      updated_at: new Date().toISOString()
    };

    if (client && email) {
      const { data, error } = await client
        .from('codexia_srs_queue')
        .upsert(row, { onConflict: 'student_email,term_key' })
        .select()
        .single();
      if (!error && data) return data;
    }

    return row;
  }

  async function getDueSrsTerms(studentEmail) {
    const email = normalizeEmail(studentEmail);
    const client = getSupabaseClient();
    if (!client || !email) return [];

    const { data, error } = await client
      .from('codexia_srs_queue')
      .select('*')
      .eq('student_email', email)
      .lte('next_review_at', new Date().toISOString())
      .order('next_review_at', { ascending: true });

    return error || !Array.isArray(data) ? [] : data;
  }

  function speakEnglishTerm(text, rate = 0.95) {
    if (!('speechSynthesis' in global) || !text) return false;
    global.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(String(text));
    utterance.lang = 'en-US';
    utterance.rate = rate;
    global.speechSynthesis.speak(utterance);
    return true;
  }

  global.CodexiaLearning = {
    recordQuizAttempt,
    computeWeakAreas,
    getWeakAreasForStudent,
    evaluateLessonChallenge,
    getCompletedLessons,
    completeLessonWithChallenge,
    calculateNextSrsSchedule,
    upsertSrsTerm,
    getDueSrsTerms,
    speakEnglishTerm
  };
})(window);
// Spaced repetition (English Lab), graded question bank, weak-area analysis, lesson auto-grading
