import { getMetadata, decorateIcons } from '../../scripts/aem.js';
import { loadFragment } from '../fragment/fragment.js';

function el(tag, className, ...children) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...children);
  return node;
}

function iconName(icon) {
  return [...icon.classList].find((c) => c.startsWith('icon-'))?.substring(5) || 'link';
}

function openExternalInNewTab(container) {
  container.querySelectorAll('a[href]').forEach((a) => {
    const url = new URL(a.href, window.location);
    if (url.protocol.startsWith('http') && url.host !== window.location.host) {
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
    }
  });
}

function buildLinks(section) {
  const links = el('nav', 'footer-links');
  links.setAttribute('aria-label', 'Footer');
  section.querySelectorAll('ul').forEach((ul) => {
    if (ul.parentElement.closest('ul')) return;
    ul.querySelectorAll('a').forEach((a) => { a.className = ''; });
    links.append(ul);
  });
  return links;
}

function buildBrand(section) {
  const social = el('ul', 'footer-social');
  const logo = el('div', 'footer-logo');
  section.querySelectorAll('.icon').forEach((icon) => {
    const name = iconName(icon);
    const link = icon.closest('a');
    if (name === 'westpac' || name === 'logo' || !link) {
      const target = link || icon;
      if (!logo.hasChildNodes()) logo.append(target);
      return;
    }
    link.className = '';
    if (!link.textContent.trim()) link.setAttribute('aria-label', name.replace(/-/g, ' '));
    social.append(el('li', '', link));
  });
  logo.querySelector('img')?.setAttribute('alt', 'Westpac');
  return el('div', 'footer-brand', social, logo);
}

/**
 * loads and decorates the footer
 * @param {Element} block The footer block element
 */
export default async function decorate(block) {
  const footerMeta = getMetadata('footer');
  const footerPath = footerMeta ? new URL(footerMeta, window.location).pathname : '/footer';
  const fragment = await loadFragment(footerPath);
  const sections = fragment ? [...fragment.children] : [];

  const footer = el('div', 'footer-content');
  // authors may omit or reorder sections, so classify each by its content
  sections.forEach((section) => {
    const hasText = [...section.querySelectorAll('p, h1, h2, h3, h4, h5, h6')]
      .some((p) => p.textContent.trim());
    if (section.querySelector('ul') && !footer.querySelector('.footer-links')) {
      footer.append(buildLinks(section));
    } else if (section.querySelector('.icon') && !hasText && !footer.querySelector('.footer-brand')) {
      footer.append(buildBrand(section));
    } else {
      const legal = el('div', 'footer-legal');
      section.querySelectorAll('.default-content-wrapper').forEach((w) => legal.append(...w.childNodes));
      if (!legal.hasChildNodes()) legal.append(...section.childNodes);
      footer.append(legal);
    }
  });

  decorateIcons(footer);
  openExternalInNewTab(footer);
  block.textContent = '';
  block.append(footer);
}
