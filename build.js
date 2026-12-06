#!/usr/bin/env node
// Builds the site from the files in content/ into dist/.
// No packages to install: run `node build.js` with Node 18 or newer.
// Then upload the dist/ folder to any static host.

const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const CONTENT = path.join(ROOT, 'content');
const OUT = path.join(ROOT, 'dist');

// ---------- helpers ----------

const read = (p) => fs.readFileSync(path.join(CONTENT, p), 'utf8');
const esc = (s = '') =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Splits "---\nkey: value\n---\nbody" into { data, body }.
// Uses the `yaml` package when installed (npm install), so files saved by
// Pages CMS (quoted or wrapped lines) read correctly. Without it, a simple
// one-line-per-key reader is used, which is fine for hand-written files.
let YAML = null;
try { YAML = require('yaml'); } catch (e) {}

function frontMatter(text) {
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n?---\r?\n?([\s\S]*)$/);
  if (!m) return { data: {}, body: text };
  if (YAML) return { data: YAML.parse(m[1]) || {}, body: m[2] };
  const data = {};
  for (const line of m[1].split(/\r?\n/)) {
    const i = line.indexOf(':');
    if (i < 1) continue;
    let v = line.slice(i + 1).trim();
    if (/^".*"$/.test(v) || /^'.*'$/.test(v)) v = v.slice(1, -1);
    if (v === 'true') v = true;
    else if (v === 'false') v = false;
    data[line.slice(0, i).trim()] = v;
  }
  return { data, body: m[2] };
}

// A small Markdown renderer: paragraphs, ## headings, - lists, > quotes,
// images, links, **bold** and *italic*. `root` fixes relative paths.
function inline(s, root) {
  return esc(s)
    .replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (_, alt, src) => `<img src="${fix(src, root)}" alt="${alt}" loading="lazy">`)
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, t, href) => `<a href="${fix(href, root)}"${/^https?:/.test(href) ? ' rel="noopener"' : ''}>${t}</a>`)
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
    .replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>');
}
// Site paths are made relative, so the site works at a domain's root or in a
// subfolder (like username.github.io/repo/). "/assets/x.jpg" works too.
const fix = (url, root) => (/^(https?:|mailto:|#|\/\/)/.test(url) ? url : root + String(url).replace(/^\/+/, ''));

// A YouTube link on a line of its own becomes an embedded video.
const YOUTUBE = /^https?:\/\/(?:www\.|m\.)?(?:youtube\.com\/watch\?v=|youtu\.be\/)([\w-]{11})\S*$/;

function markdown(text, root = '') {
  const out = [];
  let yt;
  const blocks = text.trim().split(/\r?\n\s*\r?\n/);
  for (const b of blocks) {
    const lines = b.split(/\r?\n/);
    if (/^#{2,3} /.test(b)) {
      const level = b.startsWith('### ') ? 3 : 2;
      out.push(`<h${level}>${inline(b.replace(/^#+ /, ''), root)}</h${level}>`);
    } else if (lines.every((l) => /^\s*- /.test(l))) {
      out.push('<ul>' + lines.map((l) => `<li>${inline(l.replace(/^\s*- /, ''), root)}</li>`).join('') + '</ul>');
    } else if (b.startsWith('> ')) {
      out.push(`<blockquote>${inline(lines.map((l) => l.replace(/^> ?/, '')).join(' '), root)}</blockquote>`);
    } else if ((yt = b.trim().match(YOUTUBE))) {
      out.push(`<div class="video"><iframe src="https://www.youtube-nocookie.com/embed/${yt[1]}" title="YouTube video" loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe></div>`);
    } else if (lines.every((l) => /^!\[[^\]]*\]\([^)]+\)$/.test(l.trim()))) {
      // One picture on its own, or several on consecutive lines shown side by side.
      const imgs = lines.map((l) => inline(l.trim(), root));
      // Pictures from assets/img/laurels/ (festival laurels and the like) sit in a row at their own size.
      const laurels = lines.every((l) => l.includes('/laurels/'));
      out.push(laurels ? `<figure class="laurels">${imgs.join('')}</figure>` : imgs.length === 1 ? `<figure>${imgs[0]}</figure>` : `<figure class="gallery">${imgs.join('')}</figure>`);
    } else {
      out.push(`<p>${inline(lines.join(' '), root)}</p>`);
    }
  }
  return out.join('\n');
}

