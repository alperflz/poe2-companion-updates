(function (root) {
  'use strict';

  const UC = root.PoeUpgradeContext;
  const CMP = root.PoeUpgradeComparison;
  const COMPAT = root.PoeUpgradeCompatibility;
  const QB = root.PoeUpgradeQueryBuilder;
  const RANK = root.PoeUpgradeRanking;
  const IP = root.PoeItemPresentation;
  const isTr = () => root.PoeI18n?.getLanguage?.() === 'tr';
  const tr = (en, trTxt) => (isTr() ? trTxt : en);

  const SESSION_STORAGE_KEY = 'poe2-upgrade-finder-session-v1';
  const SNAPSHOT_STORAGE_KEY = 'poe2-upgrade-current-snapshots-v1';

  const ICONS = {
    search: '<svg class="ui-svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>',
    bookmark: '<svg class="ui-svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z"/></svg>',
    bookmarkFill: '<svg class="ui-svg" width="13" height="13" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z"/></svg>',
    ext: '<svg class="ui-svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/></svg>',
    copy: '<svg class="ui-svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>',
    upRight: '<svg class="ui-svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 7h10v10"/><path d="M7 17 17 7"/></svg>',
    downRight: '<svg class="ui-svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m7 7 10 10"/><path d="M17 7v10H7"/></svg>',
    compare: '<svg class="ui-svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 3 4 7l4 4"/><path d="M4 7h16"/><path d="m16 21 4-4-4-4"/><path d="M20 17H4"/></svg>',
    warn: '<svg class="ui-svg" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/></svg>',
    info: '<svg class="ui-svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/></svg>',
    chevDown: '<svg class="ui-svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>',
    chevRight: '<svg class="ui-svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>',
    clip: '<svg class="ui-svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="8" height="4" x="8" y="2" rx="1" ry="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/></svg>'
  };

  function esc(v) {
    return String(v ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  /**
   * Strip internal Electron/IPC prefixes and translate common parser/network errors into user-friendly guidance.
   */
  function formatUserError(errOrRes, context = 'search') {
    const raw = typeof errOrRes === 'string'
      ? errOrRes
      : (errOrRes?.message || errOrRes?.error || '');
    const stripped = String(raw || '')
      .replace(/^Error invoking remote method '[^']+':\s*/i, '')
      .replace(/^Error:\s*/i, '')
      .trim();

    if (/Could not read PoE 2 item text|invalid_item_text|unsupported_item_format/i.test(stripped) || context === 'paste' && /read|text|parse/i.test(stripped)) {
      return 'Could not read item text. Hover over the item in-game with the language set to English and copy it again with Ctrl+C.';
    }
    if (/empty_clipboard|panoda.*yok/i.test(stripped)) {
      return 'No item text found in clipboard. Hover over an item in-game and copy it with Ctrl+C first.';
    }
    if (/Unable to connect|ENOTFOUND|ECONNREFUSED|network|offline/i.test(stripped)) {
      return 'Unable to connect to the Trade server. Check your internet connection and try again.';
    }
    if (/429|rate limit/i.test(stripped)) {
      return stripped || 'Trade rate limit reached. Please wait a moment and try again.';
    }
    if (stripped) return stripped;
    return context === 'paste'
      ? 'Could not parse item text. Paste valid PoE 2 item text.'
      : 'An unexpected error occurred during the operation.';
  }

  function createUpgradeFinderWorkspace(deps = {}) {
    let session = loadSavedSession();
    let resultsSubTab = 'results'; // 'results' | 'shortlist' | 'draft'
    let searchState = { status: 'idle', message: '', tradeUrl: '', available: 0, constrained: false, hasMore: false, searchId: '' };
    let pasteNotice = { visible: false, message: '', targetSlot: null };
    let sortBy = 'default';
    let resultFilters = { withinBudget: false, hardOnly: false, upgradesOnly: false, hideConflicts: false };
    let evaluatedList = [];
    let excludedOffBaseCount = 0;
    let selectedCandidateId = '';
    let draftPreviewSlotItems = {}; // slotKey -> candidateItem (isolated non-destructive draft!)
    let activeProposal = null;
    let charStats = { level: null, str: null, dex: null, int: null };
    let iconCache = {};
    let modalMode = null; // null | 'paste_current' | 'paste_candidate'
    let modalTargetSlot = null;
    let confirmClearAllGear = false;
    let advancedOpen = false;
    let navCollapsed = false;
    let inspCollapsed = false;
    let heroOverflowOpen = false;
    let rfilterPopoverOpen = false;
    let footerOverflowOpen = false;
    let navGroupOpen = { utility: false, jewel: false };
    let inspActiveTab = 'target'; // 'target' | 'current' | 'compare'
    let inspTableView = 'all'; // 'all' | 'cur_cand' | 'cand_tar'
    let workspaceScreen = session.workspaceScreen || 'overview'; // 'overview' | 'search' | 'results'
    let expandedCompareOpen = false;
    let expandedCompareMode = 'semantic'; // 'semantic' | 'sources'
    let gmInspectSlot = session.selectedSlot || 'Weapon 1';
    let searchRequestToken = 0;

    function setScreen(nextScreen, opts = {}) {
      workspaceScreen = nextScreen;
      session.workspaceScreen = nextScreen;
      heroOverflowOpen = false;
      rfilterPopoverOpen = false;
      footerOverflowOpen = false;
      if (nextScreen === 'search') {
        inspActiveTab = 'target';
      } else if (nextScreen === 'results' && selectedCandidateId) {
        inspActiveTab = 'compare';
      }
      if (!opts.silent) {
        persistSession();
        renderAll();
      }
    }

    const $ = id => document.getElementById(id);

    function currentContextKey() {
      return `${session.targetBuildName}|${session.targetEquipmentSetId}|${session.targetWeaponSetId}|${session.selectedSlot}|${session.league}`;
    }

    function loadSavedSession() {
      try {
        const raw = localStorage.getItem(SESSION_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && typeof parsed === 'object') {
            return UC.createUpgradeSession(parsed);
          }
        }
      } catch {}
      return UC.createUpgradeSession();
    }

    function persistSession() {
      try {
        const toSave = {
          ...session,
          results: (session.results || []).slice(0, 60),
          savedCandidates: (session.savedCandidates || []).slice(0, 40)
        };
        localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(toSave));
      } catch {}
    }

    function loadSnapshots() {
      try {
        const arr = JSON.parse(localStorage.getItem(SNAPSHOT_STORAGE_KEY) || '[]');
        return Array.isArray(arr) ? arr : [];
      } catch {
        return [];
      }
    }

    function saveSnapshots(list) {
      try {
        localStorage.setItem(SNAPSHOT_STORAGE_KEY, JSON.stringify((list || []).slice(0, 15)));
      } catch {}
    }

    function getTargetBuildData() {
      return deps.getTargetBuild?.(session.targetBuildName, session.targetEquipmentSetId, session.targetWeaponSetId) || {
        buildName: '',
        className: '',
        ascendancy: '',
        mainSkill: '',
        skillsText: '',
        passivesText: '',
        keystones: [],
        passiveSummary: null,
        sets: [],
        activeSetId: '',
        weaponSets: [],
        activeWeaponSetId: 1,
        primaryMap: {},
        utility: [],
        jewels: [],
        iconMap: {}
      };
    }

    function getCombinedIconMap() {
      const target = getTargetBuildData();
      return { ...(target.iconMap || {}), ...iconCache };
    }

    function getSlotTargetItem(slotKey, targetData) {
      if (!targetData) return null;
      if (slotKey.startsWith('Flask ')) {
        const flasks = (targetData.utility || []).filter(it => IP?.classifyUtilityKind?.(it) !== 'charm');
        const idx = Number(slotKey.split(' ')[1]) - 1;
        return flasks[idx] ? UC.normalizeItem(flasks[idx], 'target', slotKey) : null;
      }
      if (slotKey.startsWith('Charm ')) {
        const charms = (targetData.utility || []).filter(it => IP?.classifyUtilityKind?.(it) === 'charm');
        const idx = Number(slotKey.split(' ')[1]) - 1;
        return charms[idx] ? UC.normalizeItem(charms[idx], 'target', slotKey) : null;
      }
      if (slotKey === 'Jewel') {
        const firstJewel = (targetData.jewels || [])[0];
        return firstJewel ? UC.normalizeItem(firstJewel, 'target', 'Jewel') : null;
      }
      const raw = targetData.primaryMap?.[slotKey];
      return raw ? UC.normalizeItem(raw, 'target', slotKey) : null;
    }

    function getSlotCurrentItem(slotKey) {
      const raw = session.currentGear?.[slotKey];
      return raw ? UC.normalizeItem(raw, 'current', slotKey) : null;
    }

    function getItemAssetInfo(item, slotKey = '') {
      if (!item) return { src: '', isFallback: false };
      if (item.iconUrl && /^https:|^file:|^data:/i.test(item.iconUrl)) {
        return { src: item.iconUrl, isFallback: false };
      }
      const icons = getCombinedIconMap();
      const pres = IP.resolveItemPresentation(item);
      const explicit = (item.rarity === 'unique' && item.name && icons[item.name.toLowerCase()])
        || icons[String(pres.primaryName || '').toLowerCase()]
        || icons[String(item.baseType || '').toLowerCase()];
      if (explicit && typeof explicit === 'string' && !/SkillIcons|passives/i.test(explicit)) {
        return { src: explicit, isFallback: false };
      }
      if (deps.resolveItemImage) {
        const res = deps.resolveItemImage(item, slotKey || item.slot);
        if (res?.src) return res;
      }
      return { src: '', isFallback: true };
    }

    function getSlotArtClass(slotKey = '') {
      if (slotKey === 'Weapon 1' || slotKey === 'Weapon 2') return 'is-art-weapon';
      if (slotKey.startsWith('Ring') || slotKey === 'Amulet' || slotKey.startsWith('Charm') || slotKey === 'Jewel') return 'is-art-compact';
      return 'is-art-armour';
    }

    function renderItemThumbHtml(item, slotLabel = '') {
      const { src, isFallback } = getItemAssetInfo(item, slotLabel);
      const artCls = getSlotArtClass(slotLabel || item?.slot || '');
      if (src) {
        return `<img class="upg-item-img ${artCls}${isFallback ? ' is-fallback' : ''}" src="${esc(src)}" loading="lazy" alt="${esc(item?.baseType || slotLabel)}" onerror="this.style.display='none';this.nextElementSibling.style.display='grid'"><span class="upg-item-ph" style="display:none">${esc((item?.baseType || slotLabel || '?').slice(0, 2).toUpperCase())}</span>`;
      }
      return `<span class="upg-item-ph">${esc((item?.baseType || slotLabel || '?').slice(0, 2).toUpperCase())}</span>`;
    }

    function enforceModeBaselineGuard() {
      const cur = getSlotCurrentItem(session.selectedSlot);
      const tar = getSlotTargetItem(session.selectedSlot, getTargetBuildData());
      if (!cur && (session.searchIntent === 'improve_current' || session.searchMode === 'direct')) {
        session.searchIntent = tar ? 'find_target' : 'custom';
        session.searchMode = UC.mapIntentToMode ? UC.mapIntentToMode(session.searchIntent) : (tar ? 'target' : 'budget');
      }
    }

    /**
     * Invalidate active results whenever build/slot/league changes so stale results NEVER masquerade under a new context!
     */
    function handleContextChange() {
      searchRequestToken++;
      if (searchState.status === 'searching') {
        window.poeCompanion?.cancelUpgradeTrade?.().catch(() => {});
      }
      const nextKey = currentContextKey();
      if (session.resultsContextKey && session.resultsContextKey !== nextKey) {
        session.results = [];
        evaluatedList = [];
        excludedOffBaseCount = 0;
        selectedCandidateId = '';
        searchState = { status: 'idle', message: '', tradeUrl: '', available: 0, constrained: false, hasMore: false, searchId: '' };
      }
      pasteNotice = { visible: false, message: '', targetSlot: null };
    }

    function syncDefaultsFromContext(forcePriorities = false, preserveUserOverrides = false) {
      const targetData = getTargetBuildData();
      if (!session.targetBuildName && targetData.buildName) session.targetBuildName = targetData.buildName;
      if (!session.targetEquipmentSetId && targetData.activeSetId) session.targetEquipmentSetId = targetData.activeSetId;

      const cur = getSlotCurrentItem(session.selectedSlot);
      const tar = getSlotTargetItem(session.selectedSlot, targetData);
      enforceModeBaselineGuard();

      if (!session.searchScope) session.searchScope = 'exact_target';
      session.hardConstraints.requireBaseType = session.searchScope === 'exact_target';

      // Direct Grouped Semantic Target Stats (V5 single source of truth + backward-compatible flat list)
      session.groupedTargetSelections = QB.buildGroupedTargetModifierSelections
        ? QB.buildGroupedTargetModifierSelections(tar, session.selectedSlot, preserveUserOverrides ? session.groupedTargetSelections : [])
        : [];
      session.targetModifierSelections = QB.buildTargetModifierSelections
        ? QB.buildTargetModifierSelections(tar, session.selectedSlot, preserveUserOverrides ? session.targetModifierSelections : [])
        : [];

      const goals = QB.getApplicableUpgradeGoals(session.selectedSlot, { currentItem: cur, targetItem: tar });
      if (!session.upgradeGoal || !goals.some(g => g.id === session.upgradeGoal)) {
        session.upgradeGoal = goals[0]?.id || 'custom';
      }

      if (forcePriorities) {
        if (preserveUserOverrides && session.priorities.length) {
          const suggested = QB.suggestBuildPriorities({
            slotKey: session.selectedSlot,
            currentItem: cur,
            targetItem: tar,
            buildMeta: { skillsText: targetData.skillsText, className: targetData.className, ascendancy: targetData.ascendancy },
            passiveSummary: targetData.passiveSummary,
            upgradeGoal: session.upgradeGoal
          });
          const preserved = session.priorities.filter(p => p.source === 'user' || p.requirementKind === 'hard' || p.requirementKind === 'protected');
          const preservedKeys = new Set(preserved.map(p => p.key));
          session.priorities = [...preserved, ...suggested.filter(s => !preservedKeys.has(s.key))];
        } else if (!tar || !session.targetModifierSelections.length) {
          session.priorities = QB.suggestBuildPriorities({
            slotKey: session.selectedSlot,
            currentItem: cur,
            targetItem: tar,
            buildMeta: { skillsText: targetData.skillsText, className: targetData.className, ascendancy: targetData.ascendancy },
            passiveSummary: targetData.passiveSummary,
            upgradeGoal: session.upgradeGoal
          });
        } else {
          // Target has direct selectable modifiers; keep custom numeric priorities empty until user adds or requests suggestion
          session.priorities = [];
        }
      }
    }

    function buildEvalContext() {
      const targetData = getTargetBuildData();
      const curItem = getSlotCurrentItem(session.selectedSlot);
      const tarItem = getSlotTargetItem(session.selectedSlot, targetData);
      const allCur = {};
      for (const s of UC.ALL_SLOTS) {
        const it = getSlotCurrentItem(s.key);
        if (it) allCur[s.key] = it;
      }
      return {
        targetData,
        curItem,
        tarItem,
        allCur,
        characterContext: {
          level: Number(charStats.level || 0) || null,
          str: Number.isFinite(charStats.str) ? charStats.str : null,
          dex: Number.isFinite(charStats.dex) ? charStats.dex : null,
          int: Number.isFinite(charStats.int) ? charStats.int : null
        },
        buildContext: {
          keystones: targetData.keystones || [],
          passivesText: targetData.passivesText || '',
          targetPrimaryMap: targetData.primaryMap || {}
        }
      };
    }

    function reevaluateCandidates() {
      const ctx = buildEvalContext();
      const tarRef = ctx.tarItem || ctx.curItem;
      const isUniqueTarget = ctx.tarItem?.rarity === 'unique' && Boolean(ctx.tarItem?.name);
      const expectedBaseType = session.searchScope === 'exact_target' && !isUniqueTarget
        ? (tarRef?.baseType || '')
        : (session.searchScope === 'custom_type' ? (session.customTypeFilter?.baseType || '') : '');
      const expectedUniqueName = session.searchScope === 'exact_target' && isUniqueTarget
        ? ctx.tarItem.name
        : '';

      const hc = {
        ...session.hardConstraints,
        requireBaseType: session.searchScope === 'exact_target',
        requiredBaseType: expectedBaseType,
        requiredUniqueName: expectedUniqueName
      };

      const rawEvaluated = (session.results || []).map(cand => RANK.evaluateCandidate({
        slotKey: session.selectedSlot,
        searchMode: session.searchMode,
        searchScope: session.searchScope,
        expectedBaseType,
        expectedUniqueName,
        currentItem: ctx.curItem,
        targetItem: ctx.tarItem,
        candidateItem: cand,
        priorities: session.priorities,
        groupedTargetSelections: session.groupedTargetSelections,
        targetModifierSelections: session.targetModifierSelections,
        hardConstraints: hc,
        budget: session.budget,
        allCurrentGear: ctx.allCur,
        characterContext: ctx.characterContext,
        buildContext: ctx.buildContext
      }));

      const scoped = RANK.filterCandidatesByScope
        ? RANK.filterCandidatesByScope(rawEvaluated, { searchScope: session.searchScope, expectedBaseType, expectedUniqueName })
        : { matched: rawEvaluated, excluded: [] };
      excludedOffBaseCount = scoped.excluded.length;
      evaluatedList = RANK.sortEvaluatedCandidates(scoped.matched, sortBy);

      if (selectedCandidateId && !evaluatedList.some(e => e.candidate.id === selectedCandidateId)) {
        selectedCandidateId = evaluatedList[0]?.candidate?.id || '';
      } else if (!selectedCandidateId && evaluatedList.length) {
        selectedCandidateId = evaluatedList[0].candidate.id;
      }
    }

    function renderContextToolbar() {
      const buildSel = $('upg-target-build');
      const eqSetSel = $('upg-eq-set');
      const eqSetWrap = $('upg-eq-set-wrap');
      const wsSel = $('upg-weapon-set');
      const wsWrap = $('upg-weapon-set-wrap');
      const leagueSel = $('upg-league');
      const curStateEl = $('upg-current-status');

      const profiles = deps.getProfiles?.() || [];
      const targetData = getTargetBuildData();

      if (buildSel) {
        buildSel.innerHTML = profiles.length
          ? profiles.map(p => `<option value="${esc(p.name)}" ${p.name === session.targetBuildName ? 'selected' : ''}>${esc(p.name)}</option>`).join('')
          : '<option value="">No Saved Builds</option>';
      }
      if (eqSetSel && eqSetWrap) {
        const sets = targetData.sets || [];
        eqSetWrap.hidden = sets.length <= 1;
        eqSetSel.innerHTML = sets.map(s => `<option value="${esc(s.id)}" ${String(s.id) === String(targetData.activeSetId) ? 'selected' : ''}>${esc(s.title)}</option>`).join('');
      }
      if (wsSel && wsWrap) {
        const wsets = targetData.weaponSets || [];
        wsWrap.hidden = wsets.length <= 1;
        wsSel.innerHTML = wsets.map(w => `<option value="${esc(w.id)}" ${Number(w.id) === Number(session.targetWeaponSetId) ? 'selected' : ''}>${esc(w.label)}</option>`).join('');
      }
      if (leagueSel) {
        const leagues = deps.getLeagues?.() || [session.league || 'Conquerors of Wraeclast', 'Standard'];
        leagueSel.innerHTML = leagues.map(l => `<option value="${esc(l)}" ${l === session.league ? 'selected' : ''}>${esc(l)}</option>`).join('');
      }

      const giantsBlood = COMPAT.hasGiantsBlood({ keystones: targetData.keystones || [], passivesText: targetData.passivesText || '' });
      const prog = UC.countCurrentGearProgress(session.currentGear, giantsBlood);
      if (curStateEl) {
        curStateEl.textContent = prog.recorded > 0 ? `${prog.recorded}/${prog.total}` : `0/${prog.total}`;
        curStateEl.title = prog.statusLabel;
        curStateEl.classList.toggle('has-data', prog.recorded > 0);
      }

      const metaSumEl = $('upg-char-meta-summary');
      if (metaSumEl) {
        const attrParts = [];
        if (charStats.level > 0) attrParts.push(`Lv ${charStats.level}`);
        const attrs = [
          charStats.str != null ? `${charStats.str}S` : '',
          charStats.dex != null ? `${charStats.dex}D` : '',
          charStats.int != null ? `${charStats.int}I` : ''
        ].filter(Boolean);
        if (attrs.length) attrParts.push(attrs.join('/'));
        metaSumEl.textContent = attrParts.length ? attrParts.join(' · ') : (prog.recorded > 0 ? tr('Partial context', 'Kısmi bağlam') : tr('Character missing', 'Karakter eksik'));
      }

      if ($('upg-char-lv')) $('upg-char-lv').value = charStats.level || '';
      if ($('upg-char-str')) $('upg-char-str').value = charStats.str ?? '';
      if ($('upg-char-dex')) $('upg-char-dex').value = charStats.dex ?? '';
      if ($('upg-char-int')) $('upg-char-int').value = charStats.int ?? '';

      const wsEl = $('upg-workspace');
      const ovEl = $('upg-screen-overview');
      const searchStageEl = $('upg-search-stage');
      const resStageEl = $('upg-results-stage');
      const hasResultsOrStatus = evaluatedList.length > 0 || (searchState.status !== 'idle' && session.resultsContextKey === currentContextKey());

      if (workspaceScreen === 'results' && !hasResultsOrStatus && resultsSubTab === 'results') {
        workspaceScreen = session.selectedSlot ? 'search' : 'overview';
      }

      if (ovEl) ovEl.hidden = workspaceScreen !== 'overview';
      if (wsEl) {
        wsEl.hidden = workspaceScreen === 'overview';
        wsEl.dataset.upgScreen = workspaceScreen;
        wsEl.classList.toggle('is-nav-collapsed', navCollapsed);
        wsEl.classList.toggle('is-insp-collapsed', inspCollapsed);
      }
      if (searchStageEl) searchStageEl.hidden = workspaceScreen !== 'search';
      if (resStageEl) resStageEl.hidden = workspaceScreen !== 'results';
      if ($('upg-toggle-insp')) $('upg-toggle-insp').hidden = workspaceScreen === 'overview';
      if ($('upg-back-to-results')) $('upg-back-to-results').hidden = !(workspaceScreen === 'search' && hasResultsOrStatus);

      document.querySelectorAll('#upg-breadcrumbs [data-upg-crumb]').forEach(btn => {
        const sc = btn.dataset.upgCrumb;
        btn.classList.toggle('active', sc === workspaceScreen);
        if (sc === 'results') btn.disabled = !hasResultsOrStatus;
      });
    }

    function renderEquipmentOverview() {
      if (workspaceScreen !== 'overview') return;
      const gridEl = $('upg-overview-grid');
      if (!gridEl) return;
      const targetData = getTargetBuildData();
      const subEl = $('upg-ov-sub');
      if (subEl) {
        const metaParts = [targetData.buildName || tr('No Build Selected', 'Build Seçilmedi'), targetData.className, targetData.ascendancy].filter(Boolean);
        subEl.textContent = `${metaParts.join(' · ')} — ${tr('Select a slot to inspect the target item and start a Trade search.', 'Hedef eşyayı incelemek ve Trade araması başlatmak için bir slot seçin.')}`;
      }

      const renderSlotCard = s => {
        const cur = getSlotCurrentItem(s.key);
        const tar = getSlotTargetItem(s.key, targetData);
        const display = tar || cur;
        const pres = display ? IP.resolveItemPresentation(display) : null;
        const tarProf = tar ? CMP.extractItemProfile(tar) : null;
        const semEntries = Object.values(tarProf?.semanticGroups || {}).slice(0, 2);
        const coreBadges = [];
        if (tar?.offence?.physDps > 0) coreBadges.push(`${tar.offence.physDps} pDPS`);
        if (tar?.defences?.armour > 0) coreBadges.push(`${tar.defences.armour} ${tr('Armour', 'Zırh')}`);
        if (tar?.defences?.energyShield > 0) coreBadges.push(`${tar.defences.energyShield} ES`);
        for (const sg of semEntries) {
          coreBadges.push(`${sg.label.split(' ')[0]}: ${sg.totalValue}${sg.unit}`);
        }
        const rarityCls = display ? `is-${display.rarity || 'rare'}` : '';

        const abbr = String(s.shortLabel || s.label || s.key || '?').slice(0, 2).toUpperCase();
        return `<button type="button" class="upg-ov-card ${rarityCls}" data-upg-ov-slot="${esc(s.key)}">
          <div class="upg-ov-card-top">
            <div class="upg-ov-art ${getSlotArtClass(s.key)}">${display ? renderItemThumbHtml(display, s.key) : `<span class="upg-item-ph">${esc(abbr)}</span>`}</div>
            <div class="upg-ov-meta">
              <div class="upg-ov-slot-row">
                <span>${esc(s.label)}</span>
                <span class="upg-ov-cur-pill ${cur ? 'is-ok' : ''}">${cur ? tr('Current ✓', 'Mevcut ✓') : tr('No current', 'Mevcut yok')}</span>
              </div>
              <div class="upg-ov-name">${esc(pres ? pres.primaryName : tr('No Target Selected', 'Hedef Seçilmedi'))}</div>
              ${pres?.secondaryName ? `<div class="upg-ov-subname">${esc(pres.secondaryName)}</div>` : ''}
            </div>
          </div>
          ${coreBadges.length ? `<div class="upg-ov-stats">${coreBadges.slice(0, 3).map(b => `<span class="upg-ov-stat-pill">${esc(b)}</span>`).join('')}</div>` : ''}
          <div class="upg-ov-foot">
            <span>${tar ? tr('Target ready', 'Hedef hazır') : (cur ? tr('Current only', 'Yalnızca mevcut') : tr('Empty slot', 'Boş slot'))}</span>
            <span class="upg-ov-cta">${tr('Inspect & Search →', 'İncele & Ara →')}</span>
          </div>
        </button>`;
      };

      const weaponsAndArmour = UC.PRIMARY_SLOTS.filter(s => ['Weapon 1', 'Weapon 2', 'Helmet', 'Body Armour', 'Gloves', 'Boots'].includes(s.key));
      const accessories = UC.PRIMARY_SLOTS.filter(s => ['Belt', 'Amulet', 'Ring 1', 'Ring 2'].includes(s.key));
      const utilitySlots = UC.EXTRA_SLOTS.filter(s => s.kind === 'utility');
      const jewelSlots = UC.EXTRA_SLOTS.filter(s => s.kind === 'jewel');

      gridEl.innerHTML = `
        <div>
          <div class="upg-ov-sec-title">${tr('Main Weapons & Armour', 'Ana Silah ve Zırhlar')}</div>
          <div class="upg-ov-grid">${weaponsAndArmour.map(renderSlotCard).join('')}</div>
        </div>
        <div>
          <div class="upg-ov-sec-title">${tr('Accessories', 'Aksesuarlar')}</div>
          <div class="upg-ov-grid">${accessories.map(renderSlotCard).join('')}</div>
        </div>
        <div>
          <div class="upg-ov-sec-title">${tr('Flasks, Charms & Passive Jewels', 'Flask, Charm ve Pasif Mücevherler')}</div>
          <div class="upg-ov-grid">${[...utilitySlots, ...jewelSlots].map(renderSlotCard).join('')}</div>
        </div>
      `;
    }

    function renderEquipmentNavigator() {
      const box = $('upg-nav-scroll');
      if (!box) return;
      const targetData = getTargetBuildData();

      if (session.selectedSlot.startsWith('Flask ') || session.selectedSlot.startsWith('Charm ')) navGroupOpen.utility = true;
      if (session.selectedSlot === 'Jewel') navGroupOpen.jewel = true;

      const renderRow = s => {
        const cur = getSlotCurrentItem(s.key);
        const tar = getSlotTargetItem(s.key, targetData);
        const displayItem = cur || tar;
        const pres = displayItem ? IP.resolveItemPresentation(displayItem) : null;
        const isSel = session.selectedSlot === s.key;
        const rarityCls = displayItem ? `is-${displayItem.rarity || 'rare'}` : 'is-empty';

        return `<button type="button" class="upg-nav-row ${rarityCls}${isSel ? ' is-selected' : ''}" data-upg-slot="${esc(s.key)}" title="${esc(s.label)}${pres ? ' · ' + pres.tooltipTitle : ''}">
          <div class="upg-nav-art ${getSlotArtClass(s.key)}">${displayItem ? renderItemThumbHtml(displayItem, s.key) : `<span class="upg-item-ph">${esc(s.shortLabel.slice(0, 2).toUpperCase())}</span>`}</div>
          <div class="upg-nav-meta">
            <div class="upg-nav-top">
              <span class="upg-nav-slot">${esc(s.shortLabel)}</span>
              <span class="upg-nav-dots">
                <i class="upg-dot${cur ? ' is-cur' : ''}" title="${cur ? 'Current item recorded' : 'No current item entered'}"></i>
                <i class="upg-dot${tar ? ' is-tar' : ''}" title="${tar ? 'Target build item present' : 'No target build item'}"></i>
              </span>
            </div>
            <div class="upg-nav-item">${esc(pres ? pres.primaryName : 'Empty')}</div>
          </div>
        </button>`;
      };

      const weaponSlots = UC.PRIMARY_SLOTS.filter(s => s.key === 'Weapon 1' || s.key === 'Weapon 2');
      const armourSlots = UC.PRIMARY_SLOTS.filter(s => ['Helmet', 'Body Armour', 'Gloves', 'Boots'].includes(s.key));
      const accessorySlots = UC.PRIMARY_SLOTS.filter(s => ['Amulet', 'Ring 1', 'Ring 2', 'Belt'].includes(s.key));
      const utilitySlots = UC.EXTRA_SLOTS.filter(s => s.kind === 'utility');
      const jewelSlots = UC.EXTRA_SLOTS.filter(s => s.kind === 'jewel');

      box.innerHTML = `
        <div class="upg-nav-section">
          <div class="upg-nav-sec-hdr">Weapons</div>
          ${weaponSlots.map(renderRow).join('')}
        </div>
        <div class="upg-nav-section">
          <div class="upg-nav-sec-hdr">Armour</div>
          ${armourSlots.map(renderRow).join('')}
        </div>
        <div class="upg-nav-section">
          <div class="upg-nav-sec-hdr">Accessories</div>
          ${accessorySlots.map(renderRow).join('')}
        </div>
        <div class="upg-nav-section">
          <button type="button" class="upg-nav-group-hdr" data-nav-grp="utility">
            <span>Flasks &amp; Charms (${utilitySlots.length})</span>
            <span>${navGroupOpen.utility ? ICONS.chevDown : ICONS.chevRight}</span>
          </button>
          ${navGroupOpen.utility ? utilitySlots.map(renderRow).join('') : ''}
        </div>
        <div class="upg-nav-section">
          <button type="button" class="upg-nav-group-hdr" data-nav-grp="jewel">
            <span>Passive Jewels (${jewelSlots.length})</span>
            <span>${navGroupOpen.jewel ? ICONS.chevDown : ICONS.chevRight}</span>
          </button>
          ${navGroupOpen.jewel ? jewelSlots.map(renderRow).join('') : ''}
        </div>
      `;
    }

    function formatCriterionSummaryTag(p) {
      const lbl = p.label || CMP.METRIC_DEFS[p.key]?.label || p.key;
      const min = Number.isFinite(Number(p.min)) && Number(p.min) > 0 ? Number(p.min) : null;
      let actionWord = 'Preferred';
      if (p.requirementKind === 'hard') actionWord = min !== null ? `Required ≥ ${min}` : 'Required';
      else if (p.requirementKind === 'protected') actionWord = min !== null ? `Protect ≥ ${min}` : 'Protect';
      else if (min !== null) actionWord = `Min +${min}`;
      else if (/dps|armour|evasion|energyShield|moveSpeed|incSpellDmg/i.test(p.key)) actionWord = 'Improve';
      return { lbl, actionWord };
    }

    function renderTargetHero() {
      const heroEl = $('upg-target-hero');
      if (!heroEl) return;
      const targetData = getTargetBuildData();
      const slotDef = UC.ALL_SLOTS.find(s => s.key === session.selectedSlot) || { label: session.selectedSlot };
      const cur = getSlotCurrentItem(session.selectedSlot);
      const tar = getSlotTargetItem(session.selectedSlot, targetData);
      const curPres = cur ? IP.resolveItemPresentation(cur) : null;
      const tarPres = tar ? IP.resolveItemPresentation(tar) : null;
      const tarQuality = tar ? UC.classifyItemDataQuality(tar) : null;
      const heroItem = tar || cur;
      const isUnique = tar?.rarity === 'unique' && Boolean(tar?.name);

      heroEl.className = `upg-target-hero${tar ? ` is-${tar.rarity || 'rare'}` : ''}`;

      const heroTitle = tarPres
        ? tarPres.primaryName
        : (curPres ? `${curPres.primaryName} (${tr('Current Only', 'Yalnızca Mevcut')})` : `${slotDef.label} · ${tr('No Target Selected', 'Hedef Seçilmedi')}`);

      // Strict deduplication of secondary identity / class / data quality metadata
      const seenMeta = new Set([String(heroTitle).toLowerCase(), String(slotDef.label).toLowerCase()]);
      const subParts = [];
      const addMetaPart = txt => {
        const clean = String(txt || '').trim();
        if (!clean || seenMeta.has(clean.toLowerCase())) return;
        seenMeta.add(clean.toLowerCase());
        subParts.push(clean);
      };
      addMetaPart(tarPres?.secondaryName);
      addMetaPart(tar?.itemClass);
      if (tar?.itemLevel > 0) addMetaPart(`iLvl ${tar.itemLevel}`);
      if (tarQuality?.label) addMetaPart(tarQuality.label);
      if (tar?.flags?.corrupted) addMetaPart('Corrupted');

      const checkedCount = (session.groupedTargetSelections || []).filter(g => g.selected || (g.children || []).some(c => c.selected)).length
        || (session.targetModifierSelections || []).filter(m => m.selected).length;

      heroEl.innerHTML = `
        <div class="upg-hero-main">
          <div class="upg-hero-art ${getSlotArtClass(session.selectedSlot)}">${heroItem ? renderItemThumbHtml(heroItem, session.selectedSlot) : `<span class="upg-item-ph">${esc(slotDef.label.slice(0, 2).toUpperCase())}</span>`}</div>
          <div class="upg-hero-meta">
            <div class="upg-hero-title-row">
              <h3 class="upg-hero-title">${esc(heroTitle)}</h3>
              <span class="upg-hero-slot-badge">${esc(slotDef.label)}</span>
              ${tar?.flags?.corrupted ? '<span class="upg-hero-flag is-danger">Corrupted</span>' : ''}
            </div>
            ${subParts.length ? `<div class="upg-hero-sub">${esc(subParts.join(' · '))}</div>` : ''}
            <div class="upg-hero-cur-line">
              <span class="upg-cur-inline"><b>Current:</b> ${curPres ? esc(curPres.primaryName) : '<span class="is-missing-txt">Not set</span>'}</span>
              <button type="button" class="${cur ? 'upg-link-btn' : 'secondary mini-btn'}" id="upg-hero-manage-cur" title="Open Current Gear Manager">${cur ? 'Change / Manage' : '+ Add Current Gear'}</button>
            </div>
          </div>
          <div class="upg-hero-right-actions">
            ${tar ? `<button type="button" class="secondary mini-btn" id="upg-hero-inspect-target" title="Open full Target Item details in the right panel">Details</button>` : ''}
            ${tar ? `<button type="button" class="secondary mini-btn" id="upg-hero-search-alts" title="Search compatible alternative BaseTypes">Alternatives</button>` : ''}
            ${(tar || heroItem) ? `
              <div class="upg-popover-anchor">
                <button type="button" class="secondary icon-btn" id="upg-hero-more-btn" aria-expanded="${heroOverflowOpen}" title="More target actions">···</button>
                <div class="upg-popover-menu" id="upg-hero-more-menu" ${heroOverflowOpen ? '' : 'hidden'}>
                  ${tar && (session.groupedTargetSelections?.length || session.targetModifierSelections?.length) ? `<button type="button" class="upg-pop-item" id="upg-hero-search-mods">${ICONS.search} <span>Search with Stats${checkedCount > 0 ? ` (${checkedCount})` : ''}</span></button>` : ''}
                  ${heroItem ? `<button type="button" class="upg-pop-item" id="upg-hero-overlay">${ICONS.upRight} <span>Open in Trade Overlay</span></button>` : ''}
                  ${tar ? `<button type="button" class="upg-pop-item" id="upg-hero-web">${ICONS.ext} <span>Open on Official Trade</span></button>` : ''}
                </div>
              </div>` : ''}
          </div>
        </div>
      `;
    }

    function renderSearchConfig() {
      const targetData = getTargetBuildData();
      const slotDef = UC.ALL_SLOTS.find(s => s.key === session.selectedSlot) || { label: session.selectedSlot };
      const cur = getSlotCurrentItem(session.selectedSlot);
      const tar = getSlotTargetItem(session.selectedSlot, targetData);
      enforceModeBaselineGuard();
      renderTargetHero();

      const isUniqueTarget = tar?.rarity === 'unique' && Boolean(tar?.name);
      const exactShort = isUniqueTarget ? tar.name : ((tar || cur)?.baseType || 'Exact Base');
      const scopeTabsEl = $('upg-scope-tabs');
      if (scopeTabsEl) {
        const hasExactRef = Boolean(tar?.baseType || cur?.baseType || isUniqueTarget);
        scopeTabsEl.innerHTML = `
          <button type="button" class="set-btn${session.searchScope === 'exact_target' ? ' active' : ''}" data-upg-scope="exact_target" ${!hasExactRef ? 'disabled' : ''} title="Only ${esc(exactShort)} (selected target base/unique)">${esc(exactShort)}</button>
          <button type="button" class="set-btn${session.searchScope === 'compatible_alternatives' ? ' active' : ''}" data-upg-scope="compatible_alternatives" title="Include compatible alternative BaseTypes for the same slot">Alternatives</button>
          <button type="button" class="set-btn${session.searchScope === 'custom_type' ? ' active' : ''}" data-upg-scope="custom_type" title="Choose a custom BaseType or category">Custom Type</button>
        `;
      }

      const intentSel = $('upg-intent-select');
      if (intentSel) {
        const impOpt = intentSel.querySelector('option[value="improve_current"]');
        if (impOpt) impOpt.disabled = !cur;
        intentSel.value = session.searchIntent || 'find_target';
      }

      const goalSel = $('upg-goal-select');
      if (goalSel) {
        const goals = QB.getApplicableUpgradeGoals(session.selectedSlot, { currentItem: cur, targetItem: tar });
        goalSel.innerHTML = goals.map(g => `<option value="${esc(g.id)}" ${g.id === session.upgradeGoal ? 'selected' : ''} title="${esc(g.desc)}">${esc(g.label)}</option>`).join('');
      }

      if ($('upg-budget-amount')) $('upg-budget-amount').value = session.budget.amount ?? '';
      const curSel = $('upg-budget-currency');
      if (curSel) {
        curSel.innerHTML = UC.SUPPORTED_CURRENCIES.map(c =>
          `<option value="${esc(c.id)}" ${c.id === session.budget.currency ? 'selected' : ''}>${esc(c.name)}</option>`
        ).join('');
      }
      const curOrb = $('upg-budget-orb');
      if (curOrb) {
        const meta = UC.getCurrencyMeta(session.budget.currency);
        curOrb.src = meta.asset;
        curOrb.alt = meta.name;
      }

      // Advanced controls
      if ($('upg-search-purpose')) $('upg-search-purpose').value = session.searchPurpose || 'equip';
      if ($('upg-hc-corrupted')) $('upg-hc-corrupted').value = session.hardConstraints.corrupted || 'any';
      if ($('upg-hc-ilvl')) $('upg-hc-ilvl').value = session.hardConstraints.minItemLevel ?? '';
      if ($('upg-hc-reqlv')) $('upg-hc-reqlv').value = session.hardConstraints.maxReqLevel ?? '';
      if ($('upg-custom-base-wrap')) $('upg-custom-base-wrap').hidden = session.searchScope !== 'custom_type';
      if ($('upg-custom-basetype')) $('upg-custom-basetype').value = session.customTypeFilter?.baseType || '';

      const advCount =
        (session.hardConstraints.corrupted && session.hardConstraints.corrupted !== 'any' ? 1 : 0)
        + (Number(session.hardConstraints.minItemLevel) > 0 ? 1 : 0)
        + (Number(session.hardConstraints.maxReqLevel) > 0 ? 1 : 0)
        + (session.searchPurpose === 'craft' ? 1 : 0)
        + (session.serverSort && session.serverSort !== 'auto' ? 1 : 0)
        + (session.priorities.length ? 1 : 0);
      const advBadge = $('upg-adv-badge');
      if (advBadge) {
        advBadge.textContent = String(advCount);
        advBadge.hidden = advCount === 0;
      }
      const advDrawer = $('upg-advanced-drawer');
      if (advDrawer) advDrawer.hidden = !advancedOpen;
      if ($('upg-toggle-advanced')) $('upg-toggle-advanced').setAttribute('aria-expanded', String(advancedOpen));

      // V6 Aligned Target Modifier Table (constant-height rows, expandable subdrawer for Max/Source details)
      const tGroups = Array.isArray(session.groupedTargetSelections) ? session.groupedTargetSelections : [];
      const isGrpActive = g => Boolean(g.selected || (g.children || []).some(c => c.selected));
      const checkedGrpCount = tGroups.filter(isGrpActive).length;
      const tmodListEl = $('upg-target-mod-list');
      if (tmodListEl) {
        tmodListEl.hidden = !tGroups.length;
        const headerHtml = `<div class="upg-mod-tbl-hdr">
          <span></span>
          <span>Stat / Modifier</span>
          <span class="num">Target</span>
          <span class="num">Min</span>
          <span>Mode</span>
          <span>Source</span>
          <span></span>
        </div>`;
        const rowsHtml = tGroups.map((g, gi) => {
          const active = isGrpActive(g);
          const hasMultiSources = (g.children || []).length > 1;
          const totalDisplay = g.totalTargetValue !== null ? `${g.totalTargetValue}${g.unit || ''}` : '—';
          const distinctSources = [...new Set((g.children || []).map(c => c.sourceKind).filter(Boolean))];
          const srcShort = hasMultiSources ? `${g.children.length} sources` : (g.children[0]?.sourceType || 'Explicit');
          const mapDotCls = g.tradeMappingAvailable ? 'is-ok' : 'is-local';
          const mapTip = g.tradeMappingAvailable
            ? 'Filtered on the server directly via Official Trade'
            : 'No Trade ID mapping — checked locally on fetched results';
          const subTags = [];
          if (g.modScope === 'local') subTags.push('Local');
          if (g.isConditional) subTags.push('Conditional');
          return `
            <div class="upg-mod-row-wrap${active ? ' is-checked' : ''}${g.expanded ? ' is-expanded' : ''}" data-tgrp-idx="${gi}">
              <div class="upg-mod-row">
                <input type="checkbox" class="upg-tmod-check" data-tgrp-check="${gi}" ${active ? 'checked' : ''} aria-label="${esc(g.label)}">
                <div class="upg-mod-name-cell" data-tgrp-toggle="${gi}" title="${esc((g.children || []).map(c => `${c.rawText} (${c.sourceType})`).join('\n'))}">
                  <span class="upg-mod-dot ${mapDotCls}" title="${esc(mapTip)}"></span>
                  <span class="upg-mod-label">${esc(g.label)}</span>
                  ${subTags.length ? `<span class="upg-mod-tag">${esc(subTags.join(' · '))}</span>` : ''}
                </div>
                <span class="upg-mod-target num">${esc(totalDisplay)}</span>
                <input type="number" class="upg-mod-num-in" data-tgrp-min="${gi}" placeholder="${g.totalTargetValue !== null ? g.totalTargetValue : '—'}" value="${g.minValue ?? ''}" aria-label="Minimum ${esc(g.label)}">
                <select class="upg-mod-kind-sel" data-tgrp-kind="${gi}" aria-label="Priority Type">
                  <option value="preferred" ${g.requirementKind !== 'required' ? 'selected' : ''}>Preferred</option>
                  <option value="required" ${g.requirementKind === 'required' ? 'selected' : ''}>Required</option>
                </select>
                <span class="upg-mod-src-lbl is-${esc(g.children[0]?.sourceKind || 'explicit')}" title="${esc(srcShort)}">${esc(srcShort)}</span>
                <button type="button" class="upg-mod-exp-btn" data-tgrp-expand="${gi}" title="Source breakdown, Max cap, and source restriction">${g.expanded ? '▴' : '▾'}</button>
              </div>
              ${g.expanded ? `
                <div class="upg-mod-subdrawer">
                  <div class="upg-mod-sub-opts">
                    <label class="upg-inline-lbl">Max <input type="number" class="upg-mod-num-in" data-tgrp-max="${gi}" placeholder="—" value="${g.maxValue ?? ''}"></label>
                    ${(hasMultiSources || distinctSources.some(s => s !== 'explicit')) ? `
                      <label class="upg-inline-lbl">Source
                        <select class="upg-mod-kind-sel" data-tgrp-src="${gi}" aria-label="Source Restriction">
                          <option value="any" ${g.sourceRestriction === 'any' ? 'selected' : ''}>Effective Total</option>
                          ${distinctSources.map(sk => `<option value="${esc(sk)}" ${g.sourceRestriction === sk ? 'selected' : ''}>${esc(sk[0].toUpperCase() + sk.slice(1))} Only</option>`).join('')}
                        </select>
                      </label>
                    ` : ''}
                    <span class="upg-mod-map-hint">${g.tradeMappingAvailable ? 'Server Trade filter supported' : 'Local evaluation only'}</span>
                  </div>
                  ${(g.children || []).length ? `
                    <div class="upg-tgrp-children">
                      ${(g.children || []).map((c, ci) => `
                        <div class="upg-tgrp-child">
                          <input type="checkbox" class="upg-tmod-check" data-tgrp-child-check="${gi}:${ci}" ${c.selected ? 'checked' : ''} aria-label="${esc(c.rawText)}">
                          <span class="upg-tgrp-child-txt" title="${esc(c.rawText)}">${esc(c.rawText)}</span>
                          <span class="upg-mod-src-lbl is-${esc(c.sourceKind)}">${esc(c.sourceType)}</span>
                        </div>
                      `).join('')}
                    </div>
                  ` : ''}
                </div>
              ` : ''}
            </div>
          `;
        }).join('');
        tmodListEl.innerHTML = headerHtml + rowsHtml;
      }
      if ($('upg-clear-mod-checks')) $('upg-clear-mod-checks').hidden = checkedGrpCount === 0;
      if ($('upg-criteria-count')) {
        const totalCrit = checkedGrpCount + session.priorities.length;
        $('upg-criteria-count').textContent = tGroups.length
          ? `${checkedGrpCount}/${tGroups.length} targets selected${session.priorities.length ? ` · +${session.priorities.length} extra` : ''}`
          : (totalCrit ? `${totalCrit} active` : '');
      }

      // Additional Added Criteria in matching aligned table format
      const prioSummaryEl = $('upg-priority-list');
      if (prioSummaryEl) {
        prioSummaryEl.hidden = !session.priorities.length;
        prioSummaryEl.innerHTML = session.priorities.length
          ? `<div class="upg-added-subhdr">Extra Stat Criteria</div>` + session.priorities.map((p, idx) => {
              const evTip = p.reason || p.provenance || 'User criterion';
              const isLocalOnly = p.tradeMappingAvailable === false;
              return `<div class="upg-mod-row-wrap is-checked is-added-metric" data-prio-idx="${idx}">
                <div class="upg-mod-row">
                  <span class="upg-mod-added-mark" title="${esc(evTip)}">+</span>
                  <div class="upg-mod-name-cell" title="${esc(evTip)}">
                    <span class="upg-mod-dot ${isLocalOnly ? 'is-local' : 'is-ok'}"></span>
                    <span class="upg-mod-label">${esc(p.label || CMP.METRIC_DEFS[p.key]?.label || p.key)}</span>
                  </div>
                  <span class="upg-mod-target num">—</span>
                  <input type="number" class="upg-mod-num-in upg-prio-min" data-prio-min="${idx}" placeholder="Min" value="${p.min ?? ''}" title="Minimum threshold">
                  <select class="upg-mod-kind-sel upg-prio-kind" data-prio-kind="${idx}" aria-label="Constraint Type">
                    <option value="hard" ${p.requirementKind === 'hard' ? 'selected' : ''}>Required</option>
                    <option value="protected" ${p.requirementKind === 'protected' ? 'selected' : ''}>Protect</option>
                    <option value="soft" ${p.requirementKind === 'soft' ? 'selected' : ''}>Preferred</option>
                  </select>
                  <span class="upg-mod-src-lbl">${isLocalOnly ? 'Local' : 'Trade'}</span>
                  <button type="button" class="upg-mini-x" data-prio-del="${idx}" title="Remove criterion">×</button>
                </div>
              </div>`;
            }).join('')
          : '';
      }

      if ($('upg-server-sort')) $('upg-server-sort').value = session.serverSort || 'auto';

      const addSel = $('upg-add-prio-key');
      if (addSel && !addSel.options.length) {
        addSel.innerHTML = Object.entries(CMP.METRIC_DEFS).map(([k, d]) => `<option value="${esc(k)}">${esc(d.label)}</option>`).join('');
      }

      // Compute & render V5 Target-Centric Proposal + Scope Transparency
      const hc = {
        ...session.hardConstraints,
        requireBaseType: session.searchScope === 'exact_target'
      };
      activeProposal = QB.buildUpgradeTradeProposal({
        slotKey: session.selectedSlot,
        searchScope: session.searchScope,
        searchIntent: session.searchIntent,
        searchMode: session.searchMode,
        searchPurpose: session.searchPurpose,
        serverSort: session.serverSort || 'auto',
        customTypeFilter: session.customTypeFilter,
        currentItem: cur,
        targetItem: tar,
        priorities: session.priorities,
        groupedTargetSelections: session.groupedTargetSelections,
        targetModifierSelections: session.targetModifierSelections,
        hardConstraints: hc,
        budget: session.budget
      });

      const pr = activeProposal.preview;
      if ($('upg-run-search-label')) {
        $('upg-run-search-label').textContent = pr.contextualCtaLabel || 'Find Upgrades';
      }
      if ($('upg-results-scope-title')) {
        const resTitleBase = pr.expectedUniqueName
          ? `${pr.expectedUniqueName} Results`
          : (pr.expectedBaseType
            ? `${pr.expectedBaseType} Results`
            : (pr.scope === 'compatible_alternatives' ? 'Compatible Alternatives' : 'Search Results'));
        $('upg-results-scope-title').textContent = resTitleBase;
      }

      const transEl = $('upg-query-transparency');
      if (transEl) {
        const parts = [];
        if (pr.serverSupportedFilters.length > 0) {
          parts.push(`<span class="upg-trans-pill is-ok">${pr.serverSupportedFilters.length} server filter${pr.serverSupportedFilters.length === 1 ? '' : 's'}</span>`);
        } else {
          parts.push(`<span class="upg-trans-pill">Base / Budget query</span>`);
        }
        if (pr.missingValueFilters.length > 0) {
          parts.push(`<span class="upg-trans-pill" title="Filtered on the server once a minimum value is entered">${pr.missingValueFilters.length} awaiting threshold</span>`);
        }
        if (pr.unsupportedFilters.length > 0) {
          parts.push(`<span class="upg-trans-warn" title="${esc(pr.unsupportedFilters.map(u => `${u.label}: ${u.reason}`).join('\n'))}">${pr.unsupportedFilters.length} local check</span>`);
        }
        if (pr.serverSortLabel) {
          parts.push(`<span class="upg-trans-pill">${esc(pr.serverSortLabel)}</span>`);
        }
        transEl.innerHTML = parts.join('<span class="upg-dot-sep">·</span>');
      }

      const prevEl = $('upg-query-preview');
      if (prevEl) {
        prevEl.innerHTML = `
          ${pr.constraintReasons.length ? `<div class="upg-reason-list">${pr.constraintReasons.map(r => `<span class="upg-reason-chip" title="${esc(r.reason)}"><b>${esc(r.label)}</b> · ${esc(r.reason)}</span>`).join('')}</div>` : '<div class="hint" style="margin:0">No additional required search constraints (unrestricted).</div>'}
          ${pr.serverSupportedFilters.length ? `<div><b>Filters Sent to Server:</b> ${pr.serverSupportedFilters.map(f => esc(f.label)).join(', ')}</div>` : ''}
          ${pr.missingValueFilters.length ? `<div><b>Awaiting Threshold (Trade Supported):</b> ${pr.missingValueFilters.map(m => esc(m.label)).join(', ')}</div>` : ''}
          ${pr.unsupportedFilters.length ? `<div class="upg-trans-warn">${pr.unsupportedFilters.map(u => `${esc(u.label)} (${esc(u.reason)})`).join(' · ')}</div>` : ''}
          <details class="insp-raw-details" style="margin-top:4px">
            <summary>Technical API Query Details (${esc(pr.category || 'all')})</summary>
            <pre style="margin:6px 0 0;font-size:10.5px;overflow:auto;max-height:140px;color:var(--muted)">${esc(JSON.stringify(activeProposal.query, null, 2))}</pre>
          </details>
        `;
      }

      const isSearching = searchState.status === 'searching';
      if ($('upg-run-search')) $('upg-run-search').disabled = isSearching;
      if ($('upg-cancel-search')) $('upg-cancel-search').hidden = !isSearching;
    }

    function applyResultFilters(list) {
      const visible = [];
      let filteredOutCount = 0;
      for (const ev of list) {
        let hide = false;
        if (resultFilters.withinBudget && ev.budget.withinBudget === false) hide = true;
        if (resultFilters.hardOnly && ev.hardViolations.length > 0) hide = true;
        if (resultFilters.upgradesOnly && ev.classification !== 'potential_upgrade' && ev.classification !== 'meets_requirements') hide = true;
        if (resultFilters.hideConflicts && ev.compatibility.state === 'known_conflict') hide = true;
        if (hide) filteredOutCount++;
        else visible.push(ev);
      }
      return { visible, filteredOutCount };
    }

    function renderResultsBrowser() {
      const sumBarEl = $('upg-results-summary-bar');
      const interpEl = $('upg-results-interp');
      const box = $('upg-results-list');
      const statusBox = $('upg-search-banner');
      const tabsEl = $('upg-results-tabs');
      if (!box) return;

      const activeRfCount = Object.values(resultFilters).filter(Boolean).length + (session.serverSort && session.serverSort !== 'auto' ? 1 : 0);
      const rfBadge = $('upg-rfilter-badge');
      if (rfBadge) {
        rfBadge.textContent = String(activeRfCount);
        rfBadge.hidden = activeRfCount === 0;
      }
      const rfPop = $('upg-result-filters');
      if (rfPop) rfPop.hidden = !rfilterPopoverOpen;
      if ($('upg-toggle-rfilters')) $('upg-toggle-rfilters').setAttribute('aria-expanded', String(rfilterPopoverOpen));
      if ($('upg-res-server-sort')) $('upg-res-server-sort').value = session.serverSort || 'auto';

      const pr = activeProposal?.preview;
      if (sumBarEl && pr) {
        const checkedGrp = (session.groupedTargetSelections || []).filter(g => g.selected || (g.children || []).some(c => c.selected)).length;
        const critTotal = checkedGrp + (session.priorities || []).length;
        const titleBase = pr.expectedUniqueName
          ? `${pr.expectedUniqueName} Results`
          : (pr.expectedBaseType ? `${pr.expectedBaseType} Results` : `${pr.humanCategory} Results`);
        const scopeTag = pr.scope === 'compatible_alternatives' ? 'Alternatives' : (pr.scope === 'custom_type' ? 'Custom Type' : 'Exact Base');
        sumBarEl.innerHTML = `
          <div class="upg-sum-info">
            <span id="upg-results-scope-title" class="upg-results-scope-title">${esc(titleBase)}</span>
            <span class="upg-sum-meta">${esc(scopeTag)} · Max ${esc(pr.budget)} · ${critTotal} criteria</span>
          </div>
          <div class="upg-sum-actions">
            <button type="button" class="secondary mini-btn" id="upg-sum-edit-search">← Edit Search</button>
            <button type="button" class="secondary mini-btn" id="upg-sum-retry-search">${ICONS.search} Refresh</button>
          </div>
        `;
      }

      if (interpEl) {
        if (resultsSubTab === 'shortlist') {
          interpEl.textContent = `${(session.savedCandidates || []).length} saved candidates (snapshot)`;
        } else if (resultsSubTab === 'draft') {
          interpEl.textContent = 'Isolated draft preview';
        } else {
          const totalAvail = searchState.available || (session.results || []).length;
          const loaded = evaluatedList.length;
          const okCount = evaluatedList.filter(e => e.hardViolations.length === 0).length;
          const { filteredOutCount } = applyResultFilters(evaluatedList);
          const bits = [];
          if (loaded > 0 || totalAvail > 0) {
            bits.push(`${loaded}${totalAvail > loaded ? ` / ${totalAvail}` : ''} loaded`);
            bits.push(`${okCount} compatible`);
            if (filteredOutCount > 0) bits.push(`${filteredOutCount} hidden`);
          }
          interpEl.textContent = bits.join(' · ');
        }
      }

      if (tabsEl) {
        const resCount = evaluatedList.length;
        const saveCount = (session.savedCandidates || []).length;
        const draftCount = Object.keys(draftPreviewSlotItems).length;
        tabsEl.innerHTML = `
          <button type="button" class="pt-insp-tab${resultsSubTab === 'results' ? ' active' : ''}" data-upg-rtab="results">Results (${resCount})</button>
          <button type="button" class="pt-insp-tab${resultsSubTab === 'shortlist' ? ' active' : ''}" data-upg-rtab="shortlist">Shortlist (${saveCount})</button>
          <button type="button" class="pt-insp-tab${resultsSubTab === 'draft' ? ' active' : ''}" data-upg-rtab="draft">Draft Preview (${draftCount})</button>
        `;
      }

      if (statusBox) {
        if (pasteNotice.visible) {
          statusBox.hidden = false;
          statusBox.className = 'upg-banner is-error';
          statusBox.innerHTML = `
            <div>${esc(pasteNotice.message)}</div>
            <div class="upg-paste-retry">
              <button type="button" class="secondary mini-btn" id="upg-retry-paste-clip">Retry</button>
              <button type="button" class="secondary mini-btn" id="upg-fallback-paste-modal">Paste as Text</button>
              <button type="button" class="secondary mini-btn" id="upg-dismiss-paste-err">Close</button>
            </div>`;
        } else if (searchState.status === 'searching') {
          statusBox.hidden = false;
          statusBox.className = 'upg-banner is-loading';
          statusBox.innerHTML = `Searching Official Trade… ${evaluatedList.length ? '<small>(Keeping current results)</small>' : ''}`;
        } else if (searchState.status === 'error' || searchState.status === 'rate_limited') {
          statusBox.hidden = false;
          statusBox.className = 'upg-banner is-error';
          statusBox.textContent = formatUserError(searchState.message, 'search');
        } else if (searchState.status === 'empty') {
          const broadOpts = QB.suggestBroadeningOptions(activeProposal, {
            searchScope: session.searchScope,
            budget: session.budget,
            hardConstraints: session.hardConstraints,
            priorities: session.priorities,
            targetModifierSelections: session.targetModifierSelections
          });
          const scopeName = activeProposal?.preview?.scopeLabel || 'Selected scope';
          statusBox.hidden = false;
          statusBox.className = 'upg-banner is-warn';
          statusBox.innerHTML = `<div><b>${esc(scopeName)}</b> returned no matching listings${excludedOffBaseCount > 0 ? ` (${excludedOffBaseCount} off-base items excluded)` : ''}. Did not fall back to other BaseTypes automatically.</div>
            ${broadOpts.length ? `<div class="upg-broaden-row">${broadOpts.map((o, i) => `<button type="button" class="secondary mini-btn" data-upg-broaden="${i}">${esc(o.label)}</button>`).join('')}</div>` : ''}`;
        } else if (excludedOffBaseCount > 0 && evaluatedList.length > 0 && resultsSubTab === 'results') {
          statusBox.hidden = false;
          statusBox.className = 'upg-banner is-info';
          statusBox.textContent = `${activeProposal?.preview?.scopeLabel || 'Exact scope'} active · ${excludedOffBaseCount} off-base items excluded from scope.`;
        } else if (evaluatedList.length > 0 && evaluatedList.every(e => e.classification === 'incompatible')) {
          statusBox.hidden = false;
          statusBox.className = 'upg-banner is-warn';
          statusBox.textContent = `All ${evaluatedList.length} candidates found have active constraint violations or slot incompatibilities.`;
        } else if (searchState.message) {
          statusBox.hidden = false;
          statusBox.className = 'upg-banner is-info';
          statusBox.textContent = searchState.message;
        } else {
          statusBox.hidden = true;
        }
      }

      if (resultsSubTab === 'shortlist') {
        const saved = session.savedCandidates || [];
        if (!saved.length) {
          box.innerHTML = '<div class="empty"><small>No candidates in shortlist yet. Bookmark results you like to save them here.</small></div>';
          return;
        }
        box.innerHTML = saved.map(rec => {
          const c = UC.normalizeItem(rec.itemSnapshot, 'candidate', rec.slotKey);
          const pres = IP.resolveItemPresentation(c);
          const curMeta = UC.getCurrencyMeta(rec.currencyId || c.listingMeta?.currencyId);
          return `<div class="upg-cand-row is-compact-row${selectedCandidateId === c.id ? ' is-selected' : ''}" data-upg-cand="${esc(c.id)}" data-upg-from="shortlist">
            <div class="upg-cand-item-cell">
              <div class="upg-cand-thumb ${getSlotArtClass(rec.slotKey)}">${renderItemThumbHtml(c, rec.slotKey)}</div>
              <div class="upg-cand-id">
                <div class="upg-cand-name"><strong>${esc(pres.primaryName)}</strong>${pres.secondaryName ? ` <small>${esc(pres.secondaryName)}</small>` : ''}</div>
                <div class="upg-cand-sub">${esc(rec.slotKey)} · ${esc(new Date(rec.savedAt).toLocaleString('en-US'))}</div>
              </div>
            </div>
            <div class="upg-cand-price-cell num"><span class="upg-price-inline"><img src="${esc(curMeta.asset)}" alt="" width="15" height="15"><b>${esc(rec.amount || c.listingMeta?.amount || '—')}</b> <small>${esc(curMeta.name)}</small></span></div>
            <button type="button" class="upg-mini-x" data-upg-unsave="${esc(c.id)}" title="Remove from shortlist">×</button>
          </div>`;
        }).join('');
        return;
      }

      if (resultsSubTab === 'draft') {
        const entries = Object.entries(draftPreviewSlotItems);
        if (!entries.length) {
          box.innerHTML = '<div class="empty"><small>No candidates added to draft preview yet. Use the "Try in Draft" action in the right panel.</small></div>';
          return;
        }
        box.innerHTML = entries.map(([slotKey, item]) => {
          const pres = IP.resolveItemPresentation(item);
          return `<div class="upg-cand-row is-compact-row">
            <div class="upg-cand-item-cell">
              <div class="upg-cand-thumb ${getSlotArtClass(slotKey)}">${renderItemThumbHtml(item, slotKey)}</div>
              <div class="upg-cand-id">
                <div class="upg-cand-name"><strong>${esc(slotKey)}: ${esc(pres.primaryName)}</strong></div>
                <div class="upg-cand-sub">${esc((item.mods || []).slice(0, 2).join(' · ') || 'Draft preview item')}</div>
              </div>
            </div>
            <div class="upg-cand-crit-cell"><span class="upg-cls-badge is-muted">Draft</span></div>
            <button type="button" class="upg-mini-x" data-upg-remove-draft="${esc(slotKey)}" title="Remove from draft">×</button>
          </div>`;
        }).join('') + `<div class="upg-draft-actions" style="margin-top:8px"><button type="button" class="secondary compact-btn" id="upg-clear-draft">Clear All Drafts</button></div>`;
        return;
      }

      if (!evaluatedList.length) {
        const targetData = getTargetBuildData();
        const tarItem = getSlotTargetItem(session.selectedSlot, targetData);
        const ctaLbl = activeProposal?.preview?.contextualCtaLabel || 'Find Upgrades';
        box.innerHTML = searchState.status === 'idle'
          ? `<div class="upg-initial-state">
              <div class="upg-init-title">Ready to Search · ${esc(activeProposal?.preview?.scopeLabel || UC.ALL_SLOTS.find(s => s.key === session.selectedSlot)?.label || session.selectedSlot)}</div>
              <div class="upg-init-copy">${tarItem
                ? `Check the target stats you want, set a budget, and click <b>${esc(ctaLbl)}</b>.`
                : 'No target build item in this slot; search by budget or custom stats, or paste your current item.'}</div>
            </div>`
          : '<div class="empty"><small>No results to display in this scope.</small></div>';
        return;
      }

      const { visible, filteredOutCount } = applyResultFilters(evaluatedList);
      if (!visible.length) {
        box.innerHTML = `<div class="empty"><small>All ${filteredOutCount} candidates were filtered out by active filters. Try relaxing your filters.</small></div>`;
        return;
      }

      const savedIds = new Set((session.savedCandidates || []).map(s => s.itemSnapshot?.id));
      const sampleMetricLabel = visible[0]?.primaryMetric?.label || 'Main Stat';

      const tableHdr = `<div class="upg-cand-tbl-hdr">
        <span>Item</span>
        <span class="num">${esc(sampleMetricLabel)}</span>
        <span>Criteria &amp; Status</span>
        <span class="num">Price</span>
        <span></span>
      </div>`;

      const rowsHtml = visible.map(ev => {
        const c = ev.candidate;
        const pres = IP.resolveItemPresentation(c);
        const curMeta = UC.getCurrencyMeta(ev.budget.currencyId);
        const clsBadge = {
          potential_upgrade: { cls: 'is-good', txt: 'Upgrade' },
          meets_requirements: { cls: 'is-ok', txt: 'Fits' },
          trade_off: { cls: 'is-warn', txt: 'Trade-off' },
          incompatible: { cls: 'is-bad', txt: 'Incompatible' },
          needs_review: { cls: 'is-muted', txt: 'Review' }
        }[ev.classification] || { cls: 'is-muted', txt: ev.classificationLabel };

        const pm = ev.primaryMetric;
        const fmtU = u => (u === 'DPS' ? ' DPS' : u);
        const pmVal = pm && Number.isFinite(pm.candidateValue) ? `${pm.candidateValue}${fmtU(pm.unit)}` : '—';
        const diffStr = pm && Number.isFinite(pm.delta) && ev.comparison.hasCurrent
          ? `${pm.delta > 0 ? '+' : ''}${pm.delta}${fmtU(pm.unit)}`
          : '';

        const critShort = ev.criteriaSummary?.totalCount > 0
          ? `${ev.criteriaSummary.metCount}/${ev.criteriaSummary.evaluatedCount || ev.criteriaSummary.totalCount} criteria`
          : (ev.comparison.effectiveCoverage?.available
            ? `${ev.comparison.effectiveCoverage.satisfiedCount}/${ev.comparison.effectiveCoverage.evaluatedCount} target`
            : 'Ready');
        const unvCnt = ev.comparison.unverified?.length || 0;
        const violText = ev.hardViolations[0]?.label || '';
        const critSub = violText
          ? violText
          : (unvCnt > 0 ? `review ${unvCnt} extra mod${unvCnt === 1 ? '' : 's'}` : (ev.comparison.effectiveCoverage?.available ? `${ev.comparison.effectiveCoverage.satisfiedCount}/${ev.comparison.effectiveCoverage.evaluatedCount} target` : ''));
        const isSaved = savedIds.has(c.id);

        return `<div class="upg-cand-row${selectedCandidateId === c.id ? ' is-selected' : ''}" data-upg-cand="${esc(c.id)}" role="button" tabindex="0">
          <div class="upg-cand-item-cell">
            <div class="upg-cand-thumb ${getSlotArtClass(session.selectedSlot)}">${renderItemThumbHtml(c, session.selectedSlot)}</div>
            <div class="upg-cand-id">
              <div class="upg-cand-name"><strong>${esc(pres.primaryName)}</strong></div>
              <div class="upg-cand-sub">${esc([pres.secondaryName || c.itemClass, c.itemLevel ? `iLvl ${c.itemLevel}` : '', c.flags?.corrupted ? 'Corrupted' : ''].filter(Boolean).join(' · '))}</div>
            </div>
          </div>
          <div class="upg-cand-metric-cell num">
            <strong>${esc(pmVal)}</strong>
            ${diffStr ? `<small class="${pm.direction === 'better' || pm.direction === 'gained' ? 'is-good' : 'is-bad'}">${esc(diffStr)}</small>` : ''}
          </div>
          <div class="upg-cand-crit-cell" title="${esc(ev.criteriaSummary?.label || '')}${critSub ? ` · ${esc(critSub)}` : ''}">
            <div class="upg-cand-crit-top">
              <span class="upg-cls-badge ${clsBadge.cls}">${esc(clsBadge.txt)}</span>
              <span class="upg-crit-ratio">${esc(critShort)}</span>
            </div>
            ${critSub ? `<div class="upg-cand-crit-sub${violText ? ' is-bad' : ''}">${esc(critSub)}</div>` : ''}
          </div>
          <div class="upg-cand-price-cell num">
            ${ev.budget.hasPrice ? `<span class="upg-price-inline" title="${esc(`${ev.budget.amount} ${ev.budget.currencyName}`)}"><img src="${esc(curMeta.asset)}" alt="${esc(curMeta.name)}" width="15" height="15"><b>${esc(ev.budget.amount)}</b> <small>${esc(curMeta.name.replace(/\s+Orb$/i, ''))}</small></span>` : `<small class="hint">${tr('None', 'Yok')}</small>`}
            ${ev.budget.note && ev.budget.withinBudget === false ? `<span class="upg-over-tag">${tr('Over budget', 'Bütçe dışı')}</span>` : ''}
          </div>
          <button type="button" class="upg-bm-btn${isSaved ? ' is-saved' : ''}" data-upg-toggle-save="${esc(c.id)}" title="${isSaved ? tr('Remove from shortlist', 'Kayıttan çıkar') : tr('Save to shortlist', 'Kısa listeye ekle')}" aria-label="${tr('Add or remove from shortlist', 'Kısa listeye ekle veya çıkar')}">${isSaved ? ICONS.bookmarkFill : ICONS.bookmark}</button>
        </div>`;
      }).join('');

      box.innerHTML = tableHdr + rowsHtml + (searchState.hasMore ? `<div class="upg-more-wrap"><button type="button" class="secondary compact-btn" id="upg-load-more">${tr('Load 10 More', '10 İlan Daha Yükle')}</button></div>` : '');
    }

    function renderFullItemInspectorHtml(item, roleLabel, pres, quality, isTargetSlot) {
      if (!item) {
        return `<div class="insp-empty-mods" style="margin-top:8px">
          ${isTargetSlot ? tr('No target build item defined for this slot.', 'Bu slot için hedef build eşyası tanımlı değil.') : tr('No current item saved in this slot yet.', 'Bu slotta henüz mevcut eşya kayıtlı değil.')}
          ${!isTargetSlot ? `<div style="margin-top:8px;display:flex;gap:6px;flex-wrap:wrap">
            <button type="button" class="secondary mini-btn" id="upg-insp-cur-clip">${ICONS.clip} ${tr('Paste from Clipboard', 'Panodan Yapıştır')}</button>
            <button type="button" class="secondary mini-btn" id="upg-insp-paste-cur">${tr('Paste Text', 'Metin Yapıştır')}</button>
          </div>` : ''}
        </div>`;
      }

      const RARITY_META_MAP = {
        unique: { cls: 'is-unique', label: 'Unique' },
        rare: { cls: 'is-rare', label: 'Rare' },
        magic: { cls: 'is-magic', label: 'Magic' },
        normal: { cls: 'is-normal', label: 'Normal' }
      };
      const rMeta = RARITY_META_MAP[String(item.rarity || 'rare').toLowerCase()] || RARITY_META_MAP.rare;
      const rStyle = isTargetSlot ? tr('Target Build', 'Hedef Build') : tr('Current Gear', 'Mevcut Ekipman');
      const subParts = [];
      if (pres?.secondaryName && pres.secondaryName !== pres.primaryName) subParts.push(pres.secondaryName);
      if (item.itemClass) subParts.push(item.itemClass);
      const flags = [];
      if (item.flags?.corrupted) flags.push('<span class="insp-flag is-danger">Corrupted</span>');
      if (item.flags?.mirrored) flags.push('<span class="insp-flag is-muted">Mirrored</span>');
      if (item.flags?.fractured) flags.push('<span class="insp-flag is-gold">Fractured</span>');
      if (quality?.state === 'craft_base') flags.push('<span class="insp-flag is-gold">Craft Base</span>');
      if (quality?.state === 'modifier_only') flags.push('<span class="insp-flag is-warn">Mod Data Available</span>');

      const stats = [];
      if (item.offence?.physDps > 0) stats.push({ k: 'Physical DPS', v: String(item.offence.physDps), calc: true });
      if (item.offence?.eleDps > 0) stats.push({ k: 'Elemental DPS', v: String(item.offence.eleDps), calc: true });
      if (item.offence?.totalDps > 0) stats.push({ k: 'Total DPS', v: String(item.offence.totalDps), calc: true });
      if (item.offence?.attacksPerSecond > 0) stats.push({ k: 'Attack Speed', v: `${item.offence.attacksPerSecond}/s` });
      if (item.offence?.critChance > 0) stats.push({ k: 'Crit Chance', v: `${item.offence.critChance}%` });
      if (item.defences?.armour > 0) stats.push({ k: 'Armour', v: String(item.defences.armour) });
      if (item.defences?.evasion > 0) stats.push({ k: 'Evasion', v: String(item.defences.evasion) });
      if (item.defences?.energyShield > 0) stats.push({ k: 'Energy Shield', v: String(item.defences.energyShield) });
      if (item.defences?.blockChance > 0) stats.push({ k: 'Block', v: `${item.defences.blockChance}%` });
      if (item.defences?.spirit > 0) stats.push({ k: 'Spirit', v: String(item.defences.spirit) });
      if (item.quality > 0) stats.push({ k: 'Quality', v: `+${item.quality}%` });
      if (item.levelReq > 0) stats.push({ k: 'Req Level', v: String(item.levelReq) });
      if (item.requirements?.str > 0) stats.push({ k: 'Str', v: String(item.requirements.str) });
      if (item.requirements?.dex > 0) stats.push({ k: 'Dex', v: String(item.requirements.dex) });
      if (item.requirements?.int > 0) stats.push({ k: 'Int', v: String(item.requirements.int) });

      const tmodList = isTargetSlot ? (session.targetModifierSelections || []) : [];
      const findTmodIdx = (line, sourceKind) => tmodList.findIndex(m => m.sourceKind === sourceKind && m.rawText === line);

      const groups = [
        ['Implicit Mods', 'implicit', item.modifiers?.implicit || []],
        ['Fractured Mods', 'fractured', item.modifiers?.fractured || []],
        ['Desecrated Mods', 'desecrated', item.modifiers?.desecrated || []],
        ['Explicit Mods', 'explicit', item.modifiers?.explicit || []],
        ['Crafted Mods', 'crafted', item.modifiers?.crafted || []],
        ['Bonded Mods', 'bonded', item.modifiers?.bonded || [], true],
        ['Rune & Socket Effects', 'rune', item.modifiers?.rune || []]
      ].filter(([, , lines]) => Array.isArray(lines) && lines.length > 0);

      const augs = Array.isArray(item.augments) ? item.augments : [];
      const rawText = item.rawText || UC.formatRawTextFromItem(item);
      const isUnique = item.rarity === 'unique' && Boolean(item.name);
      const targetNameShort = isUnique ? item.name : (item.baseType || roleLabel);

      return `
        <div class="insp-header ${esc(rMeta.cls)}">
          <div class="insp-thumb">${renderItemThumbHtml(item, session.selectedSlot)}</div>
          <div class="insp-head-meta">
            <div class="insp-kicker-row">
              <span class="insp-slot-kicker">${esc(roleLabel)} · ${esc(rStyle)}</span>
              <div class="insp-right-meta">
                <span class="insp-rarity-text ${esc(rMeta.cls)}">${esc(rMeta.label)}</span>
                ${item.itemLevel > 0 ? `<span class="insp-ilvl">iLvl ${item.itemLevel}</span>` : ''}
              </div>
            </div>
            <h4 class="insp-title">${esc(pres.primaryName)}</h4>
            <div class="insp-sub-row">
              <span class="insp-sub">${esc(subParts.join(' · ') || 'BaseType')}</span>
              ${flags.length ? `<div class="insp-flags">${flags.join('')}</div>` : ''}
            </div>
          </div>
        </div>

        ${stats.length ? `<div class="insp-stats-grid">${stats.map(s => `<div class="insp-kv${s.calc ? ' is-calc' : ''}"><span class="insp-k">${esc(s.k)}</span><strong class="insp-v">${esc(s.v)}</strong></div>`).join('')}</div>` : ''}

        ${augs.length ? `<div class="insp-sockets-section">
          <div class="insp-sockets-head"><span>Socketed Augments</span><small>${augs.length} Socketed</small></div>
          <div class="upg-reason-list">${augs.map(a => `<span class="upg-reason-chip">${esc(typeof a === 'string' ? a : (a.name || a.raw || 'Augment'))}</span>`).join('')}</div>
        </div>` : ''}

        ${groups.length ? `<div class="insp-mod-groups">${groups.map(([gLabel, gKind, lines, isBonded]) => `
          <div class="insp-mod-group${isBonded ? ' is-bonded' : ''}">
            <div class="insp-mod-head">${esc(gLabel)} <span>${lines.length}</span></div>
            ${lines.map(l => {
              const tIdx = isTargetSlot ? findTmodIdx(l, gKind) : -1;
              const isSel = tIdx >= 0 && tmodList[tIdx]?.selected;
              return `<div class="upg-insp-mod-pick">
                <span class="insp-mod-line">${esc(l)}</span>
                ${tIdx >= 0 ? `<button type="button" class="upg-insp-mod-btn${isSel ? ' is-selected' : ''}" data-insp-toggle-tmod="${tIdx}">${isSel ? '✓ Selected' : '+ Criterion'}</button>` : ''}
              </div>`;
            }).join('')}
          </div>
        `).join('')}</div>` : `<div class="insp-empty-mods">No verified modifier lines in this item record.</div>`}

        ${rawText ? `<details class="insp-raw-details"><summary>Raw Item Text (PoE2 Format)</summary><pre class="insp-raw-pre">${esc(rawText)}</pre></details>` : ''}

        <div class="upg-insp-actions">
          ${isTargetSlot ? `
            <button type="button" class="secondary compact-btn" id="upg-insp-tar-overlay">${ICONS.upRight} <span>Trade Overlay</span></button>
            <button type="button" class="secondary compact-btn" id="upg-insp-tar-web">${ICONS.ext} <span>Official Trade</span></button>
            <button type="button" class="secondary compact-btn" id="upg-insp-tar-alts">${ICONS.compare} <span>Find Alternatives</span></button>
            <button type="button" class="secondary compact-btn" id="upg-insp-tar-craft"><span>Crafting Lab</span></button>
          ` : `
            <button type="button" class="secondary compact-btn" id="upg-insp-cur-clip">${ICONS.clip} <span>Replace from Clipboard</span></button>
            <button type="button" class="secondary compact-btn" id="upg-insp-paste-cur">${ICONS.copy} <span>Edit Text</span></button>
            <button type="button" class="secondary compact-btn" id="upg-insp-cur-clear">Remove</button>
          `}
        </div>
      `;
    }

    function renderThreeWayInspector() {
      const box = $('upg-inspector');
      const footerBox = $('upg-insp-footer');
      if (!box) return;
      if (footerBox) { footerBox.hidden = true; footerBox.innerHTML = ''; }

      const ctx = buildEvalContext();
      const cur = ctx.curItem;
      const tar = ctx.tarItem;
      const curPres = cur ? IP.resolveItemPresentation(cur) : null;
      const tarPres = tar ? IP.resolveItemPresentation(tar) : null;
      const curQuality = cur ? UC.classifyItemDataQuality(cur) : null;
      const tarQuality = tar ? UC.classifyItemDataQuality(tar) : null;
      const slotDef = UC.ALL_SLOTS.find(s => s.key === session.selectedSlot) || { label: session.selectedSlot };

      let ev = evaluatedList.find(x => x.candidate.id === selectedCandidateId) || null;
      if (!ev && resultsSubTab === 'shortlist') {
        const savedRec = (session.savedCandidates || []).find(r => r.itemSnapshot?.id === selectedCandidateId);
        if (savedRec) {
          const candItem = UC.normalizeItem(savedRec.itemSnapshot, 'candidate', savedRec.slotKey);
          ev = RANK.evaluateCandidate({
            slotKey: savedRec.slotKey || session.selectedSlot,
            searchMode: session.searchMode,
            searchScope: session.searchScope,
            currentItem: getSlotCurrentItem(savedRec.slotKey || session.selectedSlot),
            targetItem: getSlotTargetItem(savedRec.slotKey || session.selectedSlot, ctx.targetData),
            candidateItem: candItem,
            priorities: session.priorities,
            groupedTargetSelections: session.groupedTargetSelections,
            targetModifierSelections: session.targetModifierSelections,
            hardConstraints: session.hardConstraints,
            budget: session.budget,
            allCurrentGear: ctx.allCur,
            characterContext: ctx.characterContext,
            buildContext: ctx.buildContext
          });
        }
      }

      const showCompareTab = workspaceScreen === 'results' || Boolean(ev);
      const tabBarHtml = `
        <div class="upg-insp-mode-bar">
          <div class="pt-insp-tabs" id="upg-insp-mode-tabs" role="tablist">
            <button type="button" class="pt-insp-tab${inspActiveTab === 'target' ? ' active' : ''}" data-upg-insp-tab="target">Target</button>
            <button type="button" class="pt-insp-tab${inspActiveTab === 'current' ? ' active' : ''}" data-upg-insp-tab="current">Current</button>
            ${showCompareTab ? `<button type="button" class="pt-insp-tab${inspActiveTab === 'compare' ? ' active' : ''}" data-upg-insp-tab="compare">Compare${ev ? ' ✓' : ''}</button>` : ''}
          </div>
          <button type="button" class="secondary mini-btn" id="upg-insp-paste-cand">Test Candidate</button>
        </div>
      `;

      if (inspActiveTab === 'target' || (!ev && !showCompareTab)) {
        box.innerHTML = tabBarHtml + renderFullItemInspectorHtml(tar, slotDef.label, tarPres, tarQuality, true);
        return;
      }

      if (inspActiveTab === 'current') {
        box.innerHTML = tabBarHtml + renderFullItemInspectorHtml(cur, slotDef.label, curPres, curQuality, false);
        return;
      }

      // Immediate Slot Context Comparison when no candidate is selected yet
      if (!ev) {
        const curTarComp = CMP.compareThreeWay(cur, null, tar);
        const semRows = (curTarComp.semanticComparison?.rows || []).slice(0, 8);
        box.innerHTML = `
          ${tabBarHtml}
          <div class="upg-insp-headers is-two">
            <div class="upg-insp-card">
              <span class="upg-col-tag">Current Item</span>
              ${cur ? `<div class="upg-insp-item"><div class="upg-insp-thumb">${renderItemThumbHtml(cur, session.selectedSlot)}</div><div><b>${esc(curPres.primaryName)}</b><small>${esc(curPres.secondaryName || (cur.itemLevel ? `iLvl ${cur.itemLevel}` : ''))}</small></div></div>` : `<small class="hint" style="margin:0;color:var(--amber)">No current item set.</small><div style="margin-top:4px"><button type="button" class="secondary mini-btn" id="upg-insp-paste-cur">Add Current Item</button></div>`}
            </div>
            <div class="upg-insp-card">
              <span class="upg-col-tag">Target Build${tarQuality ? ` (${esc(tarQuality.label)})` : ''}</span>
              ${tar ? `<div class="upg-insp-item"><div class="upg-insp-thumb">${renderItemThumbHtml(tar, session.selectedSlot)}</div><div><b>${esc(tarPres.primaryName)}</b><small>${esc(tarPres.secondaryName || '')}</small></div></div>` : '<small class="hint" style="margin:0">Target build has no item in this slot.</small>'}
            </div>
          </div>
          ${semRows.length ? `
            <div class="upg-summary-box">
              <div class="upg-table-title">Effective Stat Summary (Current vs Target)</div>
              ${semRows.map(r => `<div class="upg-summary-row"><span>${esc(r.label)}</span> <b style="margin-left:auto">${esc(r.currentValue ?? '—')} / ${esc(r.targetValue ?? '—')}${esc(r.unit)}</b></div>`).join('')}
            </div>` : ''}
        `;
        return;
      }

      const cand = ev.candidate;
      const candPres = IP.resolveItemPresentation(cand);
      const comp = ev.comparison;
      const compat = ev.compatibility;
      const curMeta = ev.budget.hasPrice ? UC.getCurrencyMeta(ev.budget.currencyId) : null;
      const isSaved = (session.savedCandidates || []).some(s => s.itemSnapshot?.id === cand.id);

      const gainsList = comp.gains.slice(0, 3).map(g => `${g.label}: ${g.delta > 0 ? '+' : ''}${g.delta}${g.unit}`);
      const lossesList = [
        ...comp.losses.filter(l => CMP.METRIC_DEFS[l.key]?.scope !== 'requirement').slice(0, 3).map(l => `${l.label}: ${l.delta}${l.unit}`),
        ...compat.warnings.map(w => w.label)
      ];
      const conflictList = [...compat.conflicts.map(c => `${c.label} (${c.detail})`), ...compat.protectedViolations.map(v => `Protection Violation: ${v.label}`)];

      // Section 18: Split Candidate Core Properties (when Target lacks property values) vs Comparable Target Stats vs Unverified Effects
      const coreAll = comp.metrics.filter(m => CMP.METRIC_DEFS[m.key]?.scope?.startsWith('item_') && Number.isFinite(m.candidateValue));
      const comparableCore = coreAll.filter(m => Number.isFinite(m.targetValue) || Number.isFinite(m.currentValue));
      const candOnlyProps = coreAll.filter(m => !Number.isFinite(m.targetValue) && !Number.isFinite(m.currentValue));
      const semRows = (comp.semanticComparison?.rows || []).filter(r => r.state !== 'missing' && (r.targetValue !== null || r.currentValue !== null)).slice(0, 6);
      const missingSemRows = (comp.semanticComparison?.rows || []).filter(r => r.state === 'missing');
      const unverifiedMods = comp.unverified || [];

      const clsBadge = {
        potential_upgrade: { cls: 'is-good', txt: 'Upgrade' },
        meets_requirements: { cls: 'is-ok', txt: 'Fits' },
        trade_off: { cls: 'is-warn', txt: 'Trade-off' },
        incompatible: { cls: 'is-bad', txt: 'Incompatible' },
        needs_review: { cls: 'is-muted', txt: 'Review' }
      }[ev.classification] || { cls: 'is-muted', txt: ev.classificationLabel };

      box.innerHTML = `
        ${tabBarHtml}

        <!-- Candidate Focus Header (Section 16) -->
        <div class="upg-insp-cand-hero">
          <div class="upg-insp-cand-art ${getSlotArtClass(session.selectedSlot)}">${renderItemThumbHtml(cand, session.selectedSlot)}</div>
          <div class="upg-insp-cand-meta">
            <div class="upg-insp-cand-top">
              <span class="upg-cls-badge ${clsBadge.cls}">${esc(clsBadge.txt)}</span>
              ${ev.budget.hasPrice ? `<span class="upg-insp-price-pill"><img src="${esc(curMeta.asset)}" alt="${esc(curMeta.name)}" width="14" height="14"><b>${esc(ev.budget.amount)}</b> ${esc(curMeta.name)}</span>` : '<span class="upg-insp-sub">No price</span>'}
            </div>
            <div class="upg-insp-cand-name">${esc(candPres.primaryName)}</div>
            <div class="upg-insp-sub">${esc([candPres.secondaryName, cand.itemLevel ? `iLvl ${cand.itemLevel}` : '', cand.flags?.corrupted ? 'Corrupted' : ''].filter(Boolean).join(' · '))}</div>
          </div>
        </div>

        <!-- Compact Reference Strip (Current + Target) without 3 cramped boxes -->
        <div class="upg-insp-ref-strip">
          <div class="upg-ref-item">
            <span class="upg-ref-k">Current:</span>
            ${cur ? `<b>${esc(curPres.primaryName)}</b>` : `<span class="is-missing-txt">Not set</span> <button type="button" class="upg-link-btn" id="upg-insp-paste-cur">+ Add</button>`}
          </div>
          ${tar ? `<div class="upg-ref-item"><span class="upg-ref-k">Target:</span> <b>${esc(tarPres.primaryName)}</b></div>` : ''}
        </div>

        <!-- Single Consolidated Status Bar (Section 17) -->
        <div class="upg-insp-status-bar is-${esc(compat.targetCompatibility.state)}">
          ${ev.criteriaSummary?.label ? `<b>${esc(ev.criteriaSummary.label)}</b>` : ''}
          ${comp.effectiveCoverage?.available ? `<span>· Effective: ${esc(comp.effectiveCoverage.summaryText)}</span>` : ''}
          <span>· ${cur ? `Current: ${esc(compat.currentCompatibility.stateLabel)}` : 'No current context'} · Target: ${esc(compat.targetCompatibility.stateLabel)}</span>
        </div>

        ${conflictList.length ? `<div class="upg-summary-box is-danger-box">
          <div class="upg-gl-box-title" style="color:var(--danger)">Incompatibility &amp; Constraint Violations</div>
          ${conflictList.map(t => `<div class="upg-summary-row is-bad">${ICONS.warn} <span>${esc(t)}</span></div>`).join('')}
        </div>` : ''}

        ${(gainsList.length || lossesList.length) ? `
          <div class="upg-gl-sections">
            <div class="upg-gl-box">
              <div class="upg-gl-box-title" style="color:var(--green)">Gains</div>
              ${gainsList.length ? gainsList.map(t => `<div class="upg-summary-row is-good">+ ${esc(t)}</div>`).join('') : '<div class="upg-summary-row is-muted">No notable increase</div>'}
            </div>
            <div class="upg-gl-box">
              <div class="upg-gl-box-title" style="color:var(--amber)">Losses &amp; Warnings</div>
              ${lossesList.length ? lossesList.map(t => `<div class="upg-summary-row is-warn">- ${esc(t)}</div>`).join('') : '<div class="upg-summary-row is-muted">No stat loss</div>'}
            </div>
          </div>` : ''}

        <!-- Candidate Core Properties (when target lacks property baseline -> zero repeated Unknown!) -->
        ${candOnlyProps.length ? `
          <div class="upg-cand-props-block">
            <div class="upg-table-title">Candidate Properties</div>
            <div class="upg-cand-props-grid">
              ${candOnlyProps.slice(0, 6).map(m => {
                const u = m.unit === 'DPS' ? ' DPS' : m.unit;
                return `<div class="upg-prop-kv"><span>${esc(m.label)}</span><b>${esc(`${m.candidateValue}${u}`)}</b></div>`;
              }).join('')}
            </div>
          </div>
        ` : ''}

        ${(comparableCore.length || semRows.length) ? `
          <div class="upg-table-head-row">
            <span class="upg-table-title">Comparable Stats</span>
            <button type="button" class="secondary mini-btn" id="upg-open-exp-compare">${ICONS.compare} Detailed Comparison</button>
          </div>
          <div class="upg-table-wrap">
            <table class="upg-table">
              <thead><tr><th>Stat</th>${comp.hasCurrent ? '<th class="num">Current</th>' : ''}<th class="num">Candidate</th>${tar ? '<th class="num">Target</th>' : ''}<th class="num">Diff</th></tr></thead>
              <tbody>
                ${comparableCore.map(m => {
                  const u = m.unit === 'DPS' ? ' DPS' : m.unit;
                  const td = Number.isFinite(m.targetDelta) ? `${m.targetDelta > 0 ? '+' : ''}${m.targetDelta}${u}` : '—';
                  const tdCls = Number.isFinite(m.targetDelta) ? (m.meetsTarget ? 'is-good' : 'is-bad') : '';
                  return `<tr><td>${esc(m.label)}</td>${comp.hasCurrent ? `<td class="num">${esc(Number.isFinite(m.currentValue) ? `${m.currentValue}${u}` : '—')}</td>` : ''}<td class="num"><b>${esc(`${m.candidateValue}${u}`)}</b></td>${tar ? `<td class="num">${esc(Number.isFinite(m.targetValue) ? `${m.targetValue}${u}` : '—')}</td>` : ''}<td class="num ${tdCls}">${esc(td)}</td></tr>`;
                }).join('')}
                ${semRows.map(r => {
                  const u = r.unit || '';
                  const df = Number.isFinite(r.deltaVsTarget) ? `${r.deltaVsTarget > 0 ? '+' : ''}${r.deltaVsTarget}${u}` : '—';
                  const cls = r.state === 'exceeds_target' || r.state === 'exact_match' ? 'is-good' : (r.state === 'below_target' ? 'is-bad' : '');
                  return `<tr><td>${esc(r.label)}</td>${comp.hasCurrent ? `<td class="num">${esc(r.currentValue !== null ? `${r.currentValue}${u}` : '—')}</td>` : ''}<td class="num"><b>${esc(r.candidateValue !== null ? `${r.candidateValue}${u}` : '—')}</b></td>${tar ? `<td class="num">${esc(r.targetValue !== null ? `${r.targetValue}${u}` : '—')}</td>` : ''}<td class="num ${cls}">${esc(df)}</td></tr>`;
                }).join('')}
              </tbody>
            </table>
          </div>
        ` : `<div style="display:flex;justify-content:flex-end"><button type="button" class="secondary compact-btn" id="upg-open-exp-compare">${ICONS.compare} Open Detailed Comparison</button></div>`}

        ${(missingSemRows.length || unverifiedMods.length) ? `
          <details class="insp-raw-details upg-unres-details">
            <summary>Missing (${missingSemRows.length}) &amp; Unverified Effects (${unverifiedMods.length})</summary>
            <div class="upg-unres-list">
              ${missingSemRows.map(r => `<div class="upg-summary-row is-bad">• ${esc(r.label)} (Target: ${esc(`${r.targetValue}${r.unit || ''}`)} — Missing on candidate)</div>`).join('')}
              ${unverifiedMods.map(u => `<div class="upg-summary-row is-muted">• ${esc(u.raw)} — ${esc(u.reason)}</div>`).join('')}
            </div>
          </details>
        ` : ''}
      `;

      // Sticky Footer: 1 Primary + Secondary + Overflow menu (Section 20)
      if (footerBox) {
        footerBox.hidden = false;
        footerBox.innerHTML = `
          <button type="button" class="primary compact-btn" id="upg-act-overlay">${ICONS.search} <span>Trade Overlay</span></button>
          <button type="button" class="secondary compact-btn" id="upg-act-save">${isSaved ? ICONS.bookmarkFill : ICONS.bookmark} <span>${isSaved ? 'Shortlisted' : 'Save'}</span></button>
          <button type="button" class="secondary compact-btn" id="upg-act-draft">${ICONS.compare} <span>Draft</span></button>
          <div class="upg-popover-anchor">
            <button type="button" class="secondary icon-btn" id="upg-foot-more-btn" aria-expanded="${footerOverflowOpen}" title="More actions">···</button>
            <div class="upg-popover-menu upg-pop-up" id="upg-foot-more-menu" ${footerOverflowOpen ? '' : 'hidden'}>
              <button type="button" class="upg-pop-item" id="upg-act-web">${ICONS.ext} <span>Open on Official Trade</span></button>
              <button type="button" class="upg-pop-item" id="upg-act-copy">${ICONS.copy} <span>Copy Item Text</span></button>
            </div>
          </div>
        `;
      }
    }

    function renderExpandedCompareModal() {
      const modal = $('upg-expanded-compare-modal');
      const body = $('upg-exp-body');
      const footer = $('upg-exp-footer');
      if (!modal || !body || !footer) return;
      if (!expandedCompareOpen) {
        modal.hidden = true;
        return;
      }

      const ev = evaluatedList.find(x => x.candidate.id === selectedCandidateId) || null;
      if (!ev) {
        expandedCompareOpen = false;
        modal.hidden = true;
        return;
      }

      modal.hidden = false;
      document.querySelectorAll('#upg-exp-mode-tabs [data-upg-exp-mode]').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.upgExpMode === expandedCompareMode);
      });

      const ctx = buildEvalContext();
      const cur = ctx.curItem;
      const tar = ctx.tarItem;
      const cand = ev.candidate;
      const curPres = cur ? IP.resolveItemPresentation(cur) : null;
      const candPres = IP.resolveItemPresentation(cand);
      const tarPres = tar ? IP.resolveItemPresentation(tar) : null;
      const comp = ev.comparison;
      const curMeta = ev.budget.hasPrice ? UC.getCurrencyMeta(ev.budget.currencyId) : null;
      const isSaved = (session.savedCandidates || []).some(s => s.itemSnapshot?.id === cand.id);

      const headerCardsHtml = `
        <div class="upg-insp-headers${!tar ? ' is-two' : ''}">
          <div class="upg-insp-card">
            <span class="upg-col-tag">Current Item</span>
            ${cur ? `<div class="upg-insp-item"><div class="upg-insp-thumb">${renderItemThumbHtml(cur, session.selectedSlot)}</div><div><b>${esc(curPres.primaryName)}</b><small>${esc(curPres.secondaryName || '')}</small></div></div>` : '<small class="hint" style="margin:0;color:var(--amber)">No current item entered (0/1 · comparison uses available data only)</small>'}
          </div>
          <div class="upg-insp-card is-cand">
            <span class="upg-col-tag">Selected Candidate · ${esc(ev.classificationLabel)}</span>
            <div class="upg-insp-item">
              <div class="upg-insp-thumb">${renderItemThumbHtml(cand, session.selectedSlot)}</div>
              <div>
                <b>${esc(candPres.primaryName)}</b>
                <small>${esc(candPres.secondaryName || '')}${cand.itemLevel ? ` · iLvl ${cand.itemLevel}` : ''}</small>
                ${ev.budget.hasPrice ? `<div class="upg-insp-price"><img src="${esc(curMeta.asset)}" alt="" width="13" height="13"> ${esc(ev.budget.amount)} ${esc(curMeta.name)}</div>` : ''}
              </div>
            </div>
          </div>
          ${tar ? `<div class="upg-insp-card">
            <span class="upg-col-tag">Target Build Item</span>
            <div class="upg-insp-item"><div class="upg-insp-thumb">${renderItemThumbHtml(tar, session.selectedSlot)}</div><div><b>${esc(tarPres.primaryName)}</b><small>${esc(tarPres.secondaryName || '')}</small></div></div>
          </div>` : ''}
        </div>
      `;

      let contentHtml = '';
      if (expandedCompareMode === 'semantic') {
        const coreMetrics = comp.metrics.filter(m => CMP.METRIC_DEFS[m.key]?.scope?.startsWith('item_') || CMP.METRIC_DEFS[m.key]?.scope === 'requirement');
        const semRows = comp.semanticComparison?.rows || [];
        const fmtContrib = list => list.map(c => `${c.value} (${c.sourceKind})`).join(' + ');

        contentHtml = `
          <div class="upg-summary-box">
            <div class="upg-table-title">Total Effective Impact Summary · ${esc(comp.effectiveCoverage?.summaryText || '')}</div>
          </div>
          <div class="upg-table-wrap">
            <table class="upg-table">
              <thead>
                <tr>
                  <th>Effective Stat &amp; Scope</th>
                  <th class="num">Current</th>
                  <th class="num">Candidate (Sources)</th>
                  <th class="num">Target (Sources)</th>
                  <th class="num">vs Target</th>
                </tr>
              </thead>
              <tbody>
                ${coreMetrics.map(m => {
                  const u = m.unit === 'DPS' ? ' DPS' : m.unit;
                  const df = Number.isFinite(m.targetDelta) ? `${m.targetDelta > 0 ? '+' : ''}${m.targetDelta}${u}` : '—';
                  const cls = Number.isFinite(m.targetDelta) ? (m.meetsTarget ? 'is-good' : 'is-bad') : '';
                  return `<tr>
                    <td><b>${esc(m.label)}</b> <small class="hint" style="margin:0">(Item Property)</small></td>
                    <td class="num">${esc(Number.isFinite(m.currentValue) ? `${m.currentValue}${u}` : '—')}</td>
                    <td class="num"><b>${esc(Number.isFinite(m.candidateValue) ? `${m.candidateValue}${u}` : '—')}</b></td>
                    <td class="num">${esc(Number.isFinite(m.targetValue) ? `${m.targetValue}${u}` : 'Unknown')}</td>
                    <td class="num ${cls}">${esc(df)}</td>
                  </tr>`;
                }).join('')}
                ${semRows.map(r => {
                  const u = r.unit || '';
                  const candSub = r.candidateContributors.length > 1 ? `<br><small class="hint" style="margin:0">${esc(fmtContrib(r.candidateContributors))}</small>` : '';
                  const tarSub = r.targetContributors.length > 1 ? `<br><small class="hint" style="margin:0">${esc(fmtContrib(r.targetContributors))}</small>` : '';
                  const df = Number.isFinite(r.deltaVsTarget) ? `${r.deltaVsTarget > 0 ? '+' : ''}${r.deltaVsTarget}${u}` : (r.state === 'missing' ? 'Missing' : '—');
                  const cls = r.state === 'exceeds_target' || r.state === 'exact_match' ? 'is-good' : (r.state === 'below_target' || r.state === 'missing' ? 'is-bad' : '');
                  return `<tr>
                    <td><b>${esc(r.label)}</b> <span class="upg-tmod-src">${r.modScope === 'local' ? 'Local' : 'Global'}</span></td>
                    <td class="num">${esc(r.currentValue !== null ? `${r.currentValue}${u}` : '—')}</td>
                    <td class="num"><b>${esc(r.candidateValue !== null ? `${r.candidateValue}${u}` : '—')}</b>${candSub}</td>
                    <td class="num">${esc(r.targetValue !== null ? `${r.targetValue}${u}` : '—')}${tarSub}</td>
                    <td class="num ${cls}">${esc(df)}</td>
                  </tr>`;
                }).join('')}
              </tbody>
            </table>
          </div>
          ${comp.unverified.length ? `<div class="upg-summary-box">
            <div class="upg-gl-box-title">Isolated / Conditional / Unverified Modifiers (Excluded from Effective Total)</div>
            ${comp.unverified.map(u => `<div class="upg-summary-row is-muted">• ${esc(u.raw)} — ${esc(u.reason)}</div>`).join('')}
          </div>` : ''}
        `;
      } else {
        // Modifier Sources View (exact 1-to-1 per-source alignment)
        const srcRows = [];
        if (comp.tarVsCand) {
          for (const m of comp.tarVsCand.matched) {
            srcRows.push({
              targetRaw: m.base.raw,
              targetSrc: m.base.sourceKind,
              curRaw: comp.curVsTar?.matched?.find(x => x.base.normTemplate === m.base.normTemplate)?.base?.raw || (cur ? 'None' : '—'),
              candRaw: m.candidate.raw,
              srcMatch: m.sourceMatchState,
              state: m.state
            });
          }
          for (const ms of comp.tarVsCand.missing) {
            srcRows.push({
              targetRaw: ms.base.raw,
              targetSrc: ms.base.sourceKind,
              curRaw: comp.curVsTar?.matched?.find(x => x.base.normTemplate === ms.base.normTemplate)?.base?.raw || (cur ? 'None' : '—'),
              candRaw: '—',
              srcMatch: 'missing',
              state: (ms.base.conditional || ms.base.isMoreLess || !ms.base.isSupported) ? 'unknown' : 'missing'
            });
          }
        }
        contentHtml = `
          <div class="upg-summary-box">
            <div class="upg-table-title">Raw Modifier &amp; Source Comparison (1-to-1 Matching) · ${esc(comp.targetCoverage?.summaryText || '')}</div>
          </div>
          <div class="upg-table-wrap">
            <table class="upg-table">
              <thead><tr><th>Target Modifier &amp; Source</th>${cur ? '<th>Current</th>' : ''}<th>Candidate Match (1-to-1)</th><th>Source Verification</th><th>Numeric Status</th></tr></thead>
              <tbody>
                ${srcRows.length ? srcRows.map(r => {
                  const srcLbl = r.srcMatch === 'matched' ? 'Same Source ✓' : (r.srcMatch === 'mismatch' ? 'Different Source' : (r.srcMatch === 'unverified' ? 'Source Unverified' : 'None'));
                  const numLbl = r.state === 'exact_match' ? 'Exact Match' : (r.state === 'meets_threshold' ? 'Meets Target' : (r.state === 'below_threshold' ? 'Below Target' : (r.state === 'unknown' ? 'Isolated / Unverified' : 'Missing')));
                  const stCls = r.state === 'exact_match' ? 'is-exact' : (r.state === 'meets_threshold' ? 'is-meets' : (r.state === 'below_threshold' ? 'is-below' : (r.state === 'missing' ? 'is-missing' : 'is-unknown')));
                  return `<tr>
                    <td>${esc(r.targetRaw)}<span class="upg-src-badge is-${esc(r.targetSrc)}">${esc(r.targetSrc)}</span></td>
                    ${cur ? `<td>${esc(r.curRaw)}</td>` : ''}
                    <td>${esc(r.candRaw)}</td>
                    <td class="upg-mod-match-state is-${r.srcMatch === 'matched' ? 'exact' : 'unknown'}">${esc(srcLbl)}</td>
                    <td class="upg-mod-match-state ${stCls}">${esc(numLbl)}</td>
                  </tr>`;
                }).join('') : '<tr><td colspan="5" class="hint">No source modifier lines on target item.</td></tr>'}
              </tbody>
            </table>
          </div>
        `;
      }

      body.innerHTML = headerCardsHtml + contentHtml;
      footer.innerHTML = `
        <button type="button" class="primary compact-btn" data-upg-exp-act="overlay">${ICONS.search} <span>Trade Overlay</span></button>
        <button type="button" class="secondary compact-btn" data-upg-exp-act="web">${ICONS.ext} <span>Official Trade</span></button>
        <button type="button" class="secondary compact-btn" data-upg-exp-act="save">${isSaved ? ICONS.bookmarkFill : ICONS.bookmark} <span>${isSaved ? 'Shortlisted' : 'Save'}</span></button>
        <button type="button" class="secondary compact-btn" data-upg-exp-act="draft">${ICONS.compare} <span>Try in Draft</span></button>
        <button type="button" class="secondary compact-btn" data-upg-exp-act="copy">${ICONS.copy} <span>Copy</span></button>
        <button type="button" class="secondary compact-btn" id="upg-exp-close-foot">Close</button>
      `;
    }

    function renderGearManagerModal() {
      const modal = $('upg-gear-mgr-modal');
      const body = $('upg-gm-body');
      if (!modal || modal.hidden || !body) return;

      const snaps = loadSnapshots();
      const targetData = getTargetBuildData();
      const giantsBlood = COMPAT.hasGiantsBlood({ keystones: targetData.keystones || [], passivesText: targetData.passivesText || '' });
      const prog = UC.countCurrentGearProgress(session.currentGear, giantsBlood);
      const inspectItem = getSlotCurrentItem(gmInspectSlot);
      const inspectPres = inspectItem ? IP.resolveItemPresentation(inspectItem) : null;

      body.innerHTML = `
        <div class="upg-gm-snaps">
          <div style="font-size:12px;font-weight:700;color:var(--text)">Character Context (Optional)</div>
          <div class="upg-gm-char-grid">
            <label class="upg-mini-num" title="Character Level">Lv <input id="upg-char-lv" type="number" min="1" max="100" placeholder="—" value="${charStats.level || ''}"></label>
            <label class="upg-mini-num" title="Strength">Str <input id="upg-char-str" type="number" min="0" placeholder="—" value="${charStats.str ?? ''}"></label>
            <label class="upg-mini-num" title="Dexterity">Dex <input id="upg-char-dex" type="number" min="0" placeholder="—" value="${charStats.dex ?? ''}"></label>
            <label class="upg-mini-num" title="Intelligence">Int <input id="upg-char-int" type="number" min="0" placeholder="—" value="${charStats.int ?? ''}"></label>
          </div>
          <div style="font-size:12px;font-weight:700;color:var(--text);margin-top:4px">Saved Snapshots</div>
          <div style="font-size:11px;color:var(--muted)">${esc(prog.statusLabel)}</div>
          <div style="display:flex;gap:5px">
            <input type="text" id="upg-gm-snap-name" placeholder="e.g., Lv88 Mapping Set" style="flex:1;min-width:0;height:28px;background:var(--bg);color:var(--text);border:1px solid var(--control-line);border-radius:var(--r);padding:0 7px;font-size:11.5px">
            <button type="button" class="primary mini-btn" id="upg-gm-snap-save">Save</button>
          </div>
          ${prog.recorded > 0 ? (confirmClearAllGear
            ? `<div style="display:flex;gap:5px;align-items:center">
                <button type="button" class="secondary mini-btn" style="border-color:var(--danger);color:var(--danger)" id="upg-gm-clear-all-confirm">Confirm (Clear All)</button>
                <button type="button" class="secondary mini-btn" id="upg-gm-clear-all-cancel">Cancel</button>
              </div>`
            : `<button type="button" class="secondary mini-btn" id="upg-gm-clear-all">Clear All Current Gear</button>`) : ''}
          ${snaps.length ? snaps.map((sn, i) => `
            <div class="upg-gm-snap-row">
              <div style="min-width:0">
                <div style="font-weight:600;color:var(--text);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(sn.name)}</div>
                <small style="color:var(--muted)">${sn.slotCount} slot · ${esc(new Date(sn.savedAt).toLocaleDateString('en-US'))}</small>
              </div>
              <div style="display:flex;gap:4px">
                <button type="button" class="secondary mini-btn" data-gm-load="${i}">Load</button>
                <button type="button" class="upg-mini-x" data-gm-del="${i}" title="Delete snapshot">×</button>
              </div>
            </div>`).join('') : '<small class="hint">No snapshots saved yet.</small>'}
          <div style="margin-top:8px;padding-top:8px;border-top:1px solid var(--line)">
            <div style="font-size:11px;font-weight:700;color:var(--muted);margin-bottom:4px">Slot Preview: ${esc(gmInspectSlot)}</div>
            ${inspectItem ? `
              <div style="font-size:11.5px;font-weight:700;color:var(--gold2)">${esc(inspectPres.primaryName)}</div>
              ${inspectPres.secondaryName ? `<div style="font-size:10.5px;color:var(--muted)">${esc(inspectPres.secondaryName)}</div>` : ''}
              <div class="upg-raw-mods" style="margin-top:4px;font-size:10.5px;max-height:150px;overflow-y:auto">
                ${(inspectItem.mods || []).map(l => `<div>${esc(l)}</div>`).join('') || '<div>No stat lines</div>'}
              </div>
            ` : '<small class="hint">No current item in this slot.</small>'}
          </div>
        </div>
        <div class="upg-gm-slots">
          ${UC.ALL_SLOTS.map(s => {
            const cur = getSlotCurrentItem(s.key);
            const pres = cur ? IP.resolveItemPresentation(cur) : null;
            const abbr = String(s.shortLabel || s.label || s.key || '?').slice(0, 2).toUpperCase();
            return `<div class="upg-gm-slot${gmInspectSlot === s.key ? ' is-selected' : ''}" data-gm-inspect="${esc(s.key)}" style="${gmInspectSlot === s.key ? 'border-color:var(--gold)' : ''};cursor:pointer">
              <div class="upg-nav-art">${cur ? renderItemThumbHtml(cur, s.key) : `<span class="upg-item-ph">${esc(abbr)}</span>`}</div>
              <div class="upg-gm-slot-info">
                <span>${esc(s.label || s.key)}</span>
                <b>${pres ? esc(pres.primaryName) : 'Empty (Not recorded)'}</b>
                <div class="upg-gm-slot-btns">
                  <button type="button" class="secondary mini-btn" data-gm-clip="${esc(s.key)}">Clipboard</button>
                  <button type="button" class="secondary mini-btn" data-gm-paste="${esc(s.key)}">${cur ? 'Replace' : 'Paste Text'}</button>
                  ${cur ? `<button type="button" class="secondary mini-btn" data-gm-clear="${esc(s.key)}">Remove</button>` : ''}
                </div>
              </div>
            </div>`;
          }).join('')}
        </div>
      `;
    }

    function renderAll() {
      renderContextToolbar();
      renderEquipmentOverview();
      renderEquipmentNavigator();
      renderSearchConfig();
      reevaluateCandidates();
      renderResultsBrowser();
      renderThreeWayInspector();
      renderExpandedCompareModal();
      renderGearManagerModal();
    }

    async function resolveIconsForItems(items) {
      if (!window.poeCompanion?.resolveBuildIcons) return;
      const queries = [];
      for (const it of items) {
        if (!it) continue;
        const name = it.rarity === 'unique' && it.name ? it.name : it.baseType;
        if (name && !getCombinedIconMap()[name.toLowerCase()]) {
          queries.push({ name, kind: it.rarity === 'unique' ? 'unique' : 'item' });
        }
      }
      if (!queries.length) return;
      try {
        const res = await window.poeCompanion.resolveBuildIcons(queries);
        const icons = res?.icons || res || {};
        Object.assign(iconCache, icons);
        renderEquipmentNavigator();
        renderSearchConfig();
        renderResultsBrowser();
        renderThreeWayInspector();
      } catch {}
    }

    async function executeSearch() {
      if (!activeProposal) renderSearchConfig();
      const body = { query: activeProposal.query, sort: activeProposal.sort };
      const reqToken = ++searchRequestToken;
      const reqCtxKey = currentContextKey();
      const reqCategory = activeProposal.preview?.category || '';
      const searchId = `u-${Date.now().toString(36)}`;
      pasteNotice = { visible: false, message: '', targetSlot: null };
      searchState = { status: 'searching', message: '', tradeUrl: '', available: 0, constrained: false, hasMore: false, searchId };
      renderSearchConfig();
      renderResultsBrowser();

      try {
        const res = await window.poeCompanion.searchUpgradeTrade({ searchId, league: session.league, body });
        if (reqToken !== searchRequestToken || reqCtxKey !== currentContextKey()) {
          return; // Ignore stale response after slot/build switch!
        }
        if (!res || res.cancelled) {
          searchState = { ...searchState, status: 'idle', message: 'Search cancelled.' };
        } else if (!res.ok) {
          const is429 = /rate limit|429/i.test(res.message || '');
          searchState = {
            status: is429 ? 'rate_limited' : 'error',
            message: formatUserError(res.message, 'search'),
            tradeUrl: res.tradeUrl || '',
            available: 0, constrained: false, hasMore: false, searchId
          };
        } else {
          const normalized = (res.listings || []).map(l => UC.normalizeTradeListing(l, session.selectedSlot, reqCategory)).filter(Boolean);
          session.results = normalized;
          session.resultsContextKey = reqCtxKey;
          session.resultsCategory = reqCategory;
          session.searchTimestamp = new Date().toISOString();
          searchState = {
            status: normalized.length ? 'ready' : 'empty',
            message: normalized.length ? `${normalized.length} / ${res.available || normalized.length} listings loaded.` : '',
            tradeUrl: res.tradeUrl || '',
            lastQueryJson: JSON.stringify(body.query),
            available: res.available || 0,
            constrained: Boolean(res.constrained),
            hasMore: Boolean(res.hasMore),
            searchId
          };
          selectedCandidateId = normalized[0]?.id || '';
          inspActiveTab = normalized.length ? 'compare' : 'target';
          workspaceScreen = 'results';
          session.workspaceScreen = 'results';
          persistSession();
          resolveIconsForItems(normalized);
        }
      } catch (err) {
        if (reqToken !== searchRequestToken) return;
        searchState = { status: 'error', message: formatUserError(err, 'search'), tradeUrl: '', available: 0, constrained: false, hasMore: false, searchId };
        workspaceScreen = 'results';
        session.workspaceScreen = 'results';
      }
      renderAll();
      if (normalizedSafeEmptyAfterFilter()) renderResultsBrowser();
    }

    function normalizedSafeEmptyAfterFilter() {
      if ((session.results || []).length > 0 && evaluatedList.length === 0 && excludedOffBaseCount > 0) {
        searchState.status = 'empty';
        return true;
      }
      return false;
    }

    function openPasteModal(mode, targetSlot = null) {
      modalMode = mode;
      modalTargetSlot = targetSlot || session.selectedSlot;
      const backdrop = $('upg-paste-modal');
      const title = $('upg-paste-title');
      const area = $('upg-paste-textarea');
      if (!backdrop || !area) return;
      title.textContent = mode === 'paste_current'
        ? `Paste Current Item (${modalTargetSlot})`
        : `Test Candidate Item (${modalTargetSlot})`;
      area.value = '';
      if ($('upg-paste-err')) $('upg-paste-err').textContent = '';
      backdrop.hidden = false;
      area.focus();
    }

    function ingestRawItemText(rawText, role, slotOverride = null) {
      const targetSlot = slotOverride || modalTargetSlot || session.selectedSlot;
      const parsed = UC.parseRawItemText(rawText, `${role}-${Date.now().toString(36)}`);
      if (!parsed || (!parsed.baseType && !parsed.name)) {
        throw new Error('Could not read item text. Hover over the item in-game with the language set to English and copy it again with Ctrl+C.');
      }
      pasteNotice = { visible: false, message: '', targetSlot: null };
      const norm = UC.normalizeItem(parsed, role, targetSlot);
      if (role === 'current') {
        session.currentGear[targetSlot] = norm;
        session.currentSource = 'manual_paste';
        gmInspectSlot = targetSlot;
        persistSession();
        resolveIconsForItems([norm]);
        syncDefaultsFromContext(false, true);
        renderAll();
      } else {
        session.results = [norm, ...(session.results || []).filter(x => x.id !== norm.id)];
        session.resultsContextKey = currentContextKey();
        selectedCandidateId = norm.id;
        resultsSubTab = 'results';
        inspActiveTab = 'compare';
        workspaceScreen = 'results';
        session.workspaceScreen = 'results';
        searchState = { ...searchState, status: 'ready', message: 'Pasted candidate item added to comparison.' };
        persistSession();
        resolveIconsForItems([norm]);
        renderAll();
      }
    }

    async function pasteCurrentFromClipboard(targetSlot) {
      try {
        const res = await window.poeCompanion.parseUpgradeItem({ clipboard: true });
        if (!res || res.ok === false) {
          pasteNotice = { visible: true, message: formatUserError(res, 'paste'), targetSlot };
          renderResultsBrowser();
          return;
        }
        ingestRawItemText(res.rawText, 'current', targetSlot);
      } catch (err) {
        pasteNotice = { visible: true, message: formatUserError(err, 'paste'), targetSlot };
        renderResultsBrowser();
      }
    }

    function toggleSaveCandidate(candId) {
      const idx = (session.savedCandidates || []).findIndex(s => s.itemSnapshot?.id === candId);
      if (idx >= 0) {
        session.savedCandidates.splice(idx, 1);
      } else {
        const ev = evaluatedList.find(x => x.candidate.id === candId);
        if (!ev) return;
        session.savedCandidates = [{
          itemSnapshot: ev.candidate,
          amount: ev.budget?.amount ?? ev.candidate.listingMeta?.amount ?? null,
          currencyId: ev.budget?.currencyId || ev.candidate.listingMeta?.currencyId || 'exalted',
          savedAt: new Date().toISOString(),
          relatedBuild: session.targetBuildName,
          slotKey: session.selectedSlot,
          isCachedSnapshot: true
        }, ...(session.savedCandidates || [])];
      }
      persistSession();
      renderResultsBrowser();
      renderThreeWayInspector();
    }

    function bindEvents() {
      $('upg-target-build')?.addEventListener('change', e => {
        session.targetBuildName = e.target.value;
        session.targetEquipmentSetId = '';
        session.targetWeaponSetId = 1;
        handleContextChange();
        syncDefaultsFromContext(true);
        persistSession();
        renderAll();
      });
      $('upg-eq-set')?.addEventListener('change', e => {
        session.targetEquipmentSetId = e.target.value;
        handleContextChange();
        syncDefaultsFromContext(true);
        persistSession();
        renderAll();
      });
      $('upg-weapon-set')?.addEventListener('change', e => {
        session.targetWeaponSetId = Number(e.target.value) || 1;
        handleContextChange();
        syncDefaultsFromContext(true);
        persistSession();
        renderAll();
      });
      $('upg-league')?.addEventListener('change', e => {
        session.league = e.target.value;
        handleContextChange();
        persistSession();
        renderAll();
      });

      const onCharStatChange = () => {
        charStats.level = Number($('upg-char-lv')?.value) || null;
        const s = $('upg-char-str')?.value; charStats.str = s === '' ? null : Number(s);
        const d = $('upg-char-dex')?.value; charStats.dex = d === '' ? null : Number(d);
        const i = $('upg-char-int')?.value; charStats.int = i === '' ? null : Number(i);
        renderAll();
      };
      $('upg-gm-body')?.addEventListener('change', e => {
        if (['upg-char-lv', 'upg-char-str', 'upg-char-dex', 'upg-char-int'].includes(e.target.id)) {
          onCharStatChange();
        }
      });

      $('upg-toggle-nav')?.addEventListener('click', () => { navCollapsed = !navCollapsed; renderContextToolbar(); });
      $('upg-toggle-insp')?.addEventListener('click', () => { inspCollapsed = !inspCollapsed; renderContextToolbar(); });
      $('upg-open-gear-mgr')?.addEventListener('click', () => {
        confirmClearAllGear = false;
        const m = $('upg-gear-mgr-modal');
        if (m) { m.hidden = false; renderGearManagerModal(); }
      });
      $('upg-gm-close')?.addEventListener('click', () => { confirmClearAllGear = false; $('upg-gear-mgr-modal').hidden = true; });

      $('upg-breadcrumbs')?.addEventListener('click', e => {
        const sc = e.target.closest('[data-upg-crumb]')?.dataset.upgCrumb;
        if (!sc || e.target.closest('[data-upg-crumb]').disabled) return;
        setScreen(sc);
      });
      $('upg-overview-grid')?.addEventListener('click', e => {
        const slotKey = e.target.closest('[data-upg-ov-slot]')?.dataset.upgOvSlot;
        if (!slotKey) return;
        session.selectedSlot = slotKey;
        session.upgradeGoal = '';
        inspActiveTab = 'target';
        handleContextChange();
        syncDefaultsFromContext(true);
        setScreen('search');
      });
      $('upg-ov-open-cur-mgr')?.addEventListener('click', () => {
        confirmClearAllGear = false;
        const m = $('upg-gear-mgr-modal');
        if (m) { m.hidden = false; renderGearManagerModal(); }
      });
      $('upg-back-overview')?.addEventListener('click', () => setScreen('overview'));
      $('upg-back-to-results')?.addEventListener('click', () => setScreen('results'));
      $('upg-search-paste-cand')?.addEventListener('click', () => openPasteModal('paste_candidate'));
      $('upg-toggle-rfilters')?.addEventListener('click', e => {
        e.stopPropagation();
        rfilterPopoverOpen = !rfilterPopoverOpen;
        heroOverflowOpen = false;
        footerOverflowOpen = false;
        renderResultsBrowser();
      });
      $('upg-result-filters')?.addEventListener('change', e => {
        if (e.target.id === 'upg-res-server-sort') {
          session.serverSort = e.target.value || 'auto';
          rfilterPopoverOpen = false;
          persistSession();
          renderSearchConfig();
          executeSearch();
        }
      });
      $('upg-results-summary-bar')?.addEventListener('click', async e => {
        if (e.target.closest('#upg-sum-edit-search')) { setScreen('search'); return; }
        if (e.target.closest('#upg-sum-retry-search')) { executeSearch(); return; }
        if (e.target.closest('#upg-sum-open-web')) { await openOfficialTradeUrl(); }
      });
      document.addEventListener('click', e => {
        let changed = false;
        if (heroOverflowOpen && !e.target.closest('#upg-hero-more-btn') && !e.target.closest('#upg-hero-more-menu')) {
          heroOverflowOpen = false;
          changed = true;
        }
        if (rfilterPopoverOpen && !e.target.closest('#upg-toggle-rfilters') && !e.target.closest('#upg-result-filters')) {
          rfilterPopoverOpen = false;
          changed = true;
        }
        if (footerOverflowOpen && !e.target.closest('#upg-foot-more-btn') && !e.target.closest('#upg-foot-more-menu')) {
          footerOverflowOpen = false;
          changed = true;
        }
        if (changed) {
          renderTargetHero();
          renderResultsBrowser();
          renderThreeWayInspector();
        }
      });

      $('upg-gm-body')?.addEventListener('click', async e => {
        if (e.target.closest('#upg-gm-snap-save')) {
          const name = $('upg-gm-snap-name')?.value?.trim() || `My Gear Set (${new Date().toLocaleDateString('en-US')})`;
          const snap = UC.createCurrentGearSnapshot(name, session.currentGear, charStats);
          const list = [snap, ...loadSnapshots()];
          saveSnapshots(list);
          renderGearManagerModal();
          return;
        }
        if (e.target.closest('#upg-gm-clear-all')) {
          confirmClearAllGear = true;
          renderGearManagerModal();
          return;
        }
        if (e.target.closest('#upg-gm-clear-all-cancel')) {
          confirmClearAllGear = false;
          renderGearManagerModal();
          return;
        }
        if (e.target.closest('#upg-gm-clear-all-confirm')) {
          confirmClearAllGear = false;
          session.currentGear = {};
          session.currentSource = 'none';
          persistSession();
          syncDefaultsFromContext(false, true);
          renderAll();
          return;
        }
        const loadIdx = e.target.closest('[data-gm-load]')?.dataset.gmLoad;
        if (loadIdx !== undefined) {
          const sn = loadSnapshots()[Number(loadIdx)];
          if (sn) {
            session.currentGear = { ...(sn.currentGear || {}) };
            session.currentSource = 'saved_snapshot';
            if (sn.characterContext) charStats = { ...charStats, ...sn.characterContext };
            persistSession();
            syncDefaultsFromContext(false, true);
            renderAll();
          }
          return;
        }
        const delIdx = e.target.closest('[data-gm-del]')?.dataset.gmDel;
        if (delIdx !== undefined) {
          const list = loadSnapshots();
          list.splice(Number(delIdx), 1);
          saveSnapshots(list);
          renderGearManagerModal();
          return;
        }
        const clipSlot = e.target.closest('[data-gm-clip]')?.dataset.gmClip;
        if (clipSlot) {
          gmInspectSlot = clipSlot;
          await pasteCurrentFromClipboard(clipSlot);
          return;
        }
        const pasteSlot = e.target.closest('[data-gm-paste]')?.dataset.gmPaste;
        if (pasteSlot) {
          gmInspectSlot = pasteSlot;
          openPasteModal('paste_current', pasteSlot);
          return;
        }
        const clearSlot = e.target.closest('[data-gm-clear]')?.dataset.gmClear;
        if (clearSlot) {
          delete session.currentGear[clearSlot];
          persistSession();
          syncDefaultsFromContext(false, true);
          renderAll();
          return;
        }
        const inspSlot = e.target.closest('[data-gm-inspect]')?.dataset.gmInspect;
        if (inspSlot) {
          gmInspectSlot = inspSlot;
          renderGearManagerModal();
        }
      });

      const openItemOverlay = async item => {
        if (!item) return;
        const formatted = UC.formatRawTextFromItem({ ...item, rawText: '' });
        const raw = item.rawText && /^-+\s*$/m.test(item.rawText) ? item.rawText : formatted;
        if (!raw) return;
        try {
          await window.poeCompanion?.loadTradeItem?.({ raw });
        } catch (err) {
          searchState.message = formatUserError(err, 'overlay');
          renderResultsBrowser();
        }
      };
      const buildFallbackOfficialUrl = () => {
        if (!activeProposal) renderSearchConfig();
        const league = encodeURIComponent(session.league || 'Conquerors of Wraeclast');
        const qObj = activeProposal?.query;
        if (qObj && typeof qObj === 'object') {
          return `https://www.pathofexile.com/trade2/search/poe2/${league}?q=${encodeURIComponent(JSON.stringify({ query: qObj }))}`;
        }
        return `https://www.pathofexile.com/trade2/search/poe2/${league}`;
      };
      const openOfficialTradeUrl = async () => {
        if (!activeProposal) renderSearchConfig();
        const currentQueryJson = activeProposal?.query ? JSON.stringify(activeProposal.query) : '';
        const url = (searchState.tradeUrl && searchState.lastQueryJson === currentQueryJson)
          ? searchState.tradeUrl
          : buildFallbackOfficialUrl();
        try {
          await window.poeCompanion?.openOfficialMarket?.(url);
        } catch (err) {
          searchState.message = formatUserError(err, 'search');
          renderResultsBrowser();
        }
      };
      const runWithTargetMods = () => {
        const grps = session.groupedTargetSelections || [];
        if (grps.length && !grps.some(g => g.selected || (g.children || []).some(c => c.selected))) {
          let picked = 0;
          for (const g of grps) {
            if (g.tradeMappingAvailable && picked < 3) {
              g.selected = true;
              picked++;
            }
          }
        }
        session.searchIntent = 'match_target_mods';
        session.searchMode = 'target';
        persistSession();
        renderAll();
        executeSearch();
      };
      const runAlternativesSearch = () => {
        session.searchScope = 'compatible_alternatives';
        session.hardConstraints.requireBaseType = false;
        session.searchIntent = 'find_target';
        session.searchMode = 'target';
        persistSession();
        renderAll();
        executeSearch();
      };

      $('upg-nav-scroll')?.addEventListener('click', e => {
        const grp = e.target.closest('[data-nav-grp]')?.dataset.navGrp;
        if (grp) {
          navGroupOpen[grp] = !navGroupOpen[grp];
          renderEquipmentNavigator();
          return;
        }
        const btn = e.target.closest('[data-upg-slot]');
        if (!btn) return;
        session.selectedSlot = btn.dataset.upgSlot;
        session.upgradeGoal = '';
        inspActiveTab = 'target';
        workspaceScreen = 'search';
        session.workspaceScreen = 'search';
        handleContextChange();
        syncDefaultsFromContext(true);
        persistSession();
        renderAll();
      });

      $('upg-target-hero')?.addEventListener('click', async e => {
        if (e.target.closest('#upg-hero-manage-cur')) {
          confirmClearAllGear = false;
          gmInspectSlot = session.selectedSlot;
          const m = $('upg-gear-mgr-modal');
          if (m) { m.hidden = false; renderGearManagerModal(); }
          return;
        }
        if (e.target.closest('#upg-paste-cur-clip')) {
          await pasteCurrentFromClipboard(session.selectedSlot);
          return;
        }
        if (e.target.closest('#upg-open-paste-cur')) { openPasteModal('paste_current'); return; }
        if (e.target.closest('#upg-clear-cur')) {
          delete session.currentGear[session.selectedSlot];
          persistSession();
          syncDefaultsFromContext(false, true);
          renderAll();
          return;
        }
        if (e.target.closest('#upg-hero-inspect-target')) {
          inspActiveTab = 'target';
          inspCollapsed = false;
          renderContextToolbar();
          renderThreeWayInspector();
          return;
        }
        if (e.target.closest('#upg-hero-more-btn')) {
          e.stopPropagation();
          heroOverflowOpen = !heroOverflowOpen;
          rfilterPopoverOpen = false;
          footerOverflowOpen = false;
          renderTargetHero();
          return;
        }
        if (e.target.closest('#upg-hero-search-mods')) { heroOverflowOpen = false; runWithTargetMods(); return; }
        if (e.target.closest('#upg-hero-search-alts')) { heroOverflowOpen = false; runAlternativesSearch(); return; }
        if (e.target.closest('#upg-hero-overlay')) {
          heroOverflowOpen = false;
          const targetData = getTargetBuildData();
          const heroItem = getSlotTargetItem(session.selectedSlot, targetData) || getSlotCurrentItem(session.selectedSlot);
          renderTargetHero();
          await openItemOverlay(heroItem);
          return;
        }
        if (e.target.closest('#upg-hero-web')) { heroOverflowOpen = false; renderTargetHero(); await openOfficialTradeUrl(); }
      });

      $('upg-open-paste-cand')?.addEventListener('click', () => openPasteModal('paste_candidate'));

      $('upg-paste-confirm')?.addEventListener('click', () => {
        const raw = $('upg-paste-textarea')?.value || '';
        try {
          ingestRawItemText(raw, modalMode === 'paste_current' ? 'current' : 'candidate', modalTargetSlot);
          $('upg-paste-modal').hidden = true;
        } catch (err) {
          if ($('upg-paste-err')) $('upg-paste-err').textContent = formatUserError(err, 'paste');
        }
      });
      $('upg-paste-cancel')?.addEventListener('click', () => { $('upg-paste-modal').hidden = true; });

      $('upg-scope-tabs')?.addEventListener('click', e => {
        const btn = e.target.closest('[data-upg-scope]');
        if (!btn || btn.disabled) return;
        session.searchScope = btn.dataset.upgScope;
        session.hardConstraints.requireBaseType = session.searchScope === 'exact_target';
        if (session.searchScope === 'custom_type') advancedOpen = true;
        persistSession();
        renderAll();
      });

      $('upg-intent-select')?.addEventListener('change', e => {
        session.searchIntent = e.target.value;
        session.searchMode = UC.mapIntentToMode ? UC.mapIntentToMode(session.searchIntent) : 'target';
        session.searchPurpose = session.searchIntent === 'find_craft_base' ? 'craft' : 'equip';
        persistSession();
        renderSearchConfig();
      });

      $('upg-goal-select')?.addEventListener('change', e => {
        session.upgradeGoal = e.target.value;
        syncDefaultsFromContext(true, true);
        persistSession();
        renderAll();
      });

      $('upg-toggle-advanced')?.addEventListener('click', () => {
        advancedOpen = !advancedOpen;
        renderSearchConfig();
      });
      $('upg-edit-criteria-btn')?.addEventListener('click', () => {
        advancedOpen = true;
        renderSearchConfig();
      });
      $('upg-priority-list')?.addEventListener('change', e => {
        const kindIdx = e.target.dataset?.prioKind;
        const minIdx = e.target.dataset?.prioMin;
        if (kindIdx !== undefined && session.priorities[Number(kindIdx)]) {
          session.priorities[Number(kindIdx)].requirementKind = e.target.value;
          session.priorities[Number(kindIdx)].source = 'user';
        } else if (minIdx !== undefined && session.priorities[Number(minIdx)]) {
          session.priorities[Number(minIdx)].min = e.target.value === '' ? null : Number(e.target.value);
          session.priorities[Number(minIdx)].source = 'user';
        } else return;
        persistSession();
        renderAll();
      });
      $('upg-priority-list')?.addEventListener('click', e => {
        const delIdx = e.target.closest('[data-prio-del]')?.dataset.prioDel;
        if (delIdx !== undefined) {
          session.priorities.splice(Number(delIdx), 1);
          persistSession();
          renderAll();
        }
      });

      const activateGroupSelection = g => {
        if (!g) return;
        g.selected = true;
        g.selectionMode = 'semantic';
        // Checking a stat should ENFORCE it as Required by default so PoE2 Trade actually filters for it!
        if (!g._kindTouched) g.requirementKind = 'required';
        if (g.minValue === null && Number(g.totalTargetValue) > 0 && !g._minCleared) {
          g.minValue = Number(g.totalTargetValue);
        }
      };

      $('upg-target-mod-list')?.addEventListener('change', e => {
        const groups = session.groupedTargetSelections || [];
        const giChk = e.target.dataset?.tgrpCheck;
        const gcChk = e.target.dataset?.tgrpChildCheck;
        const giMin = e.target.dataset?.tgrpMin;
        const giMax = e.target.dataset?.tgrpMax;
        const giKind = e.target.dataset?.tgrpKind;
        const giSrc = e.target.dataset?.tgrpSrc;

        if (giChk !== undefined && groups[Number(giChk)]) {
          const g = groups[Number(giChk)];
          if (e.target.checked) activateGroupSelection(g);
          else {
            g.selected = false;
            (g.children || []).forEach(c => { c.selected = false; });
          }
        } else if (gcChk !== undefined) {
          const [gi, ci] = gcChk.split(':').map(Number);
          const g = groups[gi];
          const c = g?.children?.[ci];
          if (c) {
            c.selected = Boolean(e.target.checked);
            g.selectionMode = 'source';
            g.selected = (g.children || []).some(x => x.selected);
            if (g.selected && !g._kindTouched) g.requirementKind = 'required';
          }
        } else if (giMin !== undefined && groups[Number(giMin)]) {
          const g = groups[Number(giMin)];
          g.minValue = e.target.value === '' ? null : Number(e.target.value);
          g._minCleared = e.target.value === '';
          if (g.minValue !== null) activateGroupSelection(g);
        } else if (giMax !== undefined && groups[Number(giMax)]) {
          const g = groups[Number(giMax)];
          g.maxValue = e.target.value === '' ? null : Number(e.target.value);
          if (g.maxValue !== null) activateGroupSelection(g);
        } else if (giKind !== undefined && groups[Number(giKind)]) {
          const g = groups[Number(giKind)];
          g._kindTouched = true;
          g.requirementKind = e.target.value === 'required' ? 'required' : 'preferred';
          g.selected = true;
        } else if (giSrc !== undefined && groups[Number(giSrc)]) {
          const g = groups[Number(giSrc)];
          g.sourceRestriction = e.target.value || 'any';
          g.selected = true;
        } else return;
        persistSession();
        renderSearchConfig();
        if (inspActiveTab === 'target') renderThreeWayInspector();
      });
      $('upg-target-mod-list')?.addEventListener('click', e => {
        const expIdx = e.target.closest('[data-tgrp-expand]')?.dataset.tgrpExpand;
        if (expIdx !== undefined) {
          const g = (session.groupedTargetSelections || [])[Number(expIdx)];
          if (g) {
            g.expanded = !g.expanded;
            persistSession();
            renderSearchConfig();
          }
          return;
        }
        const tgIdx = e.target.closest('[data-tgrp-toggle]')?.dataset.tgrpToggle;
        if (tgIdx === undefined) return;
        const g = (session.groupedTargetSelections || [])[Number(tgIdx)];
        if (!g) return;
        if (g.selected) {
          g.selected = false;
          (g.children || []).forEach(c => { c.selected = false; });
        } else {
          activateGroupSelection(g);
        }
        persistSession();
        renderSearchConfig();
        if (inspActiveTab === 'target') renderThreeWayInspector();
      });
      $('upg-clear-mod-checks')?.addEventListener('click', () => {
        for (const g of (session.groupedTargetSelections || [])) {
          g.selected = false;
          (g.children || []).forEach(c => { c.selected = false; });
        }
        for (const m of (session.targetModifierSelections || [])) m.selected = false;
        persistSession();
        renderSearchConfig();
        if (inspActiveTab === 'target') renderThreeWayInspector();
      });

      $('upg-budget-amount')?.addEventListener('change', e => {
        session.budget.amount = e.target.value === '' ? null : Number(e.target.value);
        session.budget.source = 'user';
        persistSession();
        renderAll();
      });
      $('upg-budget-currency')?.addEventListener('change', e => {
        session.budget.currency = e.target.value;
        persistSession();
        renderAll();
      });
      $('upg-server-sort')?.addEventListener('change', e => {
        session.serverSort = e.target.value || 'auto';
        persistSession();
        renderAll();
      });

      $('upg-search-purpose')?.addEventListener('change', e => {
        session.searchPurpose = e.target.value;
        if (e.target.value === 'craft') session.searchIntent = 'find_craft_base';
        persistSession();
        renderSearchConfig();
      });
      $('upg-hc-corrupted')?.addEventListener('change', e => { session.hardConstraints.corrupted = e.target.value; persistSession(); renderAll(); });
      $('upg-custom-basetype')?.addEventListener('change', e => {
        session.customTypeFilter = { ...(session.customTypeFilter || {}), baseType: e.target.value.trim() };
        persistSession();
        renderAll();
      });
      $('upg-hc-ilvl')?.addEventListener('change', e => { session.hardConstraints.minItemLevel = e.target.value ? Number(e.target.value) : null; persistSession(); renderAll(); });
      $('upg-hc-reqlv')?.addEventListener('change', e => { session.hardConstraints.maxReqLevel = e.target.value ? Number(e.target.value) : null; persistSession(); renderAll(); });

      $('upg-suggest-priorities')?.addEventListener('click', () => {
        const targetData = getTargetBuildData();
        const cur = getSlotCurrentItem(session.selectedSlot);
        const tar = getSlotTargetItem(session.selectedSlot, targetData);
        session.priorities = QB.suggestBuildPriorities({
          slotKey: session.selectedSlot,
          currentItem: cur,
          targetItem: tar,
          buildMeta: { skillsText: targetData.skillsText, className: targetData.className, ascendancy: targetData.ascendancy },
          passiveSummary: targetData.passiveSummary,
          upgradeGoal: session.upgradeGoal
        });
        persistSession();
        renderAll();
      });
      $('upg-add-prio-btn')?.addEventListener('click', () => {
        const key = $('upg-add-prio-key')?.value;
        if (!key || session.priorities.some(p => p.key === key)) return;
        const tradeMappingAvailable = Boolean(QB.METRIC_TO_TRADE_STAT[key] || ['physDps', 'eleDps', 'totalDps', 'aps', 'critChance', 'armour', 'evasion', 'energyShield'].includes(key));
        session.priorities.push({
          key,
          label: CMP.METRIC_DEFS[key]?.label || key,
          requirementKind: tradeMappingAvailable ? 'hard' : 'soft',
          provenance: 'User Preference',
          reason: 'Required/priority stat criterion added by user',
          source: 'user',
          tradeMappingAvailable,
          min: null,
          weight: 1.2
        });
        persistSession();
        renderAll();
      });
      $('upg-priority-editor')?.addEventListener('change', e => {
        const kindIdx = e.target.dataset?.prioKind;
        const minIdx = e.target.dataset?.prioMin;
        if (kindIdx !== undefined) {
          session.priorities[Number(kindIdx)].requirementKind = e.target.value;
          session.priorities[Number(kindIdx)].source = 'user';
        } else if (minIdx !== undefined) {
          session.priorities[Number(minIdx)].min = e.target.value === '' ? null : Number(e.target.value);
          session.priorities[Number(minIdx)].source = 'user';
        } else return;
        persistSession();
        renderAll();
      });
      $('upg-priority-editor')?.addEventListener('click', e => {
        const delIdx = e.target.closest('[data-prio-del]')?.dataset.prioDel;
        if (delIdx !== undefined) {
          session.priorities.splice(Number(delIdx), 1);
          persistSession();
          renderAll();
        }
      });

      $('upg-run-search')?.addEventListener('click', executeSearch);
      $('upg-cancel-search')?.addEventListener('click', async () => {
        searchRequestToken++;
        await window.poeCompanion?.cancelUpgradeTrade?.();
        searchState = { ...searchState, status: 'idle', message: 'Search cancelled.' };
        renderSearchConfig();
        renderResultsBrowser();
      });
      $('upg-open-web-search')?.addEventListener('click', () => openOfficialTradeUrl());

      $('upg-sort-select')?.addEventListener('change', e => { sortBy = e.target.value; renderAll(); });
      $('upg-result-filters')?.addEventListener('change', e => {
        const k = e.target.dataset?.upgRfilter;
        if (!k) return;
        resultFilters[k] = e.target.checked;
        renderResultsBrowser();
      });

      $('upg-results-tabs')?.addEventListener('click', e => {
        const tab = e.target.closest('[data-upg-rtab]');
        if (!tab) return;
        resultsSubTab = tab.dataset.upgRtab;
        renderResultsBrowser();
        renderThreeWayInspector();
      });

      $('upg-search-banner')?.addEventListener('click', async e => {
        if (e.target.closest('#upg-retry-paste-clip')) {
          await pasteCurrentFromClipboard(pasteNotice.targetSlot || session.selectedSlot);
          return;
        }
        if (e.target.closest('#upg-fallback-paste-modal')) {
          pasteNotice.visible = false;
          openPasteModal('paste_current', pasteNotice.targetSlot || session.selectedSlot);
          renderResultsBrowser();
          return;
        }
        if (e.target.closest('#upg-dismiss-paste-err')) {
          pasteNotice.visible = false;
          renderResultsBrowser();
          return;
        }
        const idx = e.target.closest('[data-upg-broaden]')?.dataset.upgBroaden;
        if (idx === undefined) return;
        const broadOpts = QB.suggestBroadeningOptions(activeProposal, {
          searchScope: session.searchScope,
          budget: session.budget,
          hardConstraints: session.hardConstraints,
          priorities: session.priorities,
          targetModifierSelections: session.targetModifierSelections
        });
        const chosen = broadOpts[Number(idx)];
        if (!chosen?.patch) return;
        if (chosen.patch.budget) session.budget = chosen.patch.budget;
        if (chosen.patch.searchScope) session.searchScope = chosen.patch.searchScope;
        if (chosen.patch.hardConstraints) session.hardConstraints = chosen.patch.hardConstraints;
        if (chosen.patch.priorities) session.priorities = chosen.patch.priorities;
        if (chosen.patch.targetModifierSelections) session.targetModifierSelections = chosen.patch.targetModifierSelections;
        persistSession();
        renderAll();
        executeSearch();
      });

      $('upg-results-list')?.addEventListener('click', async e => {
        const bmId = e.target.closest('[data-upg-toggle-save]')?.dataset.upgToggleSave;
        if (bmId) {
          e.stopPropagation();
          toggleSaveCandidate(bmId);
          return;
        }
        const unsaveId = e.target.closest('[data-upg-unsave]')?.dataset.upgUnsave;
        if (unsaveId) {
          session.savedCandidates = session.savedCandidates.filter(s => s.itemSnapshot?.id !== unsaveId);
          persistSession();
          renderResultsBrowser();
          renderThreeWayInspector();
          return;
        }
        const rmDraftSlot = e.target.closest('[data-upg-remove-draft]')?.dataset.upgRemoveDraft;
        if (rmDraftSlot) {
          delete draftPreviewSlotItems[rmDraftSlot];
          renderResultsBrowser();
          return;
        }
        if (e.target.closest('#upg-clear-draft')) {
          draftPreviewSlotItems = {};
          renderResultsBrowser();
          return;
        }
        if (e.target.closest('#upg-load-more')) {
          const btn = $('upg-load-more');
          if (btn) btn.disabled = true;
          try {
            const next = await window.poeCompanion.moreUpgradeTrade({ searchId: searchState.searchId });
            if (next?.ok && Array.isArray(next.listings)) {
              const moreNorm = next.listings.map(l => UC.normalizeTradeListing(l, session.selectedSlot, session.resultsCategory || '')).filter(Boolean);
              session.results = [...(session.results || []), ...moreNorm];
              searchState.hasMore = Boolean(next.hasMore);
              persistSession();
              resolveIconsForItems(moreNorm);
              renderAll();
            }
          } catch {}
          return;
        }
        const row = e.target.closest('[data-upg-cand]');
        if (row) {
          selectedCandidateId = row.dataset.upgCand;
          inspActiveTab = 'compare';
          renderResultsBrowser();
          renderThreeWayInspector();
        }
      });

      const runCandAction = async act => {
        const ev = evaluatedList.find(x => x.candidate.id === selectedCandidateId)
          || (() => {
            const rec = (session.savedCandidates || []).find(r => r.itemSnapshot?.id === selectedCandidateId);
            return rec ? { candidate: UC.normalizeItem(rec.itemSnapshot, 'candidate', rec.slotKey), budget: { amount: rec.amount } } : null;
          })();
        if (!ev) return;
        const cand = ev.candidate;
        if (act === 'overlay') {
          await openItemOverlay(cand);
        } else if (act === 'web') {
          await openOfficialTradeUrl();
        } else if (act === 'copy') {
          const raw = UC.formatRawTextFromItem(cand);
          await navigator.clipboard.writeText(raw).catch(() => {});
          searchState.message = 'Candidate item text copied to clipboard ✓';
          renderResultsBrowser();
        } else if (act === 'save') {
          toggleSaveCandidate(cand.id);
          renderExpandedCompareModal();
        } else if (act === 'draft') {
          draftPreviewSlotItems[session.selectedSlot] = cand;
          searchState.message = `"${IP.resolveItemPresentation(cand).primaryName}" added to isolated Draft Preview (actual build unchanged).`;
          renderResultsBrowser();
        }
      };

      $('upg-insp-footer')?.addEventListener('click', async e => {
        if (e.target.closest('#upg-foot-more-btn')) {
          e.stopPropagation();
          footerOverflowOpen = !footerOverflowOpen;
          heroOverflowOpen = false;
          rfilterPopoverOpen = false;
          renderThreeWayInspector();
          return;
        }
        footerOverflowOpen = false;
        if (e.target.closest('#upg-act-overlay')) await runCandAction('overlay');
        else if (e.target.closest('#upg-act-web')) { renderThreeWayInspector(); await runCandAction('web'); }
        else if (e.target.closest('#upg-act-copy')) { renderThreeWayInspector(); await runCandAction('copy'); }
        else if (e.target.closest('#upg-act-save')) await runCandAction('save');
        else if (e.target.closest('#upg-act-draft')) await runCandAction('draft');
      });

      $('upg-expanded-compare-modal')?.addEventListener('click', async e => {
        if (e.target.closest('#upg-exp-close') || e.target.closest('#upg-exp-close-foot')) {
          expandedCompareOpen = false;
          renderExpandedCompareModal();
          return;
        }
        const mBtn = e.target.closest('[data-upg-exp-mode]');
        if (mBtn) {
          expandedCompareMode = mBtn.dataset.upgExpMode;
          renderExpandedCompareModal();
          return;
        }
        const act = e.target.closest('[data-upg-exp-act]')?.dataset.upgExpAct;
        if (act) await runCandAction(act);
      });

      $('upg-inspector')?.addEventListener('click', async e => {
        if (e.target.closest('#upg-open-exp-compare')) {
          expandedCompareOpen = true;
          renderExpandedCompareModal();
          return;
        }
        const itab = e.target.closest('[data-upg-insp-tab]')?.dataset.upgInspTab;
        if (itab) {
          inspActiveTab = itab;
          renderThreeWayInspector();
          return;
        }
        const tglIdx = e.target.closest('[data-insp-toggle-tmod]')?.dataset.inspToggleTmod;
        if (tglIdx !== undefined) {
          const row = (session.targetModifierSelections || [])[Number(tglIdx)];
          if (row) {
            row.selected = !row.selected;
            // Keep matching group synced with inline Target Inspector toggles
            for (const g of (session.groupedTargetSelections || [])) {
              const ch = (g.children || []).find(c => c.id === row.id || (c.rawText === row.rawText && c.sourceKind === row.sourceKind));
              if (ch) {
                ch.selected = row.selected;
                g.selected = (g.children || []).some(c => c.selected) || row.selected;
                if (g.selected && !g._kindTouched) g.requirementKind = 'required';
                if (g.selected && g.minValue === null && Number(g.totalTargetValue) > 0 && !g._minCleared) g.minValue = Number(g.totalTargetValue);
              }
            }
            persistSession();
            renderSearchConfig();
            renderThreeWayInspector();
          }
          return;
        }
        if (e.target.closest('#upg-insp-tar-search')) {
          session.searchIntent = 'find_target';
          session.searchMode = 'target';
          persistSession();
          renderAll();
          executeSearch();
          return;
        }
        if (e.target.closest('#upg-insp-tar-search-mods')) { runWithTargetMods(); return; }
        if (e.target.closest('#upg-insp-tar-alts')) { runAlternativesSearch(); return; }
        if (e.target.closest('#upg-insp-tar-craft')) {
          const tar = getSlotTargetItem(session.selectedSlot, getTargetBuildData()) || getCurrentSlotItem(session.selectedSlot);
          if (tar && window.craftingWorkspace?.openWithExternalItem) window.craftingWorkspace.openWithExternalItem(tar, 'upgrade_finder');
          return;
        }
        if (e.target.closest('#upg-insp-tar-overlay')) {
          const tar = getSlotTargetItem(session.selectedSlot, getTargetBuildData());
          await openItemOverlay(tar);
          return;
        }
        if (e.target.closest('#upg-insp-tar-web')) { await openOfficialTradeUrl(); return; }
        if (e.target.closest('#upg-insp-cur-clip')) {
          await pasteCurrentFromClipboard(session.selectedSlot);
          return;
        }
        if (e.target.closest('#upg-insp-cur-clear')) {
          delete session.currentGear[session.selectedSlot];
          persistSession();
          syncDefaultsFromContext(false, true);
          renderAll();
          return;
        }
        if (e.target.closest('#upg-insp-paste-cand')) {
          openPasteModal('paste_candidate');
          return;
        }
        if (e.target.closest('#upg-insp-paste-cur')) {
          openPasteModal('paste_current');
          return;
        }
        const tvBtn = e.target.closest('[data-upg-tview]');
        if (tvBtn) {
          inspTableView = tvBtn.dataset.upgTview;
          renderThreeWayInspector();
          return;
        }
      });
    }

    let bound = false;
    function init() {
      if (!bound) {
        bindEvents();
        bound = true;
      }
      if (session.resultsContextKey && session.resultsContextKey !== currentContextKey()) {
        session.results = [];
        evaluatedList = [];
        selectedCandidateId = '';
        workspaceScreen = 'overview';
      } else if (session.results?.length) {
        workspaceScreen = session.workspaceScreen || 'results';
      } else {
        workspaceScreen = session.workspaceScreen === 'search' ? 'search' : 'overview';
      }
      syncDefaultsFromContext(false);
      renderAll();
      const targetData = getTargetBuildData();
      const slotItems = UC.ALL_SLOTS.flatMap(s => [getSlotCurrentItem(s.key), getSlotTargetItem(s.key, targetData)]).filter(Boolean);
      if (slotItems.length) resolveIconsForItems(slotItems);
      root.poeCompanion?.getExchangeRates?.(session.league).then(res => {
        if (res?.ok && res?.ratios) {
          session.budget.conversionRates = {
            divine: res.ratios.divineExalted || 340,
            chaos: res.ratios.chaosExalted || 14,
            exalted: 1
          };
          session.budget.rateUpdatedAt = res.lastUpdated || new Date().toISOString();
          reevaluateCandidates();
        }
      }).catch(() => {});
    }

    function openWithSlotContext({ slotKey, targetBuildName, targetEquipmentSetId, targetWeaponSetId, currentItem } = {}) {
      if (targetBuildName !== undefined) session.targetBuildName = targetBuildName;
      if (targetEquipmentSetId !== undefined) session.targetEquipmentSetId = targetEquipmentSetId;
      if (targetWeaponSetId !== undefined) session.targetWeaponSetId = Number(targetWeaponSetId) || 1;
      if (slotKey) session.selectedSlot = slotKey;
      if (currentItem) session.currentGear[session.selectedSlot] = UC.normalizeItem(currentItem, 'current', session.selectedSlot);
      session.searchScope = 'exact_target';
      session.hardConstraints.requireBaseType = true;
      session.upgradeGoal = '';
      inspActiveTab = 'target';
      workspaceScreen = 'search';
      session.workspaceScreen = 'search';
      handleContextChange();
      syncDefaultsFromContext(true);
      persistSession();
      init();
    }

    function loadFixtureCandidates(list) {
      session.results = (list || []).map(l => UC.normalizeItem(l, 'candidate', session.selectedSlot)).filter(Boolean);
      session.resultsContextKey = currentContextKey();
      reevaluateCandidates();
      selectedCandidateId = evaluatedList[0]?.candidate?.id || '';
      inspActiveTab = evaluatedList.length ? 'compare' : 'target';
      workspaceScreen = 'results';
      session.workspaceScreen = 'results';
      searchState.status = evaluatedList.length ? 'ready' : 'empty';
      renderAll();
    }

    function resetSearch() {
      searchRequestToken++;
      session.results = [];
      session.resultsContextKey = currentContextKey();
      selectedCandidateId = '';
      workspaceScreen = 'search';
      session.workspaceScreen = 'search';
      expandedCompareOpen = false;
      searchState = { status: 'idle', message: '', tradeUrl: '', available: 0, constrained: false, hasMore: false, searchId: '' };
      persistSession();
      renderAll();
    }

    return {
      init,
      renderAll,
      openWithSlotContext,
      ingestRawItemText,
      pasteCurrentFromClipboard,
      loadFixtureCandidates,
      resetSearch,
      formatUserError,
      getSession: () => session
    };
  }

  const exported = { createUpgradeFinderWorkspace, formatUserError };
  if (typeof module === 'object' && module.exports) {
    module.exports = exported;
  } else {
    root.PoeUpgradeFinderUI = exported;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
