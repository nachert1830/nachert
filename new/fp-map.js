(() => {
  'use strict';

  function priority(item) {
    if (item.state === 'gap') return item.sure ? 0 : 1;
    return item.state === 'work' ? 2 : 3;
  }

  function plan(items) {
    const topics = [...items].sort((a,b) => priority(a) - priority(b) || a.due - b.due);
    const first = topics[0];
    if (!first) return {topics, text:'Пока пусто. Реши задачу и впиши замеры'};
    const action = {gap:'Разбери', work:'Продолжи', ok:'Повтори'};
    const text = first.state === 'ok' && first.due > 0
      ? 'Все пробелы закрыты. Можешь перейти к новой задаче'
      : action[first.state] + ' «' + first.title + '»';
    return {topics, text};
  }

  function review(days) {
    if (days <= 0) return 'Проверь себя сегодня';
    const forms = {one:'день', few:'дня', many:'дней'};
    const form = new Intl.PluralRules('ru').select(days);
    return 'Проверь себя через ' + days + ' ' + forms[form];
  }

  function mount(host, {items, onPick}) {
    const root = document.createElement('section');
    root.className = 'fp-map';
    host.replaceChildren(root);
    function add(parent, tag, text = '') {
      const node = document.createElement(tag);
      node.textContent = text;
      parent.append(node);
      return node;
    }
    add(root, 'style', `
      .fp-map {font:1rem/1.5 var(--sans,system-ui);color:var(--ink,#182532);overflow-wrap:anywhere}
      .fp-map button {display:block;width:100%;min-height:44px;margin:8px 0;padding:10px 14px;
        border:1px solid var(--line,#8695a3);border-radius:10px;text-align:left;cursor:pointer;
        background:var(--surf,white);color:inherit;font:inherit;overflow-wrap:anywhere}
      .fp-map button:focus-visible {outline:3px solid var(--acc,#174b96);outline-offset:2px}
      .fp-map strong,.fp-map small {display:block}
      .fp-map small {color:var(--mut,#526171)}
    `);
    const {topics, text} = plan(items);
    const labels = {gap:'◇ Пробел', work:'◐ В работе', ok:'✓ Закрыт без подсказок'};
    const status = add(root, 'div');
    status.setAttribute('role','status');
    status.textContent = text;
    const list = add(root, 'div');
    function topic(item) {
      const button = add(list, 'button');
      button.type = 'button';
      add(button, 'strong', item.title);
      const state = add(button, 'span', labels[item.state]);
      state.style.color = item.state === 'ok' ? 'var(--grn,#146342)' : 'var(--acc,#174b96)';
      if (item.state === 'gap' && item.sure) state.append(' · Ты был уверен');
      add(button, 'small', review(item.due));
      button.onclick = () => onPick(item.id);
    }
    topics.slice(0,5).forEach(topic);
    if (topics.length > 5) {
      const more = add(root, 'button', 'Показать ещё ' + (topics.length - 5));
      more.type = 'button';
      more.onclick = () => {
        topics.slice(5).forEach(topic);
        more.remove();
        list.children[5].focus();
      };
    }
    return {destroy() { root.remove(); }};
  }

  if (typeof module !== 'undefined') module.exports = {plan, review};
  if (typeof window !== 'undefined') window.FPMAP = {mount};
})();