// ---------- load content ----------

const site = JSON.parse(read('site.json'));
// The GitHub Pages build sets SITE_URL to the live address, so link previews
// and the feed point at wherever the site is actually published.
if (process.env.SITE_URL) site.url = process.env.SITE_URL.replace(/\/+$/, '').replace(/^http:/, 'https:');
const home = frontMatter(read('home.md'));
const cv = frontMatter(read('cv.md'));
const now = read('now.md');
const timeline = read('timeline.md')
  .split(/\r?\n/)
  .filter((l) => /^- /.test(l))
  .map((l) => {
    const m = l.match(/^- (.+?):\s+(.*)$/);
    return { year: m[1], text: m[2] };
  });

const projects = fs
  .readdirSync(path.join(CONTENT, 'projects'))
  .filter((f) => f.endsWith('.md') && !f.startsWith('_'))
  .map((f) => {
    const { data, body } = frontMatter(read('projects/' + f));
    const links = (data.links || '')
      .split(';')
      .map((s) => s.split('|').map((x) => x.trim()))
      .filter((x) => x[0] && x[1])
      .map(([label, url]) => ({ label, url }));
    return { ...data, slug: f.replace(/\.md$/, ''), body, links };
  })
  .sort((a, b) => String(b.date).localeCompare(String(a.date)));

// ---------- templates ----------

// Changes whenever style.css changes, so browsers fetch the new styles straight away.
const CSS_VERSION = require('crypto').createHash('md5').update(fs.readFileSync(path.join(ROOT, 'assets', 'style.css'))).digest('hex').slice(0, 8);

const catName = (c) => site.categories[c] || c;

function layout({ title, description, root, active, body }) {
  const nav = [
    ['index.html', 'About', 'about'],
    ['projects.html', 'Projects', 'projects'],
    ['cv.html', 'CV', 'cv'],
    ['index.html#contact', 'Contact', 'contact'],
  ];
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description || site.description)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description || site.description)}">
<meta property="og:image" content="${esc(site.url)}/${esc(String(site.photo).replace(/^\/+/, ''))}">
<link rel="alternate" type="application/rss+xml" title="${esc(site.name)}: projects" href="${root}feed.xml">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Archivo:wght@400;500;700;800&display=swap" rel="stylesheet">
<link rel="stylesheet" href="${root}assets/style.css?v=${CSS_VERSION}">
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
<header class="top">
  <a class="brand" href="${root}index.html">${esc(site.name)}</a>
  <nav aria-label="Main">
    ${nav.map(([href, label, key]) => `<a href="${root}${href}"${key === active ? ' aria-current="page"' : ''}>${label}</a>`).join('\n    ')}
  </nav>
</header>
<main id="main">
${body}
</main>
<footer class="foot" id="contact">
  <div class="foot-in">
    <h2>Get in touch.</h2>
    <p>Shoot me an email at <a href="mailto:${esc(site.email)}">${esc(site.email)}</a>, or find me here:</p>
    <ul class="links">
      ${site.links.map((l) => `<li><a href="${esc(l.url)}" rel="noopener">${esc(l.label)}</a></li>`).join('\n      ')}
    </ul>
    <p class="small">© ${new Date().getFullYear()} ${esc(site.name)} · <a href="${root}feed.xml">Projects feed</a></p>
  </div>
