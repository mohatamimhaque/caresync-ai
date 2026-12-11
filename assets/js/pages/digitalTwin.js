import { t } from '../i18n.js';
import { getState, setState } from '../store.js';
import {
  escapeHtml,
  renderStatus,
  renderAlertBanner,
  renderComparisonBarChartSVG,
} from '../components.js';

let debounceTimer = null;

/**
 * Simplified transparent Framingham-style 10-year CVD risk approximation
 * based on D'Agostino et al. (2008) office/lipid Cox proportional hazards structure.
 */
function calculateBaselineRiskPct(dt) {
  const age = Math.min(79, Math.max(30, Number(dt.age) || 50));
  const sbp = Math.min(200, Math.max(95, Number(dt.systolicBp) || 120));
  const tc = Math.min(340, Math.max(120, Number(dt.totalChol) || 180));
  const hdl = Math.min(100, Math.max(25, Number(dt.hdlChol) || 50));

  let score = 0;
  if (dt.sex === 'male') {
    score =
      3.06117 * Math.log(age) +
      1.1237 * Math.log(tc) -
      0.93263 * Math.log(hdl) +
      1.99881 * Math.log(sbp) +
      (dt.smoker ? 0.65451 : 0) +
      (dt.diabetes ? 0.57367 : 0);
    const risk = 1 - Math.pow(0.88936, Math.exp(score - 23.9802));
    return Math.min(45, Math.max(1.0, risk * 100));
  }

  score =
    2.32888 * Math.log(age) +
    1.20904 * Math.log(tc) -
    0.70833 * Math.log(hdl) +
    2.82263 * Math.log(sbp) +
    (dt.smoker ? 0.52873 : 0) +
    (dt.diabetes ? 0.69154 : 0);
  const risk = 1 - Math.pow(0.95012, Math.exp(score - 26.1931));
  return Math.min(45, Math.max(1.0, risk * 100));
}

function calculateProjectedScenarioPct(dt, baselinePct) {
  // Validated SBP + smoking inputs evaluated via same baseline formula
  const adjustedModel = {
    ...dt,
    systolicBp: Number(dt.targetSystolicBp) || dt.systolicBp,
    smoker: dt.smoker && !dt.smokingCessation,
  };
  const validatedAdjustedPct = calculateBaselineRiskPct(adjustedModel);

  // Bounded illustrative lifestyle modifiers (not part of Framingham point equations)
  const walkingMins = Math.min(90, Math.max(0, Number(dt.walkingMinutes) || 0));
  const adherence = Math.min(100, Math.max(0, Number(dt.adherencePct) || 0));

  const walkingFactor = 1 - Math.min(0.12, (walkingMins / 60) * 0.10);
  const adherenceDelta = ((adherence - 75) / 25) * 0.06;
  const adherenceFactor = 1 - Math.max(-0.08, Math.min(0.08, adherenceDelta));

  const projected = validatedAdjustedPct * walkingFactor * adherenceFactor;
  return {
    validatedAdjustedPct,
    projectedPct: Math.min(45, Math.max(1.0, projected)),
    deltaPct: projected - baselinePct,
  };
}

function updateResultsInPlace(container, dt) {
  const baselinePct = calculateBaselineRiskPct(dt);
  const { validatedAdjustedPct, projectedPct, deltaPct } = calculateProjectedScenarioPct(dt, baselinePct);

  const baseEl = container.querySelector('#dt-baseline-val');
  const projEl = container.querySelector('#dt-projected-val');
  const validEl = container.querySelector('#dt-validated-delta');
  const deltaEl = container.querySelector('#dt-delta-status');
  const chartBox = container.querySelector('#dt-chart-box');

  if (baseEl) baseEl.textContent = `${baselinePct.toFixed(1)}%`;
  if (projEl) projEl.textContent = `${projectedPct.toFixed(1)}%`;
  if (validEl) validEl.textContent = `${validatedAdjustedPct.toFixed(1)}% (validated BP/smoking model only)`;
  if (deltaEl) {
    deltaEl.innerHTML =
      deltaPct <= -0.3
        ? renderStatus('stable', `${deltaPct.toFixed(1)} percentage points illustrative difference`)
        : deltaPct >= 0.3
          ? renderStatus('warning', `+${deltaPct.toFixed(1)} percentage points illustrative difference`)
          : renderStatus('neutral', 'Minimal difference vs baseline');
  }
  if (chartBox) {
    chartBox.innerHTML = renderComparisonBarChartSVG(baselinePct, projectedPct);
  }
}

