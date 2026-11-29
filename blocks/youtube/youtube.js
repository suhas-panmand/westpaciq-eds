import { buildYoutube, youtubeId } from '../../scripts/articles.js';

export default function decorate(block) {
  const link = block.querySelector('a[href]');
  const id = link && youtubeId(link.href);
  if (!id) return;
  const text = link.textContent.trim();
  // authors often paste the URL as the link text, which makes a poor accessible name
  const title = text && !/^https?:\/\//.test(text) ? text : document.querySelector('h1')?.textContent.trim() || 'YouTube video';
  block.replaceChildren(buildYoutube(id, title, 'youtube-player'));
}
