function safeJsonParse(raw, fallback) {
  try {
    const parsed = JSON.parse(raw);
    return parsed !== null && parsed !== undefined ? parsed : fallback;
  } catch {
    return fallback;
  }
}

const _initialInvoicesRaw = safeJsonParse(localStorage.getItem("codexia_invoices_by_user_v1"), { guest: [] });
const CODEXIA_DELETED_PUBLISHED_KEY = "codexia_deleted_published_ids_v1";
const PAYMENT_METHODS_CACHE_KEY = "codexia_payment_methods_v1";

let state = {
  lang: localStorage.getItem("codexia_ui_lang_v1") || "ar",
  theme: localStorage.getItem("codexia_theme") || "dark",
  view: "home",
  auxMode: "spec",
  dashTab: "overview",
  divisionFilter: "all",
  activeTrackDivision: "",
  activeTrackCourseId: "",
  activeEnglishSubTrack: "english-vocabulary",
  deletedPublishedIds: Array.isArray(safeJsonParse(localStorage.getItem(CODEXIA_DELETED_PUBLISHED_KEY), []))
    ? safeJsonParse(localStorage.getItem(CODEXIA_DELETED_PUBLISHED_KEY), [])
    : [],
  user: safeJsonParse(localStorage.getItem("codexia_active_user"), null),
  enrolledIds: Array.isArray(safeJsonParse(localStorage.getItem("codexia_enrolled_ids"), []))
    ? safeJsonParse(localStorage.getItem("codexia_enrolled_ids"), [])
    : [],
  paidUnlockedIds: Array.isArray(safeJsonParse(localStorage.getItem("codexia_paid_unlocked_ids"), []))
    ? safeJsonParse(localStorage.getItem("codexia_paid_unlocked_ids"), [])
    : [],
  completedLessonIds: Array.isArray(safeJsonParse(localStorage.getItem("codexia_completed_lessons"), []))
    ? safeJsonParse(localStorage.getItem("codexia_completed_lessons"), [])
    : [],
  lessonWatchProgress:
    safeJsonParse(localStorage.getItem("codexia_lesson_watch_v1"), {}) &&
    typeof safeJsonParse(localStorage.getItem("codexia_lesson_watch_v1"), {}) === "object"
      ? safeJsonParse(localStorage.getItem("codexia_lesson_watch_v1"), {})
      : {},
  invoicesByUser:
    _initialInvoicesRaw && typeof _initialInvoicesRaw === "object"
      ? _initialInvoicesRaw
      : { guest: [] },
  quizzes: [
    { id: "q1", title: "امتحان أساسيات الكمبيوتر والأمان", score: "92%", status: "مكتمل" },
    { id: "q2", title: "امتحان تقييم جودة مخرجات AI", score: "متاح", status: "في قسم الامتحانات" }
  ]
};

let supabaseClient = null;
if (
  typeof PLATFORM_CONFIG !== "undefined" &&
  PLATFORM_CONFIG.supabaseUrl &&
  PLATFORM_CONFIG.supabaseAnonKey &&
  window.supabase &&
  typeof window.supabase.createClient === "function"
) {
  try {
    supabaseClient = window.supabase.createClient(PLATFORM_CONFIG.supabaseUrl, PLATFORM_CONFIG.supabaseAnonKey);
  } catch (err) {
    console.warn("Supabase client initialization skipped:", err);
  }
}

const OWNER_SESSION_KEY = "codexia_owner_creds_session_v3";
const PUBLISHED_STORE_KEY = "codexia_published_items_v1";
const CUSTOM_COURSE_PRICING_KEY = "codexia_custom_course_pricing_v1";
const CODEXIA_HIDDEN_COURSES_KEY = "codexia_hidden_courses_v1";
const CODEXIA_WHATSAPP_NUMBER =
  (typeof PLATFORM_CONFIG !== "undefined" && PLATFORM_CONFIG.whatsappNumber) || "201200958177";

let _renderAllDebounceTimer = null;
function scheduleRenderAllLight(delay = 80) {
  if (_renderAllDebounceTimer) clearTimeout(_renderAllDebounceTimer);
  _renderAllDebounceTimer = setTimeout(() => {
    if (typeof renderAll === "function") renderAll();
  }, delay);
}

function getCachedPaymentMethods() {
  const list = safeJsonParse(localStorage.getItem(PAYMENT_METHODS_CACHE_KEY), []);
  return Array.isArray(list) ? list : [];
}

async function fetchPaymentMethodsFromCloud() {
  if (!supabaseClient || !PLATFORM_CONFIG?.paymentMethodsTable) {
    return getCachedPaymentMethods();
  }
  try {
    const { data, error } = await supabaseClient
      .from(PLATFORM_CONFIG.paymentMethodsTable)
      .select("id, channel, provider, label_ar, instructions_ar, account_ref, checkout_url, is_active, sort_order")
      .eq("is_active", true)
      .order("sort_order", { ascending: true });
    if (!error && Array.isArray(data)) {
      try {
        localStorage.setItem(PAYMENT_METHODS_CACHE_KEY, JSON.stringify(data));
      } catch {}
      return data;
    }
  } catch {}
  return getCachedPaymentMethods();
}

function getDeletedPublishedSet() {
  const fromState = Array.isArray(state.deletedPublishedIds) ? state.deletedPublishedIds : [];
  const fromStorage = safeJsonParse(localStorage.getItem(CODEXIA_DELETED_PUBLISHED_KEY), []);
  const combined = [
    ...fromState,
    ...(Array.isArray(fromStorage) ? fromStorage : [])
  ].map(String).filter(Boolean);
  return new Set(combined);
}

function addDeletedPublishedId(id) {
  if (!id) return;
  const set = getDeletedPublishedSet();
  set.add(String(id));
  const arr = Array.from(set);
  state.deletedPublishedIds = arr;
  try {
    localStorage.setItem(CODEXIA_DELETED_PUBLISHED_KEY, JSON.stringify(arr));
  } catch {}
}

function dedupeAndCleanPublishedItems(list) {
  const deletedSet = getDeletedPublishedSet();
  const seenIds = new Set();
  const seenKeys = new Set();

  return (Array.isArray(list) ? list : []).filter((item) => {
    if (!item || typeof item !== "object") return false;
    const id = String(item.id || "").trim();
    if (id && deletedSet.has(id)) return false;
    if (id && seenIds.has(id)) return false;

    const trackId = String(item.trackId || item.track_id || "").trim();
    const rawSubTrack = String(item.subTrack || item.sub_track || "").trim();
    const subTrack = trackId === "english-learn" ? rawSubTrack : "";

    const dedupeKey = [
      String(item.title || "").trim(),
      trackId,
      subTrack,
      String(item.contentType || item.content_type || "").trim(),
      String(item.videoUrl || item.video_url || item.videoAttachment?.url || "").trim()
    ].join("::");

    if (dedupeKey !== "::::" && seenKeys.has(dedupeKey)) return false;
    if (id) seenIds.add(id);
    if (dedupeKey !== "::::") seenKeys.add(dedupeKey);
    return true;
  });
}

function getHiddenCourseIds() {
  const raw = safeJsonParse(localStorage.getItem(CODEXIA_HIDDEN_COURSES_KEY), []);
  return Array.isArray(raw) ? raw.map(String) : [];
}

function saveHiddenCourseIds(ids) {
  const unique = [...new Set((ids || []).map(String).filter(Boolean))];
  try {
    localStorage.setItem(CODEXIA_HIDDEN_COURSES_KEY, JSON.stringify(unique));
  } catch {}
}

function getInvoiceOwnerKey() {
  return state.user && state.user.email ? String(state.user.email).trim().toLowerCase() : "guest";
}

function getUserInvoices() {
  const key = getInvoiceOwnerKey();
  if (!state.invoicesByUser || typeof state.invoicesByUser !== "object") {
    state.invoicesByUser = { guest: [] };
  }
  if (!Array.isArray(state.invoicesByUser[key])) {
    state.invoicesByUser[key] = [];
  }
  return state.invoicesByUser[key];
}

function addUserInvoice(inv) {
  const key = String(inv?.ownerKey || getInvoiceOwnerKey() || "guest").trim().toLowerCase() || "guest";
  if (!state.invoicesByUser || typeof state.invoicesByUser !== "object") {
    state.invoicesByUser = { guest: [] };
  }
  if (!Array.isArray(state.invoicesByUser[key])) {
    state.invoicesByUser[key] = [];
  }

  const entry = { ...inv, ownerKey: key };
  const existsIdx = state.invoicesByUser[key].findIndex(
    (item) => item.invoiceNumber && item.invoiceNumber === entry.invoiceNumber
  );

  if (existsIdx >= 0) {
    state.invoicesByUser[key][existsIdx] = Object.assign({}, state.invoicesByUser[key][existsIdx], entry);
  } else {
    state.invoicesByUser[key].unshift(entry);
  }

  try {
    localStorage.setItem("codexia_invoices_by_user_v1", JSON.stringify(state.invoicesByUser));
  } catch {}

  syncInvoiceToCloud(entry);

  if (typeof renderOwnerInvoicesManager === "function") {
    renderOwnerInvoicesManager();
  }
  return entry;
}