</footer>
</body>
</html>
`;
}

function card(p, root) {
  // With a picture, the card text (poster) sits on top of it in a dark label.
  const pic = p.image
    ? `<img src="${esc(fix(p.image, root))}" alt="" loading="lazy">${p.poster ? `<span class="stat" aria-hidden="true">${esc(p.poster)}</span>` : ''}`
    : `<span class="poster" aria-hidden="true">${esc(p.poster || p.years)}</span>`;
  return `<a class="card cat-${esc(p.category)}" href="${root}projects/${p.slug}.html" data-cat="${esc(p.category)}">
  <div class="pic">${pic}</div>
  <div class="txt">
    <p class="meta">${esc(catName(p.category))} · ${esc(p.years)}</p>
    <h3>${esc(p.title)}</h3>
    <p>${esc(p.summary)}</p>
  </div>
</a>`;
}

// ---------- pages ----------

function homePage() {
  const root = '';
  const featured = projects.filter((p) => p.featured === true).slice(0, 6);
  const body = `
<section class="hero">
  <div class="hero-in">
    <div class="hero-txt">
      <h1>${esc(home.data.greeting)}<span>${esc(home.data.tagline)}</span></h1>
      <div class="intro">${markdown(home.body, root)}</div>
      <p class="btns"><a class="btn" href="cv.html">View my work</a><a class="btn alt" href="projects.html">View my projects</a></p>
      <p class="footnote">${esc(home.data.footnote)}</p>
    </div>
    <figure class="photo"><img src="${esc(fix(site.photo, root))}" alt="Clay Ballard in a navy jumper, sitting against a golden yellow background"></figure>
  </div>
</section>

<section class="band now">
  <div class="wrap">
    <h2>What I'm up to now</h2>
    ${markdown(now, root)}
  </div>
</section>

<section class="band">
  <div class="wrap">
    <div class="head-row"><h2>Selected projects</h2><a href="projects.html">See all ${projects.length} projects</a></div>
    <div class="grid">${featured.map((p) => card(p, root)).join('\n')}</div>
  </div>
</section>

<section class="band years">
  <div class="wrap">
    <h2>Year by year</h2>
    <ol class="timeline">
      ${timeline.map((t) => `<li><span class="yr">${esc(t.year)}</span><span>${inline(t.text, root)}</span></li>`).join('\n      ')}
    </ol>
  </div>
</section>`;
  return layout({ title: `${site.name}: comms, policy and comedy`, root, active: 'about', body });
}

function projectsPage() {
  const root = '';
  const cats = Object.keys(site.categories).filter((c) => projects.some((p) => p.category === c));
  const body = `
<section class="band page-head">
  <div class="wrap">
    <h1>Projects</h1>
    <p class="lede">Big jobs, side projects and shows. Pick a category to narrow it down.</p>
    <div class="chips" role="group" aria-label="Filter projects">
      <button type="button" aria-pressed="true" data-f="all">All</button>
      ${cats.map((c) => `<button type="button" aria-pressed="false" data-f="${c}">${esc(catName(c))}</button>`).join('\n      ')}
    </div>
  </div>
</section>
<section class="band tight">
  <div class="wrap">
    <div class="grid" id="all">${projects.map((p) => card(p, root)).join('\n')}</div>
  </div>
</section>
<script>
{
  const btns = document.querySelectorAll('.chips button');
  const cards = document.querySelectorAll('#all .card');
  const show = (f) => {
    btns.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.f === f)));
    cards.forEach((c) => (c.hidden = f !== 'all' && c.dataset.cat !== f));
  };
  btns.forEach((b) => b.addEventListener('click', () => { show(b.dataset.f); try { sessionStorage.setItem('f', b.dataset.f); } catch (e) {} }));
  try { const f = sessionStorage.getItem('f'); if (f && document.querySelector('[data-f="' + f + '"]')) show(f); } catch (e) {}
}
</script>`;
  return layout({ title: `Projects · ${site.name}`, root, active: 'projects', body });
}

function projectPage(p, i) {
  const root = '../';
  const prev = projects[i - 1];
  const next = projects[i + 1];
  const body = `
