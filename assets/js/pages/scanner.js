import { t } from '../i18n.js';
import { icon } from '../icons.js';
import { getState, setState } from '../store.js';
import { getBasePath } from '../api.js';
import {
  escapeHtml,
  renderStatus,
  renderAlertBanner,
  showToast,
} from '../components.js';

let selectedFileMeta = null; // { name, mimeType, base64, dataUrl, ocrText }
let isExtracting = false;
let scanError = null;
let extractedData = null; // { documentType, medications: [], labMarkers: [], unreadableWarning }
let patientConfirmed = false;

export function resetScannerState() {
  selectedFileMeta = null;
  isExtracting = false;
  scanError = null;
  extractedData = null;
  patientConfirmed = false;
}

let tesseractLoader = null;
function loadTesseract() {
  if (window.Tesseract) return Promise.resolve(window.Tesseract);
  if (tesseractLoader) return tesseractLoader;
  tesseractLoader = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';
    script.async = true;
    script.onload = () => {
      if (window.Tesseract) {
        resolve(window.Tesseract);
      } else {
        tesseractLoader = null;
        reject(new Error('OCR unavailable'));
      }
    };
    script.onerror = () => {
      tesseractLoader = null;
      script.remove();
      reject(new Error('OCR library could not be loaded'));
    };
    document.head.appendChild(script);
  });
  return tesseractLoader;
}

async function extractTextFromImage(dataUrl) {
  try {
    const Tesseract = await loadTesseract();
    const res = await Tesseract.recognize(dataUrl, 'eng');
    return String(res?.data?.text || '').trim();
  } catch {
    return '';
  }
}

function generateSampleRxPng() {
  const canvas = document.createElement('canvas');
  canvas.width = 720;
  canvas.height = 460;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.strokeStyle = '#C7D2C0';
  ctx.lineWidth = 2;
  ctx.strokeRect(20, 20, 680, 420);

  ctx.fillStyle = '#252E1A';
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText('COMMUNITY OUTPATIENT CLINIC - SAMPLE RX', 44, 64);

  ctx.fillStyle = '#515E4B';
  ctx.font = '15px sans-serif';
  ctx.fillText('Date: 2026-12-01   |   Department of Internal Medicine', 44, 92);

  ctx.strokeStyle = '#DFE6DA';
  ctx.beginPath();
  ctx.moveTo(44, 112);
  ctx.lineTo(676, 112);
  ctx.stroke();

  ctx.fillStyle = '#4A7B35';
  ctx.font = 'bold 19px sans-serif';
  ctx.fillText('Rx:', 44, 150);

  ctx.fillStyle = '#182214';
  ctx.font = '18px monospace';
  ctx.fillText('1. Tab. Amlodipine 5 mg - Take 1 tablet once daily in morning', 56, 192);
  ctx.fillText('2. Tab. Empagliflozin 10 mg - Take 1 tablet once daily', 56, 234);
  ctx.fillText('3. Lab Note: Fasting Lipid Panel in 8 weeks (LDL goal < 100 mg/dL)', 56, 286);

  ctx.fillStyle = '#515E4B';
  ctx.font = 'italic 14px sans-serif';
  ctx.fillText('Synthetic sample image generated locally for OCR review testing.', 44, 404);

  const dataUrl = canvas.toDataURL('image/png');
  return {
    name: 'sample-prescription.png',
    mimeType: 'image/png',
    dataUrl,
    base64: dataUrl.split(',')[1],
    ocrText: [
      'COMMUNITY OUTPATIENT CLINIC - SAMPLE RX',
      'Date: 2026-12-01 | Department of Internal Medicine',
      'Rx:',
      '1. Tab. Amlodipine 5 mg - Take 1 tablet once daily in morning',
      '2. Tab. Empagliflozin 10 mg - Take 1 tablet once daily',
      '3. Lab Note: Fasting Lipid Panel in 8 weeks (LDL goal < 100 mg/dL)',
    ].join('\n'),
  };
}

