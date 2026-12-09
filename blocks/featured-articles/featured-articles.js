import { decorateIcons } from '../../scripts/aem.js';
import { el, fetchArticle, buildArticleCard } from '../../scripts/articles.js';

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

export default async function decorate(block) {
  const paths = readPaths(block);
  block.textContent = '';
  if (!paths.length) return;

  const articles = (await Promise.all(paths.map(fetchArticle))).filter(Boolean);
  if (!articles.length) return;

  const firstSection = block.closest('.section') === document.querySelector('main .section');
  const buildCard = (article, { feature, eager }) => buildArticleCard(article, {
    // supporting cards in the split layout are compact and leave out the description
    prefix: 'featured-articles', feature, eager, description: feature,
  });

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
