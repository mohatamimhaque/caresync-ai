import { t } from '../i18n.js';
import { icon } from '../icons.js';
import { getState, setState, applyBackendState } from '../store.js';
import { getBasePath } from '../api.js';
import { redactPII } from '../privacy.js';
import {
  escapeHtml,
  renderAlertBanner,
  openModal,
  closeModal,
  showToast,
} from '../components.js';

let isSending = false;
let lastError = null;
let lastFailedDraft = '';
let lastAnimatedMsgId = null;

export function resetChatState() {
  isSending = false;
  lastError = null;
  lastFailedDraft = '';
  lastAnimatedMsgId = null;
}

/**
 * Safely formats rich clinical Markdown from Groq into styled HTML:
 * supports headings, paragraphs, highlights (==...==), strong (**...**),
 * small (<small>...</small>), superscript (^...^), subscript (~...~),
 * inline code (`...`), bullet lists, numbered lists, and Markdown tables.
 */
function formatInlineRich(escapedText) {
  let s = escapedText;
  // Restore safe <small>...</small> tags
  s = s.replace(/&lt;small&gt;([\s\S]+?)&lt;\/small&gt;/gi, '<small class="chat-small">$1</small>');
  // Highlight ==text==
  s = s.replace(/==(.+?)==/g, '<mark class="chat-highlight">$1</mark>');
  // Inline code `text`
  s = s.replace(/`([^`]+)`/g, '<code class="chat-code">$1</code>');
  // Strong **text**
  s = s.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');
  // Italic *text* (avoid matching inside bold)
  s = s.replace(/(^|[^*])\*([^*]+)\*(?!\*)/g, '$1<em>$2</em>');
  // Superscript ^text^
  s = s.replace(/\^([^\s^]{1,12})\^/g, '<sup class="chat-sup">$1</sup>');
  // Subscript ~text~
  s = s.replace(/~([^\s~]{1,12})~/g, '<sub class="chat-sub">$1</sub>');
  return s;
}

function renderRichClinicalMarkdown(raw) {
  const escaped = escapeHtml(String(raw || ''));
  const lines = escaped.split(/\r?\n/);
  let html = '';
  let i = 0;

  while (i < lines.length) {
    const trimmed = lines[i].trim();
    if (!trimmed) {
      i++;
      continue;
    }

    // Markdown Table detection: header row + separator row (|---|---|)
    if (
      trimmed.includes('|') &&
      i + 1 < lines.length &&
      /^\|?[\s:-]+\|[\s|:-]+$/.test(lines[i + 1].trim())
    ) {
      const parseRow = (rowStr) =>
        rowStr
          .trim()
          .replace(/^\|/, '')
          .replace(/\|$/, '')
          .split('|')
          .map((cell) => formatInlineRich(cell.trim()));

      const headers = parseRow(trimmed);
      i += 2; // skip header & separator
      const rows = [];
      while (i < lines.length && lines[i].trim().includes('|') && lines[i].trim() !== '') {
        rows.push(parseRow(lines[i]));
        i++;
      }

      html += `
        <div class="chat-table-wrap">
          <table class="chat-table">
            <thead>
              <tr>${headers.map((h) => `<th>${h}</th>`).join('')}</tr>
            </thead>
            <tbody>
              ${rows
                .map(
                  (r) =>
                    `<tr>${headers
                      .map((_, idx) => `<td>${r[idx] ?? ''}</td>`)
                      .join('')}</tr>`
                )
                .join('')}
            </tbody>
          </table>
        </div>
      `;
      continue;
    }

    // Headings (#, ##, ###)
    const headingMatch = trimmed.match(/^#{1,4}\s+(.+)$/);
    if (headingMatch) {
      html += `<h4 class="chat-md-heading">${formatInlineRich(headingMatch[1])}</h4>`;
      i++;
      continue;
    }

    // Unordered bullet list
    if (/^(?:[-*•])\s+/.test(trimmed)) {
      html += '<ul class="chat-ul">';
      while (i < lines.length && /^(?:[-*•])\s+/.test(lines[i].trim())) {
        const item = lines[i].trim().replace(/^(?:[-*•])\s+/, '');
        html += `<li>${formatInlineRich(item)}</li>`;
        i++;
      }
      html += '</ul>';
      continue;
    }

    // Ordered numbered list
    if (/^\d+\.\s+/.test(trimmed)) {
      html += '<ol class="chat-ol">';
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        const item = lines[i].trim().replace(/^\d+\.\s+/, '');
        html += `<li>${formatInlineRich(item)}</li>`;
        i++;
      }
      html += '</ol>';
      continue;
    }

    // Paragraph (collect consecutive plain lines)
    const paraLines = [];
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !/^#{1,4}\s+/.test(lines[i].trim()) &&
      !/^(?:[-*•])\s+/.test(lines[i].trim()) &&
      !/^\d+\.\s+/.test(lines[i].trim()) &&
      !(lines[i].trim().includes('|') && i + 1 < lines.length && /^\|?[\s:-]+\|[\s|:-]+$/.test(lines[i + 1].trim()))
    ) {
      paraLines.push(formatInlineRich(lines[i].trim()));
      i++;
    }
    html += `<p>${paraLines.join('<br />')}</p>`;
  }

  return html || `<p>${formatInlineRich(escaped)}</p>`;
}

function openPrivacyInspector(audit) {
  const state = getState();
  const lang = state.language;
  openModal({
    title: t(lang, 'chat.privacyInspector'),
    bodyHtml: `
      <div style="display: flex; flex-direction: column; gap: 14px;">
        <p style="font-size: 13.5px; color: var(--text-secondary);">
          CareSync AI strips personal identifiers from your prompt before sending it to Groq AI. Below is the exact anonymized payload transmitted.
        </p>
        <div class="card" style="padding: 14px; background: var(--background); box-shadow: none;">
          <div style="font-size: 12px; font-weight: 600; color: var(--text-secondary); margin-bottom: 6px;">Redaction Summary</div>
          <div style="font-size: 14px;">
            <strong class="num">${audit?.redactionCount || 0}</strong> identifier(s) redacted
            ${audit?.categories?.length ? `(${escapeHtml(audit.categories.join(', '))})` : '(none detected)'}
          </div>
        </div>
        <div class="field">
          <div class="field-label">Sanitized Payload Sent to Groq AI</div>
          <div class="mono" style="font-size: 13px; background: var(--background); border: 1px solid var(--border); border-radius: 8px; padding: 12px; white-space: pre-wrap;">${escapeHtml(audit?.sanitizedText || '')}</div>
        </div>
      </div>
    `,
    footerHtml: `<button type="button" class="btn btn-primary" id="priv-close">${escapeHtml(t(lang, 'common.close'))}</button>`,
    onMount: () => {
      document.getElementById('priv-close')?.addEventListener('click', closeModal);
    },
  });
}

async function sendChatPrompt(text, container) {
  if (isSending || !text.trim()) return;
  const state = getState();
  const lang = state.language;
  const existingThread = state.chatThreads.find((th) => th.id === state.activeThreadId) || state.chatThreads[0] || null;
  const pendingThreadId = existingThread ? existingThread.id : `thread-pending-${Date.now()}`;
  const existingHistory = existingThread ? existingThread.messages : [];

  const audit = state.settings.piiRedactionEnabled
    ? redactPII(text.trim(), state.profile)
    : { sanitizedText: text.trim(), redactionCount: 0, categories: [] };

  const stamp = new Date().toTimeString().slice(0, 5);
  const userMsg = {
    id: `m-${Date.now()}`,
    role: 'user',
    text: text.trim(),
    timestamp: stamp,
    privacyAudit: audit,
  };

  lastError = null;
  lastFailedDraft = '';
  isSending = true;

  // Optimistic UI render while Groq responds (do not trigger PUT /api/state; POST /api/chat is authoritative)
  setState((prev) => {
    if (existingThread) {
      return {
        ...prev,
        chatThreads: prev.chatThreads.map((th) =>
          th.id === existingThread.id
            ? {
                ...th,
                updatedAt: 'Just now',
                messages: [...th.messages, userMsg],
              }
            : th
        ),
      };
    }
    return {
      ...prev,
      activeThreadId: pendingThreadId,
      chatThreads: [
        {
          id: pendingThreadId,
          sessionKey: '',
          title: lang === 'bn' ? 'নতুন স্বাস্থ্য সেশন' : 'New Health Session',
          updatedAt: 'Just now',
          messages: [userMsg],
        },
        ...prev.chatThreads,
      ],
    };
  }, { sync: false });

  try {
    const res = await fetch(`${getBasePath()}/api/chat`, {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        threadId: existingThread ? existingThread.id : '',
        rawMessage: text.trim(),
        message: audit.sanitizedText,
        privacyAudit: audit,
        history: existingHistory.slice(-8).map((m) => ({
          role: m.role,
          text: m.privacyAudit?.sanitizedText || m.text,
        })),
        language: lang,
      }),
    });

    const data = await res.json();
    if (!res.ok || data.ok === false) {
      throw new Error(data.error || 'Unable to process Groq AI request.');
    }

    if (data.state) {
      const updatedThread = data.state.chatThreads?.find((th) => th.id === data.threadId);
      const lastMsg = updatedThread?.messages?.[updatedThread.messages.length - 1];
      lastAnimatedMsgId = lastMsg?.id || null;
      applyBackendState(data.state, 'chat');
    }
  } catch (err) {
    lastError = err instanceof Error ? err.message : 'Network error';
    lastFailedDraft = text.trim();
    // Roll back optimistic user message so Retry never creates duplicates
    setState((prev) => {
      if (existingThread) {
        return {
          ...prev,
          chatThreads: prev.chatThreads.map((th) =>
            th.id === existingThread.id
              ? { ...th, messages: th.messages.filter((m) => m.id !== userMsg.id) }
              : th
          ),
        };
      }
      return {
        ...prev,
        chatThreads: prev.chatThreads.filter((th) => th.id !== pendingThreadId),
        activeThreadId: prev.chatThreads.find((th) => th.id !== pendingThreadId)?.id || null,
      };
    }, { sync: false });
  } finally {
    isSending = false;
    if (getState().route === 'chat') {
      renderChat(container);
    }
  }
}

export function renderChat(container) {
  const state = getState();
  const lang = state.language;
  const activeThread =
    state.chatThreads.find((th) => th.id === state.activeThreadId) || state.chatThreads[0] || null;

  const messages = activeThread?.messages || [];

  const messagesHtml = messages.length > 0
    ? messages
        .map((msg, msgIdx) => {
          const isLatestMsg = msgIdx === messages.length - 1;
          const animClass = msg.id === lastAnimatedMsgId ? 'chat-msg-animate' : '';

          if (msg.role === 'user') {
            return `
              <div class="chat-msg chat-msg-user">
                <div class="chat-bubble">${escapeHtml(msg.text)}</div>
                <div class="meta-inline">
                  <span class="num">${escapeHtml(msg.timestamp)}</span>
                </div>
              </div>
            `;
          }

          const followUps = Array.isArray(msg.suggestedFollowUps) && msg.suggestedFollowUps.length > 0
            ? msg.suggestedFollowUps
            : (isLatestMsg && Array.isArray(msg.questionsForClinician) ? msg.questionsForClinician.slice(0, 3) : []);

          return `
            <div class="chat-msg chat-msg-assistant ${animClass}">
              <div class="chat-bubble chat-assistant-card">
                <div class="chat-assistant-head">
                  <div class="chat-assistant-brand">
                    <span class="chat-ai-avatar" aria-hidden="true">
                      <span class="material-symbols-outlined" style="font-size: 16px;">auto_awesome</span>
                    </span>
                    <span class="chat-ai-name">CareSync AI</span>
                    <span class="chat-provider-pill">Groq AI</span>
                  </div>
                  <span class="meta-inline num">${escapeHtml(msg.timestamp)}</span>
                </div>

                ${
                  msg.emergencyEscalation?.triggered
                    ? `<div style="margin-bottom: 12px;">${renderAlertBanner({
                        variant: 'danger',
                        title: t(lang, 'chat.emergencyTitle'),
                        description: t(lang, 'chat.emergencyDesc'),
                      })}</div>`
                    : ''
                }

                <div class="chat-prose">${renderRichClinicalMarkdown(msg.text)}</div>

                ${
                  msg.contextReferenced && msg.contextReferenced.length > 0
                    ? `<div class="chat-context-bar">
                        <span class="chat-context-label">${escapeHtml(t(lang, 'chat.contextUsed'))}:</span>
                        <div class="chat-context-pills">
                          ${msg.contextReferenced.map((ref) => `<span class="chat-context-pill">${escapeHtml(ref)}</span>`).join('')}
                        </div>
                      </div>`
                    : ''
                }

                ${
                  msg.safetyWarning
                    ? `<div class="chat-safety-note">
                        ${icon('alert-triangle', 15)}
                        <span>${escapeHtml(msg.safetyWarning)}</span>
                      </div>`
                    : ''
                }

                ${
                  msg.questionsForClinician && msg.questionsForClinician.length > 0
                    ? `<div class="chat-clinician-box">
                        <div class="chat-clinician-title">
                          <span class="material-symbols-outlined" style="font-size: 16px;" aria-hidden="true">stethoscope</span>
                          <span>${escapeHtml(t(lang, 'chat.questionsTitle'))}</span>
                        </div>
                        <ul class="chat-clinician-list">
                          ${msg.questionsForClinician.map((q) => `<li>${escapeHtml(q)}</li>`).join('')}
                        </ul>
                      </div>`
                    : ''
                }

                ${
                  isLatestMsg && followUps.length > 0 && !isSending
                    ? `<div class="chat-followups-box">
                        <div class="chat-followups-label">
                          <span class="material-symbols-outlined" style="font-size: 15px;" aria-hidden="true">bolt</span>
                          <span>${lang === 'bn' ? 'পরবর্তী প্রস্তাবিত প্রশ্ন (ক্লিক করে জিজ্ঞাসা করুন)' : 'Suggested next questions'}</span>
                        </div>
                        <div class="chat-followup-chips">
                          ${followUps
                            .map(
                              (q) => `
                            <button type="button" class="chat-followup-chip" data-followup="${escapeHtml(q.replace(/[~^]/g, ''))}">
                              <span>${formatInlineRich(escapeHtml(q))}</span>
                              <span class="material-symbols-outlined chat-chip-arrow" aria-hidden="true">arrow_forward</span>
                            </button>
                          `
                            )
                            .join('')}
                        </div>
                      </div>`
                    : ''
                }
              </div>

              <div class="meta-inline">
                <button type="button" class="btn-ghost btn-sm" style="padding: 2px 6px; min-height: 26px;" data-inspect-msg="${escapeHtml(msg.id)}">
                  ${icon('shield', 13)}
                  <span>${escapeHtml(t(lang, 'chat.privacyInspector'))}</span>
                </button>
                <span class="meta-sep" aria-hidden="true">·</span>
                <span>${escapeHtml(t(lang, 'chat.disclaimer'))}</span>
              </div>
            </div>
          `;
        })
        .join('')
    : `
      <div class="chat-empty-hero">
        <div class="chat-empty-badge">
          <span class="material-symbols-outlined" style="font-size: 16px;" aria-hidden="true">auto_awesome</span>
          <span>Powered by Groq AI · Live MySQL Health Context</span>
        </div>
        <h3 class="chat-empty-title">${escapeHtml(t(lang, 'chat.emptyTitle'))}</h3>
        <p class="chat-empty-sub">${escapeHtml(t(lang, 'chat.emptySub'))}</p>
        <div class="chat-prompts-grid">
          ${t(lang, 'chat.prompts')
            .map(
              (prompt) => `
                <button type="button" class="starter-prompt-btn" data-starter="${escapeHtml(prompt)}">
                  <span>${escapeHtml(prompt)}</span>
                  <span class="material-symbols-outlined chat-chip-arrow" aria-hidden="true">arrow_forward</span>
                </button>
              `
            )
            .join('')}
        </div>
      </div>
    `;

  const loadingHtml = isSending
    ? `
      <div class="chat-msg chat-msg-assistant chat-msg-animate" aria-live="polite">
        <div class="chat-bubble chat-assistant-card chat-thinking-card">
          <div class="chat-assistant-head">
            <div class="chat-assistant-brand">
              <span class="chat-ai-avatar chat-ai-avatar-pulse" aria-hidden="true">
                <span class="material-symbols-outlined" style="font-size: 16px;">auto_awesome</span>
              </span>
              <span class="chat-ai-name">CareSync AI</span>
              <span class="chat-provider-pill">Groq AI</span>
            </div>
            <div class="chat-typing-dots" aria-hidden="true">
              <span></span><span></span><span></span>
            </div>
          </div>
          <div class="chat-thinking-label">${lang === 'bn' ? 'Groq AI আপনার স্বাস্থ্য তথ্য বিশ্লেষণ করছে...' : 'Analyzing your database health profile with Groq AI...'}</div>
          <div class="skeleton-line" style="width: 88%; margin-bottom: 8px;"></div>
          <div class="skeleton-line" style="width: 72%; margin-bottom: 8px;"></div>
          <div class="skeleton-line" style="width: 54%;"></div>
        </div>
      </div>
    `
    : '';

  const errorHtml = lastError
    ? renderAlertBanner({
        variant: 'danger',
        title: t(lang, 'chat.errorTitle'),
        description: lastError,
        actionHtml: lastFailedDraft
          ? `<button type="button" class="btn btn-sm btn-secondary" id="chat-retry-btn">${escapeHtml(t(lang, 'common.retry'))}</button>`
          : '',
      })
    : '';

  container.innerHTML = `
    <div class="page-header">
      <div>
        <h2 class="page-title">${escapeHtml(t(lang, 'chat.title'))}</h2>
        <p class="page-subtitle">${escapeHtml(t(lang, 'chat.subtitle'))}</p>
      </div>
      <div class="page-actions">
        <button type="button" class="btn btn-primary" id="chat-new-thread">
          ${icon('plus', 17)}
          <span>${escapeHtml(t(lang, 'chat.newThread'))}</span>
        </button>
      </div>
    </div>

    <div class="chat-layout">
      <aside class="card chat-sidebar-card" aria-label="Conversation history">
        <div class="chat-sidebar-head">
          <span>${escapeHtml(t(lang, 'chat.threadsTitle'))}</span>
          <span class="chat-thread-count num">${state.chatThreads.length}</span>
        </div>
        <div class="chat-thread-list">
          ${
            state.chatThreads.length === 0
              ? `<p class="chat-sidebar-empty">${lang === 'bn' ? 'এখনও কোনো সেশন নেই। প্রশ্ন করে নতুন সেশন শুরু করুন।' : 'No sessions yet. Ask a question to auto-create a session.'}</p>`
              : state.chatThreads
                  .map(
                    (th) => `
                  <button
                    type="button"
                    class="chat-thread-btn ${th.id === activeThread?.id ? 'is-active' : ''}"
                    data-thread-id="${escapeHtml(th.id)}"
                  >
                    <span class="chat-thread-title">${escapeHtml(th.title)}</span>
                    <span class="chat-thread-meta">${escapeHtml(th.updatedAt)} · <span class="num">${th.messages.length} msgs</span>${th.sessionKey ? ` · <span class="mono">${escapeHtml(th.sessionKey.slice(0, 14))}</span>` : ''}</span>
                  </button>
                `
                  )
                  .join('')
          }
        </div>
      </aside>

      <section class="card chat-main-card" aria-label="Chat workspace">
        <div class="chat-topbar">
          <div class="meta-inline">
            ${icon('shield', 15)}
            <span>${state.settings.piiRedactionEnabled ? 'PII redaction active' : 'PII redaction paused'}</span>
            ${activeThread?.sessionKey ? `<span class="meta-sep" aria-hidden="true">·</span><span class="chat-session-pill mono">${escapeHtml(activeThread.sessionKey)}</span>` : ''}
          </div>
          ${activeThread ? `<button type="button" class="btn btn-sm btn-secondary" id="chat-clear-thread">${lang === 'bn' ? 'মুছুন' : 'Delete'}</button>` : ''}
        </div>

        <div class="chat-messages" id="chat-messages-scroll">
          ${messagesHtml}
          ${loadingHtml}
          ${errorHtml}
        </div>

        <form id="chat-composer-form" class="chat-composer">
          <div class="chat-composer-row">
            <textarea
              id="chat-input"
              class="textarea chat-textarea"
              rows="2"
              placeholder="${escapeHtml(t(lang, 'chat.placeholder'))}"
              aria-label="Message CareSync AI"
              ${isSending ? 'disabled' : ''}
            ></textarea>
            <button type="submit" class="btn btn-primary chat-send-btn" ${isSending ? 'disabled' : ''}>
              ${icon('send', 16)}
              <span>${escapeHtml(t(lang, 'chat.send'))}</span>
            </button>
          </div>
          <div class="chat-composer-foot">
            <span>${escapeHtml(t(lang, 'chat.disclaimer'))}</span>
          </div>
        </form>
      </section>
    </div>
  `;

  const scrollBox = container.querySelector('#chat-messages-scroll');
  if (scrollBox) {
    scrollBox.scrollTo({ top: scrollBox.scrollHeight, behavior: 'smooth' });
  }

  container.querySelector('#chat-new-thread')?.addEventListener('click', async () => {
    try {
      const res = await fetch(`${getBasePath()}/api/chat?action=new`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ language: lang }),
      });
      const json = await res.json();
      if (res.ok && json?.data?.state) {
        applyBackendState(json.data.state, 'chat');
      }
    } catch {
      showToast('Unable to start new session.');
    }
  });

  container.querySelector('#chat-clear-thread')?.addEventListener('click', async () => {
    if (!activeThread) return;
    try {
      const res = await fetch(`${getBasePath()}/api/chat?threadId=${encodeURIComponent(activeThread.id)}`, {
        method: 'DELETE',
        credentials: 'same-origin',
      });
      const json = await res.json();
      if (res.ok && json?.data?.state) {
        applyBackendState(json.data.state, 'chat');
      }
      showToast('Conversation deleted.');
    } catch {
      showToast('Unable to delete conversation.');
    }
  });

  container.querySelectorAll('[data-thread-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      lastAnimatedMsgId = null;
      setState((prev) => ({ ...prev, activeThreadId: btn.dataset.threadId }), { sync: false });
    });
  });

  container.querySelectorAll('[data-starter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      void sendChatPrompt(btn.dataset.starter, container);
    });
  });

  container.querySelectorAll('[data-followup]').forEach((btn) => {
    btn.addEventListener('click', () => {
      void sendChatPrompt(btn.dataset.followup, container);
    });
  });

  container.querySelectorAll('[data-inspect-msg]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const msg = activeThread?.messages.find((m) => m.id === btn.dataset.inspectMsg);
      if (msg?.privacyAudit) {
        openPrivacyInspector(msg.privacyAudit);
      }
    });
  });

  container.querySelector('#chat-retry-btn')?.addEventListener('click', () => {
    if (lastFailedDraft) {
      void sendChatPrompt(lastFailedDraft, container);
    }
  });

  container.querySelector('#chat-composer-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const input = container.querySelector('#chat-input');
    const val = input?.value || '';
    if (!val.trim()) return;
    input.value = '';
    void sendChatPrompt(val, container);
  });

  container.querySelector('#chat-input')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      container.querySelector('#chat-composer-form')?.requestSubmit();
    }
  });
}
