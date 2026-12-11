import { t } from '../i18n.js';
import { icon } from '../icons.js';
import { getState, setState } from '../store.js';
import {
  escapeHtml,
  renderStatus,
  renderEmptyState,
  openModal,
  closeModal,
  openConfirmDialog,
  showToast,
} from '../components.js';

let searchTerm = '';
let categoryFilter = 'all';

export function resetRecordsState() {
  searchTerm = '';
  categoryFilter = 'all';
}

function categoryLabel(lang, category) {
  switch (category) {
    case 'symptom':
      return t(lang, 'records.catSymptom');
    case 'lab':
      return t(lang, 'records.catLab');
    case 'medication':
      return t(lang, 'records.catMedication');
    case 'ai':
      return t(lang, 'records.catAi');
    default:
      return category;
  }
}

function sourceLabel(lang, source) {
  switch (source) {
    case 'wearable':
      return t(lang, 'records.sourceWearable');
    case 'scanned':
      return t(lang, 'records.sourceScanned');
    case 'ai_unconfirmed':
      return t(lang, 'records.sourceAiUnconfirmed');
    case 'ai_confirmed':
      return t(lang, 'records.sourceAiConfirmed');
    default:
      return t(lang, 'records.sourcePatient');
  }
}

function openAddOrEditRecordModal(existing = null) {
  const lang = getState().language;
  const isEdit = Boolean(existing);

  openModal({
    title: isEdit ? 'Edit health record' : t(lang, 'records.addRecord'),
    bodyHtml: `
      <form id="record-form" class="form-grid" novalidate>
        <div class="field">
          <label class="field-label" for="rec-title">Summary title *</label>
          <input class="input" id="rec-title" type="text" value="${escapeHtml(existing?.title || '')}" required />
        </div>
        <div class="form-row-2">
          <div class="field">
            <label class="field-label" for="rec-cat">Category</label>
            <select class="select" id="rec-cat">
              <option value="symptom" ${existing?.category === 'symptom' ? 'selected' : ''}>${escapeHtml(t(lang, 'records.catSymptom'))}</option>
              <option value="lab" ${existing?.category === 'lab' ? 'selected' : ''}>${escapeHtml(t(lang, 'records.catLab'))}</option>
              <option value="medication" ${existing?.category === 'medication' ? 'selected' : ''}>${escapeHtml(t(lang, 'records.catMedication'))}</option>
              <option value="ai" ${existing?.category === 'ai' ? 'selected' : ''}>${escapeHtml(t(lang, 'records.catAi'))}</option>
            </select>
          </div>
          <div class="field">
            <label class="field-label" for="rec-date">Recorded date & time</label>
            <input class="input mono" id="rec-date" type="text" value="${escapeHtml(existing?.date || new Date().toISOString().slice(0, 16).replace('T', ' '))}" />
          </div>
        </div>
        <div class="field">
          <label class="field-label" for="rec-details">Clinical or personal notes</label>
          <textarea class="textarea" id="rec-details">${escapeHtml(existing?.details || '')}</textarea>
        </div>
        <div id="rec-form-error" class="field-error" hidden></div>
      </form>
    `,
    footerHtml: `
      <button type="button" class="btn btn-secondary" id="rec-cancel">${escapeHtml(t(lang, 'common.cancel'))}</button>
      <button type="submit" form="record-form" class="btn btn-primary">${escapeHtml(t(lang, 'common.save'))}</button>
    `,
    onMount: () => {
      document.getElementById('rec-cancel')?.addEventListener('click', closeModal);
      document.getElementById('record-form')?.addEventListener('submit', (e) => {
        e.preventDefault();
        const title = document.getElementById('rec-title').value.trim();
        const category = document.getElementById('rec-cat').value;
        const date = document.getElementById('rec-date').value.trim();
        const details = document.getElementById('rec-details').value.trim();
        const errEl = document.getElementById('rec-form-error');

        if (!title) {
          errEl.textContent = 'Please provide a summary title.';
          errEl.hidden = false;
          return;
        }

        setState((prev) => {
          if (isEdit) {
            return {
              ...prev,
              records: prev.records.map((r) =>
                r.id === existing.id
                  ? { ...r, title, category, date: date || r.date, details, flagged: false }
                  : r
              ),
            };
          }
          return {
            ...prev,
            records: [
              {
                id: `rec-${Date.now()}`,
                title,
                category,
                date: date || new Date().toISOString().slice(0, 16).replace('T', ' '),
                source: 'patient',
                details,
                flagged: false,
                confirmed: true,
              },
              ...prev.records,
            ],
          };
        });

        closeModal();
        showToast(isEdit ? 'Record updated.' : 'Record added.');
      });
    },
  });
}

