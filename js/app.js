/* ============================================================
   Step Counter - shared app logic
   Exposes window.SC (state, storage, counter actions, UI helpers)
   ============================================================ */
(() => {
  'use strict';

  const STORAGE_KEY = 'stepCounter.v1';
  const MIN_STEP = 1;
  const MAX_STEP = 50;
  const MAX_COUNTER = 1e9;
  const MIN_COUNTER = -1e9;
  const MAX_HISTORY = 50;
  const REPEAT_INTERVAL_MS = 90;
  const REPEAT_START_MS = 120;
  const MAX_LOG_ENTRIES = 100;

  const defaultState = () => ({
    counter: 0,
    step: 1,
    history: [],
    log: [],
    totalIncrements: 0,
    totalDecrements: 0,
    lastDate: null,
    dailyCounts: {},
    settings: {
      haptics: true,
      confirmReset: true,
      theme: 'system'
    }
  });

  let state = defaultState();

  function clamp(n, lo, hi) {
    return Math.max(lo, Math.min(hi, n));
  }

  function cleanNumber(value, fallback) {
    return Number.isFinite(value) ? value : fallback;
  }

  function cleanLogEntry(entry) {
    if (!entry || typeof entry !== 'object') return null;
    const t = cleanNumber(entry.t, Date.now());
    const delta = cleanNumber(entry.delta, 0);
    const valueAfter = cleanNumber(entry.valueAfter, 0);
    return { t, delta, valueAfter };
  }

  function cleanDailyCounts(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
    return Object.fromEntries(
      Object.entries(value)
        .filter(([key, val]) => /^\d{4}-\d{2}-\d{2}$/.test(key) && Number.isFinite(val))
    );
  }

  function normalizeState(data) {
    if (!data || typeof data !== 'object' || Array.isArray(data)) return null;

    const merged = defaultState();
    merged.counter = cleanNumber(data.counter, merged.counter);
    merged.step = clamp(cleanNumber(data.step, merged.step), MIN_STEP, MAX_STEP);

    if (Array.isArray(data.history)) {
      merged.history = data.history
        .filter(Number.isFinite)
        .slice(-MAX_HISTORY);
    }

    if (Array.isArray(data.log)) {
      merged.log = data.log
        .map(cleanLogEntry)
        .filter(Boolean)
        .slice(-MAX_LOG_ENTRIES);
    }

    merged.counter = clamp(merged.counter, MIN_COUNTER, MAX_COUNTER);

    merged.totalIncrements = Math.max(0, cleanNumber(data.totalIncrements, merged.totalIncrements));
    merged.totalDecrements = Math.max(0, cleanNumber(data.totalDecrements, merged.totalDecrements));
    merged.lastDate = typeof data.lastDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(data.lastDate)
      ? data.lastDate
      : null;
    merged.dailyCounts = cleanDailyCounts(data.dailyCounts);

    if (data.settings && typeof data.settings === 'object' && !Array.isArray(data.settings)) {
      merged.settings.haptics = typeof data.settings.haptics === 'boolean'
        ? data.settings.haptics
        : merged.settings.haptics;
      merged.settings.confirmReset = typeof data.settings.confirmReset === 'boolean'
        ? data.settings.confirmReset
        : merged.settings.confirmReset;
      merged.settings.theme = ['light', 'dark', 'system'].includes(data.settings.theme)
        ? data.settings.theme
        : merged.settings.theme;
    }

    return merged;
  }

  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const normalized = normalizeState(JSON.parse(raw));
      if (normalized) state = normalized;
    } catch (e) {
      state = defaultState();
    }
  }

  function notifyState() {
    document.dispatchEvent(new CustomEvent('sc:state-changed'));
  }

  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(exportState()));
      notifyState();
    } catch (e) {
      showToast('Storage unavailable');
    }
  }

  function exportState() {
    return {
      ...state,
      settings: { ...state.settings },
      history: [...state.history],
      log: state.log.map((entry) => ({ ...entry })),
      dailyCounts: { ...state.dailyCounts }
    };
  }

  function getSystemTheme() {
    return (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches)
      ? 'dark'
      : 'light';
  }

  function resolveTheme(pref) {
    return pref === 'system' ? getSystemTheme() : pref;
  }

  function applyTheme() {
    const pref = state.settings.theme || 'system';
    const resolved = resolveTheme(pref);
    document.documentElement.setAttribute('data-theme', resolved);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', resolved === 'dark' ? '#0a1226' : '#1f3a6b');
  }

  function setTheme(pref) {
    if (!['light', 'dark', 'system'].includes(pref)) return;
    state.settings.theme = pref;
    applyTheme();
    save();
    document.dispatchEvent(new CustomEvent('sc:theme-changed', {
      detail: { pref, resolved: resolveTheme(pref) }
    }));
  }

  function toggleTheme() {
    const current = resolveTheme(state.settings.theme || 'system');
    setTheme(current === 'dark' ? 'light' : 'dark');
  }

  function todayKey() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function vibrate(ms) {
    if (!state.settings.haptics) return;
    if (navigator.vibrate) {
      try {
        navigator.vibrate(ms);
      } catch (e) {}
    }
  }

  function showToast(msg) {
    const t = document.getElementById('toast');
    if (!t) return;
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => t.classList.remove('show'), 1400);
  }

  function ensureModal() {
    let overlay = document.getElementById('scModal');
    if (overlay) return overlay;
    overlay = document.createElement('div');
    overlay.id = 'scModal';
    overlay.className = 'sc-modal';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.hidden = true;
    overlay.innerHTML = `
      <div class="sc-modal-card">
        <h2 class="sc-modal-title" id="scModalTitle"></h2>
        <p class="sc-modal-msg" id="scModalMsg"></p>
        <div class="sc-modal-actions">
          <button class="btn-secondary" data-sc-modal-cancel type="button">Cancel</button>
          <button class="btn-secondary" data-sc-modal-confirm type="button">OK</button>
        </div>
      </div>`;
    document.body.appendChild(overlay);
    return overlay;
  }

  function confirmModal({ title, message, confirmText, cancelText, danger }) {
    return new Promise((resolve) => {
      const overlay = ensureModal();
      const titleEl = overlay.querySelector('.sc-modal-title');
      const msgEl = overlay.querySelector('.sc-modal-msg');
      const okBtn = overlay.querySelector('[data-sc-modal-confirm]');
      const cancelBtn = overlay.querySelector('[data-sc-modal-cancel]');
      titleEl.textContent = title || 'Confirm';
      msgEl.textContent = message || '';
      okBtn.textContent = confirmText || 'OK';
      cancelBtn.textContent = cancelText || 'Cancel';
      okBtn.classList.toggle('danger', !!danger);
      cancelBtn.classList.toggle('danger', false);
      overlay.hidden = false;
      const prevFocus = document.activeElement;
      setTimeout(() => okBtn.focus(), 0);

      const cleanup = (result) => {
        overlay.hidden = true;
        okBtn.removeEventListener('click', onOk);
        cancelBtn.removeEventListener('click', onCancel);
        overlay.removeEventListener('click', onBackdrop);
        document.removeEventListener('keydown', onKey, true);
        if (prevFocus && typeof prevFocus.focus === 'function') {
          try { prevFocus.focus(); } catch (e) {}
        }
        resolve(result);
      };
      const onOk = () => cleanup(true);
      const onCancel = () => cleanup(false);
      const onBackdrop = (e) => { if (e.target === overlay) cleanup(false); };
      const onKey = (e) => {
        if (e.key === 'Escape') { e.preventDefault(); cleanup(false); }
        else if (e.key === 'Enter') { e.preventDefault(); cleanup(true); }
      };
      okBtn.addEventListener('click', onOk);
      cancelBtn.addEventListener('click', onCancel);
      overlay.addEventListener('click', onBackdrop);
      document.addEventListener('keydown', onKey, true);
    });
  }

  function flashCounter(kind) {
    const el = document.getElementById('counterValueDisplay');
    if (!el) return;
    el.classList.remove('pulse', 'flash-pos', 'flash-neg');
    void el.offsetWidth;
    el.classList.add('pulse', kind === 'pos' ? 'flash-pos' : 'flash-neg');
    setTimeout(() => el.classList.remove('pulse', 'flash-pos', 'flash-neg'), 160);
  }

  function formatTime(ts) {
    const d = new Date(ts);
    return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  }

  function pushHistory(prevCounter) {
    state.history.push(prevCounter);
    if (state.history.length > MAX_HISTORY) state.history.shift();
  }

  function appendLog(delta, valueAfter) {
    state.log.push({ t: Date.now(), delta, valueAfter });
    if (state.log.length > MAX_LOG_ENTRIES) state.log.shift();
    const key = todayKey();
    state.dailyCounts[key] = (state.dailyCounts[key] || 0) + delta;
    state.lastDate = key;
  }

  function increment() {
    const next = state.counter + state.step;
    if (next > MAX_COUNTER) {
      showToast('Counter limit reached');
      vibrate(30);
      return false;
    }
    pushHistory(state.counter);
    state.counter = next;
    state.totalIncrements += 1;
    appendLog(state.step, state.counter);
    updateCounterUI('pos');
    save();
    return true;
  }

  function decrement() {
    const next = state.counter - state.step;
    if (next < MIN_COUNTER) {
      showToast('Counter limit reached');
      vibrate(30);
      return false;
    }
    pushHistory(state.counter);
    state.counter = next;
    state.totalDecrements += 1;
    appendLog(-state.step, state.counter);
    updateCounterUI('neg');
    save();
    return true;
  }

  async function reset() {
    if (state.counter === 0) {
      showToast('Already zero');
      return false;
    }
    if (state.settings.confirmReset) {
      const ok = await SC.confirm({
        title: 'Reset counter?',
        message: 'This will set the counter to 0. The change can be undone.',
        confirmText: 'Reset',
        danger: true
      });
      if (!ok) return false;
    }
    const previous = state.counter;
    pushHistory(previous);
    state.counter = 0;
    updateCounterUI(previous > 0 ? 'neg' : 'pos');
    save();
    showToast('Reset to 0');
    return true;
  }

  function undo() {
    if (state.history.length === 0) {
      showToast('Nothing to undo');
      return false;
    }
    const prev = state.history.pop();
    const delta = prev - state.counter;
    state.counter = prev;
    updateCounterUI(delta > 0 ? 'pos' : (delta < 0 ? 'neg' : null));
    save();
    showToast('Undone');
    return true;
  }

  function setStep(newStep) {
    const clamped = clamp(newStep, MIN_STEP, MAX_STEP);
    if (clamped === state.step) {
      updateStepUI();
      return false;
    }
    state.step = clamped;
    updateStepUI();
    save();
    return true;
  }

  function changeStep(delta) {
    return setStep(state.step + delta);
  }

  function updateCounterUI(flashKind) {
    const el = document.getElementById('counterValueDisplay');
    if (el) el.textContent = state.counter;

    const badge = document.getElementById('totalChangesBadge');
    if (badge) {
      const total = state.totalIncrements + state.totalDecrements;
      badge.textContent = `${total} change${total === 1 ? '' : 's'}`;
    }

    const last = document.getElementById('lastChangeBadge');
    if (last) {
      const lastEntry = state.log[state.log.length - 1];
      last.textContent = lastEntry
        ? `last: ${lastEntry.delta > 0 ? '+' : ''}${lastEntry.delta} - ${formatTime(lastEntry.t)}`
        : 'no changes yet';
    }

    const undoBtn = document.getElementById('undoBtn');
    if (undoBtn) undoBtn.disabled = state.history.length === 0;

    if (flashKind) {
      flashCounter(flashKind);
      vibrate(flashKind === 'pos' ? 12 : 18);
    }
  }

  function updateStepUI() {
    const sv = document.getElementById('stepValueDisplay');
    if (sv) sv.textContent = state.step;

    const dl = document.getElementById('decrementStepLabel');
    if (dl) dl.textContent = state.step;

    const il = document.getElementById('incrementStepLabel');
    if (il) il.textContent = state.step;

    const minus = document.getElementById('stepMinusBtn');
    if (minus) minus.disabled = state.step <= MIN_STEP;

    const plus = document.getElementById('stepPlusBtn');
    if (plus) plus.disabled = state.step >= MAX_STEP;

    document.querySelectorAll('.preset-btn').forEach((b) => {
      const active = Number(b.dataset.step) === state.step;
      b.classList.toggle('active', active);
      b.setAttribute('aria-pressed', String(active));
    });
  }

  function attachHold(el, fn) {
    let timer = null;
    let interval = null;
    const start = () => {
      if (el.disabled) return;
      timer = setTimeout(() => {
        fn();
        interval = setInterval(fn, REPEAT_INTERVAL_MS);
      }, REPEAT_START_MS);
    };
    const stop = () => {
      clearTimeout(timer);
      clearInterval(interval);
      timer = null;
      interval = null;
    };
    el.addEventListener('pointerdown', start);
    el.addEventListener('pointerup', stop);
    el.addEventListener('pointerleave', stop);
    el.addEventListener('pointercancel', stop);
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  function rollDayIfNeeded() {
    const key = todayKey();
    if (state.lastDate && state.lastDate !== key) state.lastDate = key;
  }

  const SC = {
    get state() { return state; },
    increment,
    decrement,
    reset,
    undo,
    setStep,
    changeStep,
    vibrate,
    showToast,
    confirm: confirmModal,
    clamp,
    todayKey,
    formatTime,
    updateCounterUI,
    updateStepUI,
    applyTheme,
    setTheme,
    toggleTheme,
    resolveTheme,
    getSystemTheme,
    save,
    load,
    normalizeState,
    exportState,
    resetAll() {
      state = defaultState();
      save();
      applyTheme();
    },
    attachHold,
    mountShell,
    constants: { MIN_STEP, MAX_STEP, MAX_COUNTER, MIN_COUNTER, MAX_HISTORY, MAX_LOG_ENTRIES }
  };

  function mountShell({ pageTitle, activeTab, basePath = '' } = {}) {
    const existing = document.querySelector('.app');
    if (!existing) return null;
    if (pageTitle) document.title = `${pageTitle} - Step Counter`;

    const today = new Date().toLocaleDateString([], {
      weekday: 'short', month: 'short', day: 'numeric'
    });

    const header = `
      <header class="app-header">
        <div class="brand">
          <span class="logo">SC</span>
          <span>Step Counter</span>
        </div>
        <div class="header-right">
          <span class="date">${pageTitle || today}</span>
          <button class="theme-toggle" id="themeToggle" aria-label="Toggle dark mode" title="Toggle theme">
            <span class="icon-moon" aria-hidden="true">Dark</span>
            <span class="icon-sun" aria-hidden="true">Light</span>
          </button>
        </div>
      </header>
      <nav class="tabbar" aria-label="Primary">
        <a href="${basePath}index.html"${activeTab === 'home' ? ' class="active" aria-current="page"' : ''}>Home</a>
        <a href="${basePath}pages/profile.html"${activeTab === 'profile' ? ' class="active" aria-current="page"' : ''}>Profile</a>
        <a href="${basePath}pages/settings.html"${activeTab === 'settings' ? ' class="active" aria-current="page"' : ''}>Settings</a>
      </nav>`;
    existing.insertAdjacentHTML('afterbegin', header);

    if (pageTitle === 'Home' || !pageTitle) {
      const label = document.getElementById('todayLabel');
      if (label) label.textContent = today;
    }

    const toggle = document.getElementById('themeToggle');
    if (toggle) toggle.addEventListener('click', () => SC.toggleTheme());

    if (!document.getElementById('toast')) {
      const toast = document.createElement('div');
      toast.className = 'toast';
      toast.id = 'toast';
      toast.setAttribute('role', 'status');
      toast.setAttribute('aria-live', 'polite');
      document.body.appendChild(toast);
    }
    return existing;
  }

  load();
  rollDayIfNeeded();
  applyTheme();
  window.SC = SC;

  if (window.matchMedia) {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => {
      if ((state.settings.theme || 'system') === 'system') applyTheme();
    };
    if (mq.addEventListener) mq.addEventListener('change', onChange);
    else if (mq.addListener) mq.addListener(onChange);
  }

  let resetArmed = false;
  let resetArmedTimer = null;
  async function requestReset() {
    if (!state.settings.confirmReset) {
      reset();
      return;
    }
    if (state.counter === 0) {
      showToast('Already zero');
      return;
    }
    if (resetArmed) {
      resetArmed = false;
      clearTimeout(resetArmedTimer);
      resetArmedTimer = null;
      await reset();
      return;
    }
    resetArmed = true;
    showToast('Press R or 0 again to reset');
    resetArmedTimer = setTimeout(() => { resetArmed = false; }, 1500);
  }

  window.addEventListener('keydown', (e) => {
    if (e.target && /^(input|textarea|select)$/i.test(e.target.tagName)) return;
    switch (e.key) {
      case 'ArrowUp':
      case '+':
      case '=':
        e.preventDefault();
        increment();
        break;
      case 'ArrowDown':
      case '-':
      case '_':
        e.preventDefault();
        decrement();
        break;
      case 'ArrowRight':
        e.preventDefault();
        changeStep(1);
        break;
      case 'ArrowLeft':
        e.preventDefault();
        changeStep(-1);
        break;
      case 'u':
      case 'U':
      case 'z':
      case 'Z':
        if (e.ctrlKey || e.metaKey || !e.shiftKey) {
          e.preventDefault();
          undo();
        }
        break;
      case 'r':
      case 'R':
      case '0':
        e.preventDefault();
        requestReset();
        break;
    }
  });

  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.protocol === 'file:')) {
    window.addEventListener('load', () => {
      // SW is always at the app root. Pages in /pages/ need to climb one level.
      const inSubdir = /\/pages\//.test(location.pathname);
      const swPath = inSubdir ? '../sw.js' : 'sw.js';
      navigator.serviceWorker.register(swPath).catch(() => {});
    });
  }
})();
