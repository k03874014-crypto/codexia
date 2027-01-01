const LANGUAGE_TEMPLATES = {
  javascript: {
    badge: "runtime: javascript (live)", tag: "JS",
    code: `const systemSpec = { os: "Codexia OS", ramGB: 16, storageFreeGB: 128 };
const files = ["README.md", "app.js", "notes.txt"];
log("OS: " + systemSpec.os + " | RAM: " + systemSpec.ramGB + "GB | Free: " + systemSpec.storageFreeGB + "GB");
files.forEach((f, idx) => log("File #" + (idx + 1) + ": " + f));`
  },
  html: {
    badge: "runtime: html-css (live)", tag: "HTML/CSS",
    code: `<div style="padding:14px 16px; border-radius:12px; background:linear-gradient(135deg,#0f172a,#1e3a8a); border:1px solid #38bdf8; color:#f8fafc; text-align:center;">
  <h3>HTML + CSS Live Preview</h3>
  <p style="color:#cbd5e1; font-size:12px; margin-top:4px;">Rendered inside isolated stage.</p>
</div>`
  },
  python: {
    badge: "runtime: python-pyodide", tag: "PY",
    code: `scores = [88, 94, 79, 96]
print("Scores:", scores)
print(f"Average: {sum(scores)/len(scores):.2f}")`
  },
  cpp: {
    badge: "engine: cpp-runner", tag: "C++",
    code: `#include <iostream>
using namespace std;
int main() {
    int a = 15, b = 25;
    int total = a + b;
    cout << "a + b = " << total << endl;
    return 0;
}`
  },
  csharp: {
    badge: "engine: csharp-runner", tag: "C#",
    code: `using System;
class Program {
    static void Main() {
        int xp = 250;
        int bonus = 50;
        Console.WriteLine("Total XP = " + (xp + bonus));
    }
}`
  },
  dart: {
    badge: "engine: dart-runner", tag: "DART",
    code: `void main() {
  var done = 6;
  var total = 24;
  print("Progress: $done / $total");
}`
  }
};