<article class="band project cat-${esc(p.category)}">
  <div class="wrap narrow">
    <p class="crumb"><a href="${root}projects.html">← All projects</a></p>
    <p class="meta">${esc(catName(p.category))} · ${esc(p.years)}</p>
    <h1>${esc(p.title)}</h1>
    <p class="lede">${esc(p.summary)}</p>
    <p class="role"><strong>My role:</strong> ${esc(p.role)}</p>
    ${p.image && p.hide_image_on_page !== true ? `<figure class="lead-img"><img src="${esc(fix(p.image, root))}" alt=""></figure>` : ''}
    <div class="prose">${markdown(p.body, root)}</div>
    ${p.links.length ? `<p class="btns">${p.links.map((l) => `<a class="btn" href="${esc(l.url)}" rel="noopener">${esc(l.label)} ↗</a>`).join('')}</p>` : ''}
    <nav class="pager" aria-label="More projects">
      ${prev ? `<a href="${prev.slug}.html"><small>Newer</small>${esc(prev.title)}</a>` : '<span></span>'}
      ${next ? `<a class="r" href="${next.slug}.html"><small>Older</small>${esc(next.title)}</a>` : '<span></span>'}
    </nav>
  </div>
</article>`;
  return layout({ title: `${p.title} · ${site.name}`, description: p.summary, root, active: 'projects', body });
}

function cvPage() {
  const root = '';
  const highlights = Array.isArray(cv.data.highlights) ? cv.data.highlights : [];
  const focus = Array.isArray(cv.data.focus) ? cv.data.focus : [];
  const body = `
<section class="hero cv-hero">
  <div class="wrap">
    <p class="kicker">Curriculum vitae</p>
    <h1>${esc(cv.data.title)}</h1>
    <p class="cv-intro">${esc(cv.data.intro)}</p>
    ${focus.length ? `<ul class="focus" aria-label="What I focus on">${focus.map((f) => `<li>${esc(f)}</li>`).join('')}</ul>` : ''}
    ${highlights.length ? `<ul class="stats">${highlights.map((h) => `<li><strong>${esc(h.number)}</strong><span>${esc(h.label)}</span></li>`).join('')}</ul>` : ''}
    <p class="btns"><a class="btn" href="projects.html">See my projects</a><a class="btn alt" href="#contact">Get in touch</a></p>
  </div>
</section>
<section class="band">
  <div class="wrap narrow prose cv">${markdown(cv.body, root)}</div>
</section>`;
  return layout({ title: `CV · ${site.name}`, root, active: 'cv', body });
}

function notFoundPage() {
  // GitHub Pages serves this page at any missing address, so links use the full site URL.
  const root = site.url + '/';
  const body = `
<section class="band page-head">
  <div class="wrap narrow">
    <h1>Yes, and… this page doesn't exist.</h1>
    <p class="lede">Let's take the scene somewhere else. Try the <a href="${root}index.html">home page</a> or the <a href="${root}projects.html">projects</a>.</p>
  </div>
</section>`;
  return layout({ title: `Page not found · ${site.name}`, root, active: '', body });
}

function feed() {
  const items = projects
    .map(
      (p) => `  <item>
    <title>${esc(p.title)}</title>
    <link>${esc(site.url)}/projects/${p.slug}.html</link>
    <guid>${esc(site.url)}/projects/${p.slug}.html</guid>
    <pubDate>${new Date(String(p.date) + '-01T12:00:00Z').toUTCString()}</pubDate>
    <description>${esc(p.summary)}</description>
  </item>`
    )
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
<channel>
  <title>${esc(site.name)}: projects</title>
  <link>${esc(site.url)}</link>
  <description>${esc(site.description)}</description>
${items}
</channel>
</rss>
`;
}

// ---------- write ----------

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(path.join(OUT, 'projects'), { recursive: true });
fs.cpSync(path.join(ROOT, 'assets'), path.join(OUT, 'assets'), { recursive: true });

const write = (f, s) => fs.writeFileSync(path.join(OUT, f), s);
write('index.html', homePage());
write('projects.html', projectsPage());
write('cv.html', cvPage());
write('404.html', notFoundPage());
write('feed.xml', feed());
projects.forEach((p, i) => write(`projects/${p.slug}.html`, projectPage(p, i)));

console.log(`Built ${projects.length} projects into dist/`);