function persistState() {
  try {
    localStorage.setItem("codexia_ui_lang_v1", state.lang);
    localStorage.setItem("codexia_theme", state.theme);
    localStorage.setItem(CODEXIA_DELETED_PUBLISHED_KEY, JSON.stringify(state.deletedPublishedIds || []));
    localStorage.setItem("codexia_enrolled_ids", JSON.stringify(state.enrolledIds || []));
    localStorage.setItem("codexia_paid_unlocked_ids", JSON.stringify(state.paidUnlockedIds || []));
    localStorage.setItem("codexia_completed_lessons", JSON.stringify(state.completedLessonIds || []));
    localStorage.setItem("codexia_lesson_watch_v1", JSON.stringify(state.lessonWatchProgress || {}));
    localStorage.setItem("codexia_invoices_by_user_v1", JSON.stringify(state.invoicesByUser || { guest: [] }));
    if (state.user) {
      localStorage.setItem("codexia_active_user", JSON.stringify(state.user));
    } else {
      localStorage.removeItem("codexia_active_user");
    }
  } catch {}
  syncProgressToCloud();
}

async function syncProgressToCloud(targetOwnerKey = null) {
  if (!supabaseClient || !PLATFORM_CONFIG?.progressTable) return;
  const ownerKey = targetOwnerKey || getInvoiceOwnerKey();
  const hud = typeof getHudStats === "function" ? getHudStats() : {};
  try {
    await supabaseClient.from(PLATFORM_CONFIG.progressTable).upsert(
      {
        owner_key: ownerKey,
        enrolled_ids: state.enrolledIds || [],
        completed_lesson_ids: state.completedLessonIds || [],
        lesson_watch_progress: state.lessonWatchProgress || {},
        hud_stats: hud,
        updated_at: new Date().toISOString()
      },
      { onConflict: "owner_key" }
    );
  } catch (err) {
    console.warn("Progress cloud sync failed:", err);
  }
}

async function syncInvoiceToCloud(inv) {
  if (!supabaseClient || !inv || !PLATFORM_CONFIG?.invoicesTable) return;
  try {
    const payload = {
      invoice_number: inv.invoiceNumber,
      owner_key: String(inv.ownerKey || getInvoiceOwnerKey()).trim().toLowerCase(),
      course_id: inv.courseId,
      course_title: inv.courseTitle,
      amount: inv.amount,
      status: inv.status,
      student_name: inv.studentName || "",
      student_email: inv.studentEmail || "",
      created_label: inv.date,
      updated_at: new Date().toISOString()
    };
    const { error } = await supabaseClient
      .from(PLATFORM_CONFIG.invoicesTable)
      .upsert(payload, { onConflict: "invoice_number" });
    if (error && typeof showNotice === "function") {
      showNotice("globalNotice", "warn", `تم حفظ الفاتورة محلياً، ولم يتم رفعها للسحابة: ${error.message}`);
    }
  } catch (err) {
    console.warn("Invoice cloud sync failed:", err);
  }
}

async function syncHiddenCoursesToCloud(hiddenIds) {
  if (!supabaseClient || !PLATFORM_CONFIG?.hiddenCoursesTable) return;
  const list = Array.from(new Set((hiddenIds || []).map(String).filter(Boolean)));
  try {
    await supabaseClient.from(PLATFORM_CONFIG.hiddenCoursesTable).upsert(
      {
        id: "codexia_hidden_courses",
        hidden_ids: list,
        updated_at: new Date().toISOString()
      },
      { onConflict: "id" }
    );
  } catch (err) {
    console.warn("Hidden courses cloud sync failed:", err);
  }
}

async function hydrateCloudStateOnStartup() {
  if (!supabaseClient || typeof PLATFORM_CONFIG === "undefined") return;
  const ownerKey = getInvoiceOwnerKey();
  const ownerUnlocked = typeof isOwnerUnlocked === "function" && isOwnerUnlocked();

  try {
    const tasks = [fetchPaymentMethodsFromCloud()];

    if (PLATFORM_CONFIG.supabaseTable) {
      tasks.push(
        supabaseClient
          .from(PLATFORM_CONFIG.supabaseTable)
          .select("*")
          .limit(100)
          .then(({ data: pubRows }) => {
            if (Array.isArray(pubRows)) {
              const normalized = pubRows.map((r) => {
                const trackId = r.track_id || r.trackId || "pc-learn";
                const rawSubTrack = r.sub_track || r.subTrack || "";
                return {
                  id: r.id || ("pub_cloud_" + Math.random().toString(36).slice(2, 8)),
                  trackId,
                  subTrack: trackId === "english-learn" ? rawSubTrack : "",
                  contentType: r.content_type || r.contentType || "video",
                  title: r.title || "محتوى منشور",
                  desc: r.description || r.desc || "",
                  pricingMode: r.pricing_mode || r.pricingMode || "free",
                  priceAmount: Number(r.price_amount || r.priceAmount || 0),
                  priceCurrency: r.price_currency || r.priceCurrency || "USD",
                  videoUrl: r.video_url || r.videoUrl || "",
                  videoAttachment: r.video_attachment || r.videoAttachment || null,
                  pdfAttachment: r.pdf_attachment || r.pdfAttachment || null,
                  extraAttachment: r.extra_attachment || r.extraAttachment || null,
                  createdAt: r.created_at
                    ? new Date(r.created_at).toLocaleDateString()
                    : r.createdAt || new Date().toLocaleDateString()
                };
              });
              const cleaned = dedupeAndCleanPublishedItems(normalized);
              try {
                localStorage.setItem(PUBLISHED_STORE_KEY, JSON.stringify(cleaned));
              } catch {}
            }
          })
          .catch(() => {})
      );
    }

    if (PLATFORM_CONFIG.hiddenCoursesTable) {
      tasks.push(
        supabaseClient
          .from(PLATFORM_CONFIG.hiddenCoursesTable)
          .select("hidden_ids")
          .eq("id", "codexia_hidden_courses")
          .limit(1)
          .then(({ data: hRows }) => {
            const cloudHidden = hRows?.[0]?.hidden_ids;
            if (Array.isArray(cloudHidden)) {
              const merged = Array.from(new Set([...getHiddenCourseIds(), ...cloudHidden.map(String)]));
              saveHiddenCourseIds(merged);
            }
          })
          .catch(() => {})
      );
    }

    if (PLATFORM_CONFIG.pricingTable) {
      tasks.push(
        supabaseClient
          .from(PLATFORM_CONFIG.pricingTable)
          .select("*")
          .limit(100)
          .then(({ data: pricingRows }) => {
            if (Array.isArray(pricingRows) && pricingRows.length > 0) {
              const pMap = getCustomCoursePricingMap();
              pricingRows.forEach((pr) => {
                if (!pr.course_id) return;
                pMap[pr.course_id] = {
                  isPaid: Boolean(pr.is_paid),
                  amount: Number(pr.amount || 0),
                  currency: pr.currency || "USD"
                };
              });
              try {
                localStorage.setItem(CUSTOM_COURSE_PRICING_KEY, JSON.stringify(pMap));
              } catch {}
              applyCustomCoursePricingToInitialCourses();
            }
          })
          .catch(() => {})
      );
    }

    if (PLATFORM_CONFIG.progressTable) {
      tasks.push(
        supabaseClient
          .from(PLATFORM_CONFIG.progressTable)
          .select("*")
          .eq("owner_key", ownerKey)
          .limit(1)
          .then(({ data: progRows }) => {
            if (Array.isArray(progRows) && progRows[0]) {
              const row = progRows[0];
              if (Array.isArray(row.enrolled_ids) && row.enrolled_ids.length) {
                state.enrolledIds = Array.from(new Set([...state.enrolledIds, ...row.enrolled_ids]));
              }
              if (Array.isArray(row.completed_lesson_ids) && row.completed_lesson_ids.length) {
                state.completedLessonIds = Array.from(
                  new Set([...state.completedLessonIds, ...row.completed_lesson_ids])
                );
              }
              if (row.lesson_watch_progress && typeof row.lesson_watch_progress === "object") {
                state.lessonWatchProgress = Object.assign({}, state.lessonWatchProgress, row.lesson_watch_progress);
              }
              if (row.hud_stats && typeof row.hud_stats === "object" && typeof saveHudStats === "function") {
                const localHud = typeof getHudStats === "function" ? getHudStats() : {};
                saveHudStats({
                  xp: Math.max(Number(localHud.xp || 0), Number(row.hud_stats.xp || 0)),
                  streakDays: Math.max(Number(localHud.streakDays || 0), Number(row.hud_stats.streakDays || 0)),
                  levelIdx: Math.max(Number(localHud.levelIdx || 0), Number(row.hud_stats.levelIdx || 0)),
                  unlockedBadges: Math.max(Number(localHud.unlockedBadges || 0), Number(row.hud_stats.unlockedBadges || 0)),
                  lastStreakClaim: row.hud_stats.lastStreakClaim || localHud.lastStreakClaim || ""
                });
              }
            }
          })
          .catch(() => {})
      );
    }

    if (PLATFORM_CONFIG.invoicesTable) {
      const invQuery = ownerUnlocked
        ? supabaseClient
            .from(PLATFORM_CONFIG.invoicesTable)
            .select("*")
            .order("updated_at", { ascending: false })
            .limit(100)
        : supabaseClient
            .from(PLATFORM_CONFIG.invoicesTable)
            .select("*")
            .eq("owner_key", ownerKey)
            .limit(50);

      tasks.push(
        invQuery
          .then(({ data: invRows }) => {
            if (Array.isArray(invRows) && invRows.length > 0) {
              const grouped = Object.assign({}, state.invoicesByUser || {});
              const unlockedSet = new Set(Array.isArray(state.paidUnlockedIds) ? state.paidUnlockedIds : []);

              invRows.forEach((r) => {
                const k = String(r.owner_key || "guest").trim().toLowerCase() || "guest";
                if (!Array.isArray(grouped[k])) grouped[k] = [];
                const mappedInv = {
                  invoiceNumber: r.invoice_number,
                  courseId: r.course_id,
                  courseTitle: r.course_title,
                  amount: r.amount,
                  status: r.status,
                  studentName: r.student_name || (k !== "guest" ? k.split("@")[0] : "طالب زائر"),
                  studentEmail: r.student_email || (k !== "guest" ? k : "غير مسجل (زائر)"),
                  date: r.created_label || new Date().toLocaleDateString(),
                  ownerKey: k
                };

                const isExplicitlyConfirmed = r.status === "Confirmed" || r.status === "Paid";
                if (k === ownerKey && isExplicitlyConfirmed && r.course_id) {
                  unlockedSet.add(r.course_id);
                }

                const existsIdx = grouped[k].findIndex(
                  (item) => item.invoiceNumber === mappedInv.invoiceNumber
                );
                if (existsIdx >= 0) {
                  grouped[k][existsIdx] = Object.assign({}, grouped[k][existsIdx], mappedInv);
                } else {
                  grouped[k].unshift(mappedInv);
                }
              });

              state.paidUnlockedIds = Array.from(unlockedSet);
              state.invoicesByUser = grouped;
              try {
                localStorage.setItem("codexia_paid_unlocked_ids", JSON.stringify(state.paidUnlockedIds));
                localStorage.setItem("codexia_invoices_by_user_v1", JSON.stringify(state.invoicesByUser));
              } catch {}
            }
          })
          .catch(() => {})
      );
    }

    await Promise.allSettled(tasks);
    if (typeof syncInitialCourses === "function") syncInitialCourses();
  } catch (err) {
    console.warn("Cloud hydration encountered an error:", err);
  }
}