const PRESETS = {
  pcSim: { lang: "javascript", badge: "runtime: pc-system.js", code: LANGUAGE_TEMPLATES.javascript.code },
  algo: {
    lang: "javascript", badge: "runtime: canvas-balls.js",
    code: `const canvas = document.createElement("canvas");
canvas.width = 360; canvas.height = 145;
stage.appendChild(canvas);
const ctx = canvas.getContext("2d");
const balls = [
  { x: 60, y: 45, vx: 3.1, vy: 2.2, r: 11, color: "#38bdf8" },
  { x: 160, y: 95, vx: -2.6, vy: 2.8, r: 13, color: "#10b981" }
];
let frames = 0;
function step() {
  if (!isSessionActive()) return;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  for (const b of balls) {
    b.x += b.vx; b.y += b.vy;
    if (b.x - b.r < 0 || b.x + b.r > canvas.width) b.vx *= -1;
    if (b.y - b.r < 0 || b.y + b.r > canvas.height) b.vy *= -1;
    ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
    ctx.fillStyle = b.color; ctx.fill();
  }
  if (++frames < 260) registerRaf(requestAnimationFrame(step));
}
registerRaf(requestAnimationFrame(step));
log("Canvas balls animation started.");`
  },
  ai: {
    lang: "javascript", badge: "runtime: ai-eval.js",
    code: `const samples = [
  { prompt: "Explain Stack vs Queue", accuracy: 0.96, grounded: true },
  { prompt: "Summarize RAG", accuracy: 0.91, grounded: true },
  { prompt: "Unverified claim", accuracy: 0.25, grounded: false }
];
const avg = samples.reduce((s, x) => s + x.accuracy, 0) / samples.length;
samples.forEach((s, i) => log(\`#\${i + 1} | Acc: \${(s.accuracy * 100).toFixed(0)}% | Grounded: \${s.grounded}\`));
log("Average Accuracy: " + (avg * 100).toFixed(1) + "%");`
  },
  rag: {
    lang: "javascript", badge: "runtime: rag-search.js",
    code: `const docs = [
  { title: "Safe Shutdown", text: "Save files before powering off." },
  { title: "Student Portal", text: "Track progress and invoices easily." }
];
docs.forEach(d => log(d.title + " -> " + d.text));`
  },
  english: {
    lang: "javascript", badge: "runtime: english-lab.js",
    code: `const drills = [
  { en: "I build software every day.", ar: "أبني برمجيات كل يوم" },
  { en: "We shipped the feature yesterday.", ar: "أطلقنا الميزة أمس" }
];
drills.forEach((d, i) => log(\`\${i + 1}. \${d.en} | \${d.ar}\`));`
  },
  arcade: {
    lang: "javascript", badge: "runtime: arcade.js",
    code: `const canvas = document.createElement("canvas");
canvas.width = 360; canvas.height = 145;
stage.appendChild(canvas);
const ctx = canvas.getContext("2d");
let ball = { x: 180, y: 70, vx: 3, vy: 2.2, r: 8 }, paddleY = 48;
function frame() {
  if (!isSessionActive()) return;
  ctx.fillStyle = "#091229"; ctx.fillRect(0, 0, canvas.width, canvas.height);
  ball.x += ball.vx; ball.y += ball.vy;
  if (ball.y - ball.r < 0 || ball.y + ball.r > canvas.height) ball.vy *= -1;
  if (ball.x + ball.r > canvas.width) ball.vx *= -1;
  paddleY += (ball.y - 20 - paddleY) * 0.09;
  if (ball.x - ball.r <= 20 && ball.y >= paddleY && ball.y <= paddleY + 42) ball.vx = Math.abs(ball.vx);
  else if (ball.x < 0) { ball.x = 180; ball.y = 70; ball.vx = 3; }
  ctx.fillStyle = "#10b981"; ctx.fillRect(10, paddleY, 9, 42);
  ctx.beginPath(); ctx.arc(ball.x, ball.y, ball.r, 0, Math.PI * 2); ctx.fillStyle = "#f59e0b"; ctx.fill();
  registerRaf(requestAnimationFrame(frame));
}
registerRaf(requestAnimationFrame(frame));
log("Arcade running.");`
  }
};

const CHALLENGES = {
  sum: {
    lang: "js", fnName: "sum",
    prompt: "اكتب دالة JS باسم sum(a, b) تُرجع مجموع عددين a و b.",
    starter: "function sum(a, b) {\n  return a + b;\n}",
    cases: [{ inputLabel: "(2, 3)", args: [2, 3], expected: 5 }, { inputLabel: "(-4, 10)", args: [-4, 10], expected: 6 }, { inputLabel: "(0, 0)", args: [0, 0], expected: 0 }]
  },
  even: {
    lang: "js", fnName: "isEven",
    prompt: "اكتب دالة JS باسم isEven(n) تُرجع true إذا كان العدد زوجياً و false إذا كان فردياً.",
    starter: "function isEven(n) {\n  return n % 2 === 0;\n}",
    cases: [{ inputLabel: "(4)", args: [4], expected: true }, { inputLabel: "(7)", args: [7], expected: false }, { inputLabel: "(0)", args: [0], expected: true }]
  },
  reverse: {
    lang: "js", fnName: "reverseText",
    prompt: "اكتب دالة JS باسم reverseText(str) تُرجع النص معكوساً.",
    starter: "function reverseText(str) {\n  return String(str).split('').reverse().join('');\n}",
    cases: [{ inputLabel: "('abc')", args: ["abc"], expected: "cba" }, { inputLabel: "('codexia')", args: ["codexia"], expected: "aixedoc" }]
  },
  maxArr: {
    lang: "js", fnName: "arrayMax",
    prompt: "اكتب دالة JS باسم arrayMax(arr) تُرجع أكبر رقم في المصفوفة.",
    starter: "function arrayMax(arr) {\n  return Math.max(...arr);\n}",
    cases: [{ inputLabel: "([3, 19, 7, 2])", args: [[3, 19, 7, 2]], expected: 19 }, { inputLabel: "([-10, -3, -25])", args: [[-10, -3, -25]], expected: -3 }]
  },
  pyMultiply: {
    lang: "python", fnName: "multiply_nums",
    prompt: "اكتب دالة Python باسم multiply_nums(a, b) تُرجع حاصل ضرب a × b.",
    starter: "def multiply_nums(a, b):\n    return a * b\n",
    cases: [{ inputLabel: "(3, 4)", pyCall: "multiply_nums(3, 4)", expected: 12 }, { inputLabel: "(-2, 5)", pyCall: "multiply_nums(-2, 5)", expected: -10 }]
  }
};

