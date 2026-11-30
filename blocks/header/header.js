import { getMetadata, decorateIcons } from '../../scripts/aem.js';
import { loadFragment } from '../fragment/fragment.js';

// the full horizontal nav is only shown on large screens, smaller screens use the sidebar
const isDesktop = window.matchMedia('(min-width: 1200px)');

function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  Object.entries(attrs).forEach(([k, v]) => node.setAttribute(k, v));
  node.append(...children);
  return node;
}

function iconSpan(name) {
  return el('span', { class: `icon icon-${name}` });
}

function closeDropdowns(nav, except) {
  nav.querySelectorAll('.nav-drop > button[aria-expanded="true"]').forEach((btn) => {
    if (btn !== except) btn.setAttribute('aria-expanded', 'false');
  });
}

function toggleSearch(nav, force) {
  const button = nav.querySelector('.nav-search-toggle');
  if (!button) return;
  const expanded = force ?? button.getAttribute('aria-expanded') !== 'true';
  button.setAttribute('aria-expanded', expanded);
  button.setAttribute('aria-label', expanded ? 'Close search' : 'Open search');
  nav.classList.toggle('search-open', expanded);
  if (expanded) nav.querySelector('.nav-search-form input').focus();
}

function toggleMenu(nav, force) {
  const expanded = force ?? nav.getAttribute('aria-expanded') !== 'true';
  // the sidebar menu only exists below the desktop breakpoint
  const open = expanded && !isDesktop.matches;
  nav.setAttribute('aria-expanded', open);
  document.body.style.overflowY = open ? 'hidden' : '';
  nav.querySelector('.nav-hamburger button')?.setAttribute('aria-label', open ? 'Close navigation' : 'Open navigation');
  if (open) {
    toggleSearch(nav, false);
    nav.querySelector('.nav-sections a, .nav-sections button')?.focus();
  }
}

function onKeydown(e) {
  if (e.code !== 'Escape') return;
  const nav = document.getElementById('nav');
  if (!nav) return;
  const openDrop = nav.querySelector('.nav-drop > button[aria-expanded="true"]');
  if (openDrop) {
    closeDropdowns(nav);
    openDrop.focus();
  } else if (nav.classList.contains('search-open')) {
    toggleSearch(nav, false);
    nav.querySelector('.nav-search-toggle').focus();
  } else if (nav.getAttribute('aria-expanded') === 'true') {
    toggleMenu(nav, false);
    nav.querySelector('.nav-hamburger button').focus();
  }
}

function buildBrand(section) {
  const brand = el('div', { class: 'nav-brand' });
  const link = section?.querySelector('a');
  if (link) {
    link.className = '';
    link.removeAttribute('title');
    if (!link.getAttribute('aria-label')) link.setAttribute('aria-label', link.textContent.trim() || 'Home');
    brand.append(link);
  } else {
    brand.append(el('a', { href: '/', 'aria-label': 'Home' }, iconSpan('logo')));
  }
  return brand;
}

function buildSections(section) {
  const sections = el('div', { class: 'nav-sections', id: 'nav-sections' });
  const header = el('div', { class: 'nav-sections-header' });
  const close = el('button', { type: 'button', class: 'nav-sections-close' }, 'Close');
  header.append(close);
  sections.append(header);

  const list = section?.querySelector('ul');
  if (!list) return sections;
  list.querySelectorAll(':scope > li').forEach((li) => {
    // authors may wrap links in paragraphs; unwrap so the items style consistently
    li.querySelectorAll(':scope > p').forEach((p) => p.replaceWith(...p.childNodes));
    li.querySelectorAll('a').forEach((a) => { a.className = ''; });
    const subList = li.querySelector(':scope > ul');
    if (!subList) return;
    li.classList.add('nav-drop');
    const button = el('button', { type: 'button', 'aria-expanded': 'false' });
    [...li.childNodes].forEach((node) => {
      if (node !== subList) button.append(node);
    });
    // a link label inside a button is not valid; keep its text only
    button.querySelectorAll('a').forEach((a) => a.replaceWith(...a.childNodes));
    li.prepend(button);
  });
  sections.append(el('nav', { 'aria-label': 'Main' }, list));
  return sections;
}