/* ---------------- OWNER AUTH ---------------- */
async function sha256Hex(text) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function readOwnerSessionRecord() {
  try {
    const s = JSON.parse(sessionStorage.getItem(OWNER_SESSION_KEY) || "null");
    if (!s || !s.token || !s.expiresAt) return null;
    if (Date.now() >= Number(s.expiresAt)) {
      sessionStorage.removeItem(OWNER_SESSION_KEY);
      return null;
    }
    return s;
  } catch {
    return null;
  }
}

function isSessionOwnerUser() {
  const metaRole =
    state?.user?.app_metadata?.codexia_role ||
    state?.user?.user_metadata?.codexia_role ||
    state?.user?.role ||
    "";
  return String(metaRole).toLowerCase() === "owner";
}

function isOwnerUnlocked() {
  return Boolean(readOwnerSessionRecord()) || isSessionOwnerUser();
}

async function authenticateOwnerViaBackend(passcode) {
  if (isSessionOwnerUser()) {
    return {
      ok: true,
      token: "session_owner_" + (await sha256Hex((state.user?.email || "owner") + ":" + Date.now()))
    };
  }

  const trimmed = String(passcode || "").trim();
  if (!trimmed) return { ok: false, message: "يرجى إدخال كلمة السر." };

  if (typeof PLATFORM_CONFIG !== "undefined" && PLATFORM_CONFIG.ownerAuthEndpoint) {
    try {
      const resp = await fetch(PLATFORM_CONFIG.ownerAuthEndpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ passcode: trimmed })
      });
      const data = await resp.json().catch(() => ({}));
      if (resp.ok && data && data.ok) {
        return {
          ok: true,
          token: data.token || ("srv_" + (await sha256Hex(trimmed + ":" + Date.now())))
        };
      }
      return { ok: false, message: data?.message || "كلمة السر غير صحيحة." };
    } catch {
      return { ok: false, message: "تعذر الاتصال بخدمة التحقق." };
    }
  }

  const rpcName =
    (typeof PLATFORM_CONFIG !== "undefined" && PLATFORM_CONFIG.ownerVerifyRpc) ||
    (window.__CODEXIA_ENV__ && window.__CODEXIA_ENV__.OWNER_VERIFY_RPC) ||
    "verify_codexia_owner";

  if (supabaseClient && typeof supabaseClient.rpc === "function" && rpcName) {
    try {
      const { data, error } = await supabaseClient.rpc(rpcName, { p_passcode: trimmed });
      if (!error) {
        const isValid = data === true || (data && typeof data === "object" && data.ok === true);
        if (isValid) {
          return {
            ok: true,
            token: "rpc_owner_" + (await sha256Hex(trimmed + ":" + Date.now()))
          };
        }
        return { ok: false, message: "كلمة السر غير صحيحة." };
      }
    } catch {
      return { ok: false, message: "تعذر التحقق من صلاحية المالك عبر الخادم." };
    }
  }

  return {
    ok: false,
    message: "لم يتم ضبط خدمة تحقق المالك (ownerAuthEndpoint أو RPC) على الخادم."
  };
}

async function handleOwnerHeaderClick() {
  if (isOwnerUnlocked()) {
    switchView("owner");
    return;
  }
  switchView("owner");
  if (typeof showNotice === "function") {
    showNotice("ownerAlert", "warn", "سجّل دخول حساب المالك أو أدخل كلمة السر لفتح لوحة المالك.");
  }
}

function updateOwnerHeaderState() {
  const unlocked = isOwnerUnlocked();
  const navBtn = document.getElementById("navOwnerBtn");
  const gateBtn = document.getElementById("btnOwnerGateToggle");
  if (navBtn) navBtn.style.display = unlocked ? "inline-block" : "none";
  if (gateBtn) {
    gateBtn.style.display = unlocked ? "inline-flex" : "none";
    gateBtn.textContent = unlocked ? "👑 لوحة المالك" : "🔐 دخول المالك";
    gateBtn.classList.toggle("active-toggle", unlocked);
  }
}

function renderOwnerGate() {
  updateOwnerHeaderState();
  const unlocked = isOwnerUnlocked();
  const gateBox = document.getElementById("ownerGateContainer");
  const workspace = document.getElementById("ownerWorkspaceGrid");
  const topActions = document.getElementById("ownerTopActions");

  if (workspace) workspace.style.display = unlocked ? "grid" : "none";
  if (topActions) topActions.style.display = unlocked ? "flex" : "none";

  if (unlocked) {
    if (gateBox) gateBox.innerHTML = "";
    renderPublishedFeed();
    renderOwnerInvoicesManager();
    renderCoursePricingManager();
    return;
  }

  if (gateBox) {
    gateBox.innerHTML = `
      <div class="owner-card" style="max-width:480px;">
        <h3 style="margin-bottom:4px; font-size:0.92rem;">🔒 تسجيل دخول المالك</h3>
        <p style="color:var(--text-muted); font-size:0.76rem; margin-bottom:10px;">سجّل دخولك بحساب المالك أو أدخل كلمة السر للوصول إلى لوحة إدارة المالك.</p>
        <form onsubmit="verifyOwnerLogin(event)" autocomplete="off">
          <div class="field"><label>كلمة السر</label><input type="password" id="ownerGatePass" required placeholder="أدخل كلمة السر" /></div>
          <button type="submit" class="btn btn-success" style="width:100%; padding:8px;">🔓 تحقق ودخول لوحة المالك</button>
        </form>
      </div>
    `;
  }
}