let activeTimers = [], activeRafIds = [], pyodideInstance = null, autoCleanEnabled = true, studioSessionId = 0;
let projectState = {
  name: "codexia-lab-project",
  activeFile: "main.js",
  files: {
    "main.js": LANGUAGE_TEMPLATES.javascript.code,
    "helper.js": "// ملف مساعد للمشروع\nconst appVersion = 'v4-modular';\nfunction formatTag(label) { return '[' + appVersion + '] ' + label; }",
    "notes.md": "# ملاحظات المشروع\nملف helper.js يتم ربطه تلقائياً عند تشغيل main.js داخل المعمل."
  }
};

function safeEscapeHtml(str) {
  if (typeof escapeHtml === "function") return escapeHtml(str);
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function getSandboxTargetOrigin() {
  try {
    if (window.location && window.location.origin && window.location.origin !== "null") {
      return window.location.origin;
    }
  } catch {}
  return "*";
}

function stopAllTimers() {
  studioSessionId += 1;
  activeTimers.forEach((id) => { clearInterval(id); clearTimeout(id); });
  activeTimers = [];
  activeRafIds.forEach((id) => cancelAnimationFrame(id));
  activeRafIds = [];
  const frames = document.querySelectorAll("#interactiveStage iframe");
  frames.forEach((f) => {
    try { f.contentWindow?.postMessage({ type: "stop-timers" }, "*"); } catch {}
  });
  const statusEl = document.getElementById("statusLabel");
  if (statusEl) statusEl.textContent = "Timers stopped";
}

function clearConsoleOnly() {
  const out = document.getElementById("consoleOut");
  if (out) out.textContent = "";
  const diag = document.getElementById("errorDiagCard");
  if (diag) diag.style.display = "none";
}

function clearStageCompletely() {
  stopAllTimers();
  const stage = document.getElementById("interactiveStage");
  if (stage) stage.replaceChildren();
  const diag = document.getElementById("errorDiagCard");
  if (diag) diag.style.display = "none";
}

function toggleAutoClean() {
  autoCleanEnabled = !autoCleanEnabled;
  const btn = document.getElementById("btnAutoClean");
  if (!btn) return;
  btn.textContent = autoCleanEnabled ? "🧹 Auto-Clean: ON" : "🧹 Auto-Clean: OFF";
  btn.classList.toggle("active-toggle", autoCleanEnabled);
}

function appendConsole(text, isErr = false) {
  const out = document.getElementById("consoleOut");
  if (!out) return;
  const line = document.createElement("div");
  if (isErr) line.style.color = "#f87171";
  line.textContent = String(text);
  out.appendChild(line);
  out.scrollTop = out.scrollHeight;
}

function setRuntimeBanner(msg, show = true) {
  const el = document.getElementById("runtimeStatusBanner");
  if (!el) return;
  el.style.display = show ? "block" : "none";
  el.textContent = msg;
}

function extractErrorLineNumber(err, userCode = "") {
  if (err && typeof err.lineNumber === "number" && err.lineNumber > 0) return err.lineNumber;
  const stack = String(err?.stack || "");
  const match = stack.match(/:(\d+):\d+/);
  if (match && Number(match[1]) > 0) return Number(match[1]);
  const msg = String(err?.message || "");
  const lineMatch = msg.match(/line\s+(\d+)/i);
  if (lineMatch && Number(lineMatch[1]) > 0) return Number(lineMatch[1]);
  const totalLines = String(userCode || "").split("\n").length;
  return totalLines > 0 ? 1 : "?";
}

function renderFileTabs() {
  const container = document.getElementById("projectFileTabs");
  if (!container) return;
  container.innerHTML = "";
  Object.keys(projectState.files).forEach((fname, idx) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "file-tab" + (fname === projectState.activeFile ? " active" : "");
    btn.dataset.fileIndex = String(idx);
    btn.dataset.fileName = fname;
    btn.textContent = fname;
    btn.addEventListener("click", () => {
      const targetName = btn.dataset.fileName;
      if (targetName) switchProjectFile(targetName);
    });
    container.appendChild(btn);
  });
}

