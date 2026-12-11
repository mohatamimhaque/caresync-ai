import { t } from '../i18n.js';
import { icon } from '../icons.js';
import { getState, setState } from '../store.js';
import {
  formatBloodPressure,
  formatHeartRate,
  formatNumberLocale,
} from '../formatting.js';
import {
  escapeHtml,
  renderStatus,
  renderAlertBanner,
  renderTrendChartSVG,
  renderHealthScoreRingSVG,
  renderWeightChartSVG,
  openModal,
  closeModal,
  showToast,
} from '../components.js';

let selectedMetric = 'bp';
let selectedRangeDays = 14;

function getTimeGreeting(lang) {
  const hour = new Date().getHours();
  if (hour < 12) return t(lang, 'dashboard.greetingMorning');
  if (hour < 17) return t(lang, 'dashboard.greetingAfternoon');
  return t(lang, 'dashboard.greetingEvening');
}

function vitalIllustration(kind) {
  switch (kind) {
    case 'bp':
      return `<svg width="30" height="30" viewBox="0 0 32 32" fill="none" aria-hidden="true">
        <path d="M16 4C16 4 7 13.2 7 19.5C7 24.47 11.03 28.5 16 28.5C20.97 28.5 25 24.47 25 19.5C25 13.2 16 4 16 4Z" fill="#DC2626" fill-opacity="0.18" stroke="#B91C1C" stroke-width="1.8"/>
        <path d="M12.5 20.5C12.5 22.43 14.07 24 16 24" stroke="#B91C1C" stroke-width="1.8" stroke-linecap="round"/>
      </svg>`;
    case 'pulse':
      return `<svg width="30" height="30" viewBox="0 0 32 32" fill="none" aria-hidden="true">
        <path d="M16 27S5.5 20.4 5.5 12.2C5.5 8.8 8.1 6.2 11.3 6.2C13.3 6.2 15.1 7.2 16 8.8C16.9 7.2 18.7 6.2 20.7 6.2C23.9 6.2 26.5 8.8 26.5 12.2C26.5 20.4 16 27 16 27Z" fill="#EF4444" fill-opacity="0.16" stroke="#B91C1C" stroke-width="1.7"/>
        <path d="M9.5 15.5H12.5L14.3 12L17.2 19L19.1 15.5H22.5" stroke="#B91C1C" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>`;
    case 'glucose':
      return `<svg width="30" height="30" viewBox="0 0 32 32" fill="none" aria-hidden="true">
        <rect x="8" y="5" width="16" height="22" rx="4" fill="#FEF3C7" stroke="#B45309" stroke-width="1.7"/>
        <rect x="11" y="8.5" width="10" height="7" rx="1.5" fill="#FFFFFF" stroke="#B45309" stroke-width="1.2"/>
        <circle cx="16" cy="21" r="2.2" fill="#6CA651"/>
      </svg>`;
    case 'blood':
      return `<svg width="30" height="30" viewBox="0 0 32 32" fill="none" aria-hidden="true">
        <circle cx="16" cy="16" r="11" fill="#EBF4E5" stroke="#4A7B35" stroke-width="1.7"/>
        <circle cx="12.5" cy="13.5" r="2.5" fill="#B91C1C" fill-opacity="0.75"/>
        <circle cx="19.5" cy="14.5" r="2" fill="#4A7B35" fill-opacity="0.75"/>
        <circle cx="15.5" cy="20" r="2.3" fill="#B45309" fill-opacity="0.65"/>
      </svg>`;
    default:
      return '';
  }
}

function computeHealthScore(state) {
  const activeMeds = state.medications.filter((m) => m.active);
  const latest = state.vitalsSeries[state.vitalsSeries.length - 1];

  if (!latest && activeMeds.length === 0) {
    return {
      composite: 0,
      adherenceAvg: 0,
      bpAlign: 0,
      glucoseAlign: 0,
    };
  }

  const adherenceAvg = activeMeds.length
    ? Math.round(activeMeds.reduce((sum, m) => sum + m.adherencePct, 0) / activeMeds.length)
    : 0;

  const bpAlign = latest
    ? Math.max(55, Math.min(98, Math.round(100 - Math.max(0, latest.systolic - 120) * 1.1)))
    : 0;

  const glucoseAlign = latest && latest.glucose > 0
    ? (latest.glucose <= 100 ? 92 : Math.max(60, Math.round(100 - (latest.glucose - 100) * 0.9)))
    : 0;

  const weights = [];
  if (activeMeds.length > 0) weights.push([adherenceAvg, 0.45]);
  if (latest) {
    weights.push([bpAlign, 0.35]);
    if (latest.glucose > 0) weights.push([glucoseAlign, 0.2]);
  }
  const totalWeight = weights.reduce((acc, [, w]) => acc + w, 0) || 1;
  const composite = Math.round(weights.reduce((acc, [val, w]) => acc + val * w, 0) / totalWeight);

  return {
    composite,
    adherenceAvg,
    bpAlign,
    glucoseAlign,
  };
}

