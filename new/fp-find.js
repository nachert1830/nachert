(() => {
  'use strict';

  function attempt(index, wrong, count, previous) {
    const tries = previous + 1;
    if (index === wrong) return {tries, found:true};
    const half = wrong < Math.ceil(count / 2) ? 'первой' : 'второй';
    const hint = tries >= 2 && count > 1 ? ' Ищи в ' + half + ' половине.' : '';
    return {tries, found:false, hint, text:'Не здесь, ищи дальше.' + hint};
  }

  function mount(host, {title, steps, wrong, why, onDone}) {
    const root = document.createElement('section');
    root.className = 'fp-find';
    host.replaceChildren(root);
    function add(tag, text = '') {
      const node = document.createElement(tag);
      node.textContent = text;
      root.append(node);
      return node;
    }
    add('style', `
      .fp-find {font:1rem/1.5 var(--sans,system-ui);color:var(--ink,#182532);overflow-wrap:anywhere}
      .fp-find p {color:var(--mut,#526171)}
      .fp-find svg {display:block;max-width:100%;height:auto;max-height:300px;margin:auto}
      .fp-find button {min-height:44px;max-width:calc(100% - 6px);margin:6px 6px 6px 0;
        padding:8px 12px;font:inherit;color:var(--acc,#174b96);background:var(--surf,white);
        border:1px solid var(--line,#8695a3);border-radius:8px;cursor:pointer}
      .fp-find button:disabled {color:var(--mut,#526171);opacity:.65;cursor:default}
      .fp-find :focus-visible {outline:3px solid var(--acc,#174b96);outline-offset:2px}
    `);
    add('h2', title);
    const heading = add('h3');
    heading.tabIndex = -1;
    const description = add('p');
    const drawing = add('div');
    const back = add('button', 'Назад');
    const next = add('button', 'Вперёд');
    const pick = add('button', 'Ошибка здесь');
    for (const btn of [back, next, pick]) btn.type = 'button';
    const status = add('div');
    status.setAttribute('role','status');
    status.tabIndex = -1;
    let index = 0, tries = 0, hint = '';

    function show(i) {
      index = i;
      const {t,d,svg} = steps[i];
      heading.textContent = t;
      description.textContent = d;
      drawing.innerHTML = svg;
      back.disabled = i === 0;
      next.disabled = i === steps.length - 1;
      status.textContent = hint;
    }
    back.onclick = () => { show(index - 1); heading.focus(); };
    next.onclick = () => { show(index + 1); heading.focus(); };
    pick.onclick = () => {
      const result = attempt(index, wrong, steps.length, tries);
      tries = result.tries;
      if (!result.found) {
        hint = result.hint;
        status.textContent = result.text;
        status.focus();
        return;
      }
      back.disabled = next.disabled = pick.disabled = true;
      status.style.color = 'var(--grn,#146342)';
      status.textContent = why;
      status.focus();
      onDone({tries});
    };
    show(0);
    return {destroy() { root.remove(); }};
  }

  if (typeof module !== 'undefined') module.exports = {attempt};
  if (typeof window !== 'undefined') window.FPFIND = {mount};
})();
