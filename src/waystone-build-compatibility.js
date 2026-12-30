(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.PoeWaystoneBuildCompat = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function extractTraitsFromBuild(context) {
    const mode = context?.mode || 'generic';
    if (mode === 'generic') {
      return {
        mode: 'generic',
        sourceLabel: 'Build-Agnostic (Generic)',
        hasPersonalData: false,
        verifiedTraits: {},
        missingFields: ['Character Defence Layer', 'Resistance Cushion', 'Curse & Ailment Mitigation', 'Damage Type / Recovery Style']
      };
    }

    if (mode === 'manual') {
      const m = context.manualProfile || {};
      const traits = {
        defenseStyle: m.defenseStyle || null,
        chaosImmune: typeof m.chaosImmune === 'boolean' ? m.chaosImmune : null,
        overcapResMargin: Number.isFinite(Number(m.overcapResMargin)) ? Number(m.overcapResMargin) : null,
        curseProtected: typeof m.curseProtected === 'boolean' ? m.curseProtected : null,
        ailmentProtected: typeof m.ailmentProtected === 'boolean' ? m.ailmentProtected : null,
        recoveryReliant: typeof m.recoveryReliant === 'boolean' ? m.recoveryReliant : null,
        critBased: typeof m.critBased === 'boolean' ? m.critBased : null,
        cooldownReliant: typeof m.cooldownReliant === 'boolean' ? m.cooldownReliant : null,
        comfortTier: Number.isFinite(Number(m.comfortTier)) ? Number(m.comfortTier) : null
      };
      const missingFields = [];
      if (!traits.defenseStyle) missingFields.push('Primary Defence Layer');
      if (traits.overcapResMargin === null) missingFields.push('Elemental Resistance Overcap');
      if (traits.chaosImmune === null) missingFields.push('Chaos Immunity / Chaos Res');
      return {
        mode: 'manual',
        sourceLabel: m.label || 'Manual Character Profile',
        hasPersonalData: true,
        verifiedTraits: traits,
        missingFields
      };
    }

    // Current Gear Snapshot OR Saved / Target Build
    const slots = context?.slots || {};
    const slotItems = Object.values(slots).filter(Boolean);
    const keystones = Array.isArray(context?.keystones) ? context.keystones.map(k => String(k).toLowerCase()) : [];
    const skillsText = String(context?.skillsText || '');
    const passivesText = String(context?.passivesText || '');
    const combinedModText = slotItems.flatMap(it => [
      ...(it?.mods || []),
      ...(it?.rawText ? it.rawText.split(/\r?\n/) : [])
    ]).join('\n') + '\n' + passivesText + '\n' + skillsText;

    const missingFields = [];
    if (!slotItems.length && !skillsText && !passivesText) {
      missingFields.push('No equipment or passive data found in selected source');
      return {
        mode,
        sourceLabel: mode === 'current_gear' ? 'Current Equipment Snapshot (Empty)' : (context?.buildName ? `Target Build: ${context.buildName}` : 'Target Build (Empty)'),
        hasPersonalData: false,
        verifiedTraits: {},
        missingFields
      };
    }

    let esItems = 0;
    let armourItems = 0;
    let evasionItems = 0;
    let totalEleResFound = 0;
    let totalChaosResFound = 0;
    let hasLifeRegen = false;
    let hasLeech = false;

    for (const it of slotItems) {
      const def = it.defences || {};
      const cls = String(it.itemClass || it.type || '').toLowerCase();
      if ((def.energyShield || 0) > 40) esItems++;
      if ((def.armour || 0) > 80) armourItems++;
      if ((def.evasion || 0) > 80) evasionItems++;
      if (/energy shield/i.test(cls)) esItems++;

      for (const m of (it.mods || [])) {
        const s = String(m || '');
        const fireM = /([+-]?\d+)% to Fire Resistance/i.exec(s);
        const coldM = /([+-]?\d+)% to Cold Resistance/i.exec(s);
        const lightM = /([+-]?\d+)% to Lightning Resistance/i.exec(s);
        const allM = /([+-]?\d+)% to all Elemental Resistances/i.exec(s);
        const chaosM = /([+-]?\d+)% to Chaos Resistance/i.exec(s);
        if (fireM) totalEleResFound += Number(fireM[1]);
        if (coldM) totalEleResFound += Number(coldM[1]);
        if (lightM) totalEleResFound += Number(lightM[1]);
        if (allM) totalEleResFound += Number(allM[1]) * 3;
        if (chaosM) totalChaosResFound += Number(chaosM[1]);
        if (/regenerate .*life|life regeneration rate/i.test(s)) hasLifeRegen = true;
        if (/leech/i.test(s)) hasLeech = true;
      }
    }

    const ci = keystones.some(k => k.includes('chaos inoculation')) || /Chaos Inoculation/i.test(combinedModText);
    const mom = keystones.some(k => k.includes('mind over matter')) || /Mind Over Matter/i.test(combinedModText);
    const critSignals = /\bcritical\b|\bcrit\b|malice|cast on crit/i.test(combinedModText);
    const curseSignals = /blasphemy|conductivity|flammability|hypothermia|despair|enfeeble|temporal chains/i.test(skillsText);
    const cooldownSignals = /\bcooldown\b|blink|warcry|grenade/i.test(skillsText);

    let defenseStyle = null;
    if (ci || (esItems >= 2 && esItems >= armourItems && esItems >= evasionItems)) defenseStyle = 'es';
    else if (armourItems >= 2 && armourItems >= evasionItems) defenseStyle = 'armour';
    else if (evasionItems >= 2) defenseStyle = 'evasion';
    else if (mom) defenseStyle = 'hybrid';

    if (!defenseStyle) missingFields.push('Primary Defence Layer (insufficient gear bases)');
    if (slotItems.length < 6) missingFields.push(`Only ${slotItems.length} gear slots verified (Resistances & EHP partial)`);
    if (!passivesText && !keystones.length) missingFields.push('Passive Tree keystones not verified');

    const sourcePrefix = mode === 'current_gear' ? 'Current Equipped Gear' : `Target Build (${context.buildName || 'Saved'})`;
    return {
      mode,
      sourceLabel: sourcePrefix,
      hasPersonalData: true,
      verifiedTraits: {
        defenseStyle,
        chaosImmune: ci ? true : (totalChaosResFound > 0 ? false : null),
        chaosResFromGear: totalChaosResFound || null,
        eleResSumFromGear: totalEleResFound || null,
        recoveryReliant: (ci || hasLifeRegen || hasLeech) ? true : null,
        critBased: critSignals ? true : null,
        curseReliant: curseSignals ? true : null,
        cooldownReliant: cooldownSignals ? true : null,
        comfortTier: null
      },
      missingFields
    };
  }

function computeBuildSignature(context) {
    const mode = context?.mode || 'generic';
    if (mode === 'generic') return 'generic';
    if (mode === 'manual') {
      const m = context?.manualProfile || {};
      return 'manual:' + [
        m.label || '', m.defenseStyle || '', String(m.chaosImmune),
        String(m.overcapResMargin), String(m.curseProtected), String(m.ailmentProtected),
        String(m.recoveryReliant), String(m.critBased), String(m.cooldownReliant), String(m.comfortTier)
      ].join('|');
    }
    const slots = context?.slots || {};
    const slotSig = Object.keys(slots).sort().map(k => {
      const it = slots[k];
      if (!it) return '';
      return `${k}=${it.name || ''}:${it.baseType || ''}:${(it.mods || []).length}`;
    }).filter(Boolean).join(';');
    const ksSig = Array.isArray(context?.keystones) ? [...context.keystones].sort().join(',') : '';
    return `${mode}:${context?.buildName || ''}:${context?.variantId || ''}:${ksSig}:${slotSig}`;
  }

  function collectSourceModsByTags(parsed, tagsList = []) {
    const want = new Set(Array.isArray(tagsList) ? tagsList : [tagsList]);
    const out = [];
    for (const ef of (parsed?.allEffects || [])) {
      if (!ef?.matched || !Array.isArray(ef.tags)) continue;
      if (ef.tags.some(t => want.has(t))) {
        const line = String(ef.cleanedLine || ef.rawLine || '').trim();
        if (line && !out.includes(line)) out.push(line);
      }
    }
    return out;
  }

  function evaluateBuildCompatibility(parsed, difficultyResult, buildContext = { mode: 'generic' }) {
    const profile = extractTraitsFromBuild(buildContext);
    const buildSignature = buildContext?.signature || computeBuildSignature(buildContext);

    if (!parsed || parsed.unidentified) {
      return {
        available: false,
        mode: profile.mode,
        buildName: buildContext?.buildName || '',
        sourceLabel: profile.sourceLabel,
        signature: buildSignature,
        compatibilityScore: null,
        verdict: parsed?.unidentified ? 'Unknown (Unidentified)' : 'Unknown',
        criticalConflicts: [],
        manageableWarnings: [],
        favorableTraits: [],
        missingDataNotes: profile.missingFields
      };
    }

    if (!profile.hasPersonalData) {
      return {
        available: false,
        mode: profile.mode,
        buildName: buildContext?.buildName || '',
        sourceLabel: profile.sourceLabel,
        signature: buildSignature,
        compatibilityScore: null,
        verdict: profile.mode === 'generic'
          ? 'Generic Mode (No Build Linked)'
          : 'Incomplete Character Data (Cannot Score)',
        criticalConflicts: [],
        manageableWarnings: (difficultyResult?.hazards || []).slice(0, 3).map(h => ({
          title: h.name,
          detail: `${h.cleanedLine} — evaluate against your character defences.`,
          severity: h.severity,
          sourceMods: h.cleanedLine ? [h.cleanedLine] : []
        })),
        favorableTraits: [],
        missingDataNotes: profile.missingFields
      };
    }

    const traits = profile.verifiedTraits;
    const tags = new Set((parsed.allEffects || []).filter(e => e.matched).flatMap(e => e.tags || []));
    const criticalConflicts = [];
    const manageableWarnings = [];
    const favorableTraits = [];
    let score = 100;

    // 1. Recovery Rate penalty vs Recovery/ES reliant builds
    if (tags.has('less_recovery')) {
      const srcMods = collectSourceModsByTags(parsed, ['less_recovery']);
      if (traits.defenseStyle === 'es' || traits.recoveryReliant) {
        score -= 26;
        criticalConflicts.push({
          title: 'Less Recovery Rate vs ES / Recovery Build',
          detail: '40% less Life & ES recovery cripples regeneration, leech, and Energy Shield recharge/sustain.',
          severity: 'critical',
          sourceMods: srcMods
        });
      } else {
        score -= 12;
        manageableWarnings.push({
          title: 'Reduced Life/ES Recovery Rate',
          detail: 'Noticeable recovery drop; keep Life/Mana flasks ready.',
          severity: 'moderate',
          sourceMods: srcMods
        });
      }
    }

    // 2. Ignited Ground vs Energy Shield
    if (tags.has('ignited_ground') && traits.defenseStyle === 'es') {
      score -= 16;
      manageableWarnings.push({
        title: 'Ignited Ground vs Energy Shield',
        detail: 'Continuous Ignited Ground ticks interrupt Energy Shield Recharge start.',
        severity: 'high',
        sourceMods: collectSourceModsByTags(parsed, ['ignited_ground'])
      });
    }

    // 3. Chaos Damage vs CI vs Low Chaos Res
    if (tags.has('extra_chaos') || tags.has('monster_poison')) {
      const srcMods = collectSourceModsByTags(parsed, ['extra_chaos', 'monster_poison']);
      if (traits.chaosImmune === true) {
        favorableTraits.push({
          title: 'Chaos Inoculation Counters Extra Chaos & Poison',
          detail: 'Chaos Inoculation renders Monster Extra Chaos Damage and Poison Hits harmless.',
          sourceMods: srcMods
        });
      } else if (traits.chaosResFromGear !== null && traits.chaosResFromGear < 35) {
        score -= 20;
        criticalConflicts.push({
          title: 'Low Chaos Resistance vs Extra Chaos / Poison',
          detail: `Verified gear shows +${traits.chaosResFromGear}% Chaos Res; chaos damage spikes pose severe risk.`,
          severity: 'critical',
          sourceMods: srcMods
        });
      } else {
        score -= 10;
        manageableWarnings.push({
          title: 'Chaos / Poison Exposure',
          detail: 'Verify Chaos Resistance cap before rushing dense Poison/Extra Chaos packs.',
          severity: 'moderate',
          sourceMods: srcMods
        });
      }
    }

    // 4. Max Res Penalty & Elemental Weakness
    if (tags.has('player_max_res_penalty') || tags.has('curse_ele_weakness')) {
      const both = tags.has('player_max_res_penalty') && tags.has('curse_ele_weakness');
      const srcMods = collectSourceModsByTags(parsed, ['player_max_res_penalty', 'curse_ele_weakness']);
      if (Number.isFinite(traits.overcapResMargin)) {
        if (traits.overcapResMargin < 25 && tags.has('curse_ele_weakness')) {
          score -= 24;
          criticalConflicts.push({
            title: 'Insufficient Resistance Overcap vs Elemental Weakness',
            detail: `Overcap margin (+${traits.overcapResMargin}%) cannot absorb Elemental Weakness safely.`,
            severity: 'critical',
            sourceMods: srcMods
          });
        } else {
          favorableTraits.push({
            title: 'Healthy Resistance Overcap',
            detail: `+${traits.overcapResMargin}% overcap absorbs Elemental Weakness well.`,
            sourceMods: srcMods
          });
          if (tags.has('player_max_res_penalty')) score -= 12;
        }
      } else {
        score -= both ? 22 : 12;
        manageableWarnings.push({
          title: both ? '-Max Player Res + Elemental Weakness' : 'Elemental Resistance Pressure',
          detail: 'Overcap cushion not fully verified — ensure resistances stay capped against boss/rare elemental hits.',
          severity: both ? 'critical' : 'high',
          sourceMods: srcMods
        });
      }
    }

    // 5. Monster Armour Break vs Armour Build
    if (tags.has('armour_break') && traits.defenseStyle === 'armour') {
      score -= 16;
      manageableWarnings.push({
        title: 'Monsters Break Armour vs Armour Stacker',
        detail: 'Your physical mitigation drops rapidly on sustained physical hits.',
        severity: 'high',
        sourceMods: collectSourceModsByTags(parsed, ['armour_break'])
      });
    }

    // 6. Monster Accuracy vs Evasion Build
    if (tags.has('evasion_counter') && traits.defenseStyle === 'evasion') {
      score -= 14;
      manageableWarnings.push({
        title: 'Increased Monster Accuracy vs Evasion',
        detail: 'Lowers effective evade chance in dense packs.',
        severity: 'moderate',
        sourceMods: collectSourceModsByTags(parsed, ['evasion_counter'])
      });
    }

    // 7. Less Curse Effect vs Curse-reliant Build
    if (tags.has('curse_counter') && traits.curseReliant) {
      score -= 14;
      manageableWarnings.push({
        title: 'Less Curse Effect on Monsters',
        detail: 'Your detected Curse/Hex setup loses up to half its effectiveness.',
        severity: 'moderate',
        sourceMods: collectSourceModsByTags(parsed, ['curse_counter'])
      });
    }

    // 8. Crit Damage Reduction vs Crit Build
    if (tags.has('crit_counter') && traits.critBased) {
      score -= 15;
      manageableWarnings.push({
        title: 'Monsters Take Reduced Extra Crit Damage',
        detail: 'Significantly slows down Crit-scaled Rare and Boss kills.',
        severity: 'moderate',
        sourceMods: collectSourceModsByTags(parsed, ['crit_counter'])
      });
    }

    // 9. Cooldown Recovery Penalty
    if (tags.has('cooldown') && traits.cooldownReliant) {
      score -= 14;
      manageableWarnings.push({
        title: 'Less Cooldown Recovery Rate vs Cooldown Skills',
        detail: 'Affects mobility (Blink), Warcries, or cooldown-gated skills.',
        severity: 'moderate',
        sourceMods: collectSourceModsByTags(parsed, ['cooldown'])
      });
    }

    // 10. Curse / Ailment Protections
    if ((tags.has('curse_temp_chains') || tags.has('curse_ele_weakness') || tags.has('curse_enfeeble')) && traits.curseProtected === true) {
      score += 4;
      favorableTraits.push({
        title: 'Curse Mitigation Neutralizes Periodic Map Curses',
        detail: 'Map curses turn into low-risk bonus loot/sustain modifiers.'
      });
    }
    if ((tags.has('chilled_ground') || tags.has('shocked_ground') || tags.has('freeze_risk') || tags.has('shock_risk')) && traits.ailmentProtected === true) {
      favorableTraits.push({
        title: 'Ailment Mitigation Handles Ground & Hit Ailments',
        detail: 'Elemental ground patches are manageable for your build.'
      });
    }

    // 11. Manual tier comfort check
    if (Number.isFinite(traits.comfortTier) && parsed.tier && parsed.tier > traits.comfortTier + 1) {
      const diff = parsed.tier - traits.comfortTier;
      score -= Math.min(25, diff * 7);
      criticalConflicts.push({
        title: `Tier ${parsed.tier} Exceeds Comfort Tier (${traits.comfortTier})`,
        detail: `Monster Level ${parsed.areaLevel || '?'} sits ${diff} tier(s) above your configured comfort level.`,
        severity: 'high',
        sourceMods: [`Waystone Tier: ${parsed.tier} (Area Level ${parsed.areaLevel || '?'})`]
      });
    }

    if (profile.mode === 'target_build') {
      profile.missingFields.unshift('Evaluated against Target Build profile (verify your Current Equipped Gear matches these defences before running).');
    }

    const clamped = Math.max(0, Math.min(100, Math.round(score)));
    let verdict = 'Strong Fit';
    if (clamped < 45 || criticalConflicts.length >= 2) verdict = 'Poor Fit — High Conflict';
    else if (clamped < 70 || criticalConflicts.length === 1) verdict = 'Caution — Check Conflicts';
    else if (clamped < 85) verdict = 'Runnable with Care';

    return {
      available: true,
      mode: profile.mode,
      buildName: buildContext?.buildName || '',
      sourceLabel: profile.sourceLabel,
      signature: buildSignature,
      compatibilityScore: clamped,
      verdict,
      criticalConflicts,
      manageableWarnings,
      favorableTraits,
      missingDataNotes: profile.missingFields
    };
  }

  return {
    extractTraitsFromBuild,
    evaluateBuildCompatibility,
    computeBuildSignature
  };
});
