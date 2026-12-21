import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { parse } from 'yaml';
import { SaxesParser } from 'saxes';
import { mergePosts, parseFeed, postPath } from '../scripts/medium.js';
import { homepage, redirect, talks } from '../templates/pages.js';
import { escape } from '../templates/layout.js';

const read = path => readFileSync(path, 'utf8');
const data = name => parse(read(`content/${name}.yml`));
const output = route => read('_site' + route + (route.endsWith('/') ? 'index.html' : ''));

test('main pages contain HTML and can be read without a client renderer', () => {
  for (const path of ['/', '/about/', '/publications/', '/projects/', '/blog/', '/groups/', '/talks/', '/socials/']) {
    const html = output(path);
    assert.match(html, /<h1[ >]/);
    assert.match(html, /<link rel="canonical"/);
    assert.doesNotMatch(html, /content="noindex"|(?:src|href)="[^"]*(?:_proposal|content\.js|bootstrap|jquery)/i);
  }
  assert.doesNotMatch(output('/'), /prof_pic/);
  assert.match(output('/about/'), /prof_pic/);
  for (const key of ['CV', 'Google Scholar']) {
    const href = `href="${escape(data('site').links[key])}"`;
    assert.ok(output('/').includes(href));
    assert.equal(output('/about/').split('<main')[1].split(href).length, 2, `About should link to ${key} once`);
  }
  assert.ok(output('/').includes(data('site').degree));
  assert.ok(existsSync('_site/.nojekyll'));
  assert.match(output('/404.html'), /noindex/);
  assert.equal(existsSync('_site/CNAME'), existsSync('CNAME'));
});

