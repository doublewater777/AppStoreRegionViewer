// MV3 Service Worker: intercepts apps.apple.com / itunes.apple.com navigations
// BEFORE Apple's China CDN can return HTTP 302 -> /cn, preserving the exact region in the link.

const RULE_IDS = [1, 2, 3, 4, 5];

function buildRules() {
  const viewerUrl = chrome.runtime.getURL('viewer.html');
  return [
    {
      id: 1,
      priority: 10,
      action: { type: 'allow' },
      condition: {
        regexFilter: '^https?://(?:apps|itunes)\\.apple\\.com/.*[?&]__bypass_region_viewer=1',
        resourceTypes: ['main_frame']
      }
    },
    {
      id: 2,
      priority: 5,
      action: {
        type: 'redirect',
        redirect: {
          regexSubstitution: `${viewerUrl}?country=\\1&id=\\2`
        }
      },
      condition: {
        regexFilter: '^https?://(?:apps|itunes)\\.apple\\.com/([a-zA-Z]{2})/app/(?:[^/?#]+/)?id(\\d+)(?:[/?#].*)?$',
        resourceTypes: ['main_frame']
      }
    },
    {
      id: 3,
      priority: 4,
      action: {
        type: 'redirect',
        redirect: {
          regexSubstitution: `${viewerUrl}?country=auto&id=\\1`
        }
      },
      condition: {
        regexFilter: '^https?://(?:apps|itunes)\\.apple\\.com/app/(?:[^/?#]+/)?id(\\d+)(?:[/?#].*)?$',
        resourceTypes: ['main_frame']
      }
    },
    {
      id: 4,
      priority: 3,
      action: {
        type: 'redirect',
        redirect: {
          regexSubstitution: `${viewerUrl}?country=\\1&artistId=\\2`
        }
      },
      condition: {
        regexFilter: '^https?://(?:apps|itunes)\\.apple\\.com/([a-zA-Z]{2})/developer/(?:[^/?#]+/)?id(\\d+)(?:[/?#].*)?$',
        resourceTypes: ['main_frame']
      }
    },
    {
      id: 5,
      priority: 2,
      action: {
        type: 'redirect',
        redirect: {
          regexSubstitution: `${viewerUrl}?country=auto&artistId=\\1`
        }
      },
      condition: {
        regexFilter: '^https?://(?:apps|itunes)\\.apple\\.com/developer/(?:[^/?#]+/)?id(\\d+)(?:[/?#].*)?$',
        resourceTypes: ['main_frame']
      }
    }
  ];
}

async function syncRules(enabled) {
  const isEnabled = enabled !== false;
  await chrome.declarativeNetRequest.updateDynamicRules({
    removeRuleIds: RULE_IDS,
    addRules: isEnabled ? buildRules() : []
  });

  await chrome.action.setBadgeText({ text: isEnabled ? '' : 'OFF' });
  if (!isEnabled) {
    await chrome.action.setBadgeBackgroundColor({ color: '#6b7280' });
  }
}

async function init() {
  const stored = await chrome.storage.local.get({
    enabled: true,
    defaultCountry: 'us'
  });
  await chrome.storage.local.set(stored);
  await syncRules(stored.enabled);
}

chrome.runtime.onInstalled.addListener(() => {
  init().catch((err) => console.error('[ASRV] init failed:', err));
});

chrome.runtime.onStartup.addListener(() => {
  init().catch((err) => console.error('[ASRV] startup sync failed:', err));
});

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName === 'local' && changes.enabled) {
    syncRules(changes.enabled.newValue).catch((err) =>
      console.error('[ASRV] toggle sync failed:', err)
    );
  }
});

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg && msg.type === 'SET_ENABLED') {
    chrome.storage.local
      .set({ enabled: Boolean(msg.enabled) })
      .then(() => syncRules(Boolean(msg.enabled)))
      .then(() => sendResponse({ ok: true }))
      .catch((err) => sendResponse({ ok: false, error: String(err) }));
    return true;
  }
  if (msg && msg.type === 'GET_STATUS') {
    chrome.storage.local
      .get({ enabled: true, defaultCountry: 'us' })
      .then(async (data) => {
        const rules = await chrome.declarativeNetRequest.getDynamicRules();
        sendResponse({ ...data, ruleCount: rules.length });
      })
      .catch((err) => sendResponse({ ok: false, error: String(err) }));
    return true;
  }
});
