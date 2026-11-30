/* ==========================================================================
   johirxofficial — site behaviour
   Vanilla JS. No build step.
   ========================================================================== */
(function () {
  'use strict';

  var $ = function (sel, ctx) { return (ctx || document).querySelector(sel); };
  var $$ = function (sel, ctx) { return Array.prototype.slice.call((ctx || document).querySelectorAll(sel)); };
  var reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function esc(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  }

  function icon(id, cls) {
    return '<svg class="' + (cls || 'icon') + '" aria-hidden="true"><use href="#' + id + '"></use></svg>';
  }

  /* ---------- Toast ---------- */
  var toastEl = $('[data-toast]');
  var toastText = $('[data-toast-text]');
  var toastTimer = null;

  function showToast(message) {
    if (!toastEl || !toastText) return;
    toastText.textContent = message;
    toastEl.classList.add('is-visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      toastEl.classList.remove('is-visible');
    }, 2600);
  }

  /* ---------- Clipboard ---------- */
  function legacyCopy(text) {
    try {
      var area = document.createElement('textarea');
      area.value = text;
      area.setAttribute('readonly', '');
      area.style.position = 'fixed';
      area.style.top = '-1000px';
      area.style.opacity = '0';
      document.body.appendChild(area);
      area.select();
      area.setSelectionRange(0, text.length);
      var ok = document.execCommand('copy');
      document.body.removeChild(area);
      return ok;
    } catch (err) {
      return false;
    }
  }

  function copyText(text, message) {
    var fallback = function () {
      if (legacyCopy(text)) showToast(message || 'Copied');
      else showToast('Copy failed — ' + text);
    };
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(function () {
        showToast(message || 'Copied');
      }).catch(fallback);
    } else {
      fallback();
    }
  }

  $$('[data-copy]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      copyText(btn.getAttribute('data-copy'), btn.getAttribute('data-copy-label') || 'Copied');
    });
  });

  /* ---------- Theme ---------- */
  var root = document.documentElement;
  var themeBtn = $('[data-theme-toggle]');
  var metaTheme = $('#meta-theme');

  function syncThemeUi() {
    var dark = root.getAttribute('data-theme') === 'dark';
    if (themeBtn) themeBtn.setAttribute('aria-label', dark ? 'Switch to light theme' : 'Switch to dark theme');
    if (metaTheme) metaTheme.setAttribute('content', dark ? '#131312' : '#f6f4ee');
  }

  function setTheme(theme, persist) {
    root.setAttribute('data-theme', theme);
    if (persist !== false) {
      try { localStorage.setItem('ji-theme', theme); } catch (err) {}
    }
    syncThemeUi();
  }

  if (themeBtn) {
    themeBtn.addEventListener('click', function () {
      setTheme(root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark');
    });
  }
  syncThemeUi();

  if (window.matchMedia) {
    var colorMedia = window.matchMedia('(prefers-color-scheme: dark)');
    var onSchemeChange = function (event) {
      var stored = null;
      try { stored = localStorage.getItem('ji-theme'); } catch (err) {}
      if (!stored) setTheme(event.matches ? 'dark' : 'light', false);
    };
    if (colorMedia.addEventListener) colorMedia.addEventListener('change', onSchemeChange);
    else if (colorMedia.addListener) colorMedia.addListener(onSchemeChange);
  }

  /* ---------- Dhaka clock ---------- */
  var timeFmt = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Dhaka', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
  });
  var dateFmt = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Dhaka', weekday: 'short', day: 'numeric', month: 'short'
  });

  function tickClock() {
    var now = new Date();
    var time = timeFmt.format(now);
    var date = dateFmt.format(now);
    $$('[data-clock]').forEach(function (el) { el.textContent = time; });
    $$('[data-clock-date]').forEach(function (el) { el.textContent = date; });
  }
  tickClock();
  setInterval(tickClock, 30000);

  /* ---------- Mobile menu ---------- */
  var menuBtn = $('[data-menu-toggle]');
  var mobileNav = $('#mobile-nav');

  function closeMenu() {
    if (!mobileNav || mobileNav.hidden) return;
    mobileNav.hidden = true;
    if (menuBtn) {
      menuBtn.setAttribute('aria-expanded', 'false');
      menuBtn.setAttribute('aria-label', 'Open menu');
    }
  }

  function openMenu() {
    if (!mobileNav) return;
    mobileNav.hidden = false;
    if (menuBtn) {
      menuBtn.setAttribute('aria-expanded', 'true');
      menuBtn.setAttribute('aria-label', 'Close menu');
    }
  }

  if (menuBtn && mobileNav) {
    menuBtn.addEventListener('click', function () {
      if (mobileNav.hidden) openMenu(); else closeMenu();
    });
    $$('a', mobileNav).forEach(function (link) {
      link.addEventListener('click', closeMenu);
    });
  }

  /* ---------- GitHub data ---------- */
  var GH_USER = 'johirxofficial';
  var CACHE_KEY = 'ji-gh-repos-v1';
  var CACHE_TTL = 10 * 60 * 1000;
  var STEP = 8;
  var HIDDEN_REPOS = ['johirxofficial', 'johirxofficial.github.io'];

  var state = {
    all: [],
    repos: [],
    filter: 'all',
    visible: STEP,
    loading: false,
    syncedAt: 0
  };

  var featuredEl = $('#featured');
  var listEl = $('#repo-list');
  var showMoreBtn = $('#show-more');
  var workCountEl = $('#work-count');
  var statusDot = $('#repo-dot');
  var statusText = $('#repo-status');
  var syncedText = $('#repo-synced');
  var refreshBtn = $('#refresh-repos');

  var langColors = {
    Python: '#6f86a6', Kotlin: '#8b76a3', TypeScript: '#5f81a8', JavaScript: '#b39a5f',
    PHP: '#7d7fa8', Rust: '#b07a5c', Java: '#b0845c', Shell: '#6f8f79',
    HTML: '#b07a6a', CSS: '#a07a94', Blade: '#b07a6a', C: '#8b95a3', 'C++': '#9a7fa6'
  };

  function langColor(lang) { return langColors[lang] || '#8b8880'; }

  function cleanText(value) {
    var text = String(value == null ? '' : value);
    try {
      text = text.replace(/[\p{Extended_Pictographic}\uFE0F\u200D]/gu, ' ');
    } catch (err) {}
    return text.replace(/\s+/g, ' ').trim();
  }

  function relTime(iso) {
    if (!iso) return 'unknown';
    var days = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
    if (!isFinite(days) || days < 0) return 'today';
    if (days <= 0) return 'today';
    if (days === 1) return '1d ago';
    if (days < 30) return days + 'd ago';
    var months = Math.floor(days / 30);
    if (months < 12) return months + 'mo ago';
    return Math.floor(months / 12) + 'y ago';
  }

  function safeUrl(repo) {
    var url = repo && repo.html_url ? String(repo.html_url) : '';
    return url.indexOf('https://github.com/') === 0 ? url : 'https://github.com/' + GH_USER;
  }

  function classify(repo) {
    var blob = [repo.name, repo.description, repo.language]
      .concat(Array.isArray(repo.topics) ? repo.topics : [])
      .join(' ').toLowerCase();
    var cats = [];
    if (/(android|kotlin|webview|jetpack|compose|apk|java)/.test(blob)) cats.push('android');
    if (/(iptv|hls|stream|video|xtreme|olt|mikrotik|router|network|snmp|bdix|playlist|netguard|watchwave|media3|broadband|fiber)/.test(blob)) cats.push('network');
    if (/(api|flask|fastapi|react|node|tauri|rust|linux|qemu|chat|webrtc|php|laravel|web|server|browser|desktop|self-hosted)/.test(blob)) cats.push('systems');
    if (!cats.length) cats.push('systems');
    return cats;
  }

  function setStatus(kind, message) {
    if (statusText) statusText.textContent = message;
    if (statusDot) statusDot.className = 'dot' + (kind === 'ok' ? ' dot-live' : kind === 'error' ? ' dot-err' : '');
  }

  function setSyncing(on) {
    if (!refreshBtn) return;
    refreshBtn.disabled = on;
    refreshBtn.classList.toggle('is-syncing', on);
  }

  function updateSyncedLabel() {
    if (!syncedText || !state.syncedAt) return;
    var mins = Math.floor((Date.now() - state.syncedAt) / 60000);
    syncedText.textContent = mins < 1 ? 'synced just now' : 'synced ' + mins + 'm ago';
  }
  setInterval(updateSyncedLabel, 60000);

  function animateValue(el, target) {
    if (!el) return;
    var format = function (n) { return Number(n).toLocaleString('en-US'); };
    if (reducedMotion || !window.requestAnimationFrame) {
      el.textContent = format(target);
      return;
    }
    var from = parseInt(el.textContent.replace(/[^0-9]/g, ''), 10);
    if (!isFinite(from)) from = 0;
    var start = null;
    var duration = 620;
    function frame(now) {
      if (start === null) start = now;
      var p = Math.min((now - start) / duration, 1);
      var eased = 1 - Math.pow(1 - p, 3);
      el.textContent = format(Math.round(from + (target - from) * eased));
      if (p < 1) requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  function updateStats() {
    var all = state.all;
    var stars = 0;
    var forks = 0;
    var langs = {};
    all.forEach(function (repo) {
      stars += Number(repo.stargazers_count) || 0;
      forks += Number(repo.forks_count) || 0;
      if (repo.language) langs[repo.language] = true;
    });
    animateValue($('[data-stat="repos"]'), all.length);
    animateValue($('[data-stat="stars"]'), stars);
    animateValue($('[data-stat="forks"]'), forks);
    animateValue($('[data-stat="langs"]'), Object.keys(langs).length);
  }

  function updateLatest() {
    var repo = state.repos[0];
    var hero = $('#hero-latest-text');
    var heroDot = $('#hero-latest-dot');
    var fact = $('#fact-latest');
    if (!repo) {
      if (hero) hero.textContent = 'No repositories to show right now';
      if (featuredEl) featuredEl.className = '';
      return;
    }
    var name = esc(repo.name);
    if (hero) {
      hero.innerHTML = '<span>Last push</span> <a href="' + esc(safeUrl(repo)) + '" target="_blank" rel="noopener noreferrer">' + name + '</a> <span class="sep">·</span> <span>updated ' + esc(relTime(repo.pushed_at)) + '</span>';
    }
    if (heroDot) heroDot.className = 'dot dot-live';
    if (fact) {
      fact.innerHTML = name + ' ' + icon('i-arrow-up-right') + ' <span class="mono" style="margin-left:4px">' + esc(relTime(repo.pushed_at)) + '</span>';
      fact.href = safeUrl(repo);
    }
  }

  function chipsHtml(topics) {
    if (!topics.length) return '';
    return '<div class="chips">' + topics.slice(0, 4).map(function (topic) {
      return '<span class="chip">' + esc(cleanText(topic)) + '</span>';
    }).join('') + '</div>';
  }

  function pickFeatured(list) {
    if (!list.length) return null;
    var starred = list.slice().sort(function (a, b) {
      return (b.stargazers_count || 0) - (a.stargazers_count || 0);
    })[0];
    if (starred && starred.stargazers_count > 0) return { repo: starred, label: 'Most starred' };
    return { repo: list[0], label: 'Recently updated' };
  }

  function renderFeatured(pick) {
    if (!featuredEl) return;
    if (!pick) {
      featuredEl.hidden = true;
      featuredEl.innerHTML = '';
      return;
    }
    var repo = pick.repo;
    var description = cleanText(repo.description) || 'No description yet. Open the repository to read the README.';
    var topics = (Array.isArray(repo.topics) ? repo.topics : []).map(cleanText).filter(Boolean);
    featuredEl.className = 'featured';
    featuredEl.hidden = false;
    featuredEl.innerHTML =
      '<div class="featured-main">' +
        '<p class="featured-tag">' + pick.label + '</p>' +
        '<h3><a href="' + esc(safeUrl(repo)) + '" target="_blank" rel="noopener noreferrer">' + esc(repo.name) + icon('i-arrow-up-right') + '</a></h3>' +
        '<p class="featured-desc">' + esc(description) + '</p>' +
        chipsHtml(topics) +
      '</div>' +
      '<div class="featured-stats" role="group" aria-label="Repository numbers">' +
        '<div><span class="label">' + icon('i-star') + 'Stars</span><strong>' + (Number(repo.stargazers_count) || 0) + '</strong></div>' +
        '<div><span class="label">' + icon('i-git-fork') + 'Forks</span><strong>' + (Number(repo.forks_count) || 0) + '</strong></div>' +
        '<div><span class="label">Language</span><strong>' + esc(repo.language || '—') + '</strong></div>' +
        '<div><span class="label">Updated</span><strong>' + esc(relTime(repo.pushed_at)) + '</strong></div>' +
      '</div>';
  }

  function rowHtml(repo) {
    var description = cleanText(repo.description) || 'No description — open the repository for the README.';
    var stars = Number(repo.stargazers_count) || 0;
    return '<a class="repo-row" href="' + esc(safeUrl(repo)) + '" target="_blank" rel="noopener noreferrer">' +
      '<div class="repo-main">' +
        '<div class="repo-title"><span class="lang-dot" style="--lang:' + langColor(repo.language) + '"></span><span class="repo-name">' + esc(repo.name) + '</span></div>' +
        '<span class="repo-desc">' + esc(description) + '</span>' +
      '</div>' +
      '<div class="repo-meta">' +
        (stars > 0 ? '<span class="repo-stars">' + icon('i-star') + stars + '</span>' : '') +
        '<span>' + esc(relTime(repo.pushed_at)) + '</span>' +
        '<span class="repo-arrow">' + icon('i-arrow-up-right') + '</span>' +
      '</div>' +
    '</a>';
  }

  function renderWork() {
    if (!listEl) return;
    var filtered = state.repos.filter(function (repo) {
      return state.filter === 'all' || classify(repo).indexOf(state.filter) !== -1;
    });
    var pick = pickFeatured(filtered);
    renderFeatured(pick);
    var rest = filtered.filter(function (repo) { return !pick || repo !== pick.repo; });
    var shown = rest.slice(0, state.visible);

    if (!filtered.length) {
      listEl.innerHTML = '<p class="repo-empty">No repositories in this category yet.</p>';
    } else {
      listEl.innerHTML = shown.map(rowHtml).join('');
    }
    listEl.setAttribute('aria-busy', 'false');

    if (workCountEl) {
      workCountEl.textContent = filtered.length + (filtered.length === 1 ? ' project' : ' projects');
    }
    if (showMoreBtn) {
      var remaining = rest.length - shown.length;
      showMoreBtn.hidden = remaining <= 0;
      if (remaining > 0) {
        showMoreBtn.textContent = 'Show ' + Math.min(STEP, remaining) + ' more';
      }
    }
  }

  function renderSkeleton() {
    if (!listEl) return;
    if (featuredEl) {
      featuredEl.hidden = true;
      featuredEl.innerHTML = '';
    }
    var rows = '';
    for (var i = 0; i < 5; i++) {
      rows += '<div class="repo-row is-skeleton" aria-hidden="true">' +
        '<div class="repo-main"><span class="sk sk-title"></span><span class="sk sk-desc"></span></div>' +
        '<div class="repo-meta"><span class="sk sk-meta"></span></div>' +
      '</div>';
    }
    listEl.innerHTML = rows;
    listEl.setAttribute('aria-busy', 'true');
  }

  function renderError(message) {
    if (!listEl) return;
    if (featuredEl) {
      featuredEl.hidden = true;
      featuredEl.innerHTML = '';
    }
    listEl.innerHTML =
      '<div class="repo-error">' + icon('i-alert') +
        '<div><strong>Could not reach the GitHub API</strong><p>' + esc(message || 'A network or rate limit problem interrupted the sync.') + '</p></div>' +
        '<button class="btn btn-ghost" type="button" data-retry>Try again</button>' +
      '</div>';
    listEl.setAttribute('aria-busy', 'false');
  }

  function commitRepos(all, timestamp, source) {
    state.all = all;
    state.repos = all
      .filter(function (repo) { return HIDDEN_REPOS.indexOf(String(repo.name).toLowerCase()) === -1; })
      .sort(function (a, b) { return new Date(b.pushed_at || 0) - new Date(a.pushed_at || 0); });
    state.syncedAt = timestamp || Date.now();
    state.visible = STEP;
    setStatus('ok', (source === 'cache' ? 'Cached · ' : 'Live · ') + state.repos.length + ' projects');
    updateStats();
    updateLatest();
    updateSyncedLabel();
    renderWork();
  }

  function readCache() {
    try {
      var raw = sessionStorage.getItem(CACHE_KEY);
      if (!raw) return null;
      var data = JSON.parse(raw);
      if (!data || !Array.isArray(data.repos) || !data.repos.length) return null;
      if (Date.now() - data.ts > CACHE_TTL) return null;
      return data;
    } catch (err) {
      return null;
    }
  }

  function writeCache(all) {
    try {
      sessionStorage.setItem(CACHE_KEY, JSON.stringify({ ts: Date.now(), repos: all }));
    } catch (err) {}
  }

  function fetchRepos(force) {
    if (state.loading) return;

    if (!force) {
      var cached = readCache();
      if (cached) {
        commitRepos(cached.repos, cached.ts, 'cache');
        return;
      }
    }

    state.loading = true;
    setSyncing(true);
    setStatus('loading', 'Syncing GitHub…');
    renderSkeleton();

    fetch('https://api.github.com/users/' + GH_USER + '/repos?type=owner&sort=pushed&direction=desc&per_page=100', {
      headers: { Accept: 'application/vnd.github+json' },
      cache: force ? 'no-store' : 'default'
    })
      .then(function (response) {
        if (!response.ok) {
          throw new Error(response.status === 403 ? 'GitHub API rate limit reached. Try again in a little while.' : 'GitHub API returned status ' + response.status + '.');
        }
        return response.json();
      })
      .then(function (raw) {
        if (!Array.isArray(raw)) throw new Error('Unexpected response from GitHub.');
        var all = raw.filter(function (repo) { return !repo.fork && !repo.archived; });
        writeCache(all);
        commitRepos(all, Date.now(), 'live');
        if (force) showToast('Repositories refreshed');
      })
      .catch(function (err) {
        if (state.repos.length) {
          setStatus('error', 'Offline · showing last sync');
          showToast('Could not refresh GitHub data');
        } else {
          setStatus('error', 'GitHub unavailable');
          renderError(err && err.message ? err.message : '');
          if (force) showToast('Could not refresh GitHub data');
        }
      })
      .then(function () {
        state.loading = false;
        setSyncing(false);
      });
  }

  /* Filter tabs */
  $$('[data-filter]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      state.filter = btn.getAttribute('data-filter') || 'all';
      state.visible = STEP;
      $$('[data-filter]').forEach(function (other) {
        other.setAttribute('aria-pressed', String(other === btn));
      });
      renderWork();
    });
  });

  if (showMoreBtn) {
    showMoreBtn.addEventListener('click', function () {
      state.visible += STEP;
      renderWork();
    });
  }

  if (refreshBtn) {
    refreshBtn.addEventListener('click', function () {
      fetchRepos(true);
    });
  }

  if (listEl) {
    listEl.addEventListener('click', function (event) {
      var retry = event.target.closest('[data-retry]');
      if (retry) fetchRepos(true);
    });
  }

  /* ---------- Command palette ---------- */
  var overlay = $('[data-command-dialog]');
  var cmdInput = $('#cmd-input');
  var cmdList = $('#cmd-list');
  var lastFocus = null;
  var flatCommands = [];
  var selectedIndex = 0;

  function openExternal(url) {
    window.open(url, '_blank', 'noopener,noreferrer');
  }

  function goTo(hash) {
    closeCommand();
    var target = document.querySelector(hash);
    if (target) {
      target.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' });
      try { history.replaceState(null, '', hash); } catch (err) {}
    }
  }

  function buildCommands() {
    var dark = root.getAttribute('data-theme') === 'dark';
    return [
      {
        group: 'Navigate',
        items: [
          { label: 'About', hint: '01', icon: 'i-user', keywords: 'profile bio', run: function () { goTo('#about'); } },
          { label: 'Work', hint: '02', icon: 'i-github', keywords: 'projects repositories open source', run: function () { goTo('#projects'); } },
          { label: 'Journey', hint: '03', icon: 'i-clock', keywords: 'experience education timeline', run: function () { goTo('#experience'); } },
          { label: 'Photos', hint: '04', icon: 'i-map-pin', keywords: 'local noakhali images', run: function () { goTo('#local'); } },
          { label: 'Contact', hint: '05', icon: 'i-send', keywords: 'email telegram message', run: function () { goTo('#contact'); } }
        ]
      },
      {
        group: 'Actions',
        items: [
          { label: 'Copy handle', hint: '@johirxofficial', icon: 'i-copy', keywords: 'username telegram', run: function () { closeCommand(); copyText('@johirxofficial', 'Copied @johirxofficial'); } },
          { label: 'Copy email', hint: 'gmail', icon: 'i-mail', keywords: 'address mail contact', run: function () { closeCommand(); copyText('johirxofficial@gmail.com', 'Copied email address'); } },
          { label: dark ? 'Switch to light theme' : 'Switch to dark theme', hint: 'appearance', icon: dark ? 'i-sun' : 'i-moon', keywords: 'theme colour color dark light', run: function () { closeCommand(); setTheme(dark ? 'light' : 'dark'); } },
          { label: 'Refresh GitHub data', hint: 'live', icon: 'i-refresh', keywords: 'sync reload repositories', run: function () { closeCommand(); fetchRepos(true); } }
        ]
      },
      {
        group: 'Elsewhere',
        items: [
          { label: 'Telegram', hint: 't.me', icon: 'i-send', keywords: 'message chat', run: function () { closeCommand(); openExternal('https://t.me/johirxofficial'); } },
          { label: 'GitHub profile', hint: 'github.com', icon: 'i-github', keywords: 'code repositories', run: function () { closeCommand(); openExternal('https://github.com/johirxofficial'); } },
          { label: 'This site on GitHub Pages', hint: 'github.io', icon: 'i-arrow-up-right', keywords: 'official website domain', run: function () { closeCommand(); openExternal('https://johirxofficial.github.io'); } },
          { label: 'Back to top', hint: 'home', icon: 'i-arrow-up', keywords: 'start beginning', run: function () { goTo('#top'); } }
        ]
      }
    ];
  }

  function filteredCommands() {
    var query = (cmdInput ? cmdInput.value : '').trim().toLowerCase();
    var groups = buildCommands();
    return groups.map(function (group) {
      var items = group.items.filter(function (item) {
        if (!query) return true;
        return (item.label + ' ' + (item.keywords || '') + ' ' + group.group).toLowerCase().indexOf(query) !== -1;
      });
      return { group: group.group, items: items };
    }).filter(function (group) { return group.items.length; });
  }

  function renderCommands() {
    if (!cmdList) return;
    var groups = filteredCommands();
    flatCommands = [];
    var index = 0;
    var html = '';

    groups.forEach(function (group) {
      html += '<li class="cmd-group" role="presentation">' + esc(group.group) + '</li>';
      group.items.forEach(function (item) {
        var idx = index++;
        item.index = idx;
        flatCommands.push(item);
        html += '<li role="presentation"><button type="button" class="cmd-item" role="option" id="cmd-opt-' + idx + '" data-index="' + idx + '" aria-selected="' + (idx === selectedIndex) + '">' +
          icon(item.icon) + '<span>' + esc(item.label) + '</span>' +
          (item.hint ? '<span class="hint" aria-hidden="true">' + esc(item.hint) + '</span>' : '') +
        '</button></li>';
      });
    });

    if (!flatCommands.length) {
      html = '<li class="cmd-empty">Nothing matches that search.</li>';
    }
    selectedIndex = Math.max(0, Math.min(selectedIndex, flatCommands.length - 1));
    cmdList.innerHTML = html;
    if (flatCommands.length) {
      $$('.cmd-item', cmdList).forEach(function (el) {
        el.setAttribute('aria-selected', String(Number(el.getAttribute('data-index')) === selectedIndex));
      });
    }
    if (cmdInput) {
      if (flatCommands.length) cmdInput.setAttribute('aria-activedescendant', 'cmd-opt-' + selectedIndex);
      else cmdInput.removeAttribute('aria-activedescendant');
    }
  }

  function selectIndex(next) {
    if (!flatCommands.length) return;
    selectedIndex = (next + flatCommands.length) % flatCommands.length;
    $$('.cmd-item', cmdList).forEach(function (el) {
      el.setAttribute('aria-selected', String(Number(el.getAttribute('data-index')) === selectedIndex));
    });
    var active = flatCommands[selectedIndex];
    if (cmdInput && active) cmdInput.setAttribute('aria-activedescendant', 'cmd-opt-' + active.index);
    var node = $('#cmd-opt-' + selectedIndex);
    if (node && node.scrollIntoView) node.scrollIntoView({ block: 'nearest' });
  }

  function runCommand(index) {
    var item = flatCommands[index];
    if (item && typeof item.run === 'function') item.run();
  }

  function openCommand() {
    if (!overlay) return;
    lastFocus = document.activeElement;
    overlay.hidden = false;
    document.body.classList.add('no-scroll');
    if (cmdInput) cmdInput.value = '';
    selectedIndex = 0;
    renderCommands();
    window.requestAnimationFrame(function () {
      if (cmdInput) cmdInput.focus();
    });
  }

  function closeCommand() {
    if (!overlay || overlay.hidden) return;
    overlay.hidden = true;
    document.body.classList.remove('no-scroll');
    if (lastFocus && typeof lastFocus.focus === 'function') lastFocus.focus();
  }

  $$('[data-command-open]').forEach(function (btn) {
    btn.addEventListener('click', openCommand);
  });

  if (overlay) {
    overlay.addEventListener('click', function (event) {
      if (event.target === overlay) closeCommand();
    });
    overlay.addEventListener('keydown', function (event) {
      if (event.key !== 'Tab') return;
      var focusables = (cmdInput ? [cmdInput] : []).concat($$('.cmd-item', cmdList));
      if (!focusables.length) return;
      var first = focusables[0];
      var last = focusables[focusables.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    });
  }

  if (cmdInput) {
    cmdInput.addEventListener('input', function () {
      selectedIndex = 0;
      renderCommands();
    });

    cmdInput.addEventListener('keydown', function (event) {
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        selectIndex(selectedIndex + 1);
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        selectIndex(selectedIndex - 1);
      } else if (event.key === 'Enter') {
        event.preventDefault();
        runCommand(selectedIndex);
      } else if (event.key === 'Escape') {
        event.preventDefault();
        closeCommand();
      }
    });
  }

  if (cmdList) {
    cmdList.addEventListener('click', function (event) {
      var btn = event.target.closest('.cmd-item');
      if (btn) runCommand(Number(btn.getAttribute('data-index')));
    });
    cmdList.addEventListener('mousemove', function (event) {
      var btn = event.target.closest('.cmd-item');
      if (!btn) return;
      var idx = Number(btn.getAttribute('data-index'));
      if (idx !== selectedIndex) {
        selectedIndex = idx;
        $$('.cmd-item', cmdList).forEach(function (el) {
          el.setAttribute('aria-selected', String(Number(el.getAttribute('data-index')) === selectedIndex));
        });
      }
    });
  }

  document.addEventListener('keydown', function (event) {
    var target = event.target;
    var typing = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);
    if ((event.ctrlKey || event.metaKey) && String(event.key).toLowerCase() === 'k') {
      event.preventDefault();
      if (overlay && overlay.hidden) openCommand(); else closeCommand();
      return;
    }
    if (event.key === '/' && !typing && (!overlay || overlay.hidden)) {
      event.preventDefault();
      openCommand();
      return;
    }
    if (event.key === 'Escape') {
      if (overlay && !overlay.hidden) closeCommand();
      else closeMenu();
    }
  });

  /* ---------- Scroll spy ---------- */
  var navLinks = $$('[data-nav]');
  var spySections = navLinks.map(function (link) {
    var id = link.getAttribute('href');
    return id && id.charAt(0) === '#' ? document.querySelector(id) : null;
  }).filter(Boolean);

  if ('IntersectionObserver' in window && spySections.length) {
    var spy = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        navLinks.forEach(function (link) {
          if (link.getAttribute('href') !== '#' + entry.target.id) return;
          if (entry.isIntersecting) link.setAttribute('aria-current', 'location');
          else link.removeAttribute('aria-current');
        });
      });
    }, { rootMargin: '-42% 0px -52% 0px', threshold: 0 });
    spySections.forEach(function (section) { spy.observe(section); });
  }

  /* ---------- Reveal on scroll ---------- */
  var revealEls = $$('.reveal');
  if (!reducedMotion && 'IntersectionObserver' in window) {
    var revealObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-in');
          revealObserver.unobserve(entry.target);
        }
      });
    }, { threshold: 0.08, rootMargin: '0px 0px -30px 0px' });
    revealEls.forEach(function (el) { revealObserver.observe(el); });
  } else {
    revealEls.forEach(function (el) { el.classList.add('is-in'); });
  }

  /* ---------- Start ---------- */
  renderSkeleton();
  fetchRepos(false);
})();