async function verifyOwnerLogin(e) {
  e.preventDefault();
  const passInput = document.getElementById("ownerGatePass");
  const pass = passInput?.value || "";
  const authRes = await authenticateOwnerViaBackend(pass);
  if (!authRes.ok) {
    if (typeof showNotice === "function") {
      showNotice("ownerAlert", "err", authRes.message || "كلمة سر المالك غير صحيحة.");
    }
    return;
  }
  try {
    sessionStorage.setItem(
      OWNER_SESSION_KEY,
      JSON.stringify({
        token: authRes.token,
        expiresAt: Date.now() + 4 * 60 * 60 * 1000
      })
    );
  } catch {}
  if (passInput) passInput.value = "";
  if (typeof showNotice === "function") {
    showNotice("ownerAlert", "ok", "تم التحقق وفتح لوحة المالك بنجاح.");
  }
  renderOwnerGate();
}

function lockOwnerStudio() {
  try {
    sessionStorage.removeItem(OWNER_SESSION_KEY);
  } catch {}
  renderOwnerGate();
}

function getCustomCoursePricingMap() {
  const m = safeJsonParse(localStorage.getItem(CUSTOM_COURSE_PRICING_KEY), {});
  return m && typeof m === "object" ? m : {};
}

function applyCustomCoursePricingToInitialCourses() {
  const map = getCustomCoursePricingMap();
  const pool = [
    ...(Array.isArray(window.__CODEXIA_ALL_INITIAL_COURSES__) ? window.__CODEXIA_ALL_INITIAL_COURSES__ : []),
    ...(typeof INITIAL_COURSES !== "undefined" && Array.isArray(INITIAL_COURSES) ? INITIAL_COURSES : [])
  ];
  pool.forEach((c) => {
    if (c && Object.prototype.hasOwnProperty.call(map, c.id)) {
      const entry = map[c.id];
      c.price_cents = entry.isPaid ? Math.max(0, Math.round(Number(entry.amount || 0) * 100)) : 0;
      c.currency = entry.currency || "USD";
    }
  });
}

function toggleOwnerPublishPriceField() {
  const mode = document.getElementById("pubPricingMode")?.value || "free";
  const box = document.getElementById("pubPriceAmountField");
  if (box) box.style.display = mode === "paid" ? "block" : "none";
}

async function updateCoursePricingFromOwner(courseId) {
  if (!isOwnerUnlocked()) return;
  const modeSel = document.getElementById(`priceMode_${courseId}`);
  const amtInp = document.getElementById(`priceAmt_${courseId}`);
  const curSel = document.getElementById(`priceCur_${courseId}`);
  const isPaid = modeSel?.value === "paid";
  const amount = isPaid ? Math.max(0, Number(amtInp?.value || 0)) : 0;
  const currency = curSel?.value || "USD";

  const map = getCustomCoursePricingMap();
  map[courseId] = { isPaid, amount, currency };
  try {
    localStorage.setItem(CUSTOM_COURSE_PRICING_KEY, JSON.stringify(map));
  } catch {}
  applyCustomCoursePricingToInitialCourses();

  if (supabaseClient && PLATFORM_CONFIG?.pricingTable) {
    try {
      const { error } = await supabaseClient.from(PLATFORM_CONFIG.pricingTable).upsert(
        {
          course_id: courseId,
          is_paid: isPaid,
          amount,
          currency,
          updated_at: new Date().toISOString()
        },
        { onConflict: "course_id" }
      );
      if (error && typeof showNotice === "function") {
        showNotice("ownerAlert", "warn", `تم الحفظ محلياً لكن فشل الرفع لـ Supabase: ${error.message}`);
      }
    } catch (err) {
      if (typeof showNotice === "function") {
        showNotice("ownerAlert", "warn", `تم الحفظ محلياً وتعذر الاتصال بـ Supabase: ${err.message || err}`);
      }
    }
  }

  renderCoursePricingManager();
  if (typeof renderHomeDivisions === "function") renderHomeDivisions();
  if (typeof renderCoursesCatalog === "function") renderCoursesCatalog();
  if (typeof showNotice === "function") {
    showNotice(
      "ownerAlert",
      "ok",
      isPaid
        ? `تم ضبط الكورس كمدفوع (${amount.toFixed(2)} ${currency}) ومزامنته سحابياً.`
        : "تم ضبط الكورس كمجاني ومزامنته سحابياً."
    );
  }
}

function renderCoursePricingManager() {
  const box = document.getElementById("ownerCoursePricingList");
  if (!box) return;
  syncInitialCourses();
  const list = Array.isArray(window.__CODEXIA_ALL_INITIAL_COURSES__) && window.__CODEXIA_ALL_INITIAL_COURSES__.length
    ? window.__CODEXIA_ALL_INITIAL_COURSES__
    : typeof INITIAL_COURSES !== "undefined"
    ? INITIAL_COURSES
    : [];
  const hiddenSet = new Set(getHiddenCourseIds());

  box.innerHTML = list
    .filter((c) => !hiddenSet.has(String(c.id)))
    .map((c) => {
      const isPaid = Number(c.price_cents || 0) > 0;
      const priceVal = isPaid ? (c.price_cents / 100).toFixed(2) : "0.00";
      return `
        <div data-course-id="${escapeHtml(c.id)}" style="padding:8px 10px; border:1px solid var(--border); border-radius:9px; background:var(--bg-surface); display:flex; flex-direction:column; gap:6px;">
          <div style="display:flex; justify-content:space-between; align-items:center; gap:6px;">
            <strong style="font-size:0.78rem;">${escapeHtml(c.title_ar || c.title_en || c.id)}</strong>
            <span class="badge ${isPaid ? "en-badge" : "pc-badge"}">${isPaid ? `${priceVal} ${c.currency || "USD"}` : "مجاني"}</span>
          </div>
          <div style="display:flex; gap:6px; flex-wrap:wrap; align-items:center;">
            <select id="priceMode_${c.id}" class="ctrl-select" onchange="document.getElementById('priceAmt_${c.id}').disabled = (this.value !== 'paid')">
              <option value="free" ${!isPaid ? "selected" : ""}>مجاني</option>
              <option value="paid" ${isPaid ? "selected" : ""}>مدفوع</option>
            </select>
            <input id="priceAmt_${c.id}" type="number" min="0" step="0.01" value="${priceVal}" ${!isPaid ? "disabled" : ""} style="width:90px; padding:4px 7px; border-radius:7px; border:1px solid var(--border); background:var(--bg-main); color:var(--text-main); font-size:0.74rem;" />
            <select id="priceCur_${c.id}" class="ctrl-select">
              <option value="USD" ${(c.currency || "USD") === "USD" ? "selected" : ""}>USD</option>
              <option value="EGP" ${c.currency === "EGP" ? "selected" : ""}>EGP</option>
              <option value="SAR" ${c.currency === "SAR" ? "selected" : ""}>SAR</option>
            </select>
            <button type="button" class="btn btn-primary" style="padding:4px 8px; font-size:0.7rem;" onclick="updateCoursePricingFromOwner('${c.id}')">حفظ التسعير</button>
          </div>
        </div>
      `;
    })
    .join("");
  injectDeleteButtonsOnce();
}

function getPublishedItems() {
  const list = safeJsonParse(localStorage.getItem(PUBLISHED_STORE_KEY), []);
  return dedupeAndCleanPublishedItems(list);
}

function sanitizeFileName(name) {
  return String(name || "file").replace(/[^a-zA-Z0-9._-]/g, "_");
}

async function uploadFileToStorageOrFallback(file, folder) {
  if (!file) return null;
  if (supabaseClient && PLATFORM_CONFIG?.storageBucket) {
    try {
      const path = `${folder}/${Date.now()}_${Math.random().toString(36).slice(2, 7)}_${sanitizeFileName(file.name)}`;
      const { error } = await supabaseClient.storage
        .from(PLATFORM_CONFIG.storageBucket)
        .upload(path, file, { upsert: false });
      if (!error) {
        const { data: pubData } = supabaseClient.storage
          .from(PLATFORM_CONFIG.storageBucket)
          .getPublicUrl(path);
        if (pubData && pubData.publicUrl) {
          return { name: file.name, url: pubData.publicUrl, storagePath: path, viaStorage: true };
        }
      }
    } catch {}
  }
  return new Promise((resolve) => {
    if (file.size > 3 * 1024 * 1024) {
      return resolve({ name: file.name, url: null, oversized: true, viaStorage: false });
    }
    const r = new FileReader();
    r.onload = () => resolve({ name: file.name, url: r.result, oversized: false, viaStorage: false });
    r.onerror = () => resolve(null);
    r.readAsDataURL(file);
  });
}

