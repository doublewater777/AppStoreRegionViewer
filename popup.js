document.addEventListener('DOMContentLoaded', async () => {
  const { REGIONS, parseAppStoreInput } = window.ASRVRegions;

  const enabledToggle = document.getElementById('enabledToggle');
  const statusBadge = document.getElementById('statusBadge');
  const defaultCountryEl = document.getElementById('defaultCountry');
  const quickCountryEl = document.getElementById('quickCountry');
  const quickInputEl = document.getElementById('quickInput');
  const openBtn = document.getElementById('openBtn');
  const openHomeBtn = document.getElementById('openHomeBtn');

  function populateSelect(sel, selectedCode) {
    sel.innerHTML = '';
    for (const r of REGIONS) {
      const opt = document.createElement('option');
      opt.value = r.code;
      opt.textContent = `${r.flag} ${r.name} (${r.code.toUpperCase()})`;
      if (r.code === selectedCode) opt.selected = true;
      sel.appendChild(opt);
    }
  }

  function updateBadge(enabled) {
    statusBadge.textContent = enabled ? '● 已开启' : '○ 已暂停';
    statusBadge.classList.toggle('off', !enabled);
  }

  const stored = await chrome.storage.local.get({
    enabled: true,
    defaultCountry: 'us'
  });

  enabledToggle.checked = stored.enabled !== false;
  updateBadge(enabledToggle.checked);
  populateSelect(defaultCountryEl, stored.defaultCountry || 'us');
  populateSelect(quickCountryEl, stored.defaultCountry || 'us');

  // If active tab is on apps.apple.com, prefill input for one-click jump
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab && tab.url && /(?:apps|itunes)\.apple\.com/i.test(tab.url)) {
      const parsed = parseAppStoreInput(tab.url);
      if (parsed && (parsed.id || parsed.artistId)) {
        quickInputEl.value = tab.url;
        if (parsed.country) {
          quickCountryEl.value = parsed.country;
        }
      }
    }
  } catch (_) {}

  enabledToggle.addEventListener('change', async () => {
    const enabled = enabledToggle.checked;
    updateBadge(enabled);
    await chrome.runtime.sendMessage({ type: 'SET_ENABLED', enabled });
  });

  defaultCountryEl.addEventListener('change', async () => {
    const val = defaultCountryEl.value;
    await chrome.storage.local.set({ defaultCountry: val });
  });

  function openViewer() {
    const raw = quickInputEl.value.trim();
    const chosenCountry = quickCountryEl.value || 'us';
    const base = chrome.runtime.getURL('viewer.html');
    const params = new URLSearchParams();

    if (!raw) {
      params.set('country', chosenCountry);
      chrome.tabs.create({ url: `${base}?${params.toString()}` });
      return;
    }

    const parsed = parseAppStoreInput(raw);
    const country = (parsed && parsed.country) || chosenCountry;
    params.set('country', country);

    if (parsed.type === 'app') {
      params.set('id', parsed.id);
    } else if (parsed.type === 'developer') {
      params.set('artistId', parsed.artistId);
    } else if (parsed.type === 'bundle') {
      params.set('bundleId', parsed.bundleId);
    } else {
      params.set('q', parsed.term);
    }

    chrome.tabs.create({ url: `${base}?${params.toString()}` });
    window.close();
  }

  openBtn.addEventListener('click', openViewer);
  quickInputEl.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') openViewer();
  });

  openHomeBtn.addEventListener('click', () => {
    const base = chrome.runtime.getURL('viewer.html');
    chrome.tabs.create({ url: `${base}?country=${encodeURIComponent(defaultCountryEl.value || 'us')}` });
    window.close();
  });
});
