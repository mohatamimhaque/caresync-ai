import { t } from './i18n.js';
import { icon } from './icons.js';
import { getState, setState, subscribe, resetDemoData, clearSessionState } from './store.js';
import { apiLogout, getBasePath } from './api.js';
import { escapeHtml, announce, openModal, closeModal, openConfirmDialog, showToast } from './components.js';
import { renderDashboard } from './pages/dashboard.js';
import { renderChat, resetChatState } from './pages/chat.js';
import { renderRecords, resetRecordsState } from './pages/records.js';
import { renderMedications, resetMedicationsState } from './pages/medications.js';
import { renderScanner, resetScannerState } from './pages/scanner.js';
import { renderDigitalTwin } from './pages/digitalTwin.js';
import { renderSettings } from './pages/settings.js';
import { renderAuth } from './pages/auth.js';

const AUTH_ROUTES = ['login', 'signup'];

const NAV_ROUTES = [
  { id: 'dashboard', key: 'nav.dashboard', iconName: 'dashboard' },
  { id: 'chat', key: 'nav.chat', iconName: 'chat' },
  { id: 'records', key: 'nav.records', iconName: 'records' },
  { id: 'medications', key: 'nav.medications', iconName: 'medications' },
  { id: 'scanner', key: 'nav.scanner', iconName: 'scanner' },
  { id: 'digital-twin', key: 'nav.digitalTwin', iconName: 'digital-twin' },
  { id: 'settings', key: 'nav.settings', iconName: 'settings' },
];

function getRouteFromLocation() {
  const basePath = getBasePath();
  let path = window.location.pathname || '/';
  if (basePath && path.startsWith(basePath)) {
    path = path.slice(basePath.length);
  }
  const slug = path.replace(/^\/+|\/+$/g, '');
  if (!slug && window.location.hash) {
    return getValidRoute(window.location.hash);
  }
  return getValidRoute(slug || (getState().auth?.isAuthenticated ? 'dashboard' : 'login'));
}

