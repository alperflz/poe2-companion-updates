(function () {
  'use strict';

  const api = window.poeCompanion;
  const Data = window.PoeWaystoneData;
  const Parser = window.PoeWaystoneParser;
  const Scoring = window.PoeWaystoneScoring;
  const Context = window.PoeWaystoneContext;
  const Pres = window.PoeWaystonePresentation;
  const Storage = window.PoeWaystoneStorage;

  const contentEl = document.getElementById('wo-content');
  const closeBtn = document.getElementById('wo-close');
  const openFullBtn = document.getElementById('wo-open-full');
  const openTradeBtn = document.getElementById('wo-open-trade');

  let currentRaw = '';

  function renderPayload(payload) {
    currentRaw = payload?.raw || '';
    if (payload?.error) {
      contentEl.innerHTML = `<div class="wo-verdict tone-danger"><strong>Unable to Read Waystone</strong><p>${Pres.esc(payload.error)}</p></div>`;
      return;
    }
    if (!currentRaw) {
      contentEl.innerHTML = `<div class="wo-empty">Hover a Waystone in PoE 2 and press Ctrl+D.</div>`;
      return;
    }
    try {
      const settings = Storage.loadSettings();
      const parsed = Parser.parseWaystone(currentRaw);
      const buildContext = Context.resolveBuildContext({
        mode: settings.buildMode,
        buildName: settings.targetBuildName,
        manualProfile: settings.manualProfile,
        getProfiles: () => {
          try { return JSON.parse(localStorage.getItem('poe2-profiles') || '[]'); } catch { return []; }
        },
        getTargetBuildData: name => {
          try {
            const p = JSON.parse(localStorage.getItem('poe2-planner-' + name) || 'null');
            const set = p?.equipmentSets?.[0];
            return p ? { buildName: name, slots: set?.primary || {}, skillsText: p.skills || '', passivesText: p.passives || '' } : null;
          } catch { return null; }
        }
      });

      const res = Scoring.analyzeWaystone(parsed, {
        profileId: settings.profileId,
        customWeights: settings.customWeights,
        buildContext,
        setup: settings.setup
      });

      const s = res.scores;
      const p = res.parsed;
      const revTxt = p.reviveStatus.explicitValue !== null
        ? `${p.reviveStatus.explicitValue} Revives`
        : (p.reviveStatus.estimatedValue !== null ? `~${p.reviveStatus.estimatedValue} Revives` : '');
      const topRisks = [
        ...(res.buildCompat.criticalConflicts || []).map(c => c.title),
        ...(res.synergy.dangerSynergies || []).map(x => x.title),
        ...(res.difficulty.hazards || []).slice(0, 3).map(h => h.cleanedLine)
      ].slice(0, 3);

      contentEl.innerHTML = `
        <section class="wo-header-card">
          <h1>${Pres.esc(p.displayPrimaryTitle)}</h1>
          <p class="wo-subtitle">${Pres.esc(p.displaySecondaryTitle)} · Profile: ${Pres.esc(res.profile.shortLabel)}</p>
          <div class="wo-pills">
            ${p.tier ? `<span class="wo-pill gold">Tier ${p.tier}</span>` : ''}
            ${res.valueTier && res.valueTier.grade !== 'N/A' ? `<span class="wo-pill gold">${Pres.esc(res.valueTier.grade)}-Tier</span>` : ''}
            <span class="wo-pill">${Pres.esc(p.rarity.toUpperCase())}${p.explicitModCount ? ` · ${p.explicitModCount} Mods` : ''}</span>
            ${p.corrupted ? '<span class="wo-pill danger">Corrupted</span>' : ''}
            ${p.unidentified ? '<span class="wo-pill warn">Unidentified</span>' : ''}
            ${res.reward.metrics.deliriumPercent ? `<span class="wo-pill purple">${res.reward.metrics.deliriumPercent}% Delirious</span>` : ''}
            ${revTxt ? `<span class="wo-pill ${res.difficulty.revivesResolved === 0 ? 'danger' : ''}">${Pres.esc(revTxt)}</span>` : ''}
          </div>
        </section>

        <section class="wo-kpi-grid">
          <div class="wo-kpi ${Pres.scoreToneClass(s.waystoneScore)}"><span>Waystone</span><strong>${Pres.formatScore(s.waystoneScore)}</strong></div>
          <div class="wo-kpi ${Pres.scoreToneClass(s.lootScore)}"><span>Loot</span><strong>${Pres.formatScore(s.lootScore)}</strong></div>
          <div class="wo-kpi ${Pres.scoreToneClass(s.difficultyScore, true)}"><span>Difficulty</span><strong>${Pres.formatScore(s.difficultyScore)}</strong></div>
          <div class="wo-kpi ${Pres.scoreToneClass(s.waystoneSustainScore)}"><span>Sustain</span><strong>${Pres.formatScore(s.waystoneSustainScore)}</strong></div>
          <div class="wo-kpi ${res.buildCompat.available ? Pres.scoreToneClass(s.buildCompatibilityScore) : ''}"><span>Build Fit</span><strong>${Pres.formatScore(s.buildCompatibilityScore)}</strong></div>
          <div class="wo-kpi ${Pres.riskBadgeClass(s.riskLevel)}"><span>Risk</span><strong>${Pres.esc(s.riskLevel)}</strong></div>
        </section>

        <section class="wo-verdict tone-${res.recommendation.tone}">
          <strong>${Pres.esc(res.recommendation.action)}</strong>
          <p>${Pres.esc(res.recommendation.headline)}</p>
        </section>

        <section class="wo-risk-box">
          <h3>Top Warnings &amp; Key Info (Confidence ${s.dataConfidence}%)</h3>
          <ul>
            ${topRisks.length ? topRisks.map(r => `<li>${Pres.esc(r)}</li>`).join('') : '<li>No severe hazards detected on this Waystone.</li>'}
            ${res.reward.metrics.areaItemRarity !== null ? `<li>Area Item Rarity: +${res.reward.metrics.areaItemRarity}%</li>` : ''}
            ${res.reward.metrics.packSize !== null ? `<li>Pack Size: +${res.reward.metrics.packSize}%</li>` : ''}
            ${res.reward.metrics.waystoneDropChance !== null ? `<li>Waystone Drop Chance: +${res.reward.metrics.waystoneDropChance}%</li>` : ''}
          </ul>
        </section>
      `;
    } catch (err) {
      contentEl.innerHTML = `<div class="wo-verdict tone-danger"><strong>Parse Error</strong><p>${Pres.esc(err?.message || 'Could not parse Waystone.')}</p></div>`;
    }
  }

  closeBtn?.addEventListener('click', () => api?.hideOverlay?.());
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') api?.hideOverlay?.();
  });
  openFullBtn?.addEventListener('click', () => {
    if (currentRaw) api?.openWaystoneInAnalyzer?.(currentRaw);
  });
  openTradeBtn?.addEventListener('click', () => {
    if (currentRaw) api?.loadTradeItem?.({ raw: currentRaw, forceTrade: true });
  });

  api?.onWaystoneOverlayState?.(renderPayload);
  if (window.PoeI18n) {
    window.PoeI18n.installObserver();
    api?.onLanguageChanged?.(st => window.PoeI18n.setLanguage(st.language, st.preference));
    api?.getLanguage?.().then(st => window.PoeI18n.setLanguage(st.language, st.preference)).catch(() => {});
  }
})();
