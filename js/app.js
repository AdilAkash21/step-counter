/* ============================================================
   Step Counter - shared app logic
   Exposes window.SC (state, storage, counter actions, UI helpers)
   ============================================================ */
(() => {
  'use strict';

  const STORAGE_KEY = 'stepCounter.v1';
  const MIN_STEP = 1;
  const MAX_COUNTER = 1e9;
  const MIN_COUNTER = -1e9;
  const MAX_HISTORY = 50;
  const REPEAT_INTERVAL_MS = 90;
  const REPEAT_START_MS = 120;
  const MAX_LOG_ENTRIES = 100;
  const MAX_GOAL_LOG = 50;
  const MAX_QUEST_LOG = 50;
  const DEFAULT_STEP_SENSITIVITY = 5;
  const SENSITIVITY_MAP = { 1: 18, 2: 16.5, 3: 15, 4: 13.5, 5: 12, 6: 11, 7: 10, 8: 9, 9: 8, 10: 7 };
  const STEP_DETECT_MIN_INTERVAL = 250;
  const STEP_DETECT_ALPHA = 0.25;
  const STEP_DETECT_BATCH_SAVE = 10;

  const TIER_COLORS = {
    bronze: '#cd7f32',
    silver: '#c0c0c0',
    gold: '#ffd700',
    platinum: '#00ced1',
    diamond: '#b366ff'
  };

  const TIER_LABELS = {
    bronze: 'Bronze',
    silver: 'Silver',
    gold: 'Gold',
    platinum: 'Platinum',
    diamond: 'Diamond'
  };

  const LEVEL_TIER = {};
  for (let i = 1; i <= 100; i++) {
    if (i <= 4) LEVEL_TIER[i] = 'bronze';
    else if (i <= 14) LEVEL_TIER[i] = 'silver';
    else if (i <= 39) LEVEL_TIER[i] = 'gold';
    else if (i <= 79) LEVEL_TIER[i] = 'platinum';
    else LEVEL_TIER[i] = 'diamond';
  }

  const DIFFICULTY_MODES = ['easy', 'normal', 'hard', 'hell'];
  const DIFFICULTY_BASE = { easy: 100, normal: 250, hard: 500, hell: 1000 };
  const DIFFICULTY_LABELS = { easy: 'Easy', normal: 'Normal', hard: 'Hard', hell: 'Hell' };
  const MAX_QUEST_LEVEL = 100;

  const LEVEL_REWARDS = {
    1:  { title: 'Counter Apprentice' },
    5:  { title: 'Step Knight',        badge: true },
    10: { title: 'Counter Squire',     badge: true },
    15: { title: 'Pace Runner' },
    25: { title: 'Step Champion',      badge: true },
    40: { title: 'Counter Lord' },
    60: { title: 'Tempo Sovereign' },
    80: { title: 'Void Walker' },
    100:{ title: 'Legend',             badge: true }
  };

  const defaultQuestState = () => ({
    mode: 'normal',
    progress: {
      easy:   { level: 1, intoLevel: 0 },
      normal: { level: 1, intoLevel: 0 },
      hard:   { level: 1, intoLevel: 0 },
      hell:   { level: 1, intoLevel: 0 }
    },
    rewards: {
      easy:   [],
      normal: [],
      hard:   [],
      hell:   []
    },
    log: [],
    modalOpen: false
  });

  const defaultState = () => ({
    counter: 0,
    step: 1,
    history: [],
    log: [],
    goalLog: [],
    totalIncrements: 0,
    totalDecrements: 0,
    lastDate: null,
    dailyCounts: {},
    settings: {
      haptics: true,
      confirmReset: true,
      theme: 'system',
      stepSensitivity: DEFAULT_STEP_SENSITIVITY
    },
    quest: defaultQuestState()
  });

  let state = defaultState();

  function clamp(n, lo, hi) {
    return Math.max(lo, Math.min(hi, n));
  }

  function cleanNumber(value, fallback) {
    return Number.isFinite(value) ? value : fallback;
  }

  function cleanHistoryEntry(entry) {
    if (Number.isFinite(entry)) return { prev: entry };
    if (entry && typeof entry === 'object') {
      const prev = Number(entry.prev);
      if (!Number.isFinite(prev)) return null;
      return { prev };
    }
    return null;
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
    merged.step = Math.max(MIN_STEP, cleanNumber(data.step, merged.step));

    if (Array.isArray(data.history)) {
      merged.history = data.history
        .map(cleanHistoryEntry)
        .filter(Boolean)
        .slice(-MAX_HISTORY);
    }

    if (Array.isArray(data.log)) {
      merged.log = data.log
        .map(cleanLogEntry)
        .filter(Boolean)
        .slice(-MAX_LOG_ENTRIES);
    }

    if (Array.isArray(data.goalLog)) {
      merged.goalLog = data.goalLog
        .filter((e) => e && typeof e.t === 'number' && Number.isFinite(e.goal))
        .slice(-MAX_GOAL_LOG);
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
      merged.settings.stepSensitivity = (Number.isFinite(data.settings.stepSensitivity) && data.settings.stepSensitivity >= 1 && data.settings.stepSensitivity <= 10)
        ? data.settings.stepSensitivity
        : DEFAULT_STEP_SENSITIVITY;
    }

    if (data.quest && typeof data.quest === 'object' && !Array.isArray(data.quest)) {
      const q = data.quest;
      if (DIFFICULTY_MODES.includes(q.mode)) merged.quest.mode = q.mode;
      if (q.progress && typeof q.progress === 'object') {
        for (const m of DIFFICULTY_MODES) {
          const p = q.progress[m];
          if (p && typeof p === 'object') {
            const lvl = Math.floor(Number(p.level));
            if (Number.isFinite(lvl) && lvl >= 1) {
              merged.quest.progress[m].level = clamp(lvl, 1, MAX_QUEST_LEVEL);
            }
          }
        }
      }
      if (q.rewards && typeof q.rewards === 'object') {
        for (const m of DIFFICULTY_MODES) {
          const r = q.rewards[m];
          if (Array.isArray(r)) {
            merged.quest.rewards[m] = r.filter((x) => typeof x === 'string');
          }
        }
      }
      if (Array.isArray(q.log)) {
        merged.quest.log = q.log
          .filter((e) => e && typeof e.t === 'number' && typeof e.mode === 'string')
          .slice(-MAX_QUEST_LOG);
      }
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
    const persistedProgress = {};
    const persistedRewards = {};
    for (const m of DIFFICULTY_MODES) {
      persistedProgress[m] = { level: state.quest.progress[m].level };
      persistedRewards[m] = [...state.quest.rewards[m]];
    }
    return {
      ...state,
      settings: { ...state.settings },
      history: [...state.history],
      log: state.log.map((entry) => ({ ...entry })),
      goalLog: [...state.goalLog],
      dailyCounts: { ...state.dailyCounts },
      quest: {
        mode: state.quest.mode,
        progress: persistedProgress,
        rewards: persistedRewards,
        log: [...state.quest.log]
      }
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
    state.history.push({ prev: prevCounter });
    if (state.history.length > MAX_HISTORY) state.history.shift();
  }

  function appendLog(delta, valueAfter) {
    state.log.push({ t: Date.now(), delta, valueAfter });
    if (state.log.length > MAX_LOG_ENTRIES) state.log.shift();
    const key = todayKey();
    state.dailyCounts[key] = (state.dailyCounts[key] || 0) + delta;
    state.lastDate = key;
  }

  function expToReach(level, mode) {
    const safeMode = DIFFICULTY_MODES.includes(mode) ? mode : 'normal';
    const safeLevel = clamp(Math.floor(Number(level) || 1), 1, MAX_QUEST_LEVEL);
    if (safeLevel <= 1) return DIFFICULTY_BASE[safeMode];
    return DIFFICULTY_BASE[safeMode] * Math.pow(2, safeLevel - 1);
  }

  function getQuestMode() {
    return DIFFICULTY_MODES.includes(state.quest.mode) ? state.quest.mode : 'normal';
  }

  function setQuestMode(mode) {
    if (!DIFFICULTY_MODES.includes(mode)) return false;
    if (state.quest.mode === mode) return false;
    state.quest.mode = mode;
    save();
    document.dispatchEvent(new CustomEvent('sc:quest-mode-changed', { detail: { mode } }));
    return true;
  }

  function getTitleForLevel(level) {
    if (LEVEL_REWARDS[level]) return LEVEL_REWARDS[level].title;
    return `Counter L${level}`;
  }

  function unlockReward(mode, level) {
    const id = `${mode}-L${level}`;
    if (state.quest.rewards[mode].includes(id)) return null;
    state.quest.rewards[mode].push(id);
    return { id, mode, level, title: getTitleForLevel(level) };
  }

  function commitQuestLevel(mode) {
    const p = state.quest.progress[mode];
    if (!p) return null;
    if (p.level >= MAX_QUEST_LEVEL) return null;
    const needed = expToReach(p.level, mode);
    const overflow = Math.max(0, (p.intoLevel || 0) - needed);
    p.level += 1;
    p.intoLevel = overflow;
    const reward = LEVEL_REWARDS[p.level] ? unlockReward(mode, p.level) : null;
    save();
    document.dispatchEvent(new CustomEvent('sc:quest-level-changed', {
      detail: { mode, level: p.level, reward }
    }));
    return { mode, level: p.level, reward };
  }

  function dismissLevelUpModal() {
    state.quest.modalOpen = false;
    document.dispatchEvent(new CustomEvent('sc:quest-modal-closed'));
  }

  const DEFAULT_MODAL_HTML =
    '<h2 class="sc-modal-title" id="scModalTitle"></h2>' +
    '<p class="sc-modal-msg" id="scModalMsg"></p>' +
    '<div class="sc-modal-actions">' +
    '<button class="btn-secondary" data-sc-modal-cancel type="button">Cancel</button>' +
    '<button class="btn-secondary" data-sc-modal-confirm type="button">OK</button></div>';

  function ensureModal() {
    let overlay = document.getElementById('scModal');
    if (overlay) {
      const card = overlay.querySelector('.sc-modal-card');
      if (!card || !card.querySelector('#scModalTitle')) {
        if (card) card.innerHTML = DEFAULT_MODAL_HTML;
      }
      return overlay;
    }
    overlay = document.createElement('div');
    overlay.id = 'scModal';
    overlay.className = 'sc-modal';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.hidden = true;
    overlay.innerHTML = '<div class="sc-modal-card">' + DEFAULT_MODAL_HTML + '</div>';
    document.body.appendChild(overlay);
    return overlay;
  }

  function celebrateLevelUp(mode, newLevel) {
    state.quest.modalOpen = true;
    const reward = LEVEL_REWARDS[newLevel];
    const tier = getTierForLevel(newLevel);
    const titleText = 'Congraulation! You have level up to ' + newLevel + '!';
    let bodyText = reward
      ? 'You unlocked a new title: "' + reward.title + '" (' + tier.label + ' tier).'
      : 'Great work. Keep going.';
    const nextLevel = Math.min(newLevel + 1, MAX_QUEST_LEVEL);
    const nextReq = nextLevel > MAX_QUEST_LEVEL ? null : expToReach(nextLevel, mode);
    const nextLine = nextReq
      ? 'Next: Level ' + nextLevel + ' - ' + formatBigNumber(nextReq) + ' EXP'
      : 'You have reached the maximum level.';

    const card = document.createElement('div');
    card.className = 'levelup-popup';
    card.innerHTML =
      '<div class="sc-celebrate-burst" aria-hidden="true"></div>' +
      '<h2 class="levelup-title">' + titleText + '</h2>' +
      '<p class="levelup-sub">' + bodyText + '</p>' +
      '<p class="levelup-sub" style="font-family:monospace;font-size:0.75rem">' + nextLine + '</p>' +
      '<div class="levelup-buttons">' +
      '<button class="btn-rest" data-sc-celebrate-rest type="button">REST</button>' +
      '<button class="btn-continue" data-sc-celebrate-continue type="button">CONTINUE</button></div>';
    const overlay = ensureModal();
    const body = overlay.querySelector('.sc-modal-card');
    body.innerHTML = '';
    body.appendChild(card);
    body.classList.add('celebrate');
    overlay.classList.add('celebrate');
    overlay.hidden = false;
    const cont = body.querySelector('[data-sc-celebrate-continue]');
    const rest = body.querySelector('[data-sc-celebrate-rest]');
    setTimeout(() => cont.focus(), 0);
    vibrate(40);
    const cleanup = (action) => {
      const committed = commitQuestLevel(mode);
      dismissLevelUpModal();
      body.innerHTML = DEFAULT_MODAL_HTML;
      body.classList.remove('celebrate');
      overlay.classList.remove('celebrate');
      overlay.hidden = true;
      cont.removeEventListener('click', onCont);
      rest.removeEventListener('click', onRest);
      document.removeEventListener('keydown', onKey, true);
      document.dispatchEvent(new CustomEvent('sc:quest-committed', {
        detail: { mode, action, level: committed ? committed.level : newLevel + 1 }
      }));
    };
    const onCont = () => cleanup('continue');
    const onRest = () => cleanup('rest');
    const onKey = (e) => {
      if (e.key === 'Enter') { e.preventDefault(); onCont(); }
    };
    cont.addEventListener('click', onCont);
    rest.addEventListener('click', onRest);
    document.addEventListener('keydown', onKey, true);
  }

  function grantQuestExp(amount) {
    if (!Number.isFinite(amount) || amount <= 0) return;
    if (state.quest.modalOpen) return;
    const mode = getQuestMode();
    const p = state.quest.progress[mode];
    if (!p || p.level >= MAX_QUEST_LEVEL) return;
    const safeAmount = Math.min(amount, 1e15);
    p.intoLevel = (p.intoLevel || 0) + safeAmount;
    document.dispatchEvent(new CustomEvent('sc:quest-exp-gained', {
      detail: { mode, gain: safeAmount, intoLevel: p.intoLevel, level: p.level, needed: expToReach(p.level, mode) }
    }));
    const needed = expToReach(p.level, mode);
    if (p.intoLevel >= needed) {
      celebrateLevelUp(mode, p.level);
    }
  }

  function formatBigNumber(n) {
    if (!Number.isFinite(n)) return '0';
    if (n < 1000) return String(Math.round(n));
    if (n < 1e6) return `${(n / 1e3).toFixed(n < 1e4 ? 1 : 0)}K`;
    if (n < 1e9) return `${(n / 1e6).toFixed(n < 1e7 ? 1 : 0)}M`;
    if (n < 1e12) return `${(n / 1e9).toFixed(n < 1e10 ? 1 : 0)}B`;
    if (n < 1e15) return `${(n / 1e12).toFixed(n < 1e13 ? 1 : 0)}T`;
    return n.toExponential(2);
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
    const entry = state.history.pop();
    const prev = entry.prev;
    const delta = prev - state.counter;
    state.counter = prev;
    updateCounterUI(delta > 0 ? 'pos' : (delta < 0 ? 'neg' : null));
    save();
    showToast('Undone');
    return true;
  }

  function logQuestSteps(steps) {
    const n = Math.max(1, Math.floor(Number(steps) || 0));
    if (n <= 0) return false;
    grantQuestExp(n);
    save();
    return true;
  }

  function resetQuestMode(mode) {
    if (!DIFFICULTY_MODES.includes(mode)) return false;
    state.quest.progress[mode] = { level: 1, intoLevel: 0 };
    state.quest.rewards[mode] = [];
    save();
    document.dispatchEvent(new CustomEvent('sc:quest-reset', { detail: { mode } }));
    return true;
  }

  function setStep(newStep) {
    const clamped = Math.max(MIN_STEP, Number(newStep));
    if (!Number.isFinite(clamped) || clamped === state.step) {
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
    if (sv) sv.value = state.step;

    const dl = document.getElementById('decrementStepLabel');
    if (dl) dl.textContent = state.step;

    const il = document.getElementById('incrementStepLabel');
    if (il) il.textContent = state.step;

    const minus = document.getElementById('stepMinusBtn');
    if (minus) minus.disabled = state.step <= MIN_STEP;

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

  /* ------------------------------------------------------------
     Step detection engine (pedometer via DeviceMotionEvent)
     ------------------------------------------------------------ */
  const _stepDetect = {
    active: false,
    callback: null,
    threshold: SENSITIVITY_MAP[DEFAULT_STEP_SENSITIVITY] || 12,
    avgAccel: 9.8,
    lastDynamic: 0,
    lastStepTime: 0,
    batchCount: 0
  };

  function _onDevicemotion(e) {
    const acc = e.accelerationIncludingGravity;
    if (!acc || acc.x == null || acc.y == null || acc.z == null) return;

    const magnitude = Math.sqrt(acc.x * acc.x + acc.y * acc.y + acc.z * acc.z);

    _stepDetect.avgAccel = STEP_DETECT_ALPHA * magnitude + (1 - STEP_DETECT_ALPHA) * _stepDetect.avgAccel;

    const dynamic = magnitude - _stepDetect.avgAccel;
    const now = Date.now();
    const timeSinceLast = now - _stepDetect.lastStepTime;

    if (dynamic > _stepDetect.threshold && _stepDetect.lastDynamic <= _stepDetect.threshold && timeSinceLast > STEP_DETECT_MIN_INTERVAL) {
      _stepDetect.lastStepTime = now;
      _stepDetect.batchCount++;

      if (_stepDetect.callback) {
        _stepDetect.callback();
      }

      if (_stepDetect.batchCount >= STEP_DETECT_BATCH_SAVE) {
        save();
        _stepDetect.batchCount = 0;
      }
    }

    _stepDetect.lastDynamic = dynamic;
  }

  function startStepDetection(callback) {
    if (_stepDetect.active) return;
    _stepDetect.callback = callback;
    _stepDetect.batchCount = 0;
    _stepDetect.avgAccel = 9.8;
    _stepDetect.lastDynamic = 0;
    _stepDetect.lastStepTime = 0;
    _stepDetect.threshold = SENSITIVITY_MAP[state.settings.stepSensitivity] || 12;
    window.addEventListener('devicemotion', _onDevicemotion);
    _stepDetect.active = true;
  }

  function stopStepDetection() {
    if (!_stepDetect.active) return;
    window.removeEventListener('devicemotion', _onDevicemotion);
    _stepDetect.active = false;
    _stepDetect.callback = null;
    if (_stepDetect.batchCount > 0) {
      save();
      _stepDetect.batchCount = 0;
    }
  }

  async function requestMotionPermission() {
    if (typeof DeviceMotionEvent.requestPermission === 'function') {
      try {
        const result = await DeviceMotionEvent.requestPermission();
        return result === 'granted';
      } catch (e) {
        return false;
      }
    }
    return true;
  }

  function rollDayIfNeeded() {
    const key = todayKey();
    if (state.lastDate && state.lastDate !== key) state.lastDate = key;
  }

  function getTierForLevel(level) {
    const t = LEVEL_TIER[level] || 'bronze';
    return { id: t, label: TIER_LABELS[t], color: TIER_COLORS[t] };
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
    formatBigNumber,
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
    startStepDetection,
    stopStepDetection,
    isStepDetectionSupported() { return 'DeviceMotionEvent' in window; },
    requestMotionPermission,
    setStepSensitivity(level) {
      const s = clamp(level, 1, 10);
      state.settings.stepSensitivity = s;
      _stepDetect.threshold = SENSITIVITY_MAP[s] || 12;
      save();
    },
    logGoalCompletion(goalV, stepsAchieved) {
      state.goalLog.push({ t: Date.now(), goal: goalV, stepsAchieved });
      if (state.goalLog.length > MAX_GOAL_LOG) state.goalLog.shift();
      save();
    },
    getTierForLevel,
    quest: {
      expToReach,
      getTitleForLevel,
      getMode: getQuestMode,
      setMode: setQuestMode,
      logSteps: logQuestSteps,
      resetMode: resetQuestMode,
      logSession(modeV, expGained, level) {
        state.quest.log.push({ t: Date.now(), mode: modeV, expGained, level });
        if (state.quest.log.length > MAX_QUEST_LOG) state.quest.log.shift();
        save();
      },
      constants: {
        MODES: DIFFICULTY_MODES,
        BASE: DIFFICULTY_BASE,
        LABELS: DIFFICULTY_LABELS,
        MAX_LEVEL: MAX_QUEST_LEVEL,
        REWARDS: LEVEL_REWARDS,
        TIER_COLORS,
        TIER_LABELS
      }
    },
    constants: { MIN_STEP, MAX_COUNTER, MIN_COUNTER, MAX_HISTORY, MAX_LOG_ENTRIES }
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
        <a href="${basePath}pages/quest.html"${activeTab === 'quest' ? ' class="active" aria-current="page"' : ''}>Quest</a>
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

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && _stepDetect.active && _stepDetect.batchCount > 0) {
      save();
      _stepDetect.batchCount = 0;
    }
  });

  window.addEventListener('beforeunload', () => {
    if (_stepDetect.active && _stepDetect.batchCount > 0) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(exportState()));
    }
  });

  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.protocol === 'file:')) {
    window.addEventListener('load', () => {
      const inSubdir = /\/pages\//.test(location.pathname);
      const swPath = inSubdir ? '../sw.js' : 'sw.js';
      navigator.serviceWorker.register(swPath).catch(() => {});
    });
  }
})();
