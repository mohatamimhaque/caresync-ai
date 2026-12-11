import { t } from '../i18n.js';
import { icon } from '../icons.js';
import { getState, applyBackendState } from '../store.js';
import { escapeHtml, showToast } from '../components.js';
import { apiLogin, apiSignup, getBasePath } from '../api.js';

function computeNameParts(displayName) {
  const parts = displayName.trim().split(/\s+/).filter(Boolean);
  const initials =
    parts
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() || '')
      .join('') || 'M';
  const shortName = parts.length > 1 ? `${parts[0]} ${parts[1][0].toUpperCase()}.` : parts[0] || 'Mohatamim';
  return { initials, shortName };
}

export function renderAuth(container, mode, navigate) {
  const state = getState();
  const lang = state.language;
  const isSignup = mode === 'signup';

  container.innerHTML = `
    <div class="auth-shell">
      <div class="auth-card card glass-card-hero">
        <div class="auth-brand">
          <span class="brand-logo-box">
            <img
              src="${escapeHtml(`${getBasePath()}/assets/images/caresync-logo.svg`)}"
              alt="CareSync AI logo"
              class="brand-logo-img"
              width="24"
              height="24"
            />
          </span>
          <div>
            <div class="auth-brand-name">CareSync AI</div>
            <div class="auth-brand-tag">${escapeHtml(t(lang, 'auth.brandTag'))}</div>
          </div>
        </div>

        <div class="auth-tabs" role="tablist" aria-label="Authentication mode">
          <button
            type="button"
            role="tab"
            aria-selected="${!isSignup}"
            class="auth-tab ${!isSignup ? 'is-active' : ''}"
            data-auth-tab="login"
          >
            ${escapeHtml(t(lang, 'auth.loginTab'))}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected="${isSignup}"
            class="auth-tab ${isSignup ? 'is-active' : ''}"
            data-auth-tab="signup"
          >
            ${escapeHtml(t(lang, 'auth.signupTab'))}
          </button>
        </div>

        <div class="auth-heading-block">
          <h2 class="auth-title">${escapeHtml(t(lang, isSignup ? 'auth.signupTitle' : 'auth.loginTitle'))}</h2>
          <p class="auth-sub">${escapeHtml(t(lang, isSignup ? 'auth.signupSub' : 'auth.loginSub'))}</p>
        </div>

        <div id="auth-error-box" class="alert-banner alert-banner-danger" role="alert" hidden></div>

        ${
          isSignup
            ? `
          <form id="auth-signup-form" class="form-grid" novalidate>
            <div class="field">
              <label class="field-label" for="auth-name">${escapeHtml(t(lang, 'auth.fullNameLabel'))}</label>
              <input class="input" id="auth-name" type="text" placeholder="Enter your full name" autocomplete="name" required />
            </div>

            <div class="form-row-2">
              <div class="field">
                <label class="field-label" for="auth-email">${escapeHtml(t(lang, 'auth.emailLabel'))}</label>
                <input class="input" id="auth-email" type="email" placeholder="you@example.com" autocomplete="email" required />
              </div>
              <div class="field">
                <label class="field-label" for="auth-phone">${escapeHtml(t(lang, 'auth.phoneLabel'))}</label>
                <input class="input mono" id="auth-phone" type="tel" placeholder="Phone number" autocomplete="tel" required />
              </div>
            </div>

            <div class="form-row-3">
              <div class="field">
                <label class="field-label" for="auth-age">${escapeHtml(t(lang, 'auth.ageLabel'))}</label>
                <input class="input num" id="auth-age" type="number" min="1" max="120" placeholder="Age" />
              </div>
              <div class="field">
                <label class="field-label" for="auth-sex">${escapeHtml(t(lang, 'auth.sexLabel'))}</label>
                <select class="select" id="auth-sex">
                  <option value="male">${escapeHtml(t(lang, 'settings.male'))}</option>
                  <option value="female">${escapeHtml(t(lang, 'settings.female'))}</option>
                </select>
              </div>
              <div class="field">
                <label class="field-label" for="auth-blood">${escapeHtml(t(lang, 'auth.bloodGroupLabel'))}</label>
                <input class="input" id="auth-blood" type="text" placeholder="e.g. B+" />
              </div>
            </div>

            <div class="form-row-2">
              <div class="field">
                <label class="field-label" for="auth-pass">${escapeHtml(t(lang, 'auth.passwordLabel'))}</label>
                <div class="password-wrap">
                  <input class="input" id="auth-pass" type="password" placeholder="••••••" autocomplete="new-password" required />
                  <button type="button" class="password-toggle" data-toggle-pass="auth-pass" aria-label="${escapeHtml(t(lang, 'auth.showPassword'))}">
                    <span class="material-symbols-outlined" aria-hidden="true">visibility</span>
                  </button>
                </div>
              </div>
              <div class="field">
                <label class="field-label" for="auth-pass-confirm">${escapeHtml(t(lang, 'auth.confirmPasswordLabel'))}</label>
                <div class="password-wrap">
                  <input class="input" id="auth-pass-confirm" type="password" placeholder="••••••" autocomplete="new-password" required />
                  <button type="button" class="password-toggle" data-toggle-pass="auth-pass-confirm" aria-label="${escapeHtml(t(lang, 'auth.showPassword'))}">
                    <span class="material-symbols-outlined" aria-hidden="true">visibility</span>
                  </button>
                </div>
              </div>
            </div>

            <button type="submit" class="btn btn-primary auth-submit-btn">
              ${escapeHtml(t(lang, 'auth.createAccountBtn'))}
            </button>
          </form>

          <p class="auth-switch-text">
            ${escapeHtml(t(lang, 'auth.hasAccount'))}
            <button type="button" class="auth-link-btn" data-auth-tab="login">${escapeHtml(t(lang, 'auth.goLogin'))}</button>
          </p>
        `
            : `
          <form id="auth-login-form" class="form-grid" novalidate>
            <div class="field">
              <label class="field-label" for="auth-identifier">${escapeHtml(t(lang, 'auth.identifierLabel'))}</label>
              <input
                class="input"
                id="auth-identifier"
                type="text"
                placeholder="Email or phone number"
                autocomplete="username"
                required
              />
            </div>

            <div class="field">
              <label class="field-label" for="auth-login-pass">${escapeHtml(t(lang, 'auth.passwordLabel'))}</label>
              <div class="password-wrap">
                <input
                  class="input"
                  id="auth-login-pass"
                  type="password"
                  placeholder="••••••"
                  autocomplete="current-password"
                  required
                />
                <button type="button" class="password-toggle" data-toggle-pass="auth-login-pass" aria-label="${escapeHtml(t(lang, 'auth.showPassword'))}">
                  <span class="material-symbols-outlined" aria-hidden="true">visibility</span>
                </button>
              </div>
            </div>

            <button type="submit" class="btn btn-primary auth-submit-btn">
              ${escapeHtml(t(lang, 'auth.signInBtn'))}
            </button>
          </form>

          <p class="auth-switch-text">
            ${escapeHtml(t(lang, 'auth.noAccount'))}
            <button type="button" class="auth-link-btn" data-auth-tab="signup">${escapeHtml(t(lang, 'auth.goSignup'))}</button>
          </p>
        `
        }

        <div class="auth-privacy-footer">
          ${icon('shield', 15)}
          <span>${escapeHtml(t(lang, 'auth.privacyNote'))}</span>
        </div>
      </div>
    </div>
  `;

  const showError = (msg) => {
    const box = container.querySelector('#auth-error-box');
    if (!box) return;
    box.textContent = msg;
    box.hidden = false;
  };

  container.querySelectorAll('[data-auth-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      navigate(btn.dataset.authTab);
    });
  });

  container.querySelectorAll('[data-toggle-pass]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const input = container.querySelector(`#${btn.dataset.togglePass}`);
      if (!input) return;
      const show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      const iconSpan = btn.querySelector('.material-symbols-outlined');
      if (iconSpan) iconSpan.textContent = show ? 'visibility_off' : 'visibility';
      btn.setAttribute('aria-label', t(lang, show ? 'auth.hidePassword' : 'auth.showPassword'));
    });
  });

  container.querySelector('#auth-login-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const idVal = container.querySelector('#auth-identifier')?.value.trim();
    const passVal = container.querySelector('#auth-login-pass')?.value || '';
    if (!idVal || !passVal) {
      showError(t(lang, 'auth.invalidCredentials'));
      return;
    }
    try {
      const res = await apiLogin(idVal, passVal);
      if (res?.state) {
        applyBackendState(res.state, 'dashboard');
      }
      showToast(t(lang, 'auth.signedInToast'));
      navigate('dashboard', true);
    } catch {
      showError(t(lang, 'auth.invalidCredentials'));
    }
  });

  container.querySelector('#auth-signup-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const displayName = container.querySelector('#auth-name')?.value.trim();
    const email = container.querySelector('#auth-email')?.value.trim();
    const phone = container.querySelector('#auth-phone')?.value.trim();
    const age = Number(container.querySelector('#auth-age')?.value) || 26;
    const sex = container.querySelector('#auth-sex')?.value || 'male';
    const bloodGroup = container.querySelector('#auth-blood')?.value.trim() || 'B+';
    const pass = container.querySelector('#auth-pass')?.value || '';
    const confirm = container.querySelector('#auth-pass-confirm')?.value || '';

    if (!displayName || !email || !phone) {
      showError(t(lang, 'auth.invalidCredentials'));
      return;
    }
    if (pass.length < 6) {
      showError(t(lang, 'auth.passwordShort'));
      return;
    }
    if (pass !== confirm) {
      showError(t(lang, 'auth.passwordMismatch'));
      return;
    }

    try {
      const res = await apiSignup({
        displayName,
        email,
        phone,
        age,
        sex,
        bloodGroup,
        password: pass,
      });
      if (res?.state) {
        applyBackendState(res.state, 'dashboard');
      }
      showToast(t(lang, 'auth.accountCreatedToast'));
      navigate('dashboard', true);
    } catch (err) {
      showError(err?.message || t(lang, 'auth.invalidCredentials'));
    }
  });
}
