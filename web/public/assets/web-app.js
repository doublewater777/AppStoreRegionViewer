(function () {
  const { REGIONS, COMPARE_REGION_CODES, FALLBACK_FX_USD, getRegion, parseAppStoreInput } = window.ASRVRegions;

  const FX_STORAGE_KEY = 'asrv_web_fx_v1';
  const FX_TTL_MS = 12 * 60 * 60 * 1000;

  const regionSelect = document.getElementById('regionSelect');
  const quickChipsEl = document.getElementById('quickChips');
  const omniForm = document.getElementById('omniForm');
  const omniInput = document.getElementById('omniInput');
  const homeLink = document.getElementById('homeLink');
  const loadingState = document.getElementById('loadingState');
  const loadingText = document.getElementById('loadingText');
  const contentRoot = document.getElementById('contentRoot');
  const toastEl = document.getElementById('toast');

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
    availability: {},
    displayCurrency: 'CNY',
    fxRates: { ...FALLBACK_FX_USD },
    fxLive: false,
    currentShots: [],
    lbIndex: 0
  };

  let activeCompareToken = 0;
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
    const idx = url.lastIndexOf('/');
    if (idx === -1) return url;
    return url.slice(0, idx + 1) + '600x0w.jpg';
  }

  function starsText(rating) {
    const n = Math.round(Number(rating) || 0);
    return '★'.repeat(Math.max(0, Math.min(5, n))) + '☆'.repeat(Math.max(0, 5 - Math.min(5, n)));
  }

  async function loadFxRates() {
    try {
      const raw = localStorage.getItem(FX_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed?.rates && Date.now() - parsed.ts < FX_TTL_MS) {
          state.fxRates = { ...FALLBACK_FX_USD, ...parsed.rates };
          state.fxLive = true;
          return;
        }
      }
      const res = await fetch('https://open.er-api.com/v6/latest/USD');
      if (res.ok) {
        const data = await res.json();
        if (data?.result === 'success' && data.rates) {
          state.fxRates = { ...FALLBACK_FX_USD, ...data.rates };
          state.fxLive = true;
          try {
            localStorage.setItem(FX_STORAGE_KEY, JSON.stringify({ ts: Date.now(), rates: data.rates }));
          } catch (_) {}
        }
      }
    } catch (_) {}
  }

  function convertCurrency(amount, fromCurrency, toCurrency) {
    if (amount === null || amount === undefined || Number.isNaN(Number(amount))) return null;
    const num = Number(amount);
    if (num === 0) return 0;
    const fromRate = state.fxRates[fromCurrency] || FALLBACK_FX_USD[fromCurrency];
    const toRate = state.fxRates[toCurrency] || FALLBACK_FX_USD[toCurrency];
    if (!fromRate || !toRate) return null;
    return (num / fromRate) * toRate;
  }

  function formatConverted(amount, fromCurrency, targetCurrency) {
    const val = convertCurrency(amount, fromCurrency, targetCurrency);
    if (val === null) return '—';
    if (val === 0) return targetCurrency === 'CNY' ? '免费' : 'Free';
    const sym = targetCurrency === 'CNY' ? '¥' : '$';
    return `${sym}${val.toFixed(val >= 100 ? 0 : 2)}`;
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
    const activeInQuick = quickList.some((r) => r.code === state.country);
    const chips = activeInQuick ? quickList : [getRegion(state.country), ...quickList];

    for (const r of chips) {
      const availInfo = state.availability[r.code];
      const classes = ['chip'];
      if (r.code === state.country) classes.push('active');
      if (availInfo && availInfo.available === false) classes.push('unavailable');

      const children = [];
      if (availInfo) children.push(el('span', { class: 'avail-dot' }));
      children.push(`${r.flag} ${r.code.toUpperCase()}`);
      if (availInfo && availInfo.available && availInfo.price && availInfo.price !== 'Free' && availInfo.price !== '免费') {
        children.push(` · ${availInfo.price}`);
      }

      quickChipsEl.appendChild(
        el(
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
        )
      );
    }
  }

  function buildCleanUrl(nextState) {
    const cc = encodeURIComponent(nextState.country || 'us');
    if (nextState.id) return `/${cc}/app/id${encodeURIComponent(nextState.id)}`;
    if (nextState.artistId) return `/${cc}/developer/id${encodeURIComponent(nextState.artistId)}`;
    if (nextState.bundleId) return `/?country=${cc}&bundleId=${encodeURIComponent(nextState.bundleId)}`;
    if (nextState.q) return `/?country=${cc}&q=${encodeURIComponent(nextState.q)}`;
    return nextState.country && nextState.country !== 'us' ? `/?country=${cc}` : '/';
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
    if (state.id !== prevId) state.availability = {};
    const url = buildCleanUrl(state);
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

  // Direct CORS-enabled Apple API calls from the user's browser (zero datacenter 403!)
  async function fetchJson(url) {
    const res = await fetch(url);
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
    return {
      artist: results.find((r) => r.wrapperType === 'artist') || null,
      apps: results.filter((r) => r.wrapperType === 'software')
    };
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

  async function fetchHistogram(id, country) {
    try {
      const res = await fetchJson(`/api/histogram?id=${encodeURIComponent(id)}&country=${encodeURIComponent(country)}`);
      return res.histogram || null;
    } catch (_) {
      return null;
    }
  }

  // Lightbox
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
    const origin = window.location.origin;
    document.title = 'App Store 跨区直达 · 免插件网页版';
    contentRoot.innerHTML = '';

    const samples = [
      { label: '🇺🇸 Photogenik（美区独占示例）', country: 'us', id: '6779983641' },
      { label: '🇺🇸 Things 3（11区买断比价示例）', country: 'us', id: '904237743' },
      { label: '🇺🇸 ChatGPT（id6448311069）', country: 'us', id: '6448311069' },
      { label: '🇯🇵 日区搜索「カメラ」', country: 'jp', q: 'カメラ' }
    ];

    const prefixHelp = el('div', { class: 'prefix-box' }, [
      el('div', { class: 'p-title', text: '✨ 免装插件 · 两种改网址直达玩法（手机 / 电脑浏览器通用）' }),
      el('div', { class: 'muted', text: '方法 1：在任意 Apple 链接前面直接加上本站前缀：' }),
      el('div', { class: 'prefix-line' }, [
        el('span', { class: 'hl', text: `${origin}/` }),
        'https://apps.apple.com/us/app/id6779983641'
      ]),
      el('div', { class: 'muted', style: 'margin-top: 10px;', text: '方法 2：把域名 apps.apple.com 直接替换成本站域名：' }),
      el('div', { class: 'prefix-line' }, [
        el('span', { class: 'hl', text: origin }),
        '/us/app/id6779983641'
      ])
    ]);

    contentRoot.appendChild(
      el('div', { class: 'card home-card' }, [
        el('div', { class: 'notice-emoji', text: '🌍' }),
        el('div', { class: 'notice-title', text: 'App Store 跨区直达 · 网页版' }),
        el('p', {
          class: 'notice-desc',
          text: '无需安装插件、无需改代理。改一下网址前缀或直接粘贴链接，即可按原地区查看全球 29+ 地区 App Store 详情页、11 区上架状态与实时比价、高清截图、1–5★ 星级分布与评论。'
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
        ),
        prefixHelp
      ])
    );
  }

  function renderAppNotFound(id, country, rows) {
    const r = getRegion(country);
    document.title = `未在 ${r.name} 上架 · id${id}`;
    contentRoot.innerHTML = '';

    const availableRegions = (rows || [])
      .filter((x) => x.available)
      .map((x) => ({ ...getRegion(x.code), price: x.appPriceFormatted }));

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
        el('span', { class: 'muted', text: '正在探测全球 11 个热门地区上架状态，也可直接在顶部切换任意地区…' })
      );
    }

    contentRoot.appendChild(
      el('div', { class: 'card notice-card' }, [
        el('div', { class: 'notice-emoji', text: '🚫' }),
        el('div', { class: 'notice-title', text: `该 App (id${id}) 未在 ${r.flag} ${r.name} (${r.code.toUpperCase()}) 上架` }),
        el('p', {
          class: 'notice-desc',
          text: availableRegions.length
            ? '已自动检测到该 App 在以下国家/地区可用，点击即可直接切换查看：'
            : '该 App 可能仅在特定地区上架或已下架，可在顶部切换其他地区尝试。'
        }),
        regionButtons
      ])
    );
  }

  async function probe11Regions(id, currentCountry, currentApp) {
    const regionList = Array.from(new Set([currentCountry, ...COMPARE_REGION_CODES]));
    return Promise.all(
      regionList.map(async (cc) => {
        if (cc === currentCountry && currentApp) {
          return {
            code: cc,
            available: true,
            currency: currentApp.currency || getRegion(cc).currency,
            appPriceNum: Number(currentApp.price || 0),
            appPriceFormatted: currentApp.formattedPrice || 'Free',
            rating: currentApp.averageUserRating || null,
            ratingCount: currentApp.userRatingCount || 0
          };
        }
        try {
          const a = await lookupApp(id, cc);
          if (!a) return { code: cc, available: false };
          return {
            code: cc,
            available: true,
            currency: a.currency || getRegion(cc).currency,
            appPriceNum: Number(a.price || 0),
            appPriceFormatted: a.formattedPrice || 'Free',
            rating: a.averageUserRating || null,
            ratingCount: a.userRatingCount || 0
          };
        } catch (_) {
          return { code: cc, available: false };
        }
      })
    );
  }

  function buildMultiRegionCompareCard(app, country) {
    const card = el('section', { class: 'card' });
    let compareRows = null;

    const cnyBtn = el('button', {
      type: 'button',
      class: `chip${state.displayCurrency === 'CNY' ? ' active' : ''}`,
      text: '折合 ¥ CNY',
      onClick: () => {
        state.displayCurrency = 'CNY';
        cnyBtn.classList.add('active');
        usdBtn.classList.remove('active');
        drawTable();
      }
    });
    const usdBtn = el('button', {
      type: 'button',
      class: `chip${state.displayCurrency === 'USD' ? ' active' : ''}`,
      text: '折合 $ USD',
      onClick: () => {
        state.displayCurrency = 'USD';
        usdBtn.classList.add('active');
        cnyBtn.classList.remove('active');
        drawTable();
      }
    });

    const tableWrap = el('div', { class: 'compare-table-wrap' });
    const fxNote = el('div', { class: 'fx-note' });

    function drawTable() {
      tableWrap.innerHTML = '';
      if (!compareRows) {
        tableWrap.appendChild(el('div', { class: 'muted', style: 'padding: 16px 0;', text: '正在并发拉取 11 个主流及低价地区上架与实时定价…' }));
        return;
      }

      const targetCur = state.displayCurrency;
      const items = compareRows.map((row) => {
        const reg = getRegion(row.code);
        if (!row.available) return { ...row, reg, found: false, localStr: '未上架', converted: null };
        return {
          ...row,
          reg,
          found: true,
          localStr: row.appPriceFormatted || (row.appPriceNum === 0 ? 'Free' : String(row.appPriceNum)),
          converted: convertCurrency(row.appPriceNum, row.currency, targetCur)
        };
      });

      const priced = items.filter((x) => x.found && x.converted !== null && x.converted > 0);
      const minVal = priced.length ? Math.min(...priced.map((x) => x.converted)) : null;
      const usItem = items.find((x) => x.code === 'us' && x.converted !== null && x.converted > 0);
      const baseVal = usItem ? usItem.converted : priced.length ? Math.max(...priced.map((x) => x.converted)) : null;

      items.sort((a, b) => {
        if (a.found !== b.found) return a.found ? -1 : 1;
        if (a.converted !== null && b.converted !== null && a.converted !== b.converted) return a.converted - b.converted;
        return (b.ratingCount || 0) - (a.ratingCount || 0);
      });

      const sym = targetCur === 'CNY' ? '¥' : '$';
      const tbody = el('tbody');
      for (const item of items) {
        const rowClass = [item.found ? 'clickable-row' : 'missing-row', item.code === country ? 'current-row' : '']
          .filter(Boolean)
          .join(' ');

        let diffNode = el('span', { class: 'deal-pill neutral', text: '—' });
        if (!item.found) diffNode = el('span', { class: 'deal-pill neutral', text: '未上架' });
        else if (item.converted === 0) diffNode = el('span', { class: 'deal-pill best', text: '已上架 · 免费' });
        else if (item.converted !== null && minVal !== null) {
          const isBest = Math.abs(item.converted - minVal) < 0.01;
          if (isBest && baseVal && baseVal > minVal) {
            const savePct = Math.round(((baseVal - minVal) / baseVal) * 100);
            diffNode = el('span', {
              class: 'deal-pill best',
              text: savePct >= 3 ? `🏆 最低价 · 比美区省 ${savePct}%` : '🏆 最低价'
            });
          } else if (isBest) {
            diffNode = el('span', { class: 'deal-pill best', text: '🏆 最低价' });
          } else if (baseVal) {
            const pct = Math.round(((item.converted - baseVal) / baseVal) * 100);
            if (pct <= -3) diffNode = el('span', { class: 'deal-pill best', text: `比美区省 ${Math.abs(pct)}%` });
            else if (pct >= 3) diffNode = el('span', { class: 'deal-pill high', text: `比美区贵 ${pct}%` });
            else diffNode = el('span', { class: 'deal-pill neutral', text: '与美区持平' });
          }
        }

        tbody.appendChild(
          el(
            'tr',
            {
              class: rowClass,
              title: item.found ? `点击切换到 ${item.reg.name} (${item.code.toUpperCase()})` : `${item.reg.name}未上架`,
              onClick: item.found ? () => switchRegion(item.code) : null
            },
            [
              el('td', {
                text: `${item.reg.flag} ${item.reg.name} (${item.code.toUpperCase()})${item.code === country ? ' · 当前' : ''}`
              }),
              el('td', { text: item.localStr }),
              el('td', {
                text:
                  item.converted === null
                    ? '—'
                    : item.converted === 0
                      ? targetCur === 'CNY'
                        ? '免费'
                        : 'Free'
                      : `${sym}${item.converted.toFixed(item.converted >= 100 ? 0 : 2)}`,
                style: 'font-weight: 700;'
              }),
              el('td', {
                text: item.found && item.rating ? `${Number(item.rating).toFixed(1)}★ (${(item.ratingCount || 0).toLocaleString()})` : '—'
              }),
              el('td', {}, diffNode)
            ]
          )
        );
      }

      tableWrap.appendChild(
        el('table', { class: 'compare-table' }, [
          el('thead', {}, [
            el('tr', {}, [
              el('th', { text: '国家 / 地区' }),
              el('th', { text: '当地标价' }),
              el('th', { text: `折合 ${targetCur}` }),
              el('th', { text: '该区评分' }),
              el('th', { text: '状态 / 对比（点击切换）' })
            ])
          ]),
          tbody
        ])
      );
      fxNote.textContent = state.fxLive
        ? '汇率来源：open.er-api.com 实时中间价（仅供参考）'
        : '当前使用内置参考汇率（仅供参考）';
    }

    card.appendChild(
      el('div', { class: 'section-head' }, [
        el('h2', { class: 'section-title', text: '🌏 11 区上架状态与实时比价' }),
        el('div', { class: 'compare-controls' }, [cnyBtn, usdBtn])
      ])
    );
    card.appendChild(tableWrap);
    card.appendChild(fxNote);
    card.appendChild(
      el('div', { class: 'ext-cta-bar' }, [
        el('span', { text: '💎 想直接看全部内购/订阅档位（周订/月订/年订）和 11 区内购比价？因苹果 Web 跨域限制，Chrome 扩展版完整支持：' }),
        el('a', {
          class: 'btn primary',
          href: 'https://github.com/doublewater777/AppStoreRegionViewer/releases/latest',
          target: '_blank',
          rel: 'noopener',
          text: '下载免费 Chrome 插件 ↗'
        })
      ])
    );
    drawTable();

    const token = ++activeCompareToken;
    probe11Regions(app.trackId, country, app).then((rows) => {
      if (token !== activeCompareToken) return;
      compareRows = rows;
      for (const row of rows) {
        state.availability[row.code] = {
          available: Boolean(row.available),
          price: row.appPriceFormatted || ''
        };
      }
      renderQuickChips();
      drawTable();
    });

    return card;
  }

  function renderAppDetail(app, country, reviews, histogram) {
    const r = getRegion(country);
    document.title = `${app.trackName} — ${r.flag} ${r.name} App Store`;
    contentRoot.innerHTML = '';

    const shareUrl = `${window.location.origin}/${country}/app/id${app.trackId}`;
    const originalRegionUrl = `https://apps.apple.com/${country}/app/id${app.trackId}`;
    const currency = app.currency || r.currency || 'USD';
    const iconUrl = app.artworkUrl512 || app.artworkUrl100 || app.artworkUrl60;
    const ratingVal = app.averageUserRating ? Number(app.averageUserRating).toFixed(2) : '暂无';
    const ratingCnt = app.userRatingCount ? Number(app.userRatingCount).toLocaleString() : '0';
    const priceConverted =
      app.price > 0 && currency !== 'CNY' ? ` (≈ ${formatConverted(app.price, currency, 'CNY')})` : '';

    contentRoot.appendChild(
      el('section', { class: 'card' }, [
        el('div', { class: 'hero' }, [
          el('img', { class: 'app-icon', src: iconUrl, alt: app.trackName }),
          el('div', { class: 'hero-main' }, [
            el('div', { class: 'hero-badges' }, [
              el('span', { class: 'badge region', text: `${r.flag} ${r.name} (${r.code.toUpperCase()})` }),
              el('span', {
                class: 'badge price',
                text: `${app.formattedPrice || (app.price === 0 ? 'Free' : `${currency} ${app.price}`)}${priceConverted}`
              }),
              app.primaryGenreName ? el('span', { class: 'badge', text: app.primaryGenreName }) : null,
              app.contentAdvisoryRating ? el('span', { class: 'badge', text: app.contentAdvisoryRating }) : null
            ]),
            el('h1', { class: 'app-title', text: app.trackName }),
            el('div', {
              class: 'app-dev',
              text: `${app.artistName || app.sellerName || '未知开发者'} ›`,
              onClick: () => app.artistId && navigateTo({ country, artistId: String(app.artistId) })
            }),
            el('div', { class: 'hero-actions' }, [
              el('button', {
                type: 'button',
                class: 'btn primary',
                text: '复制免跳区分享链接',
                onClick: () => copyText(shareUrl, '免跳区链接')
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
                href: originalRegionUrl,
                target: '_blank',
                rel: 'noopener',
                text: '苹果原链接 ↗'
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
            el('span', {
              class: 'metric-sub',
              text: `${formatDate(app.currentVersionReleaseDate)} (${formatRelative(app.currentVersionReleaseDate)})`
            })
          ]),
          el('div', { class: 'metric' }, [
            el('span', { class: 'metric-label', text: '安装包大小' }),
            el('span', { class: 'metric-val', text: formatBytes(app.fileSizeBytes) }),
            el('span', { class: 'metric-sub', text: app.minimumOsVersion ? `需 iOS ${app.minimumOsVersion}+` : '' })
          ]),
          el('div', { class: 'metric' }, [
            el('span', { class: 'metric-label', text: '支持语言' }),
            el('span', { class: 'metric-val', text: `${(app.languageCodesISO2A || []).length || '—'} 种` }),
            el('span', { class: 'metric-sub', text: (app.languageCodesISO2A || []).slice(0, 6).join(', ') })
          ]),
          el('div', { class: 'metric' }, [
            el('span', { class: 'metric-label', text: '首发日期' }),
            el('span', { class: 'metric-val', text: formatDate(app.releaseDate) }),
            el('span', { class: 'metric-sub', text: formatRelative(app.releaseDate) })
          ])
        ])
      ])
    );

    contentRoot.appendChild(buildMultiRegionCompareCard(app, country));

    // Screenshots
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
          track.appendChild(
            el(
              'div',
              { class: `shot-item${currentDevice === 'ipad' ? ' ipad' : ''}`, onClick: () => openLightbox(hiList, idx) },
              img
            )
          );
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
          el('div', { class: 'section-head' }, [el('h2', { class: 'section-title', text: '应用截图（点击查看大图）' }), ...tabs]),
          track
        ])
      );
    }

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

    // Reviews & Histogram
    const reviewsCard = el('section', { class: 'card' });
    let activeFilter = 'all';
    const reviewGrid = el('div', { class: 'review-grid' });
    function drawReviews() {
      reviewGrid.innerHTML = '';
      const filtered = reviews.filter((rev) =>
        activeFilter === 'good' ? rev.rating >= 4 : activeFilter === 'bad' ? rev.rating <= 3 : true
      );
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
        el('h2', { class: 'section-title', text: `${r.flag} ${r.name}评分与最新评论` }),
        el('div', { class: 'review-filters' }, filterBtns)
      ])
    );
    if (histogram && histogram.total > 0) {
      const bars = el('div', { class: 'hist-bars' });
      for (let star = 5; star >= 1; star--) {
        const cnt = histogram.counts[star - 1] || 0;
        const pct = Math.round((cnt / histogram.total) * 100);
        bars.appendChild(
          el('div', { class: 'hist-row' }, [
            el('span', { class: 'hist-label', text: `${star}★` }),
            el('div', { class: 'hist-track' }, [el('div', { class: 'hist-fill', style: `width: ${pct}%` })]),
            el('span', { class: 'hist-count', text: `${cnt.toLocaleString()}` })
          ])
        );
      }
      reviewsCard.appendChild(
        el('div', { class: 'histogram' }, [
          el('div', { class: 'hist-summary' }, [
            el('div', { class: 'hist-score', text: Number(histogram.average || app.averageUserRating || 0).toFixed(1) }),
            el('div', { class: 'hist-total', text: `满分 5 分 · ${histogram.total.toLocaleString()} 个评分` })
          ]),
          bars
        ])
      );
    }
    reviewsCard.appendChild(reviewGrid);
    contentRoot.appendChild(reviewsCard);
  }

  function renderAppList(title, subtitle, apps, country) {
    const r = getRegion(country);
    document.title = `${title} — ${r.flag} ${r.name} App Store`;
    contentRoot.innerHTML = '';

    contentRoot.appendChild(
      el('section', { class: 'card' }, [
        el('div', { class: 'section-head', style: 'margin-bottom: 6px;' }, [
          el('h1', { class: 'section-title', text: title }),
          el('span', { class: 'badge region', text: `${r.flag} ${r.name} (${r.code.toUpperCase()})` })
        ]),
        el('div', { class: 'muted', text: subtitle })
      ])
    );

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
      grid.appendChild(
        el(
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
        )
      );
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
        const [app, reviews, histogram] = await Promise.all([
          lookupApp(state.id, state.country),
          fetchReviews(state.id, state.country),
          fetchHistogram(state.id, state.country)
        ]);
        setLoading(false);
        if (app) {
          state.availability[state.country] = { available: true, price: app.formattedPrice || '' };
          renderQuickChips();
          renderAppDetail(app, state.country, reviews, histogram);
        } else {
          state.availability[state.country] = { available: false, price: '' };
          renderQuickChips();
          renderAppNotFound(state.id, state.country, []);
          probe11Regions(state.id, state.country, null).then((rows) => {
            for (const row of rows) {
              state.availability[row.code] = { available: Boolean(row.available), price: row.appPriceFormatted || '' };
            }
            renderQuickChips();
            renderAppNotFound(state.id, state.country, rows);
          });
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
        if (app && app.trackId) navigateTo({ country: state.country, id: String(app.trackId) }, true);
        else renderAppList(`Bundle ID: ${state.bundleId}`, '当前地区未找到该 Bundle ID，可切换地区再试。', [], state.country);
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
        renderAppList(artist?.artistName || `开发者 id${state.artistId}`, `共找到 ${apps.length} 款上架应用`, apps, state.country);
      } catch (err) {
        setLoading(false);
        showToast('加载失败：' + err.message);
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

  regionSelect.addEventListener('change', () => switchRegion(regionSelect.value));
  omniForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const raw = omniInput.value.trim();
    if (!raw) {
      navigateTo({ country: state.country });
      return;
    }
    const parsed = parseAppStoreInput(raw);
    const targetCountry = parsed.country || state.country;
    if (parsed.type === 'app') navigateTo({ country: targetCountry, id: parsed.id });
    else if (parsed.type === 'developer') navigateTo({ country: targetCountry, artistId: parsed.artistId });
    else if (parsed.type === 'bundle') navigateTo({ country: targetCountry, bundleId: parsed.bundleId });
    else navigateTo({ country: targetCountry, q: parsed.term });
  });
  homeLink.addEventListener('click', (e) => {
    e.preventDefault();
    navigateTo({ country: state.country });
  });

  function parseBrowserLocation() {
    const p = window.location.pathname;
    const sp = new URLSearchParams(window.location.search);
    let m = p.match(/^\/([a-zA-Z]{2})\/app\/(?:[^/]+\/)?id(\d+)\/?$/);
    if (m) return { country: m[1].toLowerCase(), id: m[2] };
    m = p.match(/^\/([a-zA-Z]{2})\/developer\/(?:[^/]+\/)?id(\d+)\/?$/);
    if (m) return { country: m[1].toLowerCase(), artistId: m[2] };
    m = p.match(/^\/(?:id)?(\d{5,12})\/?$/i);
    if (m) return { country: (sp.get('country') || 'us').toLowerCase(), id: m[1] };
    return {
      country: (sp.get('country') || 'us').toLowerCase(),
      id: sp.get('id') || null,
      artistId: sp.get('artistId') || null,
      bundleId: sp.get('bundleId') || null,
      q: sp.get('q') || null
    };
  }

  window.addEventListener('popstate', () => {
    const parsed = parseBrowserLocation();
    state = { ...state, id: null, artistId: null, bundleId: null, q: null, ...parsed, availability: {} };
    loadCurrentState();
  });

  (async function boot() {
    await loadFxRates();
    const init = window.__ASRV_INITIAL_ROUTE__ || parseBrowserLocation();
    state = {
      ...state,
      country: (init.country || 'us').toLowerCase(),
      id: init.id || null,
      artistId: init.artistId || null,
      bundleId: init.bundleId || null,
      q: init.q || null
    };
    loadCurrentState();
  })();
})();
