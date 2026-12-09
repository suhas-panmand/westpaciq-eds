import { createOptimizedPicture } from './aem.js';

const WORDS_PER_MINUTE = 200;
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July',
  'August', 'September', 'October', 'November', 'December'];

export function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  Object.entries(attrs).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== false) node.setAttribute(k, v);
  });
  node.append(...children.filter((c) => c !== undefined && c !== null && c !== ''));
  return node;
}

function readMeta(doc, name) {
  const attr = name.includes(':') ? 'property' : 'name';
  return [...doc.head.querySelectorAll(`meta[${attr}="${name}"]`)]
    .map((m) => m.content.trim())
    .filter(Boolean);
}

const meta = (doc, name) => readMeta(doc, name)[0] || '';

/**
 * Parses authored dates such as "2026-11-27", "2026-11-27 08:55" or "November 27 2026".
 * ISO-like values are read as local wall-clock time so the authored day never shifts.
 */
export function parseDate(value) {
  if (!value) return null;
  const iso = value.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T ](\d{1,2}):(\d{2}))?/);
  if (iso) {
    const [, y, m, d, hh = 0, mm = 0] = iso.map((v) => (v === undefined ? v : Number(v)));
    return { date: new Date(y, m - 1, d, hh, mm), hasTime: iso[4] !== undefined };
  }
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : { date: parsed, hasTime: /\d:\d/.test(value) };
}

export function formatDate(date) {
  return `${MONTHS[date.getMonth()]} ${date.getDate()} ${date.getFullYear()}`;
}

export function formatTime(date) {
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
}