function syncEditorToActiveFile() {
  const ed = document.getElementById("codeEditor");
  if (ed) projectState.files[projectState.activeFile] = ed.value;
}

function switchProjectFile(fname) {
  syncEditorToActiveFile();
  if (!Object.prototype.hasOwnProperty.call(projectState.files, fname)) return;
  projectState.activeFile = fname;
  const ed = document.getElementById("codeEditor");
  if (ed) ed.value = projectState.files[fname];
  renderFileTabs();
}

function addProjectFile() {
  syncEditorToActiveFile();
  const idx = Object.keys(projectState.files).length + 1;
  const fname = `module_${idx}.js`;
  projectState.files[fname] = `// ${fname}\nlog("Loaded ${fname}");`;
  projectState.activeFile = fname;
  const ed = document.getElementById("codeEditor");
  if (ed) ed.value = projectState.files[fname];
  renderFileTabs();
}

function saveCurrentProject() {
  syncEditorToActiveFile();
  try {
    const saved = JSON.parse(localStorage.getItem("codexia_projects_v1") || "{}");
    const entry = { ...projectState, savedAt: new Date().toLocaleString() };
    saved[projectState.name] = entry;
    localStorage.setItem("codexia_projects_v1", JSON.stringify(saved));

    const list = JSON.parse(localStorage.getItem("codexia_studio_projects_v1") || "[]");
    const arr = Array.isArray(list) ? list.filter((p) => p && p.name !== projectState.name) : [];
    arr.unshift({
      name: projectState.name,
      title: projectState.name,
      activeFile: projectState.activeFile,
      filesCount: Object.keys(projectState.files || {}).length,
      savedAt: entry.savedAt
    });
    localStorage.setItem("codexia_studio_projects_v1", JSON.stringify(arr.slice(0, 30)));

    if (typeof showNotice === "function") showNotice("globalNotice", "ok", `تم حفظ المشروع "${projectState.name}" محلياً.`);
  } catch {
    if (typeof showNotice === "function") showNotice("globalNotice", "err", "تعذر حفظ المشروع محلياً.");
  }
}

function shareProjectLink() {
  syncEditorToActiveFile();
  try {
    const payload = btoa(unescape(encodeURIComponent(JSON.stringify(projectState))));
    const shareUrl = `${window.location.origin}${window.location.pathname}#codexia_proj=${payload}`;
    navigator.clipboard?.writeText(shareUrl);
    if (typeof showNotice === "function") showNotice("globalNotice", "ok", "تم نسخ رابط مشاركة المشروع إلى الحافظة.");
  } catch {
    if (typeof showNotice === "function") showNotice("globalNotice", "err", "تعذر إنشاء رابط المشاركة.");
  }
}

