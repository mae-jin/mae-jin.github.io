/* ============================================================
   Mae'Log — minimalist static blog powered by posts.json
   Routes: #/ (Posts), #/search, #/tags, #/tag/:tag, #/post/:slug, #/about
   ============================================================ */

const app = document.getElementById('app');
const DATA_URL = 'posts.json';
let DATA = null;
let query = '';

/* ---------- Theme ---------- */
function initTheme() {
  let dark = false;
  try {
    dark = localStorage.getItem('maelog_theme') === 'dark';
  } catch (e) {}
  applyTheme(dark);

  const toggleBtn = document.getElementById('theme-toggle');
  if (toggleBtn) {
    toggleBtn.addEventListener('click', () => {
      const next = !document.documentElement.classList.contains('dark');
      try {
        localStorage.setItem('maelog_theme', next ? 'dark' : 'light');
      } catch (e) {}
      applyTheme(next);
    });
  }
}

function applyTheme(dark) {
  const root = document.documentElement;
  const sun = document.getElementById('sun-icon');
  const moon = document.getElementById('moon-icon');
  root.classList.toggle('dark', dark);
  if (sun && moon) {
    sun.classList.toggle('hidden', !dark);
    moon.classList.toggle('hidden', dark);
  }
}

/* ---------- Utils ---------- */
function escapeHtml(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function inline(md) {
  let h = escapeHtml(md);
  h = h.replace(/!\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g, '<img alt="$1" src="$2" loading="lazy">');
  h = h.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>');
  h = h.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  h = h.replace(/(^|\W)\*([^*\n]+)\*/g, '$1<em>$2</em>');
  h = h.replace(/`([^`]+)`/g, '<code>$1</code>');
  return h;
}

function markdown(src) {
  const lines = String(src).replace(/\r/g, '').split('\n');
  let html = '';
  let inList = false, inCode = false, inQuote = false;
  const closeList = () => { if (inList) { html += '</ul>'; inList = false; } };
  const closeQuote = () => { if (inQuote) { html += '</blockquote>'; inQuote = false; } };

  for (const line of lines) {
    if (line.trim().startsWith('```')) {
      if (inCode) { html += '</code></pre>'; inCode = false; }
      else { closeList(); closeQuote(); html += '<pre><code>'; inCode = true; }
      continue;
    }
    if (inCode) { html += escapeHtml(line) + '\n'; continue; }

    const t = line.trim();
    if (!t) { closeList(); closeQuote(); continue; }
    if (t.startsWith('### ')) { closeList(); closeQuote(); html += `<h3>${inline(t.slice(4))}</h3>`; continue; }
    if (t.startsWith('## '))  { closeList(); closeQuote(); html += `<h2>${inline(t.slice(3))}</h2>`; continue; }
    if (t.startsWith('# '))   { closeList(); closeQuote(); html += `<h2>${inline(t.slice(2))}</h2>`; continue; }
    if (/^(-{3,}|\*{3,})$/.test(t)) { closeList(); closeQuote(); html += '<hr>'; continue; }
    if (t.startsWith('> ')) {
      if (!inQuote) { closeList(); html += '<blockquote>'; inQuote = true; }
      html += `<p>${inline(t.slice(2))}</p>`;
      continue;
    }
    if (/^[-*] /.test(t)) {
      closeQuote();
      if (!inList) { html += '<ul>'; inList = true; }
      html += `<li>${inline(t.slice(2))}</li>`;
      continue;
    }
    closeList(); closeQuote();
    html += `<p>${inline(t)}</p>`;
  }
  closeList(); closeQuote();
  if (inCode) html += '</code></pre>';
  return html;
}

function excerpt(md) {
  const plain = String(md)
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[*_`#>]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return plain.length > 220 ? plain.slice(0, 220) + '…' : plain;
}

function readingTime(md) {
  const words = String(md).trim().split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / 200));
}

function tagLinks(tags) {
  return tags.map(t =>
    `<a class="tag-link" href="#/tag/${encodeURIComponent(t)}">#${escapeHtml(t)}</a>`
  ).join('');
}

function renderEntry(p) {
  const mins = readingTime(p.markdown);
  const author = DATA.blog.author ? ` · Author: ${escapeHtml(DATA.blog.author)}` : '';
  return `
    <article class="post-entry">
      <a class="post-entry-link" href="#/post/${encodeURIComponent(p.slug)}">
        <h2>${escapeHtml(p.title)}</h2>
        <p class="excerpt">${escapeHtml(excerpt(p.markdown))}</p>
        <div class="entry-meta">
          <time>${escapeHtml(p.date)}</time> · ${mins} min read${author}
        </div>
      </a>
    </article>`;
}

function updateNavActive(routeType) {
  const map = {
    posts: 'nav-posts',
    search: 'nav-search',
    tags: 'nav-tags',
    about: 'nav-about'
  };
  Object.values(map).forEach(id => {
    const el = document.getElementById(id);
    if (el) el.classList.remove('active');
  });
  const activeEl = document.getElementById(map[routeType]);
  if (activeEl) activeEl.classList.add('active');
}

