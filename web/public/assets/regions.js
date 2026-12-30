// Supported App Store storefronts, Apple Storefront IDs, currencies & URL parsing helpers
(function (global) {
  const REGIONS = [
    { code: 'us', flag: '🇺🇸', name: '美国', en: 'United States', storefrontId: '143441', currency: 'USD', quick: true, compare: true },
    { code: 'cn', flag: '🇨🇳', name: '中国大陆', en: 'China Mainland', storefrontId: '143465', currency: 'CNY', quick: true, compare: true },
    { code: 'hk', flag: '🇭🇰', name: '中国香港', en: 'Hong Kong', storefrontId: '143463', currency: 'HKD', quick: true, compare: true },
    { code: 'tw', flag: '🇹🇼', name: '中国台湾', en: 'Taiwan', storefrontId: '143470', currency: 'TWD', quick: true, compare: true },
    { code: 'jp', flag: '🇯🇵', name: '日本', en: 'Japan', storefrontId: '143462', currency: 'JPY', quick: true, compare: true },
    { code: 'kr', flag: '🇰🇷', name: '韩国', en: 'South Korea', storefrontId: '143466', currency: 'KRW', quick: true, compare: true },
    { code: 'gb', flag: '🇬🇧', name: '英国', en: 'United Kingdom', storefrontId: '143444', currency: 'GBP', quick: true, compare: true },
    { code: 'sg', flag: '🇸🇬', name: '新加坡', en: 'Singapore', storefrontId: '143464', currency: 'SGD', quick: false, compare: true },
    { code: 'ca', flag: '🇨🇦', name: '加拿大', en: 'Canada', storefrontId: '143455', currency: 'CAD', quick: false, compare: false },
    { code: 'au', flag: '🇦🇺', name: '澳大利亚', en: 'Australia', storefrontId: '143460', currency: 'AUD', quick: false, compare: false },
    { code: 'de', flag: '🇩🇪', name: '德国', en: 'Germany', storefrontId: '143443', currency: 'EUR', quick: false, compare: false },
    { code: 'fr', flag: '🇫🇷', name: '法国', en: 'France', storefrontId: '143442', currency: 'EUR', quick: false, compare: false },
    { code: 'es', flag: '🇪🇸', name: '西班牙', en: 'Spain', storefrontId: '143454', currency: 'EUR', quick: false, compare: false },
    { code: 'it', flag: '🇮🇹', name: '意大利', en: 'Italy', storefrontId: '143450', currency: 'EUR', quick: false, compare: false },
    { code: 'nl', flag: '🇳🇱', name: '荷兰', en: 'Netherlands', storefrontId: '143452', currency: 'EUR', quick: false, compare: false },
    { code: 'se', flag: '🇸🇪', name: '瑞典', en: 'Sweden', storefrontId: '143456', currency: 'SEK', quick: false, compare: false },
    { code: 'ch', flag: '🇨🇭', name: '瑞士', en: 'Switzerland', storefrontId: '143459', currency: 'CHF', quick: false, compare: false },
    { code: 'tr', flag: '🇹🇷', name: '土耳其', en: 'Turkey', storefrontId: '143480', currency: 'TRY', quick: false, compare: true },
    { code: 'in', flag: '🇮🇳', name: '印度', en: 'India', storefrontId: '143467', currency: 'INR', quick: false, compare: true },
    { code: 'br', flag: '🇧🇷', name: '巴西', en: 'Brazil', storefrontId: '143503', currency: 'BRL', quick: false, compare: false },
    { code: 'mx', flag: '🇲🇽', name: '墨西哥', en: 'Mexico', storefrontId: '143468', currency: 'MXN', quick: false, compare: false },
    { code: 'th', flag: '🇹🇭', name: '泰国', en: 'Thailand', storefrontId: '143475', currency: 'THB', quick: false, compare: false },
    { code: 'my', flag: '🇲🇾', name: '马来西亚', en: 'Malaysia', storefrontId: '143473', currency: 'MYR', quick: false, compare: false },
    { code: 'vn', flag: '🇻🇳', name: '越南', en: 'Vietnam', storefrontId: '143471', currency: 'VND', quick: false, compare: false },
    { code: 'id', flag: '🇮🇩', name: '印度尼西亚', en: 'Indonesia', storefrontId: '143476', currency: 'IDR', quick: false, compare: false },
    { code: 'ph', flag: '🇵🇭', name: '菲律宾', en: 'Philippines', storefrontId: '143474', currency: 'PHP', quick: false, compare: false },
    { code: 'nz', flag: '🇳🇿', name: '新西兰', en: 'New Zealand', storefrontId: '143461', currency: 'NZD', quick: false, compare: false },
    { code: 'ae', flag: '🇦🇪', name: '阿联酋', en: 'UAE', storefrontId: '143481', currency: 'AED', quick: false, compare: false },
    { code: 'ng', flag: '🇳🇬', name: '尼日利亚', en: 'Nigeria', storefrontId: '143561', currency: 'NGN', quick: false, compare: true }
  ];

  // Static fallback FX rates (1 USD = X currency) used if live FX fetch is unavailable
  const FALLBACK_FX_USD = {
    USD: 1,
    CNY: 6.7,
    HKD: 7.78,
    TWD: 32.5,
    JPY: 158,
    KRW: 1450,
    GBP: 0.79,
    SGD: 1.35,
    CAD: 1.42,
    AUD: 1.58,
    EUR: 0.95,
    SEK: 10.9,
    CHF: 0.9,
    TRY: 51.5,
    INR: 85.5,
    BRL: 6.0,
    MXN: 20.2,
    THB: 34.5,
    MYR: 4.45,
    VND: 25400,
    IDR: 16200,
    PHP: 58.0,
    NZD: 1.75,
    AED: 3.67,
    NGN: 1550
  };

  const REGION_MAP = Object.fromEntries(REGIONS.map((r) => [r.code, r]));
  const COMPARE_REGION_CODES = REGIONS.filter((r) => r.compare).map((r) => r.code);

  function getRegion(code) {
    const c = (code || 'us').toLowerCase();
    if (REGION_MAP[c]) return REGION_MAP[c];
    return {
      code: c,
      flag: '🌐',
      name: c.toUpperCase(),
      en: c.toUpperCase(),
      storefrontId: null,
      currency: 'USD',
      quick: false,
      compare: false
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
          let m = path.match(/^\/([a-zA-Z]{2})\/app\/(?:[^/]+\/)?id(\d+)/);
          if (m) return { type: 'app', country: m[1].toLowerCase(), id: m[2] };
          m = path.match(/^\/app\/(?:[^/]+\/)?id(\d+)/);
          if (m) return { type: 'app', country: null, id: m[1] };
          m = path.match(/^\/([a-zA-Z]{2})\/developer\/(?:[^/]+\/)?id(\d+)/);
          if (m) return { type: 'developer', country: m[1].toLowerCase(), artistId: m[2] };
          m = path.match(/^\/developer\/(?:[^/]+\/)?id(\d+)/);
          if (m) return { type: 'developer', country: null, artistId: m[1] };
          const qid = u.searchParams.get('id');
          if (qid && /^\d+$/.test(qid)) {
            const cc = (path.match(/^\/([a-zA-Z]{2})\//) || [])[1];
            return { type: 'app', country: cc ? cc.toLowerCase() : null, id: qid };
          }
        }
      } catch (_) {}
    }

    if (/^[a-zA-Z][a-zA-Z0-9-]*(\.[a-zA-Z0-9-]+){2,}$/.test(text)) {
      return { type: 'bundle', bundleId: text, country: null };
    }

    return { type: 'search', term: text, country: null };
  }

  global.ASRVRegions = {
    REGIONS,
    REGION_MAP,
    COMPARE_REGION_CODES,
    FALLBACK_FX_USD,
    getRegion,
    parseAppStoreInput
  };
})(typeof self !== 'undefined' ? self : window);
