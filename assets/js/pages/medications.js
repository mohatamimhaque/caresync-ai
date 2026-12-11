import { t } from '../i18n.js';
import { icon } from '../icons.js';
import { getState, setState } from '../store.js';
import { getBasePath } from '../api.js';
import {
  escapeHtml,
  renderStatus,
  renderAlertBanner,
  renderEmptyState,
  openModal,
  closeModal,
  showToast,
} from '../components.js';

let statusFilter = 'active';
let isCheckingInteractions = false;
let interactionReport = null;
let interactionError = null;

export function resetMedicationsState() {
  statusFilter = 'active';
  isCheckingInteractions = false;
  interactionReport = null;
  interactionError = null;
}

function openMedicationModal(existing = null) {
  const lang = getState().language;
  const isEdit = Boolean(existing);

  openModal({
    title: isEdit ? `Edit ${existing.name}` : t(lang, 'medications.addMed'),
    bodyHtml: `
      <form id="med-form" class="form-grid" novalidate>
        <div class="field">
          <label class="field-label" for="med-name">Medication name *</label>
          <input class="input" id="med-name" type="text" value="${escapeHtml(existing?.name || '')}" required />
        </div>
        <div class="form-row-2">
          <div class="field">
            <label class="field-label" for="med-dose">Recorded dosage *</label>
            <input class="input" id="med-dose" type="text" placeholder="e.g., 10 mg" value="${escapeHtml(existing?.dosage || '')}" required />
          </div>
          <div class="field">
            <label class="field-label" for="med-freq">Frequency *</label>
            <input class="input" id="med-freq" type="text" placeholder="e.g., Once daily" value="${escapeHtml(existing?.frequency || '')}" required />
          </div>
        </div>
        <div class="field">
          <label class="field-label" for="med-next">Next scheduled reminder</label>
          <input class="input" id="med-next" type="text" value="${escapeHtml(existing?.nextDose || 'Tomorrow · 08:00 AM')}" />
        </div>
        <div class="field">
          <label class="field-label" for="med-warn">Label warnings (from prescription or pharmacist)</label>
          <textarea class="textarea" id="med-warn">${escapeHtml(existing?.labelWarnings || '')}</textarea>
        </div>
        <div id="med-form-err" class="field-error" hidden></div>
      </form>
    `,
    footerHtml: `
      <button type="button" class="btn btn-secondary" id="med-cancel">${escapeHtml(t(lang, 'common.cancel'))}</button>
      <button type="submit" form="med-form" class="btn btn-primary">${escapeHtml(t(lang, 'common.save'))}</button>
    `,
    onMount: () => {
      document.getElementById('med-cancel')?.addEventListener('click', closeModal);
      document.getElementById('med-form')?.addEventListener('submit', (e) => {
        e.preventDefault();
        const name = document.getElementById('med-name').value.trim();
        const dosage = document.getElementById('med-dose').value.trim();
        const frequency = document.getElementById('med-freq').value.trim();
        const nextDose = document.getElementById('med-next').value.trim();
        const labelWarnings = document.getElementById('med-warn').value.trim();
        const errEl = document.getElementById('med-form-err');

        if (!name || !dosage || !frequency) {
          errEl.textContent = 'Medication name, dosage, and frequency are required.';
          errEl.hidden = false;
          return;
        }

        const stamp = new Date().toISOString().slice(0, 16).replace('T', ' ');
        setState((prev) => {
          if (isEdit) {
            return {
              ...prev,
              medications: prev.medications.map((m) =>
                m.id === existing.id
                  ? { ...m, name, dosage, frequency, nextDose, labelWarnings, lastUpdated: stamp }
                  : m
              ),
            };
          }
          return {
            ...prev,
            medications: [
              {
                id: `med-${Date.now()}`,
                name,
                dosage,
                frequency,
                nextDose: nextDose || 'As prescribed',
                active: true,
                patientConfirmed: true,
                adherencePct: 100,
                takenToday: false,
                lastUpdated: stamp,
                labelWarnings: labelWarnings || 'Follow your prescribing clinician and pharmacy label directions.',
                questions: ['Are there any foods, supplements, or timing precautions for this medication?'],
              },
              ...prev.medications,
            ],
          };
        });

        closeModal();
        showToast(isEdit ? 'Medication updated.' : 'Medication added.');
      });
    },
  });
}

