const ASSET_JSON_PATH = '/assets/assets.json';
const ROW_HEIGHT = 290;

const searchInput = document.querySelector('#asset-search');
const searchStatus = document.querySelector('#asset-count');
const statusElement = document.querySelector('#assets-status');
const scrollElement = document.querySelector('#assets-scroll');
const canvasElement = document.querySelector('#assets-canvas');
const gridElement = document.querySelector('#assets-grid');
const toastElement = document.querySelector('#assets-toast');

let assets = [];
let filteredAssets = [];
let renderFrame = 0;
let toastTimer;
const metadataCache = new Map();

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

function getAssetUrl(asset) {
  const path = (asset.path || '').replaceAll('_', '-').toLowerCase();
  if (/^https?:\/\//i.test(path)) return path;
  return new URL(path.startsWith('/') ? path : `/${path}`, window.location.origin).href;
}

function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) return 'Size unavailable';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(bytes < 10240 ? 1 : 0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function showToast(message, type = 'success') {
  window.clearTimeout(toastTimer);
  toastElement.textContent = message;
  toastElement.className = `assets-toast visible ${type}`;
  toastTimer = window.setTimeout(() => {
    toastElement.className = 'assets-toast';
  }, 2600);
}

async function fetchAssetMetadata() {
  const firstResponse = await fetch(ASSET_JSON_PATH, { cache: 'no-cache' });
  if (!firstResponse.ok) throw new Error(`Unable to load assets (${firstResponse.status})`);

  const firstPage = await firstResponse.json();
  const loadedAssets = [...(firstPage.data || [])];
  const total = Number(firstPage.total) || loadedAssets.length;

  if (loadedAssets.length > 0 && loadedAssets.length < total) {
    let offset = loadedAssets.length;
    const limit = firstPage.limit || loadedAssets.length;

    while (offset < total) {
      const pageUrl = new URL(ASSET_JSON_PATH, window.location.origin);
      pageUrl.searchParams.set('offset', String(offset));
      pageUrl.searchParams.set('limit', String(limit));

      const response = await fetch(pageUrl.href, { cache: 'no-cache' });
      if (!response.ok) break;

      const page = await response.json();
      const pageData = page.data || [];
      if (pageData.length === 0) break;

      loadedAssets.push(...pageData);
      offset += pageData.length;

      if (pageData.length < limit) break;
    }
  }

  return loadedAssets;
}

async function loadAssetFileMetadata(assetUrl, cardElement) {
  if (metadataCache.has(assetUrl)) {
    applyAssetMetadata(cardElement, metadataCache.get(assetUrl));
    return;
  }

  let metadata = metadataCache.get(assetUrl) || { bytes: null, width: null, height: null };

  try {
    const response = await fetch(assetUrl, { method: 'HEAD', cache: 'force-cache' });
    if (response.ok) {
      const contentLength = response.headers.get('content-length');
      if (contentLength) metadata.bytes = Number(contentLength);
    }
  } catch {
    // The preview image and dimensions can still load if HEAD is unavailable.
  }

  metadataCache.set(assetUrl, metadata);
  applyAssetMetadata(cardElement, metadata);
}

function applyAssetMetadata(cardElement, metadata) {
  if (!cardElement.isConnected) return;

  const metaElement = cardElement.querySelector('.asset-meta');
  const dimensions = metadata.width && metadata.height
    ? `${metadata.width} × ${metadata.height}`
    : 'Loading dimensions';

  const size = metadata.bytes == null ? 'Size unavailable' : formatBytes(metadata.bytes);
  metaElement.textContent = `${dimensions} • ${size}`;

  cardElement.dataset.width = metadata.width || '';
  cardElement.dataset.height = metadata.height || '';
}

function getColumns() {
  return scrollElement.clientWidth >= 620 ? 2 : 1;
}

function scheduleVirtualRender() {
  if (renderFrame) return;

  renderFrame = window.requestAnimationFrame(() => {
    renderFrame = 0;
    renderVirtualList();
  });
}

function renderVirtualList() {
  const columns = getColumns();
  const rowCount = Math.ceil(filteredAssets.length / columns);
  canvasElement.style.height = `${rowCount * ROW_HEIGHT}px`;
  gridElement.style.setProperty('--columns', String(columns));

  const firstRenderedRow = Math.max(0, Math.floor(scrollElement.scrollTop / ROW_HEIGHT) - 2);
  const lastVisibleRow = Math.ceil((scrollElement.scrollTop + scrollElement.clientHeight) / ROW_HEIGHT);
  const lastRenderedRow = Math.min(rowCount, lastVisibleRow + 2);

  const start = firstRenderedRow * columns;
  const end = Math.min(filteredAssets.length, lastRenderedRow * columns);

  gridElement.style.top = `${firstRenderedRow * ROW_HEIGHT}px`;
  gridElement.innerHTML = filteredAssets.slice(start, end).map((asset, offset) => {
    const index = start + offset;
    const name = asset.name || `Asset ${index + 1}`;
    const assetUrl = getAssetUrl(asset);

    return `
      <article class="asset-card" role="button" tabindex="0"
        data-index="${index}" data-url="${escapeHtml(assetUrl)}"
        aria-label="Copy ${escapeHtml(name)}">
        <div class="asset-preview">
          <img src="${escapeHtml(assetUrl)}" alt="${escapeHtml(name)}" loading="lazy" draggable="false">
        </div>
        <div class="asset-details">
          <div class="asset-name" title="${escapeHtml(name)}">${escapeHtml(name)}</div>
          <div class="asset-meta">Loading dimensions • Size unavailable</div>
        </div>
      </article>`;
  }).join('');

  gridElement.querySelectorAll('.asset-card').forEach((cardElement) => {
    const imageElement = cardElement.querySelector('img');
    const assetUrl = cardElement.dataset.url;

    loadAssetFileMetadata(assetUrl, cardElement);

    imageElement.addEventListener('load', () => {
      const cached = metadataCache.get(assetUrl) || {};
      cached.width = imageElement.naturalWidth;
      cached.height = imageElement.naturalHeight;
      metadataCache.set(assetUrl, cached);
      applyAssetMetadata(cardElement, cached);
    });

    imageElement.addEventListener('error', () => {
      const metaElement = cardElement.querySelector('.asset-meta');
      metaElement.textContent = 'Preview unavailable • Size unavailable';
    });

    cardElement.addEventListener('click', () => copyAsset(cardElement));
    cardElement.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        copyAsset(cardElement);
      }
    });
  });
}

