import { decorateIcons } from '../../scripts/aem.js';
import {
  el, fetchArticle, formatDate, toIsoDate, tagUrl, buildImage, buildAvatar, buildYoutube,
} from '../../scripts/articles.js';

// authors may paste a link, or just type the path / URL as text
function readPaths(block) {
  return [...block.children].flatMap((row) => {
    const links = [...row.querySelectorAll('a[href]')].map((a) => a.getAttribute('href'));
    if (links.length) return links;
    return row.textContent.split(/\s+/).filter((t) => /^(https?:\/\/|\/)/.test(t));
  }).map((href) => {
    try {
      return new URL(href, window.location.href).pathname;
    } catch (e) {
      return null;
    }
  }).filter(Boolean);
}

function buildCard(article, { feature, eager }) {
  const {
    path, title, description, image, video, tags, published, readTime,
    author, authorTitle, authorImage,
  } = article;
  const card = el('article', { class: `featured-articles-card${feature ? ' featured-articles-card-feature' : ''}` });

  const tag = tags[0] && el('a', { class: 'featured-articles-tag', href: tagUrl(tags[0]) }, `#${tags[0]}`);
  const hasMedia = Boolean(video || image);
  if (hasMedia || tag) {
    const media = el('div', { class: `featured-articles-media${hasMedia ? '' : ' featured-articles-media-empty'}` });
    if (video) {
      media.append(buildYoutube(video, title, 'featured-articles-video'));
    } else if (image) {
      const breakpoints = feature
        ? [{ media: '(min-width: 900px)', width: '1200' }, { width: '750' }]
        : [{ width: '750' }];
      media.append(el('a', { href: path, tabindex: '-1', 'aria-hidden': 'true' }, buildImage(image, eager, breakpoints)));
    }
    if (tag) media.append(tag);
    card.append(media);
  }

  const body = el('div', { class: 'featured-articles-body' });
  body.append(el('h2', { class: 'featured-articles-title' }, el('a', { href: path }, title)));

  const timeline = el('p', { class: 'featured-articles-timeline' });
  if (published) {
    timeline.append(el('time', { datetime: toIsoDate(published.date) }, formatDate(published.date)));
  }
  if (readTime) {
    if (published) timeline.append(el('span', { class: 'featured-articles-dot', 'aria-hidden': 'true' }, '•'));
    timeline.append(el(
      'span',
      { class: 'featured-articles-read-time' },
      el('span', { class: 'icon icon-clock' }),
      el('span', { class: 'featured-articles-sr-only' }, 'Read time: '),
      readTime,
    ));
  }
  if (timeline.children.length) body.append(timeline);

  // supporting cards in the split layout are compact and leave out the description
  if (description && feature) body.append(el('p', { class: 'featured-articles-description' }, description));

  if (author) {
    body.append(el(
      'div',
      { class: 'featured-articles-author' },
      buildAvatar(author, authorImage, 'featured-articles-avatar'),
      el(
        'p',
        {},
        'By ',
        el('strong', { class: 'featured-articles-author-name' }, author),
        authorTitle && el('span', { class: 'featured-articles-author-title' }, authorTitle),
      ),
    ));
  }
  card.append(body);
  return card;
}

export default async function decorate(block) {
  const paths = readPaths(block);
  block.textContent = '';
  if (!paths.length) return;

  const articles = (await Promise.all(paths.map(fetchArticle))).filter(Boolean);
  if (!articles.length) return;

  const firstSection = block.closest('.section') === document.querySelector('main .section');

  if (block.classList.contains('split')) {
    const [first, ...rest] = articles;
    block.append(el('div', { class: 'featured-articles-feature' }, buildCard(first, { feature: true, eager: firstSection })));
    if (rest.length) {
      block.append(el(
        'div',
        { class: 'featured-articles-supporting' },
        ...rest.map((a) => buildCard(a, { feature: false, eager: false })),
      ));
    } else {
      block.classList.add('featured-articles-single');
    }
  } else {
    block.append(...articles.map((a, i) => buildCard(a, {
      feature: true, eager: firstSection && i === 0,
    })));
  }
  decorateIcons(block);
}