async function deleteStorageAttachmentsIfPresent(item) {
  if (!supabaseClient || !PLATFORM_CONFIG?.storageBucket || !item) return;
  const paths = [
    item.videoAttachment?.storagePath,
    item.pdfAttachment?.storagePath,
    item.extraAttachment?.storagePath
  ].filter(Boolean);
  if (!paths.length) return;
  try {
    await supabaseClient.storage.from(PLATFORM_CONFIG.storageBucket).remove(paths);
  } catch (err) {
    console.warn("Failed to remove storage attachments:", err);
  }
}

async function publishOwnerContent(e) {
  e.preventDefault();
  if (!isOwnerUnlocked()) return;
  const trackId = document.getElementById("pubTrackId")?.value || "pc-learn";
  const subTrack =
    trackId === "english-learn"
      ? (document.getElementById("pubSubTrack")?.value || "english-vocabulary").trim()
      : "";
  const contentType = document.getElementById("pubContentType")?.value || "video";
  const title = (document.getElementById("pubTitle")?.value || "").trim();
  const desc = (document.getElementById("pubDesc")?.value || "").trim();
  const videoUrl = (document.getElementById("pubVideoUrl")?.value || "").trim();
  const pricingMode = document.getElementById("pubPricingMode")?.value || "free";
  const priceAmt = pricingMode === "paid" ? Math.max(0, Number(document.getElementById("pubPriceAmount")?.value || 0)) : 0;
  const priceCur = document.getElementById("pubPriceCurrency")?.value || "USD";

  if (!title) return;

  if (pricingMode === "paid") {
    const map = getCustomCoursePricingMap();
    map[trackId] = { isPaid: priceAmt > 0, amount: priceAmt, currency: priceCur };
    try {
      localStorage.setItem(CUSTOM_COURSE_PRICING_KEY, JSON.stringify(map));
    } catch {}
    applyCustomCoursePricingToInitialCourses();
    if (supabaseClient && PLATFORM_CONFIG?.pricingTable) {
      try {
        await supabaseClient.from(PLATFORM_CONFIG.pricingTable).upsert(
          {
            course_id: trackId,
            is_paid: priceAmt > 0,
            amount: priceAmt,
            currency: priceCur,
            updated_at: new Date().toISOString()
          },
          { onConflict: "course_id" }
        );
      } catch {}
    }
  }

  const [videoAttachment, pdfAttachment, extraAttachment] = await Promise.all([
    uploadFileToStorageOrFallback(document.getElementById("pubVideoFile")?.files?.[0], "videos"),
    uploadFileToStorageOrFallback(document.getElementById("pubPdfFile")?.files?.[0], "pdfs"),
    uploadFileToStorageOrFallback(document.getElementById("pubExtraFile")?.files?.[0], "attachments")
  ]);

  const newItem = {
    id: "pub_" + Date.now(),
    trackId,
    subTrack,
    contentType,
    title,
    desc: desc || "محتوى مضاف بواسطة فريق Codexia.",
    pricingMode,
    priceAmount: priceAmt,
    priceCurrency: priceCur,
    videoUrl,
    videoAttachment,
    pdfAttachment,
    extraAttachment,
    createdAt: new Date().toLocaleDateString()
  };

  const items = dedupeAndCleanPublishedItems([newItem, ...getPublishedItems()]);
  try {
    localStorage.setItem(PUBLISHED_STORE_KEY, JSON.stringify(items));
  } catch {}

  if (supabaseClient && PLATFORM_CONFIG?.supabaseTable) {
    try {
      await supabaseClient.from(PLATFORM_CONFIG.supabaseTable).upsert({
        id: newItem.id,
        track_id: newItem.trackId,
        sub_track: newItem.subTrack,
        content_type: newItem.contentType,
        title: newItem.title,
        description: newItem.desc,
        pricing_mode: newItem.pricingMode,
        price_amount: newItem.priceAmount,
        price_currency: newItem.priceCurrency,
        video_url: newItem.videoUrl,
        video_attachment: newItem.videoAttachment,
        pdf_attachment: newItem.pdfAttachment,
        extra_attachment: newItem.extraAttachment,
        created_at: new Date().toISOString()
      });
    } catch {}
  }

  e.target.reset();
  toggleOwnerPublishPriceField();
  toggleEnglishSubTrackField();
  if (typeof showNotice === "function") {
    showNotice("ownerAlert", "ok", `تم نشر "${title}" بنجاح.`);
  }
  renderPublishedFeed();
  renderOwnerInvoicesManager();
  renderCoursePricingManager();
  scheduleRenderAllLight(60);
}

async function deletePublishedItem(id) {
  if (!isOwnerUnlocked()) return;
  const targetId = String(id || "");
  addDeletedPublishedId(targetId);

  const targetItem = getPublishedItems().find((x) => String(x.id) === targetId);
  await deleteStorageAttachmentsIfPresent(targetItem);

  const items = getPublishedItems().filter((x) => String(x.id) !== targetId);
  try {
    localStorage.setItem(PUBLISHED_STORE_KEY, JSON.stringify(items));
  } catch {}

  if (supabaseClient && PLATFORM_CONFIG?.supabaseTable) {
    try {
      await supabaseClient.from(PLATFORM_CONFIG.supabaseTable).delete().eq("id", targetId);
    } catch {}
  }

  persistState();
  renderPublishedFeed();
  renderOwnerInvoicesManager();
  scheduleRenderAllLight(60);
}

function exportPublishedJson() {
  if (!isOwnerUnlocked()) return;
  const items = getPublishedItems();
  const blob = new Blob(
    [JSON.stringify({ platform: "Codexia", exportedAt: new Date().toISOString(), items }, null, 2)],
    { type: "application/json" }
  );
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "codexia-content-backup.json";
  a.click();
  URL.revokeObjectURL(url);
}

function importPublishedJson(e) {
  if (!isOwnerUnlocked()) return;
  const file = e.target.files?.[0];
  if (!file) return;
  const r = new FileReader();
  r.onload = () => {
    try {
      const parsed = JSON.parse(String(r.result || "{}"));
      const list = Array.isArray(parsed) ? parsed : Array.isArray(parsed.items) ? parsed.items : [];
      const existing = getPublishedItems();
      list.forEach((it) => {
        if (it && it.title) {
          existing.unshift({ ...it, id: it.id || "pub_" + Date.now() + "_" + Math.random().toString(36).slice(2, 5) });
        }
      });
      const cleaned = dedupeAndCleanPublishedItems(existing);
      localStorage.setItem(PUBLISHED_STORE_KEY, JSON.stringify(cleaned));
      renderPublishedFeed();
      scheduleRenderAllLight(60);
      if (typeof showNotice === "function") {
        showNotice("ownerAlert", "ok", "تم استيراد نسخة JSON بنجاح.");
      }
    } catch {
      if (typeof showNotice === "function") {
        showNotice("ownerAlert", "err", "ملف JSON غير صالح.");
      }
    }
  };
  r.readAsText(file);
}

async function syncFromSupabaseCloud(notify = false) {
  if (!supabaseClient) {
    if (notify && typeof showNotice === "function") {
      showNotice("ownerAlert", "warn", "Supabase غير مفعّل حالياً في env-config.js؛ البيانات محفوظة محلياً و JSON.");
    }
    return;
  }
  await hydrateCloudStateOnStartup();
  renderPublishedFeed();
  renderOwnerInvoicesManager();
  renderCoursePricingManager();
  scheduleRenderAllLight(60);
  if (notify && typeof showNotice === "function") {
    showNotice("ownerAlert", "ok", "تمت المزامنة السحابية مع Supabase بنجاح.");
  }
}

