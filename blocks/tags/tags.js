const TAGS_URL = '/site-configurations/tags.json';
const DEFAULT_LIMIT = 20;
const LOAD_MORE_COUNT = 10;

// each row may be a single cell or a key/value pair; the value is always the last cell
function rowValue(row) {
  const cells = row ? [...row.children] : [];
  return cells.length ? cells[cells.length - 1].textContent.trim() : '';
}

async function fetchTags() {
  const resp = await fetch(TAGS_URL);
  if (!resp.ok) return [];
  const json = await resp.json();
  return (json.data || [])
    .map(({ tag, url }) => ({ tag: (tag || '').trim().replace(/^#/, ''), url: (url || '').trim() }))
    .filter(({ tag, url }) => tag && url);
}

function buildTag({ tag, url }) {
  const li = document.createElement('li');
  const a = document.createElement('a');
  a.className = 'tags-tag';
  a.href = url;
  a.textContent = `#${tag}`;
  li.append(a);
  return li;
}

export default async function decorate(block) {
  const [titleRow, limitRow] = [...block.children];
  const title = rowValue(titleRow);
  const parsed = parseInt(rowValue(limitRow), 10);
  const limit = Number.isNaN(parsed) || parsed < 1 ? DEFAULT_LIMIT : parsed;

  block.textContent = '';
  if (title) {
    const heading = document.createElement('h2');
    heading.className = 'tags-title';
    heading.textContent = title;
    block.append(heading);
  }

  const tags = await fetchTags();
  if (!tags.length) return;

  const list = document.createElement('ul');
  list.className = 'tags-list';
  tags.slice(0, limit).forEach((t) => list.append(buildTag(t)));
  block.append(list);

  if (tags.length <= limit) return;

  const moreItem = document.createElement('li');
  moreItem.className = 'tags-more';
  const more = document.createElement('button');
  more.type = 'button';
  more.className = 'tags-more-button';
  more.textContent = 'Show more tags';
  moreItem.append(more);
  list.append(moreItem);

  let shown = limit;
  more.addEventListener('click', () => {
    const batch = tags.slice(shown, shown + LOAD_MORE_COUNT).map(buildTag);
    moreItem.before(...batch);
    shown += batch.length;
    if (shown >= tags.length) {
      moreItem.remove();
      // keep keyboard users in place now that the button is gone
      batch[0].querySelector('a').focus();
    }
  });
}
