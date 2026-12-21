import { existsSync } from 'node:fs';
import { icon } from './icons.js';
import { escape as e } from './layout.js';

const date = (post, format) => new Date(post.date).toLocaleDateString('en-US', { timeZone: 'UTC', ...format });
export function about(site, biography) {
  return `<div class="about">
    <img alt="${e(site.name)}" src="/assets/img/prof_pic.jpeg" width="140" height="140">
    ${biography}
    <div class="links">
      <a href="${e(site.links.CV)}">${icon('file')}CV (PDF)</a>
      <a href="${e(site.links['Google Scholar'])}">${icon('school')}Google Scholar</a>
    </div>
  </div>`;
}

function cover(item) {
  if (!item.image) return '';
  return `<div class="cover"><img loading="lazy" src="${e(item.image)}" alt=""></div>`;
}

const sections = {
  paper: ['Papers', '/publications/'],
  project: ['Projects', '/projects/'],
  essay: ['Essays', '/blog/']
};

export function homepage(site, featured, collections) {
  let number = 0;
  const notes = Object.entries(sections).map(([type, [title, path]]) => {
    const images = [], controls = [];
    if (!featured[type]) throw new Error('Missing ' + type + ' in content/featured.yml');
    const prose = e(featured[type]).replace(/\[([^\]]+)\]\(([^)]+)\)/g, (_, phrase, id) => {
      const item = collections[type].find(entry => entry.id === id);
      if (!item?.image) throw new Error(`Check ${type} "${id}" in content/featured.yml. It needs a matching item with an image.`);
      number++;
      const first = images.length === 0;
      images.push(`<a href="${e(item.link)}" data-figure="${number}" aria-label="${e(item.title)}"${first ? '' : ' inert'}>
          <img alt="" src="${e(item.image)}" width="540" height="360">
        </a>`);
      controls.push(`<button type="button" aria-label="Figure ${number}, ${phrase}" aria-pressed="${first}" data-number="${number}">${number}</button>`);
      return `<a href="${e(item.link)}" data-ref="${number}" aria-label="${e(item.title)}">${phrase}<sup>${number}</sup></a>`;
    });
    if (!images.length || /\[[^\]]+\]/.test(prose)) throw new Error('Check references for ' + type + ' in content/featured.yml');
    return `<article class="note" data-type="${type}">
      <div>
        <h3><a href="${path}">${title} <span aria-hidden="true">→</span></a></h3>
        <p>${prose}</p>
      </div>
      <figure>
        <div class="plate">${images.join('\n        ')}</div>
        <figcaption><em>Fig.</em><span class="choices" role="group" aria-label="${title} figures">${controls.join('')}</span></figcaption>
      </figure>
    </article>`;
  });
  return `<div class="intro">
      <p class="lead">${e(site.intro).replace(/\*([^*]+)\*/g, '<em>$1</em>')}</p>
      <p class="detail">${e(site.detail)}</p>
    </div>
    <section id="selected" aria-labelledby="selected-title">
      <div class="running"><h2 id="selected-title">Selected work</h2><i></i><span aria-hidden="true">Figures</span></div>
      ${notes.join('\n      ')}
    </section>`;
}

export function projects(items) {
  return `<div class="cards projects">${items.map(item => `
    <a href="${e(item.link)}">
      ${cover(item)}
      <div class="meta">${item.link_type === 'github' ? 'GitHub' : 'Website'} ${icon('out')}</div>
      <h2>${e(item.title)}</h2><p>${e(item.description)}</p>
    </a>`).join('')}
  </div>`;
}

function thumbnail(image, framing) {
  if (!image) return '';
  // Existing small JPEGs are suitable for low-density list views only.
  const small = image.replace(/\.png$/, '.jpg');
  const responsive = image.startsWith('/assets/img/publication_preview/') &&
    small !== image && existsSync('.' + small);
  const sizes = responsive ? ` srcset="${e(small)} 1x, ${e(image)} 2x"` : '';
  const frame = framing ? ` data-frame="${e(framing)}"` : '';
  return `<img class="thumbnail" src="${e(image)}"${sizes}${frame} alt="" loading="lazy">`;
}

