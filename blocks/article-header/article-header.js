import {
  el, getArticleData, formatDate, formatTime, tagUrl, buildAvatar,
} from '../../scripts/articles.js';

function toLabel(segment) {
  const text = segment.replace(/[-_]+/g, ' ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function buildBreadcrumbs(path, title) {
  // /articles/{section}/... -> Westpac IQ > {Section} > {title}
  const section = path.split('/').filter(Boolean)[1];
  const items = [el('li', {}, el('a', { href: '/' }, 'Westpac IQ'))];
  if (section) items.push(el('li', {}, el('a', { href: `/${section}` }, toLabel(section))));
  items.push(el('li', { 'aria-current': 'page' }, title));
  return el('nav', { class: 'article-header-breadcrumbs', 'aria-label': 'Breadcrumb' }, el('ol', {}, ...items));
}

export default function decorate(block) {
  const heading = block.querySelector('h1');
  const {
    path, title, tags, published, author, authorTitle, authorImage,
  } = getArticleData(document);
  block.textContent = '';

  block.append(buildBreadcrumbs(path, heading?.textContent.trim() || title));
  if (heading) block.append(heading);

  if (tags.length) {
    block.append(el('ul', { class: 'article-header-tags' }, ...tags.map((t) => el('li', {}, el('a', { href: tagUrl(t) }, `#${t}`)))));
  }

  if (author) {
    block.append(el(
      'div',
      { class: 'article-header-author' },
      buildAvatar(author, authorImage, 'article-header-avatar'),
      el(
        'p',
        {},
        'By ',
        el('strong', {}, author),
        authorTitle && ` ${authorTitle}`,
      ),
    ));
  }

  if (published) {
    const { date, hasTime } = published;
    const text = hasTime ? `${formatTime(date)} ${formatDate(date)}` : formatDate(date);
    block.append(el('p', { class: 'article-header-date' }, el('time', { datetime: date.toISOString() }, text)));
  }
}