function handleFileSelection(file, container, navigate) {
  scanError = null;
  extractedData = null;
  patientConfirmed = false;

  if (!file) return;
  if (file.type !== 'image/jpeg' && file.type !== 'image/png') {
    scanError = 'Unsupported file type. Please choose a JPEG or PNG image.';
    renderScanner(container, navigate);
    return;
  }
  if (file.size > 5 * 1024 * 1024) {
    scanError = 'File exceeds 5 MB limit. Please upload a smaller image.';
    renderScanner(container, navigate);
    return;
  }

  const reader = new FileReader();
  reader.onload = () => {
    const dataUrl = String(reader.result || '');
    selectedFileMeta = {
      name: file.name,
      mimeType: file.type,
      dataUrl,
      base64: dataUrl.split(',')[1] || '',
    };
    renderScanner(container, navigate);
  };
  reader.onerror = () => {
    scanError = 'Could not read the selected image file.';
    renderScanner(container, navigate);
  };
  reader.readAsDataURL(file);
}

async function runExtraction(container, navigate) {
  if (!selectedFileMeta || isExtracting) return;
  const lang = getState().language;

  isExtracting = true;
  scanError = null;
  patientConfirmed = false;
  renderScanner(container, navigate);

  try {
    let ocrText = selectedFileMeta.ocrText || '';
    if (!ocrText && selectedFileMeta.dataUrl) {
      ocrText = await extractTextFromImage(selectedFileMeta.dataUrl);
    }

    const res = await fetch(`${getBasePath()}/api/scan`, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        imageBase64: selectedFileMeta.base64,
        mimeType: selectedFileMeta.mimeType,
        fileName: selectedFileMeta.name,
        ocrText,
        language: lang,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.error || 'Extraction failed.');
    }

    extractedData = {
      documentType: data.documentType || 'prescription',
      medications: Array.isArray(data.medications) ? data.medications : [],
      labMarkers: Array.isArray(data.labMarkers) ? data.labMarkers : [],
      unreadableWarning: data.unreadableWarning || '',
    };
  } catch (err) {
    scanError = err instanceof Error ? err.message : 'Unable to extract document fields.';
  } finally {
    isExtracting = false;
    if (getState().route === 'scanner') {
      renderScanner(container, navigate);
    }
  }
}

function confidenceBadge(lang, conf) {
  if (conf === 'high') return renderStatus('stable', t(lang, 'scanner.confidenceHigh'));
  if (conf === 'low') return renderStatus('danger', t(lang, 'scanner.confidenceLow'));
  return renderStatus('warning', t(lang, 'scanner.confidenceMedium'));
}

