const filters = document.querySelector('#demand-filters');
const search = document.querySelector('#demand-query');
const sorting = document.querySelector('#demand-sort');
const list = document.querySelector('#demand-list');
const empty = document.querySelector('#demand-empty');
const rows = [...list.children];
const pagination = document.querySelector('#demand-pagination');
const pager = pagination.querySelector('nav');
const heading = document.querySelector('#demand-results-title');
const countLabel = document.querySelector('#demand-count');
const pageSize = 6;
let page = 1;
let order = null;
let direction = -1;

function render() {
  const query = search.value.trim().toLowerCase();
  const groups = [...filters.querySelectorAll('[data-filter]')];
  const conditions = groups.map(group => [group.dataset.filter, group.querySelector('[aria-pressed="true"]').dataset.value]);
  const sorted = rows.filter(row => row.querySelector('h3').textContent.toLowerCase().includes(query)
    && conditions.every(([key, value]) => !value || row.dataset[key] === value));
  if (order) {
    sorted.sort((a, b) => {
      const left = a.dataset[order];
      const right = b.dataset[order];
      if (order === 'date') return left.localeCompare(right) * direction;
      if (!left || !right) return Number(!left) - Number(!right);
      return (Number(left) - Number(right)) * direction;
    });
  }
  const pageCount = Math.ceil(sorted.length / pageSize);
  const start = (page - 1) * pageSize;
  const visible = sorted.slice(start, start + pageSize);
  const visibleRows = new Set(visible);
  for (const row of rows) row.hidden = !visibleRows.has(row);
  list.prepend(...visible);
  countLabel.textContent = `共 ${sorted.length} 条`;
  empty.hidden = sorted.length > 0;
  pagination.hidden = pageCount < 2;

  pager.replaceChildren();
  if (pagination.hidden) return;
  addPageButton('‹', '上一页', page - 1, page === 1);
  for (let number = 1; number <= pageCount; number++) {
    const button = addPageButton(String(number), `第 ${number} 页`, number);
    if (number === page) button.setAttribute('aria-current', 'page');
  }
  addPageButton('›', '下一页', page + 1, page === pageCount);
}

function addPageButton(label, name, target, disabled = false) {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = label;
  button.setAttribute('aria-label', name);
  button.disabled = disabled;
  button.addEventListener('click', () => {
    if (target === page) return;
    page = target;
    render();
    heading.scrollIntoView({ block: 'start' });
    heading.focus({ preventScroll: true });
  });
  pager.append(button);
  return button;
}

function refresh() {
  page = 1;
  render();
}

filters.addEventListener('click', event => {
  const button = event.target.closest('[data-value]');
  if (!button) return;
  const group = button.closest('[data-filter]');
  group.querySelector('[aria-pressed="true"]').setAttribute('aria-pressed', 'false');
  button.setAttribute('aria-pressed', 'true');
  refresh();
});
search.addEventListener('input', refresh);
sorting.addEventListener('click', event => {
  const button = event.target.closest('[data-sort]');
  if (!button) return;
  direction = order === button.dataset.sort ? -direction : -1;
  order = button.dataset.sort;
  for (const option of sorting.querySelectorAll('button')) {
    option.setAttribute('aria-pressed', String(option === button));
    if (option === button) {
      const ascending = direction === 1;
      option.dataset.direction = ascending ? 'asc' : 'desc';
      option.setAttribute('aria-label', `${option.textContent.trim()}，${ascending ? '升序' : '降序'}`);
    } else {
      delete option.dataset.direction;
      option.removeAttribute('aria-label');
    }
  }
  refresh();
});

render();