function openLogReadingModal() {
  const state = getState();
  const lang = state.language;
  const latest = state.vitalsSeries[state.vitalsSeries.length - 1] || {
    systolic: 128,
    diastolic: 82,
    hr: 72,
    glucose: 95,
    bloodCount: 9456,
  };

  openModal({
    title: t(lang, 'dashboard.logReading'),
    bodyHtml: `
      <form id="log-reading-form" class="form-grid" novalidate>
        <div class="form-row-2">
          <div class="field">
            <label class="field-label" for="log-sys">Systolic BP (mmHg)</label>
            <input class="input num" id="log-sys" type="number" min="70" max="250" value="${escapeHtml(latest.systolic)}" required />
          </div>
          <div class="field">
            <label class="field-label" for="log-dia">Diastolic BP (mmHg)</label>
            <input class="input num" id="log-dia" type="number" min="40" max="150" value="${escapeHtml(latest.diastolic)}" required />
          </div>
        </div>
        <div class="form-row-2">
          <div class="field">
            <label class="field-label" for="log-hr">Pulse Rate (bpm)</label>
            <input class="input num" id="log-hr" type="number" min="35" max="200" value="${escapeHtml(latest.hr)}" required />
          </div>
          <div class="field">
            <label class="field-label" for="log-glu">Glucose Level (mg/dL)</label>
            <input class="input num" id="log-glu" type="number" min="40" max="450" value="${escapeHtml(latest.glucose || 95)}" required />
          </div>
        </div>
        <div class="field">
          <label class="field-label" for="log-note">Context note (optional)</label>
          <input class="input" id="log-note" type="text" placeholder="e.g., Seated 5 minutes before breakfast" />
        </div>
        <div id="log-reading-error" class="field-error" hidden></div>
      </form>
    `,
    footerHtml: `
      <button type="button" class="btn btn-secondary" id="log-cancel">${escapeHtml(t(lang, 'common.cancel'))}</button>
      <button type="submit" form="log-reading-form" class="btn btn-primary">${escapeHtml(t(lang, 'common.save'))}</button>
    `,
    onMount: () => {
      document.getElementById('log-cancel')?.addEventListener('click', closeModal);
      document.getElementById('log-reading-form')?.addEventListener('submit', (e) => {
        e.preventDefault();
        const sys = Number(document.getElementById('log-sys').value);
        const dia = Number(document.getElementById('log-dia').value);
        const hr = Number(document.getElementById('log-hr').value);
        const glu = Number(document.getElementById('log-glu').value);
        const note = document.getElementById('log-note').value.trim();
        const errEl = document.getElementById('log-reading-error');

        if (
          !sys || !dia || !hr || !glu ||
          sys < 70 || sys > 250 ||
          dia < 40 || dia > 150 ||
          dia >= sys ||
          hr < 30 || hr > 220 ||
          glu < 40 || glu > 600
        ) {
          errEl.textContent = 'Please enter valid blood pressure (70–250 / 40–150, systolic > diastolic), pulse rate (30–220 bpm), and glucose (40–600 mg/dL).';
          errEl.hidden = false;
          return;
        }

        const now = new Date();
        const dateStr = now.toISOString().slice(0, 10);
        const stamp = `${dateStr} ${now.toTimeString().slice(0, 5)}`;

        setState((prev) => {
          const activeMeds = prev.medications.filter((m) => m.active);
          const avgAdh = activeMeds.length
            ? Math.round(activeMeds.reduce((acc, m) => acc + m.adherencePct, 0) / activeMeds.length)
            : 100;
          const prevLatest = prev.vitalsSeries[prev.vitalsSeries.length - 1] || {};
          const nextSeries = [
            ...prev.vitalsSeries.filter((p) => p.date !== dateStr),
            {
              date: dateStr,
              systolic: sys,
              diastolic: dia,
              hr,
              glucose: glu,
              bloodCount: prevLatest.bloodCount || 0,
              adherence: avgAdh,
            },
          ];
          const newRec = {
            id: `rec-${Date.now()}`,
            date: stamp,
            title: `Vitals logged: ${sys}/${dia} mmHg · ${hr} bpm · ${glu} mg/dL`,
            category: 'lab',
            source: 'patient',
            details: note || 'Patient-entered home measurement.',
            flagged: false,
            confirmed: true,
          };

          const isBpCrisis = sys >= 180 || dia >= 120;
          const emergencyAlert = isBpCrisis
            ? {
                title: 'Critically elevated blood pressure recorded',
                body: `Reading ${sys}/${dia} mmHg exceeds 180/120 mmHg. Re-check after 5 minutes of rest and seek urgent medical evaluation if it remains high or if symptoms occur.`,
              }
            : (prev.emergencyAlert?.title === 'Critically elevated blood pressure recorded' ? null : prev.emergencyAlert);

          return {
            ...prev,
            vitalsSeries: nextSeries,
            records: [newRec, ...prev.records],
            emergencyAlert,
          };
        });

        closeModal();
        showToast('Readings logged to Dashboard and Health Records.');
      });
    },
  });
}

