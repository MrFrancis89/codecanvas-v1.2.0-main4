/* ========== DEBUG CONSOLE ==========
   Painel de depuração em tempo real para o CodeCanvas.
   Ativado pelo botão #btn-debug na toolbar (ou Alt+D).
   Intercepta console.*, erros não capturados e rejeições de Promise.
   =================================== */

const DebugConsole = (() => {
  // ── Estado ────────────────────────────────────────────────────────────
  const _entries  = [];     // { ts, level, msg, stack? }
  let   _open     = false;
  let   _errorCnt = 0;
  let   _warnCnt  = 0;
  let   _filter   = 'all'; // 'all' | 'error' | 'warn' | 'info' | 'log'
  let   _hooked   = false;

  // ── DOM refs ──────────────────────────────────────────────────────────
  let _toolbarBtn, _badge, _panel, _list, _filterBtns, _countEl;

  // ── Formatação ────────────────────────────────────────────────────────
  const _fmt = (v) => {
    if (v === null)      return 'null';
    if (v === undefined) return 'undefined';
    if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean')
      return String(v);
    try { return JSON.stringify(v, null, 2); } catch { return String(v); }
  };

  const _fmtArgs    = (args) => Array.from(args).map(_fmt).join(' ');
  const _shortStack = (s)    => s ? s.split('\n').slice(0, 4).join('\n') : '';

  // ── Injeção de entrada ────────────────────────────────────────────────
  const _push = (level, args, stack) => {
    const ts = new Date().toLocaleTimeString('pt-BR', { hour12: false });
    const entry = { ts, level, msg: _fmtArgs(args), stack };
    _entries.push(entry);
    if (level === 'error') _errorCnt++;
    if (level === 'warn')  _warnCnt++;
    _updateBadge();
    if (_open) {
      _removeEmpty();
      _renderEntry(entry);
    }
  };

  // ── Badge no botão da toolbar ─────────────────────────────────────────
  const _updateBadge = () => {
    if (!_badge) return;
    const n = _errorCnt + _warnCnt;
    _badge.textContent   = n > 99 ? '99+' : String(n);
    _badge.style.display = n > 0 ? 'flex' : 'none';
    _badge.className = 'dbg-tb-badge' + (_errorCnt > 0 ? ' is-error' : ' is-warn');
    if (_countEl)
      _countEl.textContent =
        `${_entries.length} entr. · ${_errorCnt} erros · ${_warnCnt} avisos`;
    if (_errorCnt > 0)
      document.querySelectorAll('#btn-debug').forEach(b => b.classList.add('dbg-has-error'));
  };

  // ── Renderizar ────────────────────────────────────────────────────────
  const _removeEmpty = () => {
    const e = _list?.querySelector('#dbg-empty');
    if (e) e.remove();
  };

  const _emptyHTML = () => `
    <div id="dbg-empty" style="display:flex;flex-direction:column;align-items:center;
      justify-content:center;height:100%;gap:8px;color:#505070;
      font-family:var(--font-ui,system-ui);font-size:12px;
      pointer-events:none;user-select:none">
      <span style="font-size:28px;opacity:.4">🟢</span>
      <span>Nenhuma entrada no console</span>
    </div>`;

  const _renderEntry = (e) => {
    if (!_list) return;
    if (_filter !== 'all' && e.level !== _filter) return;

    const el = document.createElement('div');
    el.className = `dbg-entry dbg-${e.level}`;

    const hd = document.createElement('div');
    hd.className = 'dbg-entry-hd';

    const lv = document.createElement('span');
    lv.className = `dbg-lv dbg-lv-${e.level}`;
    lv.textContent = e.level.toUpperCase();

    const tm = document.createElement('span');
    tm.className = 'dbg-tm';
    tm.textContent = e.ts;

    hd.append(lv, tm);

    const msg = document.createElement('pre');
    msg.className = 'dbg-msg';
    msg.textContent = e.msg;

    el.append(hd, msg);

    if (e.stack) {
      const st = document.createElement('pre');
      st.className = 'dbg-stack';
      st.textContent = _shortStack(e.stack);
      el.append(st);
    }

    _list.appendChild(el);
    _list.scrollTop = _list.scrollHeight;
  };

  const _renderAll = () => {
    if (!_list) return;
    _list.innerHTML = '';
    const visible = _filter === 'all'
      ? _entries
      : _entries.filter(e => e.level === _filter);
    if (visible.length === 0) {
      _list.innerHTML = _emptyHTML();
    } else {
      visible.forEach(_renderEntry);
    }
  };

  // ── Interceptar console.* ─────────────────────────────────────────────
  const _hookConsole = () => {
    if (_hooked) return;
    _hooked = true;

    const _orig = {};
    ['log','warn','error','info','debug'].forEach(lvl => {
      _orig[lvl] = console[lvl].bind(console);
      console[lvl] = (...args) => {
        _orig[lvl](...args);
        _push(lvl === 'debug' ? 'log' : lvl, args);
      };
    });

    window.addEventListener('error', (e) => {
      _push('error',
        [`${e.message}\n  em ${e.filename}:${e.lineno}:${e.colno}`],
        e.error?.stack
      );
    });

    window.addEventListener('unhandledrejection', (e) => {
      const msg = e.reason instanceof Error
        ? e.reason.message
        : String(e.reason);
      _push('error', [`[Promise não tratada] ${msg}`], e.reason?.stack);
    });
  };

  // ── Construir DOM ─────────────────────────────────────────────────────
  const _buildUI = () => {
    const style = document.createElement('style');
    style.textContent = `
      /* Botão de toolbar */
      #btn-debug { position: relative; }
      #btn-debug.active { color: var(--accent, #6366f1); }
      #btn-debug.dbg-has-error { color: var(--danger, #f87171); }

      .dbg-tb-badge {
        position: absolute;
        top: 2px; right: 2px;
        min-width: 15px; height: 15px;
        border-radius: 8px;
        padding: 0 3px;
        font-size: 9px;
        font-weight: 700;
        font-family: var(--font-ui, system-ui), sans-serif;
        display: none;
        align-items: center;
        justify-content: center;
        pointer-events: none;
        line-height: 1;
      }
      .dbg-tb-badge.is-error { background: var(--danger, #f87171); color: #fff; }
      .dbg-tb-badge.is-warn  { background: var(--warning, #fbbf24); color: #000; }

      /* Painel */
      #dbg-panel {
        position: fixed;
        bottom: 36px;
        right: 8px;
        width: min(440px, calc(100vw - 12px));
        height: min(400px, 52vh);
        z-index: 9000;
        border-radius: var(--radius-lg, 14px);
        border: 1px solid var(--border-strong, rgba(255,255,255,.14));
        background: var(--bg-overlay, rgba(10,10,20,.97));
        backdrop-filter: blur(20px);
        -webkit-backdrop-filter: blur(20px);
        display: flex;
        flex-direction: column;
        overflow: hidden;
        box-shadow: var(--shadow-lg, 0 8px 32px rgba(0,0,0,.6));
        font-family: var(--font-mono, monospace);
        font-size: 11.5px;
        transform-origin: bottom right;
        transition: transform .22s cubic-bezier(.34,1.56,.64,1), opacity .18s;
      }
      #dbg-panel.dbg-hidden {
        transform: scale(.55) translateY(24px);
        opacity: 0;
        pointer-events: none;
      }

      /* Header */
      #dbg-hd {
        display: flex;
        align-items: center;
        gap: 6px;
        padding: 7px 10px;
        border-bottom: 1px solid var(--border, rgba(255,255,255,.08));
        background: var(--bg-glass, rgba(255,255,255,.04));
        flex-shrink: 0;
        user-select: none;
      }
      #dbg-title {
        font-family: var(--font-ui, system-ui);
        font-size: 11px;
        font-weight: 600;
        color: var(--text-secondary, #a0a0c0);
        letter-spacing: .05em;
        text-transform: uppercase;
        margin-right: auto;
      }
      #dbg-count {
        font-family: var(--font-ui, system-ui);
        font-size: 10px;
        color: var(--text-tertiary, #6b6b8a);
        white-space: nowrap;
      }
      .dbg-act {
        padding: 2px 7px;
        border-radius: var(--radius-sm, 6px);
        border: 1px solid var(--border, rgba(255,255,255,.08));
        background: transparent;
        color: var(--text-tertiary, #6b6b8a);
        font-size: 10px;
        font-family: var(--font-ui, system-ui);
        cursor: pointer;
        white-space: nowrap;
        transition: color .12s, border-color .12s;
      }
      .dbg-act:hover { color: var(--text-primary, #f0f0f8); border-color: var(--border-strong); }

      /* Filtros */
      #dbg-filters {
        display: flex;
        gap: 4px;
        padding: 5px 10px;
        border-bottom: 1px solid var(--border, rgba(255,255,255,.06));
        flex-shrink: 0;
        overflow-x: auto;
        scrollbar-width: none;
      }
      #dbg-filters::-webkit-scrollbar { display: none; }
      .dbg-f {
        padding: 2px 8px;
        border-radius: var(--radius-sm, 6px);
        border: 1px solid var(--border, rgba(255,255,255,.08));
        background: transparent;
        color: var(--text-tertiary, #6b6b8a);
        font-size: 10px;
        font-family: var(--font-ui, system-ui);
        cursor: pointer;
        white-space: nowrap;
        transition: all .12s;
        flex-shrink: 0;
      }
      .dbg-f:hover       { color: var(--text-secondary); }
      .dbg-f.active      { background: var(--accent-soft); color: var(--accent, #6366f1); border-color: var(--accent); }
      .dbg-f-err.active  { background: rgba(248,113,113,.15); color: var(--danger, #f87171); border-color: var(--danger); }
      .dbg-f-warn.active { background: rgba(251,191,36,.12);  color: var(--warning,#fbbf24); border-color: var(--warning); }

      /* Lista */
      #dbg-list {
        flex: 1;
        overflow-y: auto;
        padding: 2px 0;
      }
      #dbg-list::-webkit-scrollbar       { width: 3px; }
      #dbg-list::-webkit-scrollbar-thumb { background: var(--border-strong); border-radius: 2px; }

      .dbg-entry {
        padding: 5px 10px;
        border-bottom: 1px solid var(--border, rgba(255,255,255,.04));
        border-left: 2px solid transparent;
        transition: background .1s;
      }
      .dbg-entry:hover     { background: var(--bg-glass); }
      .dbg-entry.dbg-error { border-left-color: var(--danger,  #f87171); }
      .dbg-entry.dbg-warn  { border-left-color: var(--warning, #fbbf24); }
      .dbg-entry.dbg-info  { border-left-color: #3b82f6; }
      .dbg-entry.dbg-log   { border-left-color: var(--border); }

      .dbg-entry-hd {
        display: flex;
        align-items: center;
        gap: 6px;
        margin-bottom: 3px;
      }
      .dbg-lv {
        font-size: 9px;
        font-weight: 700;
        font-family: var(--font-ui, system-ui);
        padding: 1px 5px;
        border-radius: 4px;
        letter-spacing: .06em;
        flex-shrink: 0;
      }
      .dbg-lv-error { background: rgba(248,113,113,.2);  color: var(--danger,  #f87171); }
      .dbg-lv-warn  { background: rgba(251,191,36,.18);  color: var(--warning, #fbbf24); }
      .dbg-lv-info  { background: rgba(59,130,246,.18);  color: #60a5fa; }
      .dbg-lv-log   { background: var(--bg-glass);       color: var(--text-tertiary); }

      .dbg-tm {
        font-size: 9px;
        color: var(--text-tertiary, #6b6b8a);
        font-family: var(--font-ui, system-ui);
        margin-left: auto;
        flex-shrink: 0;
      }
      .dbg-msg {
        margin: 0;
        white-space: pre-wrap;
        word-break: break-word;
        color: var(--text-primary, #f0f0f8);
        line-height: 1.5;
        max-height: 100px;
        overflow: hidden;
        transition: max-height .2s;
      }
      .dbg-entry:hover .dbg-msg { max-height: 400px; }
      .dbg-stack {
        margin: 3px 0 0;
        white-space: pre-wrap;
        word-break: break-word;
        color: var(--text-tertiary, #6b6b8a);
        font-size: 10px;
        line-height: 1.4;
      }
    `;
    document.head.appendChild(style);

    // Badge no btn-debug da toolbar (pode haver mais de um — desktop + mobile)
    document.querySelectorAll('#btn-debug').forEach(btn => {
      if (!_toolbarBtn) _toolbarBtn = btn; // usa o primeiro como referência
      _badge = document.createElement('span');
      _badge.className = 'dbg-tb-badge';
      _badge.style.display = 'none';
      btn.appendChild(_badge);
      btn.addEventListener('click', toggle);
    });

    // Painel
    _panel = document.createElement('div');
    _panel.id = 'dbg-panel';
    _panel.className = 'dbg-hidden';

    // Header
    const hd = document.createElement('div');
    hd.id = 'dbg-hd';

    const title = document.createElement('span');
    title.id = 'dbg-title';
    title.textContent = '⌨ Console';

    _countEl = document.createElement('span');
    _countEl.id = 'dbg-count';
    _countEl.textContent = '0 entradas';

    const btnCopy = document.createElement('button');
    btnCopy.className = 'dbg-act';
    btnCopy.textContent = '⎘ Copiar';
    btnCopy.onclick = _copyAll;

    const btnClear = document.createElement('button');
    btnClear.className = 'dbg-act';
    btnClear.textContent = '✕ Limpar';
    btnClear.onclick = _clearAll;

    const btnClose = document.createElement('button');
    btnClose.className = 'dbg-act';
    btnClose.textContent = '−';
    btnClose.title = 'Fechar (Alt+D)';
    btnClose.onclick = _hide;

    hd.append(title, _countEl, btnCopy, btnClear, btnClose);

    // Filtros
    const filters = document.createElement('div');
    filters.id = 'dbg-filters';

    _filterBtns = [];
    [
      { key: 'all',   label: 'Todos', cls: '' },
      { key: 'error', label: 'Erros', cls: 'dbg-f-err' },
      { key: 'warn',  label: 'Avisos',cls: 'dbg-f-warn' },
      { key: 'info',  label: 'Info',  cls: '' },
      { key: 'log',   label: 'Log',   cls: '' },
    ].forEach(({ key, label, cls }) => {
      const b = document.createElement('button');
      b.className = `dbg-f ${cls}`.trim();
      if (key === 'all') b.classList.add('active');
      b.textContent = label;
      b.onclick = () => {
        _filter = key;
        _filterBtns.forEach(fb => fb.classList.remove('active'));
        b.classList.add('active');
        _renderAll();
      };
      _filterBtns.push(b);
      filters.appendChild(b);
    });

    // Lista
    _list = document.createElement('div');
    _list.id = 'dbg-list';
    _list.innerHTML = _emptyHTML();

    _panel.append(hd, filters, _list);
    document.body.appendChild(_panel);
  };

  // ── Visibilidade ──────────────────────────────────────────────────────
  const _show = () => {
    _open = true;
    _panel.classList.remove('dbg-hidden');
    document.querySelectorAll('#btn-debug').forEach(b => b.classList.add('active'));
    _renderAll();
  };

  const _hide = () => {
    _open = false;
    _panel.classList.add('dbg-hidden');
    document.querySelectorAll('#btn-debug').forEach(b => b.classList.remove('active'));
  };

  const toggle = () => _open ? _hide() : _show();

  // ── Ações ─────────────────────────────────────────────────────────────
  const _copyAll = () => {
    const text = _entries
      .map(e =>
        `[${e.ts}][${e.level.toUpperCase()}] ${e.msg}` +
        (e.stack ? '\n' + _shortStack(e.stack) : '')
      )
      .join('\n---\n');
    navigator.clipboard?.writeText(text).then(() => {
      window.ToastManager?.show('Console copiado para a área de transferência');
    }).catch(() => {});
  };

  const _clearAll = () => {
    _entries.length = 0;
    _errorCnt = 0;
    _warnCnt  = 0;
    document.querySelectorAll('#btn-debug').forEach(b => b.classList.remove('dbg-has-error'));
    if (_list) _list.innerHTML = _emptyHTML();
    _updateBadge();
  };

  // ── Init ──────────────────────────────────────────────────────────────
  const init = () => {
    _buildUI();
    _hookConsole();

    // Atalho global Alt+D
    document.addEventListener('keydown', (e) => {
      if (e.altKey && (e.key === 'd' || e.key === 'D')) {
        e.preventDefault();
        toggle();
      }
    });

    console.info(
      `[DebugConsole] Pronto — ${AppConfig?.APP_NAME ?? 'CodeCanvas'} v${AppConfig?.VERSION ?? ''}`
    );
  };

  return { init, toggle, show: _show, hide: _hide };
})();
