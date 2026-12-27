(function (root) {
  'use strict';

  const STORE_KEY = 'poe2-filter-profiles-v4';
  const PAGE_SIZE = 48;

  const CURRENCY_ASSET_MAP = {
    "mirror of kalandra": "mirror.png",
    "hinekora's lock": "hinekoras-lock.png",
    "divine orb": "divine.png",
    "perfect jeweller's orb": "perfect-jewellers-orb.png",
    "greater jeweller's orb": "greater-jewellers-orb.png",
    "lesser jeweller's orb": "lesser-jewellers-orb.png",
    "fracturing orb": "fracturing-orb.png",
    "perfect exalted orb": "perfect-exalted-orb.png",
    "greater exalted orb": "greater-exalted-orb.png",
    "exalted orb": "exalted.png",
    "perfect chaos orb": "perfect-chaos-orb.png",
    "greater chaos orb": "greater-chaos-orb.png",
    "chaos orb": "chaos.png",
    "orb of annulment": "annul.png",
    "orb of chance": "chance.png",
    "chance shard": "chance-shard.png",
    "gemcutter's prism": "gcp.png",
    "perfect regal orb": "perfect-regal-orb.png",
    "greater regal orb": "greater-regal-orb.png",
    "regal orb": "regal.png",
    "regal shard": "regal-shard.png",
    "vaal orb": "vaal.png",
    "orb of alchemy": "alch.png",
    "glassblower's bauble": "bauble.png",
    "artificer's orb": "artificers.png",
    "artificer's shard": "artificers-shard.png",
    "arcanist's etcher": "etcher.png",
    "blacksmith's whetstone": "whetstone.png",
    "armourer's scrap": "scrap.png",
    "perfect orb of augmentation": "perfect-orb-of-augmentation.png",
    "greater orb of augmentation": "greater-orb-of-augmentation.png",
    "orb of augmentation": "aug.png",
    "perfect orb of transmutation": "perfect-orb-of-transmutation.png",
    "greater orb of transmutation": "greater-orb-of-transmutation.png",
    "orb of transmutation": "transmute.png",
    "transmutation shard": "transmutation-shard.png",
    "scroll of wisdom": "wisdom.png"
  };

  const CATEGORY_ASSET_MAP = {
    weapons: "../assets/gear/weapon.png",
    offhand: "../assets/gear/offhand.png",
    helmets: "../assets/gear/helmet.png",
    body_armours: "../assets/gear/body.png",
    gloves: "../assets/gear/gloves.png",
    boots: "../assets/gear/boots.png",
    rings: "../assets/gear/ring.png",
    amulets: "../assets/gear/amulet.png",
    belts: "../assets/gear/belt.png",
    jewels: "../assets/gear/jewel.png",
    currency: "../assets/currency/divine.png",
    essences_omens: "../assets/currency/annul.png",
    runes: "../assets/currency/artificers.png",
    keys: "../assets/currency/cryptic-key.png"
  };

  const E = () => root.PoeFilterEngine;
  const $ = id => document.getElementById(id);
  const tr = (en, fallback) => (root.PoeI18n?.t ? root.PoeI18n.t(en, fallback) : en);

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function rgbaToCss(arr, fallback) {
    if (!Array.isArray(arr) || arr.length < 3) return fallback;
    const r = Math.max(0, Math.min(255, Number(arr[0]) || 0));
    const g = Math.max(0, Math.min(255, Number(arr[1]) || 0));
    const b = Math.max(0, Math.min(255, Number(arr[2]) || 0));
    const a = Number.isFinite(Number(arr[3])) ? Math.max(0, Math.min(255, Number(arr[3]))) / 255 : 1;
    return `rgba(${r}, ${g}, ${b}, ${a.toFixed(2)})`;
  }

  function rgbToHex(arr, fallback = '#ffffff') {
    if (!Array.isArray(arr) || arr.length < 3) return fallback;
    return '#' + arr.slice(0, 3).map(v => Math.max(0, Math.min(255, Math.round(Number(v) || 0))).toString(16).padStart(2, '0')).join('');
  }

  function hexToRgba(hex, alpha = 255) {
    const clean = String(hex || '#ffffff').replace('#', '');
    if (clean.length < 6) return [255, 255, 255, alpha];
    return [parseInt(clean.slice(0, 2), 16), parseInt(clean.slice(2, 4), 16), parseInt(clean.slice(4, 6), 16), Math.max(0, Math.min(255, Number(alpha) || 255))];
  }

  // Honest synthesized WebAudio tone preview (PoE 2's actual audio bank plays inside the game client)
  let sharedAudioCtx = null;
  function playPreviewTone(soundId = 6, vol = 200) {
    const id = Math.max(1, Math.min(16, Number(soundId) || 1));
    const AudioCtx = root.AudioContext || root.webkitAudioContext;
    if (!AudioCtx) return;
    try {
      if (!sharedAudioCtx) sharedAudioCtx = new AudioCtx();
      if (sharedAudioCtx.state === 'suspended') sharedAudioCtx.resume();
      const now = sharedAudioCtx.currentTime;
      const osc = sharedAudioCtx.createOscillator();
      const gain = sharedAudioCtx.createGain();
      const freqs = [523, 587, 659, 698, 784, 880, 987, 1046, 440, 493, 554, 622, 740, 830, 932, 1174];
      const baseFreq = freqs[(id - 1) % freqs.length];
      osc.type = id === 6 ? 'triangle' : (id >= 10 ? 'sine' : 'sawtooth');
      osc.frequency.setValueAtTime(baseFreq, now);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * (id === 6 ? 1.5 : 1.18), now + 0.22);
      const gainLevel = Math.min(0.22, Math.max(0.03, (Number(vol) || 180) / 1400));
      gain.gain.setValueAtTime(gainLevel, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
      osc.connect(gain);
      gain.connect(sharedAudioCtx.destination);
      osc.start(now);
      osc.stop(now + 0.29);
    } catch {}
  }

  const state = {
    initialized: false,
    baseRawText: '',
    baseAst: null,
    catalogueItems: [],
    validRegistrySet: new Set(),
    iconCache: new Map(),
    catalogEntries: [],
    store: null,
    compiled: null,
    conflicts: [],
    diff: null,
    folderInfo: null,
    activeSubtab: 'editor',
    activeStylePane: 'currency-board',
    selectedCategory: 'all',
    searchQuery: '',
    visFilter: 'all',
    tierFilter: 'all',
    page: 1,
    multiSelect: false,
    selectedItems: new Set(),
    activeItemKey: '',
    inspectorScope: 'item',
    simMode: 'ground',
    simScenarioId: 'endgame',
    simAreaLevel: 80,
    simShowHidden: false,
    simCompareMode: true,
    simClipboardText: '',
    simSelectedTrace: null,
    compareProfileId: '',
    rawEditorOpen: false,
    rawSearchPos: 0,
    undoStack: [],
    redoStack: [],
    buildSyncOpts: { minIlvl: 82, includeLeveling: false }
  };

  function getActiveProfile() {
    if (!state.store?.profiles?.length) return null;
    return state.store.profiles.find(p => p.id === state.store.activeProfileId) || state.store.profiles[0];
  }

  function loadStore() {
    let raw = null;
    try { raw = JSON.parse(localStorage.getItem(STORE_KEY) || 'null'); } catch {}
    const legacyRaw = localStorage.getItem('poe2-profiles');
    state.store = E().migrateLegacyProfiles(legacyRaw, raw);
    saveStore();
  }

  function saveStore() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(state.store)); } catch {}
  }

  function snapshotForUndo() {
    const prof = getActiveProfile();
    if (!prof) return;
    state.undoStack.push(JSON.stringify(prof));
    if (state.undoStack.length > 60) state.undoStack.shift();
    state.redoStack = [];
    updateUndoRedoButtons();
  }

  function applyProfileSnapshot(jsonStr) {
    const parsed = JSON.parse(jsonStr);
    const idx = state.store.profiles.findIndex(p => p.id === state.store.activeProfileId);
    if (idx >= 0) state.store.profiles[idx] = parsed;
    saveStore();
    recomputeAll();
    renderCurrentView();
  }

  function undo() {
    if (!state.undoStack.length) return;
    const prof = getActiveProfile();
    if (prof) state.redoStack.push(JSON.stringify(prof));
    const prev = state.undoStack.pop();
    applyProfileSnapshot(prev);
    setMsg(tr('Undid last filter change.', 'Son filtre değişikliği geri alındı.'));
  }

  function redo() {
    if (!state.redoStack.length) return;
    const prof = getActiveProfile();
    if (prof) state.undoStack.push(JSON.stringify(prof));
    const next = state.redoStack.pop();
    applyProfileSnapshot(next);
    setMsg(tr('Redid filter change.', 'Filtre değişikliği yinelendi.'));
  }

  function updateUndoRedoButtons() {
    const u = $('lf-undo-btn');
    const r = $('lf-redo-btn');
    if (u) u.disabled = state.undoStack.length === 0;
    if (r) r.disabled = state.redoStack.length === 0;
  }

  function setMsg(text, isWarn = false) {
    const el = $('filter-message');
    if (!el) return;
    el.textContent = text || '';
    el.classList.toggle('is-warn', Boolean(isWarn));
  }

  function inferGearAssetByClassOrName(itemClass = '', name = '') {
    const cls = `${itemClass} ${name}`.toLowerCase();
    if (/ring\b|signet/.test(cls)) return '../assets/gear/ring.png';
    if (/amulet|talisman/.test(cls)) return '../assets/gear/amulet.png';
    if (/belt|sash/.test(cls)) return '../assets/gear/belt.png';
    if (/helmet|helm|crown|hood|circlet|mask|cap/.test(cls)) return '../assets/gear/helmet.png';
    if (/body armour|cuirass|plate|robe|jacket|coat|vest|mail|brigandine/.test(cls)) return '../assets/gear/body.png';
    if (/glove|gauntlet|mitts|bracer/.test(cls)) return '../assets/gear/gloves.png';
    if (/boot|greave|sabaton|slipper|shoe/.test(cls)) return '../assets/gear/boots.png';
    if (/shield|quiver|foci|focus|buckler|targe/.test(cls)) return '../assets/gear/offhand.png';
    if (/bow\b|crossbow/.test(cls)) return '../assets/gear/bow.png';
    if (/wand\b/.test(cls)) return '../assets/gear/wand.png';
    if (/sceptre/.test(cls)) return '../assets/gear/sceptre.png';
    if (/dagger/.test(cls)) return '../assets/gear/dagger.png';
    if (/sword|greatsword|blade|sledge|mace|axe|maul|spear|quarterstaff|staff|flail/.test(cls)) return '../assets/gear/weapon.png';
    if (/jewel/.test(cls)) return '../assets/gear/jewel.png';
    if (/tablet/.test(cls)) return '../assets/gear/jewel.png';
    return '';
  }

  function resolveItemIconUrl(entryOrName, categoryId = '') {
    const name = typeof entryOrName === 'string' ? entryOrName : (entryOrName?.name || '');
    const cat = typeof entryOrName === 'string' ? categoryId : (entryOrName?.categoryId || categoryId || '');
    const itemClass = typeof entryOrName === 'object' ? (entryOrName?.itemClass || '') : '';
    const lc = String(name || '').trim().toLowerCase();
    if (CURRENCY_ASSET_MAP[lc]) return `../assets/currency/${CURRENCY_ASSET_MAP[lc]}`;
    if (state.iconCache.has(lc)) return state.iconCache.get(lc);
    const gearAsset = inferGearAssetByClassOrName(itemClass, name);
    if (gearAsset) return gearAsset;
    if (CATEGORY_ASSET_MAP[cat]) return CATEGORY_ASSET_MAP[cat];
    return '../assets/gear/jewel.png';
  }

  let pendingIconTimer = null;
  function queueBatchIconResolution(entries) {
    if (!root.poeCompanion?.resolveBuildIcons || !entries?.length) return;
    const missing = [];
    for (const e of entries) {
      const lc = e.name.toLowerCase();
      if (CURRENCY_ASSET_MAP[lc] || state.iconCache.has(lc)) continue;
      missing.push(e.name);
      if (missing.length >= 40) break;
    }
    if (!missing.length) return;
    clearTimeout(pendingIconTimer);
    pendingIconTimer = setTimeout(async () => {
      try {
        const res = await root.poeCompanion.resolveBuildIcons(missing);
        let updated = false;
        for (const [k, url] of Object.entries(res || {})) {
          if (url) {
            state.iconCache.set(k.toLowerCase(), url);
            updated = true;
          }
        }
        if (updated && state.activeSubtab === 'editor') renderItemsListOnly();
      } catch {}
    }, 120);
  }

  function recomputeAll() {
    const prof = getActiveProfile();
    if (!state.baseAst || !prof) return;
    state.compiled = E().compileFilter(state.baseAst, {
      originalRawText: state.baseRawText,
      itemOverrides: prof.itemOverrides,
      ruleOverrides: prof.ruleOverrides,
      customRules: prof.customRules,
      buildRules: prof.buildRules,
      strictness: prof.strictness
    });
    state.catalogEntries = E().buildFilterCatalog(state.baseAst, state.catalogueItems, prof.itemOverrides);
    state.conflicts = E().detectFilterConflicts(state.compiled.compiledRules, state.validRegistrySet.size ? state.validRegistrySet : null);
    state.diff = E().computeProfileDiff(state.baseAst, prof);
    if (!state.activeItemKey && state.catalogEntries.length) {
      const divine = state.catalogEntries.find(x => x.name === 'Divine Orb');
      state.activeItemKey = (divine || state.catalogEntries[0]).name;
    }
    renderToolbarMeta();
  }

  function getEntryEffectiveEval(entry) {
    const prof = getActiveProfile();
    const compiledRules = state.compiled?.compiledRules || state.baseAst?.rules || [];
    const isGear = ['weapons', 'body_armours', 'helmets', 'gloves', 'boots', 'offhand', 'jewellery'].includes(entry.categoryId);
    const evalRes = E().evaluateItemAgainstFilter(compiledRules, {
      baseType: entry.name,
      name: entry.name,
      itemClass: entry.itemClass || '',
      rarity: entry.rarity || 'Normal',
      itemLevel: 82,
      areaLevel: prof?.strictness === 'campaign' ? 35 : 80,
      stackSize: 1,
      identified: isGear ? false : undefined,
      unidentifiedTier: isGear ? 1 : undefined,
      waystoneTier: entry.categoryId === 'waystones' ? 15 : undefined
    });
    const ov = prof?.itemOverrides?.[entry.name] || prof?.itemOverrides?.[entry.key] || null;
    const matchedBase = state.baseAst?.rules?.find(r => entry.rules.some(er => er.ruleId === r.ruleId)) || null;
    const tier = ov?.tier || evalRes.terminalRule?.tier || entry.tiers[0] || 'Standard';
    const isCustomized = Boolean(ov && ((ov.visibility && ov.visibility !== 'Inherit') || ov.tier || ov.actionsPatch || ov.conditionsPatch));
    return { evalRes, ov, matchedBase, tier, isCustomized };
  }

  function buildLootBadgeStyleAttr(style) {
    const s = style || {};
    const fs = Math.max(11, Math.min(20, Math.round((Number(s.fontSize) || 32) * 0.42)));
    const text = rgbaToCss(s.textColor, '#e8eaf0');
    const border = rgbaToCss(s.borderColor, 'rgba(216,178,106,0.5)');
    const bg = rgbaToCss(s.bgColor, 'rgba(18,20,28,0.92)');
    return `font-size:${fs}px;color:${text};border-color:${border};background:${bg};`;
  }

  function renderToolbarMeta() {
    const prof = getActiveProfile();
    if (!prof) return;
    $('lf-base-version-badge').textContent = prof.baseVersion || 'Conquerors V3.9';

    const pSel = $('lf-profile-select');
    if (pSel) {
      const visibleProfiles = state.store.profiles.filter(p => !p.archived || p.id === prof.id);
      pSel.innerHTML = visibleProfiles.map(p => `<option value="${esc(p.id)}" ${p.id === prof.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('');
    }

    const sSel = $('lf-strictness-select');
    if (sSel) {
      sSel.innerHTML = E().STRICTNESS_PROFILES.map(sp => `<option value="${esc(sp.id)}" ${sp.id === prof.strictness ? 'selected' : ''}>${esc(sp.label)}</option>`).join('');
    }

    const activeBuild = root.getActiveBuildForFilter ? root.getActiveBuildForFilter() : null;
    const bPill = $('lf-active-build-pill');
    if (bPill) {
      if (activeBuild?.name) {
        bPill.textContent = `${activeBuild.name}`;
        bPill.classList.add('has-build');
      } else if (prof.linkedBuild) {
        bPill.textContent = prof.linkedBuild;
        bPill.classList.add('has-build');
      } else {
        bPill.textContent = tr('No active build', 'Aktif build yok');
        bPill.classList.remove('has-build');
      }
    }

    const chPill = $('lf-changes-pill');
    const cCount = state.diff?.totalChanges || 0;
    const seriousConflicts = state.conflicts.filter(c => c.severity === 'Critical' || c.severity === 'Error').length;
    if (chPill) {
      const suffix = seriousConflicts > 0 ? ` · ${seriousConflicts} !` : '';
      chPill.textContent = `${cCount} ${tr('changes', 'değişiklik')}${suffix}`;
      chPill.classList.toggle('has-changes', cCount > 0);
      chPill.classList.toggle('has-errors', seriousConflicts > 0);
    }
    const cBadge = $('lf-conflict-badge');
    if (cBadge) {
      if (seriousConflicts > 0) {
        cBadge.textContent = String(seriousConflicts);
        cBadge.hidden = false;
      } else {
        cBadge.hidden = true;
      }
    }
    updateUndoRedoButtons();
  }

  function filteredCatalogEntries() {
    const prof = getActiveProfile();
    const q = state.searchQuery.trim().toLowerCase();
    const favSet = new Set((prof?.favorites || []).map(x => x.toLowerCase()));
    const buildBases = new Set((prof?.buildRules || []).flatMap(r => (r.conditions?.BaseType?.values || []).map(v => v.toLowerCase())));
    const conflictItems = new Set(state.conflicts.filter(c => c.severity !== 'Info' && c.item).map(c => c.item.toLowerCase()));

    return state.catalogEntries.filter(entry => {
      if (q && !entry.name.toLowerCase().includes(q) && !entry.itemClass.toLowerCase().includes(q) && !entry.categoryId.toLowerCase().includes(q)) return false;
      if (state.selectedCategory === 'favorites' && !favSet.has(entry.key)) return false;
      else if (state.selectedCategory === 'customized' && !prof?.itemOverrides?.[entry.name] && !prof?.itemOverrides?.[entry.key]) return false;
      else if (state.selectedCategory === 'build_focus' && !buildBases.has(entry.key)) return false;
      else if (state.selectedCategory === 'conflicts' && !conflictItems.has(entry.key)) return false;
      else if (state.selectedCategory === 'hidden') {
        const eff = getEntryEffectiveEval(entry);
        if (eff.evalRes.finalVisibility !== 'Hide') return false;
      } else if (!['all', 'favorites', 'customized', 'hidden', 'build_focus', 'conflicts'].includes(state.selectedCategory)) {
        if (entry.categoryId !== state.selectedCategory) return false;
      }
      if (state.visFilter !== 'all' || state.tierFilter !== 'all') {
        const eff = getEntryEffectiveEval(entry);
        if (state.visFilter === 'customized' && !eff.isCustomized) return false;
        if ((state.visFilter === 'Show' || state.visFilter === 'Hide') && eff.evalRes.finalVisibility !== state.visFilter) return false;
        if (state.tierFilter !== 'all' && eff.tier !== state.tierFilter) return false;
      }
      return true;
    });
  }

  function renderCategoryList() {
    const el = $('lf-cat-list');
    if (!el) return;
    const prof = getActiveProfile();
    const favCount = (prof?.favorites || []).length;
    const ovCount = Object.keys(prof?.itemOverrides || {}).length;
    const buildCount = (prof?.buildRules || []).length;
    const confCount = state.conflicts.filter(c => c.severity !== 'Info').length;

    const counts = new Map();
    for (const e of state.catalogEntries) counts.set(e.categoryId, (counts.get(e.categoryId) || 0) + 1);

    const smart = [
      { id: 'all', label: tr('All Items', 'Tüm Eşyalar'), count: state.catalogEntries.length },
      { id: 'favorites', label: tr('Favorites ★', 'Favoriler ★'), count: favCount },
      { id: 'customized', label: tr('Customized', 'Özelleştirilen'), count: ovCount },
      { id: 'hidden', label: tr('Hidden Items', 'Gizlenenler'), count: '·' },
      { id: 'build_focus', label: tr('Build Focus', 'Build Hedefi'), count: buildCount },
      { id: 'conflicts', label: tr('Conflicts', 'Çakışmalar'), count: confCount }
    ];

    const smartHtml = smart.map(c => `
      <button type="button" class="lf-cat-btn ${state.selectedCategory === c.id ? 'active' : ''}" data-lf-cat="${esc(c.id)}">
        <span>${esc(c.label)}</span>
        <small class="no-i18n">${esc(c.count)}</small>
      </button>`).join('');

    const catHtml = E().FILTER_CATEGORIES
      .filter(c => counts.get(c.id) > 0)
      .map(c => `
        <button type="button" class="lf-cat-btn ${state.selectedCategory === c.id ? 'active' : ''}" data-lf-cat="${esc(c.id)}">
          <span>${esc(tr(c.label, c.label))}</span>
          <small class="no-i18n">${counts.get(c.id) || 0}</small>
        </button>`).join('');

    el.innerHTML = `<div class="lf-cat-group">${smartHtml}</div><div class="lf-cat-sep"></div><div class="lf-cat-group">${catHtml}</div>`;
  }

  function renderItemsListOnly() {
    const listEl = $('lf-item-list');
    if (!listEl) return;
    const prof = getActiveProfile();
    const favSet = new Set((prof?.favorites || []).map(x => x.toLowerCase()));
    const matches = filteredCatalogEntries();
    const totalPages = Math.max(1, Math.ceil(matches.length / PAGE_SIZE));
    if (state.page > totalPages) state.page = totalPages;
    const start = (state.page - 1) * PAGE_SIZE;
    const slice = matches.slice(start, start + PAGE_SIZE);
    queueBatchIconResolution(slice);

    $('lf-items-count').textContent = `${matches.length} ${tr('items matched', 'eşya listelendi')}`;
    $('lf-page-num').textContent = `${state.page} / ${totalPages}`;
    $('lf-prev-page').disabled = state.page <= 1;
    $('lf-next-page').disabled = state.page >= totalPages;

    const bulkBar = $('lf-bulk-bar');
    if (bulkBar) {
      bulkBar.hidden = !state.multiSelect;
      $('lf-bulk-count').textContent = `${state.selectedItems.size} ${tr('selected', 'seçili')}`;
    }

    if (!slice.length) {
      listEl.innerHTML = `<div class="empty">${tr('No items matched your current search or category filters.', 'Arama veya kategori filtresine uyan eşya bulunamadı.')}</div>`;
      return;
    }

    listEl.innerHTML = slice.map(entry => {
      const eff = getEntryEffectiveEval(entry);
      const isActive = state.activeItemKey === entry.name;
      const isChecked = state.selectedItems.has(entry.name);
      const isFav = favSet.has(entry.key);
      const vis = eff.evalRes.finalVisibility;
      const iconUrl = resolveItemIconUrl(entry);
      return `
        <div class="lf-item-row ${state.multiSelect ? 'has-check' : ''} ${isActive ? 'active' : ''} ${vis === 'Hide' ? 'is-hidden-item' : ''}" data-lf-item="${esc(entry.name)}">
          ${state.multiSelect ? `<input type="checkbox" class="lf-item-chk" data-lf-check="${esc(entry.name)}" ${isChecked ? 'checked' : ''} aria-label="${esc(entry.name)}">` : ''}
          <img class="lf-item-icon" src="${esc(iconUrl)}" alt="" loading="lazy" onerror="this.src='../assets/gear/jewel.png'">
          <div class="lf-item-main">
            <div class="lf-item-title">
              <span class="lf-canonical no-i18n">${esc(entry.name)}</span>
              ${eff.isCustomized ? `<span class="lf-mod-tag">${tr('Edited', 'Düzenli')}</span>` : ''}
            </div>
            <div class="lf-item-sub no-i18n">${esc(entry.itemClass || entry.categoryId)} · ${entry.rules.length} ${tr('rule', 'kural')}</div>
          </div>
          <div class="lf-item-preview">
            <span class="lf-drop-chip no-i18n" style="${buildLootBadgeStyleAttr(eff.evalRes.effectiveStyle)}">${esc(entry.name)}</span>
          </div>
          <div class="lf-item-badges">
            <span class="lf-tier-pill lf-tier-${esc(eff.tier.replace('+', 'p'))} no-i18n">${esc(eff.tier)}</span>
            <span class="lf-vis-pill ${vis === 'Hide' ? 'hide' : 'show'}">${esc(vis === 'Hide' ? tr('Hidden', 'Gizli') : tr('Show', 'Göster'))}</span>
            <button type="button" class="lf-fav-btn ${isFav ? 'active' : ''}" data-lf-fav="${esc(entry.name)}" title="${tr('Toggle favorite', 'Favorilere ekle/çıkar')}">${isFav ? '★' : '☆'}</button>
          </div>
        </div>`;
    }).join('');
  }

  function renderInspector() {
    const el = $('lf-inspector-content');
    if (!el) return;
    const entry = state.catalogEntries.find(e => e.name === state.activeItemKey);
    if (!entry) {
      el.innerHTML = `<div class="lf-empty-inspector"><h4>${tr('Select an item to edit', 'Düzenlemek için bir eşya seçin')}</h4><p>${tr('Choose any BaseType or currency on the left to inspect its active rule, change colors, configure sounds, or test it in the simulator.', 'Sol listeden herhangi bir eşya veya birim seçerek kuralını inceleyebilir, renk/ses ayarı yapabilir veya simülatörde deneyebilirsiniz.')}</p></div>`;
      return;
    }

    const prof = getActiveProfile();
    const eff = getEntryEffectiveEval(entry);
    const term = eff.evalRes.terminalRule;
    const style = eff.evalRes.effectiveStyle || E().getTierStyleActions(eff.tier);
    const ov = eff.ov || {};
    const visMode = ov.visibility || 'Inherit';
    const cond = ov.conditionsPatch || {};
    const minIlvl = cond.ItemLevel?.values?.[0] || '';
    const minStack = cond.StackSize?.values?.[0] || '';
    const rarityVal = cond.Rarity?.values?.[0] || '';
    const minWt = cond.WaystoneTier?.values?.[0] || '';
    const corrVal = cond.Corrupted?.values?.[0] || '';
    const textAlpha = style.textColor?.[3] ?? 255;
    const borderAlpha = style.borderColor?.[3] ?? 255;
    const bgAlpha = style.bgColor?.[3] ?? 235;
    const beamVal = style.beam || '';
    const iconVal = style.minimapIcon || '';
    const soundId = Number(style.soundId) || 0;
    const soundVol = Number(style.soundVol) || 200;
    const iconUrl = resolveItemIconUrl(entry);

    const soundOpts = [
      `<option value="0" ${soundId === 0 ? 'selected' : ''}>${tr('Silent (No Sound)', 'Sessiz (Ses Yok)')}</option>`,
      ...Array.from({ length: 16 }, (_, idx) => {
        const id = idx + 1;
        return `<option value="${id}" ${soundId === id ? 'selected' : ''}>Sound ${id}${id === 6 ? ' (S-Tier)' : ''}${id === 12 ? ' (Craft)' : ''}</option>`;
      })
    ].join('');

    const beamOpts = ['', 'Red', 'White', 'Orange', 'Yellow', 'Green', 'Blue', 'Purple', 'Red Temp', 'Yellow Temp', 'Cyan Temp', 'Purple Temp']
      .map(b => `<option value="${esc(b)}" ${beamVal === b ? 'selected' : ''}>${esc(b || tr('None', 'Yok'))}</option>`).join('');

    const mmOpts = ['', '0 Red Star', '0 Orange Circle', '0 Red Diamond', '1 Yellow Circle', '1 Yellow Diamond', '1 Green Diamond', '1 Cyan Square', '2 White Circle', '2 Purple Circle']
      .map(m => `<option value="${esc(m)}" ${iconVal === m ? 'selected' : ''}>${esc(m || tr('None', 'Yok'))}</option>`).join('');

    const tierOpts = ['S+', 'S', 'A', 'B', 'C', 'D', 'Hidden']
      .map(t => `<option value="${t}" ${eff.tier === t ? 'selected' : ''}>${t}</option>`).join('');

    const termRuleObj = term ? (state.compiled?.compiledRules || state.baseAst?.rules || []).find(r => r.ruleId === term.ruleId) : null;
    const termCondSummary = termRuleObj
      ? Object.entries(termRuleObj.conditions || {})
          .filter(([k]) => k !== 'BaseType')
          .map(([k, v]) => `${k} ${v.op || ''} ${(v.values || []).join(' ')}`.trim())
          .join(' · ')
      : '';

    el.innerHTML = `
      <div class="lf-insp-head">
        <img class="lf-insp-icon" src="${esc(iconUrl)}" alt="" onerror="this.src='../assets/gear/jewel.png'">
        <div class="lf-insp-title-wrap">
          <h3 class="lf-canonical no-i18n">${esc(entry.name)}</h3>
          <div class="lf-insp-sub no-i18n">${esc(entry.itemClass || entry.categoryId)} · ${esc(term?.sectionTitle || 'Conquerors V3.9')}</div>
        </div>
      </div>

      <div class="lf-insp-live-box">
        <span class="lf-insp-live-label">${tr('In-Game Drop Preview', 'Oyun İçi Görünüm Önizleme')}</span>
        <span class="lf-drop-chip large no-i18n" id="lf-insp-live-chip" style="${buildLootBadgeStyleAttr(style)}">${esc(entry.name)}</span>
        <small class="hint no-i18n">${term ? `${term.visibility} · ${term.startLine ? `Line ${term.startLine}` : tr('Top Priority', 'En Üst Öncelik')} (${term.sourceLayer})` : tr('Default fallback rule', 'Varsayılan fallback kuralı')}</small>
        ${termCondSummary ? `<small class="hint no-i18n">${tr('Active Conditions:', 'Aktif Koşullar:')} ${esc(termCondSummary)}</small>` : ''}
      </div>

      <div class="lf-insp-section">
        <label>${tr('Edit Scope', 'Düzenleme Kapsamı')}
          <select id="lf-insp-scope">
            <option value="item" ${state.inspectorScope === 'item' ? 'selected' : ''}>${tr('Selected Item Only', 'Yalnızca Seçili Eşya')}</option>
            ${state.selectedItems.size > 1 ? `<option value="selected" ${state.inspectorScope === 'selected' ? 'selected' : ''}>${tr('All Selected Items', 'Tüm Seçili Eşyalar')} (${state.selectedItems.size})</option>` : ''}
            <option value="rule" ${state.inspectorScope === 'rule' && term ? 'selected' : ''} ${!term ? 'disabled' : ''}>${tr('Shared Base Rule', 'Ortak Taban Kuralı')}</option>
          </select>
        </label>
        <div class="two">
          <label>${tr('Visibility', 'Görünürlük')}
            <select id="lf-insp-vis">
              <option value="Inherit" ${visMode === 'Inherit' ? 'selected' : ''}>${tr('Inherit Base', 'Tabandan Al')}</option>
              <option value="Show" ${visMode === 'Show' ? 'selected' : ''}>${tr('Always Show', 'Her Zaman Göster')}</option>
              <option value="Hide" ${visMode === 'Hide' ? 'selected' : ''}>${tr('Hide', 'Gizle')}</option>
            </select>
          </label>
          <label>${tr('Visual Tier', 'Görünüm Katmanı')}
            <select id="lf-insp-tier">${tierOpts}</select>
          </label>
        </div>
        <button type="button" class="secondary compact-btn full-btn" id="lf-insp-apply-tier">${tr('Apply Tier Palette Style', 'Katman Paletini Uygula')}</button>
      </div>

      <div class="lf-insp-section">
        <h4>${tr('Visual Style & Effects', 'Görünüm & Efektler')}</h4>
        <div class="two">
          <label>${tr('Font Size (18–45)', 'Yazı Boyutu (18–45)')}
            <input type="number" id="lf-insp-fontsize" min="18" max="45" value="${Number(style.fontSize) || 34}">
          </label>
          <label>${tr('Drop Sound', 'Düşme Sesi')}
            <select id="lf-insp-sound">${soundOpts}</select>
          </label>
        </div>
        <div class="two">
          <label>${tr('Sound Volume', 'Ses Düzeyi')}
            <input type="range" id="lf-insp-sound-vol" min="0" max="300" value="${soundVol}">
          </label>
          <div class="lf-sound-test-row">
            <button type="button" class="secondary compact-btn" id="lf-insp-test-sound" title="Synthesized browser preview; real PoE 2 sounds play in-game">${tr('Preview Tone (Synth)', 'Önizleme Sesi (Sentetik)')}</button>
          </div>
        </div>
        <div class="lf-color-grid">
          <label>${tr('Text', 'Metin')} <input type="color" id="lf-insp-text-color" value="${rgbToHex(style.textColor, '#ffffff')}"><input type="range" id="lf-insp-text-alpha" min="0" max="255" value="${textAlpha}" title="Opacity"></label>
          <label>${tr('Border', 'Çerçeve')} <input type="color" id="lf-insp-border-color" value="${rgbToHex(style.borderColor, '#d8b26a')}"><input type="range" id="lf-insp-border-alpha" min="0" max="255" value="${borderAlpha}" title="Opacity"></label>
          <label>${tr('Bg', 'Arka Plan')} <input type="color" id="lf-insp-bg-color" value="${rgbToHex(style.bgColor, '#141720')}"><input type="range" id="lf-insp-bg-alpha" min="0" max="255" value="${bgAlpha}" title="Opacity"></label>
        </div>
        <div class="two">
          <label>${tr('Minimap Icon', 'Mini Harita İkonu')}
            <select id="lf-insp-icon">${mmOpts}</select>
          </label>
          <label>${tr('Light Beam', 'Işık Sütunu')}
            <select id="lf-insp-beam">${beamOpts}</select>
          </label>
        </div>
        <div class="lf-custom-sound-row">
          <span class="hint no-i18n">${style.customSound ? `${tr('Custom Audio:', 'Özel Ses:')} ${esc(style.customSound)}` : tr('Optional custom .mp3/.wav file', 'İsteğe bağlı özel .mp3/.wav dosyası')}</span>
          <button type="button" class="secondary compact-btn" id="lf-insp-custom-sound">${tr('Pick Audio…', 'Ses Seç…')}</button>
        </div>
      </div>

      <div class="lf-insp-section">
        <h4>${tr('Rule Conditions', 'Kural Koşulları')}</h4>
        <div class="three">
          <label>${tr('Min iLvl', 'Min iLvl')}<input type="number" id="lf-insp-ilvl" min="1" max="100" placeholder="—" value="${esc(minIlvl)}"></label>
          <label>${tr('Min Stack', 'Min Yığın')}<input type="number" id="lf-insp-stack" min="1" max="999" placeholder="—" value="${esc(minStack)}"></label>
          <label>${tr('Waystone ≥', 'Waystone ≥')}<input type="number" id="lf-insp-wt" min="1" max="20" placeholder="—" value="${esc(minWt)}"></label>
        </div>
        <div class="two">
          <label>${tr('Rarity ≥', 'Nadirlik ≥')}
            <select id="lf-insp-rarity">
              <option value="">${tr('Any', 'Fark Etmez')}</option>
              <option value="Normal" ${rarityVal === 'Normal' ? 'selected' : ''}>Normal</option>
              <option value="Magic" ${rarityVal === 'Magic' ? 'selected' : ''}>Magic</option>
              <option value="Rare" ${rarityVal === 'Rare' ? 'selected' : ''}>Rare</option>
              <option value="Unique" ${rarityVal === 'Unique' ? 'selected' : ''}>Unique</option>
            </select>
          </label>
          <label>${tr('Corrupted', 'Corrupted')}
            <select id="lf-insp-corrupted">
              <option value="">${tr('Any', 'Fark Etmez')}</option>
              <option value="True" ${corrVal === 'True' ? 'selected' : ''}>True</option>
              <option value="False" ${corrVal === 'False' ? 'selected' : ''}>False</option>
            </select>
          </label>
        </div>
      </div>

      <div class="lf-insp-actions">
        <button type="button" class="primary compact-btn" id="lf-insp-save">${tr('Apply Item Edit', 'Düzenlemeyi Uygula')}</button>
        <button type="button" class="secondary compact-btn" id="lf-insp-sim">${tr('Test in Simulator', 'Simülatörde Dene')}</button>
        <button type="button" class="secondary compact-btn" id="lf-insp-reset" ${!eff.isCustomized ? 'disabled' : ''}>${tr('Reset Item', 'Varsayılana Dön')}</button>
      </div>
    `;
  }

  function collectInspectorPatch() {
    const style = {
      fontSize: Math.max(18, Math.min(45, Number($('lf-insp-fontsize')?.value) || 34)),
      textColor: hexToRgba($('lf-insp-text-color')?.value, $('lf-insp-text-alpha')?.value),
      borderColor: hexToRgba($('lf-insp-border-color')?.value, $('lf-insp-border-alpha')?.value),
      bgColor: hexToRgba($('lf-insp-bg-color')?.value, $('lf-insp-bg-alpha')?.value),
      soundId: Number($('lf-insp-sound')?.value) || 0,
      soundVol: Number($('lf-insp-sound-vol')?.value) || 200,
      minimapIcon: $('lf-insp-icon')?.value || '',
      beam: $('lf-insp-beam')?.value || ''
    };
    const condPatch = {};
    const ilvl = Number($('lf-insp-ilvl')?.value);
    if (ilvl > 0) condPatch.ItemLevel = { op: '>=', values: [ilvl] };
    const stack = Number($('lf-insp-stack')?.value);
    if (stack > 0) condPatch.StackSize = { op: '>=', values: [stack] };
    const wt = Number($('lf-insp-wt')?.value);
    if (wt > 0) condPatch.WaystoneTier = { op: '>=', values: [wt] };
    const rar = $('lf-insp-rarity')?.value;
    if (rar) condPatch.Rarity = { op: '>=', values: [rar] };
    const corr = $('lf-insp-corrupted')?.value;
    if (corr) condPatch.Corrupted = { op: '==', values: [corr] };
    return {
      visibility: $('lf-insp-vis')?.value || 'Inherit',
      tier: $('lf-insp-tier')?.value || '',
      actionsPatch: style,
      conditionsPatch: Object.keys(condPatch).length ? condPatch : null
    };
  }

  function applyInspectorEdit(useTierStyleOnly = false) {
    const prof = getActiveProfile();
    if (!prof || !state.activeItemKey) return;
    snapshotForUndo();
    const patch = collectInspectorPatch();
    if (useTierStyleOnly && patch.tier) {
      patch.actionsPatch = E().getTierStyleActions(patch.tier);
      if (patch.tier === 'Hidden') patch.visibility = 'Hide';
      else if (patch.visibility === 'Inherit') patch.visibility = 'Show';
    }
    const targets = state.inspectorScope === 'selected' && state.selectedItems.size > 1
      ? [...state.selectedItems]
      : [state.activeItemKey];

    if (state.inspectorScope === 'rule') {
      const entry = state.catalogEntries.find(e => e.name === state.activeItemKey);
      const eff = entry ? getEntryEffectiveEval(entry) : null;
      const ruleId = eff?.evalRes?.terminalRule?.ruleId || entry?.rules?.[0]?.ruleId;
      if (ruleId) {
        prof.ruleOverrides[ruleId] = {
          ...(prof.ruleOverrides[ruleId] || {}),
          visibility: patch.visibility !== 'Inherit' ? patch.visibility : undefined,
          actionsPatch: patch.actionsPatch,
          conditionsPatch: patch.conditionsPatch || undefined
        };
      }
    } else {
      for (const name of targets) {
        const entry = state.catalogEntries.find(e => e.name === name);
        const eff = entry ? getEntryEffectiveEval(entry) : null;
        const existing = prof.itemOverrides[name] || {};
        const isExplicitVis = patch.visibility === 'Show' || patch.visibility === 'Hide';
        prof.itemOverrides[name] = {
          ...existing,
          ruleId: isExplicitVis ? '' : (existing.ruleId || eff?.matchedBase?.ruleId || ''),
          visibility: patch.visibility,
          tier: patch.tier || existing.tier,
          actionsPatch: { ...(existing.actionsPatch || {}), ...patch.actionsPatch },
          conditionsPatch: patch.conditionsPatch || undefined
        };
      }
    }
    prof.lastModified = new Date().toISOString();
    saveStore();
    recomputeAll();
    renderCurrentView();
    setMsg(targets.length > 1
      ? `${tr('Updated', 'Güncellendi:')} ${targets.length} ${tr('items', 'eşya')}.`
      : `${tr('Saved filter edit for', 'Filtre ayarı kaydedildi:')} "${state.activeItemKey}".`);
  }

  function renderCurrencyBoard() {
    const el = $('lf-pane-currency-board');
    if (!el) return;
    const prof = getActiveProfile();
    const currencies = state.catalogEntries.filter(e =>
      CURRENCY_ASSET_MAP[e.key] ||
      String(e.itemClass || '').toLowerCase().includes('currency') ||
      /\b(orb|shard|splinter|infuser|prism|scrap|whetstone|etcher|bauble|scroll|mirror|annul|exalted|divine|chaos|regal|vaal)\b/i.test(e.name)
    );
    const tiers = ['S+', 'S', 'A', 'B', 'C', 'D', 'Hidden'];
    const grouped = new Map(tiers.map(t => [t, []]));
    for (const c of currencies) {
      const eff = getEntryEffectiveEval(c);
      const t = eff.evalRes.finalVisibility === 'Hide' ? 'Hidden' : (tiers.includes(eff.tier) ? eff.tier : 'C');
      grouped.get(t).push({ entry: c, eff });
    }

    const actionsEl = $('lf-style-actions');
    if (actionsEl) {
      actionsEl.innerHTML = `<button type="button" class="secondary compact-btn" id="lf-divine-red-btn">${tr('Apply Divine White/Red S+ Palette', 'Divine Beyaz/Kırmızı S+ Paleti Uygula')}</button>`;
    }

    el.innerHTML = `
      <div class="lf-board-intro">
        <p class="hint">${tr('Drag any currency orb into another tier or use its dropdown selector to move cleanly. Moving updates both visual tier style and sound cues in your profile.', 'Herhangi bir currency birimini sürükleyerek veya açılır listeden başka bir katmana taşıyın. Taşıma işlemi profilinizdeki görünüm ve ses stilini otomatik günceller.')}</p>
      </div>
      <div class="lf-tier-board">
        ${tiers.map(t => {
          const list = grouped.get(t) || [];
          return `
            <div class="lf-tier-col" data-lf-drop-tier="${t}">
              <div class="lf-tier-col-head">
                <span class="lf-tier-pill lf-tier-${t.replace('+', 'p')} no-i18n">${t}</span>
                <small class="no-i18n">${list.length}</small>
              </div>
              <div class="lf-tier-cards">
                ${list.slice(0, 36).map(({ entry, eff }) => `
                  <div class="lf-curr-card ${eff.isCustomized ? 'is-edited' : ''}" draggable="true" data-lf-drag-item="${esc(entry.name)}">
                    <img src="${esc(resolveItemIconUrl(entry))}" alt="" onerror="this.src='../assets/currency/chaos.png'">
                    <div class="lf-curr-card-body">
                      <span class="lf-canonical no-i18n">${esc(entry.name)}</span>
                      <div class="lf-curr-card-controls">
                        <span class="lf-drop-mini no-i18n" style="${buildLootBadgeStyleAttr(eff.evalRes.effectiveStyle)}">Aa</span>
                        <select class="lf-tier-move-sel" data-lf-move-tier="${esc(entry.name)}" aria-label="${esc(entry.name)} tier">
                          ${tiers.map(opt => `<option value="${opt}" ${opt === t ? 'selected' : ''}>${opt}</option>`).join('')}
                        </select>
                      </div>
                    </div>
                  </div>`).join('')}
              </div>
            </div>`;
        }).join('')}
      </div>
    `;
  }

  function renderThemeStudio() {
    const el = $('lf-pane-theme-studio');
    if (!el) return;
    const prof = getActiveProfile();
    const themes = [...E().THEME_PRESETS, ...(prof?.customThemes || [])];
    const selectedId = prof?.activeThemeId || themes[0].id;
    const activeTheme = themes.find(t => t.id === selectedId) || themes[0];
    const previewSample = { baseType: 'Divine Orb', name: 'Divine Orb', itemClass: 'Stackable Currency', rarity: 'Normal', itemLevel: 82 };
    const defaultEval = E().evaluateItemAgainstFilter(state.baseAst?.rules || [], previewSample);

    el.innerHTML = `
      <div class="lf-theme-grid">
        <div class="lf-theme-list">
          <h4>${tr('Reusable Style Themes', 'Yeniden Kullanılabilir Temalar')}</h4>
          ${themes.map(th => `
            <button type="button" class="lf-theme-card ${th.id === selectedId ? 'active' : ''}" data-lf-theme="${esc(th.id)}">
              <span class="lf-drop-chip no-i18n" style="${buildLootBadgeStyleAttr(th)}">${esc(th.label)}</span>
              <small class="no-i18n">${th.fontSize}px · Sound ${th.soundId || 'Muted'} · ${th.beam || 'No beam'}</small>
            </button>`).join('')}
        </div>
        <div class="lf-theme-apply">
          <h4>${tr('Comparative Theme Preview', 'Karşılaştırmalı Tema Önizleme')}</h4>
          <div class="lf-compare-drops">
            <div>
              <small>${tr('Conquerors V3.9 Default', 'Conquerors V3.9 Varsayılanı')}</small>
              <span class="lf-drop-chip large no-i18n" style="${buildLootBadgeStyleAttr(defaultEval.effectiveStyle)}">Divine Orb</span>
            </div>
            <div>
              <small>${tr('Selected Theme Preview', 'Seçili Tema Önizlemesi')}</small>
              <span class="lf-drop-chip large no-i18n" style="${buildLootBadgeStyleAttr(activeTheme)}">Divine Orb</span>
            </div>
          </div>
          <div class="two">
            <label>${tr('Target Tier to Apply', 'Uygulanacak Katman')}
              <select id="lf-theme-target-tier">
                <option value="S+">S+ Tier</option>
                <option value="S" selected>S Tier</option>
                <option value="A">A Tier</option>
                <option value="B">B Tier</option>
                <option value="C">C Tier</option>
              </select>
            </label>
            <label>${tr('Target Category', 'Uygulanacak Kategori')}
              <select id="lf-theme-target-cat">
                <option value="">${tr('Entire Tier (All Categories)', 'Tüm Katman (Bütün Kategoriler)')}</option>
                ${E().FILTER_CATEGORIES.map(c => `<option value="${esc(c.id)}">${esc(tr(c.label, c.label))}</option>`).join('')}
              </select>
            </label>
          </div>
          <div class="actions left-actions">
            <button type="button" class="primary compact-btn" id="lf-theme-apply-btn">${tr('Apply Theme to Selected Target', 'Temayı Hedefe Uygula')}</button>
            <button type="button" class="secondary compact-btn" id="lf-theme-dup-btn">${tr('Save as Custom Theme', 'Özel Tema Olarak Kaydet')}</button>
          </div>
        </div>
      </div>
    `;
  }

  function renderSoundStudio() {
    const el = $('lf-pane-sound-studio');
    if (!el) return;
    const missing = (state.folderInfo && state.compiled) ? [] : [];
    const lines = String(state.compiled?.text || '').split(/\r?\n/);
    const usedCustom = [...new Set(lines.map(l => (l.match(/CustomAlertSound(?:Optional)?\s+"([^"]+)"/i) || [])[1]).filter(Boolean))];

    el.innerHTML = `
      <div class="lf-sound-banner">
        <strong>${tr('Alert Sound Bank & Custom Audio', 'Uyarı Ses Bankası & Özel Ses Dosyaları')}</strong>
        <p class="hint">${tr('Buttons play a synthesized preview tone in the desktop app. Path of Exile 2 plays its authentic internal sound bank (1–16) or your custom .mp3/.wav files in-game.', 'Masaüstü uygulamasında önizleme olarak sentetik uyarı tonu çalar. Oyun içinde PoE 2\'nin kendi ses bankası (1–16) veya seçtiğiniz özel .mp3/.wav dosyaları çalınır.')}</p>
      </div>
      <div class="lf-sound-grid">
        ${Array.from({ length: 16 }, (_, idx) => {
          const id = idx + 1;
          return `
            <div class="lf-sound-tile">
              <div>
                <strong class="no-i18n">AlertSound ${id}</strong>
                <small class="hint">${id === 6 ? tr('S-Tier Peak Alert', 'S+ Zirve Uyarısı') : id === 1 ? tr('High Drop Chime', 'Yüksek Düşüş Sesi') : tr('Standard PoE 2 Sound', 'Standart PoE 2 Sesi')}</small>
              </div>
              <button type="button" class="secondary compact-btn" data-lf-play-sound="${id}">▶ ${tr('Preview (Synth)', 'Dene (Sentetik)')}</button>
            </div>`;
        }).join('')}
      </div>
      <div class="lf-custom-audio-box">
        <h4>${tr('Custom Filter Audio Files (.mp3 / .wav / .ogg)', 'Özel Filtre Ses Dosyaları (.mp3 / .wav / .ogg)')}</h4>
        <div class="actions left-actions">
          <button type="button" class="primary compact-btn" id="lf-pick-custom-sound">${tr('Add Custom Sound to Active Item', 'Seçili Eşyaya Özel Ses Ekle')}</button>
          <button type="button" class="secondary compact-btn" id="lf-verify-sounds">${tr('Verify Audio Files in PoE 2 Folder', 'PoE 2 Klasöründeki Sesleri Doğrula')}</button>
        </div>
        <div id="lf-sound-verify-out" class="hint">${usedCustom.length ? `${tr('Referenced custom sounds:', 'Kullanılan özel sesler:')} ${esc(usedCustom.join(', '))}` : tr('No external CustomAlertSound files referenced.', 'Harici CustomAlertSound dosyası kullanılmıyor.')}</div>
      </div>
    `;
  }

  function renderSimulator() {
    const el = $('lf-view-simulator');
    if (!el) return;
    const container = $('lf-sim-layout');
    if (!container) return;
    const prof = getActiveProfile();
    const scenarios = E().SYNTHETIC_SIMULATION_SCENARIOS;
    const scenario = scenarios.find(s => s.id === state.simScenarioId) || scenarios[0];

    let itemsToTest = scenario.items;
    if (state.simMode === 'item') {
      const parsed = E().parseClipboardItemForSimulation(state.simClipboardText);
      itemsToTest = parsed ? [parsed] : [scenario.items[0]];
    }

    const baseRules = state.baseAst?.rules || [];
    const curRules = state.compiled?.compiledRules || baseRules;
    const evaluated = itemsToTest.map((item, idx) => {
      const baseRes = E().evaluateItemAgainstFilter(baseRules, item, { areaLevel: state.simAreaLevel });
      const curRes = E().evaluateItemAgainstFilter(curRules, item, { areaLevel: state.simAreaLevel });
      return { idx, item, baseRes, curRes };
    });

    if (!state.simSelectedTrace && evaluated.length) state.simSelectedTrace = evaluated[0];
    else if (state.simSelectedTrace) {
      const match = evaluated.find(e => e.item.baseType === state.simSelectedTrace.item.baseType && e.idx === state.simSelectedTrace.idx);
      if (match) state.simSelectedTrace = match;
      else if (evaluated.length) state.simSelectedTrace = evaluated[0];
    }

    const shownList = evaluated.filter(e => state.simShowHidden || e.curRes.finalVisibility !== 'Hide');
    const trc = state.simSelectedTrace;

    container.innerHTML = `
      <div class="lf-sim-topbar">
        <div class="lf-seg-pills">
          <button type="button" class="lf-seg ${state.simMode === 'ground' ? 'active' : ''}" data-lf-sim-mode="ground">${tr('Ground Loot Mode', 'Zemin Drop Modu')}</button>
          <button type="button" class="lf-seg ${state.simMode === 'item' ? 'active' : ''}" data-lf-sim-mode="item">${tr('Single Item / Clipboard Test', 'Tek Eşya / Pano Testi')}</button>
        </div>
        <div class="lf-sim-controls">
          ${state.simMode === 'ground' ? `
            <select id="lf-sim-scenario">
              ${scenarios.map(s => `<option value="${esc(s.id)}" ${s.id === state.simScenarioId ? 'selected' : ''}>${esc(s.label)}</option>`).join('')}
            </select>` : ''}
          <label class="lf-inline-field"><span>AreaLevel</span><input type="number" id="lf-sim-area" min="1" max="100" value="${state.simAreaLevel}" style="width:66px"></label>
          <label class="lf-check-inline"><input type="checkbox" id="lf-sim-show-hidden" ${state.simShowHidden ? 'checked' : ''}> ${tr('Show Hidden (Alt)', 'Gizlileri Göster (Alt)')}</label>
          <label class="lf-check-inline"><input type="checkbox" id="lf-sim-compare" ${state.simCompareMode ? 'checked' : ''}> ${tr('Compare Base vs Profile', 'Taban vs Profili Karşılaştır')}</label>
        </div>
      </div>
      <div class="lf-sim-disclaimer">${tr('Synthetic simulation scenario for filter visualization — not real PoE 2 drop rates or RNG.', 'Filtre görünümünü doğrulamak için sentetik test senaryosu — gerçek PoE 2 drop oranlarını temsil etmez.')}</div>

      ${state.simMode === 'item' ? `
        <div class="lf-sim-paste-box">
          <textarea id="lf-sim-paste" rows="4" placeholder="${tr('Hover an item in PoE 2, press Ctrl+C, and paste here (or click Load Clipboard)...', 'Oyunda eşya üzerinde Ctrl+C yapıp buraya yapıştırın (veya Panodan Yükle deyin)...')}">${esc(state.simClipboardText)}</textarea>
          <div class="actions left-actions">
            <button type="button" class="secondary compact-btn" id="lf-sim-load-clip">${tr('Load Clipboard', 'Panodan Yükle')}</button>
            <button type="button" class="primary compact-btn" id="lf-sim-run-item">${tr('Evaluate Item', 'Eşyayı Test Et')}</button>
          </div>
        </div>` : ''}

      <div class="lf-sim-split">
        <div class="lf-sim-ground">
          <div class="lf-sim-ground-head">
            <strong>${tr('Simulated Ground Labels', 'Simüle Edilen Zemin Etiketleri')}</strong>
            <small class="no-i18n">${shownList.length} / ${evaluated.length} ${tr('visible', 'görünür')}</small>
          </div>
          <div class="lf-ground-canvas">
            ${shownList.map(row => {
              const isHidden = row.curRes.finalVisibility === 'Hide';
              const isSel = trc && trc.item.baseType === row.item.baseType && trc.idx === row.idx;
              const diffVis = row.baseRes.finalVisibility !== row.curRes.finalVisibility;
              return `
                <button type="button" class="lf-ground-drop ${isHidden ? 'is-alt-hidden' : ''} ${isSel ? 'selected' : ''}" data-lf-sim-pick="${row.idx}">
                  ${state.simCompareMode ? `<span class="lf-drop-chip muted no-i18n" title="Conquerors V3.9 Base" style="${buildLootBadgeStyleAttr(row.baseRes.effectiveStyle)}">${esc(row.item.name || row.item.baseType)} <small>(Base: ${row.baseRes.finalVisibility})</small></span>` : ''}
                  <span class="lf-drop-chip no-i18n" style="${buildLootBadgeStyleAttr(row.curRes.effectiveStyle)}">
                    ${row.curRes.effectiveStyle.minimapIcon ? `<small>◆</small> ` : ''}${esc(row.item.name || row.item.baseType)}${row.item.stackSize > 1 ? ` x${row.item.stackSize}` : ''}
                    ${diffVis ? ` <em>(${row.curRes.finalVisibility})</em>` : ''}
                  </span>
                </button>`;
            }).join('') || `<div class="empty">${tr('All items in this scenario are hidden. Enable "Show Hidden (Alt)" to inspect why.', 'Bu senaryodaki tüm eşyalar gizlendi. Nedenini incelemek için "Gizlileri Göster (Alt)" kutusunu açın.')}</div>`}
          </div>
        </div>

        <aside class="lf-sim-inspector">
          ${trc ? `
            <h4>${tr('Rule Trace Inspector', 'Kural İzleme Denetçisi')}</h4>
            <div class="lf-trace-summary">
              <strong class="lf-canonical no-i18n">${esc(trc.item.name || trc.item.baseType)}</strong>
              <div>
                <span class="lf-vis-pill ${trc.curRes.finalVisibility === 'Hide' ? 'hide' : 'show'}">${esc(trc.curRes.finalVisibility)}</span>
                <small class="no-i18n">${tr('Source:', 'Kaynak:')} ${esc(trc.curRes.sourceLayer)}</small>
              </div>
              <small class="hint no-i18n">Class: ${esc(trc.item.itemClass || '—')} · Rarity: ${esc(trc.item.rarity || '—')} · iLvl: ${trc.item.itemLevel ?? '—'} · Area: ${state.simAreaLevel}</small>
            </div>
            <div class="lf-trace-block">
              <b>${tr('Matched Winning Rule', 'Eşleşen Nihai Kural')}</b>
              ${trc.curRes.terminalRule
                ? `<div class="lf-trace-card no-i18n"><b>${esc(trc.curRes.terminalRule.visibility)}</b> · Line ${trc.curRes.terminalRule.startLine}<br><small>${esc(trc.curRes.terminalRule.comment || trc.curRes.terminalRule.sectionTitle || trc.curRes.terminalRule.ruleId)}</small></div>`
                : `<div class="hint">${tr('No explicit rule matched; PoE 2 shows unmatched drops using default client label.', 'Özel kural eşleşmedi; oyun varsayılan etiketiyle gösterir.')}</div>`}
            </div>
            ${trc.curRes.continueChain.length ? `
              <div class="lf-trace-block">
                <b>${tr('Continue Chain Styles Merged', 'Continue Zinciriyle Birleşen Kurallar')}</b>
                ${trc.curRes.continueChain.map(c => `<div class="lf-trace-card muted no-i18n">Line ${c.startLine}: ${esc(c.comment || c.sectionTitle)}</div>`).join('')}
              </div>` : ''}
            ${trc.curRes.failedNearMatches.length ? `
              <div class="lf-trace-block">
                <b>${tr('Near-Miss Rules (Condition Failed)', 'Koşul Yüzünden Eşleşmeyen Kurallar')}</b>
                ${trc.curRes.failedNearMatches.slice(0, 4).map(f => `<div class="lf-trace-card warn no-i18n">${esc(f.visibility)} · ${esc(f.comment || f.ruleId)}<br><small>Failed: ${esc(f.failedReasons.join(', '))}</small></div>`).join('')}
              </div>` : ''}
            <div class="actions left-actions">
              <button type="button" class="primary compact-btn" data-lf-sim-fix="show" data-lf-sim-item="${esc(trc.item.baseType)}">${tr('Force Show', 'Zorla Göster')}</button>
              <button type="button" class="secondary compact-btn" data-lf-sim-fix="stier" data-lf-sim-item="${esc(trc.item.baseType)}">${tr('Promote S-Tier', 'S Katmanına Yükselt')}</button>
              <button type="button" class="secondary compact-btn" data-lf-sim-fix="edit" data-lf-sim-item="${esc(trc.item.baseType)}">${tr('Open in Editor', 'Editörde Aç')}</button>
            </div>
          ` : `<div class="empty">${tr('Click any simulated drop on the left to inspect its matching rules.', 'Kural izini görmek için soldan bir eşya etiketine tıklayın.')}</div>`}
        </aside>
      </div>
    `;
  }

  function renderChangesView() {
    const container = $('lf-changes-layout');
    if (!container) return;
    const prof = getActiveProfile();
    const diff = state.diff || { modifiedItems: [], modifiedRules: [], customRulesCount: 0, buildRulesCount: 0, strictnessHiddenCount: 0 };
    const activeBuild = root.getActiveBuildForFilter ? root.getActiveBuildForFilter() : null;
    const buildSync = activeBuild ? E().buildRulesFromBuild(activeBuild, state.baseAst, prof, state.buildSyncOpts) : { preview: [], rules: [] };

    container.innerHTML = `
      <div class="lf-changes-grid">
        <div class="lf-panel-card">
          <div class="lf-card-head">
            <div>
              <h3>${tr('Profile Modifications', 'Profil Değişiklikleri')}</h3>
              <p class="hint">${tr('Every edit is layered cleanly over Conquerors V3.9. Revert individual items or rules anytime.', 'Her düzenleme Conquerors V3.9 tabanı üzerine katman olarak eklenir. Tek tıkla geri alabilirsiniz.')}</p>
            </div>
            <button type="button" class="secondary compact-btn" id="lf-revert-all-btn" ${diff.totalChanges === 0 ? 'disabled' : ''}>${tr('Revert All Edits', 'Tüm Değişiklikleri Sıfırla')}</button>
          </div>
          <div class="lf-diff-list">
            ${diff.modifiedItems.map(m => `
              <div class="lf-diff-row">
                <div>
                  <strong class="lf-canonical no-i18n">${esc(m.key)}</strong>
                  <small class="hint no-i18n">${esc(m.defaultVisibility)} (${esc(m.defaultTier)}) → ${esc(m.currentVisibility)} (${esc(m.currentTier)}) · ${esc(m.summary)}</small>
                </div>
                <button type="button" class="secondary compact-btn" data-lf-revert-item="${esc(m.key)}">${tr('Revert', 'Geri Al')}</button>
              </div>`).join('')}
            ${diff.modifiedRules.map(r => `
              <div class="lf-diff-row">
                <div>
                  <strong class="no-i18n">${esc(r.label)} (Line ${r.line})</strong>
                  <small class="hint no-i18n">${esc(r.summary)}</small>
                </div>
                <button type="button" class="secondary compact-btn" data-lf-revert-rule="${esc(r.ruleId)}">${tr('Revert', 'Geri Al')}</button>
              </div>`).join('')}
            ${(prof?.customRules || []).map((cr, idx) => `
              <div class="lf-diff-row">
                <div>
                  <strong class="no-i18n">${esc(cr.comment || `Custom Rule #${idx + 1}`)}</strong>
                  <small class="hint no-i18n">${esc(cr.visibility)} · ${(cr.conditions?.BaseType?.values || cr.conditions?.Class?.values || ['Custom']).slice(0, 4).join(', ')}</small>
                </div>
                <button type="button" class="secondary compact-btn" data-lf-del-custom="${esc(cr.ruleId)}">${tr('Delete', 'Sil')}</button>
              </div>`).join('')}
            ${(diff.modifiedItems.length + diff.modifiedRules.length + (prof?.customRules || []).length === 0) ? `<div class="empty">${tr('No item overrides or custom rules yet. Conquerors V3.9 stays 100% intact.', 'Henüz özelleştirilmiş eşya veya ek kural yok. Conquerors V3.9 tabanı birebir korunuyor.')}</div>` : ''}
          </div>
        </div>

        <div class="lf-panel-card">
          <div class="lf-card-head">
            <div>
              <h3>${tr('Conflict & Syntax Diagnostics', 'Çakışma & Sözdizimi Denetimi')}</h3>
              <p class="hint">${tr('Scans the compiled filter for duplicate BaseTypes, Show/Hide conflicts, invalid RGB/Font sizes, and encoding issues.', 'Derlenen filtreyi mükerrer BaseType, Göster/Gizle çakışması, geçersiz renk/yazı boyutu ve karakter hataları için tarar.')}</p>
            </div>
            <span class="pill ${state.conflicts.some(c => c.severity === 'Error' || c.severity === 'Critical') ? 'warn' : 'green'} no-i18n">${state.conflicts.length}</span>
          </div>
          <div class="lf-conflict-list">
            ${state.conflicts.slice(0, 30).map(c => `
              <div class="lf-conflict-item sev-${c.severity.toLowerCase()}">
                <span class="lf-sev-badge no-i18n">${esc(c.severity)}</span>
                <div>
                  <div class="no-i18n">${esc(c.message)}</div>
                  <small class="hint no-i18n">Line ${c.line}${c.otherLine ? ` ↔ Line ${c.otherLine}` : ''}</small>
                </div>
              </div>`).join('') || `<div class="empty">${tr('Zero conflicts or syntax issues detected ✓', 'Hiçbir çakışma veya sözdizimi hatası tespit edilmedi ✓')}</div>`}
          </div>
        </div>
      </div>

      <div class="lf-panel-card lf-build-sync-card">
        <div class="lf-card-head">
          <div>
            <h3>${tr('Build Planner Focus Integration', 'Build Planlayıcı Hedef Entegrasyonu')}</h3>
            <p class="hint">${activeBuild ? `${tr('Active build:', 'Aktif build:')} ${esc(activeBuild.name)} (${buildSync.preview.length} ${tr('target bases', 'hedef taban')})` : tr('Load a build in Build Library / Build Planner to highlight its exact bases & uniques safely.', 'Eşya tabanlarını ve unique hedeflerini otomatik vurgulamak için Build Arşivinden bir build açın.')}</p>
          </div>
          <div class="lf-sync-opts">
            <label class="lf-check-inline"><span>Min iLvl</span><input type="number" id="lf-build-min-ilvl" min="0" max="100" value="${state.buildSyncOpts.minIlvl}" style="width:64px"></label>
            <button type="button" class="primary compact-btn" id="lf-sync-build-btn" ${!buildSync.preview.length ? 'disabled' : ''}>${tr('Sync Active Build Rules', 'Aktif Build Kurallarını Eşitle')}</button>
            ${(prof?.buildRules?.length) ? `<button type="button" class="secondary compact-btn" id="lf-clear-build-btn">${tr('Clear Build Rules', 'Build Kurallarını Temizle')}</button>` : ''}
          </div>
        </div>
        ${buildSync.preview.length ? `
          <div class="lf-build-preview-chips">
            ${buildSync.preview.map(p => `
              <span class="lf-build-item-pill status-${p.status} no-i18n">
                <b>${esc(p.baseType)}</b>
                <small>${esc(p.rarity)} · ${esc(p.status === 'covered' ? tr('Covered', 'Kapsanıyor') : tr('New Highlight', 'Yeni Vurgu'))}</small>
              </span>`).join('')}
          </div>` : ''}
      </div>

      <div class="lf-panel-card">
        <div class="lf-card-head">
          <div>
            <h3>${tr('Advanced Raw Filter Inspector', 'Gelişmiş Ham Filtre Kodu')}</h3>
            <p class="hint">${tr('Optional read/search view of the compiled .filter file. Standard editing never requires touching raw code.', 'Derlenmiş .filter dosyasının isteğe bağlı ham kod görünümü. Normal kullanımda kod yazmanız gerekmez.')}</p>
          </div>
          <button type="button" class="secondary compact-btn" id="lf-toggle-raw-btn">${state.rawEditorOpen ? tr('Hide Code', 'Kodu Gizle') : tr('Inspect Raw .filter Code', 'Ham .filter Kodunu İncele')}</button>
        </div>
        ${state.rawEditorOpen ? `
          <div class="lf-raw-toolbar">
            <input type="search" id="lf-raw-search" placeholder="${tr('Search compiled filter code...', 'Derlenen filtre kodunda ara...')}">
            <button type="button" class="secondary compact-btn" id="lf-raw-find-next">${tr('Find / Next', 'Bul / Sonraki')}</button>
          </div>
          <textarea id="lf-raw-textarea" class="lf-raw-textarea no-i18n" readonly spellcheck="false">${esc(state.compiled?.text || '')}</textarea>
        ` : ''}
      </div>
    `;
  }

  function renderProfilesView() {
    const container = $('lf-profiles-layout');
    if (!container) return;
    const active = getActiveProfile();
    const list = state.store?.profiles || [];
    const comp = list.find(p => p.id === state.compareProfileId) || list.find(p => p.id !== active?.id) || null;
    const aDiff = active ? E().computeProfileDiff(state.baseAst, active) : null;
    const cDiff = comp ? E().computeProfileDiff(state.baseAst, comp) : null;

    container.innerHTML = `
      <div class="lf-profiles-grid">
        <div class="lf-panel-card">
          <div class="lf-card-head">
            <div>
              <h3>${tr('Saved Filter Profiles', 'Kayıtlı Filtre Profilleri')}</h3>
              <p class="hint">${tr('Switching profiles preserves your game file untouched until you choose Export / Save.', 'Profil değiştirirken oyun klasöründeki .filter dosyanız siz Dışa Aktar diyene kadar bozulmaz.')}</p>
            </div>
            <div class="actions left-actions">
              <button type="button" class="primary compact-btn" id="lf-prof-new">${tr('+ New Profile', '+ Yeni Profil')}</button>
              <button type="button" class="secondary compact-btn" id="lf-prof-import-file">${tr('Import .filter / JSON', '.filter / JSON İçe Aktar')}</button>
            </div>
          </div>
          <div class="lf-prof-list">
            ${list.map(p => {
              const d = E().computeProfileDiff(state.baseAst, p);
              const isAct = p.id === active?.id;
              return `
                <div class="lf-prof-row ${isAct ? 'active' : ''} ${p.archived ? 'archived' : ''}">
                  <div class="lf-prof-info">
                    <strong class="no-i18n">${esc(p.name)} ${isAct ? `<span class="pill green">${tr('Active', 'Aktif')}</span>` : ''} ${p.archived ? `<span class="pill">${tr('Archived', 'Arşiv')}</span>` : ''}</strong>
                    <small class="hint no-i18n">${esc(p.baseVersion)} · ${esc(p.strictness)} · ${d.totalChanges} ${tr('edits', 'düzenleme')} · ${esc((p.lastModified || '').slice(0, 10))}</small>
                  </div>
                  <div class="lf-prof-btns">
                    ${!isAct ? `<button type="button" class="primary compact-btn" data-lf-prof-activate="${esc(p.id)}">${tr('Activate', 'Aktifleştir')}</button>` : ''}
                    <button type="button" class="secondary compact-btn" data-lf-prof-dup="${esc(p.id)}">${tr('Duplicate', 'Çoğalt')}</button>
                    <button type="button" class="secondary compact-btn" data-lf-prof-rename="${esc(p.id)}">${tr('Rename', 'Ad Değiştir')}</button>
                    <button type="button" class="secondary compact-btn" data-lf-prof-archive="${esc(p.id)}">${p.archived ? tr('Restore', 'Çıkar') : tr('Archive', 'Arşivle')}</button>
                    ${list.length > 1 && !isAct ? `<button type="button" class="secondary compact-btn" data-lf-prof-del="${esc(p.id)}">${tr('Delete', 'Sil')}</button>` : ''}
                  </div>
                </div>`;
            }).join('')}
          </div>
        </div>

        <div class="lf-panel-card">
          <h3>${tr('Compare Profiles Side-by-Side', 'Profilleri Yan Yana Karşılaştır')}</h3>
          ${comp && active ? `
            <label>${tr('Compare active profile with:', 'Aktif profili şununla karşılaştır:')}
              <select id="lf-prof-compare-sel" class="no-i18n">
                ${list.filter(p => p.id !== active.id).map(p => `<option value="${esc(p.id)}" ${p.id === comp.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}
              </select>
            </label>
            <div class="lf-prof-compare-cols">
              <div class="lf-trace-card">
                <strong class="no-i18n">${esc(active.name)}</strong>
                <div class="hint no-i18n">Strictness: ${esc(active.strictness)}</div>
                <div class="hint no-i18n">Item Edits: ${aDiff.modifiedItems.length} · Custom Rules: ${aDiff.customRulesCount} · Build: ${aDiff.buildRulesCount}</div>
              </div>
              <div class="lf-trace-card">
                <strong class="no-i18n">${esc(comp.name)}</strong>
                <div class="hint no-i18n">Strictness: ${esc(comp.strictness)}</div>
                <div class="hint no-i18n">Item Edits: ${cDiff.modifiedItems.length} · Custom Rules: ${cDiff.customRulesCount} · Build: ${cDiff.buildRulesCount}</div>
              </div>
            </div>
          ` : `<div class="empty">${tr('Create or duplicate a second profile to compare changes side by side.', 'İki profili karşılaştırmak için ikinci bir profil oluşturun veya çoğaltın.')}</div>`}

          <div class="divider"></div>
          <h3>${tr('Base Filter Update & Migration', 'Taban Filtre Güncelleme & Aktarım')}</h3>
          <p class="hint">${tr('Load an updated Conquerors/NeverSink .filter base while safely preserving your item & tier customizations, with automatic rollback snapshot.', 'Öğe ve katman özelleştirmelerinizi koruyarak güncellenmiş bir .filter taban dosyasına geçiş yapın; otomatik geri alma yedeği saklanır.')}</p>
          <div class="actions left-actions">
            <button type="button" class="secondary compact-btn" id="lf-migrate-base-btn">${tr('Load New Base .filter…', 'Yeni Taban .filter Yükle…')}</button>
            ${(active?.snapshots?.length) ? `<button type="button" class="secondary compact-btn" id="lf-rollback-snap-btn">${tr('Rollback Last Snapshot', 'Son Yedeğe Dön')} (${active.snapshots.length})</button>` : ''}
          </div>
          <div id="lf-migrate-report" class="hint"></div>
        </div>
      </div>
    `;
  }

  function renderCurrentView() {
    renderToolbarMeta();
    if (state.activeSubtab === 'editor') {
      renderCategoryList();
      renderItemsListOnly();
      renderInspector();
    } else if (state.activeSubtab === 'style') {
      if (state.activeStylePane === 'currency-board') renderCurrencyBoard();
      else if (state.activeStylePane === 'theme-studio') renderThemeStudio();
      else renderSoundStudio();
    } else if (state.activeSubtab === 'simulator') {
      renderSimulator();
    } else if (state.activeSubtab === 'changes') {
      renderChangesView();
    } else if (state.activeSubtab === 'profiles') {
      renderProfilesView();
    }
  }

  async function refreshFolderInfo() {
    try {
      state.folderInfo = root.poeCompanion?.getFilterFolderInfo
        ? await root.poeCompanion.getFilterFolderInfo()
        : { dir: '', exists: false };
    } catch {
      state.folderInfo = null;
    }
  }

  async function openExportModal() {
    await refreshFolderInfo();
    const prof = getActiveProfile();
    const modal = $('lf-export-modal');
    const body = $('lf-export-body');
    if (!modal || !body || !prof) return;
    const f = state.folderInfo || {};
    const serious = state.conflicts.filter(c => c.severity === 'Critical' || c.severity === 'Error').length;
    $('lf-export-profile-badge').textContent = `${prof.name} · ${prof.strictness}`;

    body.innerHTML = `
      <label>${tr('Export .filter file name', 'Kaydedilecek .filter dosya adı')}
        <input id="lf-export-filename" class="no-i18n" value="${esc(prof.exportFilename || 'PoE2Companion_Conquerors')}" maxlength="64">
      </label>
      <div class="lf-export-folder-card">
        <div class="lf-folder-top">
          <strong>${tr('Target PoE 2 Filter Folder', 'Hedef PoE 2 Filtre Klasörü')}</strong>
          <span class="filter-folder-badge ${f.isPoe1Folder || !f.exists ? 'is-warn' : ''}">
            ${f.isPoe1Folder ? tr('PoE 1 Blocked!', 'PoE 1 Engellendi!') : (f.hasPoeConfig ? tr('PoE 2 Verified ✓', 'PoE 2 Doğrulandı ✓') : (f.exists ? tr('Folder Ready', 'Klasör Hazır') : tr('Will Create on Save', 'Kayıtta Oluşturulacak')))}
          </span>
        </div>
        <small class="filter-folder-path no-i18n">${esc(f.dir || 'Documents/My Games/Path of Exile 2')}</small>
        ${f.isOneDrive ? `<small class="hint">${tr('OneDrive folder detected. Make sure OneDrive is synced before reloading in PoE 2.', 'OneDrive klasörü algılandı. Oyunda yenilemeden önce senkronize olduğundan emin olun.')}</small>` : ''}
        <div class="filter-folder-actions">
          <button type="button" class="secondary compact-btn" id="lf-exp-choose-dir">${tr('Choose Folder', 'Klasör Seç')}</button>
          <button type="button" class="secondary compact-btn" id="lf-exp-open-dir">${tr('Open Folder ↗', 'Klasörü Aç ↗')}</button>
          <button type="button" class="secondary compact-btn" id="lf-exp-reset-dir">${tr('Auto-Detect', 'Otomatik Bul')}</button>
        </div>
      </div>
      <div class="lf-export-summary">
        <div><span>${tr('Total Rules', 'Toplam Kural')}</span><strong class="no-i18n">${state.compiled?.compiledRules?.length || 0}</strong></div>
        <div><span>${tr('Profile Edits', 'Düzenleme')}</span><strong class="no-i18n">${state.diff?.totalChanges || 0}</strong></div>
        <div><span>${tr('Errors', 'Hatalar')}</span><strong class="${serious ? 'text-warn' : ''} no-i18n">${serious}</strong></div>
      </div>
      <p class="hint">${tr('Overwriting creates an automatic .bak backup and verifies disk UTF-8 read-back. In PoE 2 open Options → Game → Item Filter → Reload.', 'Üzerine yazarken otomatik .bak yedeği alınır ve diske yazılan dosya geri okunarak doğrulanır. PoE 2 içinde Ayarlar → Oyun → Eşya Filtresi → Yenile adımını kullanın.')}</p>
      <div id="lf-export-status" class="message"></div>
    `;
    modal.hidden = false;
  }

  function openNewRuleModal(prefillBase = '') {
    const modal = $('lf-new-rule-modal');
    const body = $('lf-new-rule-body');
    if (!modal || !body) return;
    body.innerHTML = `
      <div class="two">
        <label>${tr('Action', 'Eylem')}<select id="lf-nr-vis"><option value="Show">Show</option><option value="Hide">Hide</option></select></label>
        <label>${tr('Tier Style', 'Görünüm Katmanı')}<select id="lf-nr-tier"><option value="S+">S+ (White/Red)</option><option value="S">S (Orange)</option><option value="A" selected>A (Gold)</option><option value="B">B (Silver)</option><option value="C">C (Muted)</option></select></label>
      </div>
      <label>${tr('Item Class (Optional)', 'Eşya Sınıfı (İsteğe Bağlı)')}
        <input id="lf-nr-class" placeholder="e.g. Two Hand Swords, Rings, Waystones">
      </label>
      <label>${tr('BaseTypes (one per line or comma separated)', 'BaseType Listesi (her satıra bir adet veya virgülle)')}
        <textarea id="lf-nr-bases" rows="3" placeholder="Greatsword&#10;Divine Orb">${esc(prefillBase)}</textarea>
      </label>
      <div class="three">
        <label>${tr('Rarity ≥', 'Nadirlik ≥')}<select id="lf-nr-rarity"><option value="">Any</option><option>Normal</option><option>Magic</option><option>Rare</option><option>Unique</option></select></label>
        <label>${tr('Min iLvl', 'Min iLvl')}<input type="number" id="lf-nr-ilvl" min="1" max="100" placeholder="—"></label>
        <label>${tr('Corrupted', 'Corrupted')}<select id="lf-nr-corr"><option value="">Any</option><option value="True">True</option><option value="False">False</option></select></label>
      </div>
      <label>${tr('Rule Comment', 'Kural Açıklaması')}<input id="lf-nr-comment" placeholder="Custom priority rule"></label>
    `;
    modal.hidden = false;
  }

  function buildExtraImportantDropsText() {
    const prof = getActiveProfile();
    const text = state.compiled?.text || '';
    return `# PoE 2 Companion - Important Drops Add-on\n# Profile: ${prof?.name || 'Conquerors V3.9'}\n\nShow # S+ Highlight Currencies\n    Class == "Stackable Currency"\n    BaseType == "Mirror of Kalandra" "Hinekora's Lock" "Divine Orb" "Perfect Jeweller's Orb" "Fracturing Orb"\n    SetFontSize 45\n    SetTextColor 255 0 0 255\n    SetBorderColor 255 0 0 255\n    SetBackgroundColor 255 255 255 255\n    PlayAlertSound 6 300\n    PlayEffect Red\n    MinimapIcon 0 Red Star\n\n${(prof?.buildRules || []).map(E().serializeRule).join('\n\n')}\n`;
  }

  function bindEvents() {
    const shell = $('lf-shell');
    if (!shell) return;

    // Toolbar profile & strictness changes
    $('lf-profile-select')?.addEventListener('change', e => {
      state.store.activeProfileId = e.target.value;
      saveStore();
      state.undoStack = [];
      state.redoStack = [];
      recomputeAll();
      renderCurrentView();
      setMsg(`${tr('Switched to profile:', 'Profil değiştirildi:')} ${getActiveProfile()?.name || ''}`);
    });

    $('lf-strictness-select')?.addEventListener('change', e => {
      const prof = getActiveProfile();
      if (!prof) return;
      snapshotForUndo();
      prof.strictness = e.target.value;
      prof.lastModified = new Date().toISOString();
      saveStore();
      recomputeAll();
      renderCurrentView();
      setMsg(`${tr('Strictness set to', 'Katılık düzeyi güncellendi:')} ${prof.strictness}.`);
    });

    $('lf-undo-btn')?.addEventListener('click', undo);
    $('lf-redo-btn')?.addEventListener('click', redo);
    $('lf-changes-pill')?.addEventListener('click', () => openTab('changes'));
    $('lf-new-rule-btn')?.addEventListener('click', () => openNewRuleModal(''));
    $('lf-export-btn')?.addEventListener('click', openExportModal);

    // Sub-tabs
    shell.addEventListener('click', e => {
      const tabBtn = e.target.closest('[data-lf-tab]');
      if (tabBtn) { openTab(tabBtn.dataset.lfTab); return; }

      const styleBtn = e.target.closest('[data-lf-style-pane]');
      if (styleBtn) {
        state.activeStylePane = styleBtn.dataset.lfStylePane;
        shell.querySelectorAll('[data-lf-style-pane]').forEach(b => b.classList.toggle('active', b === styleBtn));
        shell.querySelectorAll('.lf-style-pane').forEach(p => p.classList.toggle('active', p.id === `lf-pane-${state.activeStylePane}`));
        renderCurrentView();
        return;
      }

      const catBtn = e.target.closest('[data-lf-cat]');
      if (catBtn) {
        state.selectedCategory = catBtn.dataset.lfCat;
        state.page = 1;
        renderCategoryList();
        renderItemsListOnly();
        return;
      }

      const favBtn = e.target.closest('[data-lf-fav]');
      if (favBtn) {
        e.stopPropagation();
        const prof = getActiveProfile();
        if (!prof) return;
        const name = favBtn.dataset.lfFav;
        snapshotForUndo();
        const idx = prof.favorites.findIndex(x => x.toLowerCase() === name.toLowerCase());
        if (idx >= 0) prof.favorites.splice(idx, 1);
        else prof.favorites.push(name);
        saveStore();
        renderCategoryList();
        renderItemsListOnly();
        return;
      }

      const chk = e.target.closest('[data-lf-check]');
      if (chk) {
        e.stopPropagation();
        const name = chk.dataset.lfCheck;
        if (chk.checked) state.selectedItems.add(name);
        else state.selectedItems.delete(name);
        renderItemsListOnly();
        renderInspector();
        return;
      }

      const itemRow = e.target.closest('[data-lf-item]');
      if (itemRow) {
        state.activeItemKey = itemRow.dataset.lfItem;
        renderItemsListOnly();
        renderInspector();
        return;
      }

      const themeCard = e.target.closest('[data-lf-theme]');
      if (themeCard) {
        const prof = getActiveProfile();
        if (prof) { prof.activeThemeId = themeCard.dataset.lfTheme; saveStore(); renderThemeStudio(); }
        return;
      }

      const soundPlay = e.target.closest('[data-lf-play-sound]');
      if (soundPlay) {
        playPreviewTone(Number(soundPlay.dataset.lfPlaySound), 220);
        return;
      }

      const simPick = e.target.closest('[data-lf-sim-pick]');
      if (simPick) {
        const idx = Number(simPick.dataset.lfSimPick);
        const scenario = E().SYNTHETIC_SIMULATION_SCENARIOS.find(s => s.id === state.simScenarioId) || E().SYNTHETIC_SIMULATION_SCENARIOS[0];
        const items = state.simMode === 'item'
          ? [E().parseClipboardItemForSimulation(state.simClipboardText) || scenario.items[0]]
          : scenario.items;
        const item = items[idx];
        if (item) {
          state.simSelectedTrace = {
            idx,
            item,
            baseRes: E().evaluateItemAgainstFilter(state.baseAst?.rules || [], item, { areaLevel: state.simAreaLevel }),
            curRes: E().evaluateItemAgainstFilter(state.compiled?.compiledRules || [], item, { areaLevel: state.simAreaLevel })
          };
          renderSimulator();
        }
        return;
      }

      const simModeBtn = e.target.closest('[data-lf-sim-mode]');
      if (simModeBtn) {
        state.simMode = simModeBtn.dataset.lfSimMode;
        state.simSelectedTrace = null;
        renderSimulator();
        return;
      }

      const simFix = e.target.closest('[data-lf-sim-fix]');
      if (simFix) {
        const targetName = simFix.dataset.lfSimItem;
        const kind = simFix.dataset.lfSimFix;
        if (kind === 'edit') {
          state.activeItemKey = targetName;
          openTab('editor');
          return;
        }
        const prof = getActiveProfile();
        if (!prof || !targetName) return;
        snapshotForUndo();
        prof.itemOverrides[targetName] = {
          ...(prof.itemOverrides[targetName] || {}),
          visibility: 'Show',
          ...(kind === 'stier' ? { tier: 'S+', actionsPatch: E().getTierStyleActions('S+') } : {})
        };
        saveStore();
        recomputeAll();
        renderSimulator();
        setMsg(`${tr('Updated', 'Güncellendi:')} "${targetName}".`);
        return;
      }

      // Inspector & Panel action buttons via ID
      const id = e.target.closest('button')?.id;
      if (id === 'lf-toggle-cats') { $('lf-cat-panel')?.classList.toggle('collapsed'); return; }
      if (id === 'lf-prev-page' && state.page > 1) { state.page--; renderItemsListOnly(); return; }
      if (id === 'lf-next-page') { state.page++; renderItemsListOnly(); return; }
      if (id === 'lf-multi-toggle') {
        state.multiSelect = !state.multiSelect;
        if (!state.multiSelect) state.selectedItems.clear();
        renderItemsListOnly();
        renderInspector();
        return;
      }
      if (id === 'lf-bulk-clear') { state.selectedItems.clear(); renderItemsListOnly(); renderInspector(); return; }
      if (id === 'lf-bulk-show' || id === 'lf-bulk-hide' || id === 'lf-bulk-reset') {
        const prof = getActiveProfile();
        if (!prof || !state.selectedItems.size) return;
        snapshotForUndo();
        for (const name of state.selectedItems) {
          if (id === 'lf-bulk-reset') delete prof.itemOverrides[name];
          else prof.itemOverrides[name] = { ...(prof.itemOverrides[name] || {}), visibility: id === 'lf-bulk-show' ? 'Show' : 'Hide' };
        }
        saveStore(); recomputeAll(); renderCurrentView();
        return;
      }
      if (id === 'lf-insp-save') { applyInspectorEdit(false); return; }
      if (id === 'lf-insp-apply-tier') { applyInspectorEdit(true); return; }
      if (id === 'lf-insp-test-sound') {
        playPreviewTone($('lf-insp-sound')?.value || 6, $('lf-insp-sound-vol')?.value || 200);
        return;
      }
      if (id === 'lf-insp-custom-sound') {
        root.poeCompanion?.chooseCustomSound?.().then(res => {
          if (!res || res.canceled) return;
          const prof = getActiveProfile();
          if (!prof || !state.activeItemKey) return;
          snapshotForUndo();
          prof.itemOverrides[state.activeItemKey] = {
            ...(prof.itemOverrides[state.activeItemKey] || {}),
            actionsPatch: { ...(prof.itemOverrides[state.activeItemKey]?.actionsPatch || {}), customSound: res.relativePath, customSoundVol: 240 }
          };
          saveStore(); recomputeAll(); renderInspector();
          setMsg(`${tr('Attached custom audio:', 'Özel ses bağlandı:')} ${res.fileName}`);
        }).catch(err => setMsg(err.message, true));
        return;
      }
      if (id === 'lf-insp-sim') {
        state.simMode = 'item';
        state.simClipboardText = `Item Class: Stackable Currency\nRarity: Normal\n${state.activeItemKey}`;
        openTab('simulator');
        return;
      }
      if (id === 'lf-insp-reset') {
        const prof = getActiveProfile();
        if (!prof || !state.activeItemKey) return;
        snapshotForUndo();
        delete prof.itemOverrides[state.activeItemKey];
        saveStore(); recomputeAll(); renderCurrentView();
        setMsg(`${tr('Reset to default:', 'Varsayılana döndürüldü:')} "${state.activeItemKey}".`);
        return;
      }
      if (id === 'lf-divine-red-btn') {
        const prof = getActiveProfile();
        if (!prof) return;
        snapshotForUndo();
        for (const orb of ['Mirror of Kalandra', "Hinekora's Lock", 'Divine Orb']) {
          prof.itemOverrides[orb] = { visibility: 'Show', tier: 'S+', actionsPatch: E().getTierStyleActions('S+') };
        }
        saveStore(); recomputeAll(); renderCurrentView();
        setMsg(tr('Applied White/Red S+ highlight to top-tier orbs.', 'Üst seviye kürelere Beyaz/Kırmızı S+ vurgusu uygulandı.'));
        return;
      }
      if (id === 'lf-theme-apply-btn') {
        const prof = getActiveProfile();
        if (!prof) return;
        const themes = [...E().THEME_PRESETS, ...(prof.customThemes || [])];
        const th = themes.find(x => x.id === (prof.activeThemeId || themes[0].id)) || themes[0];
        const targetTier = $('lf-theme-target-tier')?.value || 'S';
        const targetCat = $('lf-theme-target-cat')?.value || '';
        snapshotForUndo();
        let count = 0;
        for (const entry of state.catalogEntries) {
          if (targetCat && entry.categoryId !== targetCat) continue;
          const eff = getEntryEffectiveEval(entry);
          if (eff.tier !== targetTier) continue;
          prof.itemOverrides[entry.name] = {
            ...(prof.itemOverrides[entry.name] || {}),
            visibility: 'Show',
            tier: targetTier,
            actionsPatch: {
              textColor: th.textColor, borderColor: th.borderColor, bgColor: th.bgColor,
              fontSize: th.fontSize, soundId: th.soundId, soundVol: th.soundVol,
              minimapIcon: th.minimapIcon, beam: th.beam
            }
          };
          count++;
        }
        saveStore(); recomputeAll(); renderCurrentView();
        setMsg(`${tr('Applied theme to', 'Tema uygulandı:')} ${count} ${tr('items.', 'eşya.')}`);
        return;
      }
      if (id === 'lf-theme-dup-btn') {
        const prof = getActiveProfile();
        if (!prof) return;
        const baseTh = [...E().THEME_PRESETS, ...(prof.customThemes || [])].find(x => x.id === prof.activeThemeId) || E().THEME_PRESETS[0];
        const copy = { ...baseTh, id: `custom_${Date.now()}`, label: `${baseTh.label} (Custom)` };
        prof.customThemes = [...(prof.customThemes || []), copy];
        prof.activeThemeId = copy.id;
        saveStore(); renderThemeStudio();
        return;
      }
      if (id === 'lf-pick-custom-sound') {
        $('lf-insp-custom-sound')?.click();
        return;
      }
      if (id === 'lf-verify-sounds') {
        root.poeCompanion?.validateFilterSounds?.({ content: state.compiled?.text || '' }).then(res => {
          const out = $('lf-sound-verify-out');
          if (!out) return;
          out.textContent = res.missingSounds?.length
            ? `${tr('Missing audio files:', 'Eksik ses dosyaları:')} ${res.missingSounds.map(m => `${m.path} (Line ${m.line})`).join(', ')}`
            : `${tr('All custom sound paths verified in', 'Tüm özel ses yolları doğrulandı:')} ${res.dir}`;
        }).catch(() => {});
        return;
      }
      if (id === 'lf-sim-load-clip') {
        root.poeCompanion?.readClipboardText?.().then(txt => {
          if (txt && txt.trim()) { state.simClipboardText = txt; renderSimulator(); }
        }).catch(() => {});
        return;
      }
      if (id === 'lf-sim-run-item') {
        state.simClipboardText = $('lf-sim-paste')?.value || '';
        renderSimulator();
        return;
      }
      if (id === 'lf-revert-all-btn') {
        const prof = getActiveProfile();
        if (!prof) return;
        snapshotForUndo();
        prof.itemOverrides = {};
        prof.ruleOverrides = {};
        prof.customRules = [];
        prof.buildRules = [];
        prof.strictness = 'regular';
        saveStore(); recomputeAll(); renderCurrentView();
        setMsg(tr('Reverted all edits back to Conquerors V3.9 default.', 'Tüm düzenlemeler Conquerors V3.9 varsayılanına geri alındı.'));
        return;
      }
      if (id === 'lf-sync-build-btn') {
        const activeBuild = root.getActiveBuildForFilter ? root.getActiveBuildForFilter() : null;
        if (activeBuild) syncBuildBases(activeBuild);
        return;
      }
      if (id === 'lf-clear-build-btn') {
        const prof = getActiveProfile();
        if (!prof) return;
        snapshotForUndo();
        prof.buildRules = [];
        saveStore(); recomputeAll(); renderChangesView();
        return;
      }
      if (id === 'lf-toggle-raw-btn') {
        state.rawEditorOpen = !state.rawEditorOpen;
        renderChangesView();
        return;
      }
      if (id === 'lf-raw-find-next') {
        const area = $('lf-raw-textarea');
        const q = ($('lf-raw-search')?.value || '').trim();
        if (!area || !q) return;
        const lower = area.value.toLowerCase();
        let idx = lower.indexOf(q.toLowerCase(), state.rawSearchPos);
        if (idx < 0) idx = lower.indexOf(q.toLowerCase(), 0);
        if (idx >= 0) {
          area.focus();
          area.setSelectionRange(idx, idx + q.length);
          state.rawSearchPos = idx + q.length;
        }
        return;
      }
      if (id === 'lf-prof-new') {
        const count = (state.store.profiles?.length || 1) + 1;
        const p = E().createEmptyFilterProfile(`Custom Profile ${count}`);
        state.store.profiles.push(p);
        state.store.activeProfileId = p.id;
        saveStore(); recomputeAll(); renderCurrentView();
        return;
      }
      if (id === 'lf-prof-import-file') {
        root.poeCompanion?.importFilterFile?.().then(res => {
          if (!res || res.canceled || !res.content) return;
          if (/\.json$/i.test(res.fileName)) {
            const imp = JSON.parse(res.content);
            const clone = E().createEmptyFilterProfile(`${imp.name || 'Imported Profile'} (Imported)`, imp);
            state.store.profiles.push(clone);
            state.store.activeProfileId = clone.id;
          } else {
            const subAst = E().parseFilterText(res.content, { sourceVersion: res.fileName });
            const clone = E().createEmptyFilterProfile(res.fileName.replace(/\.filter$/i, ''), { customRules: subAst.rules });
            state.store.profiles.push(clone);
            state.store.activeProfileId = clone.id;
          }
          saveStore(); recomputeAll(); renderCurrentView();
          setMsg(`${tr('Imported:', 'İçe aktarıldı:')} ${res.fileName}`);
        }).catch(err => setMsg(err.message, true));
        return;
      }
      if (id === 'lf-migrate-base-btn') {
        root.poeCompanion?.importFilterFile?.().then(res => {
          if (!res || res.canceled || !res.content) return;
          const prof = getActiveProfile();
          if (!prof) return;
          const newAst = E().parseFilterText(res.content, { sourceVersion: res.fileName.replace(/\.filter$/i, '') });
          const result = E().migrateFilterProfile(state.baseAst, newAst, prof);
          const idx = state.store.profiles.findIndex(x => x.id === prof.id);
          if (idx >= 0) state.store.profiles[idx] = result.migratedProfile;
          state.baseRawText = res.content;
          state.baseAst = newAst;
          saveStore(); recomputeAll(); renderProfilesView();
          const rep = $('lf-migrate-report');
          if (rep) rep.textContent = `${tr('Migrated:', 'Aktarıldı:')} ${result.report.preservedCount} ${tr('preserved', 'korundu')}, ${result.report.conflictCount} ${tr('conflicts', 'çakışma')}.`;
        }).catch(err => setMsg(err.message, true));
        return;
      }
      if (id === 'lf-rollback-snap-btn') {
        const prof = getActiveProfile();
        const snap = prof?.snapshots?.[0];
        if (!snap) return;
        snapshotForUndo();
        prof.itemOverrides = snap.itemOverrides || {};
        prof.ruleOverrides = snap.ruleOverrides || {};
        prof.strictness = snap.strictness || 'regular';
        prof.snapshots.shift();
        saveStore(); recomputeAll(); renderCurrentView();
        setMsg(tr('Restored previous migration snapshot.', 'Önceki aktarım yedeği geri yüklendi.'));
        return;
      }

      const revItem = e.target.closest('[data-lf-revert-item]');
      if (revItem) {
        const prof = getActiveProfile();
        if (!prof) return;
        snapshotForUndo();
        delete prof.itemOverrides[revItem.dataset.lfRevertItem];
        saveStore(); recomputeAll(); renderChangesView();
        return;
      }
      const revRule = e.target.closest('[data-lf-revert-rule]');
      if (revRule) {
        const prof = getActiveProfile();
        if (!prof) return;
        snapshotForUndo();
        delete prof.ruleOverrides[revRule.dataset.lfRevertRule];
        saveStore(); recomputeAll(); renderChangesView();
        return;
      }
      const delCustom = e.target.closest('[data-lf-del-custom]');
      if (delCustom) {
        const prof = getActiveProfile();
        if (!prof) return;
        snapshotForUndo();
        prof.customRules = prof.customRules.filter(r => r.ruleId !== delCustom.dataset.lfDelCustom);
        saveStore(); recomputeAll(); renderChangesView();
        return;
      }

      const pAct = e.target.closest('[data-lf-prof-activate]');
      if (pAct) { state.store.activeProfileId = pAct.dataset.lfProfActivate; saveStore(); recomputeAll(); renderCurrentView(); return; }
      const pDup = e.target.closest('[data-lf-prof-dup]');
      if (pDup) {
        const src = state.store.profiles.find(p => p.id === pDup.dataset.lfProfDup);
        if (src) {
          const clone = E().createEmptyFilterProfile(`${src.name} Copy`, src);
          delete clone.id;
          state.store.profiles.push(E().createEmptyFilterProfile(`${src.name} Copy`, src));
          saveStore(); renderProfilesView();
        }
        return;
      }
      const pRen = e.target.closest('[data-lf-prof-rename]');
      if (pRen) {
        const src = state.store.profiles.find(p => p.id === pRen.dataset.lfProfRename);
        if (src) {
          const nextName = root.prompt ? root.prompt(tr('Profile name:', 'Profil adı:'), src.name) : src.name;
          if (nextName && nextName.trim()) { src.name = nextName.trim(); saveStore(); renderCurrentView(); }
        }
        return;
      }
      const pArch = e.target.closest('[data-lf-prof-archive]');
      if (pArch) {
        const src = state.store.profiles.find(p => p.id === pArch.dataset.lfProfArchive);
        if (src) { src.archived = !src.archived; saveStore(); renderCurrentView(); }
        return;
      }
      const pDel = e.target.closest('[data-lf-prof-del]');
      if (pDel) {
        if (state.store.profiles.length > 1) {
          state.store.profiles = state.store.profiles.filter(p => p.id !== pDel.dataset.lfProfDel);
          if (!state.store.profiles.some(p => p.id === state.store.activeProfileId)) state.store.activeProfileId = state.store.profiles[0].id;
          saveStore(); recomputeAll(); renderCurrentView();
        }
      }
    });

    // Search & Filters inputs
    $('lf-item-search')?.addEventListener('input', e => {
      state.searchQuery = e.target.value;
      state.page = 1;
      renderItemsListOnly();
    });
    $('lf-vis-filter')?.addEventListener('change', e => {
      state.visFilter = e.target.value;
      state.page = 1;
      renderItemsListOnly();
    });
    $('lf-tier-filter')?.addEventListener('change', e => {
      state.tierFilter = e.target.value;
      state.page = 1;
      renderItemsListOnly();
    });
    $('lf-bulk-tier')?.addEventListener('change', e => {
      const t = e.target.value;
      const prof = getActiveProfile();
      if (!t || !prof || !state.selectedItems.size) return;
      snapshotForUndo();
      for (const name of state.selectedItems) {
        prof.itemOverrides[name] = {
          ...(prof.itemOverrides[name] || {}),
          visibility: t === 'Hidden' ? 'Hide' : 'Show',
          tier: t,
          actionsPatch: E().getTierStyleActions(t)
        };
      }
      e.target.value = '';
      saveStore(); recomputeAll(); renderCurrentView();
    });

    // Change events inside dynamic panes (tier dropdowns, sim options, build iLvl)
    shell.addEventListener('change', e => {
      const tSel = e.target.closest('[data-lf-move-tier]');
      if (tSel) {
        const name = tSel.dataset.lfMoveTier;
        const tier = tSel.value;
        const prof = getActiveProfile();
        if (!prof || !name) return;
        snapshotForUndo();
        prof.itemOverrides[name] = {
          ...(prof.itemOverrides[name] || {}),
          visibility: tier === 'Hidden' ? 'Hide' : 'Show',
          tier,
          actionsPatch: E().getTierStyleActions(tier)
        };
        saveStore(); recomputeAll(); renderCurrencyBoard();
        return;
      }
      if (e.target.id === 'lf-sim-scenario') { state.simScenarioId = e.target.value; state.simSelectedTrace = null; renderSimulator(); return; }
      if (e.target.id === 'lf-sim-area') { state.simAreaLevel = Math.max(1, Math.min(100, Number(e.target.value) || 80)); renderSimulator(); return; }
      if (e.target.id === 'lf-sim-show-hidden') { state.simShowHidden = e.target.checked; renderSimulator(); return; }
      if (e.target.id === 'lf-sim-compare') { state.simCompareMode = e.target.checked; renderSimulator(); return; }
      if (e.target.id === 'lf-build-min-ilvl') { state.buildSyncOpts.minIlvl = Number(e.target.value) || 0; renderChangesView(); return; }
      if (e.target.id === 'lf-prof-compare-sel') { state.compareProfileId = e.target.value; renderProfilesView(); }
    });

    // Drag and Drop on Currency Tier Board
    let draggedCurrency = '';
    shell.addEventListener('dragstart', e => {
      const card = e.target.closest('[data-lf-drag-item]');
      if (!card) return;
      draggedCurrency = card.dataset.lfDragItem;
      card.classList.add('dragging');
    });
    shell.addEventListener('dragend', e => {
      e.target.closest('[data-lf-drag-item]')?.classList.remove('dragging');
      shell.querySelectorAll('.lf-tier-col.drag-over').forEach(c => c.classList.remove('drag-over'));
    });
    shell.addEventListener('dragover', e => {
      const col = e.target.closest('[data-lf-drop-tier]');
      if (col) { e.preventDefault(); col.classList.add('drag-over'); }
    });
    shell.addEventListener('dragleave', e => {
      const col = e.target.closest('[data-lf-drop-tier]');
      if (col) col.classList.remove('drag-over');
    });
    shell.addEventListener('drop', e => {
      const col = e.target.closest('[data-lf-drop-tier]');
      if (!col || !draggedCurrency) return;
      e.preventDefault();
      col.classList.remove('drag-over');
      const tier = col.dataset.lfDropTier;
      const prof = getActiveProfile();
      if (!prof) return;
      snapshotForUndo();
      prof.itemOverrides[draggedCurrency] = {
        ...(prof.itemOverrides[draggedCurrency] || {}),
        visibility: tier === 'Hidden' ? 'Hide' : 'Show',
        tier,
        actionsPatch: E().getTierStyleActions(tier)
      };
      draggedCurrency = '';
      saveStore(); recomputeAll(); renderCurrencyBoard();
    });

    // Export Modal listeners
    const expModal = $('lf-export-modal');
    const closeExp = () => { if (expModal) expModal.hidden = true; };
    $('lf-export-close')?.addEventListener('click', closeExp);
    expModal?.addEventListener('click', e => {
      if (e.target === expModal) { closeExp(); return; }
      const bId = e.target.closest('button')?.id;
      if (bId === 'lf-exp-choose-dir') {
        root.poeCompanion?.chooseFilterFolder?.().then(r => { if (r && !r.canceled) openExportModal(); });
      } else if (bId === 'lf-exp-open-dir') {
        root.poeCompanion?.openFilterFolder?.();
      } else if (bId === 'lf-exp-reset-dir') {
        root.poeCompanion?.resetFilterFolder?.().then(() => openExportModal());
      }
    });
    $('lf-copy-filter-btn')?.addEventListener('click', async () => {
      await navigator.clipboard.writeText(state.compiled?.text || '');
      const st = $('lf-export-status');
      if (st) st.textContent = tr('Filter code copied to clipboard.', 'Filtre kodu panoya kopyalandı.');
    });
    $('lf-save-as-btn')?.addEventListener('click', async () => {
      const prof = getActiveProfile();
      const name = $('lf-export-filename')?.value || prof?.exportFilename || 'PoE2Companion';
      try {
        const res = await root.poeCompanion?.exportFilterAs?.({ name, content: state.compiled?.text || '' });
        const st = $('lf-export-status');
        if (st && res && !res.canceled) st.textContent = `${tr('Saved to:', 'Kaydedildi:')} ${res.filePath}`;
      } catch (err) {
        const st = $('lf-export-status');
        if (st) st.textContent = err.message;
      }
    });
    $('lf-save-extra-btn')?.addEventListener('click', async () => {
      try {
        const r = await root.poeCompanion.installFilter({ name: 'PoE2-Companion-Important-Drops', content: buildExtraImportantDropsText() });
        const st = $('lf-export-status');
        if (st) st.textContent = `${tr('Important drops filter saved:', 'Önemli eşya filtresi kaydedildi:')} ${r.filePath}`;
      } catch (err) {
        const st = $('lf-export-status');
        if (st) st.textContent = err.message;
      }
    });
    $('lf-save-game-btn')?.addEventListener('click', async () => {
      const prof = getActiveProfile();
      const fname = ($('lf-export-filename')?.value || prof?.exportFilename || 'PoE2Companion_Conquerors').trim();
      if (prof) { prof.exportFilename = fname; saveStore(); }
      const st = $('lf-export-status');
      try {
        const res = await root.poeCompanion.installFilter({ name: fname, content: state.compiled?.text || '' });
        if (prof) { prof.lastExported = new Date().toISOString(); saveStore(); }
        if (st) {
          const warnSound = res.missingSounds?.length ? ` (${res.missingSounds.length} ${tr('missing custom sounds', 'eksik özel ses')})` : '';
          st.textContent = `${tr('Saved & verified:', 'Kaydedildi ve doğrulandı:')} ${res.filePath} (${res.lineCount} lines${warnSound}). ${tr('Reload inside PoE 2.', 'PoE 2 içinden yenileyin.')}`;
        }
        setMsg(`${tr('Saved:', 'Kaydedildi:')} ${res.filePath}`);
      } catch (err) {
        if (st) st.textContent = err.message;
      }
    });

    // New Custom Rule Modal listeners
    const nrModal = $('lf-new-rule-modal');
    const closeNr = () => { if (nrModal) nrModal.hidden = true; };
    $('lf-new-rule-close')?.addEventListener('click', closeNr);
    $('lf-new-rule-cancel')?.addEventListener('click', closeNr);
    nrModal?.addEventListener('click', e => { if (e.target === nrModal) closeNr(); });
    $('lf-new-rule-save')?.addEventListener('click', () => {
      const prof = getActiveProfile();
      if (!prof) return;
      const bases = ($('lf-nr-bases')?.value || '').split(/[\n,]+/).map(s => s.trim()).filter(Boolean);
      const cls = ($('lf-nr-class')?.value || '').trim();
      if (!bases.length && !cls) return;
      const cond = {};
      if (cls) cond.Class = { op: '==', values: [cls] };
      if (bases.length) cond.BaseType = { op: '==', values: bases };
      const rar = $('lf-nr-rarity')?.value;
      if (rar) cond.Rarity = { op: '>=', values: [rar] };
      const ilvl = Number($('lf-nr-ilvl')?.value);
      if (ilvl > 0) cond.ItemLevel = { op: '>=', values: [ilvl] };
      const corr = $('lf-nr-corr')?.value;
      if (corr) cond.Corrupted = { op: '==', values: [corr] };
      const tier = $('lf-nr-tier')?.value || 'A';
      snapshotForUndo();
      prof.customRules.unshift({
        ruleId: `custom_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        comment: ($('lf-nr-comment')?.value || '').trim() || `Custom: ${bases[0] || cls}`,
        visibility: $('lf-nr-vis')?.value || 'Show',
        continueMatching: false,
        conditions: cond,
        actions: E().getTierStyleActions(tier),
        unknownLines: [],
        enabled: true,
        dirty: true,
        sourceLayer: 'customization'
      });
      saveStore(); recomputeAll(); closeNr(); openTab('changes');
      setMsg(tr('Added custom rule to active profile.', 'Aktif profile özel kural eklendi.'));
    });

    // Global Filter Studio hotkeys (only active on #page-filter!)
    document.addEventListener('keydown', e => {
      if (!$('page-filter')?.classList.contains('active')) return;
      const inInput = /^(INPUT|TEXTAREA|SELECT)$/i.test(e.target?.tagName || '');
      if (e.ctrlKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (state.activeSubtab !== 'editor') openTab('editor');
        $('lf-item-search')?.focus();
        $('lf-item-search')?.select();
      } else if (e.ctrlKey && !inInput && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        undo();
      } else if (e.ctrlKey && !inInput && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redo();
      }
    });
  }

  function openTab(tabId) {
    state.activeSubtab = tabId || 'editor';
    const shell = $('lf-shell');
    if (shell) {
      shell.querySelectorAll('[data-lf-tab]').forEach(t => {
        const match = t.dataset.lfTab === state.activeSubtab;
        t.classList.toggle('active', match);
        t.setAttribute('aria-selected', String(match));
      });
      shell.querySelectorAll('.lf-view').forEach(v => v.classList.toggle('active', v.id === `lf-view-${state.activeSubtab}`));
    }
    renderCurrentView();
  }

  function addBaseType(baseName) {
    const clean = String(baseName || '').trim();
    if (!clean) return;
    if (!state.initialized) init();
    const prof = getActiveProfile();
    if (prof) {
      snapshotForUndo();
      prof.itemOverrides[clean] = {
        ...(prof.itemOverrides[clean] || {}),
        visibility: 'Show',
        tier: prof.itemOverrides[clean]?.tier || 'S',
        actionsPatch: prof.itemOverrides[clean]?.actionsPatch || E().getTierStyleActions('S')
      };
      prof.lastModified = new Date().toISOString();
      saveStore();
      recomputeAll();
    }
    state.activeItemKey = clean;
    document.querySelector('.nav[data-page="filter"]')?.click();
    openTab('editor');
    setMsg(`${tr('Highlighted in filter:', 'Filtrede vurgulandı:')} "${clean}".`);
  }

  function syncBuildBases(buildData) {
    if (!buildData) return;
    if (!state.initialized) init();
    const prof = getActiveProfile();
    if (!prof) return;
    const result = E().buildRulesFromBuild(buildData, state.baseAst, prof, state.buildSyncOpts);
    snapshotForUndo();
    prof.buildRules = result.rules;
    prof.linkedBuild = buildData.name || '';
    prof.lastModified = new Date().toISOString();
    saveStore();
    recomputeAll();
    renderCurrentView();
    setMsg(`${tr('Synced build focus rules:', 'Build odak kuralları eşitlendi:')} ${result.rules.length} (${buildData.name || 'Active Build'}).`);
  }

  function onActiveBuildChanged() {
    if (state.initialized) renderToolbarMeta();
  }

  async function init() {
    if (state.initialized) return;
    state.initialized = true;
    loadStore();
    bindEvents();
    try {
      const [baseRaw, catRes] = await Promise.all([
        root.poeCompanion?.getBaseFilter?.() || Promise.resolve(''),
        root.poeCompanion?.getCatalogueItems?.() || Promise.resolve({ flat: [] })
      ]);
      state.baseRawText = baseRaw || '';
      state.baseAst = E().parseFilterText(state.baseRawText, { sourceVersion: 'Conquerors V3.9' });
      state.catalogueItems = Array.isArray(catRes?.flat) ? catRes.flat : [];
      for (const item of state.catalogueItems) {
        if (item.baseType) state.validRegistrySet.add(String(item.baseType).toLowerCase());
        if (item.name) state.validRegistrySet.add(String(item.name).toLowerCase());
      }
      await refreshFolderInfo();
      recomputeAll();
      renderCurrentView();
    } catch (err) {
      setMsg(`${tr('Failed to initialize Loot Filter Studio:', 'Loot Filter Studio başlatılamadı:')} ${err.message}`, true);
    }
  }

  root.filterWorkspace = {
    init,
    openTab,
    addBaseType,
    syncBuildBases,
    onActiveBuildChanged,
    renderCurrentView,
    getCompiledText: () => state.compiled?.text || state.baseRawText || '',
    getState: () => state
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