function openLogWeightModal() {
  const state = getState();
  const lang = state.language;
  const latestWeight = state.weightHistory[state.weightHistory.length - 1]?.kg || 68.4;

  openModal({
    title: t(lang, 'dashboard.logWeight'),
    bodyHtml: `
      <form id="weight-form" class="form-grid" novalidate>
        <div class="form-row-2">
          <div class="field">
            <label class="field-label" for="weight-kg">Current weight (kg)</label>
            <input class="input num" id="weight-kg" type="number" step="0.1" min="25" max="250" value="${escapeHtml(latestWeight)}" required />
          </div>
          <div class="field">
            <label class="field-label" for="weight-goal">Target weight (kg)</label>
            <input class="input num" id="weight-goal" type="number" step="0.1" min="25" max="250" value="${escapeHtml(state.weightTargetKg)}" required />
          </div>
        </div>
        <div id="weight-err" class="field-error" hidden></div>
      </form>
    `,
    footerHtml: `
      <button type="button" class="btn btn-secondary" id="weight-cancel">${escapeHtml(t(lang, 'common.cancel'))}</button>
      <button type="submit" form="weight-form" class="btn btn-primary">${escapeHtml(t(lang, 'common.save'))}</button>
    `,
    onMount: () => {
      document.getElementById('weight-cancel')?.addEventListener('click', closeModal);
      document.getElementById('weight-form')?.addEventListener('submit', (e) => {
        e.preventDefault();
        const kg = Number(document.getElementById('weight-kg').value);
        const goal = Number(document.getElementById('weight-goal').value);
        const errEl = document.getElementById('weight-err');
        if (!kg || kg < 25 || kg > 250 || !goal || goal < 25 || goal > 250) {
          errEl.textContent = 'Enter valid weight values in kilograms (25 to 250 kg).';
          errEl.hidden = false;
          return;
        }
        const dateStr = new Date().toISOString().slice(0, 10);
        setState((prev) => ({
          ...prev,
          weightTargetKg: goal,
          weightHistory: [
            ...prev.weightHistory.filter((w) => w.date !== dateStr),
            { date: dateStr, kg: Number(kg.toFixed(1)) },
          ],
        }));
        closeModal();
        showToast(`Logged weight: ${kg.toFixed(1)} kg.`);
      });
    },
  });
}

function openBookOrRescheduleModal(isReschedule = false) {
  const state = getState();
  const lang = state.language;
  const actuallyReschedule = Boolean(isReschedule && state.consultation);
  const c = state.consultation || { doctorName: 'Dr. Emily Watson', days: 2, mode: 'Video Consultation' };

  openModal({
    title: actuallyReschedule ? 'Reschedule Consultation' : t(lang, 'dashboard.quickBookTitle'),
    bodyHtml: `
      <form id="consult-form" class="form-grid" novalidate>
        <div class="field">
          <label class="field-label" for="con-doc">Clinician & Specialty</label>
          <select class="select" id="con-doc">
            <option value="Dr. Emily Watson|Cardiologist" ${c.doctorName === 'Dr. Emily Watson' ? 'selected' : ''}>Dr. Emily Watson (Cardiologist)</option>
            <option value="Dr. Farhan Ahmed|Endocrinologist" ${c.doctorName === 'Dr. Farhan Ahmed' ? 'selected' : ''}>Dr. Farhan Ahmed (Endocrinologist)</option>
            <option value="Dr. Nadia Karim|Primary Care" ${c.doctorName === 'Dr. Nadia Karim' ? 'selected' : ''}>Dr. Nadia Karim (Primary Care Physician)</option>
          </select>
        </div>
        <div class="form-row-2">
          <div class="field">
            <label class="field-label" for="con-days">Days until visit</label>
            <input class="input num" id="con-days" type="number" min="0" max="60" value="${escapeHtml(actuallyReschedule ? (c.days || 2) + 1 : 3)}" required />
          </div>
          <div class="field">
            <label class="field-label" for="con-mode">Visit format</label>
            <select class="select" id="con-mode">
              <option value="Video Consultation" ${c.mode === 'Video Consultation' ? 'selected' : ''}>Video Consultation</option>
              <option value="In-Clinic Visit" ${c.mode === 'In-Clinic Visit' ? 'selected' : ''}>In-Clinic Visit</option>
            </select>
          </div>
        </div>
        <div class="field">
          <label class="field-label" for="con-reason">Reason for visit (optional)</label>
          <input class="input" id="con-reason" type="text" placeholder="e.g., Review recent fasting glucose and blood pressure log" />
        </div>
      </form>
    `,
    footerHtml: `
      <button type="button" class="btn btn-secondary" id="con-cancel">${escapeHtml(t(lang, 'common.cancel'))}</button>
      <button type="submit" form="consult-form" class="btn btn-primary">${escapeHtml(actuallyReschedule ? 'Confirm new time' : 'Confirm booking')}</button>
    `,
    onMount: () => {
      document.getElementById('con-cancel')?.addEventListener('click', closeModal);
      document.getElementById('consult-form')?.addEventListener('submit', (e) => {
        e.preventDefault();
        const [doctorName, specialty] = document.getElementById('con-doc').value.split('|');
        const days = Math.max(0, Number(document.getElementById('con-days').value) || 0);
        const mode = document.getElementById('con-mode').value;
        const reason = document.getElementById('con-reason').value.trim();

        const stamp = new Date().toISOString().slice(0, 16).replace('T', ' ');
        setState((prev) => ({
          ...prev,
          consultation: {
            ...prev.consultation,
            doctorName,
            specialty,
            mode,
            days,
            hours: days === 0 ? 3 : 10,
            mins: 15,
          },
          records: [
            {
              id: `rec-${Date.now()}`,
              date: stamp,
              title: `${actuallyReschedule ? 'Rescheduled' : 'Booked'} ${mode}: ${doctorName}`,
              category: 'medication',
              source: 'patient',
              details: reason || `Scheduled in ${days} day(s) (${specialty}).`,
              flagged: false,
              confirmed: true,
            },
            ...prev.records,
          ],
        }));

        closeModal();
        showToast(`${actuallyReschedule ? 'Rescheduled' : 'Booked'} consultation with ${doctorName}.`);
      });
    },
  });
}