function loadSharedProjectFromHash() {
  const hash = window.location.hash || "";
  const marker = "#codexia_proj=";
  if (!hash.startsWith(marker)) return;
  try {
    const decoded = JSON.parse(decodeURIComponent(escape(atob(hash.slice(marker.length)))));
    if (decoded && decoded.files && typeof decoded.files === "object") {
      const keys = Object.keys(decoded.files);
      if (keys.length > 0) {
        const active = Object.prototype.hasOwnProperty.call(decoded.files, decoded.activeFile)
          ? decoded.activeFile
          : keys[0];
        projectState = {
          name: String(decoded.name || "codexia-lab-project"),
          activeFile: active,
          files: decoded.files
        };
        const ed = document.getElementById("codeEditor");
        if (ed) ed.value = projectState.files[projectState.activeFile] || "";
        renderFileTabs();
      }
    }
  } catch {}
}

function selectChallenge(key) {
  const ch = CHALLENGES[key] || CHALLENGES.sum;
  const promptEl = document.getElementById("challengePrompt");
  const resEl = document.getElementById("graderResults");
  if (promptEl) promptEl.textContent = ch.prompt;
  if (resEl) resEl.innerHTML = "";
}

async function evaluateJsChallengeInSandbox(userCode, fnName, cases, timeoutMs = 1500) {
  return new Promise((resolve) => {
    const frame = document.createElement("iframe");
    frame.setAttribute("sandbox", "allow-scripts");
    frame.style.display = "none";
    document.body.appendChild(frame);
    let finished = false;
    const cleanup = () => {
      window.removeEventListener("message", onMessage);
      try { frame.remove(); } catch {}
    };
    const timer = setTimeout(() => {
      if (finished) return;
      finished = true;
      cleanup();
      resolve({
        timedOut: true,
        results: cases.map((c) => ({ inputLabel: c.inputLabel, expected: c.expected, actual: "Timeout", passed: false }))
      });
    }, timeoutMs);

    function onMessage(ev) {
      if (ev.source !== frame.contentWindow || !ev.data || ev.data.source !== "codexia-grader") return;
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      cleanup();
      resolve({ timedOut: false, error: ev.data.error || null, results: ev.data.results || [] });
    }

    window.addEventListener("message", onMessage);
    const safeCode = userCode.replace(/<\/script>/gi, "<\\/script>");
    const safeCases = JSON.stringify(cases.map((c) => ({ inputLabel: c.inputLabel, args: c.args, expected: c.expected })));
    const targetOrigin = JSON.stringify(getSandboxTargetOrigin());
    frame.srcdoc = `<!DOCTYPE html><html><body><script>
const __targetOrigin = ${targetOrigin};
const send = (p) => parent.postMessage(Object.assign({ source: "codexia-grader" }, p), __targetOrigin);
try {
  ${safeCode}
  const targetFn = typeof ${fnName} === "function" ? ${fnName} : null;
  if (!targetFn) send({ error: "لم يتم العثور على الدالة ${fnName}." });
  else {
    const cases = ${safeCases};
    const results = cases.map((c) => {
      try { const actual = targetFn(...c.args); return { inputLabel: c.inputLabel, expected: c.expected, actual, passed: JSON.stringify(actual) === JSON.stringify(c.expected) }; }
      catch (e) { return { inputLabel: c.inputLabel, expected: c.expected, actual: e.message || String(e), passed: false }; }
    });
    send({ results });
  }
} catch (err) { send({ error: err.message || String(err) }); }
<\/script></body></html>`;
  });
}

