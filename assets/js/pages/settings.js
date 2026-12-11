import { t } from '../i18n.js';
import { icon } from '../icons.js';
import { getState, setState, resetDemoData } from '../store.js';
import { getBasePath } from '../api.js';
import {
  escapeHtml,
  renderStatus,
  openConfirmDialog,
  showToast,
} from '../components.js';

export function renderSettings(container) {
  const state = getState();
  const lang = state.language;
  const aiInsights = state.records.filter((r) => r.category === 'ai' || r.source.startsWith('ai_'));

  container.innerHTML = `
    <div class="page-header">
      <div>
        <h2 class="page-title">${escapeHtml(t(lang, 'settings.title'))}</h2>
        <p class="page-subtitle">${escapeHtml(t(lang, 'settings.subtitle'))}</p>
      </div>
    </div>

    <div class="grid-2col-equal">
      <section class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">${escapeHtml(t(lang, 'settings.profileTitle'))}</h3>
            <p class="card-sub">${escapeHtml(t(lang, 'settings.profileSub'))}</p>
          </div>
        </div>

        <form id="settings-profile-form" class="form-grid">
          <div class="field">
            <label class="field-label" for="set-name">${escapeHtml(t(lang, 'settings.displayName'))}</label>
            <input class="input" id="set-name" type="text" placeholder="Full name" value="${escapeHtml(state.profile.displayName)}" required />
          </div>

          <div class="form-row-2">
            <div class="field">
              <label class="field-label" for="set-phone">${escapeHtml(t(lang, 'settings.phone'))}</label>
              <input class="input mono" id="set-phone" type="tel" placeholder="01518749114" value="${escapeHtml(state.profile.phone || '')}" />
            </div>
            <div class="field">
              <label class="field-label" for="set-email">${escapeHtml(t(lang, 'settings.email'))}</label>
              <input class="input" id="set-email" type="email" placeholder="you@example.com" value="${escapeHtml(state.profile.email || '')}" />
            </div>
          </div>

          <div class="form-row-2">
            <div class="field">
              <label class="field-label" for="set-age">${escapeHtml(t(lang, 'settings.age'))}</label>
              <input class="input num" id="set-age" type="number" min="1" max="120" placeholder="26" value="${escapeHtml(state.profile.age)}" />
            </div>
            <div class="field">
              <label class="field-label" for="set-blood">${escapeHtml(t(lang, 'settings.bloodGroup'))}</label>
              <input class="input" id="set-blood" type="text" placeholder="B+" value="${escapeHtml(state.profile.bloodGroup)}" />
            </div>
          </div>

          <div class="field">
            <label class="field-label" for="set-sex">${escapeHtml(t(lang, 'settings.sex'))}</label>
            <select class="select" id="set-sex">
              <option value="male" ${state.profile.sex === 'male' ? 'selected' : ''}>${escapeHtml(t(lang, 'settings.male'))}</option>
              <option value="female" ${state.profile.sex === 'female' ? 'selected' : ''}>${escapeHtml(t(lang, 'settings.female'))}</option>
            </select>
          </div>

          <div class="form-row-2">
            <div class="field">
              <label class="field-label" for="set-em-name">${escapeHtml(t(lang, 'settings.emergencyContact'))}</label>
              <input class="input" id="set-em-name" type="text" placeholder="Contact name" value="${escapeHtml(state.profile.emergencyContactName)}" />
            </div>
            <div class="field">
              <label class="field-label" for="set-em-phone">${escapeHtml(t(lang, 'settings.emergencyPhone'))}</label>
              <input class="input mono" id="set-em-phone" type="text" placeholder="01518749114" value="${escapeHtml(state.profile.emergencyContactPhone)}" />
            </div>
          </div>

          <div style="display: flex; justify-content: flex-end;">
            <button type="submit" class="btn btn-primary">${escapeHtml(t(lang, 'common.save'))}</button>
          </div>
        </form>
      </section>

      <section class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">${escapeHtml(t(lang, 'settings.languageTitle'))} & ${escapeHtml(t(lang, 'settings.notifTitle'))}</h3>
            <p class="card-sub">Switch interface language and clinical reminder controls.</p>
          </div>
        </div>

        <div class="form-grid">
          <div>
            <div class="field-label" style="margin-bottom: 8px;">${escapeHtml(t(lang, 'settings.languageTitle'))}</div>
            <div class="segmented" role="group" aria-label="Interface language">
              <button type="button" class="segmented-btn ${lang === 'en' ? 'is-active' : ''}" data-set-lang="en">English</button>
              <button type="button" class="segmented-btn ${lang === 'bn' ? 'is-active' : ''}" data-set-lang="bn">বাংলা (Bengali)</button>
            </div>
          </div>

          <hr class="card-divider" style="margin: 6px 0;" />

          <label class="checkbox-row">
            <input type="checkbox" id="set-dose-rem" ${state.settings.doseReminders ? 'checked' : ''} />
            <span>Medication dose reminders</span>
          </label>

          <label class="checkbox-row">
            <input type="checkbox" id="set-safety-alerts" ${state.settings.safetyAlerts ? 'checked' : ''} />
            <span>Elevated reading & interaction safety alerts</span>
          </label>

          <hr class="card-divider" style="margin: 6px 0;" />

          <div>
            <div class="field-label" style="margin-bottom: 6px;">${escapeHtml(t(lang, 'settings.wearableTitle'))}</div>
            <label class="checkbox-row">
              <input type="checkbox" id="set-wearable" ${state.settings.wearableConnected ? 'checked' : ''} />
              <span>${escapeHtml(state.settings.wearableDeviceName)}</span>
            </label>
            <div class="meta-inline" style="margin-top: 4px; padding-left: 28px;">
              <span>Last synthetic sync: ${escapeHtml(state.settings.wearableLastSync)}</span>
            </div>
          </div>
        </div>
      </section>
    </div>

    <div class="grid-2col-equal">
      <section class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">${escapeHtml(t(lang, 'settings.memoryTitle'))}</h3>
            <p class="card-sub">AI-derived observations never become confirmed history without your approval.</p>
          </div>
        </div>

        ${
          aiInsights.length === 0
            ? `<p style="color: var(--text-secondary); font-size: 14px;">No AI-derived insights stored.</p>`
            : `<div class="list-clean">
              ${aiInsights
                .map(
                  (item) => `
                <div class="list-row">
                  <div style="min-width: 0;">
                    <div style="font-weight: 600; font-size: 14px;">${escapeHtml(item.title)}</div>
                    <div style="margin-top: 4px;">
                      ${
                        item.source === 'ai_unconfirmed'
                          ? renderStatus('warning', t(lang, 'records.sourceAiUnconfirmed'))
                          : renderStatus('stable', t(lang, 'records.sourceAiConfirmed'))
                      }
                    </div>
                  </div>
                  <div style="display: flex; gap: 8px; flex-shrink: 0;">
                    ${
                      item.source === 'ai_unconfirmed'
                        ? `<button type="button" class="btn btn-sm btn-teal" data-mem-confirm="${escapeHtml(item.id)}">Confirm</button>`
                        : ''
                    }
                    <button type="button" class="btn btn-sm btn-secondary" data-mem-del="${escapeHtml(item.id)}">${escapeHtml(t(lang, 'common.delete'))}</button>
                  </div>
                </div>
              `
                )
                .join('')}
            </div>`
        }
      </section>

      <section class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">${escapeHtml(t(lang, 'settings.privacyTitle'))}</h3>
            <p class="card-sub">Manage identifier redaction, portable data export, and demonstration state.</p>
          </div>
        </div>

        <div class="form-grid">
          <label class="checkbox-row">
            <input type="checkbox" id="set-pii-redaction" ${state.settings.piiRedactionEnabled ? 'checked' : ''} />
            <span>Automatically redact names, phone numbers, emails, and IDs before AI Companion requests</span>
          </label>

          <hr class="card-divider" style="margin: 6px 0;" />

          <div style="display: flex; gap: 10px; flex-wrap: wrap;">
            <button type="button" class="btn btn-secondary" id="set-export-btn">
              ${icon('download', 16)}
              <span>${escapeHtml(t(lang, 'settings.exportBtn'))}</span>
            </button>
            <button type="button" class="btn btn-danger" id="set-reset-btn">
              ${icon('trash', 16)}
              <span>${escapeHtml(t(lang, 'settings.resetBtn'))}</span>
            </button>
          </div>
        </div>
      </section>
    </div>
  `;

  container.querySelector('#settings-profile-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const displayName = document.getElementById('set-name').value.trim();
    if (!displayName) return;
    const parts = displayName.split(/\s+/);
    const initials = parts
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() || '')
      .join('') || 'PT';
    const shortName = parts.length > 1 ? `${parts[0]} ${parts[1][0].toUpperCase()}.` : parts[0];

    setState((prev) => ({
      ...prev,
      isSyntheticDemo: false,
      profile: {
        ...prev.profile,
        displayName,
        initials,
        shortName,
        phone: document.getElementById('set-phone').value.trim(),
        email: document.getElementById('set-email').value.trim(),
        age: Number(document.getElementById('set-age').value) || prev.profile.age,
        sex: document.getElementById('set-sex')?.value || prev.profile.sex,
        bloodGroup: document.getElementById('set-blood').value.trim() || prev.profile.bloodGroup,
        emergencyContactName: document.getElementById('set-em-name').value.trim(),
        emergencyContactPhone: document.getElementById('set-em-phone').value.trim(),
      },
    }));
    showToast(t(getState().language, 'settings.profileSaved'));
  });

  container.querySelectorAll('[data-set-lang]').forEach((btn) => {
    btn.addEventListener('click', () => {
      setState((prev) => ({ ...prev, language: btn.dataset.setLang }));
    });
  });

  container.querySelector('#set-dose-rem')?.addEventListener('change', (e) => {
    setState((prev) => ({ ...prev, settings: { ...prev.settings, doseReminders: e.target.checked } }));
  });
  container.querySelector('#set-safety-alerts')?.addEventListener('change', (e) => {
    setState((prev) => ({ ...prev, settings: { ...prev.settings, safetyAlerts: e.target.checked } }));
  });
  container.querySelector('#set-wearable')?.addEventListener('change', (e) => {
    setState((prev) => ({ ...prev, settings: { ...prev.settings, wearableConnected: e.target.checked } }));
  });
  container.querySelector('#set-pii-redaction')?.addEventListener('change', (e) => {
    setState((prev) => ({ ...prev, settings: { ...prev.settings, piiRedactionEnabled: e.target.checked } }));
    showToast(e.target.checked ? 'PII redaction enabled.' : 'PII redaction paused.');
  });

  container.querySelectorAll('[data-mem-confirm]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.memConfirm;
      setState((prev) => ({
        ...prev,
        records: prev.records.map((r) => (r.id === id ? { ...r, source: 'ai_confirmed', confirmed: true } : r)),
      }));
      showToast('Insight confirmed.');
    });
  });

  container.querySelectorAll('[data-mem-del]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.memDel;
      setState((prev) => ({
        ...prev,
        records: prev.records.filter((r) => r.id !== id),
      }));
      showToast('Insight removed.');
    });
  });

  container.querySelector('#set-export-btn')?.addEventListener('click', () => {
    window.location.href = `${getBasePath()}/api/export`;
    showToast('Health records exported as JSON.');
  });

  container.querySelector('#set-reset-btn')?.addEventListener('click', () => {
    openConfirmDialog({
      title: t(lang, 'settings.resetBtn'),
      message: 'Restore the initial synthetic demonstration profile, readings, medications, and chat history?',
      confirmLabel: t(lang, 'common.confirm'),
      cancelLabel: t(lang, 'common.cancel'),
      destructive: true,
      onConfirm: () => {
        resetDemoData();
        showToast('Demonstration data restored.');
      },
    });
  });
}