function openJoinConsultModal(consult) {
  const lang = getState().language;
  openModal({
    title: 'Pre-Consultation Check-In',
    bodyHtml: `
      <div style="display: flex; flex-direction: column; gap: 14px;">
        <div class="alert-banner alert-banner-teal">
          <div class="alert-banner-body">
            <span>${icon('video', 18)}</span>
            <div>
              <div class="alert-banner-title">${escapeHtml(consult.doctorName)} · ${escapeHtml(consult.specialty)}</div>
              <div class="alert-banner-desc">${escapeHtml(consult.mode)} starts in ${consult.days}d ${consult.hours}h ${consult.mins}m.</div>
            </div>
          </div>
        </div>
        <p style="font-size: 14px; color: var(--text-secondary); line-height: 1.55;">
          Before joining, you can review your latest blood pressure, fasting glucose, and active medication list from Health Records so your clinician has accurate context.
        </p>
      </div>
    `,
    footerHtml: `<button type="button" class="btn btn-primary" id="join-close-btn">${escapeHtml(t(lang, 'common.close'))}</button>`,
    onMount: () => {
      document.getElementById('join-close-btn')?.addEventListener('click', closeModal);
    },
  });
}

function openMessageDoctorModal(navigate) {
  const state = getState();
  const lang = state.language;

  openModal({
    title: t(lang, 'dashboard.quickMessageTitle'),
    bodyHtml: `
      <form id="msg-doc-form" class="form-grid" novalidate>
        <div class="field">
          <label class="field-label" for="msg-doc-select">Recipient</label>
          <select class="select" id="msg-doc-select">
            ${state.consultation ? `<option value="${escapeHtml(state.consultation.doctorName)}">${escapeHtml(state.consultation.doctorName)} (${escapeHtml(state.consultation.specialty)})</option>` : ''}
            <option value="CareSync Care Team">CareSync Care Team</option>
          </select>
        </div>
        <div class="field">
          <label class="field-label" for="msg-doc-text">Message</label>
          <textarea class="textarea" id="msg-doc-text" placeholder="Share a non-urgent question about your lab results or prescription timing..." required></textarea>
        </div>
        <p class="field-hint">For urgent symptoms (chest pain, breathing difficulty), contact emergency services instead of messaging.</p>
        <div id="msg-doc-err" class="field-error" hidden></div>
      </form>
    `,
    footerHtml: `
      <button type="button" class="btn btn-secondary" id="msg-doc-ai">Ask AI Companion instead</button>
      <button type="submit" form="msg-doc-form" class="btn btn-primary">Send message note</button>
    `,
    onMount: () => {
      document.getElementById('msg-doc-ai')?.addEventListener('click', () => {
        closeModal();
        navigate('chat');
      });
      document.getElementById('msg-doc-form')?.addEventListener('submit', (e) => {
        e.preventDefault();
        const doc = document.getElementById('msg-doc-select').value;
        const text = document.getElementById('msg-doc-text').value.trim();
        const errEl = document.getElementById('msg-doc-err');
        if (!text) {
          errEl.textContent = 'Please enter a message before sending.';
          errEl.hidden = false;
          return;
        }
        const stamp = new Date().toISOString().slice(0, 16).replace('T', ' ');
        setState((prev) => ({
          ...prev,
          records: [
            {
              id: `rec-${Date.now()}`,
              date: stamp,
              title: `Message sent to ${doc}`,
              category: 'symptom',
              source: 'patient',
              details: text,
              flagged: false,
              confirmed: true,
            },
            ...prev.records,
          ],
        }));
        closeModal();
        showToast(`Message saved for ${doc}.`);
      });
    },
  });
}