function buildTools(section, brandHref) {
  const utility = el('ul', { class: 'nav-utility' });
  const actions = el('ul', { class: 'nav-actions' });
  let searchHref = null;

  section?.querySelectorAll('a[href]').forEach((a) => {
    const text = a.textContent.trim();
    if (a.querySelector('.icon-search') || (!text && /search/i.test(a.href))) {
      searchHref = a.getAttribute('href');
      return;
    }
    if (a.classList.contains('button')) {
      const primary = a.classList.contains('primary') || a.classList.contains('accent');
      a.className = `nav-action ${primary ? 'primary' : 'secondary'}`;
      // the mobile action bar shows an icon above each label
      if (!a.querySelector('.icon')) a.prepend(iconSpan(primary ? 'write' : 'padlock'));
      const label = el('span', { class: 'nav-action-label' });
      [...a.childNodes].forEach((n) => { if (!n.classList?.contains('icon')) label.append(n); });
      a.append(label);
      // keeps the same id as the live site so analytics and the sign-in dialog can find it
      if (/^sign in$/i.test(label.textContent.trim())) a.id = 'btnSignIn';
      actions.append(el('li', {}, a));
      return;
    }
    a.className = '';
    utility.append(el('li', {}, a));
  });

  const home = el('a', { href: brandHref, class: 'nav-action' }, iconSpan('house'), el('span', { class: 'nav-action-label' }, 'Home'));
  actions.append(el('li', { class: 'nav-actions-home' }, home));
  return { utility, actions, searchHref };
}

function buildSearch(href) {
  const search = el('div', { class: 'nav-search' });
  const toggle = el('button', {
    type: 'button',
    class: 'nav-search-toggle',
    'aria-expanded': 'false',
    'aria-controls': 'nav-search-form',
    'aria-label': 'Open search',
  }, iconSpan('search'));
  const input = el('input', {
    type: 'search', name: 'query', placeholder: 'Search', autocomplete: 'off', 'aria-label': 'Search',
  });
  const form = el('form', {
    class: 'nav-search-form', id: 'nav-search-form', role: 'search', action: new URL(href, window.location).pathname, method: 'get',
  }, input, el('button', { type: 'submit' }, 'Go'));
  search.append(toggle, form);
  return search;
}

/**
 * loads and decorates the header, mainly the nav
 * @param {Element} block The header block element
 */
export default async function decorate(block) {
  const navMeta = getMetadata('nav');
  const navPath = navMeta ? new URL(navMeta, window.location).pathname : '/nav';
  const fragment = await loadFragment(navPath);
  const [brandSection, sectionsSection, toolsSection] = fragment ? [...fragment.children] : [];

  const brand = buildBrand(brandSection);
  const sections = buildSections(sectionsSection);
  const brandHref = brand.querySelector('a').getAttribute('href') || '/';
  const { utility, actions, searchHref } = buildTools(toolsSection, brandHref);

  const hamburger = el('div', { class: 'nav-hamburger' }, el('button', {
    type: 'button', 'aria-controls': 'nav-sections', 'aria-label': 'Open navigation',
  }, el('span', { class: 'nav-hamburger-icon' }), el('span', { class: 'nav-hamburger-label' }, 'Menu')));

  const backdrop = el('div', { class: 'nav-backdrop' });
  const nav = el('div', { id: 'nav', 'aria-expanded': 'false' }, hamburger, brand, utility, sections, actions);
  if (searchHref) nav.append(buildSearch(searchHref));
  nav.append(backdrop);
  decorateIcons(nav);

  // mark the section matching the current page as active
  nav.querySelectorAll('.nav-sections a[href]').forEach((a) => {
    const { pathname } = new URL(a.href, window.location);
    if (pathname !== '/' && window.location.pathname.startsWith(pathname)) {
      a.setAttribute('aria-current', 'page');
      a.closest('.nav-sections nav > ul > li')?.classList.add('active');
    }
  });

  hamburger.querySelector('button').addEventListener('click', () => toggleMenu(nav));
  sections.querySelector('.nav-sections-close').addEventListener('click', () => {
    toggleMenu(nav, false);
    hamburger.querySelector('button').focus();
  });
  backdrop.addEventListener('click', () => toggleMenu(nav, false));
  nav.querySelector('.nav-search-toggle')?.addEventListener('click', () => toggleSearch(nav));
  nav.querySelectorAll('.nav-drop > button').forEach((button) => {
    button.addEventListener('click', () => {
      const expanded = button.getAttribute('aria-expanded') === 'true';
      if (isDesktop.matches) closeDropdowns(nav, button);
      button.setAttribute('aria-expanded', !expanded);
    });
  });
  nav.addEventListener('focusout', (e) => {
    if (isDesktop.matches && !e.relatedTarget?.closest('.nav-drop')) closeDropdowns(nav);
  });
  window.addEventListener('keydown', onKeydown);
  isDesktop.addEventListener('change', () => {
    toggleMenu(nav, false);
    closeDropdowns(nav);
  });

  const signInButton = nav.querySelector('#btnSignIn');
  signInButton?.setAttribute('aria-haspopup', 'dialog');
  signInButton?.addEventListener('click', async (e) => {
    e.preventDefault();
    toggleMenu(nav, false);
    const { default: openSignIn } = await import('../../scripts/sign-in.js');
    openSignIn({ trigger: signInButton });
  });

  block.textContent = '';
  block.append(el('div', { class: 'nav-wrapper' }, nav));
}