async function runInteractionReview(container) {
  const state = getState();
  const activeMeds = state.medications.filter((m) => m.active);
  if (isCheckingInteractions) return;
  if (activeMeds.length === 0) {
    interactionReport = null;
    interactionError = null;
    showToast(
      state.language === 'bn'
        ? 'মিথস্ক্রিয়া যাচাই করতে অন্তত একটি সক্রিয় ওষুধ যোগ করুন।'
        : 'Add at least one active medication to check interactions.'
    );
    renderMedications(container);
    return;
  }

  isCheckingInteractions = true;
  interactionError = null;
  renderMedications(container);

  try {
    const res = await fetch(`${getBasePath()}/api/med-check`, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        medications: activeMeds.map((m) => `${m.name} ${m.dosage}`),
        language: state.language,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Verification unavailable.');
    }
    interactionReport = data;
  } catch (err) {
    interactionError = err instanceof Error ? err.message : 'Verification unavailable.';
  } finally {
    isCheckingInteractions = false;
    renderMedications(container);
  }
}

function renderInteractionCard(lang) {
  if (isCheckingInteractions) {
    return `
      <div class="card" style="margin-bottom: 20px;">
        <div class="card-title">${escapeHtml(t(lang, 'medications.checking'))}</div>
        <div class="skeleton-line" style="width: 72%; margin-top: 12px;"></div>
        <div class="skeleton-line" style="width: 55%; margin-top: 8px;"></div>
      </div>
    `;
  }

  if (interactionError) {
    return `
      <div style="margin-bottom: 20px;">
        ${renderAlertBanner({
          variant: 'warning',
          title: 'Verification unavailable',
          description: `${interactionError} ${t(lang, 'medications.safetyDisclaimer')}`,
        })}
      </div>
    `;
  }

  if (!interactionReport) return '';

  const stateMap = {
    no_finding: { variant: 'teal', label: 'No finding returned' },
    review_recommended: { variant: 'info', label: 'Information available; review recommended' },
    potential_interaction: { variant: 'warning', label: 'Potential interaction detected' },
    high_priority_warning: { variant: 'danger', label: 'High-priority warning requiring professional review' },
  };
  const meta = stateMap[interactionReport.safetyState] || stateMap.review_recommended;

  return `
    <div class="card" style="margin-bottom: 20px;">
      <div class="card-header">
        <div>
          <h3 class="card-title">${escapeHtml(t(lang, 'medications.safetyTitle'))}</h3>
          <div style="margin-top: 4px;">${renderStatus(meta.variant === 'teal' ? 'stable' : meta.variant, meta.label)}</div>
        </div>
      </div>
      <p style="font-size: 14.5px; line-height: 1.55;">${escapeHtml(interactionReport.summary || '')}</p>
      ${
        Array.isArray(interactionReport.findings) && interactionReport.findings.length > 0
          ? `<ul style="margin: 12px 0 0; padding-left: 18px; font-size: 14px; color: var(--text-secondary);">
              ${interactionReport.findings.map((f) => `<li>${escapeHtml(f)}</li>`).join('')}
            </ul>`
          : ''
      }
      ${
        Array.isArray(interactionReport.clinicianQuestions) && interactionReport.clinicianQuestions.length > 0
          ? `<div style="margin-top: 14px; padding-top: 12px; border-top: 1px solid var(--border);">
              <div style="font-size: 13px; font-weight: 600; margin-bottom: 4px;">${escapeHtml(t(lang, 'medications.questionsLabel'))}</div>
              <ul style="margin: 0; padding-left: 18px; font-size: 13.5px; color: var(--text-secondary);">
                ${interactionReport.clinicianQuestions.map((q) => `<li>${escapeHtml(q)}</li>`).join('')}
              </ul>
            </div>`
          : ''
      }
      <hr class="card-divider" />
      <p style="font-size: 12.5px; color: var(--text-secondary);">${escapeHtml(t(lang, 'medications.safetyDisclaimer'))}</p>
    </div>
  `;
}

