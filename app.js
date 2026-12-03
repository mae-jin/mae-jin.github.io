/* ============================================================
   Mae'Log — reads posts.json to render posts, tags, search, and about.
   To add a post, append an entry to posts.json.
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
  return plain.length > 160 ? plain.slice(0, 160) + '…' : plain;
}

function tagChips(tags, pillClass = 'tag-chip') {
  return tags.map(t =>
    `<a class="${pillClass}" href="#/tag/${encodeURIComponent(t)}">#${escapeHtml(t)}</a>`
  ).join('');
}

function updateNavActive(routeType) {
  const postsNav = document.getElementById('nav-posts');
  const aboutNav = document.getElementById('nav-about');
  if (!postsNav || !aboutNav) return;
  postsNav.classList.toggle('active', routeType !== 'about');
  aboutNav.classList.toggle('active', routeType === 'about');
}

/* ---------- Views ---------- */
function renderList(activeTag) {
  updateNavActive('posts');
  const q = query.trim().toLowerCase();
  const posts = DATA.posts.filter(p =>
    (!activeTag || p.tags.includes(activeTag)) &&
    (!q || (p.title + ' ' + p.markdown + ' ' + p.tags.join(' ')).toLowerCase().includes(q))
  );
  const allTags = [...new Set(DATA.posts.flatMap(p => p.tags))];

  app.innerHTML = `
    <section class="fade-in">
      <div class="intro-card">
        <div class="intro-top">
          <img class="intro-avatar" src="mae.webp" alt="Mae">
          <div class="intro-body">
            <div class="intro-heading-row">
              <h1>Welcome!</h1>
              <span class="role-badge">Staff Research Scientist · Vancouver</span>
            </div>
            <div class="intro-text">${markdown(DATA.blog.about || '')}</div>
          </div>
        </div>
        <div class="focus-strip">
          <span class="focus-label">Focus</span>
          <span class="focus-pill">VLA &amp; World-Action Models</span>
          <span class="focus-pill">Multimodal Sensor Fusion</span>
          <span class="focus-pill">Efficient Small Models</span>
        </div>
      </div>

      <div class="controls-section">
        <div class="controls-row">
          <div class="search-box">
            <svg class="search-icon" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
              <circle cx="11" cy="11" r="8"></circle>
              <path d="m21 21-4.3-4.3"></path>
            </svg>
            <input id="q" type="search" placeholder="Search posts…" value="${escapeHtml(query)}" aria-label="Search posts">
            <button id="clear-q" class="clear-search-btn ${query ? '' : 'hidden'}" type="button" aria-label="Clear search">
              <svg width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 24 24">
                <path d="M18 6 6 18M6 6l12 12"></path>
              </svg>
            </button>
          </div>

          <div class="tag-cloud" role="group" aria-label="Filter posts by tag">
            <a class="tag-pill ${!activeTag ? 'active' : ''}" href="#/">All</a>
            ${allTags.map(t =>
              `<a class="tag-pill ${activeTag === t ? 'active' : ''}" href="#/tag/${encodeURIComponent(t)}">#${escapeHtml(t)}</a>`
            ).join('')}
          </div>
        </div>

        <div class="controls-meta">
          <span>${posts.length} ${posts.length === 1 ? 'post' : 'posts'}${activeTag ? ` in #${escapeHtml(activeTag)}` : ''}</span>
          <span class="mono">${new Date().getFullYear()}</span>
        </div>
      </div>

      <div class="post-list">
        ${posts.map(p => `
          <article class="post-card">
            <div class="post-card-top">
              <time class="post-date">${escapeHtml(p.date)}</time>
              <span class="read-hint">Read note →</span>
            </div>
            <a class="post-title-link" href="#/post/${encodeURIComponent(p.slug)}">
              <h2>${escapeHtml(p.title)}</h2>
              <p class="excerpt">${escapeHtml(excerpt(p.markdown))}</p>
            </a>
            <div class="post-tags">${tagChips(p.tags)}</div>
          </article>
        `).join('') || `
          <div class="empty-card">
            <p>No posts match your current search or tag filter.</p>
            <a href="#/" id="reset-filters">Reset filters</a>
          </div>
        `}
      </div>
    </section>
  `;

  const input = document.getElementById('q');
  if (input) {
    input.addEventListener('input', e => {
      query = e.target.value;
      const pos = e.target.selectionStart;
      renderList(activeTag);
      const n = document.getElementById('q');
      if (n) {
        n.focus();
        n.setSelectionRange(pos, pos);
      }
    });
  }

  const clearBtn = document.getElementById('clear-q');
  if (clearBtn) {
    clearBtn.addEventListener('click', () => {
      query = '';
      renderList(activeTag);
    });
  }

  const resetBtn = document.getElementById('reset-filters');
  if (resetBtn) {
    resetBtn.addEventListener('click', () => {
      query = '';
    });
  }
}

function renderPost(slug) {
  updateNavActive('post');
  const i = DATA.posts.findIndex(p => p.slug === slug);
  if (i < 0) {
    app.innerHTML = `<div class="empty-card"><p>Post not found.</p><a href="#/">Back to posts</a></div>`;
    return;
  }
  const p = DATA.posts[i];
  const newer = DATA.posts[i - 1];
  const older = DATA.posts[i + 1];

  app.innerHTML = `
    <section class="fade-in">
      <a class="back-link" href="#/">← Back to all posts</a>
      <article class="article-card">
        <header class="article-header">
          <div class="article-meta">
            <time class="post-date">${escapeHtml(p.date)}</time>
            <div class="post-tags">${tagChips(p.tags, 'tag-pill')}</div>
          </div>
          <h1>${escapeHtml(p.title)}</h1>
        </header>
        <div class="content">${markdown(p.markdown)}</div>
        ${(older || newer) ? `
          <nav class="post-nav">
            ${older ? `<a href="#/post/${encodeURIComponent(older.slug)}">← ${escapeHtml(older.title)}</a>` : '<span></span>'}
            ${newer ? `<a href="#/post/${encodeURIComponent(newer.slug)}">${escapeHtml(newer.title)} →</a>` : '<span></span>'}
          </nav>
        ` : ''}
      </article>
    </section>
  `;
  window.scrollTo(0, 0);
}

function renderAbout() {
  updateNavActive('about');
  app.innerHTML = `
    <section class="fade-in">
      <article class="article-card">
        <div class="about-header">
          <img class="about-avatar" src="mae.webp" alt="Mae">
          <div>
            <h1 class="about-title">${escapeHtml(DATA.blog.author || 'Meixun Jin')}</h1>
            <p class="about-sub">Staff Research Scientist · Vancouver</p>
          </div>
        </div>
        <div class="content">${markdown(DATA.blog.about || '')}</div>
        <div class="pillars-section">
          <h2 class="pillars-heading">What this blog covers</h2>
          <div class="pillars-grid">
            <div class="pillar-card">
              <h3>VLA &amp; World-Action Models</h3>
              <p>Vision-language-action and world-action models for reliable robotic picking.</p>
            </div>
            <div class="pillar-card">
              <h3>Multimodal Sensor Fusion</h3>
              <p>Combining complementary sensory streams for grounded physical perception.</p>
            </div>
            <div class="pillar-card">
              <h3>Efficient Small Models</h3>
              <p>Compact, fast model architectures tailored for real-world physical AI deployment.</p>
            </div>
          </div>
        </div>
        <div class="about-cta">
          <a class="primary-btn" href="#/">Browse Posts →</a>
        </div>
      </article>
    </section>
  `;
  window.scrollTo(0, 0);
}

/* ---------- Router ---------- */
function route() {
  const hash = location.hash || '#/';
  let m;
  if ((m = hash.match(/^#\/post\/(.+)$/))) return renderPost(decodeURIComponent(m[1]));
  if ((m = hash.match(/^#\/tag\/(.+)$/))) return renderList(decodeURIComponent(m[1]));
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
    app.innerHTML = `<div class="empty-card"><p>Could not load <code>posts.json</code>. Please serve this folder via a local web server or GitHub Pages.</p><code>${escapeHtml(err.message)}</code></div>`;
  }
})();