export function toIsoDate(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function computeReadTime(doc) {
  const authored = meta(doc, 'read-time');
  if (authored) return /^\d+$/.test(authored) ? `${authored} mins` : authored;
  const words = (doc.querySelector('main')?.textContent || '').split(/\s+/).filter(Boolean).length;
  if (!words) return '';
  const mins = Math.max(1, Math.round(words / WORDS_PER_MINUTE));
  return `${mins} min${mins === 1 ? '' : 's'}`;
}

function parseTags(doc) {
  // the pipeline emits "Tags" metadata as article:tag, but keep a plain "tags" fallback
  const tags = readMeta(doc, 'article:tag');
  const list = tags.length ? tags : meta(doc, 'tags').split(',');
  return list.map((t) => t.trim().replace(/^#/, '')).filter(Boolean);
}

function firstImage(doc, baseUrl) {
  const img = doc.querySelector('main img');
  const src = img?.getAttribute('src') || meta(doc, 'og:image');
  if (!src || src.includes('default-meta-image')) return null;
  return { src: new URL(src, baseUrl).href, alt: img?.getAttribute('alt') || '' };
}

/**
 * Returns the YouTube video id for youtube.com/watch, youtu.be, /embed/ and /shorts/ URLs.
 */
export function youtubeId(href) {
  try {
    const url = new URL(href, window.location.href);
    const host = url.hostname.replace(/^(www|m)\./, '');
    let id = '';
    if (host === 'youtu.be') [, id] = url.pathname.split('/');
    else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
      id = url.searchParams.get('v') || url.pathname.match(/^\/(?:embed|shorts|live)\/([^/?]+)/)?.[1] || '';
    }
    return /^[\w-]{11}$/.test(id) ? id : '';
  } catch (e) {
    return '';
  }
}

// a "Video" metadata value wins, otherwise the first YouTube link in the article body
function findVideo(doc) {
  const authored = youtubeId(meta(doc, 'video'));
  if (authored) return authored;
  const link = [...doc.querySelectorAll('main a[href]')].find((a) => youtubeId(a.getAttribute('href')));
  return link ? youtubeId(link.getAttribute('href')) : '';
}

/**
 * Lightweight YouTube embed: shows the thumbnail and only loads the player on click.
 */
export function buildYoutube(id, title, className) {
  const wrapper = el('div', { class: className });
  const thumb = el('img', {
    src: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`, alt: '', loading: 'lazy', decoding: 'async',
  });
  const button = el(
    'button',
    { type: 'button', class: `${className}-play`, 'aria-label': `Play video: ${title}` },
    thumb,
    el('span', { class: `${className}-icon`, 'aria-hidden': 'true' }),
  );
  button.addEventListener('click', () => {
    const iframe = el('iframe', {
      src: `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`,
      title,
      allow: 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture',
      allowfullscreen: '',
    });
    button.replaceWith(iframe);
    iframe.focus();
  }, { once: true });
  wrapper.append(button);
  return wrapper;
}

/**
 * Extracts card/header data from an article document (fetched or the current page).
 */
export function getArticleData(doc, url = window.location.href) {
  const title = meta(doc, 'og:title') || doc.querySelector('h1')?.textContent.trim() || doc.title;
  const authorImage = meta(doc, 'author-image');
  return {
    path: new URL(url).pathname,
    title,
    description: meta(doc, 'description') || doc.querySelector('main p')?.textContent.trim() || '',
    image: firstImage(doc, url),
    video: findVideo(doc),
    tags: parseTags(doc),
    published: parseDate(meta(doc, 'publication-date')),
    readTime: computeReadTime(doc),
    author: meta(doc, 'author'),
    authorTitle: meta(doc, 'author-title'),
    authorImage: authorImage ? new URL(authorImage, url).href : '',
  };
}

export async function fetchArticle(path) {
  try {
    const url = new URL(path, window.location.href);
    const resp = await fetch(url.pathname);
    if (!resp.ok) return null;
    const doc = new DOMParser().parseFromString(await resp.text(), 'text/html');
    return getArticleData(doc, url.href);
  } catch (e) {
    return null;
  }
}

export function tagUrl(tag) {
  return `/topic.${tag.toLowerCase()}`;
}

const INDEX_PAGE_SIZE = 500;
const indexCache = new Map();

/**
 * Loads every row of a query index (or sheet), following offset/limit pagination.
 * Results are cached per URL so several blocks on a page share one download.
 */
export function fetchIndex(url) {
  if (!indexCache.has(url)) {
    indexCache.set(url, (async () => {
      const rows = [];
      let offset = 0;
      let total = Infinity;
      while (offset < total) {
        // pages depend on the previous page's total, so they are fetched in sequence
        // eslint-disable-next-line no-await-in-loop
        const resp = await fetch(`${url}?offset=${offset}&limit=${INDEX_PAGE_SIZE}`);
        if (!resp.ok) break;
        // eslint-disable-next-line no-await-in-loop
        const json = await resp.json();
        const data = json.data || [];
        rows.push(...data);
        total = json.total ?? rows.length;
        offset += data.length;
        if (!data.length) break;
      }
      return rows;
    })().catch(() => []));
  }
  return indexCache.get(url);
}

function parseList(value) {
  if (!value) return [];
  if (Array.isArray(value)) return value;
  try {
    const parsed = JSON.parse(value);
    if (Array.isArray(parsed)) return parsed;
  } catch (e) { /* plain comma separated text */ }
  return String(value).split(',');
}

/**
 * Maps a query-index row to the same shape as getArticleData.
 */
export function fromIndexRow(row) {
  const image = row.image && !row.image.includes('default-meta-image') ? { src: row.image, alt: '' } : null;
  const readTimeValue = (row.readTime || '').trim();
  return {
    path: row.path,
    title: row.title || '',
    description: row.description || '',
    image,
    video: youtubeId(row.video || ''),
    tags: parseList(row.tags).map((t) => String(t).trim().replace(/^#/, '')).filter(Boolean),
    published: parseDate(row.publicationDate || ''),
    readTime: /^\d+$/.test(readTimeValue) ? `${readTimeValue} mins` : readTimeValue,
    author: row.author || '',
    authorTitle: row.authorTitle || '',
    authorImage: row.authorImage || '',
    lastModified: Number(row.lastModified) || 0,
  };
}

/**
 * Builds a picture for same-origin (media bus) images and a plain img for external ones,
 * since createOptimizedPicture drops the origin of the source URL.
 */
export function buildImage({ src, alt }, eager = false, breakpoints = undefined) {
  const url = new URL(src, window.location.href);
  if (url.origin === window.location.origin) {
    return createOptimizedPicture(url.pathname, alt, eager, breakpoints);
  }
  return el('img', {
    src: url.href, alt, loading: eager ? 'eager' : 'lazy', decoding: 'async',
  });
}

export function buildAvatar(name, imageSrc, className) {
  if (imageSrc) {
    // decorative: the author's name is always rendered next to the avatar
    return el('span', { class: className }, buildImage({ src: imageSrc, alt: '' }));
  }
  const initials = name.split(/\s+/).map((n) => n[0]).join('')
    .slice(0, 2)
    .toUpperCase();
  return el('span', { class: `${className} ${className}-initials`, 'aria-hidden': 'true' }, initials);
}

/**
 * Builds an article teaser card. Class names are prefixed so each block keeps its own styles.
 * @param {object} article data from getArticleData or an index row (see fromIndexRow)
 * @param {object} options
 * @param {string} options.prefix block class prefix, e.g. "featured-articles"
 * @param {boolean} [options.feature] large card: bigger image breakpoints and a feature class
 * @param {boolean} [options.description] show the description
 * @param {boolean} [options.eager] load the image eagerly (LCP candidates)
 */
export function buildArticleCard(article, {
  prefix, feature = false, description: showDescription = true, eager = false,
}) {
  const {
    path, title, description, image, video, tags, published, readTime,
    author, authorTitle, authorImage,
  } = article;
  const c = (name) => `${prefix}-${name}`;
  const card = el('article', { class: `${c('card')}${feature ? ` ${c('card-feature')}` : ''}` });

  const tag = tags[0] && el('a', { class: c('tag'), href: tagUrl(tags[0]) }, `#${tags[0]}`);
  const hasMedia = Boolean(video || image);
  if (hasMedia || tag) {
    const media = el('div', { class: `${c('media')}${hasMedia ? '' : ` ${c('media-empty')}`}` });
    if (video) {
      media.append(buildYoutube(video, title, c('video')));
    } else if (image) {
      const breakpoints = feature
        ? [{ media: '(min-width: 900px)', width: '1200' }, { width: '750' }]
        : [{ width: '750' }];
      media.append(el('a', { href: path, tabindex: '-1', 'aria-hidden': 'true' }, buildImage(image, eager, breakpoints)));
    }
    if (tag) media.append(tag);
    card.append(media);
  }

  const body = el('div', { class: c('body') });
  body.append(el('h2', { class: c('title') }, el('a', { href: path }, title)));

  const timeline = el('p', { class: c('timeline') });
  if (published) {
    timeline.append(el('time', { datetime: toIsoDate(published.date) }, formatDate(published.date)));
  }
  if (readTime) {
    if (published) timeline.append(el('span', { class: c('dot'), 'aria-hidden': 'true' }, '•'));
    timeline.append(el(
      'span',
      { class: c('read-time') },
      el('span', { class: 'icon icon-clock' }),
      el('span', { class: c('sr-only') }, 'Read time: '),
      readTime,
    ));
  }
  if (timeline.children.length) body.append(timeline);

  if (description && showDescription) body.append(el('p', { class: c('description') }, description));

  if (author) {
    body.append(el(
      'div',
      { class: c('author') },
      buildAvatar(author, authorImage, c('avatar')),
      el(
        'p',
        {},
        'By ',
        el('strong', { class: c('author-name') }, author),
        authorTitle && el('span', { class: c('author-title') }, authorTitle),
      ),
    ));
  }
  card.append(body);
  return card;
}
