import { decorate as decorateBlocks } from
  'https://tools.aem.live/tools/sidekick/library/plugins/blocks/blocks.js';

function flattenTemplateRoots(container) {
  const blockList = container.querySelector('block-list');
  const root = blockList?.shadowRoot;
  const sideNav = root?.querySelector('sp-sidenav');

  if (!sideNav) {
    return;
  }

  const templatesParent = [...sideNav.querySelectorAll(':scope > sp-sidenav-item')]
    .find(item => item.getAttribute('label') === 'Templates');

  if (!templatesParent) {
    return;
  }

  const templateItems = [...templatesParent.querySelectorAll(':scope > sp-sidenav-item')];

  templateItems.forEach((templateItem) => {
    templateItem.removeAttribute('aria-hidden');
    templateItem.removeAttribute('expanded');
    sideNav.append(templateItem);
  });

  templatesParent.remove();
}

/**
 * Normalize template library rows before passing them to the blocks plugin.
 *
 * The blocks plugin expects blockData.url to be an absolute URL because it
 * creates URL objects during clipboard/image processing. A multi-sheet
 * library can expose only name and path, so this plugin supplies the URL.
 */
export async function decorate(container, data, searchTerm, context) {
  const normalizedData = (data ?? []).map((item) => {
    const source = item.url ?? item.path;

    if (!source) {
      return item;
    }

    return {
      ...item,
      url: new URL(source, window.location.origin).href,
      path: item.path ?? new URL(source, window.location.origin).pathname,
    };
  });

  await decorateBlocks(container, normalizedData, searchTerm, context);

  requestAnimationFrame(() => {
    requestAnimationFrame(() => flattenTemplateRoots(container));
  });
}

export default {
  title: 'Templates',
  searchEnabled: false,
};
