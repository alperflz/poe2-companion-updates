(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./waystone-parser'), require('./waystone-data'));
  } else {
    root.PoeWaystoneContext = factory(root.PoeWaystoneParser, root.PoeWaystoneData);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Parser, Data) {
  'use strict';

  const UPGRADE_SESSION_KEY = 'poe2-upgrade-finder-session-v1';
  const UPGRADE_SNAPSHOT_KEY = 'poe2-upgrade-current-snapshots-v1';

  function loadCurrentGearSnapshot() {
    try {
      const raw = localStorage.getItem(UPGRADE_SESSION_KEY);
      const parsed = raw ? JSON.parse(raw) : null;
      const slots = parsed?.currentEquipment && typeof parsed.currentEquipment === 'object'
        ? parsed.currentEquipment
        : {};
      if (Object.keys(slots).filter(k => Boolean(slots[k])).length) {
        return { slots, source: 'upgrade_session' };
      }
      const snapRaw = localStorage.getItem(UPGRADE_SNAPSHOT_KEY);
      const snapArr = snapRaw ? JSON.parse(snapRaw) : [];
      if (Array.isArray(snapArr) && snapArr[0]?.equipment) {
        return { slots: snapArr[0].equipment, source: snapArr[0].name || 'saved_snapshot' };
      }
    } catch {}
    return { slots: {}, source: 'empty' };
  }

  function resolveBuildContext({ mode, buildName, manualProfile, getProfiles, getTargetBuildData }) {
    let ctx;
    if (mode === 'generic') {
      ctx = { mode: 'generic' };
    } else if (mode === 'manual') {
      ctx = { mode: 'manual', manualProfile: manualProfile || {} };
    } else if (mode === 'current_gear') {
      const snap = loadCurrentGearSnapshot();
      ctx = {
        mode: 'current_gear',
        slots: snap.slots,
        buildName: 'Current Equipped Gear',
        snapshotSource: snap.source
      };
    } else {
      // target_build / saved_build
      const profiles = typeof getProfiles === 'function' ? (getProfiles() || []) : [];
      const targetName = buildName || profiles[0]?.name || '';
      const data = typeof getTargetBuildData === 'function' ? getTargetBuildData(targetName) : null;
      if (!data) {
        ctx = { mode: 'target_build', buildName: targetName, slots: {}, keystones: [] };
      } else {
        ctx = {
          mode: 'target_build',
          buildName: targetName || data.buildName || 'Saved Build',
          variantId: data.variantId || '',
          slots: data.slots || {},
          keystones: data.keystones || [],
          skillsText: data.skillsText || '',
          passivesText: data.passivesText || ''
        };
      }
    }
    const slots = ctx.slots || {};
    const slotSig = Object.keys(slots).sort().map(k => {
      const it = slots[k];
      return it ? `${k}=${it.name || ''}:${it.baseType || ''}:${(it.mods || []).length}` : '';
    }).filter(Boolean).join(';');
    const ksSig = Array.isArray(ctx.keystones) ? [...ctx.keystones].sort().join(',') : '';
    ctx.signature = `${ctx.mode}:${ctx.buildName || ''}:${ctx.variantId || ''}:${ksSig}:${slotSig}`;
    return ctx;
  }

  function parseTabletInput(raw) {
    const parsed = Parser.parseWaystone(raw, { allowFallbackParse: true });
    const lines = (parsed.sourceAffixes || []).map(a => a.cleanedText).filter(Boolean);
    const implicits = (parsed.sourceAffixes || []).filter(a => a.sourceTag === 'implicit').map(a => a.cleanedText);
    const explicits = (parsed.sourceAffixes || []).filter(a => a.sourceTag !== 'implicit').map(a => a.cleanedText);
    return {
      id: 'tab_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
      name: parsed.name || parsed.baseType || 'Precursor Tablet',
      baseType: parsed.baseType || 'Precursor Tablet',
      uses: parsed.headerStats?.usesRemaining ?? null,
      implicits: implicits.length ? implicits : [],
      explicits: explicits.length ? explicits : lines,
      rawText: raw
    };
  }

  function getSampleWaystones() {
    return [
      {
        id: 'sample_juiced_t15',
        label: 'T15 Juiced High-Risk',
        rawText: [
          'Item Class: Waystones',
          'Rarity: Rare',
          'Doomspire Echo',
          'Waystone (Tier 15)',
          '--------',
          'Waystone Tier: 15',
          'Monster Level: 79',
          'Item Rarity: +48% (augmented)',
          'Monster Pack Size: +27% (augmented)',
          'Rare Monsters: +42% (augmented)',
          'Waystone Drop Chance: +185% (augmented)',
          'Revives Available: 2',
          '--------',
          'Item Level: 79',
          '--------',
          '18% increased Rarity of Items found in Map',
          '12% increased Pack Size in Map',
          'Map has 42% increased number of Rare Monsters',
          'Rare Monsters have 1 additional Modifier',
          'Monsters deal 17% of Damage as Extra Cold',
          '-7% maximum Player Resistances',
          'Map contains 1 additional Abyss'
        ].join('\n')
      },
      {
        id: 'sample_deadly_corrupted_t16',
        label: 'T16 Delirious Deadly (0 Revives)',
        rawText: [
          'Item Class: Waystones',
          'Rarity: Rare',
          'Blighted Citadel',
          'Waystone (Tier 16)',
          '--------',
          'Waystone Tier: 16',
          'Monster Level: 80',
          'Item Rarity: +64% (augmented)',
          'Monster Pack Size: +34% (augmented)',
          'Waystone Drop Chance: +245% (augmented)',
          'Revives Available: 0',
          '--------',
          'Item Level: 80',
          '--------',
          'Players in Area are 25% Delirious (enchant)',
          '--------',
          'Monsters have 14% increased Attack, Cast and Movement Speed',
          'Monsters have 225% increased Critical Hit Chance',
          'Monsters have +24% to Critical Damage Bonus',
          'Monsters fire 3 additional Projectiles',
          'Players have 38% less Recovery Rate of Life and Energy Shield',
          'Players are periodically Cursed with Temporal Chains',
          '--------',
          'Corrupted'
        ].join('\n')
      },
      {
        id: 'sample_safe_sustain_t14',
        label: 'T14 Safe Waystone Sustain',
        rawText: [
          'Item Class: Waystones',
          'Rarity: Rare',
          'Gilded Haven',
          'Waystone (Tier 14)',
          '--------',
          'Waystone Tier: 14',
          'Monster Level: 78',
          'Item Rarity: +24% (augmented)',
          'Monster Pack Size: +18% (augmented)',
          'Magic Monsters: +35% (augmented)',
          'Waystone Drop Chance: +150% (augmented)',
          'Revives Available: 4',
          '--------',
          'Item Level: 78',
          '--------',
          '24% increased Rarity of Items found in Map',
          '18% increased Pack Size in Map',
          'Map has 35% increased Magic Monsters',
          '150% increased Quantity of Waystones found in Map',
          'Map has 40% increased chance to contain Shrines',
          'Map has 30% increased chance to contain Strongboxes'
        ].join('\n')
      },
      {
        id: 'sample_unidentified_t15',
        label: 'T15 Unidentified',
        rawText: [
          'Item Class: Waystones',
          'Rarity: Rare',
          'Waystone (Tier 15)',
          '--------',
          'Waystone Tier: 15',
          'Monster Level: 79',
          '--------',
          'Item Level: 79',
          '--------',
          'Unidentified'
        ].join('\n')
      }
    ];
  }

  return {
    loadCurrentGearSnapshot,
    resolveBuildContext,
    parseTabletInput,
    getSampleWaystones
  };
});