export function row(link, label, title, info = '', image = '', framing = '') {
  return `<a href="${e(link)}">
    ${thumbnail(image, framing)}
    <div><small>${e(label)}</small> <h2>${e(title)}</h2> ${info ? `<p>${info}</p>` : ''}</div>
    ${icon('out')}
  </a>`;
}

export function publications(papers) {
  return `<div class="paper-tools">
      <input type="search" aria-label="Search publications" placeholder="Search by title, author, venue, or year">
      <span id="result-count" role="status">${papers.length} papers</span>
    </div>
    <div class="list illustrated papers">
      ${papers.map(p => row(p.link, [p.year, p.venue].filter(Boolean).join(' · '), p.title, e(p.authors), p.image)).join('\n      ')}
    </div>
    <p id="empty" hidden>No matching publications. Try a different title, author, venue, or year.</p>
    <div class="pager" hidden>
      <button id="newer">← Newer</button>
      <button id="all-papers" aria-pressed="false">Show all</button>
      <button id="older">Older →</button>
    </div>`;
}

export function talks(items) {
  return `<div class="list illustrated talks">${items.map(({ id, title, event, duration, description }) => {
    const local = `/assets/img/talks/${id}.jpg`;
    const image = existsSync('.' + local) ? local : `https://img.youtube.com/vi/${id}/hqdefault.jpg`;
    const label = [event || 'YouTube', duration].filter(Boolean).join(' · ');
    return row('https://www.youtube.com/watch?v=' + id, label, title, e(description || ''), image);
  }).join('\n')}</div>`;
}

function writingYear(year, posts, showYear) {
  const lessons = posts.filter(p => p.part != null).sort((a, b) => a.part - b.part);
  const articles = posts.filter(p => p.part == null);
  const entries = articles.map(p => p.image
    ? row(p.link, date(p, { dateStyle: 'long' }), p.title, '', p.image, p.framing)
    : shortEntry(p, date(p, { month: 'short', day: 'numeric' }), p.title));
  const series = lessons.length ? `
    <h3>Simple Reinforcement Learning with TensorFlow</h3>
    ${lessons.map(p => shortEntry(p, 'Part ' + p.part, p.title.replace(/^.*?Part [\d.]+(?: - |: )/, ''))).join('\n')}` : '';
  return `<section class="writing-year">
    ${showYear ? `<h2>${e(year)}</h2>` : ''}
    <div class="list illustrated writing">${entries.join('\n')}${series}</div>
  </section>`;
}

function shortEntry(post, label, title) {
  return `<a class="short-entry" href="${e(post.link)}">
    <small>${e(label)}</small><span>${e(title)}</span>${icon('out')}
  </a>`;
}

export function writing(site, posts, selected = '') {
  const years = [...new Set(posts.map(p => p.date.slice(0, 4)))];
  const visible = years.includes(selected) ? [selected] : years;
  const links = ['', ...years].map(year =>
    `<a href="/blog/${year ? year + '/' : ''}"${selected === year ? ' aria-current="page"' : ''}>${year || 'All years'}</a>`);
  const medium = `<a href="${e(site.links.Medium)}">Browse all my writing on Medium ${icon('out')}</a>`;
  return `<p class="writing-intro">A selection of my essays and tutorials. ${medium}</p>
    <div class="years" role="navigation" aria-label="Writing by year">${links.join(' ')}</div>
    ${visible.map(year => writingYear(year, posts.filter(p => p.date.startsWith(year)), year !== selected)).join('\n')}
    <p class="writing-more">${medium}</p>`;
}

export function redirect(post) {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<title>${e(post.title)}</title>
<link rel="canonical" href="${e(post.link)}">
<meta http-equiv="refresh" content="0;url=${e(post.link)}">
</head><body><a href="${e(post.link)}">${e(post.title)}</a></body></html>`;
}
