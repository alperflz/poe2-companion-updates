(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(
      require('./atlas-dataset'),
      require('./atlas-tree-engine'),
      require('./atlas-storage'),
      require('./atlas-castles-service'),
      require('./atlas-tablet-engine'),
      require('./atlas-effect-engine'),
      require('./atlas-tree-renderer')
    );
  } else {
    root.PoeAtlasUI = factory(
      root.PoeAtlasDataset,
      root.PoeAtlasTreeEngine,
      root.PoeAtlasStorage,
      root.PoeAtlasCastlesService,
      root.PoeAtlasTabletEngine,
      root.PoeAtlasEffectEngine,
      root.PoeAtlasTreeRenderer
    );
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (
  Dataset,
  TreeEngine,
  Storage,
  CastlesService,
  TabletEngine,
  EffectEngine,
  TreeRenderer
) {
  'use strict';

  function esc(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function createAtlasWorkspace(deps = {}) {
    const dataset = Dataset.buildFullDataset();
    let container = null;
    let initialized = false;
    let state = Storage.loadState(dataset);

    // Normalize legacy 8-tab view keys cleanly into the streamlined 5-tab architecture
    const VIEW_ALIAS = { progression: 'overview', tablets: 'strategy', encounters: 'explorer' };
    if (VIEW_ALIAS[state.activeView]) state.activeView = VIEW_ALIAS[state.activeView];

    let undoHistory = TreeEngine.createUndoHistory(getActivePlanned());
    let selectedNodeId = null;
    let treeUnifiedMode = false;
    let treeSearchQuery = '';
    let showMinimap = true;
    let treeFullscreen = false;
    let showAllProgression = false;
    let explorerSubMode = 'maps'; // 'maps' | 'encounters'
    let mapSearchQuery = '';
    let mapBiomeFilter = 'all';
    let mapCategoryFilter = 'all';
    let selectedMapId = dataset.maps[0]?.id || 'map_vaal_ziggurat';
    let tabletRawInput = '';
    let castleFilterFaction = 'all';
    let selectedCastleIndex = null;
    let castleLiveResult = null;
    let castleStatusMsg = '';
    let optimizerPreview = null;
    let migrationBanner = '';
    let treeCanvasController = null;
    let economyCache = null;

    function isTr() {
      const lang = typeof deps.getLanguage === 'function' ? deps.getLanguage() : 'en';
      return lang === 'tr';
    }

    function t(enText, trText) {
      return isTr() ? (trText || enText) : enText;
    }

    function unlockLabel(key) {
      const rec = dataset.unlockLabels?.[key];
      if (!rec) return key.replace(/_/g, ' ');
      return t(rec.en, rec.tr);
    }

    function getActivePlanned() {
      return state.plannedAtlases.find(p => p.id === state.activePlannedId) || state.plannedAtlases[0];
    }

    function getEditingPlan() {
      return state.editingTarget === 'current' ? state.currentAtlas : getActivePlanned();
    }

    function updatePlannedPlan(nextPlan, { recordUndo = true } = {}) {
      if (!nextPlan) return;
      state.plannedAtlases = state.plannedAtlases.map(p => p.id === nextPlan.id ? nextPlan : p);
      if (recordUndo) {
        if (state.editingTarget !== 'planned') {
          state.editingTarget = 'planned';
          undoHistory.reset(nextPlan);
        } else {
          undoHistory.push(nextPlan);
        }
      }
      saveAll();
    }

    function saveAll(planToWrite = null) {
      if (planToWrite) {
        if (state.editingTarget === 'current') {
          state.currentAtlas = planToWrite;
        } else {
          state.plannedAtlases = state.plannedAtlases.map(p => p.id === planToWrite.id ? planToWrite : p);
        }
      }
      Storage.saveState(state);
      try {
        window.poeCompanion?.saveAtlasState?.(state)?.catch?.(() => {});
      } catch {}
    }

    function getTreeDef(treeId = state.activeTreeId) {
      return dataset.trees.find(tr => tr.id === treeId) || dataset.trees[0];
    }

    function getActiveStrategy() {
      return state.farmStrategies.find(s => s.id === state.activeStrategyId) || state.farmStrategies[0];
    }

    function resolveActiveBuildContext() {
      const basis = state.buildBasis === 'target_build' ? 'target_build' : 'current_gear';
      const activeBuild = typeof deps.getActiveBuildProfile === 'function' ? deps.getActiveBuildProfile() : null;
      const ctx = typeof deps.getBuildContext === 'function'
        ? deps.getBuildContext({ mode: basis, buildName: activeBuild?.name || '' })
        : { mode: 'generic', signature: 'generic' };
      const resolvedCtx = ctx || { mode: basis, buildName: activeBuild?.name || '', slots: {}, keystones: [], signature: `${basis}:empty` };
      return { basis, activeBuild, context: resolvedCtx, signature: resolvedCtx.signature || basis };
    }

    function computePreMapSummary() {
      const strat = getActiveStrategy();
      const latestWs = typeof deps.getLatestWaystoneAnalysis === 'function' ? deps.getLatestWaystoneAnalysis() : null;
      const tablets = (strat?.tabletIds || [])
        .map(id => state.tabletInventory.find(tb => tb.id === id))
        .filter(Boolean);
      const atlasPlan = state.plannedAtlases.find(p => p.id === strat?.atlasPlanId) || getActivePlanned();
      const { context, signature } = resolveActiveBuildContext();
      const parseFn = deps.parseWaystone || (typeof globalThis !== 'undefined' ? globalThis.PoeWaystoneParser?.parseWaystone : null);
      const analyzeFn = deps.analyzeWaystone || (typeof globalThis !== 'undefined' ? globalThis.PoeWaystoneScoring?.analyzeWaystone : null);

      return EffectEngine.evaluatePreMapReadiness({
        dataset,
        atlasPlan,
        progressionState: state.progression,
        biomeId: strat?.biomeId || 'grass',
        waystoneTier: latestWs?.tier || state.progression.highestWaystoneTier || 15,
        waystoneModCount: strat?.waystoneModCount ?? 6,
        tablets,
        economyState: economyCache,
        league: state.league,
        latestWaystoneEntry: latestWs,
        buildContext: context,
        currentBuildSignature: signature,
        parseWaystoneFn: parseFn,
        analyzeWaystoneFn: analyzeFn
      });
    }

    function computeActiveEffectSummary() {
      const strat = getActiveStrategy();
      const waystoneAnalysis = typeof deps.getLatestWaystoneAnalysis === 'function' ? deps.getLatestWaystoneAnalysis() : null;
      const tablets = (strat?.tabletIds || [])
        .map(id => state.tabletInventory.find(tb => tb.id === id))
        .filter(Boolean);
      const atlasPlan = state.plannedAtlases.find(p => p.id === strat?.atlasPlanId) || getActivePlanned();

      return EffectEngine.evaluateStrategyEffects({
        dataset,
        atlasPlan,
        biomeId: strat?.biomeId || 'grass',
        waystoneTier: waystoneAnalysis?.tier || state.progression.highestWaystoneTier || 15,
        waystoneModCount: strat?.waystoneModCount ?? 6,
        waystoneAnalysis: null,
        tablets,
        economyState: economyCache
      });
    }

    async function refreshEconomyCache() {
      try {
        if (window.poeCompanion?.getEconomyState) {
          const eco = await window.poeCompanion.getEconomyState(state.league);
          if (eco && Array.isArray(eco.items)) economyCache = eco;
        }
      } catch {}
    }

    function hideTreeTooltip() {
      const tip = document.getElementById('atlas-float-tooltip');
      if (tip) tip.hidden = true;
    }

    function showTreeTooltip(node, clientX, clientY, hoveredTreeId = null) {
      const tip = document.getElementById('atlas-float-tooltip');
      if (!tip || !node) {
        if (tip) tip.hidden = true;
        return;
      }
      const treeDef = getTreeDef(hoveredTreeId || state.activeTreeId);
      const slice = getEditingPlan()?.trees?.[treeDef.id] || { allocated: [treeDef.startNodeId] };
      const allocated = new Set(slice.allocated || []);
      const isAlloc = allocated.has(node.id);
      const indexed = TreeEngine.indexTree(treeDef);
      const pathRes = !isAlloc ? TreeEngine.findShortestPath(indexed, allocated, node.id, state.progression) : null;

      tip.innerHTML = `
        <div class="atip-head">
          <strong>${esc(t(node.name, node.nameTr || node.name))}</strong>
          <span class="atlas-tag">${esc(t(treeDef.name, treeDef.nameTr))} · ${esc(node.type.toUpperCase())}</span>
        </div>
        ${node.minAreaLevel ? `<div class="atip-sub">${esc(t(`Requires Area Lv ${node.minAreaLevel}+`, `Alan Seviyesi ${node.minAreaLevel}+ gerektirir`))}</div>` : ''}
        <ul class="atip-stats">${(node.stats || []).map(s => `<li>${esc(s)}</li>`).join('') || `<li>${esc(t('Atlas Starting Hub', 'Atlas Başlangıç Merkezi'))}</li>`}</ul>
        <div class="atip-foot ${isAlloc ? 'is-ok' : (pathRes?.reachable ? 'is-ready' : 'is-lock')}">
          ${isAlloc
            ? esc(t('✓ Allocated (Click to inspect / remove)', '✓ Açık (Kaldırmak için seçin)'))
            : (pathRes?.reachable
                ? esc(t(`Click to allocate (+${pathRes.neededCost} pts)`, `Tıklayarak aç (+${pathRes.neededCost} puan)`))
                : esc(`🔒 ${t(pathRes?.blocker?.en || 'Blocked', pathRes?.blocker?.tr || 'Önkoşul kilitli')}`))}
        </div>
      `;
      tip.hidden = false;
      const vw = window.innerWidth || 1280;
      const vh = window.innerHeight || 720;
      const left = Math.min(vw - 320, Math.max(12, clientX + 16));
      const top = Math.min(vh - 190, Math.max(12, clientY + 14));
      tip.style.left = left + 'px';
      tip.style.top = top + 'px';
    }

    function render() {
      if (!container) return;
      hideTreeTooltip();
      const profiles = typeof deps.getProfiles === 'function' ? (deps.getProfiles() || []) : [];
      const activeBuild = typeof deps.getActiveBuildProfile === 'function' ? deps.getActiveBuildProfile() : null;
      const buildBasis = state.buildBasis === 'target_build' ? 'target_build' : 'current_gear';
      const curCoreSpent = TreeEngine.getAllocatedPointCount(getTreeDef('core'), new Set(state.currentAtlas.trees?.core?.allocated || []));
      const planCoreSpent = TreeEngine.getAllocatedPointCount(getTreeDef('core'), new Set(getActivePlanned()?.trees?.core?.allocated || []));
      const preMapSummary = computePreMapSummary();
      const effSummary = preMapSummary.strategySummary || computeActiveEffectSummary();

      const VIEWS = [
        { id: 'overview', en: 'Overview & Progress', tr: 'Genel Bakış' },
        { id: 'tree', en: 'Atlas Passive Tree', tr: 'Atlas Pasif Ağacı' },
        { id: 'strategy', en: 'Strategy & Tablets', tr: 'Strateji & Tablet' },
        { id: 'explorer', en: 'Maps & Mechanics', tr: 'Haritalar & Mekanikler' },
        { id: 'conquerors', en: 'Conquerors Castles', tr: 'Conquerors Kaleleri' }
      ];

      container.innerHTML = `
        <div class="atlas-shell no-i18n" id="atlas-shell">
          <header class="atlas-compact-bar${state.activeView === 'overview' ? ' atmo-hero atmo-hero-atlas' : ''}">
            <div class="atlas-bar-row">
              <div class="atlas-bar-left">
                <label class="atlas-bar-field"><span>${esc(t('League', 'Lig'))}</span><input type="text" id="atlas-league-input" value="${esc(state.league)}" list="trade-leagues"></label>
                <label class="atlas-bar-field"><span>${esc(t('Plan', 'Plan'))}</span>
                  <select id="atlas-active-plan-select">
                    ${state.plannedAtlases.map(p => `<option value="${esc(p.id)}" ${p.id === state.activePlannedId ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}
                  </select>
                </label>
                <span class="atlas-bar-stat">${esc(t('Core', 'Çekirdek'))}: <b>${curCoreSpent}/${state.currentAtlas.poolsEarned?.core ?? 0}</b> <small>(Plan ${planCoreSpent})</small></span>
                <span class="atlas-tag" title="${esc(t(dataset.manifest.upstreamGapNotice.en, dataset.manifest.upstreamGapNotice.tr))}">PoE2 1.0.1</span>
              </div>
              <div class="atlas-bar-right">
                <button type="button" class="secondary compact-btn" id="atlas-open-waystone-btn">${esc(t('Waystone Analyzer ↗', 'Harita Analizi ↗'))}</button>
                <button type="button" class="secondary compact-btn" id="atlas-edit-progress-btn">${esc(t('Calibrate', 'Kalibrasyon'))}</button>
              </div>
            </div>
            <div class="atlas-bar-row is-context">
              <div class="atlas-build-picker">
                <label class="atlas-bar-field"><span>${esc(t('Build', 'Build'))}</span>
                  <select id="atlas-build-profile-select">
                    <option value="">${esc(t('No Active Build', 'Aktif Build Yok'))}</option>
                    ${profiles.map(p => `<option value="${esc(p.name)}" ${p.name === activeBuild?.name ? 'selected' : ''}>${esc(p.name)}${p.ascendancy || p.className ? ` (${esc(p.ascendancy || p.className)})` : ''}</option>`).join('')}
                  </select>
                </label>
                <div class="atlas-seg" role="group" aria-label="${esc(t('Character Evaluation Basis', 'Karakter Değerlendirme Temeli'))}">
                  <button type="button" class="atlas-seg-btn ${buildBasis === 'current_gear' ? 'active' : ''}" data-build-basis="current_gear" title="${esc(t('Evaluates risk using Upgrade Finder Current Equipped Gear only (never assumes guide gear is worn).', 'Riski yalnızca Mevcut Ekipman anlık görüntüsüyle hesaplar (rehber eşyalarını takılı saymaz).'))}">${esc(t('Current Char', 'Mevcut Karakter'))}</button>
                  <button type="button" class="atlas-seg-btn ${buildBasis === 'target_build' ? 'active' : ''}" data-build-basis="target_build" title="${esc(t('Evaluates risk using selected Target Build profile (assumes target defences).', 'Riski seçili Hedef Build profiline göre hesaplar (hedef savunmaları varsayar).'))}">${esc(t('Target Build', 'Hedef Build'))}</button>
                </div>
                <button type="button" class="secondary compact-btn" id="atlas-import-build-btn">${esc(t('Fetch Build from Link', 'Linkten Build Getir'))}</button>
              </div>
            </div>
          </header>

          <nav class="atlas-subnav" role="tablist" aria-label="Atlas Workspaces">
            ${VIEWS.map(v => `
              <button type="button" class="atlas-subtab ${state.activeView === v.id ? 'active' : ''}" data-atlas-view="${v.id}" role="tab" aria-selected="${state.activeView === v.id ? 'true' : 'false'}">
                ${esc(t(v.en, v.tr))}
              </button>
            `).join('')}
          </nav>

          ${migrationBanner ? `<div class="atlas-notice"><span>${esc(migrationBanner)}</span><button type="button" class="secondary compact-btn" id="atlas-dismiss-migration">×</button></div>` : ''}

          <div class="atlas-view-body" id="atlas-view-body">
            ${renderActiveView(effSummary, activeBuild, preMapSummary)}
          </div>
          <div id="atlas-float-tooltip" class="atlas-float-tooltip" hidden></div>
        </div>
      `;

      bindEvents();
      if (state.activeView === 'tree') {
        mountTreeCanvas();
      } else {
        treeCanvasController = null;
      }
      if (state.activeView === 'conquerors') {
        if (castleLiveResult?.ok) drawCastlesCanvas(castleLiveResult);
        else triggerCastlesFetchOnce();
      }
    }

    function renderActiveView(effSummary, activeBuild, preMapSummary) {
      switch (state.activeView) {
        case 'overview': return renderOverview(effSummary, activeBuild, preMapSummary);
        case 'tree': return renderTreeView();
        case 'strategy': return renderStrategyAndTablets(effSummary, activeBuild);
        case 'explorer': return renderExplorerAndEncounters();
        case 'conquerors': return renderConquerorsView();
        default: return renderOverview(effSummary, activeBuild, preMapSummary);
      }
    }

    function riskMeta(riskLevel) {
      const k = String(riskLevel || 'Unknown').toLowerCase();
      if (k === 'deadly') return { cls: 'risk-deadly', en: 'DEADLY RISK', tr: 'ÖLÜMCÜL RİSK' };
      if (k === 'high') return { cls: 'risk-high', en: 'HIGH RISK', tr: 'YÜKSEK RİSK' };
      if (k === 'moderate') return { cls: 'risk-moderate', en: 'MODERATE RISK', tr: 'ORTA RİSK' };
      if (k === 'low') return { cls: 'risk-low', en: 'LOW RISK', tr: 'DÜŞÜK RİSK' };
      return { cls: 'risk-unknown', en: 'UNKNOWN', tr: 'BİLİNMİYOR' };
    }

    function sevLabel(sev) {
      if (sev === 'critical') return { cls: 'sev-critical', txt: t('CRITICAL', 'KRİTİK') };
      if (sev === 'high') return { cls: 'sev-high', txt: t('HIGH', 'YÜKSEK') };
      if (sev === 'moderate') return { cls: 'sev-moderate', txt: t('MODERATE', 'ORTA') };
      return { cls: 'sev-unknown', txt: t('UNKNOWN', 'BİLİNMİYOR') };
    }

    function formatStrategyCost(cost) {
      if (!cost) return esc(t('Unknown', 'Bilinmiyor'));
      if (cost.status === 'no_tablets') return esc(t('No Tablets slotted', 'Tablet takılı değil'));
      if (cost.status === 'verified') {
        return esc(`${cost.valueExalted} ${cost.currency} / ${t('map', 'harita')} · ${t(cost.sourceEn, cost.sourceTr)}`);
      }
      if (cost.status === 'partial_unpriced') {
        return esc(`${cost.valueExalted} ${cost.currency} + ${t('unpriced item(s)', 'fiyatsız parça')} · ${t(cost.sourceEn, cost.sourceTr)}`);
      }
      return esc(`${t('Unknown (not priced)', 'Bilinmiyor (fiyat yok)')} · ${t(cost.sourceEn, cost.sourceTr)}`);
    }

    function renderPreMapCard(preMap) {
      const rMeta = riskMeta(preMap.riskLevel);
      const activeStrat = getActiveStrategy();
      const basisBadge = preMap.buildContext.mode === 'current_gear'
        ? (preMap.buildContext.dataAvailable
            ? t('Basis: Current Character (Equipped)', 'Temel: Mevcut Karakter (Üzerimdeki)')
            : t('Basis: Current Character (Missing/Unknown)', 'Temel: Mevcut Karakter (Veri Eksik / Bilinmiyor)'))
        : (preMap.buildContext.buildName
            ? t(`Basis: Target Build — ${preMap.buildContext.buildName} (Guide target, not assumed equipped)`, `Temel: Hedef Build — ${preMap.buildContext.buildName} (Rehber hedefi, takılı sayılmaz)`)
            : t('Basis: No Target Build Selected (Unknown)', 'Temel: Hedef Build Seçili Değil (Bilinmiyor)'));

      if (preMap.status === 'empty') {
        return `
          <section class="atlas-card atlas-premap-card">
            <div class="atlas-card-head">
              <h3>${esc(t('Before Entering Map', 'Haritaya Girmeden Önce'))}</h3>
              <span class="atlas-risk-badge risk-unknown">${esc(t('NO WAYSTONE', 'WAYSTONE YOK'))}</span>
            </div>
            <div class="atlas-basis-banner ${preMap.buildContext.dataAvailable ? '' : 'is-warn'}">
              <span>${esc(basisBadge)}</span>
              ${preMap.buildContext.mode === 'current_gear' && !preMap.buildContext.dataAvailable
                ? `<button type="button" class="secondary compact-btn" id="atlas-manage-current-gear">${esc(t('Set Current Gear ↗', 'Mevcut Ekipmanı Gir ↗'))}</button>`
                : ''}
            </div>
            <div class="atlas-empty-premap">
              <p>${esc(t('No analyzed Waystone found in history. Analyze a Waystone to check build conflicts, lethal modifiers, and map cost before opening portals.', 'Geçmişte analiz edilmiş Waystone yok. Portalları açmadan önce build çakışmalarını ve ölümcül modları görmek için bir Waystone analiz edin.'))}</p>
              <button type="button" class="primary compact-btn" id="atlas-premap-open-ws">${esc(t('Open Map Analyzer', 'Harita Analizini Aç'))}</button>
            </div>
            <div class="atlas-premap-meta">
              <div class="atlas-kv-row"><span>${esc(t('Active Strategy', 'Aktif Strateji'))}</span><strong>${esc(activeStrat?.name || '—')} · ${esc(t(preMap.strategySummary.slotRule.en, preMap.strategySummary.slotRule.tr))}</strong></div>
              <div class="atlas-kv-row"><span>${esc(t('Known Tablet Cost', 'Bilinen Tablet Maliyeti'))}</span><strong>${formatStrategyCost(preMap.cost)}</strong></div>
            </div>
          </section>
        `;
      }

      const ws = preMap.waystone;
      const provenanceTag = preMap.provenance === 'recalculated_for_build'
        ? `<span class="atlas-tag warn">${esc(t('Build Changed · Recalculated with active data', 'Build Değişti · Eldeki veriyle yeniden hesaplandı'))}</span>`
        : (preMap.provenance === 'stale_needs_reanalysis'
            ? `<span class="atlas-tag danger">${esc(t('Stale Snapshot · Re-analysis Required', 'Eski Sonuç · Yeniden Analiz Gerekli'))}</span>`
            : `<span class="atlas-tag">${esc(t('Last Analyzed Waystone', 'Son analiz edilen Waystone'))}</span>`);

      const warningsHtml = (preMap.warnings || []).slice(0, 5).map(w => {
        const sMeta = sevLabel(w.severity);
        return `
          <div class="atlas-warning-row ${sMeta.cls}">
            <div class="atlas-warning-top">
              <span class="atlas-sev-pill ${sMeta.cls}">${esc(sMeta.txt)}</span>
              <code class="atlas-mod-source">${esc(w.sourceModText)}</code>
            </div>
            <p class="atlas-warning-why">${esc(t(w.whyEn, w.whyTr))}</p>
          </div>
        `;
      }).join('');

      return `
        <section class="atlas-card atlas-premap-card">
          <div class="atlas-card-head">
            <div>
              <h3>${esc(t('Before Entering Map', 'Haritaya Girmeden Önce'))}</h3>
              <div class="atlas-ws-identity">
                <strong>${esc(ws.title)}${ws.subtitle ? ` · ${esc(ws.subtitle)}` : ''}</strong>
                ${provenanceTag}
                ${ws.corrupted ? `<span class="atlas-tag danger">Corrupted</span>` : ''}
                ${ws.revivesRemaining !== null && ws.revivesRemaining !== undefined ? `<span class="atlas-tag">${esc(t(`Revives: ${ws.revivesRemaining}`, `Canlanma: ${ws.revivesRemaining}`))}</span>` : ''}
              </div>
            </div>
            <span class="atlas-risk-badge ${rMeta.cls}">${esc(t(rMeta.en, rMeta.tr))}</span>
          </div>

          <div class="atlas-basis-banner ${preMap.buildContext.dataAvailable ? (preMap.buildContext.isTargetAssumption ? 'is-target' : 'is-ok') : 'is-warn'}">
            <span>${esc(basisBadge)}</span>
            ${preMap.buildContext.mode === 'current_gear' && !preMap.buildContext.dataAvailable
              ? `<button type="button" class="secondary compact-btn" id="atlas-manage-current-gear">${esc(t('Set Current Gear ↗', 'Mevcut Ekipmanı Gir ↗'))}</button>`
              : (preMap.compatibilityScore !== null ? `<span class="atlas-tag ok">${esc(t(`Build Fit: ${preMap.compatibilityScore}/100`, `Build Uyumu: ${preMap.compatibilityScore}/100`))}</span>` : `<span class="atlas-tag warn">${esc(t('Build Fit: Unknown', 'Build Uyumu: Bilinmiyor'))}</span>`)}
          </div>

          ${warningsHtml
            ? `<div class="atlas-warning-list">${warningsHtml}</div>`
            : `<div class="atlas-ok-line">✓ ${esc(t('No critical hazards or build conflicts detected on this Waystone.', 'Bu Waystone için kritik tehlike veya build çakışması tespit edilmedi.'))}</div>`}

          <div class="atlas-premap-meta">
            <div class="atlas-kv-row"><span>${esc(t('Active Strategy', 'Aktif Strateji'))}</span><strong>${esc(activeStrat?.name || '—')} (${esc(`${preMap.strategySummary.activeTabletCount}/${preMap.strategySummary.slotRule.slots}`)} Tablet)</strong></div>
            <div class="atlas-kv-row"><span>${esc(t('Known Tablet Cost', 'Bilinen Tablet Maliyeti'))}</span><strong>${formatStrategyCost(preMap.cost)}</strong></div>
            <div class="atlas-scope-note">${esc(t(preMap.scopeNote.en, preMap.scopeNote.tr))}</div>
          </div>

          <div class="atlas-btn-row">
            <button type="button" class="primary compact-btn" id="atlas-premap-open-ws">${esc(t('Open Map Analyzer', 'Harita Analizini Aç'))}</button>
            <button type="button" class="secondary compact-btn" data-jump-view="strategy">${esc(t('Strategy & Tablets', 'Strateji & Tablet'))}</button>
          </div>
        </section>
      `;
    }

    function renderOverview(effSummary, activeBuild, preMapSummary) {
      const prog = state.progression;
      const completed = new Set(prog.completedIds || []);
      const curCoreSpent = TreeEngine.getAllocatedPointCount(getTreeDef('core'), new Set(state.currentAtlas.trees?.core?.allocated || []));
      const earnedCore = state.currentAtlas.poolsEarned?.core ?? 0;
      const activePlanned = getActivePlanned();
      const planCoreSpent = TreeEngine.getAllocatedPointCount(getTreeDef('core'), new Set(activePlanned?.trees?.core?.allocated || []));
      const planCoreBudget = activePlanned?.poolsEarned?.core ?? 75;
      const allObjectives = TreeEngine.getNextDeterministicObjectives(dataset, prog, state.currentAtlas, activePlanned);
      const featuredGoal = allObjectives[0] || null;
      const nextList = allObjectives.slice(1, 4);
      const cap = TabletEngine.getTabletCraftingCapability(state.currentAtlas, prog);
      const activeStrat = getActiveStrategy();

      const mechPools = dataset.trees.filter(tr => tr.id !== 'core').map(tr => {
        const spent = TreeEngine.getAllocatedPointCount(tr, new Set(state.currentAtlas.trees?.[tr.id]?.allocated || []));
        const earned = state.currentAtlas.poolsEarned?.[tr.id] ?? 0;
        return { tr, spent, earned };
      });

      const goalTreeDef = featuredGoal?.targetTreeId ? getTreeDef(featuredGoal.targetTreeId) : getTreeDef('core');

      return `
        ${!prog.setupCompleted ? `
          <section class="atlas-card atlas-onboarding">
            <div class="atlas-card-head">
              <div>
                <h3>${esc(t('Quick Start: Set Your In-Game Atlas Progress', 'Hızlı Kurulum: Oyun İçi Atlas İlerlemeniz'))}</h3>
                <small class="atlas-muted">${esc(t('Set your starting Waystone tier and Atlas points once.', 'Başlangıç Waystone seviyesini ve Atlas puanınızı bir kez kaydedin.'))}</small>
              </div>
              <button type="button" class="primary compact-btn" id="atlas-ob-save">${esc(t('Save & Start', 'Kaydet ve Başla'))}</button>
            </div>
            <div class="atlas-onboard-form">
              <label>${esc(t('Highest Waystone Tier', 'En Yüksek Waystone Tier'))}
                <input type="number" id="atlas-ob-tier" min="1" max="16" value="${esc(prog.highestWaystoneTier)}">
              </label>
              <label>${esc(t('Core Points Earned (0–75)', 'Kazanılan Çekirdek Puan (0–75)'))}
                <input type="number" id="atlas-ob-core-pts" min="0" max="75" value="${esc(earnedCore)}">
              </label>
              <div class="atlas-onboard-checks">
                <label><input type="checkbox" class="atlas-ob-check" value="prog_gateways" ${completed.has('prog_gateways') ? 'checked' : ''}><span>${esc(t('Eastern / Western Gateways', 'Doğu / Batı Geçitleri'))}</span></label>
                <label><input type="checkbox" class="atlas-ob-check" value="prog_burning_monolith" ${completed.has('prog_burning_monolith') ? 'checked' : ''}><span>Burning Monolith</span></label>
                <label><input type="checkbox" class="atlas-ob-check" value="prog_origin_tower" ${completed.has('prog_origin_tower') ? 'checked' : ''}><span>Origin Tower</span></label>
              </div>
            </div>
          </section>
        ` : ''}

        <div class="atlas-grid-2">
          <div class="atlas-col">
            ${renderPreMapCard(preMapSummary)}

            <section class="atlas-card">
              <div class="atlas-card-head">
                <h3>${esc(t('Endgame Status', 'Endgame Durumu'))}</h3>
                <span class="atlas-tag ok">${esc(`${completed.size}/${dataset.progression.length} ${t('Milestones', 'Aşama')}`)}</span>
              </div>
              <div class="atlas-kpi-grid">
                <button type="button" class="atlas-kpi" data-jump-view="tree">
                  <small>${esc(t('Core Points (Current / Plan)', 'Çekirdek Puan (Mevcut / Plan)'))}</small>
                  <strong>${esc(`${curCoreSpent} / ${earnedCore}`)}</strong>
                  <span>${esc(t(`Planned ${planCoreSpent}/${planCoreBudget} · Max 75`, `Planlanan ${planCoreSpent}/${planCoreBudget} · Sınır 75`))}</span>
                </button>
                <button type="button" class="atlas-kpi" data-jump-view="explorer">
                  <small>${esc(t('Highest Waystone', 'En Yüksek Waystone'))}</small>
                  <strong>Tier ${esc(prog.highestWaystoneTier)}</strong>
                  <span>${esc(prog.highestWaystoneTier >= 15 ? t('Citadel & Monolith Ready', 'Citadel & Monolit Hazır') : t('Goal: Reach T15+', 'Hedef: T15+'))}</span>
                </button>
                <button type="button" class="atlas-kpi" data-jump-view="strategy">
                  <small>${esc(t('Tablet Crafting Cap', 'Tablet Mod Limiti'))}</small>
                  <strong>${esc(cap.canUpgradeToRare ? `${cap.maxRareMods} Mods` : t('Magic (2 Mods)', 'Magic (2 Mod)'))}</strong>
                  <span>${esc(cap.canUpgradeToRare ? t('Rare Upgrade Unlocked', 'Rare Yükseltme Açık') : t('Clear Burning Monolith', 'Burning Monolith Gerekli'))}</span>
                </button>
                <button type="button" class="atlas-kpi" data-jump-view="strategy">
                  <small>${esc(t('Active Strategy', 'Aktif Strateji'))}</small>
                  <strong>${esc(activeStrat?.name || '—')}</strong>
                  <span>${esc(t(effSummary.slotRule.en, effSummary.slotRule.tr))}</span>
                </button>
              </div>

              <h4 class="atlas-subhead">${esc(t('Mechanic Sub-Tree Pools', 'Mekanik Alt Ağaç Puanları'))}</h4>
              <div class="atlas-pool-list">
                ${mechPools.map(({ tr, spent, earned }) => `
                  <button type="button" class="atlas-pool-chip" data-jump-tree="${tr.id}">
                    <span>${esc(t(tr.name, tr.nameTr))}</span>
                    <b>${spent} / ${earned} <small>(/${tr.maxPoints})</small></b>
                  </button>
                `).join('')}
              </div>
            </section>
          </div>

          <div class="atlas-col">
            <section class="atlas-card atlas-goal-featured">
              <div class="atlas-card-head">
                <h3>${esc(t('Next Atlas Goal', 'Sıradaki Atlas Hedefi'))}</h3>
                <button type="button" class="secondary compact-btn" id="atlas-toggle-all-prog">
                  ${showAllProgression ? esc(t('Hide Checklist', 'Listeyi Gizle')) : esc(t(`All Milestones (${dataset.progression.length})`, `Tüm Aşamalar (${dataset.progression.length})`))}
                </button>
              </div>
              ${featuredGoal ? `
                <div class="atlas-goal-card">
                  <div class="atlas-card-head">
                    <strong>${esc(t(featuredGoal.title, featuredGoal.titleTr))}</strong>
                    <span class="atlas-tag ${featuredGoal.priority === 'high' ? 'ok' : ''}">${esc(featuredGoal.priority === 'high' ? t('Priority', 'Öncelikli') : t('Next Step', 'Sıradaki'))}</span>
                  </div>
                  <div class="atlas-goal-block">
                    <small>${esc(t('Unlock / Reward', 'Açılacak Ödül / Kilit'))}</small>
                    <p>${esc(t(featuredGoal.reward || featuredGoal.reason, featuredGoal.rewardTr || featuredGoal.reasonTr))}</p>
                  </div>
                  ${Array.isArray(featuredGoal.prerequisites) && featuredGoal.prerequisites.length ? `
                    <div class="atlas-goal-block">
                      <small>${esc(t('Prerequisites', 'Önkoşul'))}</small>
                      <div class="atlas-prereq-chips">
                        ${featuredGoal.prerequisites.map(pr => `<span class="${pr.met ? 'is-met' : 'is-missing'}">${pr.met ? '✓' : '○'} ${esc(t(pr.en, pr.tr))}</span>`).join('')}
                      </div>
                    </div>
                  ` : ''}
                  ${featuredGoal.warning ? `<div class="atlas-warn-line">⚠ ${esc(t(featuredGoal.warning, featuredGoal.warningTr))}</div>` : ''}
                  <div class="atlas-btn-row">
                    <button type="button" class="primary compact-btn" data-jump-goal-tree="${esc(goalTreeDef.id)}" data-jump-goal-node="${esc(featuredGoal.targetNodeId || goalTreeDef.startNodeId)}">
                      ${esc(t(`Go to ${goalTreeDef.name} →`, `${String(goalTreeDef.nameTr || '').replace(/\s*Ağacı$/i, '')} Ağacına Geç →`))}
                    </button>
                  </div>
                </div>
              ` : `<div class="atlas-ok-line">✓ ${esc(t('All recorded progression milestones are completed.', 'Kayıtlı tüm ilerleme aşamaları tamamlandı.'))}</div>`}

              ${nextList.length ? `
                <h4 class="atlas-subhead">${esc(t('Following Milestones', 'Sonraki Aşamalar'))}</h4>
                <div class="atlas-obj-list">
                  ${nextList.map(obj => `
                    <div class="atlas-obj-item priority-${esc(obj.priority)}">
                      <div>
                        <strong>${esc(t(obj.title, obj.titleTr))}</strong>
                        <p>${esc(t(obj.reason, obj.reasonTr))}</p>
                      </div>
                      <button type="button" class="secondary compact-btn" data-jump-goal-tree="${esc(obj.targetTreeId || 'core')}" data-jump-goal-node="${esc(obj.targetNodeId || '')}">${esc(t('Tree →', 'Ağaca Geç →'))}</button>
                    </div>
                  `).join('')}
                </div>
              ` : ''}
            </section>

            <section class="atlas-card">
              <div class="atlas-card-head">
                <h3>${esc(t('Active Strategy Snapshot', 'Aktif Strateji Özeti'))}</h3>
                <button type="button" class="secondary compact-btn" data-jump-view="strategy">${esc(t('Edit Strategy', 'Düzenle'))}</button>
              </div>
              <div class="atlas-kv-row"><span>${esc(t('Focus & Biome', 'Odak & Biyom'))}</span><strong>${esc(activeStrat?.name || '—')} · ${esc(t(dataset.biomes.find(b => b.id === activeStrat?.biomeId)?.name || activeStrat?.biomeId || '', dataset.biomes.find(b => b.id === activeStrat?.biomeId)?.nameTr || ''))}</strong></div>
              <div class="atlas-kv-row"><span>${esc(t('Area Rarity / Qty', 'Alan Nadirlik / Miktar'))}</span><strong>${esc(effSummary.byScope.area.slice(0, 3).map(e => `${e.label} +${e.total}${e.unit === 'pct' ? '%' : ''}`).join(' · ') || t('Allocate nodes or add tablets', 'Düğüm açın veya tablet ekleyin'))}</strong></div>
            </section>
          </div>
        </div>

        ${showAllProgression ? `
          <section class="atlas-card" style="margin-top:12px;">
            <div class="atlas-card-head">
              <h3>${esc(t('Full PoE 2 1.0 Endgame Milestone Checklist', 'Tam PoE 2 1.0 Endgame Aşama Kontrol Listesi'))}</h3>
              <small class="atlas-muted">${esc(t('Toggle bosses/gateways you have cleared to unlock gated Atlas Passive nodes.', 'Açtığınız geçit ve bossları işaretleyin; bağlı Atlas pasif düğümlerinin kilidi otomatik açılır.'))}</small>
            </div>
            <div class="atlas-prog-grid">
              ${dataset.progression.map(m => {
                const isDone = completed.has(m.id);
                const prereqsOk = (m.prerequisites || []).every(p => completed.has(p));
                return `
                  <div class="atlas-prog-node ${isDone ? 'is-done' : (prereqsOk ? 'is-ready' : 'is-locked')}">
                    <div class="atlas-card-head">
                      <span class="atlas-tag">${esc(t(`Stage ${m.stage}`, `Aşama ${m.stage}`))}</span>
                      <button type="button" class="secondary compact-btn" data-toggle-prog="${esc(m.id)}">${isDone ? esc(t('✓ Done', '✓ Tamam')) : esc(t('Mark Done', 'İşaretle'))}</button>
                    </div>
                    <h4>${esc(t(m.name, m.nameTr))}</h4>
                    <p>${esc(t(m.grants, m.grantsTr))}</p>
                    <div class="atlas-warn-line">⚠ ${esc(t(m.lossRisk, m.lossRiskTr))}</div>
                  </div>
                `;
              }).join('')}
            </div>
          </section>
        ` : ''}
      `;
    }

    function renderTreeView() {
      const treeDef = getTreeDef(state.activeTreeId);
      const indexed = TreeEngine.indexTree(treeDef);
      const editingPlan = getEditingPlan();
      const plannedPlan = getActivePlanned();
      const slice = editingPlan?.trees?.[treeDef.id] || { allocated: [treeDef.startNodeId], choices: {}, order: [] };
      const diff = TreeEngine.diffAtlasPlans(treeDef, state.currentAtlas, plannedPlan);

      const curSpent = TreeEngine.getAllocatedPointCount(treeDef, new Set(state.currentAtlas?.trees?.[treeDef.id]?.allocated || [treeDef.startNodeId]));
      const curEarned = state.currentAtlas?.poolsEarned?.[treeDef.id] ?? 0;
      const planSpent = TreeEngine.getAllocatedPointCount(treeDef, new Set(plannedPlan?.trees?.[treeDef.id]?.allocated || [treeDef.startNodeId]));
      const planBudget = Math.min(treeDef.maxPoints, plannedPlan?.poolsEarned?.[treeDef.id] ?? treeDef.maxPoints);

      const selNode = selectedNodeId ? (indexed.nodesById.get(selectedNodeId) || null) : null;
      const routePreview = selNode
        ? TreeEngine.previewRouteToNode(indexed, plannedPlan, selNode.id, state.progression, { budget: planBudget })
        : null;
      const isAllocatedInEditing = selNode ? (slice.allocated || []).includes(selNode.id) : false;

      const searchFiltered = treeSearchQuery.trim()
        ? treeDef.nodes.filter(n =>
            (n.name + ' ' + (n.nameTr || '') + ' ' + (n.stats || []).join(' ')).toLowerCase().includes(treeSearchQuery.trim().toLowerCase())
          )
        : [];

      return `
        <div class="atlas-tree-workspace ${treeFullscreen ? 'is-fullscreen' : ''}">
          <div class="atlas-tree-toolbar">
            <div class="atlas-tree-tabs">
              <button type="button" class="atlas-tree-pill ${treeUnifiedMode ? 'active' : ''}" id="atlas-tree-all-btn">${esc(t('All Atlas (281)', 'Tüm Atlas (281)'))}</button>
              ${dataset.trees.map(tr => {
                const sCount = TreeEngine.getAllocatedPointCount(tr, new Set(editingPlan?.trees?.[tr.id]?.allocated || []));
                return `<button type="button" class="atlas-tree-pill ${!treeUnifiedMode && tr.id === treeDef.id ? 'active' : ''}" data-select-tree="${tr.id}">${esc(t(tr.name, tr.nameTr))} <small>${sCount}/${tr.maxPoints}</small></button>`;
              }).join('')}
            </div>
            <div class="atlas-tree-controls">
              <div class="atlas-seg">
                <button type="button" class="atlas-seg-btn ${state.editingTarget === 'current' ? 'active' : ''}" data-edit-target="current">${esc(t('Current Atlas', 'Mevcut Atlas'))}</button>
                <button type="button" class="atlas-seg-btn ${state.editingTarget === 'planned' ? 'active' : ''}" data-edit-target="planned">${esc(t('Planned Atlas', 'Planlanan Atlas'))}</button>
              </div>
              <label class="atlas-inline-label">${esc(state.editingTarget === 'current' ? t('Earned', 'Kazanılan') : t('Budget', 'Bütçe'))}
                <input type="number" id="atlas-tree-pool-cap" min="0" max="${treeDef.maxPoints}" value="${editingPlan.poolsEarned?.[treeDef.id] ?? treeDef.maxPoints}">
              </label>
              <label class="atlas-inline-label">${esc(t('Stage', 'Aşama'))}
                <select id="atlas-milestone-select">
                  ${TreeEngine.MILESTONE_THRESHOLDS.map(m => `<option value="${m}" ${String(state.activeMilestone) === String(m) ? 'selected' : ''}>${m === 'complete' ? t('Complete', 'Tamamı') : `${m} ${t('Pts', 'Puan')}`}</option>`).join('')}
                </select>
              </label>
              <button type="button" class="secondary compact-btn" id="atlas-tree-undo" ${undoHistory.canUndo() ? '' : 'disabled'} title="${esc(t('Undo', 'Geri Al'))}">↶</button>
              <button type="button" class="secondary compact-btn" id="atlas-tree-redo" ${undoHistory.canRedo() ? '' : 'disabled'} title="${esc(t('Redo', 'Yinele'))}">↷</button>
              <button type="button" class="secondary compact-btn" id="atlas-tree-export">${esc(t('Export Atlas', 'Planı Dışa Aktar'))}</button>
              <button type="button" class="secondary compact-btn" id="atlas-tree-import-btn">${esc(t('Import Atlas Plan', 'Atlas Planı İçe Aktar'))}</button>
              <button type="button" class="secondary compact-btn" id="atlas-tree-new-plan">${esc(t('+ Plan', '+ Plan'))}</button>
            </div>
          </div>

          <div class="atlas-tree-main">
            <div class="atlas-canvas-stage">
              <div class="atlas-canvas-overlay-top">
                <input type="text" id="atlas-tree-search" value="${esc(treeSearchQuery)}" placeholder="${esc(t('Search node, keystone, or stat…', 'Düğüm, keystone veya stat ara…'))}">
                ${treeSearchQuery.trim() ? `<span class="atlas-tag">${searchFiltered.length} ${esc(t('matches', 'sonuç'))}</span>` : ''}
                <button type="button" class="secondary compact-btn" id="atlas-canvas-fit">${esc(t('Fit', 'Sığdır'))}</button>
                <button type="button" class="secondary compact-btn" id="atlas-canvas-minimap">${esc(showMinimap ? t('Minimap On', 'Harita Açık') : t('Minimap Off', 'Harita Kapalı'))}</button>
                <button type="button" class="secondary compact-btn" id="atlas-canvas-fullscreen">${esc(treeFullscreen ? t('Exit Full', 'Küçült') : t('Fullscreen', 'Tam Ekran'))}</button>
              </div>
              <canvas id="atlas-tree-canvas"></canvas>
              <div class="atlas-canvas-legend">
                <span class="atlas-leg-item"><i class="atlas-leg-line is-alloc" aria-hidden="true"></i>${esc(t('Allocated', 'Alınmış'))}</span>
                <span class="atlas-leg-item"><i class="atlas-leg-line is-plan" aria-hidden="true"></i>${esc(t('Planned', 'Planlanan'))}</span>
                <span class="atlas-leg-item"><i class="atlas-leg-line is-prev" aria-hidden="true"></i>${esc(t('Route Preview', 'Rota Önizleme'))}</span>
                <span>✺ ${esc(t('Keystone', 'Keystone'))}</span>
                <span>◎ ${esc(t('Notable', 'Notable'))}</span>
                <span>🔒 ${esc(t('Locked', 'Kilitli'))}</span>
              </div>
            </div>

            <aside class="atlas-inspector">
              <div class="atlas-budget-strip">
                <div class="atlas-budget-cell"><small>${esc(t('Spent / Earned', 'Harcanan / Kazanılan'))}</small><strong>${curSpent} / ${curEarned}</strong></div>
                <div class="atlas-budget-cell"><small>${esc(t('Planned / Budget', 'Planlanan / Bütçe'))}</small><strong>${planSpent} / ${planBudget}</strong></div>
                <div class="atlas-budget-cell"><small>${esc(t('Tree Cap', 'Üst Sınır'))}</small><strong>${treeDef.maxPoints}</strong></div>
              </div>

              ${selNode ? `
                <div class="atlas-inspector-head">
                  <span class="atlas-tag">${esc(selNode.type.toUpperCase())}</span>
                  <button type="button" class="secondary compact-btn" id="atlas-clear-node-sel">${esc(t('Diff View', 'Fark Görünümü'))}</button>
                </div>
                <h3>${esc(t(selNode.name, selNode.nameTr || selNode.name))}</h3>
                ${selNode.minAreaLevel ? `<div class="atlas-kv-row"><span>${esc(t('Min Area Level', 'Min Alan Seviyesi'))}</span><strong>Lv ${selNode.minAreaLevel}+</strong></div>` : ''}
                <ul class="atlas-stat-list">
                  ${(selNode.stats || []).length ? selNode.stats.map(st => `<li>${esc(st)}</li>`).join('') : `<li class="atlas-muted">${esc(t('Atlas tree origin node.', 'Atlas ağacı başlangıç noktası.'))}</li>`}
                </ul>
                ${Array.isArray(selNode.prerequisites) && selNode.prerequisites.length ? `
                  <div class="atlas-prereq-box">
                    <strong>${esc(t('Unlock Requirements', 'Kilit Açma Koşulları'))}</strong>
                    ${selNode.prerequisites.map(pr => {
                      const done = (state.progression.completedIds || []).includes(pr.id);
                      return `<div class="${done ? 'is-met' : 'is-missing'}">${done ? '✓' : '✕'} ${esc(t(pr.label, pr.labelTr || pr.label))}</div>`;
                    }).join('')}
                  </div>
                ` : ''}
                ${Array.isArray(selNode.choices) && selNode.choices.length && isAllocatedInEditing ? `
                  <div class="atlas-choice-box">
                    <strong>${esc(t('Gateway Specialization', 'Geçit Uzmanlığı'))}</strong>
                    ${selNode.choices.map(c => `<button type="button" class="secondary compact-btn ${slice.choices?.[selNode.id] === c ? 'active' : ''}" data-set-node-choice="${esc(c)}" data-node-id="${esc(selNode.id)}">${esc(c)}</button>`).join('')}
                  </div>
                ` : ''}

                <div class="atlas-route-box">
                  <strong>${esc(t('Planned Atlas Route', 'Planlanan Atlas Rotası'))}</strong>
                  ${routePreview?.alreadyAllocated ? `
                    <div class="is-met">✓ ${esc(t('Already allocated in Planned Atlas.', 'Planlanan Atlas içinde zaten açık.'))}</div>
                    ${selNode.id !== treeDef.startNodeId ? `<button type="button" class="secondary compact-btn" id="atlas-route-remove-plan">${esc(t('Remove from Plan', 'Plandan Kaldır'))}</button>` : ''}
                  ` : routePreview?.canApply ? `
                    <div class="atlas-route-cost">${esc(t(`Required connection points: +${routePreview.neededCost} pts (remaining ${routePreview.remainingAfter})`, `Gereken ek bağlantı puanı: +${routePreview.neededCost} puan (kalan ${routePreview.remainingAfter})`))}</div>
                    <div class="atlas-route-steps">${routePreview.pathNodes.map(pn => `<span>${esc(t(pn.name, pn.nameTr || pn.name))}</span>`).join(' → ')}</div>
                    <button type="button" class="primary" id="atlas-route-apply-plan">${esc(t(`Add Route to Plan (+${routePreview.neededCost} pts)`, `Rotayı Plana Ekle (+${routePreview.neededCost} puan)`))}</button>
                  ` : `
                    <div class="atlas-warn-line">🔒 ${esc(t(routePreview?.blocker?.en || 'Blocked', routePreview?.blocker?.tr || 'Engelli'))}</div>
                    <button type="button" class="primary" id="atlas-route-apply-plan" disabled title="${esc(t(routePreview?.blocker?.en || 'Blocked', routePreview?.blocker?.tr || 'Engelli'))}">${esc(t('Add Route to Plan', 'Rotayı Plana Ekle'))}</button>
                  `}
                </div>

                ${state.editingTarget === 'current' ? `
                  <div class="atlas-inspector-actions">
                    ${isAllocatedInEditing && selNode.id !== treeDef.startNodeId
                      ? `<button type="button" class="secondary compact-btn" id="atlas-node-deallocate">${esc(t('Remove from Current Atlas', 'Mevcut Atlastan Kaldır'))}</button>`
                      : (!isAllocatedInEditing
                          ? `<button type="button" class="secondary compact-btn" id="atlas-node-allocate">${esc(t('Mark Owned in Current Atlas', 'Mevcut Atlasa İşle'))}</button>`
                          : '')}
                  </div>
                ` : ''}
              ` : `
                <div class="atlas-diff-panel">
                  <div class="atlas-inspector-head">
                    <strong>${esc(t('Current vs Planned Diff', 'Mevcut vs Planlanan Farkı'))}</strong>
                    <span class="atlas-tag">${esc(t(`Net Δ ${diff.pointDelta >= 0 ? '+' : ''}${diff.pointDelta} pts`, `Net ${diff.pointDelta >= 0 ? '+' : ''}${diff.pointDelta} puan`))}</span>
                  </div>
                  <p class="atlas-muted">${esc(t('Click any node on the tree to preview a valid route or inspect effects.', 'Geçerli rotayı önizlemek veya etkilerini görmek için ağaçtan bir düğüm seçin.'))}</p>
                  <div class="atlas-diff-lists">
                    <div>
                      <small class="is-met">${esc(t(`+ To Add (${diff.toAdd.length})`, `+ Eklenecek (${diff.toAdd.length})`))}</small>
                      <div class="atlas-diff-chips">
                        ${diff.toAdd.slice(0, 14).map(id => {
                          const dn = indexed.nodesById.get(id);
                          return `<button type="button" class="secondary compact-btn" data-focus-node="${esc(id)}">${esc(dn ? t(dn.name, dn.nameTr || dn.name) : id)}</button>`;
                        }).join('') || `<small class="atlas-muted">${esc(t('No planned additions.', 'Planlanan ekleme yok.'))}</small>`}
                      </div>
                    </div>
                    ${diff.toRemove.length ? `
                      <div>
                        <small class="is-missing">${esc(t(`- To Remove (${diff.toRemove.length})`, `- İade Edilecek (${diff.toRemove.length})`))}</small>
                        <div class="atlas-diff-chips">
                          ${diff.toRemove.slice(0, 10).map(id => {
                            const dn = indexed.nodesById.get(id);
                            return `<button type="button" class="secondary compact-btn" data-focus-node="${esc(id)}">${esc(dn ? t(dn.name, dn.nameTr || dn.name) : id)}</button>`;
                          }).join('')}
                        </div>
                      </div>
                    ` : ''}
                  </div>
                </div>
              `}

              <div class="atlas-diff-summary">
                <button type="button" class="secondary compact-btn" id="atlas-sync-cur-to-plan">${esc(t('Sync Current → Plan', 'Mevcut → Plan Kopyala'))}</button>
              </div>
            </aside>
          </div>
        </div>
      `;
    }

    function renderStrategyAndTablets(effSummary, activeBuild) {
      const strat = getActiveStrategy();
      const slotRule = TabletEngine.getEligibleTabletSlots(strat.waystoneModCount);
      const slottedTablets = (strat.tabletIds || []).map(id => state.tabletInventory.find(tb => tb.id === id)).filter(Boolean);
      const preservePct = effSummary.economics.preserveTabletUseChancePct || 0;

      return `
        <div class="atlas-grid-2">
          <div class="atlas-col">
            <section class="atlas-card">
              <div class="atlas-card-head">
                <h3>${esc(t('Farm Strategy & Map Device', 'Farm Stratejisi & Harita Cihazı'))}</h3>
                <div class="atlas-btn-row">
                  <select id="atlas-strat-select">
                    ${state.farmStrategies.map(s => `<option value="${esc(s.id)}" ${s.id === strat.id ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}
                  </select>
                  <button type="button" class="secondary compact-btn" id="atlas-strat-new">+ ${esc(t('New', 'Yeni'))}</button>
                </div>
              </div>
              <div class="atlas-form-grid">
                <label>${esc(t('Strategy Name', 'Strateji Adı'))}<input type="text" id="atlas-strat-name" value="${esc(strat.name)}"></label>
                <label>${esc(t('Atlas Plan', 'Atlas Planı'))}
                  <select id="atlas-strat-plan">
                    ${state.plannedAtlases.map(p => `<option value="${esc(p.id)}" ${strat.atlasPlanId === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}
                  </select>
                </label>
                <label>${esc(t('Farm Focus', 'Farm Odağı'))}
                  <select id="atlas-strat-focus">
                    ${dataset.farmFocusProfiles.map(fp => `<option value="${esc(fp.id)}" ${strat.focusId === fp.id ? 'selected' : ''}>${esc(t(fp.name, fp.nameTr))}</option>`).join('')}
                  </select>
                </label>
                <label>${esc(t('Target Biome', 'Hedef Biyom'))}
                  <select id="atlas-strat-biome">
                    ${dataset.biomes.map(b => `<option value="${esc(b.id)}" ${strat.biomeId === b.id ? 'selected' : ''}>${esc(t(b.name, b.nameTr))}</option>`).join('')}
                  </select>
                </label>
                <label>${esc(t('Atlas Master', 'Atlas Ustası'))}
                  <select id="atlas-strat-master">
                    ${dataset.masters.map(ms => `<option value="${esc(ms.id)}" ${strat.masterId === ms.id ? 'selected' : ''}>${esc(ms.name)}</option>`).join('')}
                  </select>
                </label>
                <label>${esc(t('Waystone Explicit Mods', 'Waystone Mod Sayısı'))}
                  <input type="number" id="atlas-strat-ws-mods" min="0" max="10" value="${esc(strat.waystoneModCount)}">
                </label>
              </div>
              <div class="atlas-subbox">
                <div class="atlas-card-head">
                  <strong>${esc(t(slotRule.en, slotRule.tr))}</strong>
                  <small>${esc(`${slottedTablets.length}/${slotRule.slots} ${t('slotted', 'dolu')}`)}</small>
                </div>
                <div class="atlas-btn-row">
                  ${[0, 1, 2].map(idx => {
                    const locked = idx >= slotRule.slots;
                    const tb = slottedTablets[idx];
                    return `
                      <div class="atlas-tablet-slot ${locked ? 'is-locked' : (tb ? 'is-filled' : '')}">
                        <strong>Slot ${idx + 1}</strong>
                        <small>${locked ? esc(t('Locked (needs more Waystone mods)', 'Kilitli (daha fazla mod gerekir)')) : esc(tb ? tb.name : t('Empty — slot a tablet below', 'Boş — aşağıdan tablet takın'))}</small>
                        ${tb ? `<button type="button" class="secondary compact-btn" data-unslot-tablet="${esc(tb.id)}">×</button>` : ''}
                      </div>
                    `;
                  }).join('')}
                </div>
              </div>
              <div class="atlas-btn-row">
                <button type="button" class="primary compact-btn" id="atlas-opt-preview-btn">${esc(t('Preview Atlas Optimizer', 'Atlas Optimizasyonu Önizle'))}</button>
                <button type="button" class="secondary compact-btn" id="atlas-strat-send-filter-btn">${esc(t('Suggest Loot Filter Rules', 'Loot Filter Öner'))}</button>
              </div>
            </section>

            <section class="atlas-card">
              <div class="atlas-card-head">
                <h3>${esc(t('Tablet Inventory & Quick Import', 'Tablet Çantası & Hızlı Ekle'))}</h3>
                <span class="atlas-tag">${state.tabletInventory.length}</span>
              </div>
              <textarea id="atlas-tablet-paste" rows="3" spellcheck="false" placeholder="${esc(t('Paste PoE 2 Tablet text (Ctrl+C)…', 'Oyun içi Ctrl+C ile kopyalanan Tablet metnini yapıştırın…'))}">${esc(tabletRawInput)}</textarea>
              <div class="atlas-btn-row">
                <button type="button" class="primary compact-btn" id="atlas-tablet-parse-btn">${esc(t('Parse & Add', 'Ekle'))}</button>
                <button type="button" class="secondary compact-btn" id="atlas-tablet-paste-clip-btn">${esc(t('From Clipboard', 'Panodan'))}</button>
                <button type="button" class="secondary compact-btn" id="atlas-tablet-sample-btn">${esc(t('+ Sample Abyss', '+ Örnek Abyss'))}</button>
              </div>
              <div class="atlas-list-scroll" style="max-height:280px;">
                ${!state.tabletInventory.length ? `<div class="atlas-muted">${esc(t('No tablets saved yet. Add from clipboard or sample above.', 'Henüz tablet eklenmedi.'))}</div>` : ''}
                ${state.tabletInventory.map(tb => {
                  const cost = TabletEngine.evaluateTabletMarketCost(tb, economyCache, { preserveUseChancePct: preservePct });
                  return `
                    <div class="atlas-tablet-card rarity-${esc(tb.rarity)}">
                      <div class="atlas-card-head">
                        <div>
                          <strong>${esc(tb.name)}</strong>
                          <small>${esc(`${tb.baseType} · ${tb.usesRemaining} ${t('uses', 'hak')} · ${tb.explicits.length} mod`)}</small>
                        </div>
                        <div class="atlas-btn-row">
                          <button type="button" class="primary compact-btn" data-tablet-slot="${esc(tb.id)}">${esc(t('+ Slot', '+ Tak'))}</button>
                          <button type="button" class="secondary compact-btn" data-tablet-craft="${esc(tb.id)}">${esc(t('Craft ↗', 'Craft ↗'))}</button>
                          <button type="button" class="secondary compact-btn" data-tablet-del="${esc(tb.id)}">×</button>
                        </div>
                      </div>
                      <div class="atlas-tablet-mods">
                        ${(tb.implicits || []).map(im => `<div class="is-implicit">◆ ${esc(im)}</div>`).join('')}
                        ${(tb.explicits || []).map(ex => `<div>• ${esc(ex.raw)}</div>`).join('')}
                      </div>
                      <div class="atlas-tablet-foot">
                        ${cost.perUseExalted != null ? esc(`${cost.priceExalted} Ex (~${cost.perUseExalted} Ex/${t('map', 'harita')})`) : esc(t('Sync Economy Hub for live tablet cost', 'Canlı maliyet için Economy Hub senkronize edin'))}
                      </div>
                    </div>
                  `;
                }).join('')}
              </div>
            </section>
          </div>

          <div class="atlas-col">
            ${optimizerPreview ? `
              <section class="atlas-card atlas-onboarding">
                <div class="atlas-card-head">
                  <h3>${esc(t('Optimizer Preview', 'Optimizasyon Önizlemesi'))}</h3>
                  <div class="atlas-btn-row">
                    <button type="button" class="primary compact-btn" id="atlas-opt-confirm-btn">${esc(t('Apply to Planned Atlas', 'Planlanan Atlas\'a Uygula'))}</button>
                    <button type="button" class="secondary compact-btn" id="atlas-opt-cancel-btn">${esc(t('Discard', 'Vazgeç'))}</button>
                  </div>
                </div>
                <p>${esc(t(`Suggested nodes (${optimizerPreview.addedNodes.length}):`, `Önerilen düğümler (${optimizerPreview.addedNodes.length}):`))} <strong>${esc(optimizerPreview.addedNodes.join(', ') || t('Already optimal within cap', 'Limit dahilinde zaten optimal'))}</strong></p>
              </section>
            ` : ''}

            <section class="atlas-card">
              <div class="atlas-card-head">
                <h3>${esc(t('Combined Effect Breakdown', 'Birleşik Etki & Maliyet Özeti'))}</h3>
                <span class="atlas-tag">Lv ${effSummary.areaLevel} · ${esc(activeBuild?.name || t('Generic Build', 'Genel Build'))}</span>
              </div>
              <div class="atlas-kv-row"><span>${esc(t('Tablet Material Cost / Map', 'Harita Başı Tablet Maliyeti'))}</span><strong>${!effSummary.activeTabletCount ? esc(t('0 Ex (no tablets slotted)', '0 Ex (tablet takılı değil)')) : (effSummary.economics.knownCostPerRunExalted != null ? `${effSummary.economics.knownCostPerRunExalted} Ex` : esc(t('Unpriced (Sync Economy Hub)', 'Fiyatsız (Economy Hub gerekli)')))}</strong></div>
              <div class="atlas-kv-row"><span>${esc(t('Tablet Modifier Scaling', 'Tablet Etki Çarpanı'))}</span><strong>×${effSummary.tabletModMultiplier.toFixed(2)}</strong></div>
              <div class="atlas-kv-row"><span>${esc(t('Profit / Hour', 'Saatlik Kâr'))}</span><span class="atlas-muted">${esc(t('Unverified (drop odds private)', 'Doğrulanmadı (drop oranları gizli)'))}</span></div>

              <h4 class="atlas-subhead">${esc(t('Area & Biome Modifiers', 'Alan & Biyom Etkileri'))}</h4>
              <div class="atlas-effect-list">
                ${effSummary.byScope.area.length ? effSummary.byScope.area.map(e => `
                  <div class="atlas-effect-row"><span><strong>${esc(e.label)}</strong></span><b>+${e.total}${e.unit === 'pct' ? '%' : ''}</b></div>
                `).join('') : `<small class="atlas-muted">${esc(t('Allocate Atlas nodes or slot a Tablet to see area totals.', 'Alan etkilerini görmek için düğüm açın veya Tablet takın.'))}</small>`}
              </div>

              <h4 class="atlas-subhead">${esc(t('Map Boss-Only Modifiers', 'Yalnızca Harita Bossu Etkileri'))}</h4>
              <div class="atlas-effect-list">
                ${effSummary.byScope.bossOnly.length ? effSummary.byScope.bossOnly.map(e => `
                  <div class="atlas-effect-row"><span><strong>${esc(e.label)}</strong></span><b>+${e.total}${e.unit === 'pct' ? '%' : ''}</b></div>
                `).join('') : `<small class="atlas-muted">${esc(t('None active.', 'Aktif yok.'))}</small>`}
              </div>

              <h4 class="atlas-subhead">${esc(t('Mechanic Bonuses', 'Mekanik Bonusları'))}</h4>
              <div class="atlas-effect-list">
                ${effSummary.byScope.mechanics.length ? effSummary.byScope.mechanics.map(e => `
                  <div class="atlas-effect-row"><span><strong>${esc(e.label)}</strong></span><b>+${e.total}${e.unit === 'pct' ? '%' : ''}</b></div>
                `).join('') : `<small class="atlas-muted">${esc(t('None active.', 'Aktif yok.'))}</small>`}
              </div>

              ${effSummary.blockedConditions.length ? `
                <h4 class="atlas-subhead">${esc(t('Inactive Due to Conditions', 'Koşul Nedeniyle Pasif'))}</h4>
                ${effSummary.blockedConditions.map(bc => `<div class="atlas-warn-line">• ${esc(bc.source)}: ${esc(bc.reason)}</div>`).join('')}
              ` : ''}
            </section>
          </div>
        </div>
      `;
    }

    function renderExplorerAndEncounters() {
      const filtered = dataset.maps.filter(m => {
        if (mapBiomeFilter !== 'all' && !m.biomes.includes(mapBiomeFilter)) return false;
        if (mapCategoryFilter !== 'all' && m.category !== mapCategoryFilter) return false;
        if (mapSearchQuery.trim()) {
          const hay = (m.name + ' ' + m.nameTr + ' ' + (m.boss?.name || '') + ' ' + m.mechanics.join(' ')).toLowerCase();
          if (!hay.includes(mapSearchQuery.trim().toLowerCase())) return false;
        }
        return true;
      });
      const selMap = dataset.maps.find(m => m.id === selectedMapId) || filtered[0] || dataset.maps[0];
      const favSet = new Set(state.mapUserData.favorites || []);
      const userNote = state.mapUserData.notes?.[selMap?.id] || '';
      const clearTime = state.mapUserData.clearTimesSec?.[selMap?.id] || '';

      return `
        <div class="atlas-explorer-bar">
          <div class="atlas-seg">
            <button type="button" class="atlas-seg-btn ${explorerSubMode === 'maps' ? 'active' : ''}" data-explorer-mode="maps">${esc(t('Maps & Biomes', 'Haritalar & Biyomlar'))}</button>
            <button type="button" class="atlas-seg-btn ${explorerSubMode === 'encounters' ? 'active' : ''}" data-explorer-mode="encounters">${esc(t('Mechanics Reference (15)', 'Mekanik Rehberi (15)'))}</button>
          </div>
        </div>

        ${explorerSubMode === 'encounters' ? `
          <div class="atlas-enc-grid" style="margin-top:10px;">
            ${dataset.encounters.map(enc => `
              <article class="atlas-card">
                <div class="atlas-card-head">
                  <h4>${esc(t(enc.name, enc.nameTr))}</h4>
                  <span class="atlas-tag ok">${esc(enc.tabletBase || t('Core', 'Çekirdek'))}</span>
                </div>
                <p>${esc(t(enc.summary, enc.summaryTr))}</p>
                ${(enc.economyKeys || []).length ? `<div class="atlas-chips">${enc.economyKeys.map(k => `<span class="atlas-tag">${esc(k)}</span>`).join('')}</div>` : ''}
              </article>
            `).join('')}
          </div>
        ` : `
          <div class="atlas-explorer-grid" style="margin-top:10px;">
            <aside class="atlas-card atlas-explorer-list-pane">
              <div class="atlas-filter-bar">
                <input type="text" id="atlas-map-search" value="${esc(mapSearchQuery)}" placeholder="${esc(t('Search maps, citadels, bosses…', 'Harita, hisar veya boss ara…'))}">
                <select id="atlas-map-biome">
                  <option value="all">${esc(t('All Biomes (12)', 'Tüm Biyomlar (12)'))}</option>
                  ${dataset.biomes.map(b => `<option value="${b.id}" ${mapBiomeFilter === b.id ? 'selected' : ''}>${esc(t(b.name, b.nameTr))}</option>`).join('')}
                </select>
                <select id="atlas-map-category">
                  <option value="all">${esc(t('All Types', 'Tüm Türler'))}</option>
                  <option value="citadel" ${mapCategoryFilter === 'citadel' ? 'selected' : ''}>Citadel</option>
                  <option value="pinnacle" ${mapCategoryFilter === 'pinnacle' ? 'selected' : ''}>Pinnacle</option>
                  <option value="gateway" ${mapCategoryFilter === 'gateway' ? 'selected' : ''}>Gateway</option>
                  <option value="fortress" ${mapCategoryFilter === 'fortress' ? 'selected' : ''}>Fortress</option>
                  <option value="tower" ${mapCategoryFilter === 'tower' ? 'selected' : ''}>Precursor Tower</option>
                  <option value="unique" ${mapCategoryFilter === 'unique' ? 'selected' : ''}>Mechanic Pinnacle</option>
                </select>
              </div>
              <div class="atlas-list-scroll">
                ${filtered.map(m => `
                  <button type="button" class="atlas-map-row ${selMap?.id === m.id ? 'active' : ''}" data-select-map="${m.id}">
                    <div>
                      <strong>${favSet.has(m.id) ? '★ ' : ''}${esc(t(m.name, m.nameTr))}</strong>
                      <small>${esc(`Min T${m.minTier} · ${m.biomes.map(bId => { const b = dataset.biomes.find(x => x.id === bId); return b ? t(b.name, b.nameTr) : bId; }).join(', ')}`)}</small>
                    </div>
                  </button>
                `).join('')}
              </div>
            </aside>

            <section class="atlas-card atlas-explorer-detail">
              ${selMap ? `
                <div class="atlas-card-head">
                  <div>
                    <h3>${esc(t(selMap.name, selMap.nameTr))}</h3>
                    <small>${esc(`${selMap.category.toUpperCase()} · Min Tier ${selMap.minTier}`)}</small>
                  </div>
                  <div class="atlas-btn-row">
                    <button type="button" class="secondary compact-btn" id="atlas-map-fav-btn">${favSet.has(selMap.id) ? esc(t('★ Favorited', '★ Favori')) : esc(t('☆ Favorite', '☆ Favorile'))}</button>
                    <button type="button" class="primary compact-btn" id="atlas-map-use-in-strategy">${esc(t('Use in Strategy', 'Stratejide Kullan'))}</button>
                  </div>
                </div>
                <p>${esc(t(selMap.layoutNote, selMap.layoutNoteTr))}</p>
                <div class="atlas-detail-split">
                  <div class="atlas-subbox">
                    <strong>${esc(t('Boss & Danger', 'Boss & Tehlikeler'))}</strong>
                    <div>${esc(t(selMap.boss?.name || '—', selMap.boss?.nameTr || selMap.boss?.name || '—'))}</div>
                    <small>${esc((selMap.boss?.dangerousMechanics || []).join(' · '))}</small>
                    ${selMap.failWarning ? `<div class="atlas-warn-line">⚠ ${esc(t(selMap.failWarning, selMap.failWarningTr))}</div>` : ''}
                  </div>
                  <div class="atlas-subbox">
                    <strong>${esc(t('Biomes & Unlocks', 'Biyomlar & Açılan İçerik'))}</strong>
                    <div class="atlas-chips">${selMap.biomes.map(bId => { const b = dataset.biomes.find(x => x.id === bId); return `<span class="atlas-tag">${esc(b ? t(b.name, b.nameTr) : bId)}</span>`; }).join('')}</div>
                    <div class="atlas-chips" style="margin-top:4px;">${(selMap.unlocks || []).map(u => `<span class="atlas-tag ok">${esc(unlockLabel(u))}</span>`).join('')}</div>
                  </div>
                </div>
                <div class="atlas-user-notes">
                  <label>${esc(t('Clear Time (sec)', 'Süre (sn)'))}
                    <input type="number" id="atlas-map-clear-time" min="0" value="${esc(clearTime)}" placeholder="140">
                  </label>
                  <label>${esc(t('Personal Map Note', 'Kişisel Harita Notu'))}
                    <input type="text" id="atlas-map-note" value="${esc(userNote)}" placeholder="${esc(t('Layout or boss notes…', 'Düzen veya boss notu…'))}">
                  </label>
                </div>
              ` : ''}
            </section>
          </div>
        `}
      `;
    }

    function renderConquerorsView() {
      const snaps = state.castleSnapshotsByLeague?.[state.league] || [];
      const latestSnap = snaps[snaps.length - 1] || null;
      const prevSnap = snaps.length >= 2 ? snaps[snaps.length - 2] : null;
      const snapDiff = prevSnap && latestSnap ? CastlesService.compareCastleSnapshots(prevSnap, latestSnap) : null;
      const live = castleLiveResult?.ok ? castleLiveResult : null;
      const factions = live?.factions || latestSnap?.factions || {};
      const selectedCastle = live?.castles?.find(c => c.index === selectedCastleIndex) || null;

      return `
        <div class="atlas-grid-2">
          <section class="atlas-card">
            <div class="atlas-card-head">
              <div>
                <h3>${esc(t('Conquerors Live Castles Map', 'Conquerors Canlı Kale Haritası'))}</h3>
                <small>${esc(t('Click any castle node on the graph to inspect owner, strength & neighbors.', 'Detayları görmek için ağ haritasındaki herhangi bir kaleye tıklayın.'))}</small>
              </div>
              <div class="atlas-btn-row">
                <select id="atlas-castle-faction-filter">
                  <option value="all">${esc(t('All Factions', 'Tüm Fraksiyonlar'))}</option>
                  <option value="Ezomyte" ${castleFilterFaction === 'Ezomyte' ? 'selected' : ''}>Ezomyte</option>
                  <option value="Maraketh" ${castleFilterFaction === 'Maraketh' ? 'selected' : ''}>Maraketh</option>
                  <option value="Karui" ${castleFilterFaction === 'Karui' ? 'selected' : ''}>Karui</option>
                </select>
                <button type="button" class="primary compact-btn" id="atlas-fetch-castles-btn">${esc(t('Fetch Live Castles', 'Canlı Kaleleri Çek'))}</button>
              </div>
            </div>
            ${castleStatusMsg ? `<div class="atlas-muted"><small>${esc(castleStatusMsg)}</small></div>` : ''}
            <canvas id="atlas-castles-canvas" width="560" height="340" class="atlas-castles-canvas"></canvas>
            <div class="atlas-kpi-grid" style="grid-template-columns:repeat(4,minmax(0,1fr));">
              <div class="atlas-kpi"><strong>${esc(String(live?.totalCastles ?? latestSnap?.totalCastles ?? '—'))}</strong><small>${esc(t('Castles', 'Kale'))}</small></div>
              <div class="atlas-kpi"><strong>${esc(String(live?.totalCommanders ?? latestSnap?.totalCommanders ?? '—'))}</strong><small>${esc(t('Commanders', 'Komutan'))}</small></div>
              <div class="atlas-kpi"><strong>${esc(String(live?.totalStrength ?? latestSnap?.totalStrength ?? '—'))}</strong><small>${esc(t('Strength', 'Toplam Güç'))}</small></div>
              <div class="atlas-kpi"><strong>${esc(String(live?.chokeIndices?.length ?? latestSnap?.chokeIndices?.length ?? '—'))}</strong><small>${esc(t('Chokes', 'Geçit'))}</small></div>
            </div>
          </section>

          <div class="atlas-col">
            <section class="atlas-card">
              <div class="atlas-card-head">
                <h3>${esc(t('Faction Balance', 'Fraksiyon Dağılımı'))}</h3>
                <span class="atlas-tag">${snaps.length} ${esc(t('snapshots', 'kayıt'))}</span>
              </div>
              <div class="atlas-faction-cards">
                ${['Ezomyte', 'Maraketh', 'Karui'].map(fName => {
                  const fVal = factions[fName];
                  if (!fVal) return '';
                  return `
                    <div class="atlas-faction-card faction-${fName.toLowerCase()}">
                      <strong>${esc(fName)}</strong>
                      <div><b>${fVal.count}</b> <small>${esc(t('castles', 'kale'))}</small></div>
                      <small>${esc(`${fVal.commanders} Cmd · Str ${(Math.round((Number(fVal.strength) || 0) * 100) / 100)}`)}</small>
                    </div>
                  `;
                }).join('') || `<small class="atlas-muted">${esc(t('Click "Fetch Live Castles" to load current league data.', 'Canlı veriyi yüklemek için "Canlı Kaleleri Çek" butonuna basın.'))}</small>`}
              </div>
              ${selectedCastle ? `
                <div class="atlas-subbox" style="margin-top:6px;">
                  <strong>${esc(t(`Selected Castle #${selectedCastle.index} (${selectedCastle.faction})`, `Seçili Kale #${selectedCastle.index} (${selectedCastle.faction})`))}</strong>
                  <small>${esc(`${t('Owner', 'Sahip')}: ${selectedCastle.account || '—'} · ${t('Commanders', 'Komutan')}: ${selectedCastle.commanders} · ${t('Strength', 'Güç')}: ${Math.round(selectedCastle.relative_strength * 100) / 100}`)}</small>
                  <small>${esc(`${t('Adjacent Castles', 'Komşular')}: ${(selectedCastle.adjacent_castle_indices || []).join(', ')}`)}</small>
                </div>
              ` : ''}
              ${snapDiff ? `
                <div class="atlas-subbox" style="margin-top:6px;">
                  <strong>${esc(t('Snapshot Change', 'Son Kayıt Değişimi'))}</strong>
                  <div>${esc(t(`Owner flips: ${snapDiff.ownerChanges.length} · Strength Δ: ${snapDiff.strengthDelta >= 0 ? '+' : ''}${Math.round(snapDiff.strengthDelta * 100) / 100} · Commanders Δ: ${snapDiff.commanderDelta}`, `El değiştiren: ${snapDiff.ownerChanges.length} · Güç Δ: ${Math.round(snapDiff.strengthDelta * 100) / 100} · Komutan Δ: ${snapDiff.commanderDelta}`))}</div>
                </div>
              ` : ''}
            </section>

            <section class="atlas-card">
              <div class="atlas-card-head">
                <h3>${esc(t('Commander Timers', 'Komutan Görev Sayaçları'))}</h3>
                <button type="button" class="secondary compact-btn" id="atlas-add-cmd-timer">+ ${esc(t('Add', 'Ekle'))}</button>
              </div>
              <div class="atlas-inline-form">
                <input type="text" id="atlas-cmd-name" placeholder="${esc(t('Commander / Castle Note', 'Komutan / Kale Notu'))}">
                <input type="number" id="atlas-cmd-mins" min="1" max="1440" value="30" style="width:76px;">
              </div>
              <div class="atlas-list-scroll" style="max-height:130px;">
                ${(state.commanderTimers || []).map((tm, idx) => {
                  const leftMs = Math.max(0, Number(tm.endsAt) - Date.now());
                  const minsLeft = Math.ceil(leftMs / 60000);
                  return `
                    <div class="atlas-kv-row">
                      <span><strong>${esc(tm.label)}</strong></span>
                      <span>${leftMs > 0 ? `${minsLeft}m` : esc(t('Ready!', 'Hazır!'))} <button type="button" class="secondary compact-btn" data-del-timer="${idx}">×</button></span>
                    </div>
                  `;
                }).join('')}
              </div>
            </section>
          </div>
        </div>
      `;
    }

    function drawCastlesCanvas(live) {
      const canvas = container?.querySelector('#atlas-castles-canvas');
      if (!canvas || !live?.castles?.length) return;
      const ctx = canvas.getContext('2d');
      const w = canvas.width;
      const h = canvas.height;
      ctx.fillStyle = '#0B0D0F';
      ctx.fillRect(0, 0, w, h);

      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (const c of live.castles) {
        if (c.block_x < minX) minX = c.block_x;
        if (c.block_x > maxX) maxX = c.block_x;
        if (c.block_y < minY) minY = c.block_y;
        if (c.block_y > maxY) maxY = c.block_y;
      }
      const pad = 28;
      const spanX = Math.max(1, maxX - minX);
      const spanY = Math.max(1, maxY - minY);
      const mapX = x => pad + ((x - minX) / spanX) * (w - pad * 2);
      const mapY = y => pad + ((y - minY) / spanY) * (h - pad * 2);
      const byIndex = new Map(live.castles.map(c => [c.index, c]));
      const chokeSet = new Set(live.chokeIndices || []);

      ctx.strokeStyle = 'rgba(65, 74, 82, 0.72)';
      ctx.lineWidth = 1;
      for (const [a, b] of (live.edges || [])) {
        const ca = byIndex.get(a);
        const cb = byIndex.get(b);
        if (!ca || !cb) continue;
        ctx.beginPath();
        ctx.moveTo(mapX(ca.block_x), mapY(ca.block_y));
        ctx.lineTo(mapX(cb.block_x), mapY(cb.block_y));
        ctx.stroke();
      }

      const factionColors = { Ezomyte: '#A6C0D0', Maraketh: '#D4B66D', Karui: '#E0A7A2' };
      canvas._castleScreenCoords = [];
      for (const c of live.castles) {
        if (castleFilterFaction !== 'all' && c.faction !== castleFilterFaction) continue;
        const sx = mapX(c.block_x);
        const sy = mapY(c.block_y);
        canvas._castleScreenCoords.push({ index: c.index, sx, sy });
        const isSel = c.index === selectedCastleIndex;
        const r = isSel ? 9 : (chokeSet.has(c.index) ? 7 : 5);
        ctx.beginPath();
        ctx.arc(sx, sy, r, 0, Math.PI * 2);
        ctx.fillStyle = factionColors[c.faction] || '#A2ADB6';
        ctx.fill();
        if (isSel || chokeSet.has(c.index)) {
          ctx.lineWidth = isSel ? 2.5 : 1.6;
          ctx.strokeStyle = isSel ? '#A6C69E' : '#EDF0F2';
          ctx.stroke();
        }
      }
    }

    function mountTreeCanvas() {
      const canvas = container?.querySelector('#atlas-tree-canvas');
      if (!canvas) return;
      const editingPlan = getEditingPlan();
      const plannedPlan = getActivePlanned();
      const allocatedByTree = new Map();
      const plannedByTree = new Map();
      const blockedByTree = new Map();
      const diffByTree = new Map();

      for (const tr of dataset.trees) {
        // Allocated nodes ALWAYS reflect true in-game Current Atlas (solid green)
        const curSl = state.currentAtlas?.trees?.[tr.id] || { allocated: [tr.startNodeId], order: [] };
        const curShown = new Set(curSl.allocated || [tr.startNodeId]);
        curShown.add(tr.startNodeId);
        allocatedByTree.set(tr.id, curShown);

        // Planned nodes reflect Planned Atlas separately (dashed sapphire when not yet allocated)
        const planSl = plannedPlan?.trees?.[tr.id] || { allocated: [tr.startNodeId], order: [] };
        const planShown = (state.editingTarget === 'planned' && state.activeMilestone !== 'complete')
          ? TreeEngine.getMilestoneSnapshot(tr, planSl, state.activeMilestone)
          : new Set(planSl.allocated || [tr.startNodeId]);
        planShown.add(tr.startNodeId);
        plannedByTree.set(tr.id, planShown);

        const editSl = editingPlan?.trees?.[tr.id] || { allocated: [tr.startNodeId], order: [] };
        const editShown = state.activeMilestone === 'complete'
          ? new Set(editSl.allocated || [tr.startNodeId])
          : TreeEngine.getMilestoneSnapshot(tr, editSl, state.activeMilestone);
        const idxT = TreeEngine.indexTree(tr);
        const bMap = new Map();
        for (const n of tr.nodes) {
          if (editShown.has(n.id)) continue;
          const res = TreeEngine.checkNodePrerequisites(n, state.progression, editShown, idxT);
          if (!res.ok) bMap.set(n.id, res.reasons[0]);
        }
        blockedByTree.set(tr.id, bMap);
        const d = TreeEngine.diffAtlasPlans(tr, state.currentAtlas, plannedPlan);
        diffByTree.set(tr.id, { toAdd: new Set(d.toAdd), toRemove: new Set(d.toRemove) });
      }

      const activeTreeDef = getTreeDef(state.activeTreeId);
      const plannedAlloc = new Set(plannedPlan?.trees?.[activeTreeDef.id]?.allocated || [activeTreeDef.startNodeId]);
      const planBudget = Math.min(activeTreeDef.maxPoints, plannedPlan?.poolsEarned?.[activeTreeDef.id] ?? activeTreeDef.maxPoints);
      const routePreview = selectedNodeId
        ? TreeEngine.previewRouteToNode(activeTreeDef, plannedPlan, selectedNodeId, state.progression, { budget: planBudget })
        : null;
      const preview = routePreview?.canApply ? routePreview.pathIds : [];
      const searchSrc = treeUnifiedMode ? dataset.trees.flatMap(tr => tr.nodes) : activeTreeDef.nodes;
      const matches = treeSearchQuery.trim()
        ? searchSrc.filter(n => (n.name + ' ' + (n.nameTr || '') + ' ' + (n.stats || []).join(' ')).toLowerCase().includes(treeSearchQuery.trim().toLowerCase())).map(n => n.id)
        : [];

      treeCanvasController = TreeRenderer.createAtlasTreeCanvas(canvas, {
        getNodeLabel: n => t(n.name, n.nameTr || n.name),
        getTreeLabel: tr => t(tr.name, tr.nameTr || tr.name),
        onNeedIcons: paths => window.poeCompanion?.resolvePassiveIcons?.(paths),
        onHoverNode: (node, cx, cy, hoveredTId) => showTreeTooltip(node, cx, cy, hoveredTId),
        onClickNode: (node, clickedTreeId) => {
          hideTreeTooltip();
          if (clickedTreeId && clickedTreeId !== state.activeTreeId) {
            state.activeTreeId = clickedTreeId;
          }
          selectedNodeId = node.id;
          saveAll();
          render();
          treeCanvasController?.focusNode?.(node.id);
        },
        onClearSelection: () => {
          hideTreeTooltip();
          selectedNodeId = null;
          render();
        }
      });

      treeCanvasController.resize();
      treeCanvasController.setData({
        trees: dataset.trees,
        activeTreeId: state.activeTreeId,
        unifiedView: treeUnifiedMode,
        allocatedByTree,
        plannedByTree,
        blockedByTree,
        diffByTree,
        selectedId: selectedNodeId,
        previewPathIds: preview,
        searchMatches: matches,
        showMinimap
      });
    }

    function bindEvents() {
      if (!container) return;

      container.querySelectorAll('[data-atlas-view]').forEach(btn => {
        btn.addEventListener('click', () => {
          state.activeView = btn.dataset.atlasView;
          saveAll();
          render();
        });
      });

      container.querySelectorAll('[data-jump-view]').forEach(btn => {
        btn.addEventListener('click', () => {
          state.activeView = btn.dataset.jumpView;
          saveAll();
          render();
        });
      });

      container.querySelectorAll('[data-jump-tree]').forEach(btn => {
        btn.addEventListener('click', () => {
          state.activeTreeId = btn.dataset.jumpTree;
          state.activeView = 'tree';
          saveAll();
          render();
        });
      });

      container.querySelectorAll('[data-jump-goal-tree]').forEach(btn => {
        btn.addEventListener('click', () => {
          treeUnifiedMode = false;
          state.activeTreeId = btn.dataset.jumpGoalTree || 'core';
          const targetNid = btn.dataset.jumpGoalNode;
          selectedNodeId = targetNid || null;
          state.activeView = 'tree';
          saveAll();
          render();
          if (targetNid) treeCanvasController?.focusNode?.(targetNid);
        });
      });

      container.querySelector('#atlas-build-profile-select')?.addEventListener('change', e => {
        deps.selectBuildProfile?.(e.target.value);
        render();
      });

      container.querySelectorAll('[data-build-basis]').forEach(btn => {
        btn.addEventListener('click', () => {
          state.buildBasis = btn.dataset.buildBasis === 'target_build' ? 'target_build' : 'current_gear';
          saveAll();
          render();
        });
      });

      container.querySelector('#atlas-import-build-btn')?.addEventListener('click', () => {
        deps.openBuildImport?.();
      });

      container.querySelector('#atlas-manage-current-gear')?.addEventListener('click', () => {
        deps.openUpgradeCurrentGear?.();
      });

      container.querySelector('#atlas-premap-open-ws')?.addEventListener('click', () => {
        const latestWs = typeof deps.getLatestWaystoneAnalysis === 'function' ? deps.getLatestWaystoneAnalysis() : null;
        if (typeof deps.openWaystoneInAnalyzer === 'function') {
          deps.openWaystoneInAnalyzer(latestWs?.rawText || '');
        } else {
          deps.navigateToPage?.('map');
        }
      });

      container.querySelector('#atlas-dismiss-migration')?.addEventListener('click', () => { migrationBanner = ''; render(); });
      container.querySelector('#atlas-league-input')?.addEventListener('change', e => {
        state.league = String(e.target.value || '').trim() || 'Conquerors of Wraeclast';
        saveAll();
        refreshEconomyCache().then(render);
      });
      container.querySelector('#atlas-active-plan-select')?.addEventListener('change', e => {
        state.activePlannedId = e.target.value;
        undoHistory.reset(getEditingPlan());
        saveAll();
        render();
      });
      container.querySelector('#atlas-open-waystone-btn')?.addEventListener('click', () => {
        const latestWs = typeof deps.getLatestWaystoneAnalysis === 'function' ? deps.getLatestWaystoneAnalysis() : null;
        if (typeof deps.openWaystoneInAnalyzer === 'function') deps.openWaystoneInAnalyzer(latestWs?.rawText || '');
        else deps.navigateToPage?.('map');
      });
      container.querySelector('#atlas-edit-progress-btn')?.addEventListener('click', () => {
        state.progression.setupCompleted = false;
        state.activeView = 'overview';
        saveAll();
        render();
      });
      container.querySelector('#atlas-toggle-all-prog')?.addEventListener('click', () => {
        showAllProgression = !showAllProgression;
        render();
      });

      container.querySelector('#atlas-ob-save')?.addEventListener('click', () => {
        const tier = Math.max(1, Math.min(16, Number(container.querySelector('#atlas-ob-tier')?.value) || 1));
        const corePts = Math.max(0, Math.min(75, Number(container.querySelector('#atlas-ob-core-pts')?.value) || 0));
        const checked = Array.from(container.querySelectorAll('.atlas-ob-check:checked')).map(c => c.value);
        state.progression.highestWaystoneTier = tier;
        state.progression.completedIds = Array.from(new Set(['prog_ziggurat', ...checked]));
        state.progression.setupCompleted = true;
        state.currentAtlas.poolsEarned = { ...(state.currentAtlas.poolsEarned || {}), core: corePts };
        saveAll();
        render();
      });

      // Tree controls
      container.querySelector('#atlas-tree-all-btn')?.addEventListener('click', () => {
        treeUnifiedMode = true;
        render();
      });
      container.querySelectorAll('[data-select-tree]').forEach(btn => {
        btn.addEventListener('click', () => {
          treeUnifiedMode = false;
          state.activeTreeId = btn.dataset.selectTree;
          selectedNodeId = null;
          saveAll();
          render();
        });
      });
      container.querySelectorAll('[data-edit-target]').forEach(btn => {
        btn.addEventListener('click', () => {
          state.editingTarget = btn.dataset.editTarget;
          undoHistory.reset(getEditingPlan());
          saveAll();
          render();
        });
      });
      container.querySelector('#atlas-clear-node-sel')?.addEventListener('click', () => {
        selectedNodeId = null;
        render();
      });
      container.querySelectorAll('[data-focus-node]').forEach(btn => {
        btn.addEventListener('click', () => {
          selectedNodeId = btn.dataset.focusNode;
          render();
          treeCanvasController?.focusNode?.(selectedNodeId);
        });
      });
      container.querySelector('#atlas-tree-pool-cap')?.addEventListener('change', e => {
        const treeDef = getTreeDef(state.activeTreeId);
        const cap = Math.max(0, Math.min(treeDef.maxPoints, Number(e.target.value) || 0));
        const plan = getEditingPlan();
        saveAll({ ...plan, poolsEarned: { ...(plan.poolsEarned || {}), [treeDef.id]: cap } });
        render();
      });
      container.querySelector('#atlas-milestone-select')?.addEventListener('change', e => {
        state.activeMilestone = e.target.value === 'complete' ? 'complete' : Number(e.target.value);
        saveAll();
        render();
      });
      container.querySelector('#atlas-tree-undo')?.addEventListener('click', () => { saveAll(undoHistory.undo()); render(); });
      container.querySelector('#atlas-tree-redo')?.addEventListener('click', () => { saveAll(undoHistory.redo()); render(); });

      container.querySelector('#atlas-route-apply-plan')?.addEventListener('click', () => {
        if (!selectedNodeId) return;
        const treeDef = getTreeDef(state.activeTreeId);
        const activePlanned = getActivePlanned();
        const res = TreeEngine.allocateNodeWithPath(treeDef, activePlanned, selectedNodeId, state.progression, { respectEarnedCap: true });
        if (res.ok && res.changed) {
          updatePlannedPlan(res.plan, { recordUndo: true });
        } else if (!res.ok) {
          migrationBanner = t(res.en, res.tr);
        }
        render();
      });
      container.querySelector('#atlas-route-remove-plan')?.addEventListener('click', () => {
        if (!selectedNodeId) return;
        const treeDef = getTreeDef(state.activeTreeId);
        const activePlanned = getActivePlanned();
        const res = TreeEngine.deallocateNode(treeDef, activePlanned, selectedNodeId, { allowCascade: true });
        if (res.ok && res.changed) {
          updatePlannedPlan(res.plan, { recordUndo: true });
        }
        render();
      });

      container.querySelector('#atlas-node-allocate')?.addEventListener('click', () => {
        if (!selectedNodeId) return;
        const treeDef = getTreeDef(state.activeTreeId);
        const res = TreeEngine.allocateNodeWithPath(treeDef, getEditingPlan(), selectedNodeId, state.progression, { respectEarnedCap: state.editingTarget === 'current' });
        if (res.ok && res.changed) { undoHistory.push(res.plan); saveAll(res.plan); }
        else if (!res.ok) migrationBanner = t(res.en, res.tr);
        render();
      });
      container.querySelector('#atlas-node-deallocate')?.addEventListener('click', () => {
        if (!selectedNodeId) return;
        const treeDef = getTreeDef(state.activeTreeId);
        const res = TreeEngine.deallocateNode(treeDef, getEditingPlan(), selectedNodeId, { allowCascade: true });
        if (res.ok && res.changed) { undoHistory.push(res.plan); saveAll(res.plan); }
        render();
      });
      container.querySelectorAll('[data-set-node-choice]').forEach(btn => {
        btn.addEventListener('click', () => {
          const res = TreeEngine.setNodeChoice(getTreeDef(state.activeTreeId), getEditingPlan(), btn.dataset.nodeId, btn.dataset.setNodeChoice);
          if (res.ok) { undoHistory.push(res.plan); saveAll(res.plan); render(); }
        });
      });
      container.querySelector('#atlas-sync-cur-to-plan')?.addEventListener('click', () => {
        const copied = JSON.parse(JSON.stringify(state.currentAtlas));
        copied.id = getActivePlanned().id;
        copied.name = getActivePlanned().name;
        copied.kind = 'planned';
        state.plannedAtlases = state.plannedAtlases.map(p => p.id === copied.id ? copied : p);
        saveAll();
        migrationBanner = t('Current Atlas copied into active Planned Atlas.', 'Mevcut Atlas, aktif Planlanan Atlas içine kopyalandı.');
        render();
      });
      container.querySelector('#atlas-tree-new-plan')?.addEventListener('click', () => {
        const created = TreeEngine.createEmptyAtlasPlan(dataset, `Plan ${state.plannedAtlases.length + 1}`, 'planned');
        state.plannedAtlases = [...state.plannedAtlases, created];
        state.activePlannedId = created.id;
        state.editingTarget = 'planned';
        saveAll();
        render();
      });
      container.querySelector('#atlas-tree-export')?.addEventListener('click', () => {
        try { navigator.clipboard?.writeText?.(JSON.stringify(getEditingPlan(), null, 2)); } catch {}
        migrationBanner = t('Atlas JSON copied to clipboard!', 'Atlas JSON panoya kopyalandı!');
        render();
      });
      container.querySelector('#atlas-tree-import-btn')?.addEventListener('click', async () => {
        try {
          const clip = await window.poeCompanion?.readClipboardText?.();
          if (!clip) { migrationBanner = t('Clipboard is empty.', 'Pano boş.'); render(); return; }
          const imported = TreeEngine.importAtlasPlanJson(clip, dataset);
          if (!imported.ok) { migrationBanner = t(imported.en, imported.tr); render(); return; }
          state.plannedAtlases = [...state.plannedAtlases, imported.plan];
          state.activePlannedId = imported.plan.id;
          state.editingTarget = 'planned';
          migrationBanner = t(`Imported "${imported.plan.name}"`, `"${imported.plan.name}" içe aktarıldı.`);
          saveAll();
          render();
        } catch (err) { migrationBanner = String(err?.message || err); render(); }
      });

      const treeSearchInput = container.querySelector('#atlas-tree-search');
      treeSearchInput?.addEventListener('input', e => {
        const pos = e.target.selectionStart;
        treeSearchQuery = e.target.value;
        mountTreeCanvas();
        if (treeSearchInput && pos != null) treeSearchInput.setSelectionRange(pos, pos);
      });
      container.querySelector('#atlas-canvas-fit')?.addEventListener('click', () => treeCanvasController?.fitView());
      container.querySelector('#atlas-canvas-minimap')?.addEventListener('click', () => { showMinimap = !showMinimap; render(); });
      container.querySelector('#atlas-canvas-fullscreen')?.addEventListener('click', () => { treeFullscreen = !treeFullscreen; render(); });

      // Progression & Strategy/Tablet events
      container.querySelectorAll('[data-toggle-prog]').forEach(btn => {
        btn.addEventListener('click', () => {
          const id = btn.dataset.toggleProg;
          const set = new Set(state.progression.completedIds || []);
          if (set.has(id)) set.delete(id); else set.add(id);
          state.progression.completedIds = Array.from(set);
          saveAll();
          render();
        });
      });

      container.querySelector('#atlas-strat-select')?.addEventListener('change', e => { state.activeStrategyId = e.target.value; saveAll(); render(); });
      container.querySelector('#atlas-strat-new')?.addEventListener('click', () => {
        const next = { id: 'strat_' + Date.now(), name: `Strategy #${state.farmStrategies.length + 1}`, atlasPlanId: state.activePlannedId, masterId: 'doryani', focusId: 'currency_sustain', mapId: 'map_anomaly_standard_cluster', biomeId: 'ezomyte_city', waystoneModCount: 6, tabletIds: [], trackerStats: { runsRecorded: 0, totalCostEx: 0, realizedRevenueEx: 0 } };
        state.farmStrategies.push(next);
        state.activeStrategyId = next.id;
        saveAll();
        render();
      });
      container.querySelector('#atlas-strat-name')?.addEventListener('change', e => { getActiveStrategy().name = e.target.value; saveAll(); });
      container.querySelector('#atlas-strat-plan')?.addEventListener('change', e => { getActiveStrategy().atlasPlanId = e.target.value; saveAll(); render(); });
      container.querySelector('#atlas-strat-master')?.addEventListener('change', e => { getActiveStrategy().masterId = e.target.value; saveAll(); render(); });
      container.querySelector('#atlas-strat-focus')?.addEventListener('change', e => { getActiveStrategy().focusId = e.target.value; saveAll(); render(); });
      container.querySelector('#atlas-strat-biome')?.addEventListener('change', e => { getActiveStrategy().biomeId = e.target.value; saveAll(); render(); });
      container.querySelector('#atlas-strat-ws-mods')?.addEventListener('change', e => {
        getActiveStrategy().waystoneModCount = Math.max(0, Math.min(10, Number(e.target.value) || 0));
        saveAll();
        render();
      });
      container.querySelectorAll('[data-unslot-tablet]').forEach(btn => {
        btn.addEventListener('click', () => {
          const strat = getActiveStrategy();
          strat.tabletIds = (strat.tabletIds || []).filter(id => id !== btn.dataset.unslotTablet);
          saveAll();
          render();
        });
      });

      container.querySelector('#atlas-tablet-paste')?.addEventListener('input', e => { tabletRawInput = e.target.value; });
      container.querySelector('#atlas-tablet-parse-btn')?.addEventListener('click', () => {
        const parsed = TabletEngine.parseTabletText(container.querySelector('#atlas-tablet-paste')?.value || tabletRawInput, dataset);
        if (!parsed.ok) { migrationBanner = parsed.message; render(); return; }
        state.tabletInventory = [parsed.tablet, ...state.tabletInventory].slice(0, 60);
        tabletRawInput = '';
        saveAll();
        render();
      });
      container.querySelector('#atlas-tablet-paste-clip-btn')?.addEventListener('click', async () => {
        const clip = await window.poeCompanion?.readClipboardText?.();
        if (clip) { tabletRawInput = clip; const ta = container.querySelector('#atlas-tablet-paste'); if (ta) ta.value = clip; }
      });
      container.querySelector('#atlas-tablet-sample-btn')?.addEventListener('click', () => {
        const sample = TabletEngine.createCatalogTablet({ baseType: 'Abyss Tablet', rarity: 'magic', modIds: ['tab_mod_qty', 'tab_mod_abyss_monsters'], uses: 10, dataset });
        state.tabletInventory = [sample, ...state.tabletInventory];
        saveAll();
        render();
      });
      container.querySelectorAll('[data-tablet-del]').forEach(btn => {
        btn.addEventListener('click', () => {
          state.tabletInventory = state.tabletInventory.filter(x => x.id !== btn.dataset.tabletDel);
          saveAll();
          render();
        });
      });
      container.querySelectorAll('[data-tablet-craft]').forEach(btn => {
        btn.addEventListener('click', () => {
          const tb = state.tabletInventory.find(x => x.id === btn.dataset.tabletCraft);
          if (tb) window.poeCompanion?.openCraftingWithItem?.(TabletEngine.buildCraftingLabPayload(tb));
        });
      });
      container.querySelectorAll('[data-tablet-slot]').forEach(btn => {
        btn.addEventListener('click', () => {
          const strat = getActiveStrategy();
          const slotRule = TabletEngine.getEligibleTabletSlots(strat.waystoneModCount);
          const list = Array.isArray(strat.tabletIds) ? strat.tabletIds.slice() : [];
          if (list.length >= slotRule.slots) list.shift();
          list.push(btn.dataset.tabletSlot);
          strat.tabletIds = list;
          saveAll();
          render();
        });
      });

      container.querySelector('#atlas-opt-preview-btn')?.addEventListener('click', () => {
        const strat = getActiveStrategy();
        const targetPlan = state.plannedAtlases.find(p => p.id === strat.atlasPlanId) || getActivePlanned();
        optimizerPreview = EffectEngine.generateAtlasOptimizationPreview({
          dataset, treeId: 'core', currentPlan: targetPlan, progressionState: state.progression,
          focusId: strat.focusId, pointBudget: targetPlan.poolsEarned?.core ?? 75
        });
        render();
      });
      container.querySelector('#atlas-opt-confirm-btn')?.addEventListener('click', () => {
        if (!optimizerPreview?.ok) return;
        const pId = optimizerPreview.previewPlan.id;
        state.plannedAtlases = state.plannedAtlases.map(p => p.id === pId ? optimizerPreview.previewPlan : p);
        optimizerPreview = null;
        saveAll();
        render();
      });
      container.querySelector('#atlas-opt-cancel-btn')?.addEventListener('click', () => { optimizerPreview = null; render(); });
      container.querySelector('#atlas-strat-send-filter-btn')?.addEventListener('click', () => {
        const strat = getActiveStrategy();
        const enc = dataset.encounters.find(e => e.treeId === strat.focusId?.split('_')[0]);
        const items = enc?.economyKeys?.length ? enc.economyKeys : ['Abyss Tablet', 'Breachstone'];
        deps.openLootFilterWithAdvisory?.({ source: 'Atlas Strategy Builder', strategyName: strat.name, suggestedItems: items });
        migrationBanner = t(`Suggested filter items: ${items.join(', ')}`, `Önerilen Loot Filter eşyaları: ${items.join(', ')}`);
        render();
      });

      // Explorer & Encounters events
      container.querySelectorAll('[data-explorer-mode]').forEach(btn => {
        btn.addEventListener('click', () => { explorerSubMode = btn.dataset.explorerMode; render(); });
      });
      container.querySelector('#atlas-map-search')?.addEventListener('input', e => {
        const pos = e.target.selectionStart;
        mapSearchQuery = e.target.value;
        render();
        const ni = container.querySelector('#atlas-map-search');
        ni?.focus();
        if (ni && pos != null) ni.setSelectionRange(pos, pos);
      });
      container.querySelector('#atlas-map-biome')?.addEventListener('change', e => { mapBiomeFilter = e.target.value; render(); });
      container.querySelector('#atlas-map-category')?.addEventListener('change', e => { mapCategoryFilter = e.target.value; render(); });
      container.querySelectorAll('[data-select-map]').forEach(btn => btn.addEventListener('click', () => { selectedMapId = btn.dataset.selectMap; render(); }));
      container.querySelector('#atlas-map-fav-btn')?.addEventListener('click', () => {
        const set = new Set(state.mapUserData.favorites || []);
        if (set.has(selectedMapId)) set.delete(selectedMapId); else set.add(selectedMapId);
        state.mapUserData.favorites = Array.from(set);
        saveAll();
        render();
      });
      container.querySelector('#atlas-map-note')?.addEventListener('change', e => { state.mapUserData.notes[selectedMapId] = e.target.value; saveAll(); });
      container.querySelector('#atlas-map-clear-time')?.addEventListener('change', e => { state.mapUserData.clearTimesSec[selectedMapId] = Number(e.target.value) || 0; saveAll(); });
      container.querySelector('#atlas-map-use-in-strategy')?.addEventListener('click', () => {
        const strat = getActiveStrategy();
        const m = dataset.maps.find(x => x.id === selectedMapId);
        if (strat && m) {
          strat.mapId = m.id;
          if (m.biomes?.[0]) strat.biomeId = m.biomes[0];
          state.activeView = 'strategy';
          saveAll();
          render();
        }
      });

      // Conquerors events
      container.querySelector('#atlas-castle-faction-filter')?.addEventListener('change', e => { castleFilterFaction = e.target.value; render(); });
      container.querySelector('#atlas-fetch-castles-btn')?.addEventListener('click', async () => {
        castleStatusMsg = t('Fetching live Conquerors castles…', 'Canlı Conquerors kaleleri çekiliyor…');
        render();
        try {
          const res = await window.poeCompanion?.fetchEndgameCastles?.(state.league);
          if (res?.ok) {
            castleLiveResult = res;
            const recorded = Storage.recordCastleSnapshot(state, state.league, res);
            state = recorded.state;
            saveAll();
            castleStatusMsg = t(`Loaded ${res.totalCastles} castles.`, `${res.totalCastles} kale yüklendi.`);
          } else {
            castleStatusMsg = res?.message || t('Offline cache displayed if available.', 'Bağlantı kurulamadı.');
          }
        } catch (err) { castleStatusMsg = String(err?.message || err); }
        render();
      });
      container.querySelector('#atlas-castles-canvas')?.addEventListener('click', e => {
        const canvas = e.currentTarget;
        const coords = canvas._castleScreenCoords || [];
        if (!coords.length) return;
        const rect = canvas.getBoundingClientRect();
        const sx = (e.clientX - rect.left) * (canvas.width / rect.width);
        const sy = (e.clientY - rect.top) * (canvas.height / rect.height);
        let best = null, bestD = 18;
        for (const p of coords) {
          const d = Math.hypot(sx - p.sx, sy - p.sy);
          if (d < bestD) { best = p.index; bestD = d; }
        }
        if (best != null) { selectedCastleIndex = best; render(); }
      });
      container.querySelector('#atlas-add-cmd-timer')?.addEventListener('click', () => {
        const label = container.querySelector('#atlas-cmd-name')?.value?.trim() || t('Commander Siege', 'Komutan Kuşatması');
        const mins = Math.max(1, Number(container.querySelector('#atlas-cmd-mins')?.value) || 30);
        state.commanderTimers = [...(state.commanderTimers || []), { label, endsAt: Date.now() + mins * 60000 }];
        saveAll();
        render();
      });
      container.querySelectorAll('[data-del-timer]').forEach(btn => {
        btn.addEventListener('click', () => { state.commanderTimers.splice(Number(btn.dataset.delTimer), 1); saveAll(); render(); });
      });
    }

    let castlesAutoTried = false;
    function triggerCastlesFetchOnce() {
      if (castlesAutoTried || !window.poeCompanion?.fetchEndgameCastles) return;
      castlesAutoTried = true;
      window.poeCompanion.fetchEndgameCastles(state.league).then(res => {
        if (res?.ok) {
          castleLiveResult = res;
          const recorded = Storage.recordCastleSnapshot(state, state.league, res);
          state = recorded.state;
          saveAll();
          castleStatusMsg = t(`Loaded ${res.totalCastles} castles.`, `${res.totalCastles} kale yüklendi.`);
          if (state.activeView === 'conquerors' && initialized) render();
        }
      }).catch(() => {});
    }

    function init() {
      if (!container) container = document.getElementById('page-atlas');
      if (!container) return;
      if (!initialized) {
        initialized = true;
        refreshEconomyCache().then(() => {
          if (initialized && (state.activeView === 'strategy' || state.activeView === 'overview')) render();
        });
      }
      render();
    }

    function getStateSnapshot() { return state; }
    function setView(viewId) {
      state.activeView = VIEW_ALIAS[viewId] || viewId;
      saveAll();
      if (initialized) render();
    }

    return {
      init,
      render,
      setView,
      getStateSnapshot,
      onBuildDataChanged() { if (initialized) render(); },
      onLanguageChanged() { if (initialized) render(); }
    };
  }

  return { createAtlasWorkspace };
});