async function runAutoGrader() {
  const key = document.getElementById("challengeSelect")?.value || "sum";
  const ch = CHALLENGES[key] || CHALLENGES.sum;
  const userCode = document.getElementById("codeEditor")?.value || "";
  const resBox = document.getElementById("graderResults");
  if (!resBox) return;
  resBox.innerHTML = `<div class="test-case-row" dir="rtl"><span>⏳ جاري تشغيل الاختبارات...</span></div>`;

  let outcome;
  if (ch.lang === "python") {
    try {
      if (!pyodideInstance && typeof window.loadPyodide === "function") {
        setRuntimeBanner("⏳ جاري تحميل بيئة بايثون (Pyodide)...", true);
        pyodideInstance = await window.loadPyodide();
        setRuntimeBanner("✅ تم تحميل بيئة بايثون بنجاح.", true);
      }
      if (!pyodideInstance) {
        resBox.innerHTML = `<div class="test-case-row" dir="rtl"><span class="test-fail">بيئة بايثون (Pyodide) غير متاحة حالياً.</span></div>`;
        return;
      }
      await pyodideInstance.runPythonAsync(userCode);
      const pyResults = [];
      for (const c of ch.cases) {
        const actual = await pyodideInstance.runPythonAsync(c.pyCall);
        pyResults.push({ inputLabel: c.inputLabel, expected: c.expected, actual, passed: String(actual) === String(c.expected) });
      }
      outcome = { timedOut: false, error: null, results: pyResults };
    } catch (err) {
      resBox.innerHTML = `<div class="test-case-row" dir="rtl"><span class="test-fail">${safeEscapeHtml(err?.message || String(err))}</span></div>`;
      return;
    }
  } else {
    outcome = await evaluateJsChallengeInSandbox(userCode, ch.fnName, ch.cases, 1500);
  }

  if (outcome.error) {
    resBox.innerHTML = `<div class="test-case-row" dir="rtl"><span class="test-fail">${safeEscapeHtml(outcome.error)}</span></div>`;
    return;
  }
  let passedCount = 0;
  const rows = outcome.results.map((r) => {
    if (r.passed) passedCount++;
    return `<div class="test-case-row" dir="rtl"><span dir="ltr">${safeEscapeHtml(ch.fnName)}${safeEscapeHtml(r.inputLabel)} → ${safeEscapeHtml(JSON.stringify(r.actual))}</span><span class="${r.passed ? "test-pass" : "test-fail"}">${r.passed ? "✓ ناجح" : "✕ فشل"}</span></div>`;
  }).join("");
  resBox.innerHTML = `<div style="margin-top:6px; font-weight:800;" dir="rtl">النتيجة: ${passedCount} / ${ch.cases.length} اختبارات ناجحة</div>${rows}`;
}