export function renderMedications(container) {
  const state = getState();
  const lang = state.language;

  const filtered = state.medications.filter((m) => {
    if (statusFilter === 'active') return m.active;
    if (statusFilter === 'inactive') return !m.active;
    return true;
  });

  container.innerHTML = `
    <div class="page-header">
      <div>
        <h2 class="page-title">${escapeHtml(t(lang, 'medications.title'))}</h2>
        <p class="page-subtitle">${escapeHtml(t(lang, 'medications.subtitle'))}</p>
      </div>
      <div class="page-actions">
        <button type="button" class="btn btn-secondary" id="med-check-btn" ${isCheckingInteractions ? 'disabled' : ''}>
          ${icon('shield', 16)}
          <span>${escapeHtml(isCheckingInteractions ? t(lang, 'medications.checking') : t(lang, 'medications.checkInteractions'))}</span>
        </button>
        <button type="button" class="btn btn-primary" id="med-add-btn">
          ${icon('plus', 17)}
          <span>${escapeHtml(t(lang, 'medications.addMed'))}</span>
        </button>
      </div>
    </div>

    ${renderInteractionCard(lang)}

    <div style="display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; margin-bottom: 18px;">
      <div class="segmented" role="group" aria-label="Filter medication status">
        <button type="button" class="segmented-btn ${statusFilter === 'active' ? 'is-active' : ''}" data-mfilter="active">${escapeHtml(t(lang, 'medications.activeFilter'))}</button>
        <button type="button" class="segmented-btn ${statusFilter === 'inactive' ? 'is-active' : ''}" data-mfilter="inactive">${escapeHtml(t(lang, 'medications.inactiveFilter'))}</button>
        <button type="button" class="segmented-btn ${statusFilter === 'all' ? 'is-active' : ''}" data-mfilter="all">${escapeHtml(t(lang, 'medications.allFilter'))}</button>
      </div>
      <span style="font-size: 13px; color: var(--text-secondary);">${escapeHtml(t(lang, 'medications.safetyDisclaimer'))}</span>
    </div>

    ${
      filtered.length === 0
        ? `<div class="card">${renderEmptyState({
            title: 'No medications in this view',
            description: 'Add a prescription manually or scan a prescription image.',
            actionHtml: `<button type="button" class="btn btn-primary" id="med-empty-add">${escapeHtml(t(lang, 'medications.addMed'))}</button>`,
          })}</div>`
        : `<div class="grid-2col-equal">
          ${filtered
            .map(
              (med) => `
            <article class="card">
              <div class="card-header">
                <div>
                  <h3 class="card-title">${escapeHtml(med.name)} · <span class="num">${escapeHtml(med.dosage)}</span></h3>
                  <div class="meta-inline" style="margin-top: 4px;">
                    <span>${escapeHtml(med.frequency)}</span>
                    <span class="meta-sep" aria-hidden="true">·</span>
                    <span>${escapeHtml(med.patientConfirmed ? 'Patient confirmed' : 'Unconfirmed')}</span>
                  </div>
                </div>
                ${
                  med.active
                    ? renderStatus('stable', t(lang, 'medications.activeFilter'))
                    : renderStatus('neutral', t(lang, 'medications.inactiveFilter'))
                }
              </div>

              <div style="margin-bottom: 14px;">
                <div style="display: flex; justify-content: space-between; font-size: 13px; margin-bottom: 6px;">
                  <span style="color: var(--text-secondary);">${escapeHtml(t(lang, 'medications.adherenceLabel'))}</span>
                  <span class="num" style="font-weight: 600;">${escapeHtml(med.adherencePct)}%</span>
                </div>
                <div class="progress-track">
                  <div class="progress-fill" style="width: ${Math.min(100, Math.max(0, med.adherencePct))}%;"></div>
                </div>
              </div>

              <p style="font-size: 13.5px; color: var(--text-secondary); line-height: 1.5;">
                <strong style="color: var(--text-primary);">Label notes:</strong> ${escapeHtml(med.labelWarnings)}
              </p>

              <hr class="card-divider" />

              <div style="display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;">
                <span class="meta-inline mono">Updated ${escapeHtml(med.lastUpdated)}</span>
                <div style="display: flex; gap: 8px; flex-wrap: wrap;">
                  ${
                    med.active
                      ? `<button type="button" class="btn btn-sm ${med.takenToday ? 'btn-secondary' : 'btn-teal'}" data-med-dose="${escapeHtml(med.id)}" ${med.takenToday ? 'disabled' : ''}>
                          ${icon('check', 14)}
                          <span>${escapeHtml(med.takenToday ? t(lang, 'dashboard.takenDone') : t(lang, 'medications.markDose'))}</span>
                        </button>`
                      : ''
                  }
                  <button type="button" class="btn btn-sm btn-secondary" data-med-toggle="${escapeHtml(med.id)}">
                    ${escapeHtml(med.active ? t(lang, 'medications.pauseMed') : t(lang, 'medications.resumeMed'))}
                  </button>
                  <button type="button" class="btn btn-sm btn-secondary" data-med-edit="${escapeHtml(med.id)}">
                    ${escapeHtml(t(lang, 'common.edit'))}
                  </button>
                </div>
              </div>
            </article>
          `
            )
            .join('')}
        </div>`
    }
  `;

  container.querySelector('#med-add-btn')?.addEventListener('click', () => openMedicationModal());
  container.querySelector('#med-empty-add')?.addEventListener('click', () => openMedicationModal());
  container.querySelector('#med-check-btn')?.addEventListener('click', () => void runInteractionReview(container));

  container.querySelectorAll('[data-mfilter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      statusFilter = btn.dataset.mfilter;
      renderMedications(container);
    });
  });

  container.querySelectorAll('[data-med-edit]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const med = state.medications.find((m) => m.id === btn.dataset.medEdit);
      if (med) openMedicationModal(med);
    });
  });

  container.querySelectorAll('[data-med-toggle]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.medToggle;
      setState((prev) => ({
        ...prev,
        medications: prev.medications.map((m) =>
          m.id === id ? { ...m, active: !m.active, lastUpdated: new Date().toISOString().slice(0, 16).replace('T', ' ') } : m
        ),
      }));
      showToast('Medication status updated.');
    });
  });

  container.querySelectorAll('[data-med-dose]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.medDose;
      const med = state.medications.find((m) => m.id === id);
      if (!med || med.takenToday) return;
      const stamp = new Date().toISOString().slice(0, 16).replace('T', ' ');
      setState((prev) => ({
        ...prev,
        medications: prev.medications.map((m) =>
          m.id === id
            ? { ...m, takenToday: true, adherencePct: Math.min(100, m.adherencePct + 1), lastUpdated: stamp }
            : m
        ),
        records: [
          {
            id: `rec-${Date.now()}`,
            date: stamp,
            title: `Dose marked as taken: ${med.name} ${med.dosage}`,
            category: 'medication',
            source: 'patient',
            details: 'Self-reported confirmation via Medications page.',
            flagged: false,
            confirmed: true,
          },
          ...prev.records,
        ],
      }));
      showToast(`Logged ${med.name} dose (self-reported).`);
    });
  });
}