function updateSearch() {
  const query = searchInput.value.trim().toLowerCase();
  filteredAssets = query
    ? assets.filter((asset) => {
      const name = String(asset.name || '').toLowerCase();
      const path = String(asset.path || '').toLowerCase();
      return name.includes(query) || path.includes(query);
    })
    : [...assets];

  searchStatus.textContent = `${filteredAssets.length} ${filteredAssets.length === 1 ? 'asset' : 'assets'}`;
  scrollElement.scrollTop = 0;
  scheduleVirtualRender();
}

function getCardAsset(cardElement) {
  const index = Number(cardElement.dataset.index);
  return filteredAssets[index];
}

async function convertToPng(blob) {
  if (typeof createImageBitmap !== 'function') throw new Error('Image conversion is unavailable');

  const bitmap = await createImageBitmap(blob);
  const canvas = document.createElement('canvas');
  canvas.width = bitmap.width;
  canvas.height = bitmap.height;
  const context = canvas.getContext('2d');
  context.drawImage(bitmap, 0, 0);

  const pngBlob = await new Promise((resolve, reject) => {
    canvas.toBlob((result) => result ? resolve(result) : reject(new Error('Unable to create PNG')), 'image/png');
  });

  bitmap.close?.();
  return pngBlob;
}

async function copyAsset(cardElement) {
  const asset = getCardAsset(cardElement);
  if (!asset) return;

  const assetName = asset.name || 'asset';
  const assetUrl = cardElement.dataset.url;

  try {
    if (!navigator.clipboard || typeof ClipboardItem === 'undefined') {
      throw new Error('The Clipboard API is not available');
    }

    const response = await fetch(assetUrl, { cache: 'force-cache' });
    if (!response.ok) throw new Error(`Unable to fetch image (${response.status})`);

    const originalBlob = await response.blob();
    const width = cardElement.dataset.width;
    const height = cardElement.dataset.height;
    const widthAttribute = width ? ` width="${escapeHtml(width)}"` : '';
    const heightAttribute = height ? ` height="${escapeHtml(height)}"` : '';

    const html = `<img src="${escapeHtml(assetUrl)}" alt="${escapeHtml(assetName)}"${widthAttribute}${heightAttribute}>`;
    const htmlBlob = new Blob([html], { type: 'text/html' });
    const textBlob = new Blob([assetUrl], { type: 'text/plain' });

    let clipboardWritten = false;

    try {
      if (originalBlob.type?.startsWith('image/')) {
        const payload = {
          'text/html': htmlBlob,
          'text/plain': textBlob,
          [originalBlob.type]: originalBlob,
        };
        await navigator.clipboard.write([new ClipboardItem(payload)]);
        clipboardWritten = true;
      }
    } catch {
      clipboardWritten = false;
    }

    if (!clipboardWritten) {
      const pngBlob = await convertToPng(originalBlob);
      await navigator.clipboard.write([new ClipboardItem({
        'text/html': htmlBlob,
        'text/plain': textBlob,
        'image/png': pngBlob,
      })]);
    }

    showToast(`Image copied: ${assetName}`, 'success');
  } catch (error) {
    console.error(error);
    showToast(`Image copy failed: ${assetName}`, 'error');
  }
}

async function initialize() {
  statusElement.textContent = 'Loading assets...';
  statusElement.classList.add('visible');

  try {
    assets = await fetchAssetMetadata();
    assets.sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''), undefined, { sensitivity: 'base' }));
    filteredAssets = [...assets];
    searchStatus.textContent = `${assets.length} ${assets.length === 1 ? 'asset' : 'assets'}`;
    statusElement.classList.remove('visible');
    scheduleVirtualRender();
  } catch (error) {
    console.error(error);
    statusElement.textContent = 'Unable to load assets.';
  }
}

searchInput.addEventListener('input', updateSearch);
scrollElement.addEventListener('scroll', scheduleVirtualRender, { passive: true });
window.addEventListener('resize', scheduleVirtualRender);

initialize();