function openRecordDetailModal(rec) {
  const lang = getState().language;

  openModal({
    title: rec.title,
    bodyHtml: `
      <div style="display: flex; flex-direction: column; gap: 14px;">
        <div class="meta-inline">
          <span class="num">${escapeHtml(rec.date)}</span>
          <span class="meta-sep" aria-hidden="true">·</span>
          <span>${escapeHtml(categoryLabel(lang, rec.category))}</span>
          <span class="meta-sep" aria-hidden="true">·</span>
          <span>${escapeHtml(sourceLabel(lang, rec.source))}</span>
        </div>

        ${
          rec.flagged
            ? renderStatus('warning', t(lang, 'records.flagged'))
            : rec.source === 'ai_unconfirmed'
              ? renderStatus('warning', t(lang, 'records.sourceAiUnconfirmed'))
              : renderStatus('stable', 'Verified by source provenance')
        }

        <p style="font-size: 14.5px; line-height: 1.6; color: var(--text-primary);">${escapeHtml(rec.details || 'No additional notes recorded.')}</p>
      </div>
    `,
    footerHtml: `
      ${
        rec.source === 'ai_unconfirmed'
          ? `<button type="button" class="btn btn-teal" id="rec-confirm-ai">${escapeHtml(t(lang, 'records.confirmInsight'))}</button>`
          : ''
      }
      <button type="button" class="btn btn-secondary" id="rec-flag-btn">${escapeHtml(rec.flagged ? 'Clear flag' : t(lang, 'records.flagInaccurate'))}</button>
      <button type="button" class="btn btn-secondary" id="rec-edit-btn">${escapeHtml(t(lang, 'common.edit'))}</button>
      <button type="button" class="btn btn-danger" id="rec-delete-btn">${escapeHtml(t(lang, 'common.delete'))}</button>
    `,
    onMount: () => {
      document.getElementById('rec-confirm-ai')?.addEventListener('click', () => {
        setState((prev) => ({
          ...prev,
          records: prev.records.map((r) =>
            r.id === rec.id ? { ...r, source: 'ai_confirmed', confirmed: true } : r
          ),
        }));
        closeModal();
        showToast('AI insight confirmed by patient.');
      });

      document.getElementById('rec-flag-btn')?.addEventListener('click', () => {
        setState((prev) => ({
          ...prev,
          records: prev.records.map((r) =>
            r.id === rec.id ? { ...r, flagged: !r.flagged } : r
          ),
        }));
        closeModal();
        showToast(rec.flagged ? 'Review flag cleared.' : 'Record flagged as potentially inaccurate.');
      });

      document.getElementById('rec-edit-btn')?.addEventListener('click', () => {
        closeModal();
        openAddOrEditRecordModal(rec);
      });

      document.getElementById('rec-delete-btn')?.addEventListener('click', () => {
        closeModal();
        openConfirmDialog({
          title: t(lang, 'records.deleteRecord'),
          message: t(lang, 'records.deleteConfirmMsg'),
          confirmLabel: t(lang, 'common.delete'),
          cancelLabel: t(lang, 'common.cancel'),
          destructive: true,
          onConfirm: () => {
            setState((prev) => ({
              ...prev,
              records: prev.records.filter((r) => r.id !== rec.id),
            }));
            showToast('Record deleted.');
          },
        });
      });
    },
  });
}

