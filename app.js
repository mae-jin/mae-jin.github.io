/* ============================================================
   Mae'Notes — editorial static blog powered by posts.json
   ============================================================ */

const app = document.getElementById('app');
const DATA_URL = 'posts.json';
let DATA = null;
let query = '';

function initTheme() {
  let dark = false;
  try {
    const saved = localStorage.getItem('maelog_theme');
    dark = saved ? saved === 'dark' : window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  } catch (e) {}
  applyTheme(dark);

  const btn = document.getElementById('theme-toggle');
  if (btn) {
    btn.addEventListener('click', () => {
      const next = !document.documentElement.classList.contains('dark');
      try { localStorage.setItem('maelog_theme', next ? 'dark' : 'light'); } catch (e) {}
      applyTheme(next);
    });
  }
}

function applyTheme(dark) {
  document.documentElement.classList.toggle('dark', dark);
  const sun = document.getElementById('sun-icon');
  const moon = document.getElementById('moon-icon');
  if (sun && moon) {
    sun.classList.toggle('hidden', !dark);
    moon.classList.toggle('hidden', dark);
  }
}

function escapeHtml(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function slugifyHeading(text) {
  return String(text).toLowerCase().replace(/[^a-z0-9\uAC00-\uD7A3]+/g, '-').replace(/^-|-$/g, '') || 'section';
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

function splitTableRow(line) {
  return line.trim().replace(/^\||\|$/g, '').split('|').map(c => c.trim());
}

function isTableSep(line) {
  return /^\|?(\s*:?-{3,}:?\s*\|)+(\s*:?-{3,}:?\s*)?\|?$/.test(line.trim());
}

function markdown(src, collectHeadings) {
  const lines = String(src).replace(/\r/g, '').split('\n');
  let html = '', listType = null, inCode = false, inQuote = false;
  const headings = [];
  const closeList = () => { if (listType) { html += `</${listType}>`; listType = null; } };
  const closeQuote = () => { if (inQuote) { html += '</blockquote>'; inQuote = false; } };

  for (let idx = 0; idx < lines.length; idx++) {
    const line = lines[idx];
    if (line.trim().startsWith('```')) {
      if (inCode) { html += '</code></pre></div>'; inCode = false; }
      else { closeList(); closeQuote(); html += '<div class="code-block"><button class="copy-btn" type="button">Copy</button><pre><code>'; inCode = true; }
      continue;
    }
    if (inCode) { html += escapeHtml(line) + '\n'; continue; }
    const t = line.trim();
    if (!t) { closeList(); closeQuote(); continue; }
    if (t.startsWith('### ')) {
      closeList(); closeQuote();
      const raw = t.slice(4), id = slugifyHeading(raw);
      headings.push({ level: 3, text: raw, id });
      html += `<h3 id="${id}">${inline(raw)}</h3>`;
      continue;
    }
    if (t.startsWith('## ') || t.startsWith('# ')) {
      closeList(); closeQuote();
      const raw = t.startsWith('## ') ? t.slice(3) : t.slice(2);
      const id = slugifyHeading(raw);
      headings.push({ level: 2, text: raw, id });
      html += `<h2 id="${id}">${inline(raw)}</h2>`;
      continue;
    }
    if (/^(-{3,}|\*{3,})$/.test(t)) { closeList(); closeQuote(); html += '<hr>'; continue; }
    if (t.startsWith('> ')) {
      if (!inQuote) { closeList(); html += '<blockquote>'; inQuote = true; }
      html += `<p>${inline(t.slice(2))}</p>`;
      continue;
    }
    if (t.includes('|') && idx + 1 < lines.length && isTableSep(lines[idx + 1])) {
      closeList(); closeQuote();
      const headers = splitTableRow(t);
      const aligns = splitTableRow(lines[idx + 1]).map(s =>
        s.startsWith(':') && s.endsWith(':') ? 'center' : s.endsWith(':') ? 'right' : 'left'
      );
      html += '<div class="table-wrap"><table><thead><tr>' +
        headers.map((h, ci) => `<th style="text-align:${aligns[ci] || 'left'}">${inline(h)}</th>`).join('') +
        '</tr></thead><tbody>';
      idx += 2;
      while (idx < lines.length && lines[idx].trim().includes('|') && lines[idx].trim() !== '') {
        const cells = splitTableRow(lines[idx]);
        html += '<tr>' + headers.map((_, ci) => `<td style="text-align:${aligns[ci] || 'left'}">${inline(cells[ci] || '')}</td>`).join('') + '</tr>';
        idx++;
      }
      idx--;
      html += '</tbody></table></div>';
      continue;
    }
    if (/^[-*] /.test(t)) {
      closeQuote();
      if (listType !== 'ul') { closeList(); html += '<ul>'; listType = 'ul'; }
      html += `<li>${inline(t.slice(2))}</li>`;
      continue;
    }
    if (/^\d+\. /.test(t)) {
      closeQuote();
      if (listType !== 'ol') { closeList(); html += '<ol>'; listType = 'ol'; }
      html += `<li>${inline(t.replace(/^\d+\.\s+/, ''))}</li>`;
      continue;
    }
    closeList(); closeQuote();
    html += `<p>${inline(t)}</p>`;
  }
  closeList(); closeQuote();
  if (inCode) html += '</code></pre></div>';
  return collectHeadings ? { html, headings } : html;
}

function excerpt(md, limit = 190) {
  const plain = String(md)
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[*_`#>]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return plain.length > limit ? plain.slice(0, limit) + '…' : plain;
}

function readingTime(md) {
  return Math.max(1, Math.round(String(md).trim().split(/\s+/).filter(Boolean).length / 200));
}

function tagCounts() {
  const counts = {};
  DATA.posts.forEach(p => (p.tags || []).forEach(t => { counts[t] = (counts[t] || 0) + 1; }));
  return Object.keys(counts)
    .sort((a, b) => counts[b] - counts[a] || a.localeCompare(b))
    .map(name => ({ name, count: counts[name] }));
}

function renderTagPills(tags) {
  if (!tags || !tags.length) return '';
  return `<div class="pill-row">${tags.map(t => `<a class="tag-pill" href="#/tag/${encodeURIComponent(t)}">#${escapeHtml(t)}</a>`).join('')}</div>`;
}

function renderFeatured(p) {
  const mins = readingTime(p.markdown);
  return `
    <a class="featured-card" href="#/post/${encodeURIComponent(p.slug)}">
      <div class="featured-top">
        <span class="badge-latest">Latest</span>
        <time>${escapeHtml(p.date)}</time>
        <span>·</span>
        <span>${mins} min read</span>
      </div>
      <h2>${escapeHtml(p.title)}</h2>
      <p class="excerpt">${escapeHtml(excerpt(p.markdown, 240))}</p>
      <div class="card-footer">
        <div class="pill-row">${(p.tags || []).map(t => `<span class="tag-pill">#${escapeHtml(t)}</span>`).join('')}</div>
        <span class="read-more">Read note →</span>
      </div>
    </a>`;
}

function renderEntry(p) {
  const mins = readingTime(p.markdown);
  return `
    <article class="post-entry">
      <a class="post-entry-link" href="#/post/${encodeURIComponent(p.slug)}">
        <div class="post-entry-meta">
          <time>${escapeHtml(p.date)}</time>
          <span>·</span>
          <span>${mins} min read</span>
        </div>
        <h2>${escapeHtml(p.title)}</h2>
        <p class="excerpt">${escapeHtml(excerpt(p.markdown))}</p>
      </a>
      ${renderTagPills(p.tags)}
    </article>`;
}

function updateNavActive(active) {
  ['posts', 'search', 'tags', 'about', 'write'].forEach(k => {
    const el = document.getElementById(`nav-${k}`);
    if (el) el.classList.toggle('active', k === active);
  });
}

function updateProgress() {
  const bar = document.getElementById('read-progress');
  if (!bar) return;
  if (!location.hash.startsWith('#/post/')) { bar.style.width = '0%'; return; }
  const docH = document.documentElement.scrollHeight - window.innerHeight;
  const pct = docH > 0 ? Math.min(100, Math.max(0, (window.scrollY / docH) * 100)) : 0;
  bar.style.width = pct.toFixed(1) + '%';
}

function wireCopyButtons() {
  app.querySelectorAll('.copy-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const code = btn.parentElement.querySelector('code');
      const text = code ? code.textContent : '';
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).catch(() => {});
      } else {
        const ta = document.createElement('textarea');
        ta.value = text;
        document.body.appendChild(ta);
        ta.select();
        try { document.execCommand('copy'); } catch (e) {}
        document.body.removeChild(ta);
      }
      btn.textContent = 'Copied';
      setTimeout(() => { btn.textContent = 'Copy'; }, 1500);
    });
  });
}

function renderList(activeTag) {
  updateNavActive(activeTag ? 'tags' : 'posts');
  const posts = DATA.posts.filter(p => !activeTag || (p.tags || []).includes(activeTag));
  const tags = tagCounts();
  const heroDesc = DATA.blog.description || '';
  const sideAbout = DATA.blog.about ? markdown(DATA.blog.about) : (heroDesc ? `<p class="side-text">${escapeHtml(heroDesc)}</p>` : '');

  if (activeTag) {
    app.innerHTML = `
      <div class="narrow-wrap">
        <header class="page-header">
          <h1>#${escapeHtml(activeTag)}</h1>
          <p class="page-sub">${posts.length} ${posts.length === 1 ? 'post' : 'posts'} · <a href="#/tags">All tags</a> · <a href="#/">All posts</a></p>
        </header>
        <div class="post-list">
          ${posts.map(renderEntry).join('') || '<p class="empty">No posts yet.</p>'}
        </div>
      </div>`;
    updateProgress();
    return;
  }

  const [latest, ...rest] = posts;
  app.innerHTML = `
    <div class="home-grid">
      <div>
        ${latest ? renderFeatured(latest) : '<p class="empty">No posts yet.</p>'}
        ${rest.length ? `<div class="post-list">${rest.map(renderEntry).join('')}</div>` : ''}
      </div>

      <aside class="sidebar">
        <div class="side-card side-search">
          <h3 class="side-title">Quick Search</h3>
          <input id="side-q" type="search" placeholder="Filter by keyword…" aria-label="Filter posts">
        </div>
        <div class="side-card">
          <h3 class="side-title">Topics</h3>
          <div class="side-tags">
            ${tags.map(t => `<a class="tag-pill" href="#/tag/${encodeURIComponent(t.name)}">#${escapeHtml(t.name)} (${t.count})</a>`).join('') || '<span class="side-text">No tags yet.</span>'}
          </div>
        </div>
        ${sideAbout ? `
        <div class="side-card">
          <h3 class="side-title">About</h3>
          <div class="side-text">${sideAbout}</div>
        </div>` : ''}
      </aside>
    </div>`;

  const sideInput = document.getElementById('side-q');
  if (sideInput) {
    sideInput.addEventListener('keydown', e => {
      if (e.key === 'Enter') {
        query = sideInput.value;
        location.hash = '#/search';
      }
    });
  }
  updateProgress();
}

function renderSearch() {
  updateNavActive('search');
  const q = query.trim().toLowerCase();
  const posts = q
    ? DATA.posts.filter(p => (p.title + ' ' + p.markdown + ' ' + (p.tags || []).join(' ')).toLowerCase().includes(q))
    : DATA.posts;

  app.innerHTML = `
    <div class="narrow-wrap">
      <header class="page-header">
        <h1>Search</h1>
        <p class="page-sub">${posts.length} ${posts.length === 1 ? 'result' : 'results'}</p>
      </header>
      <div class="search-box">
        <input id="q" type="search" placeholder="Search titles, notes, or tags…" value="${escapeHtml(query)}" aria-label="Search posts" autofocus>
      </div>
      <div class="post-list">${posts.map(renderEntry).join('') || '<p class="empty">No matching posts.</p>'}</div>
    </div>`;

  const input = document.getElementById('q');
  if (input) {
    input.addEventListener('input', e => {
      query = e.target.value;
      const pos = e.target.selectionStart;
      renderSearch();
      const n = document.getElementById('q');
      if (n) { n.focus(); n.setSelectionRange(pos, pos); }
    });
  }
  updateProgress();
}

function renderTags() {
  updateNavActive('tags');
  const tags = tagCounts();
  app.innerHTML = `
    <div class="narrow-wrap">
      <header class="page-header">
        <h1>Tags</h1>
        <p class="page-sub">${tags.length} ${tags.length === 1 ? 'topic' : 'topics'} across ${DATA.posts.length} ${DATA.posts.length === 1 ? 'post' : 'posts'}</p>
      </header>
      <div class="tags-grid">
        ${tags.map(t => `<a class="tag-item" href="#/tag/${encodeURIComponent(t.name)}">#${escapeHtml(t.name)} <span class="tag-count">${t.count}</span></a>`).join('') || '<p class="empty">No tags yet.</p>'}
      </div>
    </div>`;
  updateProgress();
}

function renderPost(slug) {
  updateNavActive('posts');
  const i = DATA.posts.findIndex(p => p.slug === slug);
  if (i < 0) {
    app.innerHTML = '<div class="narrow-wrap"><p class="empty">Post not found. <a href="#/">Back to list</a></p></div>';
    updateProgress();
    return;
  }
  const p = DATA.posts[i];
  const newer = DATA.posts[i - 1];
  const older = DATA.posts[i + 1];
  const { html, headings } = markdown(p.markdown, true);
  const showToc = headings.length >= 2;

  app.innerHTML = `
    <div class="article-layout ${showToc ? '' : 'no-toc'}">
      <article class="post">
        <a class="back-link" href="#/">← All posts</a>
        <header class="post-header">
          ${renderTagPills(p.tags)}
          <h1 style="margin-top: 12px;">${escapeHtml(p.title)}</h1>
          <div class="post-meta-bar">
            <div class="post-author-meta">
              <img src="mae.webp" alt="${escapeHtml(DATA.blog.author || 'Mae')}">
              <span>${escapeHtml(DATA.blog.author || 'Author')}</span>
            </div>
            <div class="post-meta-mono">
              <time>${escapeHtml(p.date)}</time> · ${readingTime(p.markdown)} min read
            </div>
          </div>
        </header>

        <div class="content">${html}</div>

        ${(older || newer) ? `
          <nav class="post-nav" aria-label="Post navigation">
            ${older ? `<a class="post-nav-card" href="#/post/${encodeURIComponent(older.slug)}"><span class="post-nav-dir">← Older</span><span class="post-nav-title">${escapeHtml(older.title)}</span></a>` : '<span></span>'}
            ${newer ? `<a class="post-nav-card next" href="#/post/${encodeURIComponent(newer.slug)}"><span class="post-nav-dir">Newer →</span><span class="post-nav-title">${escapeHtml(newer.title)}</span></a>` : '<span></span>'}
          </nav>
        ` : ''}
      </article>

      ${showToc ? `
        <aside class="toc-card" aria-label="Table of contents">
          <h2 class="toc-title">On this page</h2>
          <ul class="toc-list">
            ${headings.map(h => `<li><a class="${h.level === 3 ? 'toc-h3' : ''}" href="#/post/${encodeURIComponent(p.slug)}" data-scroll-id="${escapeHtml(h.id)}">${escapeHtml(h.text)}</a></li>`).join('')}
          </ul>
        </aside>
      ` : ''}
    </div>`;

  app.querySelectorAll('[data-scroll-id]').forEach(link => {
    link.addEventListener('click', e => {
      e.preventDefault();
      const target = document.getElementById(link.getAttribute('data-scroll-id'));
      if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  });

  wireCopyButtons();
  window.scrollTo(0, 0);
  updateProgress();
}

function renderAbout() {
  updateNavActive('about');
  const body = DATA.blog.about ? markdown(DATA.blog.about) : `<p>${escapeHtml(DATA.blog.description || '')}</p>`;
  app.innerHTML = `
    <div class="narrow-wrap">
      <section class="hero" style="margin-bottom: 28px;">
        <div class="hero-avatar-wrap">
          <img class="hero-avatar" src="mae.webp" alt="${escapeHtml(DATA.blog.author || 'Mae')}">
        </div>
        <div class="hero-body">
          <div class="hero-kicker"><span class="hero-dot"></span><span>About</span></div>
          <h1>${escapeHtml(DATA.blog.author || DATA.blog.title)}</h1>
          ${DATA.blog.description ? `<p class="hero-desc">${escapeHtml(DATA.blog.description)}</p>` : ''}
        </div>
      </section>
      <div class="content">${body}</div>
    </div>`;
  wireCopyButtons();
  window.scrollTo(0, 0);
  updateProgress();
}


function renderWrite() {
  updateNavActive('write');
  let draft = { title: '', slug: '', date: new Date().toISOString().slice(0, 10), tags: '', markdown: '' };
  try {
    const saved = localStorage.getItem('maelog_draft');
    if (saved) draft = { ...draft, ...JSON.parse(saved) };
  } catch (e) {}

  app.innerHTML = `
    <header class="page-header">
      <h1>Write a Note</h1>
      <p class="page-sub">Draft in Markdown, preview live, then download or copy into <code>posts.json</code>.</p>
    </header>
    <div class="write-grid">
      <div class="write-panel">
        <div class="field-group">
          <label for="w-title">Title</label>
          <input id="w-title" type="text" placeholder="Note title…" value="${escapeHtml(draft.title)}">
        </div>
        <div class="write-row">
          <div class="field-group" style="margin-bottom:0;">
            <label for="w-slug">Slug</label>
            <input id="w-slug" type="text" placeholder="my-new-note" value="${escapeHtml(draft.slug)}">
          </div>
          <div class="field-group" style="margin-bottom:0;">
            <label for="w-date">Date</label>
            <input id="w-date" type="date" value="${escapeHtml(draft.date)}">
          </div>
        </div>
        <div class="field-group">
          <label for="w-tags">Tags (comma-separated)</label>
          <input id="w-tags" type="text" placeholder="Physical AI, Agentic AI" value="${escapeHtml(draft.tags)}">
        </div>
        <div class="field-group">
          <label for="w-md">Markdown</label>
          <textarea id="w-md" placeholder="## Section\n\nWrite your note here…">${escapeHtml(draft.markdown)}</textarea>
        </div>
        <div class="write-actions">
          <button id="w-download" class="btn btn-primary" type="button">Download posts.json</button>
          <button id="w-copy" class="btn" type="button">Copy JSON Entry</button>
          <button id="w-preview-post" class="btn" type="button">Preview on Blog</button>
          <button id="w-clear" class="btn" type="button">Clear</button>
        </div>
        <div id="w-status" class="write-status"></div>
      </div>

      <div class="write-panel">
        <div class="side-title">Live Preview</div>
        <h2 id="p-title" style="font-family: var(--font-serif); margin: 0 0 8px;"></h2>
        <div id="p-meta" class="post-meta-mono" style="margin-bottom: 16px;"></div>
        <div id="p-body" class="content"></div>
      </div>
    </div>`;

  const titleEl = document.getElementById('w-title');
  const slugEl = document.getElementById('w-slug');
  const dateEl = document.getElementById('w-date');
  const tagsEl = document.getElementById('w-tags');
  const mdEl = document.getElementById('w-md');
  const statusEl = document.getElementById('w-status');
  let slugEdited = Boolean(draft.slug);

  function buildPost() {
    const tags = tagsEl.value.split(',').map(s => s.trim()).filter(Boolean);
    return {
      date: dateEl.value || new Date().toISOString().slice(0, 10),
      markdown: mdEl.value,
      slug: (slugEl.value || 'untitled-note').trim().toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '') || 'untitled-note',
      tags,
      title: titleEl.value.trim() || 'Untitled Note'
    };
  }

  function syncPreview() {
    const p = buildPost();
    document.getElementById('p-title').textContent = p.title;
    document.getElementById('p-meta').textContent = `${p.date} · ${readingTime(p.markdown)} min read` + (p.tags.length ? ' · ' + p.tags.map(t => '#' + t).join(' ') : '');
    document.getElementById('p-body').innerHTML = p.markdown.trim() ? markdown(p.markdown) : '<p class="empty">Start typing Markdown to see a live preview…</p>';
    try {
      localStorage.setItem('maelog_draft', JSON.stringify({
        title: titleEl.value, slug: slugEl.value, date: dateEl.value, tags: tagsEl.value, markdown: mdEl.value
      }));
    } catch (e) {}
  }

  titleEl.addEventListener('input', () => {
    if (!slugEdited) {
      slugEl.value = titleEl.value.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    }
    syncPreview();
  });
  slugEl.addEventListener('input', () => { slugEdited = true; syncPreview(); });
  dateEl.addEventListener('input', syncPreview);
  tagsEl.addEventListener('input', syncPreview);
  mdEl.addEventListener('input', syncPreview);

  document.getElementById('w-copy').addEventListener('click', () => {
    const text = JSON.stringify(buildPost(), null, 2);
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).catch(() => {});
    } else {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); } catch (e) {}
      document.body.removeChild(ta);
    }
    statusEl.textContent = 'Copied JSON entry to clipboard.';
  });

  document.getElementById('w-download').addEventListener('click', () => {
    const post = buildPost();
    const updated = {
      blog: DATA.blog,
      posts: [post, ...DATA.posts.filter(x => x.slug !== post.slug)]
    };
    const blob = new Blob([JSON.stringify(updated, null, 2) + '\n'], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'posts.json';
    a.click();
    URL.revokeObjectURL(a.href);
    statusEl.textContent = 'Downloaded updated posts.json — replace posts.json in your repo to publish.';
  });

  document.getElementById('w-preview-post').addEventListener('click', () => {
    const post = buildPost();
    DATA.posts = [post, ...DATA.posts.filter(x => x.slug !== post.slug)];
    DATA.posts.sort((a, b) => String(b.date).localeCompare(String(a.date)));
    location.hash = '#/post/' + encodeURIComponent(post.slug);
  });

  document.getElementById('w-clear').addEventListener('click', () => {
    titleEl.value = ''; slugEl.value = ''; tagsEl.value = ''; mdEl.value = '';
    dateEl.value = new Date().toISOString().slice(0, 10);
    slugEdited = false;
    try { localStorage.removeItem('maelog_draft'); } catch (e) {}
    statusEl.textContent = 'Draft cleared.';
    syncPreview();
  });

  syncPreview();
  window.scrollTo(0, 0);
  updateProgress();
}

function route() {
  const hash = location.hash || '#/';
  let m;
  if ((m = hash.match(/^#\/post\/(.+)$/))) return renderPost(decodeURIComponent(m[1]));
  if ((m = hash.match(/^#\/tag\/(.+)$/))) return renderList(decodeURIComponent(m[1]));
  if (hash === '#/search') return renderSearch();
  if (hash === '#/tags') return renderTags();
  if (hash === '#/about') return renderAbout();
  if (hash === '#/write') return renderWrite();
  return renderList(null);
}

(async function init() {
  initTheme();
  window.addEventListener('scroll', updateProgress, { passive: true });
  document.addEventListener('keydown', e => {
    if (e.key === '/' && !/INPUT|TEXTAREA/.test(document.activeElement.tagName)) {
      e.preventDefault();
      location.hash = '#/search';
    }
  });

  try {
    const res = await fetch(DATA_URL);
    if (!res.ok) throw new Error('HTTP ' + res.status);
    DATA = await res.json();
    DATA.posts.sort((a, b) => String(b.date).localeCompare(String(a.date)));
    document.title = DATA.blog.title;
    const brandText = document.getElementById('brand-text');
    if (brandText) brandText.textContent = DATA.blog.title;
    document.getElementById('footer-text').textContent = `© ${new Date().getFullYear()} ${DATA.blog.author}`;
    window.addEventListener('hashchange', route);
    route();
  } catch (err) {
    app.innerHTML = `<p class="empty">Could not load <code>posts.json</code>.<br><code>${escapeHtml(err.message)}</code></p>`;
  }
})();
