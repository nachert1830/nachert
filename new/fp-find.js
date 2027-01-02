(() => {
  'use strict';

  function attempt(index, wrong, count, previous) {
    const tries = previous + 1;
    if (index === wrong) return {tries, found:true};
    const half = (typeof wrong === 'number' ? wrong < Math.ceil(count / 2) : wrong.half === 1) ? 'первой' : 'второй';
    const hint = tries >= 2 && count > 1 ? ' Ищи в ' + half + ' половине.' : '';
    return {tries, found:false, hint, text:'Не здесь, ищи дальше.' + hint};
  }

  /* steps из show(); ответ — либо check(i) → {ok,why,rule} или {ok:false, half:1|2 — в какой половине искать} (можно промис), либо сразу wrong/why/rule */
  function mount(host, {title, steps, wrong, why, rule, check, onDone}) {
    const root = document.createElement('section');
    root.className = 'fp-find';
    host.replaceChildren(root);
    function add(tag, text = '', parent = root) {
      const node = document.createElement(tag);
      node.textContent = text;
      parent.append(node);
      return node;
    }
    add('style', `
      .fp-find {font:1rem/1.4 var(--sans,system-ui);color:var(--ink,#182532);overflow-wrap:anywhere}
      .fp-find h2 {font-size:1.15rem;margin:4px 0}
      .fp-find h3 {font-size:1rem;margin:4px 0}
      .fp-find p {color:var(--mut,#526171);margin:4px 0}
      .fp-find svg {display:block;width:100%;height:auto;max-height:min(344px,48vh);margin:auto;background:#fff;border-radius:8px}
      .fp-find-bar {position:sticky;bottom:0;display:flex;flex-wrap:wrap;gap:6px;padding:6px 3px;background:var(--bg,var(--surf,white))}
      .fp-find button {min-height:44px;flex:1 1 40%;padding:8px 12px;font:inherit;color:var(--acc,#174b96);background:var(--surf,white);
        border:1px solid var(--line,#8695a3);border-radius:8px;cursor:pointer}
      .fp-find button.fp-find-pick {flex-basis:100%;font-weight:700}
      .fp-find button:disabled {color:var(--mut,#526171);opacity:.65;cursor:default}
      .fp-find :focus-visible {outline:3px solid var(--acc,#174b96);outline-offset:2px}
    `);
    add('h2', title);
    const heading = add('h3');
    heading.tabIndex = -1;
    const description = add('p');
    const drawing = add('div');
    const status = add('div');
    status.setAttribute('role','status');
    status.tabIndex = -1;
    const bar = add('div');
    bar.className = 'fp-find-bar';
    const back = add('button', 'Назад', bar);
    const next = add('button', 'Вперёд', bar);
    const pick = add('button', 'Ошибка здесь', bar);
    pick.className = 'fp-find-pick';
    for (const btn of [back, next, pick]) btn.type = 'button';
    let index = 0, tries = 0, hint = '', shown = null, done = false, busy = false, gone = false;

    function show(i) {
      index = i;
      const {t,d,svg} = steps[i];
      heading.textContent = t;
      description.textContent = d;
      if (svg !== shown) drawing.innerHTML = shown = svg;   /* тот же чертёж не перерисовываем — не мигает */
      back.disabled = i === 0;
      next.disabled = i === steps.length - 1;
      if (!done) status.textContent = hint;
    }
    /* после ответа шаги можно листать дальше: объяснение остаётся на месте */
    back.onclick = () => { show(index - 1); heading.focus({preventScroll:true}); };
    next.onclick = () => { show(index + 1); heading.focus({preventScroll:true}); };
    pick.onclick = async () => {
      if (busy || done) return;
      const at = index;
      let answer = {wrong, why, rule};
      if (check) {
        busy = pick.disabled = true;
        try { answer = await check(at); } catch { answer = null; }
        busy = pick.disabled = false;
        if (gone) return;
        if (!answer) { status.textContent = 'Не получилось проверить. Нажми ещё раз.'; return; }
      }
      const result = attempt(at, answer.ok ? at : answer.half ? {half:answer.half} : answer.wrong, steps.length, tries);
      tries = result.tries;
      if (!result.found) {
        hint = result.hint;
        status.textContent = result.text;
      } else {
        done = pick.disabled = pick.hidden = true;
        status.style.color = 'var(--grn,#146342)';
        status.textContent = [answer.why, answer.rule].filter(Boolean).join(' ');
        onDone({tries});
      }
      status.focus({preventScroll:true});
      status.scrollIntoView?.({block:'nearest'});
    };
    show(0);
    return {destroy() { gone = true; root.remove(); }};
  }

  if (typeof module !== 'undefined') module.exports = {attempt};
  if (typeof window !== 'undefined') window.FPFIND = {mount};
})();
