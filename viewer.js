(function () {
  const { REGIONS, getRegion, parseAppStoreInput } = window.ASRVRegions;

  const PROBE_REGIONS = ['us', 'cn', 'hk', 'tw', 'jp', 'kr', 'gb'];

  const regionSelect = document.getElementById('regionSelect');
  const quickChipsEl = document.getElementById('quickChips');
  const omniForm = document.getElementById('omniForm');
  const omniInput = document.getElementById('omniInput');
  const homeLink = document.getElementById('homeLink');
  const loadingState = document.getElementById('loadingState');
  const loadingText = document.getElementById('loadingText');
  const contentRoot = document.getElementById('contentRoot');
  const toastEl = document.getElementById('toast');

  // Lightbox elements
  const lightbox = document.getElementById('lightbox');
  const lbImg = document.getElementById('lbImg');
  const lbCounter = document.getElementById('lbCounter');
  const lbDownload = document.getElementById('lbDownload');
  const lbClose = document.getElementById('lbClose');
  const lbPrev = document.getElementById('lbPrev');
  const lbNext = document.getElementById('lbNext');

  let state = {
    country: 'us',
    id: null,
    artistId: null,
    bundleId: null,
    q: null,
    availability: {}, // { cc: { available: bool, price: str } }
    currentShots: [],
    lbIndex: 0
  };

  let activeProbeToken = 0;
  let toastTimer = null;

  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.hidden = true;
    }, 2000);
  }

  function copyText(text, label) {
    navigator.clipboard.writeText(text).then(
      () => showToast(`已复制${label}`),
      () => showToast('复制失败')
    );
  }

  function el(tag, attrs, children) {
    const node = document.createElement(tag);
    if (attrs) {
      for (const [k, v] of Object.entries(attrs)) {
        if (v === undefined || v === null) continue;
        if (k === 'class') node.className = v;
        else if (k === 'text') node.textContent = v;
        else if (k.startsWith('on') && typeof v === 'function') {
          node.addEventListener(k.slice(2).toLowerCase(), v);
        } else {
          node.setAttribute(k, String(v));
        }
      }
    }
    if (children) {
      const list = Array.isArray(children) ? children : [children];
      for (const c of list) {
        if (c === null || c === undefined) continue;
        node.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
      }
    }
    return node;
  }

  function setLoading(show, text) {
    loadingState.hidden = !show;
    if (text) loadingText.textContent = text;
    if (show) contentRoot.innerHTML = '';
  }

  function formatBytes(bytes) {
    const n = Number(bytes);
    if (!n || Number.isNaN(n)) return '—';
    const mb = n / (1024 * 1024);
    if (mb >= 1024) return `${(mb / 1024).toFixed(2)} GB`;
    return `${mb.toFixed(1)} MB`;
  }

  function formatDate(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function formatRelative(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    const diffDays = Math.max(0, Math.floor((Date.now() - d.getTime()) / 86400000));
    if (diffDays === 0) return '今天';
    if (diffDays < 30) return `${diffDays} 天前`;
    if (diffDays < 365) return `${Math.floor(diffDays / 30)} 个月前`;
    return `${(diffDays / 365).toFixed(1)} 年前`;
  }

  function upgradeScreenshotUrl(url) {
    if (!url) return url;
    // Upgrade low-res thumbnails like 320x480bb.jpg or 392x696bb.jpg to sharp 600w
    const idx = url.lastIndexOf('/');
    if (idx === -1) return url;
    return url.slice(0, idx + 1) + '600x0w.jpg';
  }

  function starsText(rating) {
    const n = Math.round(Number(rating) || 0);
    return '★'.repeat(Math.max(0, Math.min(5, n))) + '☆'.repeat(Math.max(0, 5 - Math.min(5, n)));
  }

  function populateRegionSelect(currentCode) {
    regionSelect.innerHTML = '';
    const hasCurrent = REGIONS.some((r) => r.code === currentCode);
    const list = hasCurrent ? REGIONS : [getRegion(currentCode), ...REGIONS];
    for (const r of list) {
      const opt = el('option', {
        value: r.code,
        text: `${r.flag} ${r.name} (${r.code.toUpperCase()})`
      });
      if (r.code === currentCode) opt.selected = true;
      regionSelect.appendChild(opt);
    }
  }

  function renderQuickChips() {
    quickChipsEl.innerHTML = '';
    const quickList = REGIONS.filter((r) => r.quick);
    // If current region isn't in quick list, prepend it
    const activeInQuick = quickList.some((r) => r.code === state.country);
    const chips = activeInQuick ? quickList : [getRegion(state.country), ...quickList];

    for (const r of chips) {
      const availInfo = state.availability[r.code];
      const classes = ['chip'];
      if (r.code === state.country) classes.push('active');
      if (availInfo && availInfo.available === false) classes.push('unavailable');

      const children = [];
      if (availInfo) {
        children.push(el('span', { class: 'avail-dot' }));
      }
      children.push(`${r.flag} ${r.code.toUpperCase()}`);
      if (availInfo && availInfo.available && availInfo.price && availInfo.price !== 'Free') {
        children.push(` · ${availInfo.price}`);
      }

      const btn = el(
        'button',
        {
          type: 'button',
          class: classes.join(' '),
          title: availInfo
            ? availInfo.available
              ? `${r.name}已上架 (${availInfo.price || 'Free'})`
              : `${r.name}未上架`
            : `切换到 ${r.name}`,
          onClick: () => switchRegion(r.code)
        },
        children
      );
      quickChipsEl.appendChild(btn);
    }
  }

  function buildViewerUrl(nextState) {
    const p = new URLSearchParams();
    p.set('country', nextState.country || 'us');
    if (nextState.id) p.set('id', nextState.id);
    else if (nextState.artistId) p.set('artistId', nextState.artistId);
    else if (nextState.bundleId) p.set('bundleId', nextState.bundleId);
    else if (nextState.q) p.set('q', nextState.q);
    return `${window.location.pathname}?${p.toString()}`;
  }

  function navigateTo(nextState, replace) {
    const prevId = state.id;
    state = {
      ...state,
      id: null,
      artistId: null,
      bundleId: null,
      q: null,
      ...nextState
    };
    if (state.id !== prevId) {
      state.availability = {};
    }
    const url = buildViewerUrl(state);
    if (replace) history.replaceState(null, '', url);
    else history.pushState(null, '', url);
    loadCurrentState();
  }

  function switchRegion(code) {
    const nextCode = (code || 'us').toLowerCase();
    if (nextCode === state.country && (state.id || state.artistId || state.q)) return;
    navigateTo({
      country: nextCode,
      id: state.id,
      artistId: state.artistId,
      bundleId: state.bundleId,
      q: state.q
    });
  }

  async function fetchJson(url) {
    const res = await fetch(url, { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  }

  async function lookupApp(id, country) {
    const data = await fetchJson(
      `https://itunes.apple.com/lookup?id=${encodeURIComponent(id)}&country=${encodeURIComponent(country)}`
    );
    return (data.results || []).find((r) => r.wrapperType === 'software' || r.kind === 'software') || data.results?.[0] || null;
  }

  async function lookupBundle(bundleId, country) {
    const data = await fetchJson(
      `https://itunes.apple.com/lookup?bundleId=${encodeURIComponent(bundleId)}&country=${encodeURIComponent(country)}`
    );
    return data.results?.[0] || null;
  }

  async function lookupDeveloper(artistId, country) {
    const data = await fetchJson(
      `https://itunes.apple.com/lookup?id=${encodeURIComponent(artistId)}&entity=software&country=${encodeURIComponent(country)}&limit=50`
    );
    const results = data.results || [];
    const artist = results.find((r) => r.wrapperType === 'artist') || null;
    const apps = results.filter((r) => r.wrapperType === 'software');
    return { artist, apps };
  }

  async function searchApps(term, country) {
    const data = await fetchJson(
      `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&country=${encodeURIComponent(country)}&entity=software&limit=24`
    );
    return data.results || [];
  }

  async function fetchReviews(id, country) {
    try {
      const data = await fetchJson(
        `https://itunes.apple.com/${encodeURIComponent(country)}/rss/customerreviews/id=${encodeURIComponent(id)}/sortBy=mostRecent/json`
      );
      const raw = data?.feed?.entry;
      if (!raw) return [];
      const arr = Array.isArray(raw) ? raw : [raw];
      return arr
        .filter((e) => e['im:rating'] && e.content)
        .map((e) => ({
          rating: Number(e['im:rating'].label) || 0,
          title: e.title?.label || '',
          body: e.content?.label || '',
          author: e.author?.name?.label || '匿名用户',
          version: e['im:version']?.label || '',
          updated: e.updated?.label || ''
        }));
    } catch (_) {
      return [];
    }
  }

  async function probeAvailability(id, currentCountry, currentApp) {
    const token = ++activeProbeToken;
    const avail = { ...state.availability };
    if (currentCountry) {
      avail[currentCountry] = {
        available: Boolean(currentApp),
        price: currentApp?.formattedPrice || ''
      };
    }
    state.availability = avail;
    renderQuickChips();

    const targets = PROBE_REGIONS.filter((c) => c !== currentCountry && !avail[c]);
    const results = await Promise.all(
      targets.map(async (cc) => {
        try {
          const app = await lookupApp(id, cc);
          return [cc, { available: Boolean(app), price: app?.formattedPrice || '' }];
        } catch (_) {
          return [cc, { available: false, price: '' }];
        }
      })
    );

    if (token !== activeProbeToken) return null;
    for (const [cc, info] of results) {
      state.availability[cc] = info;
    }
    renderQuickChips();
    return state.availability;
  }

  // Lightbox controls
  function openLightbox(urls, index) {
    state.currentShots = urls;
    state.lbIndex = index;
    updateLightbox();
    lightbox.hidden = false;
  }

  function updateLightbox() {
    const url = state.currentShots[state.lbIndex];
    if (!url) return;
    lbImg.src = url;
    lbCounter.textContent = `${state.lbIndex + 1} / ${state.currentShots.length}`;
    lbDownload.href = url;
  }

  function closeLightbox() {
    lightbox.hidden = true;
    lbImg.src = '';
  }

  lbClose.addEventListener('click', closeLightbox);
  lbPrev.addEventListener('click', () => {
    if (!state.currentShots.length) return;
    state.lbIndex = (state.lbIndex - 1 + state.currentShots.length) % state.currentShots.length;
    updateLightbox();
  });
  lbNext.addEventListener('click', () => {
    if (!state.currentShots.length) return;
    state.lbIndex = (state.lbIndex + 1) % state.currentShots.length;
    updateLightbox();
  });
  lightbox.addEventListener('click', (e) => {
    if (e.target === lightbox) closeLightbox();
  });
  document.addEventListener('keydown', (e) => {
    if (lightbox.hidden) return;
    if (e.key === 'Escape') closeLightbox();
    else if (e.key === 'ArrowLeft') lbPrev.click();
    else if (e.key === 'ArrowRight') lbNext.click();
  });

  function renderHome() {
    const r = getRegion(state.country);
    document.title = `App Store 跨区直达 · ${r.name}`;
    contentRoot.innerHTML = '';

    const samples = [
      { label: '🇺🇸 Photogenik (id6779983641)', country: 'us', id: '6779983641' },
      { label: '🇺🇸 ChatGPT (id6448311069)', country: 'us', id: '6448311069' },
      { label: '🇯🇵 日区搜索「カメラ」', country: 'jp', q: 'カメラ' },
      { label: '🇭🇰 港区搜索「AI」', country: 'hk', q: 'AI' }
    ];

    const card = el('div', { class: 'card home-card' }, [
      el('div', { class: 'notice-emoji', text: '🌍' }),
      el('div', { class: 'notice-title', text: 'App Store 跨区直达已就绪' }),
      el('p', {
        class: 'notice-desc',
        text: '以后在浏览器里点击任何 apps.apple.com 链接，都会自动保留原链接的国家/地区，不再被苹果强制跳回中国区。你也可以直接在上方输入框粘贴链接、App ID 或关键词跨区查看。'
      }),
      el(
        'div',
        { class: 'home-samples' },
        samples.map((s) =>
          el('button', {
            type: 'button',
            class: 'btn',
            text: s.label,
            onClick: () =>
              navigateTo(s.id ? { country: s.country, id: s.id } : { country: s.country, q: s.q })
          })
        )
      )
    ]);

    contentRoot.appendChild(card);
  }

  function renderAppNotFound(id, country, availMap) {
    const r = getRegion(country);
    document.title = `未在 ${r.name} 上架 · id${id}`;
    contentRoot.innerHTML = '';

    const availableRegions = Object.entries(availMap || {})
      .filter(([, info]) => info.available)
      .map(([cc, info]) => ({ ...getRegion(cc), price: info.price }));

    const regionButtons = el('div', { class: 'avail-grid' });
    if (availableRegions.length > 0) {
      for (const reg of availableRegions) {
        regionButtons.appendChild(
          el('button', {
            type: 'button',
            class: 'btn primary',
            text: `${reg.flag} 切换到 ${reg.name} (${reg.code.toUpperCase()})${reg.price ? ` · ${reg.price}` : ''}`,
            onClick: () => switchRegion(reg.code)
          })
        );
      }
    } else {
      regionButtons.appendChild(
        el('span', { class: 'muted', text: '正在检测其他热门地区上架状态，或可在右上角切换任意地区尝试…' })
      );
    }

    const card = el('div', { class: 'card notice-card' }, [
      el('div', { class: 'notice-emoji', text: '🚫' }),
      el('div', { class: 'notice-title', text: `该 App (id${id}) 未在 ${r.flag} ${r.name} (${r.code.toUpperCase()}) 上架` }),
      el('p', {
        class: 'notice-desc',
        text: availableRegions.length
          ? '已自动检测到该 App 在以下国家/地区可用，点击即可直接切换查看：'
          : '该 App 可能仅在特定小众区上架，或已下架。你可以在顶部下拉框自由切换任意地区。'
      }),
      regionButtons,
      el('div', { style: 'margin-top: 18px;' }, [
        el('a', {
          class: 'btn',
          href: `https://apps.apple.com/${encodeURIComponent(country)}/app/id${encodeURIComponent(id)}?__bypass_region_viewer=1`,
          target: '_blank',
          rel: 'noopener',
          text: '仍要打开苹果原网页 ↗'
        })
      ])
    ]);

    contentRoot.appendChild(card);
  }

  function renderAppDetail(app, country, reviews) {
    const r = getRegion(country);
    document.title = `${app.trackName} — ${r.flag} ${r.name} App Store`;
    contentRoot.innerHTML = '';

    const originalRegionUrl = `https://apps.apple.com/${country}/app/id${app.trackId}`;
    const bypassUrl = `${originalRegionUrl}?__bypass_region_viewer=1`;

    // 1. Hero Card
    const iconUrl = app.artworkUrl512 || app.artworkUrl100 || app.artworkUrl60;
    const ratingVal = app.averageUserRating ? Number(app.averageUserRating).toFixed(2) : '暂无';
    const ratingCnt = app.userRatingCount ? Number(app.userRatingCount).toLocaleString() : '0';

    const heroCard = el('section', { class: 'card' }, [
      el('div', { class: 'hero' }, [
        el('img', { class: 'app-icon', src: iconUrl, alt: app.trackName }),
        el('div', { class: 'hero-main' }, [
          el('div', { class: 'hero-badges' }, [
            el('span', { class: 'badge region', text: `${r.flag} ${r.name} (${r.code.toUpperCase()})` }),
            el('span', { class: 'badge price', text: app.formattedPrice || (app.price === 0 ? 'Free' : `${app.currency} ${app.price}`) }),
            app.primaryGenreName ? el('span', { class: 'badge', text: app.primaryGenreName }) : null,
            app.contentAdvisoryRating ? el('span', { class: 'badge', text: app.contentAdvisoryRating }) : null
          ]),
          el('h1', { class: 'app-title', text: app.trackName }),
          el('div', {
            class: 'app-dev',
            text: `${app.artistName || app.sellerName || '未知开发者'} ›`,
            title: '查看该开发者在此地区的全部应用',
            onClick: () => {
              if (app.artistId) {
                navigateTo({ country, artistId: String(app.artistId) });
              }
            }
          }),
          el('div', { class: 'hero-actions' }, [
            el('button', {
              type: 'button',
              class: 'btn primary',
              text: `复制 ${r.code.toUpperCase()} 地区链接`,
              onClick: () => copyText(originalRegionUrl, `${r.code.toUpperCase()} 链接`)
            }),
            el('button', {
              type: 'button',
              class: 'btn',
              text: `复制 App ID (${app.trackId})`,
              onClick: () => copyText(String(app.trackId), ' App ID')
            }),
            app.bundleId
              ? el('button', {
                  type: 'button',
                  class: 'btn',
                  text: '复制 Bundle ID',
                  onClick: () => copyText(app.bundleId, ' Bundle ID')
                })
              : null,
            el('a', {
              class: 'btn',
              href: bypassUrl,
              target: '_blank',
              rel: 'noopener',
              text: '打开苹果原网页 ↗'
            })
          ])
        ])
      ]),
      el('div', { class: 'metrics' }, [
        el('div', { class: 'metric' }, [
          el('span', { class: 'metric-label', text: '评分' }),
          el('span', { class: 'metric-val', text: app.averageUserRating ? `${ratingVal} ★` : '暂无' }),
          el('span', { class: 'metric-sub', text: `${ratingCnt} 个评分` })
        ]),
        el('div', { class: 'metric' }, [
          el('span', { class: 'metric-label', text: '最新版本' }),
          el('span', { class: 'metric-val', text: app.version ? `v${app.version}` : '—' }),
          el('span', { class: 'metric-sub', text: `${formatDate(app.currentVersionReleaseDate)} (${formatRelative(app.currentVersionReleaseDate)})` })
        ]),
        el('div', { class: 'metric' }, [
          el('span', { class: 'metric-label', text: '安装包大小' }),
          el('span', { class: 'metric-val', text: formatBytes(app.fileSizeBytes) }),
          el('span', { class: 'metric-sub', text: app.minimumOsVersion ? `需 iOS ${app.minimumOsVersion}+` : '' })
        ]),
        el('div', { class: 'metric' }, [
          el('span', { class: 'metric-label', text: '支持语言' }),
          el('span', { class: 'metric-val', text: `${(app.languageCodesISO2A || []).length || '—'} 种` }),
          el('span', {
            class: 'metric-sub',
            text: (app.languageCodesISO2A || []).slice(0, 6).join(', ')
          })
        ]),
        el('div', { class: 'metric' }, [
          el('span', { class: 'metric-label', text: '首发日期' }),
          el('span', { class: 'metric-val', text: formatDate(app.releaseDate) }),
          el('span', { class: 'metric-sub', text: formatRelative(app.releaseDate) })
        ])
      ])
    ]);
    contentRoot.appendChild(heroCard);

    // 2. Screenshots Card
    const iphoneShots = app.screenshotUrls || [];
    const ipadShots = app.ipadScreenshotUrls || [];
    if (iphoneShots.length || ipadShots.length) {
      let currentDevice = iphoneShots.length ? 'iphone' : 'ipad';
      const track = el('div', { class: 'shots-track' });

      function drawShots() {
        track.innerHTML = '';
        const list = currentDevice === 'iphone' ? iphoneShots : ipadShots;
        const hiList = list.map(upgradeScreenshotUrl);
        list.forEach((rawUrl, idx) => {
          const hiUrl = hiList[idx];
          const img = el('img', { src: hiUrl, alt: `Screenshot ${idx + 1}`, loading: 'lazy' });
          img.addEventListener('error', () => {
            if (img.src !== rawUrl) img.src = rawUrl;
          });
          const item = el(
            'div',
            {
              class: `shot-item${currentDevice === 'ipad' ? ' ipad' : ''}`,
              onClick: () => openLightbox(hiList, idx)
            },
            img
          );
          track.appendChild(item);
        });
      }

      const tabs = [];
      if (iphoneShots.length && ipadShots.length) {
        const ipBtn = el('button', {
          type: 'button',
          class: 'device-tab active',
          text: `iPhone (${iphoneShots.length})`,
          onClick: () => {
            currentDevice = 'iphone';
            ipBtn.classList.add('active');
            padBtn.classList.remove('active');
            drawShots();
          }
        });
        const padBtn = el('button', {
          type: 'button',
          class: 'device-tab',
          text: `iPad (${ipadShots.length})`,
          onClick: () => {
            currentDevice = 'ipad';
            padBtn.classList.add('active');
            ipBtn.classList.remove('active');
            drawShots();
          }
        });
        tabs.push(el('div', { class: 'device-tabs' }, [ipBtn, padBtn]));
      }

      drawShots();
      contentRoot.appendChild(
        el('section', { class: 'card' }, [
          el('div', { class: 'section-head' }, [
            el('h2', { class: 'section-title', text: `应用截图（点击查看大图）` }),
            ...tabs
          ]),
          track
        ])
      );
    }

    // 3. What's New
    if (app.releaseNotes) {
      contentRoot.appendChild(
        el('section', { class: 'card' }, [
          el('div', { class: 'section-head' }, [
            el('h2', { class: 'section-title', text: '新功能 / 更新日志' }),
            el('span', { class: 'whats-new-meta', text: `版本 ${app.version || '—'} · ${formatDate(app.currentVersionReleaseDate)}` })
          ]),
          el('div', { class: 'text-block', text: app.releaseNotes })
        ])
      );
    }

    // 4. Description
    if (app.description) {
      const descEl = el('div', { class: 'text-block clamped', text: app.description });
      const toggleBtn = el('button', {
        type: 'button',
        class: 'expand-btn',
        text: '展开全部简介',
        onClick: () => {
          const isClamped = descEl.classList.toggle('clamped');
          toggleBtn.textContent = isClamped ? '展开全部简介' : '收起简介';
        }
      });
      contentRoot.appendChild(
        el('section', { class: 'card' }, [
          el('div', { class: 'section-head' }, [el('h2', { class: 'section-title', text: '应用介绍' })]),
          descEl,
          toggleBtn
        ])
      );
    }

    // 5. Reviews (Live RSS for selected region)
    const reviewsCard = el('section', { class: 'card' });
    let activeFilter = 'all';
    const reviewGrid = el('div', { class: 'review-grid' });

    function drawReviews() {
      reviewGrid.innerHTML = '';
      const filtered = reviews.filter((rev) => {
        if (activeFilter === 'good') return rev.rating >= 4;
        if (activeFilter === 'bad') return rev.rating <= 3;
        return true;
      });
      if (!filtered.length) {
        reviewGrid.appendChild(
          el('div', { class: 'muted', text: reviews.length ? '当前筛选条件下暂无评论。' : `${r.name}暂无公开文字评论。` })
        );
        return;
      }
      for (const rev of filtered.slice(0, 18)) {
        reviewGrid.appendChild(
          el('article', { class: 'review-card' }, [
            el('div', { class: 'review-top' }, [
              el('span', { class: 'review-stars', text: starsText(rev.rating) }),
              el('span', { class: 'review-date', text: formatDate(rev.updated) })
            ]),
            rev.title ? el('div', { class: 'review-title', text: rev.title }) : null,
            el('div', { class: 'review-body', text: rev.body }),
            el('div', { class: 'review-meta', text: `${rev.author}${rev.version ? ` · v${rev.version}` : ''}` })
          ])
        );
      }
    }

    const filterBtns = [
      { key: 'all', label: `全部 (${reviews.length})` },
      { key: 'good', label: `好评 4-5★ (${reviews.filter((x) => x.rating >= 4).length})` },
      { key: 'bad', label: `中差评 1-3★ (${reviews.filter((x) => x.rating <= 3).length})` }
    ].map((f) => {
      const b = el('button', {
        type: 'button',
        class: `chip${f.key === 'all' ? ' active' : ''}`,
        text: f.label,
        onClick: () => {
          activeFilter = f.key;
          filterBtns.forEach((btn) => btn.classList.remove('active'));
          b.classList.add('active');
          drawReviews();
        }
      });
      return b;
    });

    drawReviews();
    reviewsCard.appendChild(
      el('div', { class: 'section-head' }, [
        el('h2', { class: 'section-title', text: `${r.flag} ${r.name}最新评论` }),
        el('div', { class: 'review-filters' }, filterBtns)
      ])
    );
    reviewsCard.appendChild(reviewGrid);
    contentRoot.appendChild(reviewsCard);

    // 6. Info Grid
    const infoPairs = [
      ['开发商 (Seller)', app.sellerName || app.artistName || '—'],
      ['Bundle ID', app.bundleId || '—'],
      ['App ID', String(app.trackId)],
      ['分类', (app.genres || [app.primaryGenreName]).filter(Boolean).join(' · ') || '—'],
      ['价格 / 币种', `${app.formattedPrice || app.price} (${app.currency || '—'})`],
      ['年龄分级', app.contentAdvisoryRating || '—'],
      ['最低系统要求', app.minimumOsVersion ? `iOS ${app.minimumOsVersion}` : '—'],
      ['支持语言', (app.languageCodesISO2A || []).join(', ') || '—'],
      ['内容提示', (app.advisories || []).join('；') || '无'],
      ['官网 / 支持页', app.sellerUrl || '—']
    ];

    contentRoot.appendChild(
      el('section', { class: 'card' }, [
        el('div', { class: 'section-head' }, [el('h2', { class: 'section-title', text: '详细信息' })]),
        el(
          'div',
          { class: 'info-grid' },
          infoPairs.map(([k, v]) =>
            el('div', { class: 'info-item' }, [
              el('div', { class: 'info-k', text: k }),
              k === '官网 / 支持页' && /^https?:\/\//.test(v)
                ? el('a', { class: 'info-v', href: v, target: '_blank', rel: 'noopener', text: v })
                : el('div', { class: 'info-v', text: v })
            ])
          )
        )
      ])
    );
  }

  function renderAppList(title, subtitle, apps, country) {
    const r = getRegion(country);
    document.title = `${title} — ${r.flag} ${r.name} App Store`;
    contentRoot.innerHTML = '';

    const head = el('section', { class: 'card' }, [
      el('div', { class: 'section-head', style: 'margin-bottom: 6px;' }, [
        el('h1', { class: 'section-title', text: title }),
        el('span', { class: 'badge region', text: `${r.flag} ${r.name} (${r.code.toUpperCase()})` })
      ]),
      el('div', { class: 'muted', text: subtitle })
    ]);
    contentRoot.appendChild(head);

    if (!apps.length) {
      contentRoot.appendChild(
        el('section', { class: 'card notice-card' }, [
          el('div', { class: 'notice-emoji', text: '🔍' }),
          el('div', { class: 'notice-title', text: `在 ${r.flag} ${r.name} 没有找到相关应用` }),
          el('p', { class: 'notice-desc', text: '试试在顶部切换到其他国家/地区，或更换搜索关键词。' })
        ])
      );
      return;
    }

    const grid = el('div', { class: 'app-grid' });
    for (const app of apps) {
      const card = el(
        'button',
        {
          type: 'button',
          class: 'app-card',
          onClick: () => navigateTo({ country, id: String(app.trackId) })
        },
        [
          el('img', { src: app.artworkUrl100 || app.artworkUrl60, alt: app.trackName, loading: 'lazy' }),
          el('div', { class: 'app-card-info' }, [
            el('div', { class: 'app-card-name', text: app.trackName }),
            el('div', { class: 'app-card-dev', text: app.artistName || '' }),
            el('div', { class: 'app-card-meta' }, [
              el('span', { text: app.formattedPrice || 'Free' }),
              app.averageUserRating
                ? el('span', { text: `· ★ ${Number(app.averageUserRating).toFixed(1)} (${(app.userRatingCount || 0).toLocaleString()})` })
                : null,
              app.primaryGenreName ? el('span', { text: `· ${app.primaryGenreName}` }) : null
            ])
          ])
        ]
      );
      grid.appendChild(card);
    }
    contentRoot.appendChild(grid);
  }

  async function loadCurrentState() {
    populateRegionSelect(state.country);
    renderQuickChips();

    if (state.id) {
      omniInput.value = `https://apps.apple.com/${state.country}/app/id${state.id}`;
      const r = getRegion(state.country);
      setLoading(true, `正在拉取 ${r.flag} ${r.name} (${r.code.toUpperCase()}) 商店数据…`);
      try {
        const [app, reviews] = await Promise.all([
          lookupApp(state.id, state.country),
          fetchReviews(state.id, state.country)
        ]);
        setLoading(false);

        if (app) {
          renderAppDetail(app, state.country, reviews);
          probeAvailability(state.id, state.country, app);
        } else {
          // Not in current region: render immediately then fill available regions
          renderAppNotFound(state.id, state.country, state.availability);
          const avail = await probeAvailability(state.id, state.country, null);
          if (avail && state.id) {
            renderAppNotFound(state.id, state.country, avail);
          }
        }
      } catch (err) {
        setLoading(false);
        contentRoot.innerHTML = '';
        contentRoot.appendChild(
          el('div', { class: 'card notice-card' }, [
            el('div', { class: 'notice-emoji', text: '⚠️' }),
            el('div', { class: 'notice-title', text: '拉取 Apple 数据失败' }),
            el('p', { class: 'notice-desc', text: String(err.message || err) })
          ])
        );
      }
      return;
    }

    if (state.bundleId) {
      omniInput.value = state.bundleId;
      setLoading(true, `正在查询 Bundle ID: ${state.bundleId}…`);
      try {
        const app = await lookupBundle(state.bundleId, state.country);
        setLoading(false);
        if (app && app.trackId) {
          navigateTo({ country: state.country, id: String(app.trackId) }, true);
        } else {
          renderAppList(`Bundle ID: ${state.bundleId}`, '当前地区未找到该 Bundle ID，可切换地区再试。', [], state.country);
        }
      } catch (err) {
        setLoading(false);
        showToast('查询失败：' + err.message);
      }
      return;
    }

    if (state.artistId) {
      omniInput.value = `https://apps.apple.com/${state.country}/developer/id${state.artistId}`;
      setLoading(true, '正在加载开发者应用列表…');
      try {
        const { artist, apps } = await lookupDeveloper(state.artistId, state.country);
        setLoading(false);
        renderAppList(
          artist?.artistName || `开发者 id${state.artistId}`,
          `共找到 ${apps.length} 款上架应用`,
          apps,
          state.country
        );
      } catch (err) {
        setLoading(false);
        showToast('加载开发者失败：' + err.message);
      }
      return;
    }

    if (state.q) {
      omniInput.value = state.q;
      const r = getRegion(state.country);
      setLoading(true, `正在 ${r.flag} ${r.name} 搜索「${state.q}」…`);
      try {
        const apps = await searchApps(state.q, state.country);
        setLoading(false);
        renderAppList(`搜索「${state.q}」`, `找到 ${apps.length} 个结果`, apps, state.country);
      } catch (err) {
        setLoading(false);
        showToast('搜索失败：' + err.message);
      }
      return;
    }

    omniInput.value = '';
    setLoading(false);
    renderHome();
  }

  // Event handlers
  regionSelect.addEventListener('change', () => {
    switchRegion(regionSelect.value);
  });

  omniForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const raw = omniInput.value.trim();
    if (!raw) {
      navigateTo({ country: state.country });
      return;
    }
    const parsed = parseAppStoreInput(raw);
    const targetCountry = parsed.country || state.country;
    if (parsed.type === 'app') {
      navigateTo({ country: targetCountry, id: parsed.id });
    } else if (parsed.type === 'developer') {
      navigateTo({ country: targetCountry, artistId: parsed.artistId });
    } else if (parsed.type === 'bundle') {
      navigateTo({ country: targetCountry, bundleId: parsed.bundleId });
    } else {
      navigateTo({ country: targetCountry, q: parsed.term });
    }
  });

  homeLink.addEventListener('click', (e) => {
    e.preventDefault();
    navigateTo({ country: state.country });
  });

  window.addEventListener('popstate', () => {
    initFromUrl();
  });

  async function initFromUrl() {
    const p = new URLSearchParams(window.location.search);
    let country = (p.get('country') || '').toLowerCase();

    if (!country || country === 'auto') {
      let fallback = 'us';
      try {
        if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
          const s = await chrome.storage.local.get({ defaultCountry: 'us' });
          fallback = (s.defaultCountry || 'us').toLowerCase();
        }
      } catch (_) {}
      country = fallback;
    }

    state = {
      ...state,
      country,
      id: p.get('id') || null,
      artistId: p.get('artistId') || null,
      bundleId: p.get('bundleId') || null,
      q: p.get('q') || null,
      availability: {}
    };
    await loadCurrentState();
  }

  initFromUrl();
})();
