// Transport ERP Flow Assistant — native Frappe Island module for flow_launcher.bundle.
// Connects directly to /api/method/frappe.flow.chat (backed by live Neon PostgreSQL data).

const QUICK_PROMPTS = [
  'Fleet summary',
  'Pending bills',
  'Active trips',
  'Drivers',
  'Overdue invoices',
  'Assets & value',
  'Bank balance',
  'Open ToDos',
];

const CSS = `
  :host, * { box-sizing: border-box; }
  .wrap {
    display: flex;
    flex-direction: column;
    height: 100%;
    font: 13px/1.45 InterVariable, Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
    color: var(--ink-gray-9, #171717);
    background: var(--surface-base, #ffffff);
  }
  :host([data-theme="dark"]) .wrap {
    color: var(--ink-gray-9, #f5f5f5);
    background: var(--surface-base, #171717);
  }
  .header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    height: 48px;
    padding: 0 14px;
    border-bottom: 1px solid var(--outline-gray-1, rgba(128,128,128,0.2));
    flex-shrink: 0;
  }
  .title-group {
    display: flex;
    align-items: center;
    gap: 8px;
    font-weight: 600;
    font-size: 13.5px;
  }
  .dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: #16a34a;
    flex-shrink: 0;
  }
  .badge {
    font-size: 10.5px;
    font-weight: 500;
    padding: 2px 6px;
    border-radius: 999px;
    background: var(--surface-gray-2, rgba(128,128,128,0.14));
    color: var(--ink-gray-7, #525252);
  }
  :host([data-theme="dark"]) .badge {
    color: var(--ink-gray-6, #a3a3a3);
  }
  .header-actions {
    display: flex;
    align-items: center;
    gap: 4px;
  }
  .icon-btn {
    border: 0;
    background: transparent;
    color: var(--ink-gray-6, #737373);
    cursor: pointer;
    padding: 5px 8px;
    border-radius: 6px;
    font: inherit;
    font-size: 12px;
  }
  .icon-btn:hover {
    background: var(--surface-gray-2, rgba(128,128,128,0.14));
    color: inherit;
  }
  .messages {
    flex: 1;
    overflow-y: auto;
    padding: 14px;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  .empty-state {
    padding: 12px 4px;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  .empty-state h3 {
    margin: 0;
    font-size: 15px;
    font-weight: 600;
  }
  .empty-state p {
    margin: 0;
    color: var(--ink-gray-6, #737373);
    font-size: 12.5px;
  }
  .chips {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }
  .chip {
    border: 1px solid var(--outline-gray-2, rgba(128,128,128,0.28));
    background: var(--surface-gray-1, rgba(128,128,128,0.06));
    color: inherit;
    padding: 5px 10px;
    border-radius: 999px;
    font: inherit;
    font-size: 12px;
    cursor: pointer;
    transition: background 120ms ease;
  }
  .chip:hover {
    background: var(--surface-gray-2, rgba(128,128,128,0.16));
  }
  .msg {
    max-width: 92%;
    padding: 9px 12px;
    border-radius: 10px;
    word-wrap: break-word;
    line-height: 1.5;
  }
  .msg.user {
    align-self: flex-end;
    background: #171717;
    color: #ffffff;
    border-bottom-right-radius: 3px;
  }
  :host([data-theme="dark"]) .msg.user {
    background: #2e2e2e;
    color: #fafafa;
  }
  .msg.bot {
    align-self: flex-start;
    background: var(--surface-gray-1, rgba(128,128,128,0.09));
    border: 1px solid var(--outline-gray-1, rgba(128,128,128,0.14));
    border-bottom-left-radius: 3px;
  }
  .msg.bot pre, .msg.bot .body {
    margin: 0;
    white-space: pre-wrap;
    font-family: inherit;
  }
  .msg-line { margin: 2px 0; }
  .msg-title { font-weight: 600; margin-bottom: 4px; }
  .links {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    margin-top: 8px;
  }
  .link-btn {
    border: 1px solid var(--outline-gray-2, rgba(128,128,128,0.28));
    background: var(--surface-base, #fff);
    color: #2563eb;
    padding: 3px 9px;
    border-radius: 6px;
    font: inherit;
    font-size: 11.5px;
    font-weight: 500;
    cursor: pointer;
    text-decoration: none;
  }
  :host([data-theme="dark"]) .link-btn {
    background: #232323;
    color: #60a5fa;
  }
  .link-btn:hover {
    text-decoration: underline;
  }
  .typing {
    color: var(--ink-gray-6, #737373);
    font-size: 12px;
    font-style: italic;
    padding: 2px 4px;
  }
  .composer {
    padding: 10px 12px 12px;
    border-top: 1px solid var(--outline-gray-1, rgba(128,128,128,0.2));
    flex-shrink: 0;
  }
  .input-box {
    display: flex;
    align-items: flex-end;
    gap: 8px;
    border: 1px solid var(--outline-gray-2, rgba(128,128,128,0.32));
    border-radius: 10px;
    padding: 6px 8px;
    background: var(--surface-gray-1, rgba(128,128,128,0.05));
  }
  textarea {
    flex: 1;
    border: 0;
    outline: 0;
    background: transparent;
    color: inherit;
    resize: none;
    min-height: 22px;
    max-height: 110px;
    font: inherit;
    line-height: 1.4;
    padding: 2px 0;
  }
  .send-btn {
    border: 0;
    background: #171717;
    color: #ffffff;
    border-radius: 7px;
    padding: 5px 11px;
    font: inherit;
    font-size: 12px;
    font-weight: 500;
    cursor: pointer;
    flex-shrink: 0;
  }
  :host([data-theme="dark"]) .send-btn {
    background: #f5f5f5;
    color: #171717;
  }
  .send-btn:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }
  .hint {
    margin-top: 5px;
    font-size: 11px;
    color: var(--ink-gray-6, #737373);
    display: flex;
    justify-content: space-between;
  }
`;

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatText(text) {
  return escapeHtml(text)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/`([^`]+)`/g, '<code style="font-size:12px;padding:1px 4px;border-radius:4px;background:rgba(128,128,128,0.16);">$1</code>')
    .replace(/\n/g, '<br>');
}

function syncTheme(islandEl) {
  const t = document.documentElement.getAttribute('data-theme') || 'light';
  islandEl.setAttribute('data-theme', t === 'dark' ? 'dark' : 'light');
}

export async function mount(container, { host = {}, props = {} } = {}) {
  const islandEl = document.createElement('div');
  islandEl.className = 'frappe-island';
  islandEl.style.height = '100%';
  islandEl.style.width = '100%';
  const shadow = islandEl.attachShadow({ mode: 'open' });
  syncTheme(islandEl);

  const observer = new MutationObserver(() => syncTheme(islandEl));
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

  shadow.innerHTML = `
    <style>${CSS}</style>
    <div class="wrap">
      <div class="header">
        <div class="title-group">
          <span class="dot" title="Connected to live Neon DB"></span>
          <span>Flow Assistant</span>
          <span class="badge">Live Data</span>
        </div>
        <div class="header-actions">
          <button class="icon-btn js-clear" title="Clear chat">Clear</button>
          <button class="icon-btn js-close" title="Close (Ctrl+I)">&#x2715;</button>
        </div>
      </div>
      <div class="messages js-messages"></div>
      <div class="composer">
        <div class="input-box">
          <textarea class="js-input" rows="1" placeholder="Ask about vehicles, bills, trips, drivers..."></textarea>
          <button class="send-btn js-send">Send</button>
        </div>
        <div class="hint">
          <span>Enter to send &middot; Shift+Enter for new line</span>
          <span class="js-mode">Transport ERP</span>
        </div>
      </div>
    </div>
  `;

  container.innerHTML = '';
  container.appendChild(islandEl);

  const messagesEl = shadow.querySelector('.js-messages');
  const inputEl = shadow.querySelector('.js-input');
  const sendBtn = shadow.querySelector('.js-send');
  const clearBtn = shadow.querySelector('.js-clear');
  const closeBtn = shadow.querySelector('.js-close');
  const modeEl = shadow.querySelector('.js-mode');

  const history = [];
  let busy = false;

  const navigateTo = (route) => {
    if (!route) return;
    if (route.startsWith('/desk/')) {
      window.location.assign(route);
      return;
    }
    if (typeof host.navigate === 'function') {
      host.navigate(route);
    } else {
      window.location.assign(route);
    }
  };

  function renderEmpty() {
    messagesEl.innerHTML = `
      <div class="empty-state">
        <h3>Transport ERP Assistant</h3>
        <p>Ask live questions about your fleet, drivers, trips, shipments, invoices, payments, assets, and overdue bills.</p>
        <div class="chips">
          ${QUICK_PROMPTS.map((q) => `<button class="chip" data-q="${escapeHtml(q)}">${escapeHtml(q)}</button>`).join('')}
        </div>
      </div>
    `;
    messagesEl.querySelectorAll('.chip').forEach((btn) => {
      btn.addEventListener('click', () => ask(btn.getAttribute('data-q')));
    });
  }

  function appendMessage(role, text, actions = []) {
    const empty = messagesEl.querySelector('.empty-state');
    if (empty) empty.remove();
    const div = document.createElement('div');
    div.className = `msg ${role}`;
    if (role === 'user') {
      div.textContent = text;
    } else {
      let html = `<div class="body">${formatText(text)}</div>`;
      if (Array.isArray(actions) && actions.length) {
        html += `<div class="links">${actions
          .map((a) => `<button class="link-btn" data-route="${escapeHtml(a.route)}">${escapeHtml(a.label)} &#8599;</button>`)
          .join('')}</div>`;
      }
      div.innerHTML = html;
      div.querySelectorAll('.link-btn').forEach((b) => {
        b.addEventListener('click', () => navigateTo(b.getAttribute('data-route')));
      });
    }
    messagesEl.appendChild(div);
    messagesEl.scrollTop = messagesEl.scrollHeight;
  }

  async function ask(raw) {
    const q = String(raw ?? inputEl.value ?? '').trim();
    if (!q || busy) return;
    busy = true;
    sendBtn.disabled = true;
    inputEl.value = '';
    inputEl.style.height = 'auto';

    appendMessage('user', q);
    history.push({ role: 'user', content: q });

    const typing = document.createElement('div');
    typing.className = 'typing';
    typing.textContent = 'Checking live records...';
    messagesEl.appendChild(typing);
    messagesEl.scrollTop = messagesEl.scrollHeight;

    try {
      const res = await fetch('/api/method/frappe.flow.chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ message: q, history: history.slice(-6) }),
      });
      const data = await res.json();
      typing.remove();
      if (!res.ok) {
        appendMessage('bot', 'Sorry, I could not read the ERP data right now. Please try again.');
      } else {
        const msg = data.message || {};
        const reply = msg.reply || 'I did not find anything matching that query.';
        if (msg.engine) modeEl.textContent = msg.engine;
        appendMessage('bot', reply, msg.actions || []);
        history.push({ role: 'assistant', content: reply });
      }
    } catch {
      typing.remove();
      appendMessage('bot', 'Network error contacting the assistant. Please check your connection.');
    } finally {
      busy = false;
      sendBtn.disabled = false;
      inputEl.focus();
    }
  }

  sendBtn.addEventListener('click', () => ask());
  clearBtn.addEventListener('click', () => {
    history.length = 0;
    renderEmpty();
  });
  closeBtn.addEventListener('click', () => {
    if (typeof props.onClose === 'function') props.onClose();
  });
  inputEl.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      ask();
    }
  });
  inputEl.addEventListener('input', () => {
    inputEl.style.height = 'auto';
    inputEl.style.height = `${Math.min(110, inputEl.scrollHeight)}px`;
  });

  renderEmpty();

  return {
    update() {},
    unmount() {
      observer.disconnect();
      islandEl.remove();
    },
  };
}
