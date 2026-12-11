import { icon } from './icons.js';

export function escapeHtml(value) {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function announce(message) {
  const region = document.getElementById('a11y-announcer');
  if (!region) return;
  region.textContent = '';
  requestAnimationFrame(() => {
    region.textContent = message;
  });
}

let toastCounter = 0;
export function showToast(message, options = {}) {
  const region = document.getElementById('toast-region');
  if (!region) return;

  const id = `toast-${++toastCounter}`;
  const toastEl = document.createElement('div');
  toastEl.className = 'toast';
  toastEl.id = id;

  const textSpan = document.createElement('span');
  textSpan.textContent = message;
  toastEl.appendChild(textSpan);

  if (options.actionLabel && typeof options.onAction === 'function') {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'toast-action';
    btn.textContent = options.actionLabel;
    btn.addEventListener('click', () => {
      options.onAction();
      toastEl.remove();
    });
    toastEl.appendChild(btn);
  }

  region.appendChild(toastEl);
  announce(message);

  setTimeout(() => {
    toastEl.remove();
  }, options.durationMs || 4500);
}

let lastFocusedElement = null;

export function closeModal() {
  const root = document.getElementById('modal-root');
  const panel = document.getElementById('modal-panel');
  if (!root || !panel) return;
  root.hidden = true;
  panel.innerHTML = '';
  if (lastFocusedElement && typeof lastFocusedElement.focus === 'function') {
    lastFocusedElement.focus();
  }
  lastFocusedElement = null;
}

export function openModal({ title, bodyHtml, footerHtml = '', onMount = null }) {
  const root = document.getElementById('modal-root');
  const panel = document.getElementById('modal-panel');
  if (!root || !panel) return;

  lastFocusedElement = document.activeElement;

  panel.innerHTML = `
    <div class="modal-header">
      <h2 class="section-heading">${escapeHtml(title)}</h2>
      <button type="button" class="icon-btn" id="modal-close-x" aria-label="Close dialog">
        ${icon('x', 18)}
      </button>
    </div>
    <div class="modal-body">${bodyHtml}</div>
    ${footerHtml ? `<div class="modal-footer">${footerHtml}</div>` : ''}
  `;

  root.hidden = false;

  const closeBtn = document.getElementById('modal-close-x');
  if (closeBtn) {
    closeBtn.addEventListener('click', closeModal);
    closeBtn.focus();
  }

  if (typeof onMount === 'function') {
    onMount(panel);
  }
}

export function openConfirmDialog({
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  destructive = false,
  onConfirm,
}) {
  openModal({
    title,
    bodyHtml: `<p style="color: var(--text-secondary); font-size: 14.5px; line-height: 1.55;">${escapeHtml(message)}</p>`,
    footerHtml: `
      <button type="button" class="btn btn-secondary" id="confirm-cancel-btn">${escapeHtml(cancelLabel)}</button>
      <button type="button" class="btn ${destructive ? 'btn-danger' : 'btn-primary'}" id="confirm-ok-btn">${escapeHtml(confirmLabel)}</button>
    `,
    onMount: () => {
      document.getElementById('confirm-cancel-btn')?.addEventListener('click', closeModal);
      document.getElementById('confirm-ok-btn')?.addEventListener('click', () => {
        closeModal();
        if (typeof onConfirm === 'function') onConfirm();
      });
    },
  });
}

export function renderStatus(variant, text) {
  const iconName =
    variant === 'stable'
      ? 'check-circle'
      : variant === 'warning'
        ? 'alert-triangle'
        : variant === 'danger'
          ? 'alert-circle'
          : 'info';
  return `
    <span class="status-text status-${escapeHtml(variant)}">
      ${icon(iconName, 15)}
      <span>${escapeHtml(text)}</span>
    </span>
  `;
}

export function renderAlertBanner({ variant = 'info', title, description, actionHtml = '' }) {
  const iconName =
    variant === 'danger'
      ? 'alert-circle'
      : variant === 'warning'
        ? 'alert-triangle'
        : variant === 'teal'
          ? 'check-circle'
          : 'info';
  return `
    <div class="alert-banner alert-banner-${escapeHtml(variant)}" role="${variant === 'danger' ? 'alert' : 'status'}">
      <div class="alert-banner-body">
        <span style="flex-shrink: 0; margin-top: 2px;">${icon(iconName, 18)}</span>
        <div>
          <div class="alert-banner-title">${escapeHtml(title)}</div>
          ${description ? `<div class="alert-banner-desc">${escapeHtml(description)}</div>` : ''}
        </div>
      </div>
      ${actionHtml ? `<div style="flex-shrink: 0;">${actionHtml}</div>` : ''}
    </div>
  `;
}

export function renderEmptyState({ title, description, actionHtml = '' }) {
  return `
    <div class="empty-state">
      <div style="color: var(--text-secondary);">${icon('info', 28)}</div>
      <div class="empty-state-title">${escapeHtml(title)}</div>
      <p style="font-size: 14px; max-width: 44ch;">${escapeHtml(description)}</p>
      ${actionHtml ? `<div style="margin-top: 6px;">${actionHtml}</div>` : ''}
    </div>
  `;
}

export function renderTrendChartSVG(points, metricKey) {
  if (!points || points.length === 0) {
    return renderEmptyState({
      title: 'Insufficient readings for chart',
      description: 'Log at least two readings to display a trend line.',
    });
  }

  const width = 640;
  const height = 240;
  const padLeft = 44;
  const padRight = 20;
  const padTop = 18;
  const padBottom = 34;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  let yMin = 60;
  let yMax = 160;
  let unit = 'mmHg';
  let seriesList = [];

  if (metricKey === 'bp') {
    const vals = points.flatMap((p) => [p.systolic, p.diastolic]);
    yMin = Math.floor((Math.min(...vals) - 10) / 10) * 10;
    yMax = Math.ceil((Math.max(...vals) + 10) / 10) * 10;
    unit = 'mmHg';
    seriesList = [
      { key: 'systolic', label: 'Systolic (mmHg)', color: 'rgb(var(--primary-rgb))' },
      { key: 'diastolic', label: 'Diastolic (mmHg)', color: 'rgb(var(--accent-rgb))' },
    ];
  } else if (metricKey === 'hr') {
    const vals = points.map((p) => p.hr);
    yMin = Math.floor((Math.min(...vals) - 8) / 5) * 5;
    yMax = Math.ceil((Math.max(...vals) + 8) / 5) * 5;
    unit = 'bpm';
    seriesList = [{ key: 'hr', label: 'Heart rate (bpm)', color: 'rgb(var(--accent-rgb))' }];
  } else {
    yMin = 60;
    yMax = 100;
    unit = '%';
    seriesList = [{ key: 'adherence', label: 'Adherence (%)', color: 'rgb(var(--primary-rgb))' }];
  }

  const xAt = (idx) =>
    points.length === 1
      ? padLeft + plotW / 2
      : padLeft + (idx / (points.length - 1)) * plotW;

  const yAt = (val) => padTop + plotH - ((val - yMin) / Math.max(1, yMax - yMin)) * plotH;

  const gridTicks = 4;
  const gridLinesHtml = [];
  for (let i = 0; i <= gridTicks; i += 1) {
    const val = Math.round(yMin + ((yMax - yMin) * i) / gridTicks);
    const y = yAt(val).toFixed(1);
    gridLinesHtml.push(`
      <line x1="${padLeft}" y1="${y}" x2="${width - padRight}" y2="${y}" stroke="rgb(var(--border-subtle-rgb) / 0.22)" stroke-width="1" />
      <text x="${padLeft - 8}" y="${Number(y) + 4}" text-anchor="end" font-size="11" fill="rgb(var(--text-muted-rgb))" class="mono">${val}</text>
    `);
  }

  const xStep = Math.max(1, Math.floor(points.length / 5));
  const xLabelsHtml = points
    .map((p, idx) => {
      if (idx !== 0 && idx !== points.length - 1 && idx % xStep !== 0) return '';
      const x = xAt(idx).toFixed(1);
      const shortDate = p.date.slice(5);
      return `<text x="${x}" y="${height - 8}" text-anchor="middle" font-size="11" fill="rgb(var(--text-muted-rgb))" class="mono">${escapeHtml(shortDate)}</text>`;
    })
    .join('');

  const pathsHtml = seriesList
    .map((series) => {
      const coords = points.map((p, idx) => `${xAt(idx).toFixed(1)},${yAt(p[series.key]).toFixed(1)}`);
      const pathD = `M ${coords.join(' L ')}`;
      const dots = points
        .map((p, idx) => {
          const cx = xAt(idx).toFixed(1);
          const cy = yAt(p[series.key]).toFixed(1);
          const val = p[series.key];
          return `<circle cx="${cx}" cy="${cy}" r="4.2" fill="rgb(var(--bg-canvas-rgb))" stroke="${series.color}" stroke-width="2.3">
            <title>${escapeHtml(p.date)}: ${val} ${unit} (${escapeHtml(series.label)})</title>
          </circle>`;
        })
        .join('');
      return `<path d="${pathD}" fill="none" stroke="${series.color}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" />${dots}`;
    })
    .join('');

  const latest = points[points.length - 1];
  const first = points[0];
  const summaryText =
    metricKey === 'bp'
      ? `Blood pressure moved from ${first.systolic}/${first.diastolic} mmHg (${first.date}) to ${latest.systolic}/${latest.diastolic} mmHg (${latest.date}).`
      : metricKey === 'hr'
        ? `Resting heart rate ranged between ${Math.min(...points.map((p) => p.hr))} and ${Math.max(...points.map((p) => p.hr))} bpm, latest ${latest.hr} bpm (${latest.date}).`
        : `Self-reported adherence moved from ${first.adherence}% (${first.date}) to ${latest.adherence}% (${latest.date}).`;

  const legendHtml = seriesList
    .map(
      (s) =>
        `<span class="legend-item"><span class="legend-swatch" style="background:${s.color};"></span><span>${escapeHtml(s.label)}</span></span>`
    )
    .join('');

  return `
    <div class="chart-wrap">
      <svg class="chart-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="${escapeHtml(summaryText)}">
        <text x="${padLeft}" y="12" font-size="11" fill="rgb(var(--text-muted-rgb))">${escapeHtml(unit)}</text>
        ${gridLinesHtml.join('')}
        ${xLabelsHtml}
        ${pathsHtml}
      </svg>
      <div class="chart-legend">${legendHtml}</div>
      <p class="chart-summary-table">${escapeHtml(summaryText)}</p>
    </div>
  `;
}

export function renderComparisonBarChartSVG(baselinePct, projectedPct) {
  const width = 480;
  const height = 160;
  const maxVal = Math.max(30, Math.ceil(Math.max(baselinePct, projectedPct) / 5) * 5 + 5);
  const barAreaW = 280;
  const startX = 148;

  const baseW = (baselinePct / maxVal) * barAreaW;
  const projW = (projectedPct / maxVal) * barAreaW;

  return `
    <svg class="chart-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="Comparison chart: Baseline ${baselinePct.toFixed(1)}% vs Scenario ${projectedPct.toFixed(1)}%">
      <text x="8" y="48" font-size="13" font-weight="600" fill="rgb(var(--text-main-rgb))">Baseline estimate</text>
      <rect x="${startX}" y="28" width="${barAreaW}" height="28" rx="6" fill="rgb(var(--bg-surface-elevated-rgb))" />
      <rect x="${startX}" y="28" width="${Math.max(6, baseW).toFixed(1)}" height="28" rx="6" fill="rgb(var(--primary-rgb))" />
      <text x="${startX + Math.max(6, baseW) + 10}" y="47" font-size="13" font-weight="600" fill="rgb(var(--text-main-rgb))" class="mono">${baselinePct.toFixed(1)}%</text>

      <text x="8" y="108" font-size="13" font-weight="600" fill="rgb(var(--text-main-rgb))">Scenario estimate</text>
      <rect x="${startX}" y="88" width="${barAreaW}" height="28" rx="6" fill="rgb(var(--bg-surface-elevated-rgb))" />
      <rect x="${startX}" y="88" width="${Math.max(6, projW).toFixed(1)}" height="28" rx="6" fill="rgb(var(--accent-rgb))" />
      <text x="${startX + Math.max(6, projW) + 10}" y="107" font-size="13" font-weight="600" fill="rgb(var(--accent-rgb))" class="mono">${projectedPct.toFixed(1)}%</text>

      <text x="${startX}" y="144" font-size="11" fill="rgb(var(--text-muted-rgb))">0%</text>
      <text x="${startX + barAreaW}" y="144" text-anchor="end" font-size="11" fill="rgb(var(--text-muted-rgb))">${maxVal}% 10-year CVD risk scale</text>
    </svg>
  `;
}

export function renderHealthScoreRingSVG(score) {
  const safeScore = Math.min(100, Math.max(0, Math.round(Number(score) || 0)));
  const r = 52;
  const circ = 2 * Math.PI * r;
  const dashOffset = circ * (1 - safeScore / 100);
  const strokeColor = safeScore >= 75 ? 'rgb(var(--accent-rgb))' : safeScore >= 50 ? 'var(--warning)' : 'var(--danger)';

  return `
    <svg viewBox="0 0 136 136" width="136" height="136" role="img" aria-label="Composite health score ${safeScore} out of 100">
      <circle cx="68" cy="68" r="${r}" fill="none" stroke="rgb(var(--bg-surface-elevated-rgb))" stroke-width="11" />
      <circle
        cx="68"
        cy="68"
        r="${r}"
        fill="none"
        stroke="${strokeColor}"
        stroke-width="11"
        stroke-linecap="round"
        stroke-dasharray="${circ.toFixed(2)}"
        stroke-dashoffset="${dashOffset.toFixed(2)}"
        transform="rotate(-90 68 68)"
      />
      <text x="68" y="66" text-anchor="middle" font-size="28" font-weight="700" fill="rgb(var(--text-main-rgb))" class="mono">${safeScore}</text>
      <text x="68" y="86" text-anchor="middle" font-size="12" font-weight="500" fill="rgb(var(--text-muted-rgb))">of 100</text>
    </svg>
  `;
}

export function renderWeightChartSVG(entries, targetKg) {
  if (!entries || entries.length === 0) {
    return renderEmptyState({
      title: 'No weight measurements',
      description: 'Log your first weight entry to track progress over time.',
    });
  }

  const width = 460;
  const height = 165;
  const padL = 40;
  const padR = 16;
  const padT = 16;
  const padB = 28;
  const plotW = width - padL - padR;
  const plotH = height - padT - padB;

  const weights = entries.map((e) => e.kg);
  if (targetKg) weights.push(targetKg);
  const yMin = Math.floor(Math.min(...weights) - 2);
  const yMax = Math.ceil(Math.max(...weights) + 2);

  const xAt = (i) =>
    entries.length === 1 ? padL + plotW / 2 : padL + (i / (entries.length - 1)) * plotW;
  const yAt = (kg) => padT + plotH - ((kg - yMin) / Math.max(1, yMax - yMin)) * plotH;

  const targetY = targetKg ? yAt(targetKg).toFixed(1) : null;
  const pts = entries.map((e, i) => `${xAt(i).toFixed(1)},${yAt(e.kg).toFixed(1)}`);
  const linePath = `M ${pts.join(' L ')}`;
  const areaPath = `${linePath} L ${xAt(entries.length - 1).toFixed(1)},${padT + plotH} L ${xAt(0).toFixed(1)},${padT + plotH} Z`;

  return `
    <div class="chart-wrap">
      <svg class="chart-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="Weight progress chart from ${entries[0].kg} kg to ${entries[entries.length - 1].kg} kg">
        <line x1="${padL}" y1="${padT}" x2="${width - padR}" y2="${padT}" stroke="rgb(var(--border-subtle-rgb) / 0.22)" stroke-width="1" />
        <line x1="${padL}" y1="${padT + plotH}" x2="${width - padR}" y2="${padT + plotH}" stroke="rgb(var(--border-subtle-rgb) / 0.22)" stroke-width="1" />
        <text x="${padL - 6}" y="${padT + 4}" text-anchor="end" font-size="11" fill="rgb(var(--text-muted-rgb))" class="mono">${yMax}</text>
        <text x="${padL - 6}" y="${padT + plotH + 4}" text-anchor="end" font-size="11" fill="rgb(var(--text-muted-rgb))" class="mono">${yMin}</text>
        ${
          targetY
            ? `<line x1="${padL}" y1="${targetY}" x2="${width - padR}" y2="${targetY}" stroke="rgb(var(--accent-rgb))" stroke-width="1.4" stroke-dasharray="4 4" />
               <text x="${width - padR}" y="${Number(targetY) - 5}" text-anchor="end" font-size="10.5" fill="rgb(var(--accent-rgb))" class="mono">Goal ${targetKg} kg</text>`
            : ''
        }
        <path d="${areaPath}" fill="rgb(var(--primary-rgb) / 0.14)" />
        <path d="${linePath}" fill="none" stroke="rgb(var(--primary-rgb))" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" />
        ${entries
          .map(
            (e, i) => `
          <circle cx="${xAt(i).toFixed(1)}" cy="${yAt(e.kg).toFixed(1)}" r="4" fill="rgb(var(--bg-canvas-rgb))" stroke="rgb(var(--primary-rgb))" stroke-width="2.2">
            <title>${escapeHtml(e.date)}: ${e.kg} kg</title>
          </circle>
          <text x="${xAt(i).toFixed(1)}" y="${height - 6}" text-anchor="middle" font-size="10.5" fill="rgb(var(--text-muted-rgb))" class="mono">${escapeHtml(e.date.slice(5))}</text>
        `
          )
          .join('')}
      </svg>
    </div>
  `;
}

