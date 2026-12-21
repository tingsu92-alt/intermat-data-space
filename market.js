const fields = [
  ['material', '材料大类'],
  ['category', '材料类别'],
  ['usage', '材料用途'],
  ['shape', '材料形状'],
  ['composition', '材料成分'],
  ['source', '数据来源'],
  ['type', '产品类型'],
  ['price', '产品价格'],
];
const referenceFacetOptions = {
  material: ['钢材', '焊材', '铝合金'],
  type: ['数据库', 'API产品', '数据应用', '数据报告', '其他'],
};
const priceOptions = [
  ['0–1000', 0, 1000],
  ['1000–5000', 1000, 5000],
  ['5000–10000', 5000, 10000],
  ['10000 以上', 10000, Infinity],
];
const get = id => document.getElementById(id);
const grid = get('market-grid');
const queryInput = get('market-query');
const filters = new Map();
const chips = new Map();
const state = { sort: 'recommended', query: new URLSearchParams(location.search).get('q') || '', range: null, page: 1 };
const currency = new Intl.NumberFormat('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
let catalog = [];

function create(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

function makeFilters() {
  for (const [field, label] of fields) {
    const group = create('div', 'market-filter-row');
    group.setAttribute('role', 'group');
    group.setAttribute('aria-label', label);
    const options = create('div', 'market-filter-options');
    const values = field === 'price' ? priceOptions.map(option => option[0]) : referenceFacetOptions[field] ?? [...new Set(catalog.map(item => item[field]))];
    chips.set(field, ['', ...values].map(value => {
      const button = create('button', 'market-chip', value || '不限');
      button.type = 'button';
      button.addEventListener('click', () => {
        if (value) filters.set(field, value);
        else filters.delete(field);
        if (field === 'price') clearCustomPrice();
        refresh();
      });
      options.append(button);
      return { value, button };
    }));
    group.append(create('span', 'market-filter-label', label), options);
    get('market-filter-groups').append(group);
  }
}

function clearCustomPrice() {
  state.range = null;
  get('market-price').reset();
  get('market-price-error').hidden = true;
}

function matches(item) {
  const haystack = [item.name, item.description, item.provider, item.material, item.category, item.type].join(' ').toLowerCase();
  if (state.query && !state.query.toLowerCase().split(/\s+/).every(term => haystack.includes(term))) return false;
  for (const [field, value] of filters) {
    if (field === 'price') {
      const [, min, max] = priceOptions.find(option => option[0] === value);
      if (!Number.isFinite(item.price) || item.price < min || item.price >= max) return false;
    } else if (field === 'type' && value === '其他') {
      if (referenceFacetOptions.type.slice(0, -1).includes(item.type)) return false;
    } else if (item[field] !== value) return false;
  }
  return !state.range || (Number.isFinite(item.price) && item.price >= state.range[0] && item.price <= state.range[1]);
}

function tags(item) {
  const node = create('div', 'market-tags');
  const type = create('span', 'market-type', item.type);
  type.dataset.kind = item.type;
  node.append(type, create('span', 'market-license', item.license));
  return node;
}
function priceFooter(item) {
  const node = create('div', 'market-card-footer');
  const price = create('span');
  const label = item.price == null ? '面议' : item.price === 0 ? '免费' : currency.format(item.price);
  price.append(create('strong', '', label));
  if (item.price > 0) price.append(create('small', '', ' 元起'));
  node.append(price);
  return node;
}
function renderCard(item) {
  const card = create('article', 'market-card');
  const heading = create('h3');
  const button = create('button', '', item.name);
  button.type = 'button';
  button.addEventListener('click', () => {
    const name = create('h2', '', item.name);
    name.id = 'detail-name';
    get('market-detail-content').replaceChildren(name, tags(item), create('p', '', item.description), create('p', '', item.provider), priceFooter(item));
    get('market-detail').showModal();
  });
  heading.append(button);
  const provider = create('div', 'market-provider');
  const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  icon.setAttribute('viewBox', '0 0 16 16');
  icon.setAttribute('aria-hidden', 'true');
  const building = document.createElementNS(icon.namespaceURI, 'path');
  building.setAttribute('d', 'M2 14h12M4 14V5l4-3v12m0-9h4v9M6 7v1m0 2v1m4-4v1m0 2v1');
  icon.append(building);
  provider.append(icon, create('span', 'market-provider-label', '提供方'), create('span', 'market-provider-name', item.provider));
  card.append(heading, tags(item), create('p', '', item.description), provider, priceFooter(item));
  return card;
}

function activeConditions() {
  const list = get('market-active');
  list.replaceChildren();
  for (const [field, value] of filters) {
    addCondition(value, () => filters.delete(field));
  }
  if (state.query) addCondition(state.query, () => { state.query = ''; queryInput.value = ''; });
  if (state.range) {
    const [min, max] = state.range;
    addCondition(`${min}–${Number.isFinite(max) ? max : '不限'} 元`, clearCustomPrice);
  }
  list.hidden = !list.childElementCount;

  function addCondition(value, remove) {
    const button = create('button', '', `${value} ×`);
    button.type = 'button';
    button.setAttribute('aria-label', `移除条件 ${value}`);
    button.addEventListener('click', () => { remove(); refresh(); });
    list.append(button);
  }
}

function render() {
  for (const [field, entries] of chips) {
    for (const { value, button } of entries) {
      button.setAttribute('aria-pressed', String(!(field === 'price' && state.range) && (filters.get(field) || '') === value));
    }
  }
  activeConditions();
  const items = catalog.filter(matches);
  const sort = state.sort;
  if (sort === 'price-up') items.sort((a, b) => (a.price ?? Infinity) - (b.price ?? Infinity));
  if (sort === 'price-down') items.sort((a, b) => (b.price ?? -Infinity) - (a.price ?? -Infinity));
  if (sort === 'date') items.sort((a, b) => b.date.localeCompare(a.date));
  const size = 12;
  const pages = Math.max(1, Math.ceil(items.length / size));
  state.page = Math.min(state.page, pages);
  const start = (state.page - 1) * size;
  grid.replaceChildren(...items.slice(start, start + size).map(renderCard));
  get('market-count').textContent = `共 ${items.length} 条`;
  get('market-empty').hidden = items.length !== 0;
  get('market-empty').textContent = '未找到符合条件的产品，请调整搜索词或筛选条件。';
  get('market-pagination').hidden = items.length === 0;
  const pagination = get('market-pages');
  pagination.replaceChildren();
  pageButton('‹', state.page - 1, '上一页');
  for (let page = 1; page <= pages; page++) pageButton(String(page), page, `第 ${page} 页`);
  pageButton('›', state.page + 1, '下一页');

  function pageButton(label, page, accessibleName) {
    const button = create('button', '', label);
    button.type = 'button';
    button.setAttribute('aria-label', accessibleName);
    button.disabled = page < 1 || page > pages;
    if (label === String(state.page)) button.setAttribute('aria-current', 'page');
    button.addEventListener('click', () => {
      state.page = page;
      render();
      get('results-title').scrollIntoView({ block: 'start' });
      pagination.querySelector('[aria-current="page"]')?.focus({ preventScroll: true });
    });
    pagination.append(button);
  }
}

function refresh() {
  state.page = 1;
  const url = new URL(location.href);
  if (state.query) url.searchParams.set('q', state.query);
  else url.searchParams.delete('q');
  history.replaceState(null, '', url);
  render();
}

queryInput.value = state.query;
get('market-search').addEventListener('submit', event => {
  event.preventDefault();
  state.query = queryInput.value.trim();
  refresh();
});
queryInput.addEventListener('search', () => {
  if (!queryInput.value) { state.query = ''; refresh(); }
});
get('market-price').addEventListener('submit', event => {
  event.preventDefault();
  const min = get('market-min').value;
  const max = get('market-max').value;
  const range = [min ? Number(min) : 0, max ? Number(max) : Infinity];
  get('market-price-error').hidden = range[0] <= range[1];
  if (range[0] > range[1]) return;
  filters.delete('price');
  state.range = min || max ? range : null;
  refresh();
});
const filterDisclosure = get('market-filter-content').closest('details');
const filterDisclosureKey = 'intermat-market-filters-collapsed';
try {
  filterDisclosure.open = localStorage.getItem(filterDisclosureKey) !== 'true';
} catch { /* The filter panel remains usable without browser storage. */ }
filterDisclosure.addEventListener('toggle', () => {
  try {
    localStorage.setItem(filterDisclosureKey, String(!filterDisclosure.open));
  } catch { /* The current panel state remains available. */ }
});
get('market-reset').addEventListener('click', () => {
  filters.clear();
  clearCustomPrice();
  queryInput.value = state.query = '';
  setSort('recommended');
  refresh();
});
const sortMenu = get('market-sort');
const sortOptions = [...sortMenu.querySelectorAll('[data-sort]')];
const sortTrigger = sortMenu.querySelector('summary');
function setSort(value) {
  state.sort = value;
  for (const option of sortOptions) {
    const selected = option.dataset.sort === value;
    option.setAttribute('aria-pressed', String(selected));
    if (selected) get('market-sort-label').textContent = option.textContent;
  }
}
setSort(state.sort);
sortMenu.addEventListener('click', event => {
  const option = event.target.closest('[data-sort]');
  if (!option) return;
  setSort(option.dataset.sort);
  sortMenu.open = false;
  sortTrigger.focus();
  refresh();
});
sortMenu.addEventListener('keydown', event => {
  if (event.key !== 'Escape' || !sortMenu.open) return;
  sortMenu.open = false;
  sortTrigger.focus();
});
document.addEventListener('click', event => {
  if (!sortMenu.contains(event.target)) sortMenu.open = false;
});

const demandForm = get('market-demand-form');
const draftKey = 'intermat-market-demand-draft';
get('market-publish').addEventListener('click', () => {
  get('market-draft-status').textContent = '';
  try {
    const draft = JSON.parse(localStorage.getItem(draftKey) || 'null');
    if (draft) {
      demandForm.elements.title.value = draft.title || '';
      demandForm.elements.description.value = draft.description || '';
    }
  } catch { /* The form remains available when browser storage is unavailable. */ }
  get('market-demand-dialog').showModal();
});
demandForm.addEventListener('submit', event => {
  event.preventDefault();
  const values = new FormData(demandForm);
  try {
    localStorage.setItem(draftKey, JSON.stringify(Object.fromEntries(values)));
    get('market-draft-status').textContent = '草稿已保存到当前浏览器。';
  } catch {
    get('market-draft-status').textContent = '当前浏览器无法保存草稿。';
  }
});

try {
  const response = await fetch('./market-data.json?v=market-review-v6');
  if (!response.ok) throw new Error('Product data failed to load');
  catalog = await response.json();
  makeFilters();
  render();
} catch {
  get('market-empty').hidden = false;
  get('market-empty').textContent = '产品列表加载失败，请刷新页面后重试。';
} finally {
  grid.setAttribute('aria-busy', 'false');
}
