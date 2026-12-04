import { createCategoryControl, createVideoCover, listingUrl, loadVideoGroups, readListing, watchUrl } from './video-catalog.js?v=1';

const status = document.getElementById('catalog-status');
const content = document.getElementById('library-content');
const categories = document.getElementById('categories');
const grid = document.getElementById('video-grid');
const pagination = document.getElementById('pagination');

function categoryLink(name, count, category, active) {
  const link = createCategoryControl('a', name, count);
  link.href = listingUrl(category);
  if (active) link.setAttribute('aria-current', 'page');
  return link;
}

function categoryGlyph(category) {
  if (category === '勘探开发') return '探';
  if (category === '炼油化工') return '炼';
  if (category === '工程技术') return '工';
  return '油';
}

function videoPoster(video) {
  const poster = document.createElement('span');
  poster.className = 'video-poster';
  poster.dataset.category = video.category || '';
  poster.setAttribute('aria-hidden', 'true');

  const badge = document.createElement('span');
  badge.className = 'poster-badge';
  badge.textContent = video.category || '科普视频';

  const glyph = document.createElement('span');
  glyph.className = 'poster-glyph';
  glyph.textContent = categoryGlyph(video.category);

  const play = document.createElement('span');
  play.className = 'poster-play';
  play.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>';

  poster.append(badge, glyph, play);
  return poster;
}

function videoCard(video, listing) {
  const item = document.createElement('li');
  const link = document.createElement('a');
  link.className = 'video-card';
  link.href = watchUrl(video.id, listing);
  link.setAttribute('aria-label', video.title);

  const cover = createVideoCover(video);
  cover.prepend(videoPoster(video));

  const caption = document.createElement('div');
  caption.className = 'video-card-caption';
  const title = document.createElement('h2');
  title.textContent = video.title;
  caption.append(title);
  if (!listing.category) {
    const category = document.createElement('span');
    category.textContent = video.category;
    caption.append(category);
  }
  link.append(cover, caption);
  item.append(link);
  return item;
}

function pageLink(label, page, listing) {
  const inRange = page >= 1 && page <= listing.pageCount;
  const link = document.createElement(inRange ? 'a' : 'span');
  link.textContent = label;
  if (inRange) link.href = listingUrl(listing.category, page);
  else link.setAttribute('aria-disabled', 'true');
  return link;
}

function renderPagination(listing) {
  if (listing.pageCount <= 1) return;
  pagination.append(pageLink('上一页', listing.page - 1, listing));
  for (let page = 1; page <= listing.pageCount; page++) {
    const link = pageLink(String(page), page, listing);
    link.setAttribute('aria-label', `第 ${page} 页`);
    if (page === listing.page) link.setAttribute('aria-current', 'page');
    pagination.append(link);
  }
  pagination.append(pageLink('下一页', listing.page + 1, listing));
  pagination.hidden = false;
}

async function renderLibrary() {
  const groups = await loadVideoGroups();
  if (!groups.length) {
    status.textContent = '暂无科普视频。';
    return;
  }

  const listing = readListing(groups, new URLSearchParams(location.search));
  const total = groups.reduce((count, group) => count + group.videos.length, 0);
  const totalNode = document.getElementById('stat-total');
  if (totalNode) totalNode.textContent = String(total).padStart(2, '0');
  const countNode = document.getElementById('video-count');
  if (countNode) countNode.textContent = `${total} 部 · ${groups.length} 个分类`;
  categories.append(categoryLink('全部视频', total, '', !listing.category));
  for (const group of groups) {
    categories.append(categoryLink(group.name, group.videos.length, group.name, group.name === listing.category));
  }
  grid.append(...listing.videos.map(video => videoCard(video, listing)));
  renderPagination(listing);
  status.hidden = true;
  content.hidden = false;
}

renderLibrary().catch(() => {
  status.textContent = '视频目录加载失败，请刷新页面重试。';
});
