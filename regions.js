// Supported App Store storefronts & region helpers
(function (global) {
  const REGIONS = [
    { code: 'us', flag: '🇺🇸', name: '美国', en: 'United States', quick: true },
    { code: 'cn', flag: '🇨🇳', name: '中国大陆', en: 'China Mainland', quick: true },
    { code: 'hk', flag: '🇭🇰', name: '中国香港', en: 'Hong Kong', quick: true },
    { code: 'tw', flag: '🇹🇼', name: '中国台湾', en: 'Taiwan', quick: true },
    { code: 'jp', flag: '🇯🇵', name: '日本', en: 'Japan', quick: true },
    { code: 'kr', flag: '🇰🇷', name: '韩国', en: 'South Korea', quick: true },
    { code: 'gb', flag: '🇬🇧', name: '英国', en: 'United Kingdom', quick: true },
    { code: 'sg', flag: '🇸🇬', name: '新加坡', en: 'Singapore', quick: false },
    { code: 'ca', flag: '🇨🇦', name: '加拿大', en: 'Canada', quick: false },
    { code: 'au', flag: '🇦🇺', name: '澳大利亚', en: 'Australia', quick: false },
    { code: 'de', flag: '🇩🇪', name: '德国', en: 'Germany', quick: false },
    { code: 'fr', flag: '🇫🇷', name: '法国', en: 'France', quick: false },
    { code: 'es', flag: '🇪🇸', name: '西班牙', en: 'Spain', quick: false },
    { code: 'it', flag: '🇮🇹', name: '意大利', en: 'Italy', quick: false },
    { code: 'nl', flag: '🇳🇱', name: '荷兰', en: 'Netherlands', quick: false },
    { code: 'se', flag: '🇸🇪', name: '瑞典', en: 'Sweden', quick: false },
    { code: 'ch', flag: '🇨🇭', name: '瑞士', en: 'Switzerland', quick: false },
    { code: 'tr', flag: '🇹🇷', name: '土耳其', en: 'Turkey', quick: false },
    { code: 'in', flag: '🇮🇳', name: '印度', en: 'India', quick: false },
    { code: 'br', flag: '🇧🇷', name: '巴西', en: 'Brazil', quick: false },
    { code: 'mx', flag: '🇲🇽', name: '墨西哥', en: 'Mexico', quick: false },
    { code: 'th', flag: '🇹🇭', name: '泰国', en: 'Thailand', quick: false },
    { code: 'my', flag: '🇲🇾', name: '马来西亚', en: 'Malaysia', quick: false },
    { code: 'vn', flag: '🇻🇳', name: '越南', en: 'Vietnam', quick: false },
    { code: 'id', flag: '🇮🇩', name: '印度尼西亚', en: 'Indonesia', quick: false },
    { code: 'ph', flag: '🇵🇭', name: '菲律宾', en: 'Philippines', quick: false },
    { code: 'nz', flag: '🇳🇿', name: '新西兰', en: 'New Zealand', quick: false },
    { code: 'ae', flag: '🇦🇪', name: '阿联酋', en: 'UAE', quick: false },
    { code: 'ng', flag: '🇳🇬', name: '尼日利亚', en: 'Nigeria', quick: false }
  ];

  const REGION_MAP = Object.fromEntries(REGIONS.map((r) => [r.code, r]));

  function getRegion(code) {
    const c = (code || 'us').toLowerCase();
    if (REGION_MAP[c]) return REGION_MAP[c];
    return {
      code: c,
      flag: '🌐',
      name: c.toUpperCase(),
      en: c.toUpperCase(),
      quick: false
    };
  }

  function parseAppStoreInput(raw) {
    const text = (raw || '').trim();
    if (!text) return null;

    // Pure numeric ID or id123456
    const pureId = text.match(/^(?:id)?(\d{5,12})$/i);
    if (pureId) {
      return { type: 'app', id: pureId[1], country: null };
    }

    // URL with or without protocol
    let candidate = text;
    if (/^(?:apps|itunes)\.apple\.com\//i.test(candidate)) {
      candidate = 'https://' + candidate;
    }

    if (/^https?:\/\//i.test(candidate)) {
      try {
        const u = new URL(candidate);
        if (/(?:apps|itunes)\.apple\.com$/i.test(u.hostname)) {
          const path = u.pathname;
          // /{cc}/app/.../id12345
          let m = path.match(/^\/([a-zA-Z]{2})\/app\/(?:[^/]+\/)?id(\d+)/);
          if (m) return { type: 'app', country: m[1].toLowerCase(), id: m[2] };
          // /app/.../id12345
          m = path.match(/^\/app\/(?:[^/]+\/)?id(\d+)/);
          if (m) return { type: 'app', country: null, id: m[1] };
          // /{cc}/developer/.../id12345
          m = path.match(/^\/([a-zA-Z]{2})\/developer\/(?:[^/]+\/)?id(\d+)/);
          if (m) return { type: 'developer', country: m[1].toLowerCase(), artistId: m[2] };
          // /developer/.../id12345
          m = path.match(/^\/developer\/(?:[^/]+\/)?id(\d+)/);
          if (m) return { type: 'developer', country: null, artistId: m[1] };
          // Query ?id=12345
          const qid = u.searchParams.get('id');
          if (qid && /^\d+$/.test(qid)) {
            const cc = (path.match(/^\/([a-zA-Z]{2})\//) || [])[1];
            return { type: 'app', country: cc ? cc.toLowerCase() : null, id: qid };
          }
        }
      } catch (_) {}
    }

    // Bundle ID heuristic (e.g. com.company.app)
    if (/^[a-zA-Z][a-zA-Z0-9-]*(\.[a-zA-Z0-9-]+){2,}$/.test(text)) {
      return { type: 'bundle', bundleId: text, country: null };
    }

    // Otherwise keyword search
    return { type: 'search', term: text, country: null };
  }

  global.ASRVRegions = {
    REGIONS,
    REGION_MAP,
    getRegion,
    parseAppStoreInput
  };
})(typeof self !== 'undefined' ? self : window);
