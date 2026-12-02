/* ============================================================
   나의 블로그 — posts.json을 읽어 글 목록/본문/태그/검색을 보여줍니다.
   글을 추가하려면 posts.json에 예시 블록을 복사해 붙여넣으세요.
   ============================================================ */

const app = document.getElementById('app');
const DATA_URL = 'posts.json';
let DATA = null;
let query = '';

/* ---------- 유틸 ---------- */
function escapeHtml(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/* 인라인 마크다운: 이미지, 링크, 굵게, 기울임, 코드 */
function inline(md) {
  let h = escapeHtml(md);
  h = h.replace(/!\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g, '<img alt="$1" src="$2" loading="lazy">');
  h = h.replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2">$1</a>');
  h = h.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  h = h.replace(/(^|\W)\*([^*\n]+)\*/g, '$1<em>$2</em>');
  h = h.replace(/`([^`]+)`/g, '<code>$1</code>');
  return h;
}

/* 블록 마크다운: 제목, 인용, 목록, 코드블록, 구분선, 문단 */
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

/* 목록용 요약문: 마크다운 기호를 걷어내고 140자로 자름 */
function excerpt(md) {
  const plain = String(md)
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/!\[([^\]]*)\]\([^)]+\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[*_`#>]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return plain.length > 140 ? plain.slice(0, 140) + '…' : plain;
}

function tagLinks(tags) {
  return tags.map(t =>
    `<a class="tag" href="#/tag/${encodeURIComponent(t)}">#${escapeHtml(t)}</a>`
  ).join('');
}

/* ---------- 화면 ---------- */
function renderList(activeTag) {
  const q = query.trim().toLowerCase();
  const posts = DATA.posts.filter(p =>
    (!activeTag || p.tags.includes(activeTag)) &&
    (!q || (p.title + ' ' + p.markdown + ' ' + p.tags.join(' ')).toLowerCase().includes(q))
  );
  const allTags = [...new Set(DATA.posts.flatMap(p => p.tags))];

  app.innerHTML = `
    ${!activeTag && !q ? `
    <div class="intro">
      <img class="intro-avatar" src="mae.webp" alt="Mae">
      <h1>Welcome!</h1>
      <div class="intro-text">${markdown(DATA.blog.about || '')}</div>
    </div>` : ''}
    <div class="search-row">
      <input id="q" type="search" placeholder="Search posts…" value="${escapeHtml(query)}" aria-label="Search posts">
    </div>
    <div class="tag-cloud">${allTags.map(t =>
      `<a class="tag" href="#/tag/${encodeURIComponent(t)}">#${escapeHtml(t)}</a>`).join('')}
    </div>
    ${activeTag ? `<p class="filter-note">Tag <strong>#${escapeHtml(activeTag)}</strong> <a href="#/">✕ clear</a></p>` : ''}
    <div class="post-list">
      ${posts.map(p => `
        <article class="post-card">
          <a href="#/post/${encodeURIComponent(p.slug)}">
            <h2>${escapeHtml(p.title)}</h2>
            <p class="excerpt">${escapeHtml(excerpt(p.markdown))}</p>
            <div class="meta"><time>${escapeHtml(p.date)}</time>${tagLinks(p.tags)}</div>
          </a>
        </article>`).join('') || '<p class="empty">No posts yet.</p>'}
    </div>`;

  const input = document.getElementById('q');
  input.addEventListener('input', e => {
    query = e.target.value;
    const pos = e.target.selectionStart;
    renderList(activeTag);
    const n = document.getElementById('q');
    n.focus();
    n.setSelectionRange(pos, pos);
  });
}

function renderPost(slug) {
  const i = DATA.posts.findIndex(p => p.slug === slug);
  if (i < 0) {
    app.innerHTML = '<p>Post not found. <a href="#/">Back to list</a></p>';
    return;
  }
  const p = DATA.posts[i];
  const newer = DATA.posts[i - 1]; // 날짜 내림차순이므로 앞이 최신 글
  const older = DATA.posts[i + 1];
  app.innerHTML = `
    <article class="post">
      <a class="back" href="#/">← Posts</a>
      <h1>${escapeHtml(p.title)}</h1>
      <div class="meta"><time>${escapeHtml(p.date)}</time>${tagLinks(p.tags)}</div>
      <div class="content">${markdown(p.markdown)}</div>
      <nav class="post-nav">
        ${older ? `<a href="#/post/${encodeURIComponent(older.slug)}">← ${escapeHtml(older.title)}</a>` : '<span></span>'}
        ${newer ? `<a href="#/post/${encodeURIComponent(newer.slug)}">${escapeHtml(newer.title)} →</a>` : '<span></span>'}
      </nav>
    </article>`;
  window.scrollTo(0, 0);
}

function renderAbout() {
  app.innerHTML = `
    <article class="post about">
      <h1>About</h1>
      <div class="content">${markdown(DATA.blog.about || '')}</div>
    </article>`;
  window.scrollTo(0, 0);
}

/* ---------- 라우터 ---------- */
function route() {
  const hash = location.hash || '#/';
  let m;
  if ((m = hash.match(/^#\/post\/(.+)$/))) return renderPost(decodeURIComponent(m[1]));
  if ((m = hash.match(/^#\/tag\/(.+)$/))) return renderList(decodeURIComponent(m[1]));
  if (hash === '#/about') return renderAbout();
  return renderList(null);
}

/* ---------- 시작 ---------- */
(async function init() {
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
    app.innerHTML = `<p class="empty">posts.json을 불러오지 못했습니다. 파일을 웹 서버(또는 호스팅)에 올려서 열어주세요.<br><code>${escapeHtml(err.message)}</code></p>`;
  }
})();
