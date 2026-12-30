(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(
      require('./waystone-data'),
      require('./waystone-modifier-registry'),
      require('./waystone-parser'),
      require('./waystone-scoring'),
      require('./waystone-context'),
      require('./waystone-presentation'),
      require('./waystone-storage')
    );
  } else {
    root.PoeWaystoneUI = factory(
      root.PoeWaystoneData,
      root.PoeWaystoneRegistry,
      root.PoeWaystoneParser,
      root.PoeWaystoneScoring,
      root.PoeWaystoneContext,
      root.PoeWaystonePresentation,
      root.PoeWaystoneStorage
    );
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Data, Registry, Parser, Scoring, Context, Pres, Storage) {
  'use strict';

  function createMapAnalyzerWorkspace(deps = {}) {
    let container = null;
    let initialized = false;
    let activeView = 'analysis'; // 'analysis' | 'compare' | 'atlas' | 'history'
    let settings = Storage.loadSettings();
    let historyList = Storage.loadHistory();
    let compareList = Storage.loadCompareList();
    let currentRawText = Context.getSampleWaystones()[0].rawText;
    let currentAnalysis = null;
    let currentError = '';
    let compareSortBy = 'waystoneScore';
    let historyQuery = '';
    let historyRiskFilter = 'all';
    let pasteDrawerOpen = false;
    let datasetOpen = false;
    let iconCache = {};
    let renderPerfMs = 0;
    let liveExchangeRates = null;

    function resolveBuildCtx() {
      return Context.resolveBuildContext({
        mode: settings.buildMode,
        buildName: settings.targetBuildName,
        manualProfile: settings.manualProfile,
        getProfiles: deps.getProfiles,
        getTargetBuildData: deps.getTargetBuildData
      });
    }

    function runAnalysis(rawText, { saveHistory = true } = {}) {
      const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
      currentRawText = String(rawText || '');
      currentError = '';
      try {
        const parsed = Parser.parseWaystone(currentRawText);
        const buildContext = resolveBuildCtx();
        currentAnalysis = Scoring.analyzeWaystone(parsed, {
          profileId: settings.profileId,
          customWeights: settings.customWeights,
          buildContext,
          setup: settings.setup
        });
        if (saveHistory) {
          historyList = Storage.pushHistory(currentAnalysis);
        }
        // Optional non-blocking verified icon fetch via existing IPC if available
        if (parsed.baseType && !iconCache[parsed.baseType.toLowerCase()] && typeof deps.resolveAssetIcon === 'function') {
          deps.resolveAssetIcon(parsed.baseType, parsed.rarity === 'unique' ? 'unique' : 'item')
            .then(url => {
              if (url) {
                iconCache[parsed.baseType.toLowerCase()] = url;
                if (container) updateHeaderAssetOnly();
              }
            }).catch(() => {});
        }
      } catch (err) {
        currentError = err?.message || 'Failed to parse Waystone item text.';
      }
      const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
      renderPerfMs = Math.max(0, +(t1 - t0).toFixed(2));
      render();
      return currentAnalysis;
    }

    function updateHeaderAssetOnly() {
      const box = container?.querySelector('#ws-hero-art');
      if (!box || !currentAnalysis?.parsed) return;
      const asset = Data.resolveWaystoneAsset(currentAnalysis.parsed, iconCache);
      if (asset.url) {
        box.innerHTML = `<img src="${Pres.esc(asset.url)}" alt="${Pres.esc(asset.fallbackText)}">`;
      }
    }

    function renderTelemetryCard(label, value, toneClass, hint) {
      return `
        <div class="ws-kpi-card ${toneClass || ''}" title="${Pres.esc(hint || label)}">
          <span class="ws-kpi-label">${Pres.esc(label)}</span>
          <strong class="ws-kpi-val">${Pres.esc(value)}</strong>
        </div>`;
    }

    function renderHeroAndControls() {
      const meta = Data.DATASET_METADATA;
      const profiles = typeof deps.getProfiles === 'function' ? (deps.getProfiles() || []) : [];
      if (settings.buildMode === 'target_build' && !settings.targetBuildName && profiles[0]?.name) {
        settings.targetBuildName = profiles[0].name;
      }

      const profOptions = Object.values(Data.FARMING_PROFILES).map(p =>
        `<option value="${Pres.esc(p.id)}" ${settings.profileId === p.id ? 'selected' : ''}>${Pres.esc(p.name)}</option>`
      ).join('');

      const targetOptions = profiles.length
        ? profiles.map(p => `<option value="${Pres.esc(p.name)}" ${settings.targetBuildName === p.name ? 'selected' : ''}>${Pres.esc(p.name)} (${Pres.esc(p.className || '?')})</option>`).join('')
        : '<option value="">No saved builds in Library</option>';

      return `
        <div class="ws-topbar-strip">
          <div class="ws-tabs" role="tablist" aria-label="Map Analyzer views">
            <button type="button" class="ws-tab ${activeView === 'analysis' ? 'active' : ''}" data-ws-view="analysis">Waystone Analysis</button>
            <button type="button" class="ws-tab ${activeView === 'compare' ? 'active' : ''}" data-ws-view="compare">Waystone Comparison (${compareList.length})</button>
            <button type="button" class="ws-tab ${activeView === 'atlas' ? 'active' : ''}" data-ws-view="atlas">Atlas &amp; Tablet Effects</button>
            <button type="button" class="ws-tab ${activeView === 'history' ? 'active' : ''}" data-ws-view="history">Analysis History (${historyList.length})</button>
          </div>
          <div class="ws-meta-actions">
            <span class="ws-db-pill" id="ws-rate-badge" ${liveExchangeRates?.rates?.divine ? '' : 'hidden'} title="Synced from Economy Hub">${liveExchangeRates?.rates?.divine ? `1 Div ≈ ${Math.round(liveExchangeRates.rates.divine)} Ex${liveExchangeRates.rates.chaos ? ` · 1 Chaos ≈ ${Number(liveExchangeRates.rates.chaos).toFixed(1)} Ex` : ''}` : ''}</span>
            <button type="button" class="ws-db-pill" id="ws-toggle-dataset" title="View dataset sources & verification">
              <span class="dot"></span> ${Pres.esc(meta.datasetVersion)} · PoE2 Verified
            </button>
          </div>
        </div>

        <div class="ws-context-bar">
          <label class="ws-ctl"><span>Farming Profile</span>
            <select id="ws-profile-select">${profOptions}</select>
          </label>
          <label class="ws-ctl"><span>Character Context</span>
            <select id="ws-build-mode">
              <option value="generic" ${settings.buildMode === 'generic' ? 'selected' : ''}>Build-Agnostic (Generic)</option>
              <option value="current_gear" ${settings.buildMode === 'current_gear' ? 'selected' : ''}>Current Equipped Gear (Upgrade Finder)</option>
              <option value="target_build" ${settings.buildMode === 'target_build' ? 'selected' : ''}>Saved / Target Build</option>
              <option value="manual" ${settings.buildMode === 'manual' ? 'selected' : ''}>Manual Character Profile</option>
            </select>
          </label>
          ${settings.buildMode === 'target_build' ? `
            <label class="ws-ctl"><span>Target Build</span>
              <select id="ws-target-build">${targetOptions}</select>
            </label>` : ''}
          <div class="ws-ctl ws-ctl-scope"><span>Evaluation Scope</span>
            <div class="ws-scope-switch" role="group" aria-label="Evaluation scope">
              <button type="button" class="ws-scope-btn ${settings.scope === 'waystone' ? 'active' : ''}" data-ws-scope="waystone">Waystone Only</button>
              <button type="button" class="ws-scope-btn ${settings.scope === 'full_setup' ? 'active' : ''}" data-ws-scope="full_setup">Full Map Setup</button>
            </div>
          </div>
          <div class="ws-quick-inputs">
            <button type="button" class="primary compact-btn" id="ws-read-clipboard">Read Clipboard (Ctrl+C)</button>
            <button type="button" class="secondary compact-btn" id="ws-toggle-paste">${pasteDrawerOpen ? 'Hide Paste' : 'Paste Text / Samples'}</button>
          </div>
        </div>

        ${datasetOpen ? renderDatasetInfoPanel() : ''}
        ${settings.profileId === 'custom' ? renderCustomWeightsBar() : ''}
        ${pasteDrawerOpen ? renderPasteDrawer() : ''}
        ${currentError ? `<div class="ws-error-banner" role="alert">${Pres.esc(currentError)}</div>` : ''}
      `;
    }

    function renderDatasetInfoPanel() {
      const m = Data.DATASET_METADATA;
      return `
        <div class="ws-dataset-card">
          <div class="ws-dataset-head">
            <div>
              <strong>Versioned Waystone &amp; Atlas Registry · ${Pres.esc(m.datasetVersion)}</strong>
              <p>${Pres.esc(m.gamePatch)} · Schema ${Pres.esc(m.schemaVersion)} · Last verified ${Pres.esc(m.lastVerifiedDate)}</p>
            </div>
            <span class="ws-badge tone-positive">Offline Integrity OK · ${Registry.MODIFIER_REGISTRY.length} Mods</span>
          </div>
          <div class="ws-dataset-grid">
            <div>
              <h5>Primary Sources</h5>
              <ul>${m.sources.primary.map(s => `<li><strong>${Pres.esc(s.name)}</strong>: ${Pres.esc(s.role)}</li>`).join('')}</ul>
            </div>
            <div>
              <h5>Secondary Reference Verification</h5>
              <ul>${m.sources.secondary.map(s => `<li><strong>${Pres.esc(s.name)}</strong> (${Pres.esc(s.url)}): ${Pres.esc(s.role)}</li>`).join('')}</ul>
            </div>
          </div>
          <div class="ws-dataset-notes">
            ${m.limitations.map(l => `<span>• ${Pres.esc(l)}</span>`).join('')}
          </div>
        </div>
      `;
    }

    function renderCustomWeightsBar() {
      const w = settings.customWeights;
      const fields = [
        ['loot', 'Loot'],
        ['density', 'Density'],
        ['monsterQuality', 'Monster Quality'],
        ['sustain', 'Sustain'],
        ['safety', 'Safety']
      ];
      return `
        <div class="ws-custom-weights">
          <span>Custom Profile Weights:</span>
          ${fields.map(([k, lbl]) => `
            <label>${Pres.esc(lbl)}
              <input type="number" class="ws-weight-input" data-ws-weight="${k}" min="0" max="100" value="${Pres.esc(w[k])}">
            </label>`).join('')}
        </div>
      `;
    }

    function renderPasteDrawer() {
      const samples = Context.getSampleWaystones();
      return `
        <div class="ws-paste-drawer">
          <div class="ws-paste-top">
            <strong>Paste PoE 2 Waystone or Tablet Item Text</strong>
            <div class="ws-sample-chips">
              <span>Samples:</span>
              ${samples.map(s => `<button type="button" class="secondary compact-btn ws-sample-btn" data-ws-sample="${Pres.esc(s.id)}">${Pres.esc(s.label)}</button>`).join('')}
            </div>
          </div>
          <textarea id="ws-paste-textarea" rows="5" spellcheck="false" placeholder="Copy a Waystone in-game (Ctrl+C) and paste here...">${Pres.esc(currentRawText)}</textarea>
          <div class="ws-paste-actions">
            <button type="button" class="primary compact-btn" id="ws-analyze-paste">Analyze Pasted Text</button>
            <button type="button" class="secondary compact-btn" id="ws-clear-paste">Clear</button>
          </div>
        </div>
      `;
    }

    function renderAnalysisView() {
      if (!currentAnalysis || !currentAnalysis.parsed) {
        const isTr = window.PoeI18n?.getLanguage?.() === 'tr';
        return `<div class="ws-empty-state"><h3>${isTr ? 'Henüz Waystone Analiz Edilmedi' : 'No Waystone Analyzed Yet'}</h3><p>${isTr ? 'PoE 2\'de bir Waystone üzerine gelip <b>Ctrl+C</b> yapın ve <b>Panodan Oku (Ctrl+C)</b> butonuna tıklayın ya da oyun içinden <b>Ctrl+D</b> tuşuna basın.' : 'Hover over a Waystone in PoE 2, press <b>Ctrl+C</b>, and click <b>Read Clipboard</b> or press <b>Ctrl+D</b> anywhere in-game.'}</p></div>`;
      }
      const a = currentAnalysis;
      const p = a.parsed;
      const s = a.scores;
      const r = a.reward;
      const d = a.difficulty;
      const bc = a.buildCompat;
      const rec = a.recommendation;
      const asset = Data.resolveWaystoneAsset(p, iconCache);
      const revivesLabel = p.reviveStatus.explicitValue !== null
        ? `${p.reviveStatus.explicitValue} Revives`
        : (p.reviveStatus.estimatedValue !== null ? `~${p.reviveStatus.estimatedValue} Revives (Est.)` : 'Revives Unknown');

      const affixGroups = [
        ['prefix', 'Prefixes'],
        ['suffix', 'Suffixes'],
        ['enchant', 'Delirium / Enchant'],
        ['desecrated', 'Desecrated / Abyssal'],
        ['implicit', 'Implicits'],
        ['unknown', 'Unrecognized / Other']
      ];

      const renderAffixRow = affix => {
        const imp = Pres.impactBadgeForAffix(affix);
        return `
          <div class="ws-affix-row ${!affix.matched ? 'is-unknown' : ''}">
            <div class="ws-affix-main">
              <div class="ws-affix-title-row">
                <span class="ws-affix-tag">${Pres.esc(Pres.affixTypeLabel(affix.affixType))}</span>
                ${affix.isCompound ? '<span class="ws-affix-compound">Compound Affix</span>' : ''}
                <span class="ws-affix-impact ${imp.cls}">${Pres.esc(imp.label)}</span>
              </div>
              <p class="ws-affix-text">${Pres.esc(affix.cleanedText)}</p>
              ${affix.effects.length > 1 ? `
                <ul class="ws-compound-list">
                  ${affix.effects.map(ef => `<li>${Pres.esc(ef.cleanedLine)} <small>${Pres.esc(Pres.formatRollQuality(ef.rollQuality))}</small></li>`).join('')}
                </ul>` : ''}
            </div>
            <div class="ws-affix-roll">
              <span>Roll Quality</span>
              <strong>${Pres.esc(Pres.formatRollQuality(affix.effects[0]?.rollQuality))}</strong>
            </div>
          </div>`;
      };

      const m = r.metrics;

      return `
        <div class="ws-analysis-layout">
          <div class="ws-main-column">
            <!-- Waystone Header Card -->
            <section class="ws-card ws-item-hero">
              <div class="ws-hero-art" id="ws-hero-art">
                ${asset.url
                  ? `<img src="${Pres.esc(asset.url)}" alt="${Pres.esc(asset.fallbackText)}">`
                  : `<div class="ws-tier-emblem">${Pres.esc(asset.fallbackText)}</div>`}
              </div>
              <div class="ws-hero-info">
                <div class="ws-hero-title-row">
                  <div>
                    <h2 class="ws-item-primary">${Pres.esc(p.displayPrimaryTitle)}</h2>
                    <p class="ws-item-secondary">${Pres.esc(p.displaySecondaryTitle)}</p>
                  </div>
                  <div class="ws-hero-badges">
                    ${p.tier ? `<span class="ws-pill gold">Tier ${p.tier}${p.areaLevel ? ` · Lv ${p.areaLevel}` : ''}</span>` : ''}
                    ${a.valueTier && a.valueTier.grade !== 'N/A' ? `<span class="ws-pill value-${a.valueTier.grade === 'S+' || a.valueTier.grade === 'S' ? 's' : a.valueTier.grade === 'A' ? 'a' : 'std'}" title="${Pres.esc(a.valueTier.label)}">Tier ${Pres.esc(a.valueTier.grade)}</span>` : ''}
                    <span class="ws-pill">${Pres.esc(p.rarity.toUpperCase())}${p.explicitModCount ? ` · ${p.explicitModCount} Mods` : ''}</span>
                    ${p.corrupted ? '<span class="ws-pill danger">Corrupted</span>' : ''}
                    ${p.unidentified ? '<span class="ws-pill warn">Unidentified</span>' : ''}
                    ${m.deliriumPercent ? `<span class="ws-pill purple">${m.deliriumPercent}% Delirious</span>` : ''}
                    <span class="ws-pill ${d.revivesResolved === 0 ? 'danger' : ''}">${Pres.esc(revivesLabel)}</span>
                    ${p.estimatedTabletSlots !== null ? `<span class="ws-pill">${p.estimatedTabletSlots} Tablet Slot(s)</span>` : ''}
                  </div>
                </div>
                <div class="ws-hero-actions">
                  <button type="button" class="secondary compact-btn" id="ws-pin-compare">+ Pin to Compare</button>
                  <button type="button" class="secondary compact-btn" id="ws-open-trade-overlay">Price Check in Trade Overlay</button>
                  <span class="ws-perf-tag" title="Local deterministic analysis time">Analyzed in ${renderPerfMs} ms</span>
                </div>
              </div>
            </section>

            <!-- Deterministic Verdict -->
            <section class="ws-card ws-verdict-card tone-border-${rec.tone}">
              <div class="ws-verdict-head">
                <span class="ws-verdict-badge tone-${rec.tone === 'positive' ? 'positive' : rec.tone === 'danger' ? 'critical' : 'high'}">${Pres.esc(rec.action)}</span>
                <p class="ws-verdict-headline">${Pres.esc(rec.headline)}</p>
              </div>
              <div class="ws-verdict-cols">
                <div>
                  <h5>Key Advantages</h5>
                  ${rec.pros.length ? `<ul>${rec.pros.map(x => `<li class="li-good">+ ${Pres.esc(x)}</li>`).join('')}</ul>` : '<p class="ws-muted">No notable loot/sustain advantages detected.</p>'}
                </div>
                <div>
                  <h5>Risks &amp; Action Notes</h5>
                  ${(rec.warnings.length || rec.actionSteps.length)
                    ? `<ul>${rec.warnings.map(x => `<li class="li-warn">! ${Pres.esc(x)}</li>`).join('')}${rec.actionSteps.map(x => `<li class="li-step">→ ${Pres.esc(x)}</li>`).join('')}</ul>`
                    : '<p class="ws-muted">No dangerous combinations flagged.</p>'}
                </div>
              </div>
            </section>

            <!-- 10 Core Telemetry Scores -->
            <section class="ws-kpi-grid" aria-label="Waystone evaluation scores">
              ${renderTelemetryCard('Waystone Score', Pres.formatScore(s.waystoneScore), Pres.scoreToneClass(s.waystoneScore), `Weighted for ${a.profile.name}`)}
              ${renderTelemetryCard('Loot Score', Pres.formatScore(s.lootScore), Pres.scoreToneClass(s.lootScore), 'Area Rarity + Explicit Quantity + Encounters + Delirium')}
              ${renderTelemetryCard('Difficulty', Pres.formatScore(s.difficultyScore), Pres.scoreToneClass(s.difficultyScore, true), 'Higher = harder monster threats & debuffs')}
              ${renderTelemetryCard('Clear Difficulty', Pres.formatScore(s.clearDifficulty), Pres.scoreToneClass(s.clearDifficulty, true), 'Time-to-kill & slow pressure')}
              ${renderTelemetryCard('Monster Density', Pres.formatScore(s.monsterDensityScore), Pres.scoreToneClass(s.monsterDensityScore), 'Pack Size + Magic Packs + Swarm Encounters')}
              ${renderTelemetryCard('Monster Quality', Pres.formatScore(s.monsterQualityScore), Pres.scoreToneClass(s.monsterQualityScore), 'Rare Monsters + Extra Rare Mods + Effectiveness')}
              ${renderTelemetryCard('Waystone Sustain', Pres.formatScore(s.waystoneSustainScore), Pres.scoreToneClass(s.waystoneSustainScore), 'Waystone Drop Chance + Boss Waystone Bonus')}
              ${renderTelemetryCard('Build Fit', Pres.formatScore(s.buildCompatibilityScore), bc.available ? Pres.scoreToneClass(s.buildCompatibilityScore) : 'tone-muted', bc.sourceLabel)}
              ${renderTelemetryCard('Risk Level', s.riskLevel, Pres.riskBadgeClass(s.riskLevel), 'Combined threat rating')}
              ${renderTelemetryCard('Data Confidence', `${s.dataConfidence}%`, Pres.scoreToneClass(s.dataConfidence), a.dataConfidence.reasons.join(' | ') || 'Full modifier recognition')}
            </section>

            <!-- Loot vs Difficulty Breakdown -->
            <div class="ws-two-col">
              <section class="ws-card">
                <div class="ws-card-head"><h3>Loot &amp; Sustain Intelligence</h3><span class="ws-muted">${settings.scope === 'full_setup' ? 'Includes Setup View' : 'Waystone Only'}</span></div>
                <dl class="ws-stat-dl">
                  <div><dt>Area Item Rarity</dt><dd>${Pres.esc(Pres.formatOptionalPct(m.areaItemRarity))}</dd></div>
                  <div><dt>Monster Rarity</dt><dd>${Pres.esc(Pres.formatOptionalPct(m.monsterRarity, 'Base'))}</dd></div>
                  <div><dt>Boss / Conditional Rarity</dt><dd>${Pres.esc(Pres.formatOptionalPct(m.bossOrConditionalRarity, 'None'))}</dd></div>
                  <div><dt>Explicit Item Quantity</dt><dd>${Pres.esc(Pres.formatOptionalPct(m.itemQuantity, 'Not stated on Waystone'))}</dd></div>
                  <div><dt>Monster Pack Size</dt><dd>${Pres.esc(Pres.formatOptionalPct(m.packSize))}</dd></div>
                  <div><dt>Magic / Rare Monsters</dt><dd>${Pres.esc(Pres.formatOptionalPct(m.magicMonsters, 'Base'))} / ${Pres.esc(Pres.formatOptionalPct(m.rareMonsters, 'Base'))}</dd></div>
                  <div><dt>Waystone Drop Chance</dt><dd>${Pres.esc(Pres.formatOptionalPct(m.waystoneDropChance))}</dd></div>
                </dl>
                ${settings.scope === 'full_setup' ? renderCompactSetupOverlay(a.setupBreakdown) : ''}
              </section>

              <section class="ws-card">
                <div class="ws-card-head"><h3>Difficulty Engine (5 Axes)</h3><span class="ws-pill ${Pres.riskBadgeClass(s.riskLevel)}">${Pres.esc(s.riskLevel)}</span></div>
                ${d.available ? `
                  <div class="ws-bars">
                    ${renderProgressRow('Offensive Threat', d.subScores.offensiveThreat)}
                    ${renderProgressRow('Defensive Scaling', d.subScores.defensiveMonsterScaling)}
                    ${renderProgressRow('Player Debuffs', d.subScores.playerDebuffs)}
                    ${renderProgressRow('Crowd & Density', d.subScores.crowdDensityPressure)}
                    ${renderProgressRow('Revive & Lockout Risk', d.subScores.reviveFailureRisk)}
                  </div>` : '<p class="ws-muted">Unidentified item — difficulty cannot be calculated.</p>'}
              </section>
            </div>

            <!-- Synergies & Craft/Economy -->
            <div class="ws-two-col">
              <section class="ws-card">
                <div class="ws-card-head"><h3>Modifier Synergies</h3><span class="ws-muted">${a.synergy.allSynergies.length} detected</span></div>
                ${a.synergy.allSynergies.length
                  ? `<div class="ws-synergy-list">${a.synergy.allSynergies.map(syn => `
                    <div class="ws-syn-item ${syn.kind === 'danger' ? 'is-danger' : 'is-loot'}">
                      <div class="ws-syn-top">
                        <strong>${Pres.esc(syn.title)}</strong>
                        <span class="ws-syn-basis">${Pres.esc(syn.basis)}</span>
                      </div>
                      <p>${Pres.esc(syn.explanation)}</p>
                    </div>`).join('')}</div>`
                  : '<p class="ws-muted">No special multi-modifier synergies detected on this Waystone.</p>'}
              </section>

              <section class="ws-card">
                <div class="ws-card-head"><h3>Economy &amp; Safe Craft Advice</h3><span class="ws-pill ${a.valueTier?.grade === 'S+' || a.valueTier?.grade === 'S' ? 'value-s' : ''}">${a.valueTier && a.valueTier.grade !== 'N/A' ? `Value ${Pres.esc(a.valueTier.grade)} · ` : ''}${Pres.esc(a.economy.marketPrice)}</span></div>
                ${a.valueTier?.label ? `<p class="ws-craft-status"><strong>Farm / Market Tier:</strong> ${Pres.esc(a.valueTier.label)}${a.valueTier.tags?.length ? ` <small class="ws-muted">(${Pres.esc(a.valueTier.tags.join(' · '))})</small>` : ''}</p>` : ''}
                <p class="ws-craft-status"><strong>Status:</strong> ${Pres.esc(a.economy.craftStatus)}</p>
                ${a.economy.blockedActions.length ? `<div class="ws-blocked-box">${a.economy.blockedActions.map(b => `<span>✖ ${Pres.esc(b)}</span>`).join('')}</div>` : ''}
                <ul class="ws-craft-list">${a.economy.safeCraftActions.map(c => `<li>${Pres.esc(c)}</li>`).join('')}</ul>
                ${a.valueTier?.stashRegex ? `<div class="ws-regex-bar"><code>${Pres.esc(a.valueTier.stashRegex)}</code><button type="button" class="secondary compact-btn" id="ws-copy-regex" data-ws-regex="${Pres.esc(a.valueTier.stashRegex)}">Copy Stash Regex</button></div>` : ''}
                <small class="ws-muted">Price Source: ${Pres.esc(a.economy.priceSource)}</small>
              </section>
            </div>

            <!-- Full Modifiers & Roll Quality -->
            <section class="ws-card">
              <div class="ws-card-head">
                <h3>Modifiers &amp; Roll Quality</h3>
                <span class="ws-muted">${p.prefixCount} Prefix / ${p.suffixCount} Suffix · ${p.unknownModifiers.length} Unknown</span>
              </div>
              <div class="ws-affix-groups">
                ${affixGroups.map(([key, title]) => {
                  const matched = key === 'unknown'
                    ? p.sourceAffixes.filter(af => !af.matched && !af.partiallyMatched)
                    : p.sourceAffixes.filter(af => (af.matched || af.partiallyMatched) && af.affixType === key);
                  if (!matched.length) return '';
                  return `<div class="ws-affix-group"><h4>${Pres.esc(title)} (${matched.length})</h4>${matched.map(renderAffixRow).join('')}</div>`;
                }).join('')}
              </div>
              <details class="ws-raw-details">
                <summary>Original Clipboard Text (Unmodified)</summary>
                <pre>${Pres.esc(p.rawText)}</pre>
              </details>
            </section>
          </div>

          <!-- Right Inspector: Build Compatibility & Manual Context -->
          <aside class="ws-right-column">
            <section class="ws-card">
              <div class="ws-card-head">
                <h3>Build Compatibility</h3>
                <span class="ws-pill ${bc.available ? Pres.scoreToneClass(bc.compatibilityScore) : ''}">${Pres.esc(bc.verdict)}</span>
              </div>
              <p class="ws-context-source"><strong>Source:</strong> ${Pres.esc(bc.sourceLabel)}</p>
              ${bc.criticalConflicts.length ? `
                <div class="ws-compat-block is-critical">
                  <h5>Critical Build Conflicts</h5>
                  ${bc.criticalConflicts.map(c => `<div class="ws-compat-row"><strong>${Pres.esc(c.title)}</strong><p>${Pres.esc(c.detail)}</p></div>`).join('')}
                </div>` : ''}
              ${bc.manageableWarnings.length ? `
                <div class="ws-compat-block is-warn">
                  <h5>Warnings to Check</h5>
                  ${bc.manageableWarnings.map(c => `<div class="ws-compat-row"><strong>${Pres.esc(c.title)}</strong><p>${Pres.esc(c.detail)}</p></div>`).join('')}
                </div>` : ''}
              ${bc.favorableTraits.length ? `
                <div class="ws-compat-block is-good">
                  <h5>Favorable Mitigations</h5>
                  ${bc.favorableTraits.map(c => `<div class="ws-compat-row"><strong>${Pres.esc(c.title)}</strong><p>${Pres.esc(c.detail)}</p></div>`).join('')}
                </div>` : ''}
              ${bc.missingDataNotes.length ? `
                <div class="ws-compat-missing">
                  <h5>Missing / Unverified Data</h5>
                  <ul>${bc.missingDataNotes.map(n => `<li>${Pres.esc(n)}</li>`).join('')}</ul>
                </div>` : ''}
            </section>

            ${settings.buildMode === 'manual' ? renderManualProfileEditor() : ''}

            <section class="ws-card">
              <div class="ws-card-head"><h3>Data Confidence &amp; Rules</h3><span>${s.dataConfidence}%</span></div>
              <ul class="ws-notes-list">
                ${(a.dataConfidence.reasons.length ? a.dataConfidence.reasons : ['All modifiers & header stats verified against PoE 2 registry.']).map(x => `<li>${Pres.esc(x)}</li>`).join('')}
                <li>${Pres.esc(p.reviveStatus.note)}</li>
              </ul>
            </section>
          </aside>
        </div>
      `;
    }

    function renderCompactSetupOverlay(setup) {
      return `
        <div class="ws-setup-inline">
          <strong>Full Map Setup Additions</strong>
          <span>Atlas: +${setup.layers.atlasTree.summary.atlasPackBonus}% Pack, +${setup.layers.atlasTree.summary.atlasRarityBonus}% Rarity</span>
          <span>Tablets (${setup.slottedCount}/${setup.slotCapacity}): +${setup.layers.tablets.summary.tabletPackSum}% Pack, +${setup.layers.tablets.summary.tabletRaritySum}% Rarity</span>
          ${setup.layers.liquidEmotion.deliriousPercent ? `<span>Anoint: ${setup.layers.liquidEmotion.deliriousPercent}% Delirious</span>` : ''}
        </div>
      `;
    }

    function renderProgressRow(label, value) {
      const cls = Pres.scoreToneClass(value, true);
      return `
        <div class="ws-bar-row">
          <div class="ws-bar-meta"><span>${Pres.esc(label)}</span><strong>${value}/100</strong></div>
          <div class="ws-bar-track"><div class="ws-bar-fill ${cls}" style="width:${Math.max(3, value)}%"></div></div>
        </div>
      `;
    }

    function renderManualProfileEditor() {
      const m = settings.manualProfile;
      return `
        <section class="ws-card">
          <div class="ws-card-head"><h3>Manual Character Profile</h3></div>
          <div class="ws-manual-form">
            <label>Primary Defence
              <select id="ws-man-def">
                <option value="armour" ${m.defenseStyle === 'armour' ? 'selected' : ''}>Armour / Life</option>
                <option value="es" ${m.defenseStyle === 'es' ? 'selected' : ''}>Energy Shield</option>
                <option value="evasion" ${m.defenseStyle === 'evasion' ? 'selected' : ''}>Evasion</option>
                <option value="hybrid" ${m.defenseStyle === 'hybrid' ? 'selected' : ''}>Hybrid / MoM</option>
              </select>
            </label>
            <label>Comfort Waystone Tier (1–16)
              <input type="number" id="ws-man-tier" min="1" max="16" value="${Pres.esc(m.comfortTier || 15)}">
            </label>
            <label>Ele Res Overcap %
              <input type="number" id="ws-man-overcap" min="0" max="100" value="${Pres.esc(m.overcapResMargin ?? 20)}">
            </label>
            <label class="ws-check"><input type="checkbox" id="ws-man-ci" ${m.chaosImmune ? 'checked' : ''}> Chaos Inoculation</label>
            <label class="ws-check"><input type="checkbox" id="ws-man-curse" ${m.curseProtected ? 'checked' : ''}> Curse Protected</label>
            <label class="ws-check"><input type="checkbox" id="ws-man-ailment" ${m.ailmentProtected ? 'checked' : ''}> Ailment Protected</label>
            <label class="ws-check"><input type="checkbox" id="ws-man-recovery" ${m.recoveryReliant ? 'checked' : ''}> Heavy Recovery Reliant</label>
            <label class="ws-check"><input type="checkbox" id="ws-man-crit" ${m.critBased ? 'checked' : ''}> Crit-Scaled DPS</label>
            <label class="ws-check"><input type="checkbox" id="ws-man-cd" ${m.cooldownReliant ? 'checked' : ''}> Cooldown Skill Reliant</label>
          </div>
        </section>
      `;
    }

    function renderCompareView() {
      if (!compareList.length) {
        return `<div class="ws-empty-state"><h3>Comparison List is Empty</h3><p>Pin analyzed Waystones with <b>+ Pin to Compare</b> or analyze from History to compare up to 6 Waystones side-by-side.</p><button type="button" class="primary compact-btn" id="ws-seed-compare-samples">Load Sample Set for Comparison</button></div>`;
      }
      const parsedItems = compareList.map(entry => {
        try { return { id: entry.id, ...Parser.parseWaystone(entry.rawText) }; } catch { return null; }
      }).filter(Boolean);

      const cmp = Scoring.compareWaystones(parsedItems, {
        profileId: settings.profileId,
        customWeights: settings.customWeights,
        buildContext: resolveBuildCtx(),
        setup: settings.setup,
        sortBy: compareSortBy
      });

      return `
        <div class="ws-compare-wrap">
          <div class="ws-compare-toolbar">
            <div>
              <h3>Side-by-Side Waystone Comparison (${cmp.items.length}/6)</h3>
              ${cmp.tierWarning ? `<p class="ws-warn-inline">${Pres.esc(cmp.tierWarning)}</p>` : ''}
            </div>
            <div class="ws-compare-controls">
              <label>Sort by
                <select id="ws-compare-sort">
                  <option value="waystoneScore" ${compareSortBy === 'waystoneScore' ? 'selected' : ''}>Waystone Score (${Pres.esc(Data.FARMING_PROFILES[settings.profileId]?.shortLabel)})</option>
                  <option value="lootScore" ${compareSortBy === 'lootScore' ? 'selected' : ''}>Loot Score</option>
                  <option value="waystoneSustainScore" ${compareSortBy === 'waystoneSustainScore' ? 'selected' : ''}>Waystone Sustain</option>
                  <option value="monsterDensityScore" ${compareSortBy === 'monsterDensityScore' ? 'selected' : ''}>Monster Density</option>
                  <option value="difficultyScore" ${compareSortBy === 'difficultyScore' ? 'selected' : ''}>Safest (Lowest Difficulty)</option>
                  <option value="buildCompatibilityScore" ${compareSortBy === 'buildCompatibilityScore' ? 'selected' : ''}>Build Compatibility</option>
                </select>
              </label>
              <button type="button" class="secondary compact-btn" id="ws-clear-compare">Clear All</button>
            </div>
          </div>
          <div class="ws-compare-grid">
            ${cmp.items.map(item => `
              <article class="ws-card ws-compare-card ${cmp.bestIds.overall === item.id ? 'is-winner' : ''}">
                <div class="ws-compare-head">
                  <div>
                    <div class="ws-compare-badges">
                      ${cmp.bestIds.overall === item.id ? '<span class="ws-pill gold">Best Overall</span>' : ''}
                      ${cmp.bestIds.loot === item.id ? '<span class="ws-pill positive">Best Loot</span>' : ''}
                      ${cmp.bestIds.sustain === item.id ? '<span class="ws-pill">Best Sustain</span>' : ''}
                      ${cmp.bestIds.safest === item.id ? '<span class="ws-pill">Safest</span>' : ''}
                    </div>
                    <h4>${Pres.esc(item.parsed.displayPrimaryTitle)}</h4>
                    <small>${Pres.esc(item.parsed.displaySecondaryTitle)}</small>
                  </div>
                  <button type="button" class="secondary compact-btn ws-remove-cmp" data-ws-cmp-del="${Pres.esc(item.id)}">✕</button>
                </div>
                <div class="ws-compare-scores">
                  <div><span>Overall</span><strong class="${Pres.scoreToneClass(item.scores.waystoneScore)}">${Pres.formatScore(item.scores.waystoneScore)}</strong></div>
                  <div><span>Loot</span><strong>${Pres.formatScore(item.scores.lootScore)}</strong></div>
                  <div><span>Density</span><strong>${Pres.formatScore(item.scores.monsterDensityScore)}</strong></div>
                  <div><span>Sustain</span><strong>${Pres.formatScore(item.scores.waystoneSustainScore)}</strong></div>
                  <div><span>Difficulty</span><strong class="${Pres.scoreToneClass(item.scores.difficultyScore, true)}">${Pres.formatScore(item.scores.difficultyScore)}</strong></div>
                  <div><span>Risk</span><strong class="${Pres.riskBadgeClass(item.scores.riskLevel)}">${Pres.esc(item.scores.riskLevel)}</strong></div>
                </div>
                <p class="ws-compare-verdict"><strong>${Pres.esc(item.recommendation.action)}:</strong> ${Pres.esc(item.recommendation.headline)}</p>
                <div class="ws-compare-mods">
                  ${item.parsed.sourceAffixes.slice(0, 6).map(af => `<span class="ws-mod-chip ${af.affixType}">${Pres.esc(af.cleanedText)}</span>`).join('')}
                </div>
                <button type="button" class="secondary compact-btn ws-open-cmp" data-ws-cmp-open="${Pres.esc(item.id)}">Inspect Full Analysis</button>
              </article>
            `).join('')}
          </div>
        </div>
      `;
    }

    function renderAtlasView() {
      const setup = settings.setup;
      const setupCalc = currentAnalysis?.setupBreakdown || Scoring.evaluateAtlasAndTabletsSetup(currentAnalysis?.parsed, setup);

      return `
        <div class="ws-atlas-grid">
          <section class="ws-card">
            <div class="ws-card-head"><h3>Atlas Tree &amp; Liquid Emotion Setup</h3><span class="ws-pill">${setupCalc.slottedCount}/${setupCalc.slotCapacity} Tablet Slots</span></div>
            <div class="ws-atlas-controls">
              <label>Liquid Emotion (Delirium Waystone Anoint)
                <select id="ws-emotion-select">
                  <option value="">None (No Delirium Anoint)</option>
                  ${Data.LIQUID_EMOTIONS.map(e => `<option value="${Pres.esc(e.id)}" ${setup.liquidEmotionId === e.id ? 'selected' : ''}>${Pres.esc(e.name)} (${e.deliriousPercent}% Delirious · ${Pres.esc(e.bonusText)})</option>`).join('')}
                </select>
              </label>
              <div class="ws-two-inputs">
                <label>Small Pack Size Travel Nodes
                  <input type="number" id="ws-small-pack" min="0" max="25" value="${Pres.esc(setup.smallPackNodes)}">
                </label>
                <label>Small Rarity Travel Nodes
                  <input type="number" id="ws-small-rarity" min="0" max="25" value="${Pres.esc(setup.smallRarityNodes)}">
                </label>
              </div>
              <div class="ws-notables-list">
                <h5>Verified Core Atlas Notables</h5>
                ${Data.ATLAS_NOTABLES.map(n => `
                  <label class="ws-notable-check">
                    <input type="checkbox" class="ws-notable-box" value="${Pres.esc(n.id)}" ${setup.atlasNotableIds.includes(n.id) ? 'checked' : ''}>
                    <div>
                      <strong>${Pres.esc(n.name)} <small>(${Pres.esc(n.category)})</small></strong>
                      <span>${Pres.esc(n.effects.map(e => e.label).join(' · '))}</span>
                    </div>
                  </label>
                `).join('')}
              </div>
            </div>
          </section>

          <section class="ws-card">
            <div class="ws-card-head"><h3>Precursor Tablets (${setup.tablets.length})</h3>
              <div class="ws-tablet-add-row">
                <select id="ws-preset-tablet-select">
                  <option value="">+ Add Preset Tablet...</option>
                  ${Data.PRESET_TABLETS.map(t => `<option value="${Pres.esc(t.id)}">${Pres.esc(t.name)}</option>`).join('')}
                </select>
                <button type="button" class="secondary compact-btn" id="ws-paste-tablet-clipboard">Paste Tablet (Ctrl+C)</button>
              </div>
            </div>
            ${setupCalc.slotWarning ? `<div class="ws-warn-banner">${Pres.esc(setupCalc.slotWarning)}</div>` : ''}
            <div class="ws-tablet-list">
              ${setup.tablets.length
                ? setup.tablets.map((tab, i) => `
                  <div class="ws-tablet-card">
                    <div class="ws-tablet-head">
                      <strong>${Pres.esc(tab.name || tab.baseType)}</strong>
                      <button type="button" class="secondary compact-btn ws-del-tablet" data-ws-tab-del="${i}">Remove</button>
                    </div>
                    <ul>${[...(tab.implicits || []), ...(tab.explicits || [])].map(l => `<li>${Pres.esc(l)}</li>`).join('')}</ul>
                  </div>`).join('')
                : '<p class="ws-muted">No Precursor Tablets slotted. Add from presets above or paste an in-game Tablet with Ctrl+C.</p>'}
            </div>

            <div class="ws-scope-breakdown">
              <h4>Separate Layer Breakdown (Unmodified Stacking Integrity)</h4>
              ${Object.values(setupCalc.layers).map(layer => `
                <div class="ws-layer-box">
                  <h5>${Pres.esc(layer.label)}</h5>
                  ${layer.items.length
                    ? `<ul>${layer.items.map(it => `<li>${Pres.esc(it)}</li>`).join('')}</ul>`
                    : '<span class="ws-muted">None active</span>'}
                </div>
              `).join('')}
              <p class="ws-muted">${Pres.esc(setupCalc.unverifiedFormulaNote)}</p>
            </div>
          </section>
        </div>
      `;
    }

    function buildHistoryListHtml() {
      const filtered = historyList.filter(item => {
        const matchQ = !historyQuery || `${item.title} ${item.subtitle} ${item.verdict}`.toLowerCase().includes(historyQuery.toLowerCase());
        const matchR = historyRiskFilter === 'all' || String(item.scores?.riskLevel || '').toLowerCase().includes(historyRiskFilter);
        return matchQ && matchR;
      });
      return filtered.length
        ? `<div class="ws-history-list">${filtered.map(item => `
          <div class="ws-history-row">
            <div class="ws-hist-main">
              <div class="ws-hist-title">
                <strong>${Pres.esc(item.title)}</strong>
                ${item.corrupted ? '<span class="ws-pill danger">Corrupted</span>' : ''}
                <span class="ws-pill ${Pres.riskBadgeClass(item.scores?.riskLevel)}">${Pres.esc(item.scores?.riskLevel || 'Unknown')}</span>
              </div>
              <small>${Pres.esc(item.subtitle)} · ${new Date(item.savedAt).toLocaleString()}</small>
            </div>
            <div class="ws-hist-metrics">
              <span>Score <b>${Pres.formatScore(item.scores?.waystoneScore)}</b></span>
              <span>Loot <b>${Pres.formatScore(item.scores?.lootScore)}</b></span>
              <span>Diff <b>${Pres.formatScore(item.scores?.difficultyScore)}</b></span>
              <span>Sustain <b>${Pres.formatScore(item.scores?.waystoneSustainScore)}</b></span>
            </div>
            <div class="ws-hist-actions">
              <button type="button" class="primary compact-btn" data-ws-hist-load="${Pres.esc(item.id)}">Analyze</button>
              <button type="button" class="secondary compact-btn" data-ws-hist-cmp="${Pres.esc(item.id)}">+ Compare</button>
              <button type="button" class="secondary compact-btn" data-ws-hist-del="${Pres.esc(item.id)}">✕</button>
            </div>
          </div>`).join('')}</div>`
        : '<div class="ws-empty-state"><h3>No History Entries</h3><p>Analyzed Waystones are saved locally here for quick re-inspection and comparison.</p></div>';
    }

    function renderHistoryView() {
      return `
        <div class="ws-history-wrap">
          <div class="ws-history-toolbar">
            <input type="search" id="ws-history-search" value="${Pres.esc(historyQuery)}" placeholder="Search analyzed Waystones by tier, name or verdict...">
            <select id="ws-history-risk">
              <option value="all" ${historyRiskFilter === 'all' ? 'selected' : ''}>All Risk Levels</option>
              <option value="safe" ${historyRiskFilter === 'safe' ? 'selected' : ''}>Safe</option>
              <option value="moderate" ${historyRiskFilter === 'moderate' ? 'selected' : ''}>Moderate</option>
              <option value="high" ${historyRiskFilter === 'high' ? 'selected' : ''}>High Risk</option>
              <option value="deadly" ${historyRiskFilter === 'deadly' ? 'selected' : ''}>Deadly</option>
            </select>
            <button type="button" class="secondary compact-btn" id="ws-clear-history">Clear History</button>
          </div>
          <div id="ws-history-list-host">${buildHistoryListHtml()}</div>
        </div>
      `;
    }

    function bindHistoryListActions(hostEl) {
      if (!hostEl) return;
      hostEl.querySelectorAll('[data-ws-hist-load]').forEach(b => {
        b.addEventListener('click', () => {
          const hit = historyList.find(x => x.id === b.dataset.wsHistLoad);
          if (hit) {
            activeView = 'analysis';
            runAnalysis(hit.rawText, { saveHistory: false });
          }
        });
      });
      hostEl.querySelectorAll('[data-ws-hist-cmp]').forEach(b => {
        b.addEventListener('click', () => {
          const hit = historyList.find(x => x.id === b.dataset.wsHistCmp);
          if (hit) {
            try {
              const parsed = Parser.parseWaystone(hit.rawText);
              const res = Scoring.analyzeWaystone(parsed, { profileId: settings.profileId });
              compareList = Storage.addToCompare(res);
              activeView = 'compare';
              render();
            } catch {}
          }
        });
      });
      hostEl.querySelectorAll('[data-ws-hist-del]').forEach(b => {
        b.addEventListener('click', () => {
          historyList = Storage.deleteHistoryItem(b.dataset.wsHistDel);
          renderHistoryListOnly();
        });
      });
    }

    function renderHistoryListOnly() {
      const host = container?.querySelector('#ws-history-list-host');
      if (!host) { render(); return; }
      host.innerHTML = buildHistoryListHtml();
      bindHistoryListActions(host);
    }

    function render() {
      if (!container) return;
      try {
        const bodyHtml = activeView === 'analysis'
          ? renderAnalysisView()
          : activeView === 'compare'
            ? renderCompareView()
            : activeView === 'atlas'
              ? renderAtlasView()
              : renderHistoryView();

        container.innerHTML = `
          <div class="ws-workspace">
            ${renderHeroAndControls()}
            <div class="ws-body">${bodyHtml}</div>
          </div>
        `;
        bindEvents();
      } catch (err) {
        const msg = err?.message || 'Unexpected rendering error in Waystone Analyzer.';
        container.innerHTML = `
          <div class="ws-panel ws-error-recovery" style="padding:18px;border:1px solid var(--danger);border-radius:var(--r);background:var(--panel);">
            <div style="font-weight:700;color:var(--danger);margin-bottom:6px;">Waystone Analyzer Recovery</div>
            <div style="font-size:12.5px;color:var(--muted);margin-bottom:12px;">${Pres.esc(msg)}</div>
            <button type="button" class="primary compact-btn" id="ws-recover-default-btn">Reset to Default Sample</button>
          </div>
        `;
        container.querySelector('#ws-recover-default-btn')?.addEventListener('click', () => {
          settings = Storage.loadSettings();
          settings.buildMode = 'generic';
          Storage.saveSettings(settings);
          activeView = 'analysis';
          currentError = '';
          runAnalysis(Context.getSampleWaystones()[0].rawText, { saveHistory: false });
        });
      }
    }

    function persistAndReanalyze() {
      Storage.saveSettings(settings);
      runAnalysis(currentRawText, { saveHistory: false });
    }

    function bindEvents() {
      container.querySelectorAll('[data-ws-view]').forEach(btn => {
        btn.addEventListener('click', () => {
          activeView = btn.dataset.wsView;
          render();
        });
      });

      container.querySelector('#ws-toggle-dataset')?.addEventListener('click', () => {
        datasetOpen = !datasetOpen;
        render();
      });

      container.querySelector('#ws-toggle-paste')?.addEventListener('click', () => {
        pasteDrawerOpen = !pasteDrawerOpen;
        render();
      });

      container.querySelector('#ws-profile-select')?.addEventListener('change', e => {
        settings.profileId = e.target.value;
        persistAndReanalyze();
      });

      container.querySelector('#ws-build-mode')?.addEventListener('change', e => {
        settings.buildMode = e.target.value;
        persistAndReanalyze();
      });

      container.querySelector('#ws-target-build')?.addEventListener('change', e => {
        settings.targetBuildName = e.target.value;
        persistAndReanalyze();
      });

      container.querySelectorAll('[data-ws-scope]').forEach(btn => {
        btn.addEventListener('click', () => {
          settings.scope = btn.dataset.wsScope;
          persistAndReanalyze();
        });
      });

      container.querySelectorAll('[data-ws-weight]').forEach(inp => {
        inp.addEventListener('change', () => {
          settings.customWeights[inp.dataset.wsWeight] = Math.max(0, Number(inp.value) || 0);
          persistAndReanalyze();
        });
      });

      container.querySelector('#ws-read-clipboard')?.addEventListener('click', async () => {
        if (typeof deps.readClipboardWaystone === 'function') {
          const text = await deps.readClipboardWaystone();
          if (text) {
            activeView = 'analysis';
            pasteDrawerOpen = false;
            runAnalysis(text, { saveHistory: true });
          } else {
            currentError = 'Clipboard is empty. Hover over a Waystone in English PoE 2 and press Ctrl+C.';
            render();
          }
        }
      });

      container.querySelectorAll('[data-ws-sample]').forEach(btn => {
        btn.addEventListener('click', () => {
          const sample = Context.getSampleWaystones().find(x => x.id === btn.dataset.wsSample);
          if (sample) {
            activeView = 'analysis';
            runAnalysis(sample.rawText, { saveHistory: true });
          }
        });
      });

      container.querySelector('#ws-analyze-paste')?.addEventListener('click', () => {
        const txt = container.querySelector('#ws-paste-textarea')?.value || '';
        activeView = 'analysis';
        runAnalysis(txt, { saveHistory: true });
      });

      container.querySelector('#ws-clear-paste')?.addEventListener('click', () => {
        const ta = container.querySelector('#ws-paste-textarea');
        if (ta) ta.value = '';
      });

      container.querySelector('#ws-pin-compare')?.addEventListener('click', () => {
        if (currentAnalysis) {
          compareList = Storage.addToCompare(currentAnalysis);
          render();
        }
      });

      container.querySelector('#ws-open-trade-overlay')?.addEventListener('click', () => {
        if (currentAnalysis?.parsed?.rawText && typeof deps.openInTradeOverlay === 'function') {
          deps.openInTradeOverlay(currentAnalysis.parsed.rawText);
        }
      });

      container.querySelector('#ws-copy-regex')?.addEventListener('click', async e => {
        const rx = e.currentTarget?.dataset?.wsRegex || '';
        if (!rx) return;
        await navigator.clipboard?.writeText?.(rx).catch(() => {});
        const btn = e.currentTarget;
        const isTr = window.PoeI18n?.getLanguage?.() === 'tr';
        if (btn) btn.textContent = isTr ? 'Regex Kopyalandı ✓' : 'Copied Regex ✓';
      });

      // Manual character editor bindings
      const syncManual = () => {
        settings.manualProfile = {
          ...settings.manualProfile,
          defenseStyle: container.querySelector('#ws-man-def')?.value || 'armour',
          comfortTier: Number(container.querySelector('#ws-man-tier')?.value) || 15,
          overcapResMargin: Number(container.querySelector('#ws-man-overcap')?.value) || 0,
          chaosImmune: Boolean(container.querySelector('#ws-man-ci')?.checked),
          curseProtected: Boolean(container.querySelector('#ws-man-curse')?.checked),
          ailmentProtected: Boolean(container.querySelector('#ws-man-ailment')?.checked),
          recoveryReliant: Boolean(container.querySelector('#ws-man-recovery')?.checked),
          critBased: Boolean(container.querySelector('#ws-man-crit')?.checked),
          cooldownReliant: Boolean(container.querySelector('#ws-man-cd')?.checked)
        };
        persistAndReanalyze();
      };
      container.querySelectorAll('#ws-man-def, #ws-man-tier, #ws-man-overcap, #ws-man-ci, #ws-man-curse, #ws-man-ailment, #ws-man-recovery, #ws-man-crit, #ws-man-cd')
        .forEach(el => el.addEventListener('change', syncManual));

      // Compare bindings
      container.querySelector('#ws-compare-sort')?.addEventListener('change', e => {
        compareSortBy = e.target.value;
        render();
      });
      container.querySelector('#ws-clear-compare')?.addEventListener('click', () => {
        compareList = Storage.clearCompareList();
        render();
      });
      container.querySelector('#ws-seed-compare-samples')?.addEventListener('click', () => {
        for (const s of Context.getSampleWaystones().slice(0, 3)) {
          try {
            const parsed = Parser.parseWaystone(s.rawText);
            const res = Scoring.analyzeWaystone(parsed, { profileId: settings.profileId });
            compareList = Storage.addToCompare(res);
          } catch {}
        }
        render();
      });
      container.querySelectorAll('[data-ws-cmp-del]').forEach(b => {
        b.addEventListener('click', () => {
          compareList = Storage.removeCompareItem(b.dataset.wsCmpDel);
          render();
        });
      });
      container.querySelectorAll('[data-ws-cmp-open]').forEach(b => {
        b.addEventListener('click', () => {
          const item = compareList.find(x => x.id === b.dataset.wsCmpOpen);
          if (item) {
            activeView = 'analysis';
            runAnalysis(item.rawText, { saveHistory: false });
          }
        });
      });

      // Atlas & Tablets bindings
      container.querySelector('#ws-emotion-select')?.addEventListener('change', e => {
        settings.setup.liquidEmotionId = e.target.value;
        persistAndReanalyze();
      });
      container.querySelector('#ws-small-pack')?.addEventListener('change', e => {
        settings.setup.smallPackNodes = Math.max(0, Number(e.target.value) || 0);
        persistAndReanalyze();
      });
      container.querySelector('#ws-small-rarity')?.addEventListener('change', e => {
        settings.setup.smallRarityNodes = Math.max(0, Number(e.target.value) || 0);
        persistAndReanalyze();
      });
      container.querySelectorAll('.ws-notable-box').forEach(cb => {
        cb.addEventListener('change', () => {
          settings.setup.atlasNotableIds = [...container.querySelectorAll('.ws-notable-box')]
            .filter(x => x.checked).map(x => x.value);
          persistAndReanalyze();
        });
      });
      container.querySelector('#ws-preset-tablet-select')?.addEventListener('change', e => {
        const preset = Data.PRESET_TABLETS.find(t => t.id === e.target.value);
        if (preset && settings.setup.tablets.length < 4) {
          settings.setup.tablets.push({ ...preset, id: preset.id + '_' + Date.now() });
          persistAndReanalyze();
        }
      });
      container.querySelector('#ws-paste-tablet-clipboard')?.addEventListener('click', async () => {
        if (typeof deps.readClipboardWaystone === 'function') {
          const txt = await deps.readClipboardWaystone();
          if (txt && settings.setup.tablets.length < 4) {
            try {
              const tab = Context.parseTabletInput(txt);
              settings.setup.tablets.push(tab);
              persistAndReanalyze();
            } catch (err) {
              currentError = err?.message || 'Failed to parse Tablet text.';
              render();
            }
          }
        }
      });
      container.querySelectorAll('[data-ws-tab-del]').forEach(btn => {
        btn.addEventListener('click', () => {
          const idx = Number(btn.dataset.wsTabDel);
          settings.setup.tablets.splice(idx, 1);
          persistAndReanalyze();
        });
      });

      // History bindings
      container.querySelector('#ws-history-search')?.addEventListener('input', e => {
        historyQuery = e.target.value;
        renderHistoryListOnly();
      });
      container.querySelector('#ws-history-risk')?.addEventListener('change', e => {
        historyRiskFilter = e.target.value;
        renderHistoryListOnly();
      });
      container.querySelector('#ws-clear-history')?.addEventListener('click', () => {
        historyList = Storage.clearHistory();
        render();
      });
      bindHistoryListActions(container.querySelector('#ws-history-list-host'));
    }

    function init(hostEl) {
      container = hostEl || container || (typeof document !== 'undefined' ? document.getElementById('map-analyzer-root') : null);
      if (globalThis.poeCompanion?.getCraftingExchangeRates) {
        globalThis.poeCompanion.getCraftingExchangeRates().then(res => {
          if (res?.rates?.divine) {
            liveExchangeRates = res;
            const badge = container?.querySelector('#ws-rate-badge');
            if (badge) {
              badge.textContent = `1 Div ≈ ${Math.round(res.rates.divine)} Ex${res.rates.chaos ? ` · 1 Chaos ≈ ${Number(res.rates.chaos).toFixed(1)} Ex` : ''}`;
              badge.hidden = false;
            }
          }
        }).catch(() => {});
      }
      if ((!initialized || !currentAnalysis) && container) {
        initialized = true;
        runAnalysis(currentRawText || Context.getSampleWaystones()[0].rawText, { saveHistory: false });
      } else if (container) {
        render();
      }
    }

    function openExternalWaystone(rawText) {
      activeView = 'analysis';
      pasteDrawerOpen = false;
      if (!container && typeof document !== 'undefined') {
        container = document.getElementById('map-analyzer-root');
      }
      initialized = true;
      runAnalysis(rawText, { saveHistory: true });
    }

    return {
      init,
      render,
      runAnalysis,
      openExternalWaystone,
      getCurrentSettings: () => settings
    };
  }

  return {
    createMapAnalyzerWorkspace
  };
});
