// Cloudflare Worker: Prefix-proxy & clean-URL web viewer for Apple App Store
// Supports:
//   - https://<host>/us/app/id6779983641
//   - https://<host>/us/app/photogenik-pose-photo-coach/id6779983641
//   - https://<host>/https://apps.apple.com/us/app/id6779983641
//   - https://<host>/apps.apple.com/us/app/id6779983641
//   - https://<host>/id6779983641 or /6779983641
//   - https://<host>/us/developer/id6779983643
// Note: App metadata, search, reviews & FX are fetched directly from the browser
// via Apple's CORS-enabled public APIs (zero datacenter-IP 403s!), while the Worker
// handles clean URL routing, prefix redirects, static assets, and 1-5 star histograms.

const STOREFRONT_MAP = {
  us: '143441', cn: '143465', hk: '143463', tw: '143470', jp: '143462',
  kr: '143466', gb: '143444', sg: '143464', ca: '143455', au: '143460',
  de: '143443', fr: '143442', es: '143454', it: '143450', nl: '143452',
  se: '143456', ch: '143459', tr: '143480', in: '143467', br: '143503',
  mx: '143468', th: '143475', my: '143473', vn: '143471', id: '143476',
  ph: '143474', nz: '143461', ae: '143481', ng: '143561'
};

function jsonResponse(data, status = 200, cacheSec = 600) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': `public, max-age=${cacheSec}`,
      'access-control-allow-origin': '*'
    }
  });
}

function escapeHtml(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

async function fetchHistogram(id, country) {
  const sf = STOREFRONT_MAP[country];
  if (!sf) return null;
  try {
    const res = await fetch(
      `https://itunes.apple.com/${encodeURIComponent(country)}/customer-reviews/id${encodeURIComponent(id)}?displayable-kind=11`,
      {
        headers: { 'X-Apple-Store-Front': `${sf},29` },
        cf: { cacheTtl: 900, cacheEverything: true }
      }
    );
    if (!res.ok) return null;
    const data = await res.json();
    if (Array.isArray(data?.ratingCountList) && data.ratingCountList.length === 5) {
      return {
        counts: data.ratingCountList,
        average: data.ratingAverage,
        total: data.ratingCountList.reduce((a, b) => a + b, 0)
      };
    }
    return null;
  } catch (_) {
    return null;
  }
}

// Parse incoming URL pathname for prefix-proxy & mirror paths
function parseIncomingPath(pathname, searchParams) {
  const stripped = pathname.replace(/^\/+/, '');
  const prefixMatch = stripped.match(/^(?:https?:\/+)?(?:apps|itunes)\.apple\.com(\/.*)$/i);
  if (prefixMatch) {
    return { redirectCleanPath: prefixMatch[1] };
  }

  let m = pathname.match(/^\/([a-zA-Z]{2})\/app\/(?:[^/]+\/)?id(\d+)\/?$/);
  if (m) return { type: 'app', country: m[1].toLowerCase(), id: m[2] };

  m = pathname.match(/^\/app\/(?:[^/]+\/)?id(\d+)\/?$/);
  if (m) return { type: 'app', country: 'us', id: m[1] };

  m = pathname.match(/^\/([a-zA-Z]{2})\/developer\/(?:[^/]+\/)?id(\d+)\/?$/);
  if (m) return { type: 'developer', country: m[1].toLowerCase(), artistId: m[2] };

  m = pathname.match(/^\/developer\/(?:[^/]+\/)?id(\d+)\/?$/);
  if (m) return { type: 'developer', country: 'us', artistId: m[1] };

  m = pathname.match(/^\/(?:id)?(\d{5,12})\/?$/i);
  if (m) return { type: 'app', country: (searchParams.get('country') || 'us').toLowerCase(), id: m[1] };

  const qCountry = (searchParams.get('country') || 'us').toLowerCase();
  if (searchParams.get('id')) return { type: 'app', country: qCountry, id: searchParams.get('id') };
  if (searchParams.get('artistId')) return { type: 'developer', country: qCountry, artistId: searchParams.get('artistId') };
  if (searchParams.get('bundleId')) return { type: 'bundle', country: qCountry, bundleId: searchParams.get('bundleId') };
  if (searchParams.get('q')) return { type: 'search', country: qCountry, q: searchParams.get('q') };

  return { type: 'home', country: qCountry };
}

function renderHtmlShell({ origin, route }) {
  const title = route.id
    ? `App Store (${(route.country || 'us').toUpperCase()}) · id${route.id} — 跨区直达`
    : 'App Store 跨区直达 — 改一下前缀，免插件看全球任意地区 App Store';
  const desc = '免装插件、免改代理：把 apps.apple.com 链接前加上本站前缀或替换域名，直接查看全球 29+ 地区 App Store 详情页、11 区实时比价、高清截图与评论。';
  const image = `${origin}/assets/icon128.png`;

  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(title)}</title>
  <meta name="description" content="${escapeHtml(desc)}" />
  <meta property="og:title" content="${escapeHtml(title)}" />
  <meta property="og:description" content="${escapeHtml(desc)}" />
  <meta property="og:image" content="${escapeHtml(image)}" />
  <meta property="og:type" content="website" />
  <meta name="twitter:card" content="summary" />
  <meta name="twitter:title" content="${escapeHtml(title)}" />
  <meta name="twitter:description" content="${escapeHtml(desc)}" />
  <meta name="twitter:image" content="${escapeHtml(image)}" />
  <link rel="icon" type="image/png" href="/assets/icon128.png" />
  <link rel="stylesheet" href="/assets/viewer.css" />
  <style>
    .web-banner {
      background: linear-gradient(90deg, rgba(0,113,227,0.09), rgba(22,163,74,0.08));
      border-bottom: 1px solid var(--border);
      font-size: 12.5px;
      padding: 7px 20px;
      text-align: center;
      color: var(--text-secondary);
    }
    .web-banner code {
      font-family: "SF Mono", Menlo, monospace;
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 6px;
      padding: 2px 6px;
      font-size: 12px;
      color: var(--accent);
    }
    .web-banner a {
      font-weight: 650;
      margin-left: 8px;
    }
    .prefix-box {
      max-width: 740px;
      margin: 22px auto 0;
      text-align: left;
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 14px;
      padding: 16px 18px;
      font-size: 13px;
    }
    .prefix-box .p-title {
      font-weight: 700;
      margin-bottom: 8px;
      font-size: 13.5px;
    }
    .prefix-line {
      font-family: "SF Mono", Menlo, monospace;
      font-size: 12.5px;
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 9px;
      padding: 8px 12px;
      margin-top: 6px;
      word-break: break-all;
    }
    .prefix-line .hl {
      color: var(--accent);
      font-weight: 700;
    }
    .ext-cta-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      flex-wrap: wrap;
      padding: 12px 16px;
      border-radius: 12px;
      background: var(--accent-soft);
      margin-top: 12px;
      font-size: 12.5px;
      color: var(--text-secondary);
    }
  </style>
