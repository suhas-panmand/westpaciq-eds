import { decorateIcons } from '../../scripts/aem.js';
import {
  el, fetchIndex, fromIndexRow, buildArticleCard,
} from '../../scripts/articles.js';

const DEFAULT_INDEX = '/articles/query-index.json';
const DEFAULT_PAGE_SIZE = 9;
// column count per breakpoint, widest first
const COLUMNS = [
  { query: '(min-width: 900px)', count: 3 },
  { query: '(min-width: 600px)', count: 2 },
];

// rows are "key | value" pairs; a single-cell row is read as the folder
function readConfig(block) {
  const config = {};
  [...block.children].forEach((row) => {
    const cells = [...row.children];
    if (!cells.length) return;
    const valueCell = cells[cells.length - 1];
    const link = valueCell.querySelector('a[href]');
    const value = link ? link.getAttribute('href') : valueCell.textContent.trim();
    const key = cells.length > 1 ? cells[0].textContent.trim().toLowerCase().replace(/\s+/g, '-') : 'folder';
    if (value) config[key] = value;
  });
  return config;
}

function toPath(value) {
  try {
    return new URL(value, window.location.href).pathname.replace(/\/+$/, '');
  } catch (e) {
    return '';
  }
}

// a section page such as /economics lists /articles/economics by default
function defaultFolder() {
  const [section] = window.location.pathname.split('/').filter(Boolean);
  return section && section !== 'articles' ? `/articles/${section}` : '/articles';
}

function sortTime(article) {
  return article.published?.date.getTime() || article.lastModified * 1000 || 0;
}

function columnCount() {
  return COLUMNS.find(({ query }) => window.matchMedia(query).matches)?.count || 1;
}

export default async function decorate(block) {
  const config = readConfig(block);
  const folder = toPath(config.folder || defaultFolder());
  const indexUrl = toPath(config.index || DEFAULT_INDEX) || DEFAULT_INDEX;
  const parsedSize = parseInt(config.articles || config.limit, 10);
  const pageSize = Number.isNaN(parsedSize) || parsedSize < 1 ? DEFAULT_PAGE_SIZE : parsedSize;
  const searchUrl = config.search || config['search-link'];
  block.textContent = '';

  const rows = await fetchIndex(indexUrl);
  const current = window.location.pathname;
  const articles = rows
    .filter((row) => row.path?.startsWith(`${folder}/`) && row.path !== current && !/\/(index)?$/.test(row.path))
    .map(fromIndexRow)
    .filter((a) => a.title)
    .sort((a, b) => sortTime(b) - sortTime(a));

  if (!articles.length) {
    block.append(el('p', { class: 'article-well-empty' }, 'There are no articles to show yet.'));
    return;
  }

  const grid = el('div', { class: 'article-well-grid' });
  const status = el('p', { class: 'article-well-status', 'aria-live': 'polite' });
  const cards = [];

  // cards are dealt across the columns left to right so reading order stays newest first
  const layout = () => {
    const count = columnCount();
    const columns = Array.from({ length: count }, () => el('div', { class: 'article-well-column', role: 'list' }));
    cards.forEach((card, i) => columns[i % count].append(card));
    grid.replaceChildren(...columns);
    grid.dataset.columns = count;
  };

  const more = el('button', { type: 'button', class: 'article-well-more' }, 'Show more articles');
  const actions = el('div', { class: 'article-well-actions' }, more);
  if (searchUrl) actions.append(el('a', { class: 'article-well-search', href: searchUrl }, 'Search for more articles'));

  const showNext = () => {
    const batch = articles.slice(cards.length, cards.length + pageSize).map((article) => {
      const card = buildArticleCard(article, { prefix: 'article-well' });
      card.setAttribute('role', 'listitem');
      return card;
    });
    cards.push(...batch);
    batch.forEach((card) => decorateIcons(card));
    layout();
    more.hidden = cards.length >= articles.length;
    status.textContent = `Showing ${cards.length} of ${articles.length} articles`;
    return batch;
  };

  more.addEventListener('click', () => {
    const [first] = showNext();
    // move focus to the first new article so keyboard users continue from there
    first?.querySelector('.article-well-title a')?.focus();
  });

  COLUMNS.forEach(({ query }) => window.matchMedia(query).addEventListener('change', layout));

  block.append(grid, status, actions);
  showNext();
}