export function renderDigitalTwin(container) {
  const state = getState();
  const lang = state.language;
  const dt = state.digitalTwin;
  const baselinePct = calculateBaselineRiskPct(dt);
  const { validatedAdjustedPct, projectedPct, deltaPct } = calculateProjectedScenarioPct(dt, baselinePct);

  container.innerHTML = `
    <div class="page-header">
      <div>
        <h2 class="page-title">${escapeHtml(t(lang, 'digitalTwin.title'))}</h2>
        <p class="page-subtitle">${escapeHtml(t(lang, 'digitalTwin.subtitle'))}</p>
        <div class="meta-inline" style="margin-top: 6px;">
          <span>Model: Framingham-style 2008 lipid/office equation</span>
          <span class="meta-sep" aria-hidden="true">·</span>
          <span class="mono">Calculated ${escapeHtml(new Date().toISOString().slice(0, 10))}</span>
        </div>
      </div>
      <div class="page-actions">
        <button type="button" class="btn btn-secondary" id="dt-reset-baseline">Reset to baseline</button>
      </div>
    </div>

    <section class="grid-2col-equal">
      <article class="card">
        <span class="metric-label">${escapeHtml(t(lang, 'digitalTwin.baselineCard'))}</span>
        <div class="metric-value-row">
          <span class="metric-value num" id="dt-baseline-val">${baselinePct.toFixed(1)}%</span>
          <span class="metric-unit">10-year Framingham-style estimate</span>
        </div>
        <p style="font-size: 13px; color: var(--text-secondary);">
          Calculated strictly from validated baseline inputs (age, sex, systolic BP, cholesterol, smoking, diabetes).
        </p>
      </article>

      <article class="card">
        <span class="metric-label">${escapeHtml(t(lang, 'digitalTwin.projectedCard'))}</span>
        <div class="metric-value-row">
          <span class="metric-value num" id="dt-projected-val" style="color: var(--positive);">${projectedPct.toFixed(1)}%</span>
          <span class="metric-unit">illustrative scenario</span>
        </div>
        <div id="dt-delta-status">
          ${
            deltaPct <= -0.3
              ? renderStatus('stable', `${deltaPct.toFixed(1)} percentage points illustrative difference`)
              : deltaPct >= 0.3
                ? renderStatus('warning', `+${deltaPct.toFixed(1)} percentage points illustrative difference`)
                : renderStatus('neutral', 'Minimal difference vs baseline')
          }
        </div>
        <p class="num" style="font-size: 12.5px; color: var(--text-secondary); margin-top: 6px;" id="dt-validated-delta">
          ${validatedAdjustedPct.toFixed(1)}% (validated BP/smoking model only)
        </p>
      </article>
    </section>

    <section class="card" style="margin-bottom: 24px;">
      <div class="card-header">
        <div>
          <h3 class="card-title">Baseline vs. scenario comparison</h3>
          <p class="card-sub">Educational projection only, not a guaranteed individual outcome.</p>
        </div>
      </div>
      <div id="dt-chart-box">${renderComparisonBarChartSVG(baselinePct, projectedPct)}</div>
    </section>

    <section class="grid-2col-equal">
      <article class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">${escapeHtml(t(lang, 'digitalTwin.validatedHeading'))}</h3>
            <p class="card-sub">${escapeHtml(t(lang, 'digitalTwin.validatedSub'))}</p>
          </div>
        </div>

        <div class="form-grid">
          <div class="form-row-2">
            <div class="field">
              <label class="field-label" for="dt-age">Age (30-79 yrs)</label>
              <input class="input num" id="dt-age" type="number" min="30" max="79" value="${escapeHtml(dt.age)}" />
            </div>
            <div class="field">
              <label class="field-label" for="dt-sex">Sex</label>
              <select class="select" id="dt-sex">
                <option value="female" ${dt.sex === 'female' ? 'selected' : ''}>Female</option>
                <option value="male" ${dt.sex === 'male' ? 'selected' : ''}>Male</option>
              </select>
            </div>
          </div>

          <div class="slider-field">
            <div class="slider-top">
              <label class="field-label" for="dt-sbp">Current systolic BP (mmHg)</label>
              <span class="mono" id="dt-sbp-val">${escapeHtml(dt.systolicBp)} mmHg</span>
            </div>
            <input type="range" id="dt-sbp" min="95" max="190" value="${escapeHtml(dt.systolicBp)}" />
          </div>

          <div class="form-row-2">
            <div class="field">
              <label class="field-label" for="dt-tc">Total cholesterol (mg/dL)</label>
              <input class="input num" id="dt-tc" type="number" min="120" max="340" value="${escapeHtml(dt.totalChol)}" />
            </div>
            <div class="field">
              <label class="field-label" for="dt-hdl">HDL cholesterol (mg/dL)</label>
              <input class="input num" id="dt-hdl" type="number" min="25" max="100" value="${escapeHtml(dt.hdlChol)}" />
            </div>
          </div>

          <div style="display: flex; gap: 20px; flex-wrap: wrap;">
            <label class="checkbox-row">
              <input type="checkbox" id="dt-smoker" ${dt.smoker ? 'checked' : ''} />
              <span>Current smoker</span>
            </label>
            <label class="checkbox-row">
              <input type="checkbox" id="dt-diabetes" ${dt.diabetes ? 'checked' : ''} />
              <span>History of diabetes</span>
            </label>
          </div>
        </div>
      </article>

      <article class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">${escapeHtml(t(lang, 'digitalTwin.scenarioHeading'))}</h3>
            <p class="card-sub">${escapeHtml(t(lang, 'digitalTwin.scenarioSub'))}</p>
          </div>
        </div>

        <div class="form-grid">
          <div class="slider-field">
            <div class="slider-top">
              <label class="field-label" for="dt-target-sbp">Target systolic BP (mmHg) · Validated equation input</label>
              <span class="mono" id="dt-target-sbp-val">${escapeHtml(dt.targetSystolicBp)} mmHg</span>
            </div>
            <input type="range" id="dt-target-sbp" min="100" max="180" value="${escapeHtml(dt.targetSystolicBp)}" />
          </div>

          <div class="slider-field">
            <div class="slider-top">
              <label class="field-label" for="dt-adh">Medication adherence (%) · Illustrative modifier</label>
              <span class="mono" id="dt-adh-val">${escapeHtml(dt.adherencePct)}%</span>
            </div>
            <input type="range" id="dt-adh" min="40" max="100" value="${escapeHtml(dt.adherencePct)}" />
          </div>

          <div class="slider-field">
            <div class="slider-top">
              <label class="field-label" for="dt-walk">Daily walking minutes · Illustrative modifier</label>
              <span class="mono" id="dt-walk-val">${escapeHtml(dt.walkingMinutes)} min/day</span>
            </div>
            <input type="range" id="dt-walk" min="0" max="90" step="5" value="${escapeHtml(dt.walkingMinutes)}" />
          </div>

          <label class="checkbox-row">
            <input type="checkbox" id="dt-cessation" ${dt.smokingCessation ? 'checked' : ''} />
            <span>Model smoking cessation (applies if current smoker is checked)</span>
          </label>
        </div>
      </article>
    </section>

    <div style="margin-top: 4px;">
      ${renderAlertBanner({
        variant: 'info',
        title: t(lang, 'digitalTwin.methodologyTitle'),
        description: t(lang, 'digitalTwin.methodologyBody'),
      })}
    </div>
  `;

  container.querySelector('#dt-reset-baseline')?.addEventListener('click', () => {
    const cur = getState().digitalTwin;
    setState((prev) => ({
      ...prev,
      digitalTwin: {
        ...prev.digitalTwin,
        targetSystolicBp: cur.systolicBp,
        adherencePct: 75,
        walkingMinutes: 0,
        smokingCessation: false,
      },
    }));
  });

  let pendingPatch = {};
  const scheduleUpdate = (patch) => {
    pendingPatch = { ...pendingPatch, ...patch };
    const next = { ...getState().digitalTwin, ...pendingPatch };
    updateResultsInPlace(container, next);
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      const merged = { ...pendingPatch };
      pendingPatch = {};
      setState((prev) => ({
        ...prev,
        digitalTwin: { ...prev.digitalTwin, ...merged },
      }));
    }, 350);
  };

  container.querySelector('#dt-age')?.addEventListener('input', (e) => scheduleUpdate({ age: Number(e.target.value) }));
  container.querySelector('#dt-sex')?.addEventListener('change', (e) => scheduleUpdate({ sex: e.target.value }));
  container.querySelector('#dt-tc')?.addEventListener('input', (e) => scheduleUpdate({ totalChol: Number(e.target.value) }));
  container.querySelector('#dt-hdl')?.addEventListener('input', (e) => scheduleUpdate({ hdlChol: Number(e.target.value) }));
  container.querySelector('#dt-smoker')?.addEventListener('change', (e) => scheduleUpdate({ smoker: e.target.checked }));
  container.querySelector('#dt-diabetes')?.addEventListener('change', (e) => scheduleUpdate({ diabetes: e.target.checked }));
  container.querySelector('#dt-cessation')?.addEventListener('change', (e) => scheduleUpdate({ smokingCessation: e.target.checked }));

  container.querySelector('#dt-sbp')?.addEventListener('input', (e) => {
    const val = Number(e.target.value);
    container.querySelector('#dt-sbp-val').textContent = `${val} mmHg`;
    scheduleUpdate({ systolicBp: val });
  });

  container.querySelector('#dt-target-sbp')?.addEventListener('input', (e) => {
    const val = Number(e.target.value);
    container.querySelector('#dt-target-sbp-val').textContent = `${val} mmHg`;
    scheduleUpdate({ targetSystolicBp: val });
  });

  container.querySelector('#dt-adh')?.addEventListener('input', (e) => {
    const val = Number(e.target.value);
    container.querySelector('#dt-adh-val').textContent = `${val}%`;
    scheduleUpdate({ adherencePct: val });
  });

  container.querySelector('#dt-walk')?.addEventListener('input', (e) => {
    const val = Number(e.target.value);
    container.querySelector('#dt-walk-val').textContent = `${val} min/day`;
    scheduleUpdate({ walkingMinutes: val });
  });
}