</head>
<body>
  <div class="web-banner">
    ⚡ 免插件用法：把任意 <code>apps.apple.com/...</code> 前面加上 <code>${escapeHtml(origin)}/</code> 或替换域名即可查看对应地区 ·
    <a href="https://github.com/doublewater777/AppStoreRegionViewer/releases/latest" target="_blank" rel="noopener">装 Chrome 插件（支持自动拦截 + 完整内购订阅比价）↗</a>
  </div>

  <header class="topbar">
    <div class="topbar-inner">
      <a class="brand" id="homeLink" href="/">
        <img src="/assets/icon128.png" alt="App Store Region Viewer" />
        <span>App Store 跨区直达</span>
      </a>

      <form class="omni-form" id="omniForm">
        <input
          type="text"
          id="omniInput"
          placeholder="粘贴 App Store 链接、App ID、Bundle ID 或输入关键词搜索…"
          autocomplete="off"
        />
        <button type="submit" class="omni-btn">前往</button>
      </form>

      <div class="region-control">
        <select id="regionSelect" aria-label="选择国家或地区"></select>
      </div>
    </div>

    <div class="region-bar">
      <div class="region-bar-inner">
        <span class="region-bar-label">快捷切区：</span>
        <div class="quick-chips" id="quickChips"></div>
      </div>
    </div>
  </header>

  <main class="container" id="mainContainer">
    <div class="loading-state" id="loadingState" hidden>
      <div class="spinner"></div>
      <div id="loadingText">正在加载 App Store 数据…</div>
    </div>
    <div id="contentRoot"></div>
  </main>

  <div class="lightbox" id="lightbox" hidden>
    <button class="lb-close" id="lbClose" aria-label="关闭">✕</button>
    <button class="lb-nav lb-prev" id="lbPrev" aria-label="上一张">‹</button>
    <div class="lb-stage">
      <img id="lbImg" alt="Screenshot preview" />
      <div class="lb-caption">
        <span id="lbCounter">1 / 1</span>
        <a id="lbDownload" href="#" target="_blank" rel="noopener">新标签打开高清图 ↗</a>
      </div>
    </div>
    <button class="lb-nav lb-next" id="lbNext" aria-label="下一张">›</button>
  </div>

  <div class="toast" id="toast" hidden></div>

  <script>window.__ASRV_INITIAL_ROUTE__ = ${JSON.stringify(route)};</script>
  <script src="/assets/regions.js"></script>
  <script src="/assets/web-app.js"></script>
</body>
</html>`;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const { pathname, searchParams, origin } = url;

    if (pathname.startsWith('/assets/') || pathname === '/favicon.ico') {
      return env.ASSETS.fetch(request);
    }

    if (pathname === '/api/histogram') {
      const id = (searchParams.get('id') || '').trim();
      const country = (searchParams.get('country') || 'us').toLowerCase();
      if (!/^\d+$/.test(id)) return jsonResponse({ error: 'Invalid app id' }, 400, 0);
      const histogram = await fetchHistogram(id, country);
      return jsonResponse({ histogram }, 200, 900);
    }

    const parsed = parseIncomingPath(pathname, searchParams);
    if (parsed.redirectCleanPath) {
      return Response.redirect(`${origin}${parsed.redirectCleanPath}`, 302);
    }

    return new Response(renderHtmlShell({ origin, route: parsed }), {
      headers: {
        'content-type': 'text/html; charset=utf-8',
        'cache-control': 'public, max-age=120'
      }
    });
  }
};