function renderPublishedFeed() {
  const items = getPublishedItems();
  const badge = document.getElementById("publishedBadgeCount");
  if (badge) badge.textContent = `${items.length} عنصر`;
  const box = document.getElementById("publishedItemsList");
  if (!box) return;
  if (!items.length) {
    box.innerHTML = `<p style="color:var(--text-muted); font-size:0.76rem;">لا يوجد محتوى مضاف بعد.</p>`;
    return;
  }
  box.innerHTML = items
    .map(
      (it) => `
      <div style="padding:9px 10px; border:1px solid var(--border); border-radius:9px; background:var(--bg-surface);">
        <div style="display:flex; justify-content:space-between; gap:6px;">
          <strong style="font-size:0.8rem;">${escapeHtml(it.title)}</strong>
          <button type="button" class="btn" style="padding:2px 7px; font-size:0.68rem;" onclick="deletePublishedItem('${escapeHtml(it.id)}')">حذف</button>
        </div>
        <div style="font-size:0.7rem; color:var(--text-muted); margin:2px 0;">${escapeHtml(it.trackId)}${it.subTrack ? ` • ${escapeHtml(it.subTrack)}` : ""} • ${escapeHtml(it.createdAt)}</div>
        <p style="font-size:0.74rem; color:var(--text-muted);">${escapeHtml(it.desc)}</p>
      </div>
    `
    )
    .join("");
}

function getAllInvoicesFlat() {
  const result = [];
  if (!state.invoicesByUser || typeof state.invoicesByUser !== "object") return result;
  Object.entries(state.invoicesByUser).forEach(([ownerKey, list]) => {
    if (!Array.isArray(list)) return;
    list.forEach((inv) => result.push({ ...inv, ownerKey: inv.ownerKey || ownerKey }));
  });
  return result.slice(0, 100);
}

function renderOwnerInvoicesManager() {
  const box = document.getElementById("ownerInvoicesList");
  const badge = document.getElementById("pendingInvoicesBadge");
  if (!box) return;
  const allInvs = getAllInvoicesFlat();
  const pendingCount = allInvs.filter(
    (i) => i.status !== "Paid" && i.status !== "Confirmed" && i.status !== "Enrolled"
  ).length;
  if (badge) badge.textContent = `${pendingCount} معلّقة`;
  if (!allInvs.length) {
    box.innerHTML = `<p style="color:var(--text-muted); font-size:0.76rem;">لا توجد فواتير مسجلة حالياً.</p>`;
    return;
  }
  box.innerHTML = allInvs
    .map((inv) => {
      const isConfirmed = inv.status === "Paid" || inv.status === "Confirmed" || inv.status === "Enrolled";
      const sName = inv.studentName || "غير محدد";
      const sEmail = inv.studentEmail || inv.ownerKey || "guest";
      return `
        <div style="padding:8px 10px; border:1px solid var(--border); border-radius:9px; background:var(--bg-surface); display:flex; justify-content:space-between; align-items:center; gap:8px; flex-wrap:wrap; font-size:0.76rem;">
          <div>
            <strong>${escapeHtml(inv.invoiceNumber)}</strong> — ${escapeHtml(inv.courseTitle)}
            <div style="font-size:0.68rem; color:var(--text-muted);">
              ${escapeHtml(inv.amount)} • ${escapeHtml(inv.date)}
            </div>
            <div style="font-size:0.68rem; color:var(--text-muted);">
              الطالب: <strong>${escapeHtml(sName)}</strong> | الإيميل: <strong>${escapeHtml(sEmail)}</strong> | الحساب: <code>${escapeHtml(inv.ownerKey || "guest")}</code>
            </div>
          </div>
          <div style="display:flex; align-items:center; gap:6px;">
            <span class="badge pc-badge">${escapeHtml(inv.status)}</span>
            ${
              !isConfirmed
                ? `<button type="button" class="btn btn-primary" style="padding:3px 8px; font-size:0.68rem;" onclick="activateInvoiceForStudent('${escapeHtml(inv.invoiceNumber)}')">تفعيل للطالب</button>`
                : ""
            }
          </div>
        </div>
      `;
    })
    .join("");
}

function resetAllPlatformDataFromOwner() {
  if (!isOwnerUnlocked()) return;
  state.enrolledIds = [];
  state.paidUnlockedIds = [];
  state.completedLessonIds = [];
  state.lessonWatchProgress = {};
  state.invoicesByUser = { guest: [] };
  try {
    localStorage.removeItem(PUBLISHED_STORE_KEY);
    localStorage.removeItem(CUSTOM_COURSE_PRICING_KEY);
    localStorage.removeItem(CODEXIA_HIDDEN_COURSES_KEY);
    localStorage.removeItem(CODEXIA_DELETED_PUBLISHED_KEY);
    localStorage.removeItem(PAYMENT_METHODS_CACHE_KEY);
  } catch {}
  state.deletedPublishedIds = [];
  syncInitialCourses();
  persistState();
  scheduleRenderAllLight(60);
  renderPublishedFeed();
  renderOwnerInvoicesManager();
  renderCoursePricingManager();
  if (typeof showNotice === "function") {
    showNotice("ownerAlert", "ok", "تمت إعادة ضبط البيانات بنجاح.");
  }
}

/* ---------------- CODEXIA LOCAL CHECKOUT & PER-STUDENT ACTIVATION ---------------- */
function resolveCourseCheckoutMeta(courseIdOrObj) {
  const courseObj = typeof courseIdOrObj === "object" && courseIdOrObj !== null ? courseIdOrObj : null;
  const courseId = String(courseObj?.id || courseIdOrObj || "").trim();
  const pricingMap = getCustomCoursePricingMap();
  const customPrice = pricingMap && courseId && pricingMap[courseId] ? pricingMap[courseId] : null;
  const pubItems = getPublishedItems();
  const pubMatch = pubItems.find((item) => String(item.id) === courseId);

  const baseCourse =
    typeof INITIAL_COURSES !== "undefined" && Array.isArray(INITIAL_COURSES)
      ? INITIAL_COURSES.find((c) => String(c.id) === courseId)
      : null;

  let isPaid = false;
  let amount = 0;
  let currency = "USD";

  if (customPrice) {
    isPaid = Boolean(customPrice.isPaid) && Number(customPrice.amount || 0) > 0;
    amount = Number(customPrice.amount || 0);
    currency = customPrice.currency || "USD";
  } else if (pubMatch && pubMatch.pricingMode === "paid") {
    isPaid = Number(pubMatch.priceAmount || 0) > 0;
    amount = Number(pubMatch.priceAmount || 0);
    currency = pubMatch.priceCurrency || "USD";
  } else if (baseCourse) {
    isPaid = Number(baseCourse.price_cents || 0) > 0;
    amount = Number(baseCourse.price_cents || 0) / 100;
    currency = baseCourse.currency || "USD";
  }

  const title =
    courseObj?.title_ar ||
    courseObj?.title ||
    pubMatch?.title ||
    baseCourse?.title_ar ||
    courseId ||
    "كورس Codexia";

  return {
    courseId,
    title,
    isPaid,
    amount,
    currency,
    formattedAmount: isPaid ? `${amount.toFixed(2)} ${currency}` : "مجاني"
  };
}

function getStudentIdentityForCheckout() {
  const ownerKey = getInvoiceOwnerKey();
  const name =
    (state.user && (state.user.full_name || state.user.name || state.user.fullName)) ||
    (ownerKey !== "guest" ? ownerKey.split("@")[0] : "طالب زائر");
  const email =
    (state.user && state.user.email) ||
    (ownerKey !== "guest" ? ownerKey : "غير مسجل (زائر)");

  return {
    name: String(name).trim(),
    email: String(email).trim(),
    ownerKey: String(ownerKey).trim()
  };
}

function buildWhatsappOrderMessage({ invoiceNumber, courseMeta, student }) {
  return [
    "مرحباً فريق Codexia،",
    "أود تأكيد التحويل المحلي وتفعيل الكورس التالي على حسابي:",
    `• اسم الكورس: ${courseMeta.title}`,
    `• معرّف الكورس: ${courseMeta.courseId}`,
    `• السعر: ${courseMeta.formattedAmount}`,
    `• رقم الفاتورة: ${invoiceNumber}`,
    `• اسم الطالب: ${student.name}`,
    `• البريد الإلكتروني في المنصة: ${student.email}`,
    `• معرّف الحساب: ${student.ownerKey}`,
    "",
    "مرفق إيصال التحويل (محفظة / فيزا) للمراجعة والتفعيل."
  ].join("\n");
}

function createWhatsappCheckoutUrl(messageText) {
  const cleanPhone = String(CODEXIA_WHATSAPP_NUMBER || "").replace(/[^\d]/g, "");
  const encoded = encodeURIComponent(messageText);
  return cleanPhone
    ? `https://wa.me/${cleanPhone}?text=${encoded}`
    : `https://api.whatsapp.com/send?text=${encoded}`;
}