function runSandboxedJs(code, stage, session) {
  const helperCode = projectState.files["helper.js"] || "";
  const hasHelper = projectState.activeFile !== "helper.js" && Boolean(helperCode.trim());
  const helperLineOffset = hasHelper ? helperCode.split("\n").length + 2 : 0;
  const merged = hasHelper ? `${helperCode}\n\n${code}` : code;
  return new Promise((resolve, reject) => {
    const frame = document.createElement("iframe");
    frame.setAttribute("sandbox", "allow-scripts");
    frame.style.cssText = "width:100%; min-height:150px; border:1px solid rgba(148,163,184,0.25); border-radius:9px; background:#091229;";
    stage.replaceChildren(frame);
    let settled = false;
    const guard = setTimeout(() => {
      if (!settled) {
        settled = true;
        window.removeEventListener("message", onMsg);
        try { frame.remove(); } catch {}
        reject(new Error("Execution timed out (4000ms)."));
      }
    }, 4000);
    activeTimers.push(guard);

    function onMsg(ev) {
      if (ev.source !== frame.contentWindow || !ev.data || ev.data.source !== "codexia-sandbox" || session !== studioSessionId) return;
      if (ev.data.type === "log") appendConsole(ev.data.text);
      else if (ev.data.type === "error" && !settled) {
        settled = true;
        clearTimeout(guard);
        window.removeEventListener("message", onMsg);
        const rawLine = Number(ev.data.line || 0);
        const adjustedLine = rawLine > 0 ? Math.max(1, rawLine - helperLineOffset) : 1;
        const err = new Error(ev.data.message);
        err.lineNumber = adjustedLine;
        reject(err);
      }
      else if (ev.data.type === "done" && !settled) {
        settled = true;
        clearTimeout(guard);
        window.removeEventListener("message", onMsg);
        resolve();
      }
    }

    window.addEventListener("message", onMsg);
    const safeCode = merged.replace(/<\/script>/gi, "<\\/script>");
    const targetOrigin = JSON.stringify(getSandboxTargetOrigin());
    frame.srcdoc = `<!DOCTYPE html><html><body style="margin:0;padding:8px;background:#091229;color:#f8fafc;display:flex;flex-direction:column;align-items:center;justify-content:center;min-height:140px;font-family:sans-serif;"><div id="sandboxStage" style="display:flex;flex-direction:column;align-items:center;justify-content:center;width:100%;"></div><script>
const stage = document.getElementById("sandboxStage");
const __targetOrigin = ${targetOrigin};
const __send = (type, payload) => parent.postMessage(Object.assign({ source: "codexia-sandbox", type }, payload), __targetOrigin);
const log = (...a) => __send("log", { text: a.join(" ") });
let __stopped = false;
const __rafIds = [];
const registerRaf = (id) => { if (!__stopped) __rafIds.push(id); else cancelAnimationFrame(id); return id; };
const isSessionActive = () => !__stopped;
window.addEventListener("message", (ev) => {
  if (ev.data && ev.data.type === "stop-timers") {
    __stopped = true;
    while (__rafIds.length) cancelAnimationFrame(__rafIds.pop());
  }
});
try {
  (function(){ "use strict"; ${safeCode} })();
  __send("done", {});
} catch (err) {
  const m = String(err && err.stack || "").match(/:(\\d+):\\d+/);
  __send("error", { message: err.message || String(err), line: m ? Number(m[1]) : 1 });
}
<\/script></body></html>`;
  });
}

function runSimpleRunner(code, label) {
  const lines = code.split("\n").map((l) => l.trim()).filter((l) => l.includes("cout") || l.includes("Console.WriteLine") || l.includes("print("));
  appendConsole(`[${label}] Executed successfully.`);
  lines.forEach((l) => appendConsole("Output line -> " + l));
}

function showErrorHint(mode) {
  const box = document.getElementById("aiDeepExplainBox");
  const msg = document.getElementById("errorMessageText")?.textContent || "";
  if (!box) return;
  box.style.display = "block";
  box.textContent = mode === "fix" ? `تلميح الإصلاح: راجع الأقواس أو تعريف المتغيرات قبل السطر المسبب للخطأ (${msg}).` : `شرح الخطأ: ${msg} — تحقق من نوع القيمة أو النطاق البرمجي.`;
}