/* ---------- Views ---------- */
function renderList(activeTag) {
  updateNavActive(activeTag ? 'tags' : 'posts');
  const posts = DATA.posts.filter(p => !activeTag || p.tags.includes(activeTag));

  app.innerHTML = `
    ${!activeTag ? `
      <section class="intro">
        <div class="intro-top">
          <img class="intro-avatar" src="mae.webp" alt="Mae">
          <h1>Welcome!</h1>
        </div>
        <div class="intro-text">${markdown(DATA.blog.about || '')}</div>
      </section>
    ` : `
      <header class="page-header">
        <h1>#${escapeHtml(activeTag)}</h1>
        <p class="page-sub">${posts.length} ${posts.length === 1 ? 'post' : 'posts'} · <a href="#/tags">All tags</a></p>
      </header>
    `}
    <div class="post-list">
      ${posts.map(renderEntry).join('') || '<p class="empty">No posts yet.</p>'}
    </div>`;
}

function renderSearch() {
  updateNavActive('search');
  const q = query.trim().toLowerCase();
  const posts = q
    ? DATA.posts.filter(p =>
        (p.title + ' ' + p.markdown + ' ' + p.tags.join(' ')).toLowerCase().includes(q)
      )
    : DATA.posts;

  app.innerHTML = `
    <header class="page-header">
      <h1>Search</h1>
    </header>
    <div class="search-box">
      <input id="q" type="search" placeholder="Search posts…" value="${escapeHtml(query)}" aria-label="Search posts" autofocus>
    </div>
    <div class="post-list">
      ${posts.map(renderEntry).join('') || '<p class="empty">No matching posts.</p>'}
    </div>`;

  const input = document.getElementById('q');
  if (input) {
    input.addEventListener('input', e => {
      query = e.target.value;
      const pos = e.target.selectionStart;
      renderSearch();
      const n = document.getElementById('q');
      if (n) {
        n.focus();
        n.setSelectionRange(pos, pos);
      }
    });
  }
}

function renderTags() {
  updateNavActive('tags');
  const counts = {};
  DATA.posts.forEach(p => {
    p.tags.forEach(t => {
      counts[t] = (counts[t] || 0) + 1;
    });
  });
  const tags = Object.keys(counts).sort((a, b) => counts[b] - counts[a] || a.localeCompare(b));

  app.innerHTML = `
    <header class="page-header">
      <h1>Tags</h1>
    </header>
    <div class="tags-grid">
      ${tags.map(t => `
        <a class="tag-item" href="#/tag/${encodeURIComponent(t)}">
          <span>${escapeHtml(t)}</span>
          <span class="tag-count">${counts[t]}</span>
        </a>
      `).join('') || '<p class="empty">No tags yet.</p>'}
    </div>`;
}

function renderPost(slug) {
  updateNavActive('posts');
  const i = DATA.posts.findIndex(p => p.slug === slug);
  if (i < 0) {
    app.innerHTML = '<p class="empty">Post not found. <a href="#/">Back to list</a></p>';
    return;
  }
  const p = DATA.posts[i];
  const newer = DATA.posts[i - 1];
  const older = DATA.posts[i + 1];
  const mins = readingTime(p.markdown);

  app.innerHTML = `
    <article class="post">
      <a class="back-link" href="#/">← Posts</a>
      <h1>${escapeHtml(p.title)}</h1>
      <div class="meta">
        <time>${escapeHtml(p.date)}</time> · ${mins} min read
        ${tagLinks(p.tags)}
      </div>
      <div class="content">${markdown(p.markdown)}</div>
      ${(older || newer) ? `
        <nav class="post-nav">
          ${older ? `<a href="#/post/${encodeURIComponent(older.slug)}">← ${escapeHtml(older.title)}</a>` : '<span></span>'}
          ${newer ? `<a href="#/post/${encodeURIComponent(newer.slug)}">${escapeHtml(newer.title)} →</a>` : '<span></span>'}
        </nav>
      ` : ''}
    </article>`;
  window.scrollTo(0, 0);
}

function renderAbout() {
  updateNavActive('about');
  app.innerHTML = `
    <article class="post">
      <div class="about-header">
        <img class="intro-avatar" src="mae.webp" alt="Mae">
        <div>
          <h1>About</h1>
        </div>
      </div>
      <div class="content">${markdown(DATA.blog.about || '')}</div>
    </article>`;
  window.scrollTo(0, 0);
}

/* ---------- Router ---------- */
function route() {
  const hash = location.hash || '#/';
  let m;
  if ((m = hash.match(/^#\/post\/(.+)$/))) return renderPost(decodeURIComponent(m[1]));
  if ((m = hash.match(/^#\/tag\/(.+)$/))) return renderList(decodeURIComponent(m[1]));
  if (hash === '#/search') return renderSearch();
  if (hash === '#/tags') return renderTags();
  if (hash === '#/about') return renderAbout();
  return renderList(null);
}

/* ---------- Init ---------- */
(async function init() {
  initTheme();
  try {
    const res = await fetch(DATA_URL);
    if (!res.ok) throw new Error('HTTP ' + res.status);
    DATA = await res.json();
    DATA.posts.sort((a, b) => String(b.date).localeCompare(String(a.date)));
    document.title = DATA.blog.title;
    document.getElementById('brand').textContent = DATA.blog.title;
    document.getElementById('footer-text').textContent =
      `© ${new Date().getFullYear()} ${DATA.blog.author}`;
    window.addEventListener('hashchange', route);
    route();
  } catch (err) {
    app.innerHTML = `<p class="empty">Could not load <code>posts.json</code>. Please serve this folder via a local web server or GitHub Pages.<br><code>${escapeHtml(err.message)}</code></p>`;
  }
})();