export function renderScanner(container, navigate) {
  const lang = getState().language;

  container.innerHTML = `
    <div class="page-header">
      <div>
        <h2 class="page-title">${escapeHtml(t(lang, 'scanner.title'))}</h2>
        <p class="page-subtitle">${escapeHtml(t(lang, 'scanner.subtitle'))}</p>
      </div>
      ${
        selectedFileMeta
          ? `<div class="page-actions">
              <button type="button" class="btn btn-secondary" id="scan-clear-btn">${escapeHtml(t(lang, 'scanner.clearBtn'))}</button>
            </div>`
          : ''
      }
    </div>

    ${
      scanError
        ? `<div style="margin-bottom: 20px;">
            ${renderAlertBanner({
              variant: 'danger',
              title: 'Document extraction issue',
              description: scanError,
            })}
          </div>`
        : ''
    }

    <div class="grid-2col-equal">
      <section class="card" aria-label="Upload prescription or lab document">
        <div class="card-header">
          <div>
            <h3 class="card-title">Upload image (JPEG / PNG)</h3>
            <p class="card-sub">Nothing is saved automatically without your explicit review.</p>
          </div>
        </div>

        ${
          !selectedFileMeta
            ? `
          <div class="dropzone" id="scan-dropzone" tabindex="0" role="button" aria-label="${escapeHtml(t(lang, 'scanner.dropTitle'))}">
            <div style="color: var(--primary);">${icon('upload', 30)}</div>
            <div style="font-weight: 600; font-size: 15px;">${escapeHtml(t(lang, 'scanner.dropTitle'))}</div>
            <p style="font-size: 13px; color: var(--text-secondary); max-width: 44ch;">${escapeHtml(t(lang, 'scanner.dropSub'))}</p>
            <input type="file" id="scan-file-input" accept="image/jpeg,image/png" hidden />
            <div style="display: flex; gap: 10px; flex-wrap: wrap; justify-content: center; margin-top: 8px;">
              <button type="button" class="btn btn-primary" id="scan-browse-btn">${escapeHtml(t(lang, 'scanner.browseBtn'))}</button>
              <button type="button" class="btn btn-secondary" id="scan-sample-btn">${escapeHtml(t(lang, 'scanner.sampleBtn'))}</button>
            </div>
          </div>
        `
            : `
          <div style="display: flex; flex-direction: column; gap: 14px;">
            <img src="${escapeHtml(selectedFileMeta.dataUrl)}" alt="Uploaded medical document preview" class="scan-preview-img" referrerpolicy="no-referrer" />
            <div style="display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;">
              <div class="meta-inline">
                <span class="mono">${escapeHtml(selectedFileMeta.name)}</span>
                <span class="meta-sep" aria-hidden="true">·</span>
                <span>${escapeHtml(selectedFileMeta.mimeType)}</span>
              </div>
              <button type="button" class="btn btn-primary" id="scan-extract-btn" ${isExtracting ? 'disabled' : ''}>
                ${icon('scanner', 16)}
                <span>${escapeHtml(isExtracting ? t(lang, 'scanner.extracting') : t(lang, 'scanner.extractBtn'))}</span>
              </button>
            </div>
          </div>
        `
        }
      </section>

      <section class="card" aria-label="Extracted field verification">
        <div class="card-header">
          <div>
            <h3 class="card-title">${escapeHtml(t(lang, 'scanner.reviewTitle'))}</h3>
            <p class="card-sub">${escapeHtml(t(lang, 'scanner.reviewSub'))}</p>
          </div>
        </div>

        ${
          isExtracting
            ? `
          <div style="display: flex; flex-direction: column; gap: 12px; padding: 12px 0;">
            <div style="font-size: 13.5px; color: var(--text-secondary);">${escapeHtml(t(lang, 'scanner.extracting'))}</div>
            <div class="skeleton-line" style="width: 90%;"></div>
            <div class="skeleton-line" style="width: 72%;"></div>
            <div class="skeleton-line" style="width: 82%;"></div>
          </div>
        `
            : !extractedData
              ? `
          <div style="color: var(--text-secondary); font-size: 14px; padding: 16px 0;">
            Upload a JPEG or PNG document and select <strong>${escapeHtml(t(lang, 'scanner.extractBtn'))}</strong> to inspect extracted medications or lab markers before saving.
          </div>
        `
              : `
          <div style="display: flex; flex-direction: column; gap: 16px;">
            ${
              extractedData.unreadableWarning
                ? renderAlertBanner({
                    variant: 'warning',
                    title: 'Partial or low legibility warning',
                    description: extractedData.unreadableWarning,
                  })
                : ''
            }

            ${
              extractedData.medications.length > 0
                ? `<div>
                    <div class="field-label" style="margin-bottom: 10px;">Extracted medications (editable)</div>
                    <div style="display: flex; flex-direction: column; gap: 14px;">
                      ${extractedData.medications
                        .map(
                          (med, idx) => `
                        <div style="padding-bottom: 14px; border-bottom: 1px solid var(--border);">
                          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px; flex-wrap: wrap; gap: 6px;">
                            <span style="font-weight: 600; font-size: 13.5px;">Item #${idx + 1}</span>
                            ${confidenceBadge(lang, med.confidence)}
                          </div>
                          ${
                            med.uncertainFields && med.uncertainFields.length > 0
                              ? `<p style="font-size: 12.5px; color: var(--warning); margin-bottom: 8px;">Uncertain / missing: ${escapeHtml(med.uncertainFields.join(', '))}</p>`
                              : ''
                          }
                          <div class="form-grid" style="gap: 10px;">
                            <div class="field">
                              <label class="field-label" for="ext-drug-${idx}">Drug name</label>
                              <input class="input" id="ext-drug-${idx}" data-med-idx="${idx}" data-field="drugName" value="${escapeHtml(med.drugName || '')}" />
                            </div>
                            <div class="form-row-2">
                              <div class="field">
                                <label class="field-label" for="ext-dose-${idx}">Dosage</label>
                                <input class="input" id="ext-dose-${idx}" data-med-idx="${idx}" data-field="dosage" placeholder="Verify against Rx" value="${escapeHtml(med.dosage || '')}" />
                              </div>
                              <div class="field">
                                <label class="field-label" for="ext-freq-${idx}">Frequency</label>
                                <input class="input" id="ext-freq-${idx}" data-med-idx="${idx}" data-field="frequency" placeholder="Verify against Rx" value="${escapeHtml(med.frequency || '')}" />
                              </div>
                            </div>
                          </div>
                        </div>
                      `
                        )
                        .join('')}
                    </div>
                  </div>`
                : ''
            }

            ${
              extractedData.labMarkers.length > 0
                ? `<div>
                    <div class="field-label" style="margin-bottom: 10px;">Extracted lab markers (editable)</div>
                    <div style="display: flex; flex-direction: column; gap: 12px;">
                      ${extractedData.labMarkers
                        .map(
                          (lab, idx) => `
                        <div style="padding-bottom: 12px; border-bottom: 1px solid var(--border);">
                          <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 8px;">
                            <span style="font-weight: 600; font-size: 13.5px;">Marker #${idx + 1}</span>
                            ${lab.uncertain ? renderStatus('warning', 'Uncertain value') : confidenceBadge(lang, lab.confidence)}
                          </div>
                          <div class="form-row-2">
                            <div class="field">
                              <label class="field-label" for="ext-lab-name-${idx}">Marker</label>
                              <input class="input" id="ext-lab-name-${idx}" data-lab-idx="${idx}" data-field="markerName" value="${escapeHtml(lab.markerName || '')}" />
                            </div>
                            <div class="field">
                              <label class="field-label" for="ext-lab-val-${idx}">Value & unit</label>
                              <input class="input mono" id="ext-lab-val-${idx}" data-lab-idx="${idx}" data-field="value" value="${escapeHtml(`${lab.value || ''} ${lab.unit || ''}`.trim())}" />
                            </div>
                          </div>
                        </div>
                      `
                        )
                        .join('')}
                    </div>
                  </div>`
                : ''
            }

            ${
              extractedData.medications.length === 0 && extractedData.labMarkers.length === 0
                ? renderAlertBanner({
                    variant: 'warning',
                    title: 'No structured items found',
                    description: 'The image may not contain legible medication or lab entries. Try a clearer, well-lit photo.',
                  })
                : `
              <label class="checkbox-row">
                <input type="checkbox" id="scan-confirm-check" ${patientConfirmed ? 'checked' : ''} />
                <span>${escapeHtml(t(lang, 'scanner.confirmCheckbox'))}</span>
              </label>

              <div style="display: flex; gap: 10px; flex-wrap: wrap;">
                ${
                  extractedData.medications.length > 0
                    ? `<button type="button" class="btn btn-primary" id="scan-save-meds" ${patientConfirmed ? '' : 'disabled'}>
                        ${escapeHtml(t(lang, 'scanner.saveToMeds'))}
                      </button>`
                    : ''
                }
                <button type="button" class="btn btn-secondary" id="scan-save-records" ${patientConfirmed ? '' : 'disabled'}>
                  ${escapeHtml(t(lang, 'scanner.saveToRecords'))}
                </button>
              </div>
            `
            }
          </div>
        `
        }
      </section>
    </div>
  `;

  const fileInput = container.querySelector('#scan-file-input');
  const dropzone = container.querySelector('#scan-dropzone');

  container.querySelector('#scan-browse-btn')?.addEventListener('click', (e) => {
    e.stopPropagation();
    fileInput?.click();
  });

  container.querySelector('#scan-sample-btn')?.addEventListener('click', (e) => {
    e.stopPropagation();
    const sample = generateSampleRxPng();
    if (sample) {
      selectedFileMeta = sample;
      scanError = null;
      extractedData = null;
      patientConfirmed = false;
      renderScanner(container, navigate);
    }
  });

  dropzone?.addEventListener('click', () => fileInput?.click());
  dropzone?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      fileInput?.click();
    }
  });
  dropzone?.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropzone.classList.add('is-dragover');
  });
  dropzone?.addEventListener('dragleave', () => dropzone.classList.remove('is-dragover'));
  dropzone?.addEventListener('drop', (e) => {
    e.preventDefault();
    dropzone.classList.remove('is-dragover');
    const file = e.dataTransfer?.files?.[0];
    if (file) handleFileSelection(file, container, navigate);
  });

  fileInput?.addEventListener('change', (e) => {
    const file = e.target.files?.[0];
    if (file) handleFileSelection(file, container, navigate);
  });

  container.querySelector('#scan-clear-btn')?.addEventListener('click', () => {
    selectedFileMeta = null;
    extractedData = null;
    scanError = null;
    patientConfirmed = false;
    renderScanner(container, navigate);
  });

  container.querySelector('#scan-extract-btn')?.addEventListener('click', () => void runExtraction(container, navigate));

  container.querySelectorAll('[data-med-idx]').forEach((input) => {
    input.addEventListener('input', (e) => {
      const idx = Number(input.dataset.medIdx);
      const field = input.dataset.field;
      if (extractedData?.medications[idx]) {
        extractedData.medications[idx][field] = e.target.value;
      }
    });
  });

  container.querySelectorAll('[data-lab-idx]').forEach((input) => {
    input.addEventListener('input', (e) => {
      const idx = Number(input.dataset.labIdx);
      const field = input.dataset.field;
      if (extractedData?.labMarkers[idx]) {
        extractedData.labMarkers[idx][field] = e.target.value;
        if (field === 'value') {
          extractedData.labMarkers[idx].unit = '';
        }
      }
    });
  });

  container.querySelector('#scan-confirm-check')?.addEventListener('change', (e) => {
    patientConfirmed = e.target.checked;
    const medsBtn = container.querySelector('#scan-save-meds');
    const recBtn = container.querySelector('#scan-save-records');
    if (medsBtn) medsBtn.disabled = !patientConfirmed;
    if (recBtn) recBtn.disabled = !patientConfirmed;
  });

  container.querySelector('#scan-save-meds')?.addEventListener('click', () => {
    if (!patientConfirmed || !extractedData?.medications.length) return;
    const stamp = new Date().toISOString().slice(0, 16).replace('T', ' ');
    const validMeds = extractedData.medications.filter((m) => m.drugName && m.drugName.trim());
    if (validMeds.length === 0) {
      showToast('Please enter at least one medication name before saving.');
      return;
    }

    setState((prev) => ({
      ...prev,
      medications: [
        ...validMeds.map((m, idx) => ({
          id: `med-${Date.now()}-${idx}`,
          name: m.drugName.trim(),
          dosage: (m.dosage || 'Verify dosage').trim(),
          frequency: (m.frequency || 'Verify schedule').trim(),
          nextDose: 'Check prescription label',
          active: true,
          patientConfirmed: true,
          adherencePct: 100,
          takenToday: false,
          lastUpdated: stamp,
          labelWarnings: 'Added via scanned document and confirmed by patient.',
          questions: ['Confirm exact timing and duration with your prescribing clinician.'],
        })),
        ...prev.medications,
      ],
      records: [
        {
          id: `rec-${Date.now()}`,
          date: stamp,
          title: `Scanned prescription confirmed (${validMeds.map((m) => m.drugName.trim()).join(', ')})`,
          category: 'medication',
          source: 'scanned',
          details: validMeds.map((m) => `${m.drugName} ${m.dosage} - ${m.frequency}`).join(' | '),
          flagged: false,
          confirmed: true,
        },
        ...prev.records,
      ],
    }));

    resetScannerState();
    showToast('Confirmed medications saved.');
    if (typeof navigate === 'function') navigate('medications');
  });

  container.querySelector('#scan-save-records')?.addEventListener('click', () => {
    if (!patientConfirmed || !extractedData) return;
    const stamp = new Date().toISOString().slice(0, 16).replace('T', ' ');
    const summaryParts = [
      ...extractedData.medications.map((m) => `${m.drugName} ${m.dosage} (${m.frequency})`),
      ...extractedData.labMarkers.map((l) => `${l.markerName}: ${l.value} ${l.unit}`.trim()),
    ].filter(Boolean);

    setState((prev) => ({
      ...prev,
      records: [
        {
          id: `rec-${Date.now()}`,
          date: stamp,
          title: `Confirmed scanned document (${extractedData.documentType || 'medical document'})`,
          category: extractedData.labMarkers.length > 0 ? 'lab' : 'medication',
          source: 'scanned',
          details: summaryParts.join(' · ') || 'Confirmed by patient.',
          flagged: false,
          confirmed: true,
        },
        ...prev.records,
      ],
    }));

    resetScannerState();
    showToast('Scanned summary saved to Health Records.');
    if (typeof navigate === 'function') navigate('records');
  });
}