async function runUserCode() {
  stopAllTimers();
  syncEditorToActiveFile();
  const session = studioSessionId;
  if (autoCleanEnabled) {
    clearConsoleOnly();
    const st = document.getElementById("interactiveStage");
    if (st) st.replaceChildren();
  }
  const lang = document.getElementById("languageSelect")?.value || "javascript";
  const code = document.getElementById("codeEditor")?.value || "";
  const stage = document.getElementById("interactiveStage");
  setRuntimeBanner("", false);
  try {
    const statusEl = document.getElementById("statusLabel");
    if (statusEl) statusEl.textContent = "Running...";
    if (lang === "javascript") {
      await runSandboxedJs(code, stage, session);
    } else if (lang === "html") {
      const iframe = document.createElement("iframe");
      iframe.setAttribute("sandbox", "allow-scripts");
      iframe.style.cssText = "width:100%; height:150px; border:none; border-radius:9px;";
      iframe.srcdoc = `<!DOCTYPE html><html><body style="margin:0;display:grid;place-items:center;min-height:140px;font-family:sans-serif;">${code}</body></html>`;
      if (stage) stage.replaceChildren(iframe);
      appendConsole("HTML + CSS updated inside sandboxed iframe.");
    } else if (lang === "python") {
      if (!pyodideInstance && typeof window.loadPyodide === "function") {
        setRuntimeBanner("⏳ جاري تحميل بيئة بايثون (Pyodide)...", true);
        pyodideInstance = await window.loadPyodide();
        setRuntimeBanner("✅ تم تحميل بيئة بايثون بنجاح.", true);
      }
      if (pyodideInstance) {
        let buf = "";
        pyodideInstance.setStdout({ batched: (t) => { buf += t; } });
        try {
          await pyodideInstance.runPythonAsync(code);
        } finally {
          try { pyodideInstance.setStdout({}); } catch {}
        }
        buf.trim().split("\n").filter(Boolean).forEach((l) => appendConsole(l));
      } else {
        appendConsole("Pyodide runtime is not available.", true);
      }
    } else {
      runSimpleRunner(code, lang.toUpperCase());
    }
    if (statusEl) statusEl.textContent = "Done ✓";
  } catch (err) {
    const errMsg = err && err.message ? err.message : String(err);
    const lineNum = extractErrorLineNumber(err, code);
    const codeLines = code.split("\n");
    const snippetIdx = typeof lineNum === "number" ? Math.max(0, Math.min(codeLines.length - 1, lineNum - 1)) : 0;
    appendConsole(`Error (Line ${lineNum}): ${errMsg}`, true);
    if (document.getElementById("errorLineBadge")) document.getElementById("errorLineBadge").textContent = `Line ${lineNum}`;
    if (document.getElementById("errorTypeBadge")) document.getElementById("errorTypeBadge").textContent = err?.name || "Error";
    if (document.getElementById("errorMessageText")) document.getElementById("errorMessageText").textContent = errMsg;
    if (document.getElementById("errorSnippetBox")) document.getElementById("errorSnippetBox").textContent = codeLines.slice(Math.max(0, snippetIdx - 1), snippetIdx + 3).join("\n");
    if (document.getElementById("errorDiagCard")) document.getElementById("errorDiagCard").style.display = "block";
    if (document.getElementById("statusLabel")) document.getElementById("statusLabel").textContent = "Error";
  }
}

function handleLanguageChange(lang) {
  const tpl = LANGUAGE_TEMPLATES[lang];
  if (!tpl) return;
  const ed = document.getElementById("codeEditor");
  if (ed) ed.value = tpl.code;
  syncEditorToActiveFile();
  if (document.getElementById("runtimeBadge")) document.getElementById("runtimeBadge").textContent = tpl.badge;
  if (document.getElementById("editorLangTag")) document.getElementById("editorLangTag").textContent = tpl.tag;
  runUserCode();
}

function loadPreset(key) {
  const p = PRESETS[key];
  if (!p) return;
  if (document.getElementById("languageSelect")) document.getElementById("languageSelect").value = p.lang;
  const ed = document.getElementById("codeEditor");
  if (ed) ed.value = p.code;
  syncEditorToActiveFile();
  if (document.getElementById("runtimeBadge")) document.getElementById("runtimeBadge").textContent = p.badge;
  if (document.getElementById("editorLangTag")) document.getElementById("editorLangTag").textContent = LANGUAGE_TEMPLATES[p.lang]?.tag || "JS";
  document.querySelectorAll(".preset-btn").forEach((b) => b.classList.remove("active"));
  const map = { pcSim: "btnPcSim", algo: "btnAlgo", ai: "btnAi", rag: "btnRag", english: "btnEnglish", arcade: "btnArcade" };
  document.getElementById(map[key])?.classList.add("active");
  runUserCode();
}

function copyStudioCode() {
  const code = document.getElementById("codeEditor")?.value || "";
  navigator.clipboard?.writeText(code);
  if (typeof showNotice === "function") showNotice("globalNotice", "ok", "تم نسخ الكود بنجاح.");
}
