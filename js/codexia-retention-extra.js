(function () {
  const EXTRA_KEYS = {
    forkTree: "codexia_fork_tree_v1",
    referralLedger: "codexia_referral_ledger_v1",
    readTickets: "codexia_read_tickets_v1"
  };

  function readJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch {
      return fallback;
    }
  }

  function writeJson(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {}
  }

  // 1) Track fork lineage (parent -> child)
  function hookForkLineage() {
    if (!window.CodexiaStudioUpgrade || window.CodexiaStudioUpgrade._lineageHooked) return;
    const origFork = window.CodexiaStudioUpgrade.forkSnippet.bind(window.CodexiaStudioUpgrade);
    window.CodexiaStudioUpgrade.forkSnippet = function (payload = {}) {
      const entry = origFork(payload);
      const tree = readJson(EXTRA_KEYS.forkTree, []);
      tree.unshift({
        id: entry.id,
        parentId: payload.parentId || "root",
        title: entry.title,
        author: entry.author || "student",
        at: entry.forkedAt
      });
      writeJson(EXTRA_KEYS.forkTree, tree.slice(0, 200));
      return entry;
    };
    window.CodexiaStudioUpgrade._lineageHooked = true;
  }

  // 2) Apply referral discount when checkout/invoice helper is called
  function hookReferralDiscount() {
    const fnName = ["requestPaidCourseViaWhatsapp", "createCourseInvoice", "openCheckoutModal"].find(
      (name) => typeof window[name] === "function"
    );
    if (!fnName || window[fnName]._refHooked) return;

    const orig = window[fnName];
    window[fnName] = function (...args) {
      if (window.CodexiaReferrals) {
        const ref = window.CodexiaReferrals.getMyCode();
        if (ref && ref.discountPercent > 0) {
          const ledger = readJson(EXTRA_KEYS.referralLedger, []);
          ledger.unshift({
            courseArg: String(args[0] ?? ""),
            appliedCode: ref.appliedCode,
            discountPercent: ref.discountPercent,
            at: new Date().toISOString()
          });
          writeJson(EXTRA_KEYS.referralLedger, ledger.slice(0, 100));
        }
      }
      return orig.apply(this, args);
    };
    window[fnName]._refHooked = true;
  }

  // 3) Helper to mark support ticket replies as read
  window.CodexiaExtraOps = {
    getForkTree() {
      return readJson(EXTRA_KEYS.forkTree, []);
    },
    getReferralLedger() {
      return readJson(EXTRA_KEYS.referralLedger, []);
    },
    markTicketsRead(ticketIds = []) {
      const current = new Set(readJson(EXTRA_KEYS.readTickets, []));
      ticketIds.forEach((id) => current.add(String(id)));
      writeJson(EXTRA_KEYS.readTickets, Array.from(current));
    }
  };

  window.addEventListener("DOMContentLoaded", () => {
    hookForkLineage();
    hookReferralDiscount();
  });
})();