async function openLocalCheckoutModal(invoiceRecord, courseMeta, student, channel = "local") {
  const allMethods = await fetchPaymentMethodsFromCloud();
  const filtered = allMethods.filter((m) => !channel || m.channel === channel);
  const methods = filtered.length ? filtered : allMethods;

  const whatsappMessage = buildWhatsappOrderMessage({
    invoiceNumber: invoiceRecord.invoiceNumber,
    courseMeta,
    student
  });
  const whatsappUrl = createWhatsappCheckoutUrl(whatsappMessage);

  const modalBody = document.getElementById("courseModalBody");
  const modalBackdrop = document.getElementById("courseModal");
  if (!modalBody || !modalBackdrop) {
    return { ok: true, invoice: invoiceRecord, whatsappUrl, messageText: whatsappMessage };
  }

  const methodsHtml = methods.length
    ? methods
        .map(
          (m) => `
          <div style="padding:10px; border:1px solid var(--border); border-radius:10px; background:var(--bg-surface); margin-bottom:8px;">
            <div style="display:flex; justify-content:space-between; align-items:center; gap:6px;">
              <strong>${escapeHtml(m.label_ar || m.provider || m.id)}</strong>
              <span class="badge pc-badge">${escapeHtml(m.provider || "local")}</span>
            </div>
            <p style="font-size:0.76rem; color:var(--text-muted); margin:6px 0;">${escapeHtml(m.instructions_ar || "")}</p>
            ${m.account_ref ? `<div style="font-size:0.76rem;">المرجع / الرقم: <code style="user-select:all;">${escapeHtml(m.account_ref)}</code></div>` : ""}
            ${
              m.checkout_url
                ? `<a class="btn btn-primary" style="margin-top:8px; display:inline-block;" href="${escapeHtml(m.checkout_url)}" target="_blank" rel="noopener noreferrer">فتح بوابة الدفع</a>`
                : ""
            }
          </div>
        `
        )
        .join("")
    : `<p style="font-size:0.78rem; color:var(--text-muted);">لا توجد وسائل تحويل محلي مفعّلة في الجدول حالياً.</p>`;

  modalBody.innerHTML = `
    <button type="button" class="btn" style="position:absolute; top:10px; inset-inline-end:10px;" onclick="closeModal('courseModal')">✕</button>
    <span class="badge en-badge">💳 التحويل المحلي (محافظ / فيزا)</span>
    <h3 style="margin:8px 0 4px;">${escapeHtml(courseMeta.title)}</h3>
    <p style="font-size:0.76rem; color:var(--text-muted); margin-bottom:10px;">
      رقم الفاتورة: <strong>${escapeHtml(invoiceRecord.invoiceNumber)}</strong> • المبلغ: <strong>${escapeHtml(courseMeta.formattedAmount)}</strong>
    </p>
    ${methodsHtml}
    <div style="display:flex; gap:8px; flex-wrap:wrap; margin-top:10px;">
      <a class="btn btn-success" href="${whatsappUrl}" target="_blank" rel="noopener noreferrer">إرسال إيصال التحويل عبر واتساب</a>
      <button type="button" class="btn" onclick="closeModal('courseModal')">إغلاق</button>
    </div>
  `;

  modalBackdrop.classList.add("open");
  return { ok: true, invoice: invoiceRecord, whatsappUrl, messageText: whatsappMessage };
}

function requestPaidCourseViaWhatsapp(courseIdOrObj, existingInvoice = null, channel = "local") {
  const courseMeta = resolveCourseCheckoutMeta(courseIdOrObj);
  const student = getStudentIdentityForCheckout();
  const invoiceNumber =
    existingInvoice?.invoiceNumber ||
    "INV-" +
      Date.now().toString().slice(-6) +
      "-" +
      Math.random().toString(36).slice(2, 5).toUpperCase();
  const nowLabel = existingInvoice?.date || new Date().toLocaleString();

  const invoiceRecord = existingInvoice || {
    invoiceNumber,
    courseId: courseMeta.courseId,
    courseTitle: courseMeta.title,
    amount: courseMeta.formattedAmount,
    status: "Pending Local Payment",
    studentName: student.name,
    studentEmail: student.email,
    ownerKey: student.ownerKey,
    date: nowLabel
  };

  addUserInvoice(invoiceRecord);
  persistState();
  renderOwnerInvoicesManager();
  openLocalCheckoutModal(invoiceRecord, courseMeta, student, channel);

  return {
    ok: true,
    invoice: invoiceRecord
  };
}

function canAccessPaidCourseDirectly(courseIdOrObj) {
  const meta = resolveCourseCheckoutMeta(courseIdOrObj);
  if (!meta.isPaid) return true;
  return Array.isArray(state.paidUnlockedIds) && state.paidUnlockedIds.includes(meta.courseId);
}

function handleCourseAccessOrCheckout(courseIdOrObj, openCallback) {
  const meta = resolveCourseCheckoutMeta(courseIdOrObj);
  if (!meta.isPaid || canAccessPaidCourseDirectly(meta)) {
    if (typeof openCallback === "function") return openCallback(courseIdOrObj);
    return true;
  }
  return requestPaidCourseViaWhatsapp(courseIdOrObj, null, "local");
}

async function activateInvoiceForStudent(invoiceNumber) {
  if (!isOwnerUnlocked()) return;
  const targetNum = String(invoiceNumber || "").trim();
  let activatedCourseId = "";
  let activatedOwnerKey = "";
  let updatedInvoiceObj = null;

  if (state.invoicesByUser && typeof state.invoicesByUser === "object") {
    Object.entries(state.invoicesByUser).forEach(([ownerKey, list]) => {
      if (!Array.isArray(list)) return;
      state.invoicesByUser[ownerKey] = list.map((inv) => {
        if (inv.invoiceNumber === targetNum) {
          activatedCourseId = inv.courseId;
          activatedOwnerKey = String(inv.ownerKey || ownerKey).trim().toLowerCase();
          updatedInvoiceObj = { ...inv, status: "Confirmed" };
          return updatedInvoiceObj;
        }
        return inv;
      });
    });
  }

  const currentOwnerKey = getInvoiceOwnerKey();
  if (activatedCourseId && activatedOwnerKey === currentOwnerKey) {
    if (!Array.isArray(state.paidUnlockedIds)) state.paidUnlockedIds = [];
    if (!state.paidUnlockedIds.includes(activatedCourseId)) {
      state.paidUnlockedIds.push(activatedCourseId);
    }
    if (!Array.isArray(state.enrolledIds)) state.enrolledIds = [];
    if (!state.enrolledIds.includes(activatedCourseId)) {
      state.enrolledIds.push(activatedCourseId);
    }
  }

  if (supabaseClient && PLATFORM_CONFIG?.progressTable && activatedOwnerKey && activatedCourseId) {
    try {
      const { data: existingProg } = await supabaseClient
        .from(PLATFORM_CONFIG.progressTable)
        .select("enrolled_ids")
        .eq("owner_key", activatedOwnerKey)
        .limit(1);
      const prevEnrolled = Array.isArray(existingProg?.[0]?.enrolled_ids) ? existingProg[0].enrolled_ids : [];
      const nextEnrolled = Array.from(new Set([...prevEnrolled, activatedCourseId]));
      await supabaseClient.from(PLATFORM_CONFIG.progressTable).upsert(
        {
          owner_key: activatedOwnerKey,
          enrolled_ids: nextEnrolled,
          updated_at: new Date().toISOString()
        },
        { onConflict: "owner_key" }
      );
    } catch {}
  }

  if (supabaseClient && PLATFORM_CONFIG?.invoicesTable && updatedInvoiceObj) {
    try {
      await supabaseClient
        .from(PLATFORM_CONFIG.invoicesTable)
        .update({ status: "Confirmed", updated_at: new Date().toISOString() })
        .eq("invoice_number", targetNum);
    } catch {}
  }

  persistState();
  renderOwnerInvoicesManager();
  scheduleRenderAllLight(60);
  if (typeof showNotice === "function") {
    showNotice("ownerAlert", "ok", `تم تأكيد الفاتورة ${targetNum} وتفعيل الكورس لحساب الطالب.`);
  }
}