test('all local links, scripts, styles and images resolve', () => {
  for (const file of readdirSync('_site', { recursive: true }).filter(f => f.endsWith('.html'))) {
    const html = output('/' + file);
    for (const [, value] of html.matchAll(/\b(?:href|src|srcset)="([^"]+)"/g)) {
      for (const url of value.split(/,\s+(?=\/)/)) {
        if (!url.startsWith('/')) continue;
        const path = url.split(/[?# ]/)[0];
        assert.ok(existsSync('_site' + path + (path.endsWith('/') ? 'index.html' : '')), file + ' → ' + path);
      }
    }
  }
});

test('talk previews link each thumbnail and summary to the right recording', () => {
  const html = output('/talks/');
  for (const { id, title, description } of data('talks').talks) {
    const entry = html.split(`href="https://www.youtube.com/watch?v=${id}"`)[1]?.split('</a>')[0];
    assert.ok(entry?.includes(`<h2>${escape(title)}</h2>`), id);
    const local = `/assets/img/talks/${id}.jpg`;
    const image = existsSync('.' + local) ? local : `https://img.youtube.com/vi/${id}/hqdefault.jpg`;
    assert.ok(entry.includes(`src="${image}"`), id);
    if (description) assert.ok(entry.includes(`<p>${escape(description)}</p>`), id);
  }
  const minimal = talks([{ id: 'example', title: 'New talk' }]);
  assert.ok(minimal.includes('https://img.youtube.com/vi/example/hqdefault.jpg'));
  assert.doesNotMatch(minimal, /undefined|<p>/);
});

test('the writing archive links every post, its year and the wider Medium profile', () => {
  const archive = output('/blog/');
  const posts = data('writing');
  assert.ok(archive.includes(`href="${data('site').links.Medium}">Browse all my writing`));
  for (const year of new Set(posts.map(post => post.date.slice(0, 4)))) {
    const path = '/blog/' + year + '/';
    assert.ok(archive.includes(`href="${path}"`));
    const page = output(path);
    for (const post of posts) {
      const link = `href="${escape(post.link)}"`;
      assert.ok(archive.includes(link), post.title);
      assert.equal(page.includes(link), post.date.startsWith(year), post.title);
    }
  }
  const parts = [...archive.matchAll(/<small>Part ([\d.]+)<\/small>/g)].map(m => Number(m[1]));
  assert.deepEqual(parts, [0, 1, 1.5, 2, 3, 4, 5, 6, 7, 8]);
});

test('the bookshelf includes each reading and distinguishes personal and hosted groups', () => {
  const html = output('/groups/');
  const { books } = data('reading-groups');
  for (const book of books) {
    const entry = html.split(`href="${escape(book.wikipedia)}"`)[1]?.split('</a>')[0];
    assert.ok(entry?.includes(escape(book.title)), book.title);
    assert.ok(entry.includes(escape(book.author)));
    assert.equal(entry.match(/class="reading"/g)?.length, book.readings.length);
  }
  assert.match(html, /2026<\/time> · Catherine Project<strong>Group leader<\/strong><\/span><span class="reading"><time>2024<\/time> · Personal group/);
});

test('the margin uses the right section and preserves the full publication catalogue', () => {
  for (const path of ['/', '/blog/2026/', '/talks/', '/projects/', '/groups/', '/about/', '/publications/']) {
    const nav = output(path).split('id="nav"')[1].split('</nav>')[0];
    assert.equal(nav.match(/aria-current="page"/g)?.length, 1);
    assert.ok(nav.includes(`href="${path.startsWith('/blog/') ? '/blog/' : path}" aria-current`));
    assert.equal(output(path).match(/<h1[ >]/g)?.length, 1);
  }
  const papers = output('/publications/').split('class="list illustrated papers"')[1].split('id="empty"')[0];
  assert.equal(papers.match(/<a href=/g)?.length, read('content/publications.bib').match(/^@\w+\{/gm).length);
  assert.doesNotMatch(papers, /\shidden[ >]/);
  assert.doesNotMatch(output('/publications/'), /class="pager"|id="all-papers"/);
  assert.match(output('/publications/'), /aria-label="Search publications"/);
});

test('homepage sections match the navigation and archive headings', () => {
  const home = output('/');
  for (const path of ['/publications/', '/projects/', '/blog/']) {
    const label = output(path).match(/<h1>([^<]+)<\/h1>/)[1];
    assert.ok(home.includes(`<a href="${path}">${label}<span class="rule"`));
    assert.ok(home.includes(`<h3><a href="${path}">${label} <span`));
    assert.ok(home.includes(`aria-label="${label} figures"`));
  }
});

test('numbered references share their destination with the correct margin figure', () => {
  const selected = output('/').split('id="selected"')[1].split('</section>')[0];
  const notes = [...selected.matchAll(/<article class="note" data-type="(\w+)">([\s\S]*?)<\/article>/g)];
  assert.deepEqual(notes.map(m => m[1]), ['paper','project','essay']);
  let n = 0;
  for (const [,type,body] of notes) {
    const refs = [...body.matchAll(/href="([^"]+)" data-ref="(\d+)"/g)];
    assert.equal(refs.length, data('featured')[type].match(/\]\(/g).length);
    assert.equal(body.match(/aria-pressed="true"/g)?.length, 1);
    for (const [,url,number] of refs) {
      assert.equal(Number(number), ++n);
      assert.ok(body.includes(`href="${url}" data-figure="${number}"`));
      assert.ok(body.includes(`data-number="${number}"`));
    }
  }
});

test('featured work fails early on unknown IDs and escapes the surrounding text', () => {
  const feature = {paper:'[A](missing)',project:'[B](b)',essay:'[C](c)'};
  const items = id => [{id, title:'One & two', link:'https://example.org', image:'/example.png'}];
  const collections = {paper:items('a'),project:items('b'),essay:items('c')};
  assert.throws(() => homepage(data('site'), feature, collections), /featured.yml/);
  feature.paper = '<script> [A & B](a)';
  const html = homepage(data('site'), feature, collections);
  assert.match(html, /&lt;script&gt;/);
  assert.match(html, /A &amp; B/);
  assert.doesNotMatch(html, /<script>/);
});


test('feed, sitemap and legacy writing URLs are valid', () => {
  const feed = output('/feed.xml');
  const sitemap = output('/sitemap.xml');
  for (const xml of [feed, sitemap]) new SaxesParser().write(xml).close();
  for (const post of data('writing')) {
    const path = postPath(post);
    assert.ok(output(path).includes(post.link));
    assert.ok(feed.includes(path.slice(0, -1)));
    assert.ok(sitemap.includes('/blog/' + post.date.slice(0, 4) + '/'));
    assert.ok(!sitemap.includes(path));
  }
  assert.match(output('/blog/page/2/'), /Earlier writing/);
});

test('Medium import preserves older links, handles duplicate titles and ignores embedded HTML', () => {
  const fixture = `<rss><channel><item>
    <title><![CDATA[What’s New?]]></title><guid>https://medium.com/p/aabbcc112233</guid>
    <link>https://awjuliani.medium.com/new-aabbcc112233?source=rss</link>
    <pubDate>Wed, 05 Aug 2026 13:36:01 GMT</pubDate>
    <description><![CDATA[<img src="https://cdn-images-1.medium.com/max/1400/cover.png">]]></description>
  </item></channel></rss>`;
  const [post] = parseFeed(fixture);
  assert.equal(post.slug, 'whats-new');
  assert.equal(post.link, 'https://awjuliani.medium.com/new-aabbcc112233');
  assert.equal(post.image, 'https://cdn-images-1.medium.com/max/640/cover.png');
  const earlier = { ...post, id: 'abcde0123456', date: '2026-03-01' };
  const merged = mergePosts([earlier], [post, { ...earlier, slug: 'changed' }]);
  assert.deepEqual(merged.map(postPath), ['/blog/2026/whats-new-aabbcc112233/', '/blog/2026/whats-new/']);
  assert.throws(() => parseFeed(fixture.replace('awjuliani.medium.com', 'other.example')));
  assert.throws(() => parseFeed('<rss/>'));
  assert.doesNotMatch(redirect({ ...post, title: '<script>bad()</script>' }), /<script>/);
});