export function renderDashboard(container, navigate) {
  const state = getState();
  const lang = state.language;
  const series = state.vitalsSeries || [];
  const latest = series[series.length - 1];
  const prev = series.length > 1 ? series[series.length - 2] : null;
  const first = series[0];

  const activeMeds = state.medications.filter((m) => m.active);
  const nextMed = activeMeds.find((m) => !m.takenToday) || activeMeds[0] || null;
  const chartSlice = series.slice(-Math.min(series.length, selectedRangeDays === 7 ? 5 : selectedRangeDays === 14 ? 8 : 12));

  const bpDelta = latest && first ? Math.round(((latest.systolic - first.systolic) / first.systolic) * 100) : 0;
  const hrDelta = latest && first ? Math.round(((latest.hr - first.hr) / first.hr) * 100) : 0;
  const gluDelta = latest && prev ? Math.round(((latest.glucose - prev.glucose) / prev.glucose) * 100) : 0;
  const wbcDelta = latest && first ? Math.round(((latest.bloodCount - first.bloodCount) / first.bloodCount) * 100) : 0;

  const scoreData = computeHealthScore(state);
  const weights = state.weightHistory || [];
  const latestWeight = weights[weights.length - 1];
  const startWeight = weights[0];
  const weightDiff = latestWeight && startWeight ? (latestWeight.kg - startWeight.kg).toFixed(1) : '0.0';
  const consult = state.consultation || null;
  const docInitials = consult
    ? consult.doctorName
        .replace(/^Dr\.\s*/i, '')
        .split(/\s+/)
        .slice(0, 2)
        .map((p) => p[0]?.toUpperCase() || '')
        .join('')
    : 'DR';

  container.innerHTML = `
    <div class="page-header">
      <div>
        <h2 class="page-title">${escapeHtml(getTimeGreeting(lang))}, ${escapeHtml(state.profile.displayName)}</h2>
        <p class="page-subtitle">${escapeHtml(t(lang, 'dashboard.subtitle'))}</p>
        ${
          state.isSyntheticDemo
            ? `<div class="demo-notice">${icon('info', 14)}<span>${escapeHtml(t(lang, 'common.demoTag'))}</span></div>`
            : ''
        }
      </div>
      <div class="page-actions">
        <button type="button" class="btn btn-secondary" data-nav="scanner">
          ${icon('scanner', 17)}
          <span>${escapeHtml(t(lang, 'nav.scanner'))}</span>
        </button>
        <button type="button" class="btn btn-primary" id="dash-log-btn">
          ${icon('plus', 17)}
          <span>${escapeHtml(t(lang, 'dashboard.logReading'))}</span>
        </button>
      </div>
    </div>

    <!-- Row 1: 4 Vital Metric Cards -->
    <section class="grid-metrics-4" aria-label="Core vital metrics">
      <article class="vital-card">
        <div class="vital-card-top">
          <div class="vital-icon-slot">${vitalIllustration('bp')}</div>
          <div class="vital-right">
            <div class="vital-label">${escapeHtml(t(lang, 'dashboard.bloodPressure'))}</div>
            <div class="vital-value num">${latest ? escapeHtml(formatBloodPressure(latest.systolic, latest.diastolic, lang)) : '--'}</div>
          </div>
        </div>
        <div class="vital-trend">
          ${series.length >= 2
            ? `<span class="vital-trend-up">${icon(bpDelta <= 0 ? 'trending-down' : 'trending-up', 14)}</span>
               <span class="num">${Math.abs(bpDelta)}% ${bpDelta <= 0 ? 'lower' : 'higher'} than 30 days ago</span>`
            : `<span style="color: var(--text-secondary);">Log readings to track trend</span>`}
        </div>
      </article>

      <article class="vital-card">
        <div class="vital-card-top">
          <div class="vital-icon-slot">${vitalIllustration('pulse')}</div>
          <div class="vital-right">
            <div class="vital-label">${escapeHtml(t(lang, 'dashboard.pulseRate'))}</div>
            <div class="vital-value num">${latest ? escapeHtml(formatHeartRate(latest.hr, lang)) : '--'} <span class="vital-unit">bpm</span></div>
          </div>
        </div>
        <div class="vital-trend">
          ${series.length >= 2
            ? `<span class="vital-trend-up">${icon(hrDelta <= 0 ? 'trending-down' : 'trending-up', 14)}</span>
               <span class="num">${Math.abs(hrDelta)}% ${hrDelta <= 0 ? 'lower' : 'higher'} than 30 days ago</span>`
            : `<span style="color: var(--text-secondary);">Log readings to track trend</span>`}
        </div>
      </article>

      <article class="vital-card">
        <div class="vital-card-top">
          <div class="vital-icon-slot">${vitalIllustration('glucose')}</div>
          <div class="vital-right">
            <div class="vital-label">${escapeHtml(t(lang, 'dashboard.glucoseLevel'))}</div>
            <div class="vital-value num">${latest && latest.glucose ? escapeHtml(formatNumberLocale(latest.glucose, lang)) : '--'} <span class="vital-unit">mg/dL</span></div>
          </div>
        </div>
        <div class="vital-trend">
          ${series.length >= 2
            ? `<span class="${gluDelta > 0 ? 'vital-trend-warn' : 'vital-trend-up'}">${icon(gluDelta > 0 ? 'trending-up' : 'trending-down', 14)}</span>
               <span class="num">${Math.abs(gluDelta)}% ${gluDelta >= 0 ? 'higher' : 'lower'} than prior check</span>`
            : `<span style="color: var(--text-secondary);">Log readings to track trend</span>`}
        </div>
      </article>

      <article class="vital-card">
        <div class="vital-card-top">
          <div class="vital-icon-slot">${vitalIllustration('blood')}</div>
          <div class="vital-right">
            <div class="vital-label">${escapeHtml(t(lang, 'dashboard.bloodCount'))}</div>
            <div class="vital-value num">${latest && latest.bloodCount ? escapeHtml(latest.bloodCount.toLocaleString()) : '--'}<span class="vital-unit">/mL</span></div>
          </div>
        </div>
        <div class="vital-trend">
          ${series.length >= 2 && latest?.bloodCount && first?.bloodCount
            ? `<span class="vital-trend-up">${icon(wbcDelta <= 0 ? 'trending-down' : 'trending-up', 14)}</span>
               <span class="num">${Math.abs(wbcDelta)}% ${wbcDelta <= 0 ? 'lower' : 'higher'} than baseline</span>`
            : `<span style="color: var(--text-secondary);">No lab baseline yet</span>`}
        </div>
      </article>
    </section>

    <!-- Row 2: Recent Lab Results + Upcoming Consultation -->
    <section class="grid-2col">
      <article class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">${escapeHtml(t(lang, 'dashboard.recentLabsTitle'))}</h3>
            <p class="card-sub">Extracted & verified lab markers from recent panels</p>
          </div>
          <button type="button" class="btn btn-sm btn-secondary" data-nav="records">View all</button>
        </div>

        <div class="table-scroll records-table-desktop">
          <table class="data-table">
            <thead>
              <tr>
                <th>Test Name</th>
                <th>Date</th>
                <th>Result</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              ${
                state.labResults.length === 0
                  ? `<tr><td colspan="4" style="color: var(--text-secondary); text-align: center; padding: 18px;">No lab results recorded yet.</td></tr>`
                  : state.labResults
                      .map((lab) => {
                        const cls = lab.status === 'high' ? 'lab-status-high' : lab.status === 'low' ? 'lab-status-low' : 'lab-status-normal';
                        const stIcon = lab.status === 'normal' ? 'check-circle' : 'alert-triangle';
                        return `
                          <tr>
                            <td style="font-weight: 600;">${escapeHtml(lab.testName)}</td>
                            <td class="num" style="color: var(--text-secondary);">${escapeHtml(lab.date)}</td>
                            <td class="num"><strong>${escapeHtml(lab.result)}</strong> <span style="color: var(--text-secondary); font-size: 12.5px;">${escapeHtml(lab.unit)}</span></td>
                            <td>
                              <span class="lab-status ${cls}">
                                ${icon(stIcon, 13)}
                                <span>${escapeHtml(lab.statusLabel)}</span>
                              </span>
                            </td>
                          </tr>
                        `;
                      })
                      .join('')
              }
            </tbody>
          </table>
        </div>

        <div class="records-cards-mobile">
          ${
            state.labResults.length === 0
              ? `<p style="font-size: 13.5px; color: var(--text-secondary); padding: 12px 0;">No lab results recorded yet.</p>`
              : state.labResults
                  .map((lab) => {
                    const cls = lab.status === 'high' ? 'lab-status-high' : lab.status === 'low' ? 'lab-status-low' : 'lab-status-normal';
                    const stIcon = lab.status === 'normal' ? 'check-circle' : 'alert-triangle';
                    return `
                      <div class="list-row">
                        <div>
                          <div style="font-weight: 600;">${escapeHtml(lab.testName)}</div>
                          <div class="meta-inline num">${escapeHtml(lab.date)} · <strong>${escapeHtml(lab.result)} ${escapeHtml(lab.unit)}</strong></div>
                        </div>
                        <span class="lab-status ${cls}">
                          ${icon(stIcon, 13)}
                          <span>${escapeHtml(lab.statusLabel)}</span>
                        </span>
                      </div>
                    `;
                  })
                  .join('')
          }
        </div>
      </article>

      <article class="card">
        <div class="card-header">
          <div>
            <span class="lab-status lab-status-normal">${escapeHtml(t(lang, 'dashboard.consultBadge'))}</span>
          </div>
          <span class="meta-inline">${escapeHtml(consult ? consult.mode : 'Not scheduled')}</span>
        </div>

        ${
          consult
            ? `
        <div class="consult-doctor-row">
          <div class="consult-avatar">${escapeHtml(docInitials)}</div>
          <div>
            <div style="font-weight: 700; font-size: 16px;">${escapeHtml(consult.doctorName)}</div>
            <div style="font-size: 13.5px; color: var(--text-secondary);">${escapeHtml(consult.specialty)}</div>
          </div>
        </div>

        <div class="consult-countdown-grid">
          <div class="consult-countdown-box">
            <div class="consult-countdown-num num">${String(consult.days).padStart(2, '0')}</div>
            <div class="consult-countdown-label">DAYS</div>
          </div>
          <div class="consult-countdown-box">
            <div class="consult-countdown-num num">${String(consult.hours).padStart(2, '0')}</div>
            <div class="consult-countdown-label">HRS</div>
          </div>
          <div class="consult-countdown-box">
            <div class="consult-countdown-num num">${String(consult.mins).padStart(2, '0')}</div>
            <div class="consult-countdown-label">MINS</div>
          </div>
        </div>

        <div style="display: flex; flex-direction: column; gap: 10px; margin-top: auto;">
          <button type="button" class="btn btn-primary" id="dash-join-consult">
            ${icon('video', 16)}
            <span>${escapeHtml(t(lang, 'dashboard.joinConsult'))}</span>
          </button>
          <button type="button" class="btn btn-secondary" id="dash-reschedule-consult">
            ${escapeHtml(t(lang, 'dashboard.reschedule'))}
          </button>
        </div>
        `
            : `
        <div style="display: flex; flex-direction: column; gap: 12px; margin: auto 0; padding: 12px 0;">
          <p style="font-size: 13.5px; color: var(--text-secondary);">No upcoming consultation scheduled yet.</p>
          <button type="button" class="btn btn-primary" id="dash-reschedule-consult">
            ${icon('calendar', 16)}
            <span>${escapeHtml(t(lang, 'dashboard.quickBookTitle'))}</span>
          </button>
        </div>
        `
        }
      </article>
    </section>

    <!-- Row 3: 3 Quick Action Cards -->
    <section class="quick-actions-grid" aria-label="Quick actions">
      <button type="button" class="quick-action-card quick-action-sage" id="qa-book">
        <span class="quick-action-left">
          <span class="quick-action-icon">${icon('calendar', 20)}</span>
          <span>
            <span class="quick-action-title" style="display: block;">${escapeHtml(t(lang, 'dashboard.quickBookTitle'))}</span>
            <span class="quick-action-sub" style="display: block;">${escapeHtml(t(lang, 'dashboard.quickBookSub'))}</span>
          </span>
        </span>
        <span class="quick-action-arrow">${icon('chevron-right', 16)}</span>
      </button>

      <button type="button" class="quick-action-card quick-action-lime" id="qa-message">
        <span class="quick-action-left">
          <span class="quick-action-icon">${icon('chat', 20)}</span>
          <span>
            <span class="quick-action-title" style="display: block;">${escapeHtml(t(lang, 'dashboard.quickMessageTitle'))}</span>
            <span class="quick-action-sub" style="display: block;">${escapeHtml(t(lang, 'dashboard.quickMessageSub'))}</span>
          </span>
        </span>
        <span class="quick-action-arrow">${icon('chevron-right', 16)}</span>
      </button>

      <button type="button" class="quick-action-card quick-action-olive" id="qa-records">
        <span class="quick-action-left">
          <span class="quick-action-icon">${icon('records', 20)}</span>
          <span>
            <span class="quick-action-title" style="display: block;">${escapeHtml(t(lang, 'dashboard.quickRecordsTitle'))}</span>
            <span class="quick-action-sub" style="display: block;">${escapeHtml(t(lang, 'dashboard.quickRecordsSub'))}</span>
          </span>
        </span>
        <span class="quick-action-arrow">${icon('chevron-right', 16)}</span>
      </button>
    </section>

    <!-- Row 4: Health Score + Weight Progress -->
    <section class="grid-2col-equal">
      <article class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">${escapeHtml(t(lang, 'dashboard.healthScoreTitle'))}</h3>
            <p class="card-sub">${escapeHtml(t(lang, 'dashboard.healthScoreSub'))}</p>
          </div>
        </div>

        <div class="health-score-layout">
          <div class="score-ring-wrap">
            ${renderHealthScoreRingSVG(scoreData.composite)}
          </div>
          <div class="score-breakdown">
            <div class="score-row">
              <div class="score-row-top">
                <span>Medication adherence</span>
                <span class="num">${scoreData.adherenceAvg}%</span>
              </div>
              <div class="progress-track"><div class="progress-fill" style="width: ${scoreData.adherenceAvg}%;"></div></div>
            </div>

            <div class="score-row">
              <div class="score-row-top">
                <span>Blood pressure target alignment</span>
                <span class="num">${scoreData.bpAlign}%</span>
              </div>
              <div class="progress-track"><div class="progress-fill" style="width: ${scoreData.bpAlign}%;"></div></div>
            </div>

            <div class="score-row">
              <div class="score-row-top">
                <span>Glucose range alignment</span>
                <span class="num">${scoreData.glucoseAlign}%</span>
              </div>
              <div class="progress-track"><div class="progress-fill" style="width: ${scoreData.glucoseAlign}%;"></div></div>
            </div>
          </div>
        </div>

        <hr class="card-divider" />
        <p style="font-size: 12.5px; color: var(--text-secondary);">
          Calculated dynamically from your recorded readings and self-reported adherence; not a clinical diagnostic score.
        </p>
      </article>

      <article class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">${escapeHtml(t(lang, 'dashboard.weightProgressTitle'))}</h3>
            <p class="card-sub">${escapeHtml(t(lang, 'dashboard.weightProgressSub'))}</p>
          </div>
          <button type="button" class="btn btn-sm btn-secondary" id="dash-log-weight">
            ${icon('plus', 15)}
            <span>${escapeHtml(t(lang, 'dashboard.logWeight'))}</span>
          </button>
        </div>

        <div style="display: flex; align-items: baseline; justify-content: space-between; gap: 12px; flex-wrap: wrap; margin-bottom: 10px;">
          <div style="display: flex; align-items: baseline; gap: 8px;">
            <span class="metric-value num">${latestWeight ? escapeHtml(latestWeight.kg.toFixed(1)) : '--'}</span>
            <span class="metric-unit">kg</span>
          </div>
          <div class="meta-inline">
            <span class="num">${Number(weightDiff) <= 0 ? '' : '+'}${escapeHtml(weightDiff)} kg over ${weights.length} entries</span>
            <span class="meta-sep" aria-hidden="true">·</span>
            <span class="num">Target: ${escapeHtml(state.weightTargetKg.toFixed(1))} kg</span>
          </div>
        </div>

        ${renderWeightChartSVG(weights, state.weightTargetKg)}
      </article>
    </section>

    <!-- Row 5: Health Trends & Next Medication -->
    <section class="grid-2col">
      <article class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">${escapeHtml(t(lang, 'dashboard.trendsTitle'))}</h3>
            <p class="card-sub">${escapeHtml(t(lang, 'dashboard.trendsSub'))}</p>
          </div>
          <div style="display: flex; gap: 8px; flex-wrap: wrap;">
            <div class="segmented" role="group" aria-label="Select health metric">
              <button type="button" class="segmented-btn ${selectedMetric === 'bp' ? 'is-active' : ''}" data-metric="bp">${escapeHtml(t(lang, 'dashboard.metricBp'))}</button>
              <button type="button" class="segmented-btn ${selectedMetric === 'hr' ? 'is-active' : ''}" data-metric="hr">${escapeHtml(t(lang, 'dashboard.metricHr'))}</button>
              <button type="button" class="segmented-btn ${selectedMetric === 'adh' ? 'is-active' : ''}" data-metric="adh">${escapeHtml(t(lang, 'dashboard.metricAdh'))}</button>
            </div>
            <div class="segmented" role="group" aria-label="Select date range">
              <button type="button" class="segmented-btn ${selectedRangeDays === 7 ? 'is-active' : ''}" data-range="7">${escapeHtml(t(lang, 'dashboard.range7'))}</button>
              <button type="button" class="segmented-btn ${selectedRangeDays === 14 ? 'is-active' : ''}" data-range="14">${escapeHtml(t(lang, 'dashboard.range14'))}</button>
              <button type="button" class="segmented-btn ${selectedRangeDays === 30 ? 'is-active' : ''}" data-range="30">${escapeHtml(t(lang, 'dashboard.range30'))}</button>
            </div>
          </div>
        </div>
        ${renderTrendChartSVG(chartSlice, selectedMetric)}
      </article>

      <article class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">${escapeHtml(t(lang, 'dashboard.nextMedTitle'))}</h3>
            <p class="card-sub">${escapeHtml(t(lang, 'dashboard.nextMedSub'))}</p>
          </div>
          <button type="button" class="btn btn-sm btn-secondary" data-nav="medications">All medications</button>
        </div>
        ${
          nextMed
            ? `
          <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 14px; flex-wrap: wrap;">
            <div>
              <div style="font-size: 18px; font-weight: 700; color: var(--text-primary);">${escapeHtml(nextMed.name)} · <span class="num">${escapeHtml(nextMed.dosage)}</span></div>
              <div class="meta-inline" style="margin-top: 6px;">
                <span>${escapeHtml(nextMed.frequency)}</span>
                <span class="meta-sep" aria-hidden="true">·</span>
                <span>${escapeHtml(nextMed.nextDose)}</span>
              </div>
            </div>
            <button
              type="button"
              class="btn ${nextMed.takenToday ? 'btn-secondary' : 'btn-teal'}"
              id="dash-mark-taken"
              data-med-id="${escapeHtml(nextMed.id)}"
              ${nextMed.takenToday ? 'disabled' : ''}
            >
              ${icon('check', 16)}
              <span>${escapeHtml(nextMed.takenToday ? t(lang, 'dashboard.takenDone') : t(lang, 'dashboard.markTaken'))}</span>
            </button>
          </div>
          <hr class="card-divider" />
          <p style="font-size: 12.5px; color: var(--text-secondary); margin-bottom: 14px;">${escapeHtml(t(lang, 'dashboard.selfReportNote'))}</p>
        `
            : `<p style="color: var(--text-secondary); font-size: 14px; margin-bottom: 14px;">No active scheduled medications.</p>`
        }
        ${renderAlertBanner({
          variant: latest && (latest.systolic >= 135 || latest.diastolic >= 85) ? 'warning' : 'teal',
          title: latest && (latest.systolic >= 135 || latest.diastolic >= 85)
            ? `Latest BP ${latest.systolic}/${latest.diastolic} mmHg slightly above 130/80 target`
            : 'No threshold alerts on latest vitals',
          description: t(lang, 'dashboard.noAlertBody'),
        })}
      </article>
    </section>
  `;

  container.querySelector('#dash-log-btn')?.addEventListener('click', openLogReadingModal);
  container.querySelector('#dash-log-weight')?.addEventListener('click', openLogWeightModal);
  container.querySelector('#dash-join-consult')?.addEventListener('click', () => openJoinConsultModal(consult));
  container.querySelector('#dash-reschedule-consult')?.addEventListener('click', () => openBookOrRescheduleModal(Boolean(consult)));
  container.querySelector('#qa-book')?.addEventListener('click', () => openBookOrRescheduleModal(false));
  container.querySelector('#qa-message')?.addEventListener('click', () => openMessageDoctorModal(navigate));
  container.querySelector('#qa-records')?.addEventListener('click', () => navigate('records'));

  container.querySelectorAll('[data-metric]').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedMetric = btn.dataset.metric;
      renderDashboard(container, navigate);
    });
  });

  container.querySelectorAll('[data-range]').forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedRangeDays = Number(btn.dataset.range);
      renderDashboard(container, navigate);
    });
  });

  container.querySelectorAll('[data-nav]').forEach((btn) => {
    btn.addEventListener('click', () => navigate(btn.dataset.nav));
  });

  const markBtn = container.querySelector('#dash-mark-taken');
  markBtn?.addEventListener('click', () => {
    const medId = markBtn.dataset.medId;
    const med = state.medications.find((m) => m.id === medId);
    if (!med || med.takenToday) return;

    const prevAdh = med.adherencePct;
    const prevUpdated = med.lastUpdated;
    const stamp = new Date().toISOString().slice(0, 16).replace('T', ' ');
    const recId = `rec-${Date.now()}`;

    setState((prevState) => ({
      ...prevState,
      medications: prevState.medications.map((m) =>
        m.id === medId
          ? {
              ...m,
              takenToday: true,
              adherencePct: Math.min(100, m.adherencePct + 1),
              lastUpdated: stamp,
            }
          : m
      ),
      records: [
        {
          id: recId,
          date: stamp,
          title: `Dose marked as taken: ${med.name} ${med.dosage}`,
          category: 'medication',
          source: 'patient',
          details: 'Self-reported confirmation via Dashboard.',
          flagged: false,
          confirmed: true,
        },
        ...prevState.records,
      ],
    }));

    showToast(`Marked ${med.name} as taken.`, {
      actionLabel: t(lang, 'common.undo'),
      onAction: () => {
        setState((prevState) => ({
          ...prevState,
          medications: prevState.medications.map((m) =>
            m.id === medId
              ? { ...m, takenToday: false, adherencePct: prevAdh, lastUpdated: prevUpdated }
              : m
          ),
          records: prevState.records.filter((r) => r.id !== recId),
        }));
      },
    });
  });
}