export function renderRecords(container) {
  const state = getState();
  const lang = state.language;

  const filtered = state.records.filter((rec) => {
    const matchesCat = categoryFilter === 'all' || rec.category === categoryFilter;
    const q = searchTerm.toLowerCase();
    const matchesQuery =
      !q ||
      rec.title.toLowerCase().includes(q) ||
      (rec.details || '').toLowerCase().includes(q) ||
      sourceLabel(lang, rec.source).toLowerCase().includes(q);
    return matchesCat && matchesQuery;
  });

  container.innerHTML = `
    <div class="page-header">
      <div>
        <h2 class="page-title">${escapeHtml(t(lang, 'records.title'))}</h2>
        <p class="page-subtitle">${escapeHtml(t(lang, 'records.subtitle'))}</p>
      </div>
      <div class="page-actions">
        <button type="button" class="btn btn-primary" id="records-add-btn">
          ${icon('plus', 17)}
          <span>${escapeHtml(t(lang, 'records.addRecord'))}</span>
        </button>
      </div>
    </div>

    <div class="card" style="margin-bottom: 20px;">
      <div style="display: flex; align-items: center; justify-content: space-between; gap: 14px; flex-wrap: wrap;">
        <div style="position: relative; flex: 1; min-width: 240px;">
          <label for="records-search" class="sr-only">${escapeHtml(t(lang, 'records.searchPlaceholder'))}</label>
          <span style="position: absolute; left: 12px; top: 50%; transform: translateY(-50%); color: var(--text-secondary); pointer-events: none;">
            ${icon('search', 16)}
          </span>
          <input
            type="search"
            id="records-search"
            class="input"
            style="padding-left: 36px;"
            placeholder="${escapeHtml(t(lang, 'records.searchPlaceholder'))}"
            value="${escapeHtml(searchTerm)}"
          />
        </div>

        <div class="segmented" role="group" aria-label="Filter record category">
          <button type="button" class="segmented-btn ${categoryFilter === 'all' ? 'is-active' : ''}" data-cat="all">${escapeHtml(t(lang, 'records.catAll'))}</button>
          <button type="button" class="segmented-btn ${categoryFilter === 'symptom' ? 'is-active' : ''}" data-cat="symptom">${escapeHtml(t(lang, 'records.catSymptom'))}</button>
          <button type="button" class="segmented-btn ${categoryFilter === 'lab' ? 'is-active' : ''}" data-cat="lab">${escapeHtml(t(lang, 'records.catLab'))}</button>
          <button type="button" class="segmented-btn ${categoryFilter === 'medication' ? 'is-active' : ''}" data-cat="medication">${escapeHtml(t(lang, 'records.catMedication'))}</button>
          <button type="button" class="segmented-btn ${categoryFilter === 'ai' ? 'is-active' : ''}" data-cat="ai">${escapeHtml(t(lang, 'records.catAi'))}</button>
        </div>
      </div>

      <hr class="card-divider" />

      ${
        filtered.length === 0
          ? renderEmptyState({
              title: 'No matching health records',
              description: 'Try adjusting your search filter or add a new patient record.',
              actionHtml: `<button type="button" class="btn btn-primary" id="empty-add-rec">${escapeHtml(t(lang, 'records.addRecord'))}</button>`,
            })
          : `
        <div class="table-scroll records-table-desktop">
          <table class="data-table">
            <thead>
              <tr>
                <th>${escapeHtml(t(lang, 'records.colDate'))}</th>
                <th>${escapeHtml(t(lang, 'records.colTitle'))}</th>
                <th>${escapeHtml(t(lang, 'records.colCategory'))}</th>
                <th>${escapeHtml(t(lang, 'records.colSource'))}</th>
                <th style="text-align: right;">${escapeHtml(t(lang, 'records.colActions'))}</th>
              </tr>
            </thead>
            <tbody>
              ${filtered
                .map(
                  (rec) => `
                <tr>
                  <td class="mono" style="white-space: nowrap; color: var(--text-secondary); font-size: 13px;">${escapeHtml(rec.date)}</td>
                  <td>
                    <div style="font-weight: 600;">${escapeHtml(rec.title)}</div>
                    ${rec.flagged ? `<div style="margin-top: 2px;">${renderStatus('warning', t(lang, 'records.flagged'))}</div>` : ''}
                  </td>
                  <td>${escapeHtml(categoryLabel(lang, rec.category))}</td>
                  <td>
                    ${
                      rec.source === 'ai_unconfirmed'
                        ? renderStatus('warning', sourceLabel(lang, rec.source))
                        : `<span style="color: var(--text-secondary);">${escapeHtml(sourceLabel(lang, rec.source))}</span>`
                    }
                  </td>
                  <td style="text-align: right; white-space: nowrap;">
                    <button type="button" class="btn btn-sm btn-secondary" data-view-rec="${escapeHtml(rec.id)}">Review</button>
                  </td>
                </tr>
              `
                )
                .join('')}
            </tbody>
          </table>
        </div>

        <div class="records-cards-mobile">
          ${filtered
            .map(
              (rec) => `
            <div style="padding: 14px 0; border-bottom: 1px solid var(--border);">
              <div style="font-weight: 600; font-size: 15px;">${escapeHtml(rec.title)}</div>
              <div class="meta-inline" style="margin: 6px 0 10px;">
                <span class="mono">${escapeHtml(rec.date)}</span>
                <span class="meta-sep" aria-hidden="true">·</span>
                <span>${escapeHtml(categoryLabel(lang, rec.category))}</span>
                <span class="meta-sep" aria-hidden="true">·</span>
                <span>${escapeHtml(sourceLabel(lang, rec.source))}</span>
              </div>
              <button type="button" class="btn btn-sm btn-secondary" data-view-rec="${escapeHtml(rec.id)}">Review details</button>
            </div>
          `
            )
            .join('')}
        </div>
      `
      }
    </div>
  `;

  container.querySelector('#records-add-btn')?.addEventListener('click', () => openAddOrEditRecordModal());
  container.querySelector('#empty-add-rec')?.addEventListener('click', () => openAddOrEditRecordModal());

  const searchInput = container.querySelector('#records-search');
  searchInput?.addEventListener('input', (e) => {
    searchTerm = e.target.value;
    const pos = e.target.selectionStart;
    renderRecords(container);
    const nextInput = container.querySelector('#records-search');
    if (nextInput) {
      nextInput.focus();
      if (typeof pos === 'number') nextInput.setSelectionRange(pos, pos);
    }
  });

  container.querySelectorAll('[data-cat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      categoryFilter = btn.dataset.cat;
      renderRecords(container);
    });
  });

  container.querySelectorAll('[data-view-rec]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const rec = state.records.find((r) => r.id === btn.dataset.viewRec);
      if (rec) openRecordDetailModal(rec);
    });
  });
}
