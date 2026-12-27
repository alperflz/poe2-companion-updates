(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.PoeWaystonePresentation = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function esc(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function formatScore(val) {
    return Number.isFinite(val) ? String(Math.round(val)) : 'N/A';
  }

  function scoreToneClass(val, invertDanger = false) {
    if (!Number.isFinite(val)) return 'tone-muted';
    if (invertDanger) {
      if (val >= 72) return 'tone-critical';
      if (val >= 50) return 'tone-high';
      if (val >= 28) return 'tone-moderate';
      return 'tone-positive';
    }
    if (val >= 75) return 'tone-positive';
    if (val >= 55) return 'tone-gold';
    if (val >= 35) return 'tone-moderate';
    return 'tone-critical';
  }

  function riskBadgeClass(riskLevel) {
    const r = String(riskLevel || '').toLowerCase();
    if (r.includes('deadly')) return 'tone-critical';
    if (r.includes('high')) return 'tone-high';
    if (r.includes('moderate')) return 'tone-moderate';
    if (r.includes('safe')) return 'tone-positive';
    return 'tone-muted';
  }

  function affixTypeLabel(affixType) {
    const map = {
      prefix: 'Prefix',
      suffix: 'Suffix',
      implicit: 'Implicit',
      enchant: 'Delirium / Enchant',
      desecrated: 'Desecrated',
      fractured: 'Fractured',
      corrupted: 'Corrupted',
      crafted: 'Crafted',
      unknown: 'Unknown'
    };
    return map[affixType] || affixType || 'Modifier';
  }

  function impactBadgeForAffix(affix) {
    const effects = affix?.effects || [];
    if (!affix?.matched && !affix?.partiallyMatched) {
      return { label: 'Unrecognized', cls: 'tone-muted' };
    }
    const hasDanger = effects.some(e => ['offensive', 'player_debuff', 'defensive'].includes(e.difficultyClass));
    const hasReward = effects.some(e => e.rewardClass && e.rewardClass !== 'none');
    if (hasDanger && hasReward) return { label: 'Trade-off', cls: 'tone-moderate' };
    if (hasDanger) return { label: 'Danger / Scaling', cls: 'tone-high' };
    if (hasReward) return { label: 'Beneficial', cls: 'tone-positive' };
    return { label: 'Neutral', cls: 'tone-muted' };
  }

  function formatRollQuality(rollQuality) {
    if (!rollQuality || !rollQuality.available) {
      if (rollQuality?.fixedValue) return `Fixed (${rollQuality.min})`;
      return 'N/A (No verified range)';
    }
    return `${rollQuality.rollPercentile}% [${rollQuality.min}–${rollQuality.max}]`;
  }

  function formatOptionalPct(val, emptyText = 'Not stated') {
    return Number.isFinite(val) ? `${val >= 0 ? '+' : ''}${val}%` : emptyText;
  }

  return {
    esc,
    formatScore,
    scoreToneClass,
    riskBadgeClass,
    affixTypeLabel,
    impactBadgeForAffix,
    formatRollQuality,
    formatOptionalPct
  };
});
