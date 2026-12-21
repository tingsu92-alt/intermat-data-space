const form = document.querySelector('#scenario-search');
const input = document.querySelector('#scenario-query');
const categories = document.querySelector('#scenario-categories');
const categoryButtons = [...categories.querySelectorAll('[data-category]')];
const rows = [...document.querySelectorAll('.scenario-row')].map(element => ({
  element,
  category: element.dataset.category,
  text: element.textContent.toLowerCase(),
}));
const title = document.querySelector('#scenario-results-title');
const count = document.querySelector('#scenario-count');
const empty = document.querySelector('#scenario-empty');
let selected = categoryButtons[0];
const pagination = document.querySelector('#scenario-pagination');
const pager = pagination.querySelector('nav');
const pageSize = 6;
let query = '';
let page = 1;

function render() {
  const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const category = selected.dataset.category;
  const matches = rows.filter(row =>
    (category === '-1' || row.category === category) && terms.every(term => row.text.includes(term))
  );
  const pageCount = Math.ceil(matches.length / pageSize);
  const start = (page - 1) * pageSize;
  const visible = new Set(matches.slice(start, start + pageSize));
  for (const row of rows) row.element.hidden = !visible.has(row);
  title.textContent = selected.textContent.trim();
  count.textContent = `共 ${matches.length} 个场景`;
  empty.hidden = matches.length > 0;
  pagination.hidden = matches.length === 0;
  pager.replaceChildren();
  addPageButton('‹', '上一页', page - 1, page === 1);
  for (let number = 1; number <= pageCount; number++) {
    const button = addPageButton(String(number), `第 ${number} 页`, number);
    if (number === page) button.setAttribute('aria-current', 'page');
  }
  addPageButton('›', '下一页', page + 1, page >= pageCount);
}

function addPageButton(label, accessibleName, number, disabled = false) {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = label;
  button.setAttribute('aria-label', accessibleName);
  button.disabled = disabled;
  button.addEventListener('click', () => {
    if (number === page) return;
    page = number;
    render();
    title.scrollIntoView({ block: 'start' });
    title.setAttribute('tabindex', '-1');
    title.focus({ preventScroll: true });
  });
  pager.append(button);
  return button;
}

categories.addEventListener('click', event => {
  const button = event.target.closest('[data-category]');
  if (!button) return;
  selected.setAttribute('aria-pressed', 'false');
  selected = button;
  selected.setAttribute('aria-pressed', 'true');
  page = 1;
  render();
});

form.addEventListener('submit', event => {
  event.preventDefault();
  query = input.value;
  page = 1;
  render();
});
input.addEventListener('input', () => {
  if (input.value || !query) return;
  query = '';
  page = 1;
  render();
});

render();