/* ---------------- FORCE DELETE COURSE FROM OWNER PANEL (INITIAL + PUBLISHED) ---------------- */
async function codexiaForceDeleteCourseEverywhere(courseId) {
  if (!isOwnerUnlocked()) return;
  const id = String(courseId || "").trim();
  if (!id) return;

  const hidden = getHiddenCourseIds();
  if (!hidden.includes(id)) {
    hidden.push(id);
    saveHiddenCourseIds(hidden);
    await syncHiddenCoursesToCloud(hidden);
  }

  addDeletedPublishedId(id);

  const matchedPub = getPublishedItems().find((item) => String(item.id) === id);
  if (matchedPub) {
    await deleteStorageAttachmentsIfPresent(matchedPub);
  }

  const filteredPub = getPublishedItems().filter((item) => String(item.id) !== id);
  try {
    localStorage.setItem(PUBLISHED_STORE_KEY, JSON.stringify(filteredPub));
  } catch {}

  if (Array.isArray(state.enrolledIds)) {
    state.enrolledIds = state.enrolledIds.filter((eid) => String(eid) !== id);
  }
  if (Array.isArray(state.paidUnlockedIds)) {
    state.paidUnlockedIds = state.paidUnlockedIds.filter((eid) => String(eid) !== id);
  }

  if (supabaseClient && PLATFORM_CONFIG?.supabaseTable) {
    try {
      await supabaseClient.from(PLATFORM_CONFIG.supabaseTable).delete().eq("id", id);
    } catch {}
  }

  if (typeof syncInitialCourses === "function") syncInitialCourses();
  persistState();
  renderCoursePricingManager();
  renderPublishedFeed();
  scheduleRenderAllLight(60);
  if (typeof showNotice === "function") {
    showNotice("ownerAlert", "ok", "تم حذف الكورس وإخفاؤه ومزامنته مع Supabase.");
  }
}

function syncInitialCourses() {
  if (typeof INITIAL_COURSES === "undefined" || !Array.isArray(INITIAL_COURSES)) return;
  if (!window.__CODEXIA_ALL_INITIAL_COURSES__) {
    window.__CODEXIA_ALL_INITIAL_COURSES__ = [...INITIAL_COURSES];
  }
  const hiddenSet = new Set(getHiddenCourseIds());
  const fresh = window.__CODEXIA_ALL_INITIAL_COURSES__.filter((c) => !hiddenSet.has(String(c.id)));
  INITIAL_COURSES.length = 0;
  INITIAL_COURSES.push(...fresh);
  applyCustomCoursePricingToInitialCourses();
}

(function patchCourseRenderingForHiddenIds() {
  syncInitialCourses();
  const _origRenderAll = typeof renderAll === "function" ? renderAll : null;
  if (_origRenderAll && !_origRenderAll.__codexiaHiddenPatched) {
    const wrapped = function (...args) {
      syncInitialCourses();
      return _origRenderAll.apply(this, args);
    };
    wrapped.__codexiaHiddenPatched = true;
    window.renderAll = wrapped;
  }
})();

function injectDeleteButtonsOnce() {
  const pricingList = document.getElementById("ownerCoursePricingList");
  if (!pricingList) return;

  const pool = [
    ...(Array.isArray(window.__CODEXIA_ALL_INITIAL_COURSES__) ? window.__CODEXIA_ALL_INITIAL_COURSES__ : []),
    ...(typeof INITIAL_COURSES !== "undefined" && Array.isArray(INITIAL_COURSES) ? INITIAL_COURSES : []),
    ...getPublishedItems()
  ];

  const saveButtons = Array.from(pricingList.querySelectorAll("button")).filter((btn) =>
    (btn.textContent || "").includes("حفظ التسعير")
  );

  saveButtons.forEach((saveBtn) => {
    const targetContainer = saveBtn.parentElement;
    if (!targetContainer || targetContainer.querySelector(".codexia-delete-course-btn")) return;

    const card = targetContainer.closest("[data-course-id]") || targetContainer.parentElement || targetContainer;
    const domCourseId = String(card?.getAttribute?.("data-course-id") || "").trim();
    const clean = String(card.innerText || card.textContent || "").replace(/\s+/g, " ").trim();
    const matched =
      pool.find((c) => c && domCourseId && String(c.id).trim() === domCourseId) ||
      pool.find((c) => {
        if (!c) return false;
        const t = String(c.title_ar || c.title || "").replace(/\s+/g, " ").trim();
        const id = String(c.id || "").trim();
        return (t && clean.includes(t)) || (id && clean.includes(id));
      });

    if (!matched || !matched.id) return;

    const delBtn = document.createElement("button");
    delBtn.type = "button";
    delBtn.className = "btn codexia-delete-course-btn";
    delBtn.textContent = "حذف";
    delBtn.style.cssText =
      "padding:4px 10px; font-size:0.75rem; font-weight:700; background:#dc2626; color:#ffffff; border:none; border-radius:6px; cursor:pointer; margin-right:6px;";

    delBtn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      codexiaForceDeleteCourseEverywhere(matched.id);
    });

    targetContainer.appendChild(delBtn);
  });
}

function toggleEnglishSubTrackField() {
  const trackSelect = document.getElementById("pubTrackId");
  const subTrackWrapper = document.getElementById("pubEnglishSubTrackField");
  if (!trackSelect || !subTrackWrapper) return;
  subTrackWrapper.style.display = trackSelect.value === "english-learn" ? "block" : "none";
}
window.toggleEnglishSubTrackField = toggleEnglishSubTrackField;

(function initOwnerHashAndAuthSync() {
  function handleOwnerHashRoute() {
    if (String(window.location.hash || "").toLowerCase() === "#owner") {
      if (typeof switchView === "function") {
        switchView("owner");
      }
      if (!isOwnerUnlocked() && typeof openAuthModal === "function") {
        openAuthModal("login");
      }
      if (typeof renderOwnerGate === "function") {
        renderOwnerGate();
      }
    }
  }

  window.addEventListener("hashchange", handleOwnerHashRoute);
  window.addEventListener("DOMContentLoaded", () => {
    updateOwnerHeaderState();
    handleOwnerHashRoute();
  });

  if (supabaseClient && supabaseClient.auth && typeof supabaseClient.auth.onAuthStateChange === "function") {
    supabaseClient.auth.onAuthStateChange((_event, session) => {
      if (session && session.user) {
        state.user = Object.assign({}, state.user || {}, {
          id: session.user.id,
          email: session.user.email,
          app_metadata: session.user.app_metadata || {},
          user_metadata: session.user.user_metadata || {},
          role: session.user.app_metadata?.codexia_role || session.user.role || ""
        });
      }
      updateOwnerHeaderState();
      if (typeof renderOwnerGate === "function") {
        renderOwnerGate();
      }
    });
  }
})();


/* ---------------- OWNER CAPSTONE, REFERRALS & CERTIFICATES ---------------- */
async function fetchCapstoneSubmissionsForOwner() {
  if (!supabaseClient || !PLATFORM_CONFIG?.capstonesTable) return [];
  try {
    const { data, error } = await supabaseClient
      .from(PLATFORM_CONFIG.capstonesTable)
      .select("*")
      .order("submitted_at", { ascending: false })
      .limit(50);
    if (!error && Array.isArray(data)) return data;
  } catch (err) {
    console.warn("Capstone fetch failed:", err);
  }
  return [];
}

async function reviewCapstoneSubmission(submissionId, status, feedback = "") {
  if (!isOwnerUnlocked() || !supabaseClient || !PLATFORM_CONFIG?.capstonesTable) return { ok: false };
  try {
    const { error } = await supabaseClient
      .from(PLATFORM_CONFIG.capstonesTable)
      .update({
        status,
        feedback,
        reviewed_at: new Date().toISOString()
      })
      .eq("id", submissionId);
    if (error) return { ok: false, error: error.message };
    if (typeof showNotice === "function") {
      showNotice("ownerAlert", "ok", `تم تحديث حالة مشروع Capstone إلى ${status}.`);
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err?.message || String(err) };
  }
}

async function verifyOwnerReferralAndCertificate(codeOrVerify) {
  if (!isOwnerUnlocked() || !supabaseClient) return { ok: false };
  const clean = String(codeOrVerify || "").trim();
  if (!clean) return { ok: false };
  try {
    if (PLATFORM_CONFIG?.certificatesTable) {
      const { data: certs } = await supabaseClient
        .from(PLATFORM_CONFIG.certificatesTable)
        .select("*")
        .eq("verify_code", clean)
        .limit(1);
      if (Array.isArray(certs) && certs[0]) {
        return { ok: true, type: "certificate", record: certs[0] };
      }
    }
    if (PLATFORM_CONFIG?.referralsTable) {
      const { data: refs } = await supabaseClient
        .from(PLATFORM_CONFIG.referralsTable)
        .select("*")
        .eq("referral_code", clean)
        .limit(1);
      if (Array.isArray(refs) && refs[0]) {
        return { ok: true, type: "referral", record: refs[0] };
      }
    }
  } catch (err) {
    console.warn("Owner verify failed:", err);
  }
  return { ok: false };
}

window.CodexiaOwnerOps = {
  fetchCapstoneSubmissionsForOwner,
  reviewCapstoneSubmission,
  verifyOwnerReferralAndCertificate
};

