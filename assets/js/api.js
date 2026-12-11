/**
 * CareSync AI - PHP Backend REST API Client (Clean URLs)
 */

export function getBasePath() {
  const bp = window.__CARESYNC_BOOTSTRAP__?.basePath;
  if (typeof bp === 'string') return bp.replace(/\/+$/, '');
  return '';
}

export function getSiteUrl() {
  const su = window.__CARESYNC_BOOTSTRAP__?.siteUrl;
  if (typeof su === 'string' && su) return su.replace(/\/+$/, '');
  return `${window.location.origin}${getBasePath()}`;
}

function apiUrl(endpoint) {
  return `${getSiteUrl()}/api/${endpoint}`;
}

async function request(endpoint, options = {}) {
  const res = await fetch(apiUrl(endpoint), {
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
  });

  const text = await res.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    throw new Error('Unexpected server response.');
  }

  if (!res.ok || !json?.ok) {
    const err = new Error(json?.error || `Request failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return json.data;
}

export function apiFetchState() {
  return request('state', { method: 'GET' });
}

export function apiSaveState(stateSnapshot, useKeepalive = false) {
  if (useKeepalive) {
    return fetch(apiUrl('state'), {
      method: 'PUT',
      credentials: 'same-origin',
      keepalive: true,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(stateSnapshot),
    });
  }
  return request('state', {
    method: 'PUT',
    body: JSON.stringify(stateSnapshot),
  });
}

export function apiResetDemoData(language = 'en') {
  return request('state?action=reset', {
    method: 'POST',
    body: JSON.stringify({ language }),
  });
}

export function apiLogin(identifier, password) {
  return request('auth?action=login', {
    method: 'POST',
    body: JSON.stringify({ identifier, password }),
  });
}

export function apiSignup(payload) {
  return request('auth?action=signup', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function apiLogout() {
  return request('auth?action=logout', {
    method: 'POST',
    body: JSON.stringify({}),
  });
}
