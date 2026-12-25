/* ==========================================================================
   Plasmoto SGQ 3.0 Integrado — utils.js
   Formatação PT-BR, toasts, modais, confirmação, PIN, CSV, status completo
   ========================================================================== */
window.App = window.App || { views: {}, order: [], actions: {} };
window.U = (function () {
  'use strict';

  const $ = (sel, root) => (root || document).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));

  function esc(v) {
    return String(v === null || v === undefined ? '' : v)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  function icon(name, cls) {
    return '<svg class="ico ' + (cls || '') + '" aria-hidden="true"><use href="#i-' + name + '"></use></svg>';
  }
  function pad(n) { return String(n).padStart(2, '0'); }
  function num(v) {
    if (typeof v === 'number') return isFinite(v) ? v : 0;
    if (v === null || v === undefined) return 0;
    let s = String(v).trim().replace(/\s/g, '').replace(/R\$/gi, '');
    if (s === '') return 0;
    if (s.indexOf(',') >= 0) s = s.replace(/\./g, '').replace(',', '.');
    const n = parseFloat(s);
    return isFinite(n) ? n : 0;
  }
  function fmt(v, d) {
    const n = typeof v === 'number' ? v : parseFloat(v);
    if (!isFinite(n)) return '—';
    const dec = d === undefined ? 0 : d;
    return n.toLocaleString('pt-BR', { minimumFractionDigits: dec, maximumFractionDigits: dec });
  }
  function pct(v, d) { return fmt(v, d === undefined ? 1 : d) + '%'; }
  function signed(v, d) {
    const n = Number(v) || 0;
    return (n > 0 ? '+' : '') + fmt(n, d === undefined ? 1 : d);
  }
  function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function uid(prefix) { return (prefix || 'id') + '-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function debounce(fn, ms) {
    let t; return function () { const a = arguments, ctx = this; clearTimeout(t); t = setTimeout(() => fn.apply(ctx, a), ms || 250); };
  }
  function isoBR(iso) {
    if (!iso) return '—';
    const s = String(iso);
    if (/^\d{2}\/\d{2}\/\d{4}/.test(s)) return s.slice(0, 10);
    const p = s.slice(0, 10).split('-');
    return p.length === 3 ? p[2] + '/' + p[1] + '/' + p[0] : s;
  }
  function todayISO() { const d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function nowHM() { const d = new Date(); return pad(d.getHours()) + ':' + pad(d.getMinutes()); }
  function addDaysISO(days) { const d = new Date(); d.setDate(d.getDate() + (days || 0)); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function duration(sec) {
    sec = Math.max(0, Math.floor(Number(sec) || 0));
    const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    return pad(h) + ':' + pad(m) + ':' + pad(s);
  }
  function fmtMin(min) {
    const m = Math.round(Number(min) || 0);
    if (m < 60) return m + ' min';
    const h = Math.floor(m / 60), r = m % 60;
    return h + 'h' + (r ? ' ' + pad(r) + 'min' : '');
  }

  /* ---------- Status completo (SGQ 2.0 + 3.0) ---------- */
  function machineStatus(m) {
    m = m || {};
    const stTxt = String(m.status || 'Conforme');
    const stLow = stTxt.toLowerCase();
    const wg = String(m.workflowStage || '').toUpperCase();
    if (m.bloqueadaSgq) return { label: 'Bloqueada SGQ', tone: 'red', badgeClass: 'b-danger', chipTone: 'danger' };
    if (stTxt === 'Parada') return { label: 'Parada', tone: 'amber', badgeClass: 'b-warn', chipTone: 'warn' };
    if (wg === 'AGUARDANDO_SETUP' || stLow.indexOf('aguardando trocador') >= 0) {
      return { label: 'Aguardando Molde', tone: 'amber', badgeClass: 'b-warn', chipTone: 'warn' };
    }
    if (stLow.indexOf('try-out') >= 0) {
      return { label: stTxt, tone: 'violet', badgeClass: 'b-violet', chipTone: 'violet' };
    }
    if (wg === 'AGUARDANDO_REGULAGEM' || stLow.indexOf('aguardando regul') >= 0) {
      return { label: 'Aguardando Regulagem', tone: 'violet', badgeClass: 'b-violet', chipTone: 'violet' };
    }
    if (wg === 'AGUARDANDO_QUALIDADE' || stLow.indexOf('aguardando liberação') >= 0 || stLow.indexOf('aguardando liberacao') >= 0) {
      return { label: 'Aguardando Qualidade', tone: 'sky', badgeClass: 'b-info', chipTone: 'info' };
    }
    if (wg === 'AGUARDANDO_LAUDO' || stTxt === 'Produção Finalizada') {
      return wg === 'LIBERADA'
        ? { label: 'Finalizada • Laudada', tone: 'green', badgeClass: 'b-ok', chipTone: 'ok' }
        : { label: 'Aguardando Laudo', tone: 'sky', badgeClass: 'b-info', chipTone: 'info' };
    }
    if (stTxt === 'Conforme' || wg === 'EM_PRODUCAO' || wg === 'LIBERADA') {
      return { label: 'Em Produção', tone: 'green', badgeClass: 'b-ok', chipTone: 'ok' };
    }
    if (/manut/i.test(stTxt)) return { label: 'Manutenção', tone: 'amber', badgeClass: 'b-warn', chipTone: 'warn' };
    if (/inativ/i.test(stTxt)) return { label: 'Inativa', tone: 'slate', badgeClass: 'b-slate', chipTone: 'slate' };
    return { label: stTxt || '—', tone: 'slate', badgeClass: 'b-slate', chipTone: 'slate' };
  }

  /* ---------- Toasts ---------- */
  const TOAST_ICON = { ok: 'check-circle', warn: 'alert', err: 'alert-circle', info: 'info', brand: 'sparkles' };
  function toast(msg, type, title) {
    type = type || 'ok';
    const root = document.getElementById('toastRoot');
    if (!root) return;
    const el = document.createElement('div');
    el.className = 'toast ' + (type === 'err' ? 'err' : type === 'warn' ? 'warn' : type === 'ok' ? 'ok' : '');
    el.setAttribute('role', 'status');
    el.innerHTML = icon(TOAST_ICON[type] || 'check-circle') + '<div>' + (title ? '<strong>' + esc(title) + '</strong>' : '') + '<span>' + esc(msg) + '</span></div>';
    root.appendChild(el);
    const ttl = type === 'err' ? 5400 : type === 'warn' ? 4400 : 3400;
    setTimeout(function () { el.classList.add('out'); setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 230); }, ttl);
  }

  /* ---------- Modal ---------- */
  let modalState = null;
  function closeModal(result) {
    const root = document.getElementById('modalRoot');
    const st = modalState;
    modalState = null;
    if (st && st.keyHandler) document.removeEventListener('keydown', st.keyHandler);
    if (root) root.innerHTML = '';
    document.body.classList.remove('modal-open');
    if (st && typeof st.onClose === 'function') st.onClose(result);
  }
  function modal(opts) {
    opts = opts || {};
    const root = document.getElementById('modalRoot');
    if (modalState) {
      const prev = modalState; modalState = null;
      if (prev.keyHandler) document.removeEventListener('keydown', prev.keyHandler);
      if (typeof prev.onClose === 'function') prev.onClose(false);
    }
    root.innerHTML =
      '<div class="modal-backdrop" data-mbackdrop>' +
        '<div class="modal ' + (opts.size || '') + '" role="dialog" aria-modal="true" aria-label="' + esc(opts.title || 'Janela') + '">' +
          '<div class="modal-h"><div><h3>' + (opts.icon ? icon(opts.icon) : '') + esc(opts.title || '') + '</h3>' +
            (opts.sub ? '<p class="card-sub">' + esc(opts.sub) + '</p>' : '') + '</div>' +
            (opts.dismissable === false ? '' : '<button class="icon-btn" type="button" data-mclose aria-label="Fechar">' + icon('x') + '</button>') +
          '</div>' +
          '<div class="modal-b">' + (opts.body || '') + '</div>' +
          (opts.footer ? '<div class="modal-f">' + opts.footer + '</div>' : '') +
        '</div>' +
      '</div>';
    document.body.classList.add('modal-open');
    modalState = { onClose: opts.onClose || null };
    if (opts.dismissable !== false) {
      modalState.keyHandler = function (e) { if (e.key === 'Escape') { e.preventDefault(); closeModal(false); } };
      document.addEventListener('keydown', modalState.keyHandler);
    }
    const back = root.querySelector('[data-mbackdrop]');
    if (opts.dismissable !== false) {
      back.addEventListener('mousedown', function (e) { if (e.target === back) closeModal(false); });
      const btn = root.querySelector('[data-mclose]');
      if (btn) btn.addEventListener('click', function () { closeModal(false); });
    }
    const box = root.querySelector('.modal');
    if (typeof opts.onMount === 'function') opts.onMount(box, closeModal);
    if (opts.autofocus !== false) {
      const first = box.querySelector('.modal-b input:not([type=hidden]):not([disabled]):not([type=checkbox]):not([type=radio]), .modal-b select, .modal-b textarea');
      if (first) setTimeout(function () { try { first.focus(); } catch (e) {} }, 40);
    }
    return box;
  }
  function confirm(opts) {
    opts = opts || {};
    return new Promise(function (resolve) {
      modal({
        title: opts.title || 'Confirmar ação',
        sub: opts.sub || '',
        icon: opts.icon || (opts.danger ? 'alert' : 'info'),
        size: 'sm',
        body: '<p style="font-size:13.5px;line-height:1.6">' + (opts.html || esc(opts.text || 'Deseja continuar?')) + '</p>',
        footer: '<button class="btn" type="button" data-cancel>' + esc(opts.cancel || 'Cancelar') + '</button>' +
                '<button class="btn ' + (opts.danger ? 'btn-danger' : 'btn-primary') + '" type="button" data-ok>' + esc(opts.ok || 'Confirmar') + '</button>',
        onMount: function (el, close) {
          el.querySelector('[data-cancel]').addEventListener('click', function () { close(false); });
          el.querySelector('[data-ok]').addEventListener('click', function () { close(true); });
        },
        onClose: function (r) { resolve(r === true); }
      });
    });
  }
  function askPin(opts) {
    opts = opts || {};
    // Se já estiver logado como Qualidade/Liderança e allowSessionBypass !== false, pode autorizar ou confirmar rápido
    const accepted = Array.isArray(opts.pins) ? opts.pins.map(String) : [String(opts.pin || '')];
    return new Promise(function (resolve) {
      modal({
        title: opts.title || 'Autorização da Qualidade',
        sub: opts.sub || 'Ação protegida por PIN.',
        icon: 'shield',
        size: 'sm',
        body: '<div class="field"><label for="pinInput">' + esc(opts.label || 'PIN de autorização') + '</label>' +
              '<input class="input mono" id="pinInput" type="password" inputmode="numeric" autocomplete="off" placeholder="••••" maxlength="12" />' +
              '<span class="hint" id="pinHint">' + esc(opts.hint || 'Digite o PIN para liberar a ação.') + '</span></div>',
        footer: '<button class="btn" type="button" data-cancel>Cancelar</button><button class="btn btn-primary" type="button" data-ok>' + esc(opts.ok || 'Autorizar') + '</button>',
        onMount: function (el, close) {
          const input = el.querySelector('#pinInput');
          const hint = el.querySelector('#pinHint');
          function submit() {
            const val = String(input.value || '').trim();
            if (accepted.indexOf(val) >= 0) { close(true); return; }
            hint.textContent = 'PIN incorreto. Verifique com a Qualidade e tente novamente.';
            hint.style.color = 'var(--danger)';
            input.value = ''; input.focus();
          }
          el.querySelector('[data-ok]').addEventListener('click', submit);
          el.querySelector('[data-cancel]').addEventListener('click', function () { close(false); });
          input.addEventListener('keydown', function (e) { if (e.key === 'Enter') submit(); });
        },
        onClose: function (r) { resolve(r === true); }
      });
    });
  }

  function download(filename, content, mime) {
    const blob = content instanceof Blob ? content : new Blob([content], { type: mime || 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = filename; document.body.appendChild(a); a.click();
    setTimeout(function () { document.body.removeChild(a); URL.revokeObjectURL(url); }, 400);
  }
  function csvCell(v) {
    if (v === null || v === undefined) return '';
    const s = String(v);
    return /[";\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  function csv(filename, headers, rows) {
    const lines = [headers.map(csvCell).join(';')];
    rows.forEach(function (r) { lines.push(r.map(csvCell).join(';')); });
    download(filename, '\uFEFF' + lines.join('\r\n'), 'text/csv;charset=utf-8');
    toast('Arquivo ' + filename + ' gerado.', 'ok');
  }
  function copy(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).then(function () { return true; }).catch(function () { return fallbackCopy(text); });
    }
    return Promise.resolve(fallbackCopy(text));
  }
  function fallbackCopy(text) {
    try {
      const ta = document.createElement('textarea');
      ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch (e) { return false; }
  }
  function printHTML(title, html) {
    let area = document.getElementById('printArea');
    if (!area) { area = document.createElement('div'); area.id = 'printArea'; document.body.appendChild(area); }
    area.innerHTML = html;
    const prevTitle = document.title;
    document.title = title || prevTitle;
    const restore = function () { document.title = prevTitle; window.removeEventListener('afterprint', restore); };
    window.addEventListener('afterprint', restore);
    setTimeout(function () { window.print(); }, 60);
  }
  function empty(iconName, title, text, extraHTML) {
    return '<div class="empty">' + icon(iconName || 'info') + '<strong>' + esc(title || 'Nada por aqui') + '</strong>' +
      (text ? '<p>' + esc(text) + '</p>' : '') + (extraHTML || '') + '</div>';
  }

  return {
    $: $, $$: $$, esc: esc, icon: icon, pad: pad, num: num, fmt: fmt, pct: pct, signed: signed, clamp: clamp,
    clone: clone, uid: uid, debounce: debounce, isoBR: isoBR, todayISO: todayISO, nowHM: nowHM, addDaysISO: addDaysISO,
    duration: duration, fmtMin: fmtMin, machineStatus: machineStatus,
    toast: toast, modal: modal, closeModal: closeModal, confirm: confirm, askPin: askPin,
    download: download, csv: csv, copy: copy, printHTML: printHTML, empty: empty
  };
})();
window.App.register = function (view) {
  window.App.views[view.id] = view;
  if (window.App.order.indexOf(view.id) < 0) window.App.order.push(view.id);
};
