/* ============================================================
   Odatlar — Oylik va yillik odatlar kuzatuvi (ko‘p foydalanuvchili)

   • Supabase Auth (email + parol) va PostgreSQL (RLS) orqali har bir
     foydalanuvchi ma’lumoti alohida saqlanadi va qurilmalar o‘rtasida
     sinxronlanadi.
   • Internet bo‘lmaganda oxirgi ma’lumot localStorage keshidan ochiladi,
     o‘zgarishlar internet qaytganda bulutga yuboriladi.
   • config.js bo‘sh bo‘lsa, ilova hisobsiz — faqat shu qurilmada ishlaydi.
   ============================================================ */
(() => {
  'use strict';

  // ---------- Config & constants ----------
  const CONFIG = window.ODATLAR_CONFIG || {};
  const CLOUD_CONFIGURED = !!(CONFIG.supabaseUrl && CONFIG.supabaseAnonKey);

  const STORAGE_KEY_LOCAL = 'odatlar-tracker-v2';
  const STORAGE_KEY_LEGACY = 'odatlar-tracker-v1';
  const CACHE_PREFIX = 'odatlar-cache-v2:';
  const LAST_USER_KEY = 'odatlar-last-user';
  const DATA_VERSION = 2;
  const MAX_HABITS = 30;
  const HABIT_NAME_MAX = 60;

  const MONTHS_UZ = ['Yanvar', 'Fevral', 'Mart', 'Aprel', 'May', 'Iyun', 'Iyul', 'Avgust', 'Sentabr', 'Oktabr', 'Noyabr', 'Dekabr'];
  const WEEKDAYS_UZ = ['Dush', 'Sesh', 'Chor', 'Pay', 'Jum', 'Shan', 'Yak'];
  const WEEKDAYS_FULL = ['Dushanba', 'Seshanba', 'Chorshanba', 'Payshanba', 'Juma', 'Shanba', 'Yakshanba'];
  const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];
  const MON_SAT = [0, 1, 2, 3, 4, 5];

  // Eski (v1) mahalliy ma’lumotlarni ko‘chirishda ishlatiladigan standart odatlar.
  // Yangi hisoblarga bu odatlar AVTOMATIK qo‘shilmaydi — foydalanuvchi o‘zi qo‘shadi.
  const DEFAULT_HABITS = [
    { id: 'namoz', name: 'Besh vaqt namoz', days: ALL_DAYS },
    { id: 'quron_oqish', name: 'Qur’on o‘qish', days: ALL_DAYS },
    { id: 'quron_yodlash', name: 'Qur’on yodlash', days: ALL_DAYS },
    { id: 'zikr', name: 'Zikr va istig‘for', days: ALL_DAYS },
    { id: 'kitob', name: 'Kitob o‘qish', days: ALL_DAYS },
    { id: 'ingliz', name: 'Ingliz tili o‘rganish', days: ALL_DAYS },
    { id: 'jismoniy', name: 'Jismoniy mashqlar', days: MON_SAT },
    { id: 'sartarosh', name: 'Sartarosh amaliyoti', days: MON_SAT },
    { id: 'tish_ertalab', name: 'Ertalab tish yuvish', days: ALL_DAYS },
    { id: 'tish_kech', name: 'Kechqurun tish yuvish', days: ALL_DAYS },
    { id: 'tahlil', name: 'Kunlik tahlil', days: ALL_DAYS },
    { id: 'tozalik', name: 'Shaxsiy tozalik', days: ALL_DAYS }
  ];

  const CATEGORIES = [
    { id: 'harakat', name: 'Jismoniy harakat' },
    { id: 'ovqatlanish', name: 'Ovqatlanish' },
    { id: 'ruhiy', name: 'Ruhiy salomatlik' },
    { id: 'shaxsiy', name: 'Shaxsiy rivojlanish' },
    { id: 'munosabatlar', name: 'Munosabatlar' },
    { id: 'kasbiy', name: 'Kasbiy rivojlanish' }
  ];

  const GOAL_PLACEHOLDERS = ['4 ta kitob o‘qish', 'Jami 100 km yugurish', 'Har kuni 10 000 qadam'];

  const CHECK_SVG = '<svg viewBox="0 0 14 14" aria-hidden="true"><path d="M2.6 7.4l2.8 2.9 6-6.4" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';

  // ---------- Helpers ----------
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  function pad2(n) { return String(n).padStart(2, '0'); }
  function monthKey(year, month) { return `${year}-${pad2(month + 1)}`; }
  function dateKey(year, month, day) { return `${year}-${pad2(month + 1)}-${pad2(day)}`; }

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, ch => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[ch]));
  }

  function weekdayIndex(year, month, day) {
    const jsDay = new Date(year, month, day).getDay(); // 0 = Yakshanba
    return (jsDay + 6) % 7; // 0 = Dushanba ... 6 = Yakshanba
  }

  function stableStringify(value) {
    if (Array.isArray(value)) return '[' + value.map(stableStringify).join(',') + ']';
    if (value && typeof value === 'object') {
      return '{' + Object.keys(value).sort().map(k => JSON.stringify(k) + ':' + stableStringify(value[k])).join(',') + '}';
    }
    return JSON.stringify(value);
  }

  let habitIdCounter = 0;
  function makeHabitId() {
    habitIdCounter++;
    try {
      if (window.crypto && typeof window.crypto.randomUUID === 'function') {
        return 'h_' + window.crypto.randomUUID().replace(/-/g, '').slice(0, 12);
      }
    } catch (err) { /* ignore */ }
    return 'h_' + Date.now().toString(36) + habitIdCounter.toString(36) + Math.random().toString(36).slice(2, 6);
  }

  function sameDays(a, b) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    const sa = a.slice().sort((x, y) => x - y);
    const sb = b.slice().sort((x, y) => x - y);
    return sa.every((v, i) => v === sb[i]);
  }

  function scheduleLabel(days) {
    if (sameDays(days, ALL_DAYS)) return 'Har kuni';
    if (sameDays(days, MON_SAT)) return 'Dushanba–Shanba (Yakshanba dam olish kuni)';
    const rest = ALL_DAYS.filter(d => !days.includes(d)).map(d => WEEKDAYS_FULL[d]);
    return rest.length ? 'Dam olish: ' + rest.join(', ') : 'Har kuni';
  }

  // ---------- State defaults & normalizers ----------
  function defaultMonth() {
    return { inactive: {}, checks: {}, goals: ['', '', ''] };
  }

  function defaultLine() {
    return { done: false, text: '' };
  }

  function defaultYear() {
    const obj = { cards: {}, table: {} };
    CATEGORIES.forEach(cat => {
      obj.cards[cat.id] = Array.from({ length: 5 }, defaultLine);
      obj.table[cat.id] = {
        goals: Array.from({ length: 5 }, defaultLine),
        habits: Array.from({ length: 5 }, defaultLine)
      };
    });
    return obj;
  }

  function cloneDefaultHabits() {
    return DEFAULT_HABITS.map(h => ({ id: h.id, name: h.name, days: h.days.slice() }));
  }

  function defaultState() {
    return { version: DATA_VERSION, habits: [], months: {}, yearly: {} };
  }

  // v1 formatida odatlar ro‘yxati yo‘q edi (belgilar indeks bo‘yicha saqlanardi).
  function isLegacyState(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw.habits)) return false;
    if (raw.version === 1) return true;
    if (raw.months && typeof raw.months === 'object') {
      return Object.keys(raw.months).some(k => {
        const m = raw.months[k];
        return m && m.checks && typeof m.checks === 'object' &&
          Object.keys(m.checks).some(dk => Array.isArray(m.checks[dk]));
      });
    }
    return false;
  }

  function normalizeLine(value) {
    if (value && typeof value === 'object') {
      return { done: !!value.done, text: String(value.text || '') };
    }
    return { done: false, text: typeof value === 'string' ? value : '' };
  }

  function normalizeHabits(rawHabits) {
    if (!Array.isArray(rawHabits)) return [];
    const seen = new Set();
    const out = [];
    rawHabits.slice(0, MAX_HABITS).forEach(h => {
      if (!h || typeof h !== 'object') return;
      let id = typeof h.id === 'string' ? h.id.trim().slice(0, 64) : '';
      if (!id || seen.has(id)) {
        do { id = makeHabitId(); } while (seen.has(id));
      }
      seen.add(id);
      let name = typeof h.name === 'string' ? h.name.replace(/\s+/g, ' ').trim().slice(0, HABIT_NAME_MAX) : '';
      if (!name) name = 'Odat ' + (out.length + 1);
      let days = [];
      if (Array.isArray(h.days)) {
        h.days.forEach(rawDay => {
          const d = Number(rawDay);
          if (Number.isInteger(d) && d >= 0 && d <= 6 && !days.includes(d)) days.push(d);
        });
      }
      days.sort((a, b) => a - b);
      if (!days.length) days = ALL_DAYS.slice();
      out.push({ id, name, days });
    });
    return out;
  }

  function normalizeMonth(raw, validHabitIds) {
    const md = defaultMonth();
    if (!raw || typeof raw !== 'object') return md;
    if (raw.inactive && typeof raw.inactive === 'object') {
      Object.keys(raw.inactive).forEach(d => {
        const n = Number(d);
        if (raw.inactive[d] && Number.isInteger(n) && n >= 1 && n <= 31) md.inactive[String(n)] = true;
      });
    }
    if (Array.isArray(raw.goals)) {
      for (let i = 0; i < 3; i++) {
        md.goals[i] = raw.goals[i] == null ? '' : String(raw.goals[i]);
      }
    }
    if (raw.checks && typeof raw.checks === 'object') {
      Object.keys(raw.checks).forEach(dk => {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(dk)) return;
        const val = raw.checks[dk];
        const obj = {};
        if (Array.isArray(val)) {
          // 1-versiyadan ko‘chirish: indeks -> standart odat IDsi
          val.forEach((flag, idx) => {
            const def = DEFAULT_HABITS[idx];
            if (flag && def && validHabitIds.has(def.id)) obj[def.id] = 1;
          });
        } else if (val && typeof val === 'object') {
          Object.keys(val).forEach(hid => {
            if (val[hid] && validHabitIds.has(hid)) obj[hid] = 1;
          });
        }
        if (Object.keys(obj).length) md.checks[dk] = obj;
      });
    }
    return md;
  }

  function monthHasContent(md) {
    return Object.keys(md.inactive).length > 0 ||
      Object.keys(md.checks).length > 0 ||
      md.goals.some(g => String(g).trim() !== '');
  }

  function normalizeYear(raw) {
    const y = defaultYear();
    if (!raw || typeof raw !== 'object') return y;
    CATEGORIES.forEach(cat => {
      const rc = raw.cards && raw.cards[cat.id];
      if (Array.isArray(rc)) {
        for (let i = 0; i < 5; i++) y.cards[cat.id][i] = normalizeLine(rc[i]);
      }
      const rt = raw.table && raw.table[cat.id];
      if (rt && typeof rt === 'object') {
        ['goals', 'habits'].forEach(kind => {
          if (Array.isArray(rt[kind])) {
            for (let i = 0; i < 5; i++) y.table[cat.id][kind][i] = normalizeLine(rt[kind][i]);
          }
        });
      }
    });
    return y;
  }

  function yearHasContent(y) {
    return CATEGORIES.some(cat =>
      y.cards[cat.id].some(l => l.done || l.text.trim() !== '') ||
      y.table[cat.id].goals.some(l => l.done || l.text.trim() !== '') ||
      y.table[cat.id].habits.some(l => l.done || l.text.trim() !== '')
    );
  }

  function normalizeState(raw) {
    const base = defaultState();
    if (!raw || typeof raw !== 'object') return base;
    // Faqat eski v1 ma’lumotlarida standart odatlar qaytariladi; v2 da bo‘sh ro‘yxat saqlanadi.
    const habits = isLegacyState(raw) ? cloneDefaultHabits() : normalizeHabits(raw.habits);
    const validIds = new Set(habits.map(h => h.id));
    const months = {};
    if (raw.months && typeof raw.months === 'object') {
      Object.keys(raw.months).forEach(k => {
        if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(k)) return;
        const md = normalizeMonth(raw.months[k], validIds);
        if (monthHasContent(md)) months[k] = md;
      });
    }
    const yearly = {};
    if (raw.yearly && typeof raw.yearly === 'object') {
      Object.keys(raw.yearly).forEach(k => {
        if (!/^\d{4}$/.test(k)) return;
        const y = normalizeYear(raw.yearly[k]);
        if (yearHasContent(y)) yearly[k] = y;
      });
    }
    return { version: DATA_VERSION, habits, months, yearly };
  }

  function hasAnyData(st) {
    return (Array.isArray(st.habits) && st.habits.length > 0) ||
      Object.keys(st.months).length > 0 || Object.keys(st.yearly).length > 0;
  }

  // ---------- Runtime state & storage ----------
  let state = defaultState();
  const initialNow = new Date();
  const selected = { year: initialNow.getFullYear(), month: initialNow.getMonth() };
  let activePage = 'monthly';
  let habitDraft = null;
  let habitModalTrigger = null;

  function readJSON(key) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return null;
      return JSON.parse(raw);
    } catch (err) {
      return null;
    }
  }

  function writeJSON(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch (err) {
      return false;
    }
  }

  function removeKey(key) {
    try { localStorage.removeItem(key); } catch (err) { /* ignore */ }
  }

  function loadLocalState() {
    const v2 = readJSON(STORAGE_KEY_LOCAL);
    if (v2) return normalizeState(v2);
    const legacy = readJSON(STORAGE_KEY_LEGACY);
    if (legacy) {
      const migrated = normalizeState(legacy);
      writeJSON(STORAGE_KEY_LOCAL, migrated);
      removeKey(STORAGE_KEY_LEGACY);
      return migrated;
    }
    return defaultState();
  }

  function loadLegacySnapshot() {
    for (const key of [STORAGE_KEY_LOCAL, STORAGE_KEY_LEGACY]) {
      const raw = readJSON(key);
      if (!raw) continue;
      const st = normalizeState(raw);
      if (hasAnyData(st)) return { state: st, key };
    }
    return null;
  }

  function removeLegacyLocal() {
    removeKey(STORAGE_KEY_LOCAL);
    removeKey(STORAGE_KEY_LEGACY);
  }

  function readCache(uid) {
    const c = readJSON(CACHE_PREFIX + uid);
    if (!c || typeof c !== 'object' || !c.data) return null;
    return {
      data: normalizeState(c.data),
      serverUpdatedAt: typeof c.serverUpdatedAt === 'string' ? c.serverUpdatedAt : null,
      pending: !!c.pending
    };
  }

  function writeCache() {
    if (!currentUser) return false;
    return writeJSON(CACHE_PREFIX + currentUser.id, {
      data: state,
      serverUpdatedAt,
      pending: pendingSync,
      savedAt: new Date().toISOString()
    });
  }

  function persistLocalCache() {
    if (mode === 'cloud' && currentUser) return writeCache();
    return writeJSON(STORAGE_KEY_LOCAL, state);
  }

  // ---------- Cloud sync state ----------
  let mode = 'local'; // 'local' | 'cloud'
  let sb = null;
  let currentUser = null;
  let serverUpdatedAt = null;
  let pendingSync = false;
  let syncing = false;
  let pushQueued = false;
  let pullInFlight = false;
  let syncErrorMsg = '';
  let syncErrorToastShown = false;
  let pushTimer = null;
  let retryTimer = null;
  let authBusy = false;
  let authView = 'login';
  let pendingRecovery = false;
  let sessionFallback = false;
  let enteredWithMigration = false;

  // ---------- UI helpers ----------
  function showEl(elOrSelector, visible) {
    const el = typeof elOrSelector === 'string' ? $(elOrSelector) : elOrSelector;
    if (el) el.hidden = !visible;
  }

  let toastTimer = null;
  function showToast(message) {
    const el = $('#toast');
    if (!el) return;
    el.textContent = message;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
  }

  function hideBoot() {
    showEl('#bootScreen', false);
    document.body.classList.remove('booting');
  }

  function showBoot(text) {
    const t = $('#bootText');
    if (t) t.textContent = text || 'Yuklanmoqda…';
    showEl('#bootScreen', true);
  }

  function clearSyncTimers() {
    clearTimeout(pushTimer);
    pushTimer = null;
    clearTimeout(retryTimer);
    retryTimer = null;
  }

  function setSyncState(next) {
    const chip = $('#syncChip');
    if (!chip) return;
    if (mode !== 'cloud' || !currentUser) {
      chip.hidden = true;
      return;
    }
    chip.hidden = false;
    chip.dataset.state = next;
    const map = {
      synced: ['Sinxronlandi', 'Barcha o‘zgarishlar bulutda saqlangan'],
      saving: ['Saqlanmoqda…', 'O‘zgarishlar bulutga yuborilmoqda…'],
      offline: ['Oflayn', 'Internet yo‘q. O‘zgarishlar shu qurilmada saqlanadi va internet qaytganda bulutga yuboriladi.'],
      error: ['Xatolik', syncErrorMsg || 'Bulut bilan bog‘lanishda xatolik'],
      local: ['Shu qurilmada', 'Ma’lumotlar faqat shu brauzerda saqlanadi']
    };
    const entry = map[next] || map.synced;
    const text = $('#syncText');
    if (text) text.textContent = entry[0];
    const title = next === 'error' && syncErrorMsg ? syncErrorMsg : entry[1];
    chip.title = title;
    chip.setAttribute('aria-label', entry[0] + ' — ' + title);
  }

  // ---------- Cloud sync: errors ----------
  function isNetworkError(err) {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return true;
    const msg = String((err && (err.message || err.error_description || err.name)) || '');
    if (err && (err.name === 'AuthRetryableFetchError' || err.name === 'AbortError')) return true;
    return /failed to fetch|networkerror|network error|load failed|fetch failed|timed? ?out|aborted|abort/i.test(msg);
  }

  function syncErrorMessage(err) {
    const code = err && (err.code || err.status);
    const codeStr = code == null ? '' : String(code);
    const msg = String((err && (err.message || err.error_description)) || '') || 'Noma’lum xatolik';
    if (codeStr === 'offline') return 'Internetga ulanib bo‘lmadi. Aloqani tekshirib, qayta urinib ko‘ring.';
    if (codeStr === '42P01' || codeStr === 'PGRST205' || /could not find the table|relation .*user_data.* does not exist|schema cache/i.test(msg)) {
      return 'Bulut jadvali topilmadi. Supabase’da supabase/schema.sql skriptini ishga tushiring.';
    }
    if (codeStr === '42501' || /row-level security|permission denied/i.test(msg)) {
      return 'Ruxsat xatosi (RLS). Supabase’dagi jadval siyosatlarini tekshiring.';
    }
    if (isNetworkError(err)) return 'Internetga ulanib bo‘lmadi. Aloqani tekshirib, qayta urinib ko‘ring.';
    if (codeStr === 'PGRST301' || /jwt|token.*expired/i.test(msg)) return 'Seans muddati tugagan. Sahifani yangilab, qayta kiring.';
    return 'Bulut bilan sinxronlashda xatolik: ' + msg;
  }

  function handleSyncFailure(err) {
    if (isNetworkError(err)) {
      setSyncState('offline');
    } else {
      syncErrorMsg = syncErrorMessage(err);
      setSyncState('error');
      if (!syncErrorToastShown && mode === 'cloud' && currentUser) {
        syncErrorToastShown = true;
        showToast(syncErrorMsg);
      }
    }
    if (pendingSync) scheduleRetry();
  }

  function scheduleRetry() {
    clearTimeout(retryTimer);
    retryTimer = setTimeout(() => {
      retryTimer = null;
      if (mode === 'cloud' && currentUser && pendingSync && !sessionFallback && navigator.onLine) pushRemote();
    }, 6000);
  }

  function schedulePush(delay = 700) {
    clearTimeout(pushTimer);
    pushTimer = setTimeout(() => {
      pushTimer = null;
      if (mode === 'cloud' && currentUser && !sessionFallback) pushRemote();
    }, delay);
  }

  // ---------- Cloud sync: push / pull ----------
  async function fetchRemoteRow(uid) {
    const { data, error } = await sb
      .from('user_data')
      .select('data, updated_at')
      .eq('user_id', uid)
      .maybeSingle();
    if (error) throw error;
    return data || null;
  }

  async function pushRemote() {
    if (mode !== 'cloud' || !currentUser || sessionFallback) return false;
    if (syncing) { pushQueued = true; return false; }
    if (!navigator.onLine) { setSyncState('offline'); return false; }
    const uid = currentUser.id;
    const snapshot = stableStringify(state);
    syncing = true;
    clearTimeout(pushTimer);
    pushTimer = null;
    setSyncState('saving');
    let ok = false;
    try {
      const { data: row, error } = await sb
        .from('user_data')
        .upsert({ user_id: uid, data: state }, { onConflict: 'user_id' })
        .select('updated_at')
        .single();
      if (error) throw error;
      if (!currentUser || currentUser.id !== uid) return false;
      serverUpdatedAt = (row && row.updated_at) ? row.updated_at : new Date().toISOString();
      syncErrorMsg = '';
      syncErrorToastShown = false;
      if (stableStringify(state) === snapshot) pendingSync = false;
      persistLocalCache();
      if (pendingSync) {
        pushQueued = true;
        setSyncState('saving');
      } else {
        setSyncState('synced');
      }
      ok = true;
    } catch (err) {
      if (currentUser && currentUser.id === uid) handleSyncFailure(err);
    } finally {
      syncing = false;
      if (pushQueued && mode === 'cloud' && currentUser && currentUser.id === uid) {
        pushQueued = false;
        if (pendingSync && !sessionFallback) {
          clearTimeout(pushTimer);
          pushTimer = setTimeout(() => {
            pushTimer = null;
            if (mode === 'cloud' && currentUser && pendingSync && !syncing && !sessionFallback) pushRemote();
          }, 250);
        }
      }
    }
    return ok;
  }

  async function refreshFromRemote({ announce = false } = {}) {
    if (mode !== 'cloud' || !currentUser || sessionFallback) return { ok: false };
    if (syncing || pendingSync || pullInFlight) return { ok: false };
    if (document.hidden) return { ok: false };
    // Foydalanuvchi matn tahrirlayotganda yoki modal ochiq bo‘lsa — keyinroq
    if (document.activeElement && document.activeElement.isContentEditable) return { ok: false, skipped: true };
    const modal = $('#habitsModal');
    if (modal && !modal.hidden) return { ok: false, skipped: true };
    if (!navigator.onLine) { setSyncState('offline'); return { ok: false, offline: true }; }

    const uid = currentUser.id;
    pullInFlight = true;
    try {
      const row = await fetchRemoteRow(uid);
      if (mode !== 'cloud' || !currentUser || currentUser.id !== uid) return { ok: false };
      if (pendingSync || syncing) return { ok: false };
      if (!row) {
        // Bulutdagi yozuv yo‘q bo‘lsa — mahalliy nusxani qayta yuklaymiz
        pendingSync = true;
        setSyncState('saving');
        persistLocalCache();
        schedulePush(0);
        return { ok: true, recreated: true };
      }
      const remoteState = normalizeState(row.data);
      const changed = stableStringify(remoteState) !== stableStringify(normalizeState(state));
      const prevUpdatedAt = serverUpdatedAt;
      serverUpdatedAt = row.updated_at || null;
      syncErrorMsg = '';
      syncErrorToastShown = false;
      if (changed) {
        state = remoteState;
        persistLocalCache();
        renderAll();
        if (announce && prevUpdatedAt !== serverUpdatedAt) {
          showToast('Boshqa qurilmadagi o‘zgarishlar yuklandi');
        }
      } else {
        persistLocalCache();
      }
      setSyncState('synced');
      return { ok: true, changed };
    } catch (err) {
      handleSyncFailure(err);
      return { ok: false, error: err };
    } finally {
      pullInFlight = false;
    }
  }

  async function enterCloud(user, { offlineFallback = false } = {}) {
    clearSyncTimers();
    const cached = readCache(user.id);
    if (offlineFallback && !cached) throw Object.assign(new Error('offline'), { code: 'offline' });

    let nextState, nextServerAt = null, nextPending = false, migrated = false;

    if (cached) {
      nextState = cached.data;
      nextServerAt = cached.serverUpdatedAt;
      nextPending = cached.pending;
    } else {
      if (!navigator.onLine) {
        throw Object.assign(new Error('offline'), { code: 'offline' });
      }
      const row = await fetchRemoteRow(user.id);
      if (row) {
        // Bulutdagi yozuv mavjud bo‘lsa — u har doim asosiy manba (bo‘sh ro‘yxat ham saqlanadi).
        nextState = normalizeState(row.data);
        nextServerAt = row.updated_at || null;
        nextPending = false;
      } else {
        // Yangi hisob: eski mahalliy ma’lumot bo‘lsa ko‘chiramiz, aks holda bo‘sh boshlaymiz.
        const legacy = loadLegacySnapshot();
        if (legacy) {
          nextState = legacy.state;
          migrated = true;
        } else {
          nextState = defaultState();
        }
        nextPending = true; // yangi hisob — bulutga yozamiz
      }
    }

    currentUser = user;
    mode = 'cloud';
    sessionFallback = offlineFallback;
    enteredWithMigration = migrated;
    state = nextState;
    serverUpdatedAt = nextServerAt;
    pendingSync = nextPending;
    syncing = false;
    pushQueued = false;
    pullInFlight = false;
    syncErrorMsg = '';
    syncErrorToastShown = false;

    if (migrated) removeLegacyLocal();
    persistLocalCache();
    showAppForUser(user);
    renderAll();
    setSyncState(sessionFallback ? 'offline' : (pendingSync ? 'saving' : 'synced'));
    window.scrollTo(0, 0);

    if (migrated) showToast('Oldingi mahalliy ma’lumotlar hisobingizga ko‘chirildi');

    if (sessionFallback) return;
    if (pendingSync) pushRemote();
    else refreshFromRemote({ announce: false });
  }

  async function tryRestoreSession() {
    if (!sessionFallback || !currentUser || mode !== 'cloud' || !sb) return;
    const uid = currentUser.id;
    try {
      const { data, error } = await sb.auth.getSession();
      if (error) throw error;
      const session = data && data.session;
      if (session && session.user) {
        if (session.user.id !== uid) {
          resetAfterLogout();
          showAuthView('login', { msg: 'Seans boshqa hisobga o‘zgargan. Qaytadan kiring.', type: 'info' });
          return;
        }
        sessionFallback = false;
        currentUser = session.user;
        writeJSON(LAST_USER_KEY, { id: session.user.id, email: session.user.email || '' });
        if (pendingSync) pushRemote();
        else refreshFromRemote({ announce: true });
      } else {
        resetAfterLogout();
        showAuthView('login', { msg: 'Seans muddati tugagan. Qayta kiring.', type: 'info' });
      }
    } catch (err) {
      if (navigator.onLine) setSyncState('offline');
    }
  }

  function backgroundSync() {
    if (mode !== 'cloud' || !currentUser) return;
    if (!navigator.onLine) {
      if (!sessionFallback) setSyncState('offline');
      return;
    }
    if (sessionFallback) { tryRestoreSession(); return; }
    if (pendingSync) pushRemote();
    else refreshFromRemote({ announce: true });
  }

  function saveState() {
    if (mode === 'cloud' && currentUser) {
      pendingSync = true;
      const ok = persistLocalCache();
      if (!ok) showToast('Saqlash imkoni bo‘lmadi — brauzer xotirasi to‘lgan bo‘lishi mumkin');
      if (!sessionFallback) {
        if (!navigator.onLine) {
          setSyncState('offline');
        } else {
          setSyncState('saving');
          schedulePush(700);
        }
      }
      return;
    }
    if (!persistLocalCache()) {
      showToast('Saqlash imkoni bo‘lmadi — brauzer xotirasi to‘lgan bo‘lishi mumkin');
    }
  }

  // ---------- Ko‘rinishni boshqarish ----------
  function resetViewToMonthly() {
    activePage = 'monthly';
    $$('.tab').forEach(tab => {
      const isActive = tab.dataset.tab === 'monthly';
      tab.classList.toggle('active', isActive);
      tab.setAttribute('aria-selected', String(isActive));
    });
    showEl('#page-monthly', true);
    showEl('#page-annual', false);
    const scroller = $('#trackerScroll');
    if (scroller) scroller.scrollLeft = 0;
    const t = new Date();
    selected.year = t.getFullYear();
    selected.month = t.getMonth();
  }

  function showAppForUser(user) {
    mode = 'cloud';
    document.body.classList.remove('auth-mode');
    hideBoot();
    showEl('#authScreen', false);
    showEl('#appFrame', true);
    showEl('#accountArea', true);
    showEl('#syncChip', true);
    const email = user.email || '';
    const emailEl = $('#accountEmail');
    if (emailEl) emailEl.textContent = email;
    const avatar = $('#accountAvatar');
    if (avatar) avatar.textContent = (email.trim().charAt(0) || '?').toUpperCase();
    const footnote = $('#footnoteStorage');
    if (footnote) footnote.textContent = 'Ma’lumotlar hisobingizga sinxronlanadi va barcha qurilmalaringizda bir xil bo‘ladi.';
    writeJSON(LAST_USER_KEY, { id: user.id, email });
    resetViewToMonthly();
  }

  function startLocalMode() {
    mode = 'local';
    currentUser = null;
    sessionFallback = false;
    state = loadLocalState();
    hideBoot();
    document.body.classList.remove('auth-mode');
    showEl('#authScreen', false);
    showEl('#appFrame', true);
    showEl('#accountArea', false);
    showEl('#syncChip', false);
    const footnote = $('#footnoteStorage');
    if (footnote) footnote.textContent = 'Ma’lumotlar shu qurilmada saqlanadi.';
    resetViewToMonthly();
    renderAll();
  }

  function resetAfterLogout() {
    const uid = currentUser ? currentUser.id : null;
    clearSyncTimers();
    if (uid) removeKey(CACHE_PREFIX + uid);
    removeKey(LAST_USER_KEY);
    currentUser = null;
    serverUpdatedAt = null;
    pendingSync = false;
    syncing = false;
    pushQueued = false;
    pullInFlight = false;
    syncErrorMsg = '';
    syncErrorToastShown = false;
    sessionFallback = false;
    mode = 'cloud';
    state = defaultState();
    resetViewToMonthly();
    closeHabitModal(true);
    showEl('#syncChip', false);
    showEl('#accountArea', false);
    showEl('#appFrame', false);
    const emailEl = $('#accountEmail');
    if (emailEl) emailEl.textContent = '';
    const avatar = $('#accountAvatar');
    if (avatar) avatar.textContent = '?';
  }

  async function handleLogout() {
    if (mode !== 'cloud' || !currentUser) return;
    if (pendingSync && !sessionFallback) {
      if (!navigator.onLine) {
        showToast('Internet yo‘q — avval ulanishni tiklang, saqlanmagan o‘zgarishlar yo‘qolmasin');
        return;
      }
      showToast('Saqlanmagan o‘zgarishlar yuborilmoqda…');
      await pushRemote();
    }
    if (pendingSync) {
      const ok = window.confirm('Saqlanmagan o‘zgarishlar bulutga yuborilmadi. Baribir chiqasizmi? Ularning shu qurilmadagi nusxasi o‘chiriladi.');
      if (!ok) return;
    }
    try { await sb.auth.signOut(); } catch (err) { /* ignore */ }
    resetAfterLogout();
    showAuthView('login', { msg: 'Hisobdan chiqdingiz.', type: 'info' });
  }

  // ---------- Auth ekrani ----------
  const AUTH_VIEWS = {
    login: {
      title: 'Xush kelibsiz!',
      subtitle: 'Hisobingizga kiring — ma’lumotlaringiz barcha qurilmalarda bir xil bo‘ladi.',
      email: true, pass: true, passLabel: 'Parol', passAutocomplete: 'current-password', passPlaceholder: 'Parolingiz',
      confirm: false, tabs: true, forgot: true, back: false, tab: 'login'
    },
    register: {
      title: 'Hisob yarating',
      subtitle: 'Bir necha soniyada ro‘yxatdan o‘ting va odatlaringizni bulutda saqlang.',
      email: true, pass: true, passLabel: 'Parol', passAutocomplete: 'new-password', passPlaceholder: 'Kamida 6 belgi',
      confirm: true, confirmLabel: 'Parolni tasdiqlang', tabs: true, forgot: false, back: false, tab: 'register'
    },
    forgot: {
      title: 'Parolni tiklash',
      subtitle: 'Emailingizni kiriting — parolni tiklash havolasini yuboramiz.',
      email: true, pass: false, confirm: false, tabs: false, forgot: false, back: true
    },
    newpass: {
      title: 'Yangi parol',
      subtitle: 'Hisobingiz uchun yangi parol o‘rnating.',
      email: false, pass: true, passLabel: 'Yangi parol', passAutocomplete: 'new-password', passPlaceholder: 'Kamida 6 belgi',
      confirm: true, confirmLabel: 'Yangi parolni tasdiqlang', tabs: false, forgot: false, back: false
    }
  };

  function authButtonLabel(view) {
    if (view === 'register') return 'Ro‘yxatdan o‘tish';
    if (view === 'forgot') return 'Havolani yuborish';
    if (view === 'newpass') return 'Parolni yangilash';
    return 'Kirish';
  }

  function authBusyLabel(view) {
    if (view === 'register') return 'Ro‘yxatdan o‘tilmoqda…';
    if (view === 'forgot') return 'Yuborilmoqda…';
    if (view === 'newpass') return 'Yangilanmoqda…';
    return 'Kirilmoqda…';
  }

  function setAuthBusy(busy) {
    authBusy = busy;
    const btn = $('#authSubmit');
    if (!btn) return;
    btn.disabled = busy;
    btn.textContent = busy ? authBusyLabel(authView) : authButtonLabel(authView);
  }

  function setAuthMsg(text, type = 'info') {
    const el = $('#authMsg');
    if (!el) return;
    if (!text) {
      el.hidden = true;
      el.textContent = '';
      el.removeAttribute('data-type');
      return;
    }
    el.hidden = false;
    el.dataset.type = type;
    el.textContent = text;
    el.setAttribute('role', type === 'error' ? 'alert' : 'status');
  }

  function clearAuthMsg() {
    setAuthMsg('');
  }

  function showAuthView(view, { keepMsg = false, msg = '', type = 'info' } = {}) {
    const cfg = AUTH_VIEWS[view] || AUTH_VIEWS.login;
    authView = view;
    hideBoot();
    document.body.classList.add('auth-mode');
    showEl('#appFrame', false);
    showEl('#authScreen', true);

    $('#authTitle').textContent = cfg.title;
    $('#authSubtitle').textContent = cfg.subtitle;
    showEl('#authTabs', cfg.tabs);
    showEl('#authEmailField', cfg.email);
    showEl('#authPassField', cfg.pass);
    showEl('#authConfirmField', cfg.confirm);
    if (cfg.confirm) $('#authConfirmLabel').textContent = cfg.confirmLabel || 'Parolni tasdiqlang';

    const passEl = $('#authPassword');
    if (cfg.pass) {
      $('#authPassLabel').textContent = cfg.passLabel;
      passEl.setAttribute('autocomplete', cfg.passAutocomplete);
      passEl.placeholder = cfg.passPlaceholder;
    }
    passEl.value = '';
    $('#authConfirm').value = '';

    showEl('#forgotBtn', cfg.forgot);
    showEl('#authBack', cfg.back);
    $$('.auth-tab').forEach(tab => {
      const active = tab.dataset.authView === cfg.tab;
      tab.classList.toggle('active', active);
      tab.setAttribute('aria-selected', String(active));
    });

    if (!keepMsg) clearAuthMsg();
    if (msg) setAuthMsg(msg, type);
    setAuthBusy(false);
  }

  function translateAuthError(err) {
    const code = err && err.code ? String(err.code) : '';
    const msg = String((err && (err.message || err.error_description)) || '');
    const m = msg.toLowerCase();
    if (code === 'offline' || m === 'offline' || isNetworkError(err)) {
      return 'Serverga ulanib bo‘lmadi. Internetni tekshirib, qayta urinib ko‘ring.';
    }
    if (code === 'invalid_credentials' || /invalid login credentials/.test(m)) {
      return 'Email yoki parol noto‘g‘ri kiritilgan.';
    }
    if (code === 'email_not_confirmed' || /email not confirmed/.test(m)) {
      return 'Email hali tasdiqlanmagan. Pochtingizga yuborilgan havolani bosib, so‘ng qayta kiring.';
    }
    if (code === 'user_already_exists' || code === 'email_exists' || /already registered|already been registered|already exists/.test(m)) {
      return 'Bu email allaqachon ro‘yxatdan o‘tgan. “Kirish” bo‘limidan foydalaning.';
    }
    if (code === 'weak_password' || /password should be at least|password is too weak/.test(m)) {
      return 'Parol kamida 6 belgidan iborat bo‘lsin.';
    }
    if (code === 'email_address_invalid' || /unable to validate email|invalid email/.test(m)) {
      return 'Email manzil noto‘g‘ri kiritilgan.';
    }
    if (code === 'over_request_rate_limit' || code === 'over_email_send_rate_limit' || /rate limit|too many/.test(m)) {
      return 'Juda ko‘p urinish bo‘ldi. Birozdan so‘ng qayta urinib ko‘ring.';
    }
    if (code === 'same_password' || /should be different from the old password/.test(m)) {
      return 'Yangi parol eskisidan farq qilishi kerak.';
    }
    if (code === 'session_not_found' || code === 'bad_jwt' || /session.*not found|invalid.*token/.test(m)) {
      return 'Havola muddati tugagan yoki noto‘g‘ri. Parolni tiklashni qaytadan so‘rang.';
    }
    return msg || 'Xatolik yuz berdi. Qayta urinib ko‘ring.';
  }

  async function handleAuthSubmit(event) {
    event.preventDefault();
    if (authBusy || !sb) return;
    clearAuthMsg();
    const email = ($('#authEmail').value || '').trim();
    const pass = $('#authPassword').value || '';
    const confirm = $('#authConfirm').value || '';
    const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

    if (authView !== 'newpass' && !validEmail) {
      setAuthMsg('Iltimos, to‘g‘ri email manzil kiriting.', 'error');
      $('#authEmail').focus();
      return;
    }

    if (authView === 'forgot') {
      setAuthBusy(true);
      try {
        const { error } = await sb.auth.resetPasswordForEmail(email, {
          redirectTo: location.origin + location.pathname
        });
        if (error) throw error;
        setAuthMsg('Agar bu email ro‘yxatdan o‘tgan bo‘lsa, parolni tiklash havolasi yuborildi. Pochtangizni (spam papkasini ham) tekshiring.', 'success');
      } catch (err) {
        setAuthMsg(translateAuthError(err), 'error');
      } finally {
        setAuthBusy(false);
      }
      return;
    }

    if (authView === 'newpass') {
      if (pass.length < 6) {
        setAuthMsg('Yangi parol kamida 6 belgidan iborat bo‘lsin.', 'error');
        $('#authPassword').focus();
        return;
      }
      if (pass !== confirm) {
        setAuthMsg('Parollar bir xil kiritilmadi. Qayta tekshirib ko‘ring.', 'error');
        $('#authConfirm').focus();
        return;
      }
      setAuthBusy(true);
      try {
        const { data, error } = await sb.auth.updateUser({ password: pass });
        if (error) throw error;
        pendingRecovery = false;
        const user = (data && data.user) || ((await sb.auth.getUser()).data || {}).user;
        if (!user) throw new Error('Foydalanuvchi ma’lumoti topilmadi');
        await enterCloud(user);
        showToast('Parol muvaffaqiyatli yangilandi');
      } catch (err) {
        setAuthMsg(translateAuthError(err), 'error');
        setAuthBusy(false);
      }
      return;
    }

    if (authView === 'register') {
      if (pass.length < 6) {
        setAuthMsg('Parol kamida 6 belgidan iborat bo‘lsin.', 'error');
        $('#authPassword').focus();
        return;
      }
      if (pass !== confirm) {
        setAuthMsg('Parollar bir xil kiritilmadi. Qayta tekshirib ko‘ring.', 'error');
        $('#authConfirm').focus();
        return;
      }
      setAuthBusy(true);
      try {
        const { data, error } = await sb.auth.signUp({ email, password: pass });
        if (error) throw error;
        if (data && data.session && data.user) {
          await enterCloud(data.user);
          if (!enteredWithMigration) showToast('Xush kelibsiz! Hisobingiz yaratildi.');
          return;
        }
        // Email tasdiqlash yoqilgan bo‘lsa:
        showAuthView('login', { keepMsg: true });
        $('#authEmail').value = email;
        setAuthMsg('Ro‘yxatdan o‘tdingiz! Emailingizga yuborilgan tasdiqlash havolasini bosing, so‘ng shu yerda hisobingizga kiring.', 'success');
      } catch (err) {
        setAuthMsg(translateAuthError(err), 'error');
        setAuthBusy(false);
      }
      return;
    }

    // Kirish
    if (!pass) {
      setAuthMsg('Parolni kiriting.', 'error');
      $('#authPassword').focus();
      return;
    }
    setAuthBusy(true);
    try {
      const { data, error } = await sb.auth.signInWithPassword({ email, password: pass });
      if (error) throw error;
      if (!data || !data.user) throw new Error('Foydalanuvchi topilmadi');
      await enterCloud(data.user);
      if (!enteredWithMigration) showToast('Hisobingizga kirdingiz');
    } catch (err) {
      try { await sb.auth.signOut(); } catch (e) { /* ignore */ }
      setAuthMsg(translateAuthError(err), 'error');
      setAuthBusy(false);
    }
  }

  // ---------- Selected month helpers ----------
  function getMonth(year, month) {
    const key = monthKey(year, month);
    if (!state.months[key] || typeof state.months[key] !== 'object') {
      state.months[key] = defaultMonth();
    }
    const md = state.months[key];
    if (!md.inactive || typeof md.inactive !== 'object') md.inactive = {};
    if (!md.checks || typeof md.checks !== 'object') md.checks = {};
    if (!Array.isArray(md.goals)) md.goals = [];
    for (let i = 0; i < 3; i++) {
      if (typeof md.goals[i] !== 'string') md.goals[i] = md.goals[i] == null ? '' : String(md.goals[i]);
    }
    return md;
  }

  function getYear(year) {
    const key = String(year);
    if (!state.yearly[key] || typeof state.yearly[key] !== 'object') {
      state.yearly[key] = defaultYear();
    }
    const y = state.yearly[key];
    if (!y.cards || typeof y.cards !== 'object') y.cards = {};
    if (!y.table || typeof y.table !== 'object') y.table = {};
    CATEGORIES.forEach(cat => {
      if (!Array.isArray(y.cards[cat.id])) y.cards[cat.id] = [];
      for (let i = 0; i < 5; i++) y.cards[cat.id][i] = normalizeLine(y.cards[cat.id][i]);

      if (!y.table[cat.id] || typeof y.table[cat.id] !== 'object') {
        y.table[cat.id] = { goals: [], habits: [] };
      }
      ['goals', 'habits'].forEach(kind => {
        if (!Array.isArray(y.table[cat.id][kind])) y.table[cat.id][kind] = [];
        for (let i = 0; i < 5; i++) y.table[cat.id][kind][i] = normalizeLine(y.table[cat.id][kind][i]);
      });
    });
    return y;
  }

  function renderAll() {
    renderMonth();
    renderAnnual();
  }

  // ---------- Statistics ----------
  function monthStats(year, month) {
    const md = getMonth(year, month);
    const totalDays = new Date(year, month + 1, 0).getDate();
    const habits = state.habits;
    const days = [];
    let totalDone = 0;
    let totalPossible = 0;

    for (let d = 1; d <= totalDays; d++) {
      const wd = weekdayIndex(year, month, d);
      const dk = dateKey(year, month, d);
      const active = !md.inactive[String(d)];
      const rawChecks = md.checks[dk];
      const arr = (rawChecks && typeof rawChecks === 'object' && !Array.isArray(rawChecks)) ? rawChecks : {};
      let done = 0;
      let possible = 0;

      habits.forEach(habit => {
        if (!habit.days.includes(wd)) return;
        possible++;
        if (arr[habit.id]) done++;
      });

      const pct = possible ? Math.round((done / possible) * 100) : 0;
      if (active) {
        totalDone += done;
        totalPossible += possible;
      }

      days.push({ d, wd, active, dk, arr, done, possible, pct });
    }

    const overall = totalPossible ? (totalDone / totalPossible) * 100 : 0;
    return { md, totalDays, days, overall };
  }

  // ---------- Render: monthly tracker ----------
  function renderMonth(options = {}) {
    const { md, totalDays, days, overall } = monthStats(selected.year, selected.month);
    const habits = state.habits;
    const hasHabits = habits.length > 0;
    const canAddMore = hasHabits && habits.length < MAX_HABITS;

    // Bo‘sh hisob uchun boshlang‘ich holat
    showEl('#trackerShell', hasHabits);
    showEl('#emptyHabits', !hasHabits);
    showEl('#addHabitInlineBtn', canAddMore);
    const swipeHint = $('.swipe-hint');
    if (swipeHint) swipeHint.hidden = !hasHabits;

    // Header
    $('#monthName').textContent = MONTHS_UZ[selected.month];
    $('#yearLabel').textContent = String(selected.year);
    $('#overallPct').textContent = overall.toFixed(1) + '%';
    const progressFill = $('#progressFill');
    progressFill.style.width = Math.max(0, Math.min(100, overall)).toFixed(1) + '%';
    const progressBar = $('#progressBar');
    if (progressBar) progressBar.setAttribute('aria-valuenow', overall.toFixed(1));

    // Chap tomondagi odat nomlari
    $('#habitLabels').innerHTML = habits.map(h => {
      const tip = `${h.name} — ${scheduleLabel(h.days)}`;
      return `<div class="habit-label" title="${escapeHtml(tip)}">${escapeHtml(h.name)}</div>`;
    }).join('');

    const inner = $('#trackerInner');
    inner.style.setProperty('--days', String(totalDays));

    const groupOf = idx => Math.floor(idx / 7);
    const cellClass = idx => `dcell${groupOf(idx) % 2 === 1 ? ' alt' : ''}`;

    // ---- Header (kunlarni yoqish/o‘chirish, haftalar, foizlar, ustunlar, kunlar) ----
    let headHtml = '';

    headHtml += '<div class="t-row toggle-row">';
    days.forEach((day, i) => {
      headHtml += `<div class="${cellClass(i)}">
        <button type="button" class="check toggle-check${day.active ? ' checked' : ''}" data-toggle-day="${day.d}" role="checkbox" aria-checked="${day.active}" aria-label="${day.d}-kunni ${day.active ? 'o‘chirish' : 'yoqish'}" title="${day.d}-kunni ${day.active ? 'o‘chirish' : 'yoqish'}">${CHECK_SVG}</button>
      </div>`;
    });
    headHtml += '</div>';

    headHtml += '<div class="t-row weeks-row">';
    const groupCount = Math.ceil(totalDays / 7);
    for (let g = 0; g < groupCount; g++) {
      const span = Math.min(totalDays, (g + 1) * 7) - g * 7;
      headHtml += `<div class="week-cell${g % 2 === 1 ? ' alt' : ''}" style="grid-column: span ${span}">${g + 1}-hafta</div>`;
    }
    headHtml += '</div>';

    headHtml += '<div class="t-row pct-row">';
    days.forEach((day, i) => {
      headHtml += `<div class="${cellClass(i)} pct-cell">${day.active ? day.pct + '%' : '–'}</div>`;
    });
    headHtml += '</div>';

    headHtml += '<div class="t-row bars-row">';
    days.forEach((day, i) => {
      let barHtml = '';
      if (day.active) {
        if (day.pct <= 0) {
          barHtml = '<span class="bar zero" style="height:2px"></span>';
        } else {
          const colorClass = day.pct >= 80 ? 'good' : day.pct >= 50 ? 'mid' : 'low';
          barHtml = `<span class="bar ${colorClass}" style="height:${Math.max(4, Math.min(100, day.pct))}%"></span>`;
        }
      }
      const tip = `${day.d}-kun: ${day.active ? day.pct + '%' : 'o‘chirilgan'}`;
      headHtml += `<div class="${cellClass(i)} bar-cell" title="${tip}">${barHtml}</div>`;
    });
    headHtml += '</div>';

    headHtml += '<div class="t-row weekday-row">';
    days.forEach((day, i) => {
      headHtml += `<div class="${cellClass(i)} weekday-cell" title="${WEEKDAYS_FULL[day.wd]}">${WEEKDAYS_UZ[day.wd]}</div>`;
    });
    headHtml += '</div>';

    headHtml += '<div class="t-row daynum-row">';
    const today = new Date();
    days.forEach((day, i) => {
      const isToday = selected.year === today.getFullYear() && selected.month === today.getMonth() && day.d === today.getDate();
      headHtml += `<div class="${cellClass(i)} daynum-cell${isToday ? ' today' : ''}">${day.d}</div>`;
    });
    headHtml += '</div>';

    $('#trackerHead').innerHTML = headHtml;

    // ---- Habit rows ----
    let rowsHtml = '';
    habits.forEach(habit => {
      rowsHtml += '<div class="h-row">';
      days.forEach((day, di) => {
        const isRest = !habit.days.includes(day.wd);
        const checked = !!day.arr[habit.id];
        let cellContent;
        if (isRest) {
          cellContent = '<span class="rest-mark" title="Dam olish kuni">–</span>';
        } else {
          const tip = `${habit.name} — ${day.d}-kun${day.active ? '' : ' (kun o‘chirilgan)'}`;
          cellContent = `<button type="button" class="check habit-check${checked ? ' checked' : ''}" data-habit="${escapeHtml(habit.id)}" data-day="${day.d}" role="checkbox" aria-checked="${checked}" aria-label="${escapeHtml(habit.name + ', ' + day.d + '-kun')}" ${day.active ? '' : 'disabled'} title="${escapeHtml(tip)}">${CHECK_SVG}</button>`;
        }
        rowsHtml += `<div class="${cellClass(di)} habit-cell${day.active ? '' : ' day-off'}">${cellContent}</div>`;
      });
      rowsHtml += '</div>';
    });
    // Chap tomondagi “+ Yangi odat” qatori bilan balandlikni tenglashtirish uchun bo‘sh qator
    if (canAddMore) rowsHtml += '<div class="h-row h-row-spacer" aria-hidden="true"></div>';
    $('#habitRows').innerHTML = rowsHtml;

    $('#trackerInner').style.setProperty('--habit-count', String(habits.length));

    // Gorizontal scroll holatini saqlash
    if (!options.resetScroll) {
      const scroller = $('#trackerScroll');
      if (scroller) scroller.scrollLeft = options.scrollLeft ?? 0;
    }

    renderChart(days);
    syncGoalInputs(md);

    // Yillik maqsadlar sarlavhasidagi yilni yangilash
    const annualYear = $('#annualYear');
    if (annualYear) annualYear.textContent = String(selected.year);
  }

  // ---------- Render: chart ----------
  function smoothPath(points) {
    if (points.length < 2) return '';
    let d = `M${points[0].x.toFixed(1)},${points[0].y.toFixed(1)}`;
    for (let i = 0; i < points.length - 1; i++) {
      const p0 = points[i - 1] || points[i];
      const p1 = points[i];
      const p2 = points[i + 1];
      const p3 = points[i + 2] || p2;
      const c1x = p1.x + (p2.x - p0.x) / 6;
      const c1y = p1.y + (p2.y - p0.y) / 6;
      const c2x = p2.x - (p3.x - p1.x) / 6;
      const c2y = p2.y - (p3.y - p1.y) / 6;
      d += ` C${c1x.toFixed(1)},${c1y.toFixed(1)} ${c2x.toFixed(1)},${c2y.toFixed(1)} ${p2.x.toFixed(1)},${p2.y.toFixed(1)}`;
    }
    return d;
  }

  function renderChart(days) {
    const W = 1000;
    const H = 160;
    const left = 58;
    const right = 16;
    const top = 16;
    const bottom = 26;
    const plotW = W - left - right;
    const plotH = H - top - bottom;
    const maxPct = 125;

    const n = days.length;
    const xOf = i => (n <= 1 ? left + plotW / 2 : left + (i / (n - 1)) * plotW);
    const yOf = pct => top + ((maxPct - Math.min(Math.max(pct, 0), maxPct)) / maxPct) * plotH;

    let svg = `<svg viewBox="0 0 ${W} ${H}" class="month-chart" role="img" aria-label="Kunlik natijalar grafigi" preserveAspectRatio="xMidYMid meet">`;

    // Y o‘qi chiziqlari va foizlar
    [0, 25, 50, 75, 100, 125].forEach(v => {
      const y = yOf(v);
      svg += `<line x1="${left}" y1="${y.toFixed(1)}" x2="${W - right}" y2="${y.toFixed(1)}" stroke="#eef2ee" stroke-width="1"/>`;
      svg += `<text x="${left - 8}" y="${(y + 3).toFixed(1)}" text-anchor="end" class="chart-axis">${v}%</text>`;
    });

    // Chiziq segmentlari (o‘chirilgan kunlarda uziladi)
    const segments = [];
    let current = [];
    days.forEach((day, i) => {
      if (day.active) {
        current.push({ x: xOf(i), y: yOf(day.pct) });
      } else if (current.length) {
        segments.push(current);
        current = [];
      }
    });
    if (current.length) segments.push(current);

    segments.forEach(seg => {
      if (seg.length > 1) {
        svg += `<path d="${smoothPath(seg)}" fill="none" stroke="#62b97c" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`;
      }
    });

    // Nuqtalar va foiz yozuvlari
    days.forEach((day, i) => {
      if (!day.active) return;
      const x = xOf(i);
      const y = yOf(day.pct);
      svg += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.2" fill="#3d9f5c"><title>${day.d}-kun: ${day.pct}%</title></circle>`;
      svg += `<text x="${x.toFixed(1)}" y="${Math.max(10, y - 7).toFixed(1)}" text-anchor="middle" class="chart-pct">${day.pct}%</text>`;
    });

    // X o‘qi: kun raqamlari
    days.forEach((day, i) => {
      svg += `<text x="${xOf(i).toFixed(1)}" y="${H - 7}" text-anchor="middle" class="chart-day">${day.d}</text>`;
    });

    svg += '</svg>';
    $('#chartBox').innerHTML = svg;
  }

  // ---------- Oylik maqsadlar ----------
  function syncGoalInputs(md) {
    $$('.mg-edit').forEach(el => {
      const idx = Number(el.dataset.goal);
      const placeholder = GOAL_PLACEHOLDERS[idx] || '';
      el.dataset.placeholder = placeholder;
      if (document.activeElement !== el) {
        const value = md.goals[idx] || '';
        if (el.textContent !== value) el.textContent = value;
      }
    });
  }

  // ---------- Render: yillik maqsadlar ----------
  function renderAnnual() {
    const y = getYear(selected.year);
    const annualYear = $('#annualYear');
    if (annualYear) annualYear.textContent = String(selected.year);

    // Chap tarafdagi 6 ta yo‘nalish kartasi
    let cardsHtml = '';
    CATEGORIES.forEach(cat => {
      const rows = y.cards[cat.id].map((item, i) => `
        <div class="line-row${item.done ? ' done' : ''}">
          <button type="button" class="check check-small${item.done ? ' checked' : ''}" data-annual="card" data-cat="${cat.id}" data-kind="cards" data-idx="${i}" role="checkbox" aria-checked="${item.done}" aria-label="${escapeHtml(cat.name + ' yillik maqsadi ' + (i + 1))}" title="Bajarildi deb belgilash">${CHECK_SVG}</button>
          <div class="line-edit" contenteditable="true" spellcheck="false" role="textbox" aria-label="${escapeHtml(cat.name + ' maqsadi ' + (i + 1))}" data-annual-edit="card" data-cat="${cat.id}" data-kind="cards" data-idx="${i}" data-placeholder="Yillik maqsad...">${escapeHtml(item.text)}</div>
        </div>`).join('');
      cardsHtml += `
        <div class="goal-card">
          <div class="goal-card-head">${escapeHtml(cat.name)}</div>
          <div class="goal-card-body">${rows}</div>
        </div>`;
    });
    $('#annualCards').innerHTML = cardsHtml;

    // O‘ng tarafdagi jadval: Yo‘nalish | Maqsadlar | Kundalik odatlar
    const buildLines = (catId, kind, placeholder) => {
      return y.table[catId][kind].map((item, i) => {
        const label = kind === 'goals' ? 'maqsad' : 'kundalik odat';
        return `
        <div class="line-row${item.done ? ' done' : ''}">
          <button type="button" class="check check-small${item.done ? ' checked' : ''}" data-annual="table" data-cat="${catId}" data-kind="${kind}" data-idx="${i}" role="checkbox" aria-checked="${item.done}" aria-label="${escapeHtml(catId + ' ' + label + ' ' + (i + 1))}" title="Bajarildi deb belgilash">${CHECK_SVG}</button>
          <div class="line-edit" contenteditable="true" spellcheck="false" role="textbox" aria-label="${escapeHtml(label + ' ' + (i + 1))}" data-annual-edit="table" data-cat="${catId}" data-kind="${kind}" data-idx="${i}" data-placeholder="${placeholder}">${escapeHtml(item.text)}</div>
        </div>`;
      }).join('');
    };

    let tableHtml = '';
    CATEGORIES.forEach(cat => {
      tableHtml += `
        <div class="annual-group">
          <div class="annual-cat"><span>${escapeHtml(cat.name)}</span></div>
          <div class="annual-cell-col">${buildLines(cat.id, 'goals', 'Yillik maqsad...')}</div>
          <div class="annual-cell-col">${buildLines(cat.id, 'habits', 'Kundalik odat...')}</div>
        </div>`;
    });
    $('#annualTable').innerHTML = tableHtml;
  }

  // ---------- Odatlarni sozlash oynasi ----------
  function habitDayOptions(days) {
    const isAll = sameDays(days, ALL_DAYS);
    const isMonSat = sameDays(days, MON_SAT);
    const val = isAll ? 'all' : isMonSat ? 'mon_sat' : 'custom';
    let html = `<option value="all"${val === 'all' ? ' selected' : ''}>Har kuni</option>`;
    html += `<option value="mon_sat"${val === 'mon_sat' ? ' selected' : ''}>Dushanba–Shanba (Yak dam)</option>`;
    if (val === 'custom') html += `<option value="custom" selected>${escapeHtml(scheduleLabel(days))}</option>`;
    return html;
  }

  function selectToDays(value, fallback) {
    if (value === 'all') return ALL_DAYS.slice();
    if (value === 'mon_sat') return MON_SAT.slice();
    return (fallback && fallback.length) ? fallback.slice() : ALL_DAYS.slice();
  }

  function setHabitModalError(msg) {
    const el = $('#habitModalError');
    if (!el) return;
    if (!msg) {
      el.hidden = true;
      el.textContent = '';
    } else {
      el.hidden = false;
      el.textContent = msg;
    }
  }

  function renderHabitDraft() {
    const list = $('#habitEditList');
    if (!list) return;
    if (!habitDraft.length) {
      list.innerHTML = '<div class="he-empty">Hali odat qo‘shmadingiz. Quyida nomini yozib, «+ Qo‘shish» tugmasini bosing — yoki «Saqlash» bilan bo‘sh ro‘yxatni qoldiring.</div>';
      return;
    }
    list.innerHTML = habitDraft.map((h, i) => `
      <div class="he-row" data-idx="${i}">
        <span class="he-num">${i + 1}</span>
        <input type="text" class="he-name" maxlength="${HABIT_NAME_MAX}" value="${escapeHtml(h.name)}" placeholder="Odat nomi" aria-label="${i + 1}-odat nomi" autocomplete="off">
        <select class="he-days" aria-label="${i + 1}-odat kunlari">${habitDayOptions(h.days)}</select>
        <div class="he-actions">
          <button type="button" class="he-btn" data-he-move="-1" aria-label="${i + 1}-odatni yuqoriga surish" title="Yuqoriga" ${i === 0 ? 'disabled' : ''}>↑</button>
          <button type="button" class="he-btn" data-he-move="1" aria-label="${i + 1}-odatni pastga surish" title="Pastga" ${i === habitDraft.length - 1 ? 'disabled' : ''}>↓</button>
          <button type="button" class="he-btn he-del" data-he-del="${i}" aria-label="${escapeHtml((h.name || (i + 1) + '-odat'))}ni o‘chirish" title="O‘chirish">✕</button>
        </div>
      </div>
    `).join('');
  }

  function syncHabitDraftFromDom() {
    if (!habitDraft) return;
    $$('#habitEditList .he-row').forEach(row => {
      const idx = Number(row.dataset.idx);
      const h = habitDraft[idx];
      if (!h) return;
      const nameEl = $('.he-name', row);
      const daysEl = $('.he-days', row);
      if (nameEl) h.name = nameEl.value;
      if (daysEl) h.days = selectToDays(daysEl.value, h.days);
    });
  }

  function focusHabitRow(idx) {
    const row = $(`#habitEditList .he-row[data-idx="${idx}"]`);
    if (!row) return;
    const input = $('.he-name', row);
    if (input) {
      input.focus();
      if (typeof input.select === 'function') input.select();
    }
  }

  function openHabitModal(options = {}) {
    const trigger = options && options.trigger ? options.trigger : (document.activeElement && document.activeElement.id ? document.activeElement : null);
    habitModalTrigger = trigger && trigger.getClientRects && trigger.getClientRects().length ? trigger : null;
    habitDraft = state.habits.map(h => ({ id: h.id, name: h.name, days: h.days.slice() }));
    setHabitModalError('');
    const nameInput = $('#newHabitName');
    if (nameInput) nameInput.value = '';
    const daysSel = $('#newHabitDays');
    if (daysSel) daysSel.value = 'all';
    renderHabitDraft();
    showEl('#habitsModal', true);
    const modal = $('#habitsModal .modal');
    if ((options && options.focusAdd) || !habitDraft.length) {
      if (nameInput) nameInput.focus();
      else if (modal) modal.focus();
    } else if (modal) {
      modal.focus();
    }
  }

  function closeHabitModal(force = false) {
    const wasOpen = $('#habitsModal') && !$('#habitsModal').hidden;
    showEl('#habitsModal', false);
    habitDraft = null;
    setHabitModalError('');
    if (!force && wasOpen) {
      const candidates = [habitModalTrigger, $('#habitsBtn'), $('#addHabitInlineBtn'), $('#emptyAddHabitBtn')];
      const target = candidates.find(el => el && !el.disabled && el.getClientRects && el.getClientRects().length > 0);
      if (target) target.focus();
    }
    habitModalTrigger = null;
  }

  function addHabitFromForm() {
    if (!habitDraft) return;
    const nameInput = $('#newHabitName');
    const daysSel = $('#newHabitDays');
    const name = String(nameInput.value || '').replace(/\s+/g, ' ').trim().slice(0, HABIT_NAME_MAX);
    if (!name) {
      setHabitModalError('Yangi odat nomini kiriting.');
      nameInput.focus();
      return;
    }
    if (habitDraft.length >= MAX_HABITS) {
      setHabitModalError(`Ko‘pi bilan ${MAX_HABITS} ta odat qo‘shish mumkin.`);
      return;
    }
    if (habitDraft.some(h => String(h.name || '').replace(/\s+/g, ' ').trim().toLowerCase() === name.toLowerCase())) {
      setHabitModalError('Bunday nomli odat allaqachon bor. Boshqa nom tanlang.');
      nameInput.focus();
      return;
    }
    let id = makeHabitId();
    while (habitDraft.some(h => h.id === id) || DEFAULT_HABITS.some(h => h.id === id)) id = makeHabitId();
    habitDraft.push({
      id,
      name,
      days: daysSel.value === 'mon_sat' ? MON_SAT.slice() : ALL_DAYS.slice()
    });
    nameInput.value = '';
    setHabitModalError('');
    renderHabitDraft();
    const list = $('#habitEditList');
    if (list) list.scrollTop = list.scrollHeight;
    nameInput.focus();
  }

  function deleteHabitDraft(idx) {
    if (!habitDraft) return;
    syncHabitDraftFromDom();
    if (idx < 0 || idx >= habitDraft.length) return;
    habitDraft.splice(idx, 1);
    setHabitModalError('');
    renderHabitDraft();
    if (!habitDraft.length) {
      const nameInput = $('#newHabitName');
      if (nameInput) nameInput.focus();
    }
  }

  function moveHabitDraft(idx, dir) {
    if (!habitDraft) return;
    const to = idx + dir;
    if (idx < 0 || idx >= habitDraft.length || to < 0 || to >= habitDraft.length) return;
    syncHabitDraftFromDom();
    const tmp = habitDraft[idx];
    habitDraft[idx] = habitDraft[to];
    habitDraft[to] = tmp;
    setHabitModalError('');
    renderHabitDraft();
  }

  function saveHabitDraft() {
    if (!habitDraft) return;
    syncHabitDraftFromDom();
    const cleaned = [];
    const seen = new Set();
    for (let i = 0; i < habitDraft.length; i++) {
      const h = habitDraft[i];
      const name = String(h.name || '').replace(/\s+/g, ' ').trim().slice(0, HABIT_NAME_MAX);
      if (!name) {
        setHabitModalError(`${i + 1}-odatning nomi bo‘sh. Nom kiriting yoki uni o‘chiring.`);
        focusHabitRow(i);
        return;
      }
      const key = name.toLowerCase();
      if (seen.has(key)) {
        setHabitModalError(`Bir xil nomli odatlar bor: «${name}». Nomlarni ajratib yozing yoki ortiqchasini o‘chiring.`);
        focusHabitRow(i);
        return;
      }
      seen.add(key);
      let days = (Array.isArray(h.days) && h.days.length ? h.days.slice() : ALL_DAYS.slice()).sort((a, b) => a - b);
      if (!days.length) days = ALL_DAYS.slice();
      cleaned.push({ id: h.id, name, days });
    }

    const newIds = new Set(cleaned.map(h => h.id));
    const removed = state.habits.filter(h => !newIds.has(h.id));
    if (removed.length) {
      const names = removed.slice(0, 3).map(h => '«' + h.name + '»').join(', ');
      const extra = removed.length > 3 ? ` va yana ${removed.length - 3} ta` : '';
      const ok = window.confirm(`${names}${extra} odati va uning barcha belgilari o‘chiriladi. Davom etasizmi?`);
      if (!ok) return;
    }

    const changed = stableStringify(state.habits) !== stableStringify(cleaned);
    state.habits = cleaned;

    if (removed.length) {
      const removedIds = removed.map(h => h.id);
      Object.keys(state.months).forEach(mk => {
        const md = state.months[mk];
        if (!md || !md.checks) return;
        Object.keys(md.checks).forEach(dk => {
          const obj = md.checks[dk];
          if (!obj || typeof obj !== 'object') return;
          removedIds.forEach(id => { delete obj[id]; });
          if (!Object.keys(obj).length) delete md.checks[dk];
        });
      });
    }

    closeHabitModal(true);
    if (changed) {
      saveState();
      renderAll();
      showToast('Odatlar saqlandi');
    } else {
      showToast('O‘zgarish yo‘q');
    }
  }

  // ---------- Actions ----------
  function toggleHabit(habitId, dayNum) {
    const habit = state.habits.find(h => h.id === habitId);
    if (!habit) return;
    const wd = weekdayIndex(selected.year, selected.month, dayNum);
    if (!habit.days.includes(wd)) return; // dam olish kuni
    const md = getMonth(selected.year, selected.month);
    const dk = dateKey(selected.year, selected.month, dayNum);
    const raw = md.checks[dk];
    const obj = (raw && typeof raw === 'object' && !Array.isArray(raw)) ? Object.assign({}, raw) : {};
    if (obj[habitId]) delete obj[habitId];
    else obj[habitId] = 1;
    if (Object.keys(obj).length) md.checks[dk] = obj;
    else delete md.checks[dk];
    saveState();

    const scroller = $('#trackerScroll');
    const scrollLeft = scroller ? scroller.scrollLeft : 0;
    renderMonth({ scrollLeft });
  }

  function toggleDay(dayNum) {
    const md = getMonth(selected.year, selected.month);
    const key = String(dayNum);
    if (md.inactive[key]) delete md.inactive[key];
    else md.inactive[key] = true;
    saveState();

    const scroller = $('#trackerScroll');
    const scrollLeft = scroller ? scroller.scrollLeft : 0;
    renderMonth({ scrollLeft });
  }

  function shiftMonth(delta) {
    const dt = new Date(selected.year, selected.month + delta, 1);
    selected.year = dt.getFullYear();
    selected.month = dt.getMonth();
    getMonth(selected.year, selected.month);
    renderMonth();
    renderAnnual();
  }

  function goToday() {
    const t = new Date();
    selected.year = t.getFullYear();
    selected.month = t.getMonth();
    renderMonth();
    renderAnnual();
    showToast(MONTHS_UZ[selected.month] + ' ' + selected.year + ' ochildi');
  }

  function switchPage(page) {
    activePage = page;
    $$('.tab').forEach(tab => {
      const isActive = tab.dataset.tab === page;
      tab.classList.toggle('active', isActive);
      tab.setAttribute('aria-selected', String(isActive));
    });
    const monthly = $('#page-monthly');
    const annual = $('#page-annual');
    if (monthly && annual) {
      monthly.hidden = page !== 'monthly';
      annual.hidden = page !== 'annual';
    }
    if (page === 'annual') renderAnnual();
    else renderMonth();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  // ---------- Export / Import ----------
  function exportData() {
    try {
      const dataStr = JSON.stringify(state, null, 2);
      const blob = new Blob([dataStr], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const t = new Date();
      a.href = url;
      a.download = `odatlar-zaxira-${t.getFullYear()}-${pad2(t.getMonth() + 1)}-${pad2(t.getDate())}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      showToast('Zaxira fayli yuklab olindi');
    } catch (err) {
      showToast('Zaxira olishda xatolik yuz berdi');
    }
  }

  async function importData(file) {
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (!parsed || typeof parsed !== 'object' || (!parsed.months && !parsed.yearly && !parsed.habits)) {
        throw new Error('invalid');
      }
      const ok = window.confirm('Mavjud ma’lumotlar (odatlar ro‘yxati bilan birga) zaxira faylidagiga almashtiriladi. Davom etasizmi?');
      if (!ok) return;
      state = normalizeState(parsed);
      saveState();
      renderAll();
      showToast('Zaxira muvaffaqiyatli yuklandi');
    } catch (err) {
      window.alert('Fayl noto‘g‘ri yoki buzilgan. Iltimos, “Zaxira olish” orqali olingan JSON faylni tanlang.');
    }
  }

  // ---------- Events ----------
  function bindEvents() {
    // Auth ekrani
    $('#authForm').addEventListener('submit', handleAuthSubmit);
    $$('.auth-tab').forEach(tab => {
      tab.addEventListener('click', () => {
        if (authBusy || !tab.dataset.authView) return;
        showAuthView(tab.dataset.authView);
        $('#authEmail').focus();
      });
    });
    $('#forgotBtn').addEventListener('click', () => {
      if (authBusy) return;
      const typedEmail = ($('#authEmail').value || '').trim();
      showAuthView('forgot');
      if (typedEmail) $('#authEmail').value = typedEmail;
      $('#authEmail').focus();
    });
    $('#authBack').addEventListener('click', () => {
      if (authBusy) return;
      const typedEmail = ($('#authEmail').value || '').trim();
      showAuthView('login');
      if (typedEmail) $('#authEmail').value = typedEmail;
      $('#authPassword').focus();
    });
    $('#logoutBtn').addEventListener('click', handleLogout);

    // Odatlarni sozlash oynasi
    $('#habitsBtn').addEventListener('click', event => openHabitModal({ trigger: event.currentTarget }));
    $('#addHabitInlineBtn').addEventListener('click', event => openHabitModal({ trigger: event.currentTarget, focusAdd: true }));
    $('#emptyAddHabitBtn').addEventListener('click', event => openHabitModal({ trigger: event.currentTarget, focusAdd: true }));
    $('#habitsClose').addEventListener('click', () => closeHabitModal());
    $('#habitsCancel').addEventListener('click', () => closeHabitModal());
    $('#habitsModal').addEventListener('mousedown', event => {
      if (event.target === $('#habitsModal')) closeHabitModal();
    });
    $('#habitsSave').addEventListener('click', saveHabitDraft);
    $('#addHabitBtn').addEventListener('click', addHabitFromForm);
    $('#newHabitName').addEventListener('keydown', event => {
      if (event.key === 'Enter') {
        event.preventDefault();
        addHabitFromForm();
      }
    });

    // Umumiy click handler
    document.addEventListener('click', event => {
      const tab = event.target.closest('[data-tab]');
      if (tab) {
        switchPage(tab.dataset.tab);
        return;
      }

      // Odat tahrirlash oynasidagi tartib va o‘chirish tugmalari
      const moveBtn = event.target.closest('[data-he-move]');
      if (moveBtn && !moveBtn.disabled) {
        const row = moveBtn.closest('.he-row');
        if (row) moveHabitDraft(Number(row.dataset.idx), Number(moveBtn.dataset.heMove));
        return;
      }
      const delBtn = event.target.closest('[data-he-del]');
      if (delBtn) {
        deleteHabitDraft(Number(delBtn.dataset.heDel));
        return;
      }

      // Kunni yoqish/o‘chirish
      const dayBtn = event.target.closest('[data-toggle-day]');
      if (dayBtn) {
        toggleDay(Number(dayBtn.dataset.toggleDay));
        return;
      }

      // Odat katakchasi
      const habitBtn = event.target.closest('[data-habit][data-day]');
      if (habitBtn && !habitBtn.disabled) {
        toggleHabit(habitBtn.dataset.habit, Number(habitBtn.dataset.day));
        return;
      }

      // Yillik maqsad checkbox’i
      const annualBtn = event.target.closest('[data-annual][data-cat][data-kind][data-idx]');
      if (annualBtn) {
        const y = getYear(selected.year);
        const kind = annualBtn.dataset.annual;
        const cat = annualBtn.dataset.cat;
        const key = annualBtn.dataset.kind;
        const idx = Number(annualBtn.dataset.idx);
        const item = kind === 'card' ? y.cards[cat][idx] : y.table[cat][key][idx];
        if (!item) return;
        item.done = !item.done;
        annualBtn.classList.toggle('checked', item.done);
        annualBtn.setAttribute('aria-checked', String(item.done));
        const row = annualBtn.closest('.line-row');
        if (row) row.classList.toggle('done', item.done);
        saveState();
      }
    });

    // Oy navigatsiyasi
    $('#prevMonth').addEventListener('click', () => shiftMonth(-1));
    $('#nextMonth').addEventListener('click', () => shiftMonth(1));
    $('#todayBtn').addEventListener('click', goToday);

    // Export / Import
    $('#exportBtn').addEventListener('click', exportData);
    $('#importBtn').addEventListener('click', () => $('#importFile').click());
    $('#importFile').addEventListener('change', e => {
      const file = e.target.files && e.target.files[0];
      importData(file).finally(() => { e.target.value = ''; });
    });

    // Matn kiritish (oylik maqsadlar + yillik maqsadlar + odat nomi)
    document.addEventListener('input', event => {
      const el = event.target;

      if (el.classList && el.classList.contains('he-name') && habitDraft) {
        const row = el.closest('.he-row');
        const idx = row ? Number(row.dataset.idx) : -1;
        if (habitDraft[idx]) habitDraft[idx].name = el.value;
        setHabitModalError('');
        return;
      }
      if (el.id === 'newHabitName') {
        setHabitModalError('');
        return;
      }

      if (el.classList && el.classList.contains('mg-edit')) {
        const md = getMonth(selected.year, selected.month);
        const idx = Number(el.dataset.goal);
        md.goals[idx] = el.textContent;
        saveState();
        return;
      }

      if (el.dataset && el.dataset.annualEdit) {
        const y = getYear(selected.year);
        const kind = el.dataset.annualEdit;
        const cat = el.dataset.cat;
        const key = el.dataset.kind;
        const idx = Number(el.dataset.idx);
        const item = kind === 'card' ? y.cards[cat][idx] : y.table[cat][key][idx];
        if (item) {
          item.text = el.textContent;
          saveState();
        }
      }
    });

    // Odat kunlari select’i
    document.addEventListener('change', event => {
      const el = event.target;
      if (!el || !el.classList || !el.classList.contains('he-days') || !habitDraft) return;
      const row = el.closest('.he-row');
      const idx = row ? Number(row.dataset.idx) : -1;
      const h = habitDraft[idx];
      if (h) {
        h.days = selectToDays(el.value, h.days);
        setHabitModalError('');
      }
    });

    // Bo‘sh contenteditable’ni tozalash (placeholder ko‘rinishi uchun)
    document.addEventListener('focusout', event => {
      const el = event.target;
      if (!el || !el.isContentEditable) return;
      if (!el.textContent.trim()) el.innerHTML = '';
      else if (el.classList.contains('mg-edit')) {
        const md = getMonth(selected.year, selected.month);
        md.goals[Number(el.dataset.goal)] = el.textContent.trim();
        saveState();
      } else if (el.dataset && el.dataset.annualEdit) {
        const y = getYear(selected.year);
        const kind = el.dataset.annualEdit;
        const cat = el.dataset.cat;
        const key = el.dataset.kind;
        const idx = Number(el.dataset.idx);
        const item = kind === 'card' ? y.cards[cat][idx] : y.table[cat][key][idx];
        if (item) {
          item.text = el.textContent.trim();
          saveState();
        }
      }
    });

    // Escape — modalni yopish; Enter — contenteditable’da yangi qator ochmaslik
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape' && $('#habitsModal') && !$('#habitsModal').hidden) {
        event.preventDefault();
        closeHabitModal();
        return;
      }
      if (event.key === 'Enter' && event.target && event.target.isContentEditable) {
        event.preventDefault();
        event.target.blur();
      }
    });

    // Oddiy matn sifatida paste
    document.addEventListener('paste', event => {
      if (!event.target || !event.target.isContentEditable) return;
      event.preventDefault();
      const text = (event.clipboardData || window.clipboardData).getData('text/plain').replace(/\s+/g, ' ');
      document.execCommand('insertText', false, text);
    });

    // Sinxronizatsiya hodisalari
    window.addEventListener('focus', backgroundSync);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        if (mode === 'cloud' && currentUser && pendingSync && !sessionFallback && navigator.onLine) {
          clearTimeout(pushTimer);
          pushTimer = null;
          pushRemote();
        }
      } else {
        backgroundSync();
      }
    });
    window.addEventListener('pagehide', () => {
      if (mode === 'cloud' && currentUser && pendingSync && !sessionFallback && navigator.onLine) pushRemote();
    });
    window.addEventListener('online', () => {
      if (mode !== 'cloud' || !currentUser) return;
      if (!sessionFallback) setSyncState(pendingSync ? 'saving' : 'synced');
      backgroundSync();
    });
    window.addEventListener('offline', () => {
      if (mode === 'cloud' && currentUser && !sessionFallback) setSyncState('offline');
    });
    setInterval(() => {
      if (!document.hidden) backgroundSync();
    }, 25000);
  }

  // ---------- PWA: install + service worker ----------
  function initPWA() {
    let deferredPrompt = null;
    const installBtn = $('#installBtn');

    window.addEventListener('beforeinstallprompt', event => {
      event.preventDefault();
      deferredPrompt = event;
      if (installBtn) installBtn.hidden = false;
    });

    if (installBtn) {
      installBtn.addEventListener('click', async () => {
        if (!deferredPrompt) {
          showToast('Brauzer menyusidan “Ilovani o‘rnatish”ni tanlang');
          return;
        }
        deferredPrompt.prompt();
        try { await deferredPrompt.userChoice; } catch (err) { /* ignore */ }
        deferredPrompt = null;
        installBtn.hidden = true;
      });
    }

    window.addEventListener('appinstalled', () => {
      if (installBtn) installBtn.hidden = true;
      showToast('Ilova o‘rnatildi');
    });

    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('sw.js').catch(() => { /* offline rejimda muhim emas */ });
      });
    }
  }

  // ---------- Init ----------
  async function init() {
    bindEvents();
    initPWA();

    if (!CLOUD_CONFIGURED) {
      startLocalMode();
      return;
    }

    if (!window.supabase || typeof window.supabase.createClient !== 'function') {
      startLocalMode();
      showToast('Bulut moduli yuklanmadi — ilova vaqtincha faqat shu qurilmada ishlaydi');
      return;
    }

    try {
      sb = window.supabase.createClient(CONFIG.supabaseUrl, CONFIG.supabaseAnonKey, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
      });
    } catch (err) {
      sb = null;
      startLocalMode();
      showToast('Supabase sozlamalari noto‘g‘ri — ilova faqat shu qurilmada ishlaydi');
      return;
    }

    sb.auth.onAuthStateChange(event => {
      if (event === 'PASSWORD_RECOVERY') {
        pendingRecovery = true;
        hideBoot();
        showAuthView('newpass', { msg: 'Yangi parolni kiriting va uni tasdiqlang.', type: 'info' });
      } else if (event === 'SIGNED_OUT' && mode === 'cloud' && currentUser) {
        resetAfterLogout();
        showAuthView('login', { msg: 'Seans yakunlandi. Qaytadan kiring.', type: 'info' });
      }
    });

    showBoot('Yuklanmoqda…');
    let session = null;
    let sessionError = null;
    try {
      const res = await sb.auth.getSession();
      if (res && res.error) sessionError = res.error;
      else session = res && res.data ? res.data.session : null;
    } catch (err) {
      sessionError = err;
    }

    if (pendingRecovery) return;

    if (session && session.user) {
      const hasCache = !!readCache(session.user.id);
      if (!hasCache) showBoot('Hisobingiz yuklanmoqda…');
      try {
        await enterCloud(session.user);
      } catch (err) {
        const marker = readJSON(LAST_USER_KEY);
        const cache = marker && readCache(marker.id);
        if (cache && (err.code === 'offline' || isNetworkError(err))) {
          await enterCloud({ id: marker.id, email: marker.email || '' }, { offlineFallback: true });
        } else {
          hideBoot();
          showAuthView('login', {
            msg: err && err.code === 'offline'
              ? 'Ilovani ochish uchun internetga ulaning va sahifani yangilang.'
              : syncErrorMessage(err),
            type: 'error'
          });
        }
      }
      return;
    }

    const marker = readJSON(LAST_USER_KEY);
    const cache = marker && readCache(marker.id);
    const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
    if (cache && (offline || (sessionError && isNetworkError(sessionError)))) {
      try {
        await enterCloud({ id: marker.id, email: marker.email || '' }, { offlineFallback: true });
        return;
      } catch (err) { /* pastdagi odatiy oqim */ }
    }

    hideBoot();
    showAuthView('login', sessionError && !offline
      ? { msg: syncErrorMessage(sessionError), type: 'error' }
      : undefined);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