function getValidRoute(raw) {
  const cleaned = String(raw || '').replace(/^[#/]+/, '').replace(/\/+$/, '');
  if (AUTH_ROUTES.includes(cleaned)) return cleaned;
  return NAV_ROUTES.some((r) => r.id === cleaned) ? cleaned : 'dashboard';
}

export function navigate(routeId, replace = false) {
  const state = getState();
  const isAuthed = Boolean(state.auth?.isAuthenticated);
  let valid = getValidRoute(routeId);

  if (!isAuthed && !AUTH_ROUTES.includes(valid)) {
    valid = 'login';
  } else if (isAuthed && AUTH_ROUTES.includes(valid)) {
    valid = 'dashboard';
  }

  const targetUrl = `${getBasePath()}/${valid}`;
  if (window.location.pathname !== targetUrl || window.location.hash) {
    if (replace) {
      window.history.replaceState({ route: valid }, '', targetUrl);
    } else {
      window.history.pushState({ route: valid }, '', targetUrl);
    }
  }

  closeMobileDrawer();
  closePopovers();
  setState((prev) => ({ ...prev, route: valid }), { sync: false });
  const routeObj = NAV_ROUTES.find((r) => r.id === valid);
  if (routeObj) {
    announce(`Navigated to ${t(getState().language, routeObj.key)}`);
  }
}

function closeMobileDrawer() {
  const shell = document.getElementById('app-shell');
  const backdrop = document.getElementById('sidebar-backdrop');
  const mobileBtn = document.getElementById('mobile-menu-btn');
  shell?.classList.remove('is-mobile-menu-open');
  if (backdrop) backdrop.hidden = true;
  mobileBtn?.setAttribute('aria-expanded', 'false');
}

function openMobileDrawer() {
  const shell = document.getElementById('app-shell');
  const backdrop = document.getElementById('sidebar-backdrop');
  const mobileBtn = document.getElementById('mobile-menu-btn');
  shell?.classList.add('is-mobile-menu-open');
  if (backdrop) backdrop.hidden = false;
  mobileBtn?.setAttribute('aria-expanded', 'true');
  document.getElementById('sidebar-close-mobile')?.focus();
}

function closePopovers() {
  const notifPop = document.getElementById('notifications-popover');
  const profPop = document.getElementById('profile-popover');
  const notifBtn = document.getElementById('notifications-btn');
  const profBtn = document.getElementById('profile-btn');
  if (notifPop) notifPop.hidden = true;
  if (profPop) profPop.hidden = true;
  notifBtn?.setAttribute('aria-expanded', 'false');
  profBtn?.setAttribute('aria-expanded', 'false');
}

function renderShell(state) {
  const lang = state.language;
  document.documentElement.lang = lang === 'bn' ? 'bn' : 'en';

  const shell = document.getElementById('app-shell');
  const isAuthView = AUTH_ROUTES.includes(state.route) || state.auth?.isAuthenticated === false;
  shell?.classList.toggle('is-sidebar-collapsed', Boolean(state.sidebarCollapsed));
  shell?.classList.toggle('is-auth-mode', isAuthView);

  // Collapse button icon
  const collapseBtn = document.getElementById('sidebar-collapse-btn');
  if (collapseBtn) {
    collapseBtn.innerHTML = icon(state.sidebarCollapsed ? 'chevron-right' : 'chevron-left', 17);
    collapseBtn.setAttribute('aria-expanded', String(!state.sidebarCollapsed));
    collapseBtn.setAttribute('aria-label', state.sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar');
  }

  // Mobile buttons
  const mobileMenuBtn = document.getElementById('mobile-menu-btn');
  if (mobileMenuBtn) mobileMenuBtn.innerHTML = icon('menu', 20);
  const mobileCloseBtn = document.getElementById('sidebar-close-mobile');
  if (mobileCloseBtn) mobileCloseBtn.innerHTML = icon('x', 18);

  // Sidebar navigation
  const navContainer = document.getElementById('sidebar-nav');
  if (navContainer) {
    const basePath = getBasePath();
    navContainer.innerHTML = NAV_ROUTES.map((item) => {
      const active = state.route === item.id;
      const label = t(lang, item.key);
      return `
        <a
          href="${escapeHtml(`${basePath}/${item.id}`)}"
          class="nav-item ${active ? 'is-active' : ''}"
          data-route="${escapeHtml(item.id)}"
          ${active ? 'aria-current="page"' : ''}
          title="${escapeHtml(label)}"
        >
          <span class="nav-icon">${icon(item.iconName, 18)}</span>
          <span class="nav-label">${escapeHtml(label)}</span>
          ${active ? '<span class="glow-dot-primary" aria-hidden="true"></span>' : ''}
        </a>
      `;
    }).join('');

    navContainer.querySelectorAll('[data-route]').forEach((el) => {
      el.addEventListener('click', (e) => {
        e.preventDefault();
        navigate(el.dataset.route);
      });
    });
  }

  // Sidebar privacy note
  const privTitle = document.querySelector('[data-i18n="nav.privacyHeading"]');
  const privSub = document.querySelector('[data-i18n="nav.privacySub"]');
  if (privTitle) privTitle.textContent = t(lang, 'nav.privacyHeading');
  if (privSub) privSub.textContent = t(lang, 'nav.privacySub');

  // Header page title (never expose sensitive patient details in page title)
  const routeObj = NAV_ROUTES.find((r) => r.id === state.route);
  const pageLabel = routeObj
    ? t(lang, routeObj.key)
    : state.route === 'signup'
      ? t(lang, 'auth.signupTab')
      : t(lang, 'auth.loginTab');
  const headerTitle = document.getElementById('header-page-title');
  if (headerTitle) headerTitle.textContent = pageLabel;
  document.title = `${pageLabel} | CareSync AI`;

  // Language switcher buttons
  document.querySelectorAll('.lang-btn').forEach((btn) => {
    btn.classList.toggle('is-active', btn.dataset.lang === lang);
  });

  // Notifications
  const notifIcon = document.getElementById('notifications-icon');
  if (notifIcon) notifIcon.innerHTML = icon('bell', 18);

  const unreadCount = state.notifications.filter((n) => !n.read).length;
  const countBadge = document.getElementById('notifications-count');
  if (countBadge) {
    countBadge.textContent = String(unreadCount);
    countBadge.hidden = unreadCount === 0;
  }

  const notifPop = document.getElementById('notifications-popover');
  if (notifPop) {
    notifPop.innerHTML = `
      <div class="popover-header">
        <span class="popover-title">${escapeHtml(t(lang, 'nav.notifications'))}</span>
        ${
          unreadCount > 0
            ? `<button type="button" class="btn-ghost btn-sm" id="mark-all-read-btn">${escapeHtml(t(lang, 'nav.markAllRead'))}</button>`
            : ''
        }
      </div>
      <div class="popover-list">
        ${
          state.notifications.length === 0
            ? `<p style="font-size: 13.5px; color: var(--text-secondary);">${escapeHtml(t(lang, 'nav.noNotifications'))}</p>`
            : state.notifications
                .map(
                  (n) => `
              <div class="popover-item">
                <div style="font-size: 13.5px; font-weight: ${n.read ? '500' : '700'};">${escapeHtml(n.title)}</div>
                <div style="font-size: 12.5px; color: var(--text-secondary);">${escapeHtml(n.body)}</div>
                <div class="meta-inline mono">${escapeHtml(n.timestamp)}</div>
              </div>
            `
                )
                .join('')
        }
      </div>
    `;
    notifPop.querySelector('#mark-all-read-btn')?.addEventListener('click', () => {
      setState((prev) => ({
        ...prev,
        notifications: prev.notifications.map((n) => ({ ...n, read: true })),
      }));
    });
  }

  // Profile trigger & menu
  const avatarEl = document.getElementById('profile-avatar');
  const shortEl = document.getElementById('profile-name-short');
  if (avatarEl) avatarEl.textContent = state.profile.initials;
  if (shortEl) shortEl.textContent = state.profile.shortName;

  const profPop = document.getElementById('profile-popover');
  if (profPop) {
    profPop.innerHTML = `
      <div class="popover-header">
        <div>
          <div class="popover-title">${escapeHtml(state.profile.displayName)}</div>
          <div style="font-size: 12px; color: var(--text-secondary);">${escapeHtml(state.profile.email || (state.isSyntheticDemo ? 'Demo profile' : 'Local profile'))}</div>
          ${state.profile.phone ? `<div class="mono" style="font-size: 11.5px; color: var(--text-muted); margin-top: 2px;">${escapeHtml(state.profile.phone)} · ${escapeHtml(state.profile.bloodGroup || '')}</div>` : ''}
        </div>
      </div>
      <div style="display: flex; flex-direction: column; gap: 6px;">
        <button type="button" class="btn btn-sm btn-secondary" id="pop-go-settings" style="justify-content: flex-start;">
          ${icon('settings', 15)}
          <span>${escapeHtml(t(lang, 'nav.viewProfile'))}</span>
        </button>
        <button type="button" class="btn btn-sm btn-secondary" id="pop-help-scope" style="justify-content: flex-start;">
          ${icon('info', 15)}
          <span>${escapeHtml(t(lang, 'nav.helpScope'))}</span>
        </button>
        <button type="button" class="btn btn-sm btn-secondary" id="pop-sign-out" style="justify-content: flex-start;">
          ${icon('external', 15)}
          <span>${escapeHtml(t(lang, 'nav.signOut'))}</span>
        </button>
        <button type="button" class="btn btn-sm btn-ghost" id="pop-reset-demo" style="justify-content: flex-start; color: var(--danger);">
          ${icon('trash', 15)}
          <span>${escapeHtml(t(lang, 'nav.resetDemo'))}</span>
        </button>
      </div>
    `;
    profPop.querySelector('#pop-go-settings')?.addEventListener('click', () => navigate('settings'));
    profPop.querySelector('#pop-sign-out')?.addEventListener('click', async () => {
      closePopovers();
      try {
        await apiLogout();
      } catch {
        // Proceed with local sign-out
      }
      resetChatState();
      resetRecordsState();
      resetMedicationsState();
      resetScannerState();
      clearSessionState('login');
      showToast(t(lang, 'auth.signedOutToast'));
      navigate('login', true);
    });
    profPop.querySelector('#pop-help-scope')?.addEventListener('click', () => {
      closePopovers();
      openModal({
        title: 'CareSync AI: Help & Clinical Scope',
        bodyHtml: `
          <div style="display: flex; flex-direction: column; gap: 12px; font-size: 14px; line-height: 1.55; color: var(--text-secondary);">
            <p><strong style="color: var(--text-primary);">Educational Support Only:</strong> CareSync AI helps organize health readings, medication schedules, and prescription extractions. It does not diagnose conditions or replace licensed medical care.</p>
            <p><strong style="color: var(--text-primary);">Privacy Redaction:</strong> Personal identifiers (names, phone numbers, emails, IDs) are stripped prior to AI Companion requests and auditable via the Privacy Inspector.</p>
            <p><strong style="color: var(--text-primary);">Emergency Guidance:</strong> If you experience chest pain, shortness of breath, sudden weakness, or slurred speech, contact emergency medical services immediately.</p>
          </div>
        `,
        footerHtml: `<button type="button" class="btn btn-primary" id="help-close-btn">${escapeHtml(t(lang, 'common.close'))}</button>`,
        onMount: () => {
          document.getElementById('help-close-btn')?.addEventListener('click', closeModal);
        },
      });
    });
    profPop.querySelector('#pop-reset-demo')?.addEventListener('click', () => {
      closePopovers();
      openConfirmDialog({
        title: t(lang, 'nav.resetDemo'),
        message: 'Restore the initial synthetic demonstration data?',
        destructive: true,
        onConfirm: () => {
          resetDemoData();
          showToast('Demonstration data restored.');
        },
      });
    });
  }

  // Global persistent emergency banner (only shown when emergency reading/state is active)
  const emergencyEl = document.getElementById('global-emergency-banner');
  if (emergencyEl) {
    if (state.emergencyAlert) {
      emergencyEl.hidden = false;
      emergencyEl.innerHTML = `
        <div style="display: flex; align-items: center; gap: 10px;">
          ${icon('alert-circle', 20)}
          <div>
            <strong>${escapeHtml(state.emergencyAlert.title)}:</strong>
            <span>${escapeHtml(state.emergencyAlert.body)}</span>
          </div>
        </div>
        <button type="button" class="btn btn-sm btn-secondary" id="dismiss-emergency-btn">Acknowledge</button>
      `;
      emergencyEl.querySelector('#dismiss-emergency-btn')?.addEventListener('click', () => {
        setState((prev) => ({ ...prev, emergencyAlert: null }));
      });
    } else {
      emergencyEl.hidden = true;
      emergencyEl.innerHTML = '';
    }
  }
}

function renderActivePage(state) {
  const main = document.getElementById('main-content');
  if (!main) return;

  if (state.route === 'login' || state.route === 'signup' || state.auth?.isAuthenticated === false) {
    renderAuth(main, state.route === 'signup' ? 'signup' : 'login', navigate);
    return;
  }

  switch (state.route) {
    case 'chat':
      renderChat(main);
      break;
    case 'records':
      renderRecords(main);
      break;
    case 'medications':
      renderMedications(main);
      break;
    case 'scanner':
      renderScanner(main, navigate);
      break;
    case 'digital-twin':
      renderDigitalTwin(main);
      break;
    case 'settings':
      renderSettings(main);
      break;
    case 'dashboard':
    default:
      renderDashboard(main, navigate);
      break;
  }
}

function init() {
  const initialRoute = getRouteFromLocation();
  const isAuthed = Boolean(getState().auth?.isAuthenticated);
  const resolvedRoute = !isAuthed
    ? (AUTH_ROUTES.includes(initialRoute) ? initialRoute : 'login')
    : (AUTH_ROUTES.includes(initialRoute) ? 'dashboard' : initialRoute);

  const cleanInitialUrl = `${getBasePath()}/${resolvedRoute}`;
  if (window.location.pathname !== cleanInitialUrl || window.location.hash) {
    window.history.replaceState({ route: resolvedRoute }, '', cleanInitialUrl);
  }
  if (getState().route !== resolvedRoute) {
    setState((prev) => ({ ...prev, route: resolvedRoute }), { sync: false });
  }

  const renderAll = (state) => {
    renderShell(state);
    renderActivePage(state);
  };

  subscribe(renderAll);
  // Theme toggle (dark-first default)
  const syncThemeUi = (isDark) => {
    document.documentElement.classList.toggle('dark', isDark);
    const themeIcon = document.getElementById('theme-toggle-icon');
    if (themeIcon) themeIcon.textContent = isDark ? 'light_mode' : 'dark_mode';
  };
  const savedTheme = localStorage.getItem('caresync_theme');
  syncThemeUi(savedTheme ? savedTheme === 'dark' : true);

  document.getElementById('theme-toggle-btn')?.addEventListener('click', () => {
    const nextDark = !document.documentElement.classList.contains('dark');
    localStorage.setItem('caresync_theme', nextDark ? 'dark' : 'light');
    syncThemeUi(nextDark);
  });

  renderAll(getState());

  document.querySelector('.brand-lockup')?.addEventListener('click', (e) => {
    e.preventDefault();
    navigate('dashboard');
  });

  window.addEventListener('popstate', () => {
    const target = getRouteFromLocation();
    const authed = Boolean(getState().auth?.isAuthenticated);
    const safeTarget = !authed
      ? (AUTH_ROUTES.includes(target) ? target : 'login')
      : (AUTH_ROUTES.includes(target) ? 'dashboard' : target);
    if (getState().route !== safeTarget) {
      setState((prev) => ({ ...prev, route: safeTarget }), { sync: false });
    }
  });

  document.getElementById('sidebar-collapse-btn')?.addEventListener('click', () => {
    setState((prev) => ({ ...prev, sidebarCollapsed: !prev.sidebarCollapsed }));
  });

  document.getElementById('mobile-menu-btn')?.addEventListener('click', openMobileDrawer);
  document.getElementById('sidebar-close-mobile')?.addEventListener('click', closeMobileDrawer);
  document.getElementById('sidebar-backdrop')?.addEventListener('click', closeMobileDrawer);

  document.querySelectorAll('.lang-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      setState((prev) => ({ ...prev, language: btn.dataset.lang }));
    });
  });

  document.getElementById('notifications-btn')?.addEventListener('click', (e) => {
    e.stopPropagation();
    const pop = document.getElementById('notifications-popover');
    const profPop = document.getElementById('profile-popover');
    const isHidden = pop.hidden;
    closePopovers();
    if (profPop) profPop.hidden = true;
    pop.hidden = !isHidden;
    e.currentTarget.setAttribute('aria-expanded', String(!pop.hidden));
  });

  document.getElementById('profile-btn')?.addEventListener('click', (e) => {
    e.stopPropagation();
    const pop = document.getElementById('profile-popover');
    const isHidden = pop.hidden;
    closePopovers();
    pop.hidden = !isHidden;
    e.currentTarget.setAttribute('aria-expanded', String(!pop.hidden));
  });

  document.addEventListener('click', (e) => {
    const target = e.target;
    if (!target.closest?.('.header-popover-anchor')) {
      closePopovers();
    }
  });

  document.getElementById('modal-root')?.addEventListener('click', (e) => {
    if (e.target.id === 'modal-root') {
      closeModal();
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeModal();
      closePopovers();
      closeMobileDrawer();
    }
  });
}

document.addEventListener('DOMContentLoaded', init);
