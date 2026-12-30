/// Codexia Phase 3 Notifications: Smart Streak Reminders & Support Ticket Alerts
(function (global) {
  'use strict';

  const STORAGE_STREAK_KEY = 'codexia_streak_state_v1';
  const STORAGE_SEEN_TICKETS_KEY = 'codexia_seen_ticket_replies_v1';

  function getSupabaseClient() {
    if (global.supabaseClient) return global.supabaseClient;
    if (global.CODEXIA_CLOUD && global.CODEXIA_CLOUD.client) return global.CODEXIA_CLOUD.client;
    return null;
  }

  function getTodayKey() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function getStreakState() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_STREAK_KEY) || '{}');
    } catch {
      return {};
    }
  }

  function recordDailyActivity() {
    const today = getTodayKey();
    const prev = getStreakState();

    if (prev.lastActiveDate === today) {
      return prev;
    }

    const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const yKey = `${yesterday.getFullYear()}-${String(yesterday.getMonth() + 1).padStart(2, '0')}-${String(yesterday.getDate()).padStart(2, '0')}`;

    const nextStreak = prev.lastActiveDate === yKey ? (Number(prev.streakCount) || 0) + 1 : 1;
    const nextState = {
      streakCount: nextStreak,
      lastActiveDate: today,
      updatedAt: new Date().toISOString()
    };

    localStorage.setItem(STORAGE_STREAK_KEY, JSON.stringify(nextState));
    return nextState;
  }

  function getStreakReminder() {
    const state = getStreakState();
    const today = getTodayKey();
    const streakCount = Number(state.streakCount) || 0;

    if (state.lastActiveDate === today) {
      return {
        shouldRemind: false,
        streakCount,
        message: `أحسنت! سلسلة التعلم الحالية ${streakCount} يوم محفوظة لليوم.`
      };
    }

    const hoursLeft = Math.max(0, 23 - new Date().getHours());
    return {
      shouldRemind: true,
      streakCount,
      hoursLeft,
      message:
        streakCount > 0
          ? `سلسلة التعلم (${streakCount} يوم) مهددة بالانقطاع — باقي حوالي ${hoursLeft} ساعة على نهاية اليوم.`
          : 'ابدأ درسًا سريعًا أو مراجعة كلمة اليوم لتأسيس سلسلة تعلم جديدة.'
    };
  }

  function getSeenTicketMap() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_SEEN_TICKETS_KEY) || '{}');
    } catch {
      return {};
    }
  }

  function markTicketReplySeen(ticketId, updatedAt) {
    if (!ticketId) return;
    const map = getSeenTicketMap();
    map[String(ticketId)] = updatedAt || new Date().toISOString();
    localStorage.setItem(STORAGE_SEEN_TICKETS_KEY, JSON.stringify(map));
  }

  async function checkSupportTicketReplies(studentEmail, tableName = 'support_tickets') {
    const email = String(studentEmail || '').trim().toLowerCase();
    const client = getSupabaseClient();
    if (!client || !email) return [];

    const { data, error } = await client
      .from(tableName)
      .select('*')
      .eq('student_email', email)
      .order('updated_at', { ascending: false })
      .limit(20);

    if (error || !Array.isArray(data)) return [];

    const seenMap = getSeenTicketMap();
    return data.filter((ticket) => {
      const hasReply = Boolean(ticket.reply || ticket.admin_reply || ticket.status === 'answered');
      if (!hasReply) return false;
      const seenStamp = seenMap[String(ticket.id)];
      if (!seenStamp) return true;
      return new Date(ticket.updated_at || 0).getTime() > new Date(seenStamp).getTime();
    });
  }

  function showInAppToast(message, type = 'info') {
    if (!message) return null;

    const existing = document.getElementById('cx-toast-container');
    const container =
      existing ||
      (() => {
        const el = document.createElement('div');
        el.id = 'cx-toast-container';
        el.setAttribute('dir', 'rtl');
        el.style.cssText =
          'position:fixed;bottom:20px;left:20px;z-index:9999;display:flex;flex-direction:column;gap:8px;max-width:360px;';
        document.body.appendChild(el);
        return el;
      })();

    const toast = document.createElement('div');
    toast.className = `cx-toast cx-toast-${type}`;
    toast.style.cssText =
      'background:#0f172a;color:#f8fafc;padding:12px 16px;border-radius:10px;box-shadow:0 10px 25px rgba(0,0,0,.22);font-size:14px;line-height:1.5;border-right:4px solid #38bdf8;';
    toast.textContent = message;
    container.appendChild(toast);

    setTimeout(() => {
      toast.remove();
    }, 6000);

    return toast;
  }

  async function runNotificationChecks(studentEmail, options = {}) {
    const streakReminder = getStreakReminder();
    if (streakReminder.shouldRemind && options.showStreakToast !== false) {
      showInAppToast(streakReminder.message, 'streak');
    }

    const unreadTickets = await checkSupportTicketReplies(studentEmail, options.ticketsTable);
    if (unreadTickets.length > 0 && options.showTicketToast !== false) {
      showInAppToast(`يوجد ${unreadTickets.length} رد جديد على تذاكر الدعم الخاصة بك.`, 'support');
    }

    return { streakReminder, unreadTickets };
  }

  global.CodexiaNotifications = {
    recordDailyActivity,
    getStreakReminder,
    checkSupportTicketReplies,
    markTicketReplySeen,
    showInAppToast,
    runNotificationChecks
  };
})(window);

 