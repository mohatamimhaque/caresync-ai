import { apiFetchState, apiSaveState, apiResetDemoData } from './api.js';

/**
 * Clean empty state shell — NO hardcoded demo/default clinical data.
 * All user profile and clinical records come strictly from MySQL via PHP.
 */
function createEmptyState() {
  const boot = window.__CARESYNC_BOOTSTRAP__ || {};
  return {
    route: boot.initialRoute || 'login',
    language: 'en',
    sidebarCollapsed: false,
    isSyntheticDemo: false,
    auth: {
      isAuthenticated: false,
      currentUserEmail: '',
      users: [],
    },
    profile: {
      displayName: '',
      initials: '',
      shortName: '',
      age: 0,
      sex: 'male',
      bloodGroup: '',
      phone: '',
      email: '',
      emergencyContactName: '',
      emergencyContactPhone: '',
    },
    settings: {
      piiRedactionEnabled: true,
      doseReminders: true,
      safetyAlerts: true,
      wearableConnected: false,
      wearableDeviceName: '',
      wearableLastSync: '',
    },
    vitalsSeries: [],
    labResults: [],
    weightHistory: [],
    weightTargetKg: 0,
    consultation: null,
    medications: [],
    records: [],
    notifications: [],
    emergencyAlert: null,
    chatThreads: [],
    activeThreadId: null,
    digitalTwin: {
      age: 26,
      sex: 'male',
      systolicBp: 120,
      totalChol: 180,
      hdlChol: 55,
      smoker: false,
      diabetes: false,
      adherencePct: 100,
      walkingMinutes: 30,
      smokingCessation: false,
      targetSystolicBp: 120,
    },
  };
}

function mergeServerState(serverState, route) {
  const empty = createEmptyState();
  return {
    ...empty,
    ...serverState,
    route: route || empty.route,
    profile: { ...empty.profile, ...(serverState.profile || {}) },
    settings: { ...empty.settings, ...(serverState.settings || {}) },
    digitalTwin: { ...empty.digitalTwin, ...(serverState.digitalTwin || {}) },
    auth: {
      ...empty.auth,
      ...(serverState.auth || {}),
      isAuthenticated: true,
    },
  };
}

function loadInitialStateFromBootstrap() {
  const boot = window.__CARESYNC_BOOTSTRAP__;
  if (boot && boot.isAuthenticated && boot.state) {
    return mergeServerState(boot.state, boot.initialRoute || 'dashboard');
  }
  return createEmptyState();
}

let state = loadInitialStateFromBootstrap();
const listeners = new Set();
let syncTimer = null;
let suppressBackendSync = false;

function notifyListeners() {
  for (const listener of listeners) {
    listener(state);
  }
}

function flushBackendSync(useKeepalive = false) {
  if (syncTimer) {
    clearTimeout(syncTimer);
    syncTimer = null;
  }
  if (suppressBackendSync || !state.auth?.isAuthenticated) return;
  apiSaveState(state, useKeepalive).catch(() => {});
}

function scheduleBackendSync() {
  if (suppressBackendSync || !state.auth?.isAuthenticated) return;
  if (syncTimer) clearTimeout(syncTimer);
  syncTimer = setTimeout(() => {
    flushBackendSync(false);
  }, 100);
}

if (typeof window !== 'undefined') {
  window.addEventListener('beforeunload', () => {
    if (syncTimer) flushBackendSync(true);
  });
}

export function getState() {
  return state;
}

export function applyBackendState(serverState, targetRoute = null) {
  if (!serverState || typeof serverState !== 'object') return;
  suppressBackendSync = true;
  state = mergeServerState(serverState, targetRoute || state.route);
  suppressBackendSync = false;
  notifyListeners();
}

export function clearSessionState(targetRoute = 'login') {
  if (syncTimer) {
    clearTimeout(syncTimer);
    syncTimer = null;
  }
  suppressBackendSync = true;
  state = {
    ...createEmptyState(),
    language: state.language || 'en',
    route: targetRoute,
  };
  suppressBackendSync = false;
  notifyListeners();
}

export async function hydrateFromBackend() {
  try {
    const res = await apiFetchState();
    if (res && res.isAuthenticated && res.state) {
      applyBackendState(res.state, state.route);
    } else {
      const authRoute = state.route === 'signup' ? 'signup' : 'login';
      clearSessionState(authRoute);
    }
  } catch {
    // Keep server-rendered PHP bootstrap state if fetch fails
  }
}

export function setState(updater, options = {}) {
  const { sync = true } = options;
  const next = typeof updater === 'function' ? updater(state) : { ...state, ...updater };
  state = next;
  if (sync) {
    scheduleBackendSync();
  }
  notifyListeners();
}

export function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function resetDemoData() {
  const currentLang = state.language || 'en';
  apiResetDemoData(currentLang)
    .then((res) => {
      if (res?.state) {
        applyBackendState(res.state, state.route);
      }
    })
    .catch(() => {});
}
