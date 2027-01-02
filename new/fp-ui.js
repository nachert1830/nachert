(() => {
  'use strict';

  function parseMeasure(raw) {
    const s = raw.trim();
    if (!s) return 'Впиши замер';
    if (!/^-?\d+([.,]\d+)?$/.test(s)) return 'Введи число, например 42,5';
    const value = Number(s.replace(',', '.'));
    return value < 0 || value > 400 ? 'Введи число от 0 до 400' : value;
  }

  function taskLink(href, base) {
    try {
      const url = new URL(href, base);
      if (typeof href === 'string' && href.trim() && /^https?:$/.test(url.protocol)) return url.href;
    } catch {}
    return null;
  }

  /* sure: true | false — уверенность уже спросили, вопрос не повторяем */
  function mount(host, {title, fields, judge, onDone, sure:known, onFind}) {
    const root = document.createElement('section');
    root.className = 'fp-ui';
    host.replaceChildren(root);
    function add(parent, tag, text = '') {
      const el = document.createElement(tag);
      el.textContent = text;
      parent.append(el);
      return el;
    }
    add(root, 'style', `
      .fp-ui {font:1rem/1.5 var(--sans,system-ui);color:var(--ink,#182532);overflow-wrap:anywhere}
      .fp-ui label {display:grid;gap:4px;margin-bottom:12px}
      .fp-ui small {color:var(--mut,#526171)}
      .fp-ui :is(input,button,a) {display:inline-flex;align-items:center;box-sizing:border-box;
        font:inherit;min-height:44px;min-width:0;max-width:100%;padding:8px 12px;
        border:1px solid var(--line,#8695a3);border-radius:8px;background:var(--surf,white);color:inherit}
      .fp-ui :is(button,a) {cursor:pointer;color:var(--acc,#174b96);margin:4px 6px 4px 0;max-width:calc(100% - 6px)}
      .fp-ui :focus-visible {outline:3px solid var(--acc,#174b96);outline-offset:2px}
    `);
    add(root, 'h2', title);
    const inputs = add(root, 'div');
    const status = add(root, 'div');
    status.setAttribute('role', 'status');
    status.tabIndex = -1;
    const actions = add(root, 'div');
    const rows = [];
    let busy = false, destroyed = false;

    function field({id, label, unit, tip}) {
      const wrap = add(inputs, 'label', label + ' (' + unit + ')');
      const input = add(wrap, 'input');
      input.inputMode = 'decimal';
      add(wrap, 'small', tip);
      const error = add(wrap, 'strong');
      error.setAttribute('role', 'alert');
      rows.push({id, input, error});
      input.oninput = () => {
        error.textContent = '';
        input.removeAttribute('aria-invalid');
        question();
      };
    }
    function button(text, click) {
      const btn = add(actions, 'button', text);
      btn.type = 'button';
      btn.onclick = click;
    }
    function message(text) {
      status.style.color = '';
      status.textContent = text;
      actions.replaceChildren();
    }
    function question(prefix = '', more = false) {
      if (known === true || known === false) {
        message(prefix);
        button('Проверить', () => check(known));
        if (more) button('Не могу измерить', () => check(known, true));
        return;
      }
      message(prefix + ' Уверен в ответе?');
      button('Уверен', () => check(true));
      button('Сомневаюсь', () => check(false));
    }
    /* last — студент больше ничего не измерит: последнее поле можно оставить пустым */
    function check(sure, last = false) {
      let first;
      const values = Object.create(null);
      for (const row of rows) {
        const {id, input, error} = row;
        if (last && row === rows.at(-1) && !input.value.trim()) continue;
        const value = parseMeasure(input.value);
        if (typeof value === 'string') {
          error.textContent = value;
          input.setAttribute('aria-invalid', 'true');
          first ||= input;
        } else values[id] = value;
      }
      if (first) return first.focus();
      send(last ? {values, sure, last} : {values, sure});
    }
    async function send(payload) {
      if (busy || destroyed) return;
      busy = true;
      for (const row of rows) row.input.readOnly = true;
      message('Проверяю…');
      let focus = status;
      try {
        const {kind, text, field: extra, href, options} = await judge(payload);
        if (destroyed) return;
        message(text);
        switch (kind) {
          case 'ok':
            status.style.color = 'var(--grn,#146342)';
            button('Дальше', () => onDone());
            break;
          case 'guess':
            button('Так и было', () => send({...payload, reply:'yes'}));
            button('Нет, по-другому', () => send({...payload, reply:'no'}));
            break;
          case 'pick':
            for (const {id, label} of options) button(label, () => send({...payload, pick:id}));
            button('Ничего из этого', () => send({...payload, reply:'no'}));
            break;
          case 'ask':
            if (!rows.some(row => row.id === extra.id)) field(extra);
            question(text, true);
            focus = rows.at(-1).input;
            break;
          case 'unknown':
            if (onFind) button('Найти место ошибки', () => onFind());
            button('Ввести заново', () => {
              inputs.replaceChildren();
              rows.length = 0;
              fields.forEach(field);
              question();
              rows[0].input.focus();
            });
            break;
          case 'task': {
            const link = taskLink(href, document.baseURI);
            if (!link) throw Error();
            add(actions, 'a', 'Решить').href = link;
            break;
          }
          default: throw Error();
        }
      } catch {
        if (destroyed) return;
        message('Не получилось проверить. Нажми ещё раз');
        button('Повторить', () => send(payload));
      } finally {
        busy = false;
        for (const row of rows) row.input.readOnly = false;
      }
      focus.focus();
    }
    fields.forEach(field);
    question();
    return {destroy() { destroyed = true; root.remove(); }};
  }

  if (typeof module !== 'undefined') module.exports = {parseMeasure, taskLink};
  if (typeof window !== 'undefined') window.FPUI = {mount};
})();
