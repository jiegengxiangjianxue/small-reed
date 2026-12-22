(() => {
  'use strict';

  const body = document.body;
  const root = body.dataset.root || './';
  const pageId = body.dataset.pageId || '';
  const storageKey = 'reed-site-state-v1';
  const catalog = document.getElementById('catalog');
  const catalogToggle = document.getElementById('catalog-toggle');
  const catalogClose = document.getElementById('catalog-close');
  const searchForm = document.getElementById('site-search-form');
  const searchInput = document.getElementById('site-search');
  const searchPanel = document.getElementById('search-panel');
  const searchState = document.getElementById('search-state');
  const searchResults = document.getElementById('search-results');
  const fontSelect = document.getElementById('site-font');
  const resumeLink = document.getElementById('resume-link');
  const imageDialog = document.getElementById('site-image-dialog');
  let searchDataPromise = null;
  let searchGeneration = 0;
  let searchTimer = 0;
  let scrollTimer = 0;
  let lastImageTrigger = null;

  function readState() {
    try {
      const value = JSON.parse(localStorage.getItem(storageKey) || 'null');
      return value && typeof value === 'object' ? value : null;
    } catch (_) {
      return null;
    }
  }

  function writeState(value) {
    try {
      localStorage.setItem(storageKey, JSON.stringify(value));
    } catch (_) {
      // Storage can be disabled by the browser; reading remains usable.
    }
  }

  function getPagePath() {
    const base = new URL(root, location.href);
    const pathname = new URL(location.href).pathname;
    if (!pathname.startsWith(base.pathname)) return '';
    return pathname.slice(base.pathname.length) || 'index.html';
  }

  function validPagePath(path) {
    return path === 'index.html' || /^pages\/[A-Za-z0-9_-]+\.html$/.test(path);
  }

  function applyFont(value) {
    if (!['18', '20', '24'].includes(value)) return;
    document.documentElement.style.setProperty('--site-size', `${value}px`);
    if (fontSelect) fontSelect.value = value;
  }

  const saved = readState();
  applyFont(saved && saved.font);
  if (!saved || !['18', '20', '24'].includes(saved.font)) applyFont('20');

  if (resumeLink && saved && validPagePath(saved.page) && saved.page !== getPagePath()) {
    const destination = new URL(root + saved.page, location.href);
    if (Number.isFinite(saved.y) && saved.y >= 0) destination.searchParams.set('resume', String(saved.y));
    if (typeof saved.anchor === 'string' && /^[A-Za-z0-9_-]+$/.test(saved.anchor)) {
      destination.searchParams.set('resumeAnchor', saved.anchor);
    }
    resumeLink.href = destination.href;
    resumeLink.hidden = false;
  }

  function reveal(target) {
    for (let parent = target; parent; parent = parent.parentElement) {
      if (parent instanceof HTMLDetailsElement) parent.open = true;
    }
  }

  function focusTarget(target) {
    if (!target.matches('a,button,input,select,textarea,[tabindex]')) target.tabIndex = -1;
    target.focus({ preventScroll: true });
  }

  function restoreFragment(hash = location.hash) {
    if (!hash) return false;
    try {
      const target = document.getElementById(decodeURIComponent(hash.slice(1)));
      if (!target) return false;
      reveal(target);
      target.scrollIntoView({ block: 'start' });
      focusTarget(target);
      return true;
    } catch (_) {
      return false;
    }
  }

  function restoreAfterLayout(hash = location.hash) {
    const restore = () => window.requestAnimationFrame(() => restoreFragment(hash));
    if (document.readyState === 'complete') restore();
    else window.addEventListener('load', restore, { once: true });
  }

  if (location.hash) {
    restoreAfterLayout();
  } else {
    const params = new URL(location.href).searchParams;
    const savedHere = saved && saved.page === getPagePath() && saved.pageId === pageId;
    const anchor = params.get('resumeAnchor') || (savedHere ? saved.anchor : '');
    const target = typeof anchor === 'string' && /^[A-Za-z0-9_-]+$/.test(anchor)
      ? document.getElementById(anchor) : null;
    const resume = params.get('resume');
    const y = resume === null ? (savedHere ? saved.y : NaN) : Number(resume);
    if (target) {
      const resumeAtAnchor = () => {
        reveal(target);
        if (Number.isFinite(y) && y >= 0) window.scrollTo(0, y);
        else target.scrollIntoView({ block: 'start' });
        focusTarget(target);
      };
      if (document.readyState === 'complete') resumeAtAnchor();
      else window.addEventListener('load', resumeAtAnchor, { once: true });
    } else if (Number.isFinite(y) && y >= 0) {
      window.addEventListener('load', () => window.scrollTo(0, y), { once: true });
    }
  }

  window.addEventListener('hashchange', () => restoreFragment());
  document.addEventListener('click', event => {
    const link = event.target instanceof Element ? event.target.closest('a[href*="#"]') : null;
    if (!link || link.origin !== location.origin || link.pathname !== location.pathname) return;
    const hash = new URL(link.href).hash;
    if (hash && hash === location.hash) {
      restoreFragment(hash);
      event.preventDefault();
    }
  });

  window.jumpTo = function jumpTo(id) {
    const target = typeof id === 'string' ? document.getElementById(id) : id;
    if (!target) return false;
    reveal(target);
    target.scrollIntoView({ block: 'start' });
    focusTarget(target);
    return true;
  };

  function catalogFocusables() {
    return [...catalog.querySelectorAll('a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])')]
      .filter(node => node.getClientRects().length && getComputedStyle(node).visibility !== 'hidden');
  }

  function setCatalogOpen(open, returnFocus) {
    if (!catalog || !catalogToggle) return;
    body.classList.toggle('catalog-open', open);
    catalogToggle.setAttribute('aria-expanded', String(open));
    if (open && matchMedia('(max-width: 800px)').matches) catalogClose?.focus();
    if (!open && returnFocus) catalogToggle.focus();
  }

  catalogToggle?.addEventListener('click', () => {
    setCatalogOpen(!body.classList.contains('catalog-open'), false);
  });
  catalogClose?.addEventListener('click', () => setCatalogOpen(false, true));
  catalog?.addEventListener('click', event => {
    if (event.target.closest('a') && matchMedia('(max-width: 800px)').matches) setCatalogOpen(false, false);
  });
  catalog?.addEventListener('keydown', event => {
    if (event.key !== 'Tab' || !body.classList.contains('catalog-open') || !matchMedia('(max-width: 800px)').matches) return;
    const focusables = catalogFocusables();
    if (!focusables.length) return;
    const first = focusables[0];
    const last = focusables.at(-1);
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && body.classList.contains('catalog-open')) setCatalogOpen(false, true);
  });

  fontSelect?.addEventListener('change', () => {
    applyFont(fontSelect.value);
    const current = readState() || {};
    writeState({ ...current, font: fontSelect.value });
  });

  function savePosition() {
    if (!pageId || pageId === 'index') return;
    const headings = [...document.querySelectorAll('#reading h1[id], #reading h2[id], #reading h3[id], #reading h4[id], #reading [data-resume-anchor][id]')]
      .filter(node => !node.closest('details:not([open])'));
    const anchor = headings.filter(node => node.getBoundingClientRect().top <= 120).at(-1);
    const current = readState() || {};
    writeState({ ...current, page: getPagePath(), pageId, anchor: anchor ? anchor.id : '', y: Math.max(0, window.scrollY), font: fontSelect?.value || '20' });
  }

  window.addEventListener('scroll', () => {
    clearTimeout(scrollTimer);
    scrollTimer = setTimeout(savePosition, 250);
  }, { passive: true });
  window.addEventListener('pagehide', savePosition);

  let printDetails = null;
  if (/^book-0[123]-ch/.test(pageId)) {
    window.addEventListener('beforeprint', () => {
      if (printDetails) return;
      printDetails = [...document.querySelectorAll('#reading details')].map(detail => [detail, detail.open]);
      for (const [detail] of printDetails) detail.open = true;
    });
    window.addEventListener('afterprint', () => {
      if (!printDetails) return;
      for (const [detail, open] of printDetails) detail.open = open;
      printDetails = null;
    });
  }

  function loadSearchData() {
    if (!searchDataPromise) {
      searchDataPromise = fetch(new URL(root + 'search.json', location.href)).then(response => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return response.json();
      }).then(data => {
        if (!Array.isArray(data)) throw new Error('Invalid search index');
        return data;
      }).catch(error => {
        searchDataPromise = null;
        throw error;
      });
    }
    return searchDataPromise;
  }

  function makeSnippet(text, query) {
    const lowerText = text.toLocaleLowerCase();
    const lowerQuery = query.toLocaleLowerCase();
    const index = lowerText.indexOf(lowerQuery);
    if (index < 0) return text.slice(0, 150);
    const start = Math.max(0, index - 55);
    const end = Math.min(text.length, index + query.length + 95);
    return `${start ? '…' : ''}${text.slice(start, end)}${end < text.length ? '…' : ''}`;
  }

  function showSearchStatus(message) {
    if (searchState) searchState.textContent = message;
  }

  function renderResults(data, query) {
    if (!searchPanel || !searchResults) return;
    searchPanel.hidden = false;
    searchResults.replaceChildren();
    const needle = query.toLocaleLowerCase();
    const results = [];
    for (const page of data) {
      const blocks = Array.isArray(page.blocks) ? page.blocks : [];
      for (const block of blocks) {
        if (typeof block.text === 'string' && block.text.toLocaleLowerCase().includes(needle)) {
          results.push({ page, block });
          if (results.length === 40) break;
        }
      }
      if (results.length === 40) break;
    }
    if (!results.length) {
      showSearchStatus('没有匹配结果。');
      return;
    }
    showSearchStatus(`找到 ${results.length} 条${results.length === 40 ? '，最多显示40条' : ''}。`);
    for (const { page, block } of results) {
      if (typeof page.page !== 'string' || !/^pages\/[A-Za-z0-9_-]+\.html$/.test(page.page) || typeof block.id !== 'string') continue;
      const item = document.createElement('li');
      const link = document.createElement('a');
      const title = document.createElement('span');
      const snippet = document.createElement('span');
      const heading = [page.book, page.title].filter(Boolean).join(' · ');
      title.textContent = heading || page.page;
      snippet.className = 'search-snippet';
      snippet.textContent = makeSnippet(block.text, query);
      link.href = `${root}${page.page}#${encodeURIComponent(block.id)}`;
      link.append(title, snippet);
      item.append(link);
      searchResults.append(item);
    }
    if (!searchResults.childElementCount) showSearchStatus('索引结果格式无效。');
  }

  async function runSearch() {
    const generation = ++searchGeneration;
    const query = searchInput?.value.trim() || '';
    if (!searchPanel) return;
    searchPanel.hidden = false;
    searchResults?.replaceChildren();
    if (!query) {
      showSearchStatus('输入词语或句子后检索。');
      return;
    }
    showSearchStatus('正在读取全文索引…');
    try {
      const data = await loadSearchData();
      if (generation !== searchGeneration || (searchInput?.value.trim() || '') !== query) return;
      renderResults(data, query);
    } catch (_) {
      if (generation === searchGeneration) showSearchStatus('全文索引读取失败；再次搜索可重试。');
    }
  }

  searchForm?.addEventListener('submit', event => {
    event.preventDefault();
    clearTimeout(searchTimer);
    runSearch();
  });
  searchInput?.addEventListener('input', () => {
    searchGeneration += 1;
    clearTimeout(searchTimer);
    searchTimer = setTimeout(runSearch, 300);
  });

  function openImage(image) {
    if (!imageDialog || !(imageDialog instanceof HTMLDialogElement)) return;
    const dialogImage = imageDialog.querySelector('img');
    if (!dialogImage) return;
    lastImageTrigger = image;
    dialogImage.src = image.currentSrc || image.src;
    dialogImage.alt = image.alt || '';
    if (!imageDialog.open) imageDialog.showModal();
    imageDialog.querySelector('button')?.focus();
  }

  document.getElementById('reading')?.addEventListener('click', event => {
    const image = event.target.closest('img');
    if (image) openImage(image);
  });
  document.getElementById('reading')?.addEventListener('keydown', event => {
    const image = event.target.closest('img');
    if (image && (event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault();
      openImage(image);
    }
  });
  document.getElementById('reading')?.querySelectorAll('img').forEach(image => {
    if (!image.hasAttribute('tabindex')) image.tabIndex = 0;
    if (!image.hasAttribute('role')) image.setAttribute('role', 'button');
    if (!image.hasAttribute('aria-label')) image.setAttribute('aria-label', image.alt ? `放大图片：${image.alt}` : '放大图片');
  });
  imageDialog?.addEventListener('click', event => {
    if (event.target === imageDialog || event.target.closest('button')) imageDialog.close();
  });
  imageDialog?.addEventListener('close', () => {
    const dialogImage = imageDialog.querySelector('img');
    if (dialogImage) dialogImage.removeAttribute('src');
    lastImageTrigger?.focus({ preventScroll: true });
  });
})();
