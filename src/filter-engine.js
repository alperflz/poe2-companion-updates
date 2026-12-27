(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.PoeFilterEngine = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const FILTER_CATEGORIES = [
    { id: 'currency', label: 'Currency' },
    { id: 'crafting', label: 'Crafting Materials' },
    { id: 'essences_omens', label: 'Essences & Omens' },
    { id: 'gems', label: 'Gems' },
    { id: 'runes', label: 'Runes & Socketables' },
    { id: 'waystones', label: 'Waystones' },
    { id: 'tablets', label: 'Tablets' },
    { id: 'keys', label: 'Boss & Content Keys' },
    { id: 'weapons', label: 'Weapons' },
    { id: 'body_armours', label: 'Body Armours' },
    { id: 'helmets', label: 'Helmets' },
    { id: 'gloves', label: 'Gloves' },
    { id: 'boots', label: 'Boots' },
    { id: 'offhand', label: 'Shields & Off-Hand' },
    { id: 'rings', label: 'Rings' },
    { id: 'amulets', label: 'Amulets' },
    { id: 'belts', label: 'Belts' },
    { id: 'uniques', label: 'Unique Items' },
    { id: 'jewels', label: 'Jewels' },
    { id: 'flasks_charms', label: 'Flasks & Charms' },
    { id: 'campaign', label: 'Campaign Gear' },
    { id: 'league', label: 'League Items' },
    { id: 'quest', label: 'Quest & Special Items' },
    { id: 'other', label: 'Other / Unclassified' }
  ];

  const STRICTNESS_PROFILES = [
    { id: 'campaign', label: 'Campaign', desc: 'Broad visibility for leveling & early gear' },
    { id: 'regular', label: 'Regular', desc: 'Default Conquerors V3.9 balance' },
    { id: 'semi-strict', label: 'Semi-Strict', desc: 'Hides weak white/magic bases and low scrolls' },
    { id: 'strict', label: 'Strict', desc: 'Endgame mapping focus; hides clutter gear & low flasks' },
    { id: 'very-strict', label: 'Very Strict', desc: 'Fast endgame farming; keeps high currency & top bases' },
    { id: 'ultra-strict', label: 'Ultra Strict', desc: 'High-investment speed clear; S/A-tier drops only' },
    { id: 'currency-focus', label: 'Currency Focus', desc: 'Highlights all Currency, Omens & Keys; hides extra gear' },
    { id: 'craft-hunter', label: 'Craft Hunter', desc: 'Highlights high-iLvl Crafting Bases & Soul Cores' },
    { id: 'build-focus', label: 'Build Focus', desc: 'Prioritizes your active Build Planner gear & bases' },
    { id: 'custom', label: 'Custom', desc: 'Follows your exact manual rule customizations' }
  ];

  const THEME_PRESETS = [
    { id: 'stier', label: 'S-Tier White / Red', textColor: [180, 18, 38, 255], borderColor: [180, 18, 38, 255], bgColor: [255, 255, 255, 255], fontSize: 45, soundId: 6, soundVol: 240, minimapIcon: '0 Red Star', beam: 'Red' },
    { id: 'high_gold', label: 'High Priority Gold', textColor: [255, 240, 184, 255], borderColor: [255, 204, 90, 255], bgColor: [38, 26, 12, 255], fontSize: 42, soundId: 4, soundVol: 200, minimapIcon: '1 Yellow Diamond', beam: 'Yellow Temp' },
    { id: 'valuable_currency', label: 'Valuable Currency', textColor: [255, 244, 194, 255], borderColor: [228, 193, 136, 255], bgColor: [89, 64, 25, 255], fontSize: 41, soundId: 2, soundVol: 180, minimapIcon: '1 Yellow Circle', beam: 'Yellow Temp' },
    { id: 'standard_currency', label: 'Standard Currency', textColor: [255, 255, 255, 255], borderColor: [125, 145, 175, 255], bgColor: [36, 46, 62, 255], fontSize: 36, soundId: 1, soundVol: 130, minimapIcon: '', beam: '' },
    { id: 'crafting_purple', label: 'Crafting Purple', textColor: [255, 235, 250, 255], borderColor: [243, 154, 250, 255], bgColor: [78, 22, 64, 255], fontSize: 40, soundId: 12, soundVol: 180, minimapIcon: '2 Purple Diamond', beam: 'Purple Temp' },
    { id: 'build_blue', label: 'Build Target Blue', textColor: [220, 244, 255, 255], borderColor: [96, 188, 255, 255], bgColor: [16, 40, 66, 255], fontSize: 43, soundId: 3, soundVol: 190, minimapIcon: '1 Cyan Star', beam: 'Cyan Temp' },
    { id: 'endgame', label: 'Endgame Maps & Tablets', textColor: [255, 232, 195, 255], borderColor: [232, 140, 74, 255], bgColor: [44, 24, 16, 255], fontSize: 41, soundId: 5, soundVol: 190, minimapIcon: '1 Orange Hexagon', beam: 'Orange Temp' },
    { id: 'rare_equip', label: 'Rare Equipment', textColor: [255, 255, 119, 255], borderColor: [220, 196, 75, 255], bgColor: [48, 42, 16, 255], fontSize: 38, soundId: 0, soundVol: 0, minimapIcon: '', beam: '' },
    { id: 'unique_equip', label: 'Unique Equipment', textColor: [255, 185, 115, 255], borderColor: [215, 110, 42, 255], bgColor: [48, 20, 10, 255], fontSize: 42, soundId: 6, soundVol: 210, minimapIcon: '0 Brown Star', beam: 'Brown' },
    { id: 'utility', label: 'Utility & Flasks', textColor: [195, 232, 224, 255], borderColor: [75, 165, 150, 255], bgColor: [18, 36, 36, 255], fontSize: 35, soundId: 0, soundVol: 0, minimapIcon: '', beam: '' },
    { id: 'muted', label: 'Muted / Minimal', textColor: [152, 160, 175, 255], borderColor: [60, 66, 78, 255], bgColor: [18, 20, 26, 210], fontSize: 28, soundId: 0, soundVol: 0, minimapIcon: '', beam: '' }
  ];

  const KNOWN_CONDITIONS = new Set([
    'Class', 'BaseType', 'Rarity', 'ItemLevel', 'AreaLevel', 'DropLevel', 'Quality',
    'Identified', 'Corrupted', 'TwiceCorrupted', 'Mirrored', 'FracturedItem',
    'Sockets', 'StackSize', 'WaystoneTier', 'GemLevel', 'HasExplicitMod',
    'UnidentifiedItemTier', 'AlwaysShow', 'Height', 'Width', 'LinkedSockets',
    'BaseDefencePercentile', 'BaseArmour', 'BaseEvasion', 'BaseEnergyShield',
    'SocketGroup', 'Replica', 'AnyEnchantment', 'HasInfluence'
  ]);
  const KNOWN_ACTIONS = new Set([
    'SetFontSize', 'SetTextColor', 'SetBorderColor', 'SetBackgroundColor',
    'PlayAlertSound', 'PlayAlertSoundPositional', 'CustomAlertSound', 'CustomAlertSoundOptional',
    'DisableDropSound', 'EnableDropSound', 'PlayEffect', 'MinimapIcon', 'Continue'
  ]);

  function tokenizeQuotedArgs(str) {
    const out = [];
    const rx = /"((?:[^"\\]|\\.)*)"|(\S+)/g;
    let m;
    while ((m = rx.exec(str)) !== null) {
      if (m[1] !== undefined) out.push(m[1].replace(/\\"/g, '"').replace(/\\\\/g, '\\'));
      else out.push(m[2]);
    }
    return out;
  }

  function formatFilterToken(val) {
    return `"${String(val || '').replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
  }

  function simpleHash(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0).toString(16).padStart(8, '0');
  }

  function classifyRuleCategory(rule, sectionTitle = '') {
    const hint = `${rule.comment || ''} ${sectionTitle} ${(rule.conditions.Class?.values || []).join(' ')} ${(rule.conditions.BaseType?.values || []).join(' ')}`.toLowerCase();
    if (/waystone|map/.test(hint)) return 'waystones';
    if (/tablet|precursor/.test(hint)) return 'tablets';
    if (/key|reliquary|pinnacle|fragment|sanctum|ultimatum|expedition logbook|trial|breach|simulacrum|audience/.test(hint)) return 'keys';
    if (/essence|omen|catalyst|oil|distilled|delirium|bone|forgemark|idol/.test(hint)) return 'essences_omens';
    if (/rune|soul core|socketable|talisman/.test(hint)) return 'runes';
    if (/gem|uncut|lineage|spirit gem|support gem|skill gem/.test(hint)) return 'gems';
    if (/mirror|divine|exalted|chaos|orb|shard|currency|alchemy|regal|vaal|chance|scroll|whetstone|scrap|bauble|etcher|artificer|hinekora|fracturing/.test(hint)) return 'currency';
    if (/flask|charm/.test(hint)) return 'flasks_charms';
    if (/jewel|diamond|sapphire|emerald|ruby/.test(hint)) return 'jewels';
    if (/ring/.test(hint) && !/whetstone|fracturing/.test(hint)) return 'rings';
    if (/amulet/.test(hint)) return 'amulets';
    if (/belt|sash/.test(hint)) return 'belts';
    if (/helmet|helm|hood|crown|tiara|circlet/.test(hint)) return 'helmets';
    if (/body armour|cuirass|vest|robe|raiment|coat|jacket|mantle/.test(hint)) return 'body_armours';
    if (/glove|gauntlet|mitt/.test(hint)) return 'gloves';
    if (/boot|greave|slipper|sandal|shoe/.test(hint)) return 'boots';
    if (/shield|buckler|targe|focus|foci|quiver/.test(hint)) return 'offhand';
    if (/sword|axe|mace|bow|crossbow|staff|quarterstaff|wand|sceptre|spear|dagger|flail|weapon/.test(hint)) return 'weapons';
    if (/rarity\s*==\s*unique|unique/.test(hint) || rule.conditions.Rarity?.values?.includes('Unique')) return 'uniques';
    if (/craft|crafting|splinter|artifact|wombgift/.test(hint)) return 'crafting';
    if (/campaign|leveling|act\b/.test(hint)) return 'campaign';
    if (/league|abyss|breach|ritual|corruption/.test(hint)) return 'league';
    if (/quest|gold|trophy/.test(hint)) return 'quest';
    return 'other';
  }

  function inferRuleTier(rule) {
    const c = `${rule.comment || ''} ${rule.sectionTitle || ''}`;
    if (/S\+\s*Tier|Mirror/i.test(c)) return 'S+';
    if (/S\s*Tier|Divine|Hinekora|Chase/i.test(c) || (rule.actions.bgColor?.[0] >= 245 && rule.actions.bgColor?.[1] >= 245 && rule.actions.bgColor?.[2] >= 245 && rule.actions.textColor?.[0] >= 150)) return 'S';
    if (/High|A\s*Tier|Gold|Greater Exalted|Valuable|Craft|Lineage T4/i.test(c) || (rule.actions.fontSize || 0) >= 42) return 'A';
    if (/B\s*Tier|Chaos|Premium|Lineage T3/i.test(c) || (rule.actions.fontSize || 0) >= 38) return 'B';
    if (/C\s*Tier|Farm|Basic|Lineage T2/i.test(c) || (rule.actions.fontSize || 0) >= 33) return 'C';
    if (rule.visibility === 'Hide') return 'Hidden';
    return 'D';
  }

  function parseConditionTokens(keyword, rest) {
    const args = tokenizeQuotedArgs(rest);
    if (!args.length && keyword !== 'AlwaysShow') return { raw: rest, op: '', values: [] };
    if (keyword === 'AlwaysShow') return { op: '', values: ['True'] };
    const ops = new Set(['==', '=', '!=', '<=', '>=', '<', '>']);
    let op = ops.has(args[0]) ? args[0] : '';
    const values = op ? args.slice(1) : args;
    return { op, values };
  }

  function parseRuleLines(rawLines, meta) {
    const first = rawLines[0] || '';
    const headMatch = first.match(/^\s*(Show|Hide)\b(?:\s*#\s*(.*))?$/);
    const visibility = headMatch ? headMatch[1] : 'Show';
    const comment = headMatch?.[2]?.trim() || '';
    const conditions = {};
    const actions = {
      fontSize: null,
      textColor: null,
      borderColor: null,
      bgColor: null,
      soundId: null,
      soundVol: null,
      customSound: null,
      disableDropSound: false,
      minimapIcon: '',
      beam: ''
    };
    const unknownLines = [];
    let continueMatching = false;

    for (let i = 1; i < rawLines.length; i++) {
      const line = rawLines[i];
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      // Strip inline comment carefully outside quotes
      let codePart = '';
      let inQ = false;
      for (let c = 0; c < trimmed.length; c++) {
        const ch = trimmed[c];
        if (ch === '"' && trimmed[c - 1] !== '\\') inQ = !inQ;
        if (ch === '#' && !inQ) break;
        codePart += ch;
      }
      codePart = codePart.trim();
      if (!codePart) continue;
      const spIdx = codePart.search(/\s/);
      const kw = spIdx >= 0 ? codePart.slice(0, spIdx) : codePart;
      const rest = spIdx >= 0 ? codePart.slice(spIdx).trim() : '';

      if (kw === 'Continue') {
        continueMatching = true;
      } else if (KNOWN_ACTIONS.has(kw)) {
        const args = tokenizeQuotedArgs(rest);
        if (kw === 'SetFontSize') actions.fontSize = Number(args[0]) || null;
        else if (kw === 'SetTextColor') actions.textColor = args.slice(0, 4).map(Number);
        else if (kw === 'SetBorderColor') actions.borderColor = args.slice(0, 4).map(Number);
        else if (kw === 'SetBackgroundColor') actions.bgColor = args.slice(0, 4).map(Number);
        else if (kw === 'PlayAlertSound' || kw === 'PlayAlertSoundPositional') {
          actions.soundId = Number(args[0]) || 0;
          actions.soundVol = args[1] !== undefined ? Number(args[1]) : 200;
          actions.positional = kw === 'PlayAlertSoundPositional';
        } else if (kw === 'CustomAlertSound' || kw === 'CustomAlertSoundOptional') {
          actions.customSound = args[0] || '';
          actions.customSoundVol = args[1] !== undefined ? Number(args[1]) : 200;
          actions.customSoundOptional = kw === 'CustomAlertSoundOptional';
        } else if (kw === 'DisableDropSound') actions.disableDropSound = true;
        else if (kw === 'MinimapIcon') actions.minimapIcon = args.join(' ');
        else if (kw === 'PlayEffect') actions.beam = args.join(' ');
      } else if (KNOWN_CONDITIONS.has(kw)) {
        const parsed = parseConditionTokens(kw, rest);
        if (conditions[kw]) {
          if (!Array.isArray(conditions[kw]._multi)) conditions[kw]._multi = [{ ...conditions[kw] }];
          conditions[kw]._multi.push(parsed);
        } else {
          conditions[kw] = parsed;
        }
      } else {
        unknownLines.push(trimmed);
      }
    }

    const rawBlock = rawLines.join('\n');
    const rule = {
      ruleId: `r_${meta.index}_${simpleHash(rawBlock)}`,
      sourceRuleId: `r_${meta.index}`,
      index: meta.index,
      startLine: meta.startLine,
      endLine: meta.endLine,
      sectionId: meta.sectionId,
      sectionTitle: meta.sectionTitle,
      comment,
      visibility,
      continueMatching,
      conditions,
      actions,
      unknownLines,
      rawBlock,
      origin: meta.origin || 'base',
      sourceLayer: meta.sourceLayer || 'base',
      enabled: true,
      dirty: false,
      userChanges: null,
      validationStatus: unknownLines.length ? 'partial' : 'valid'
    };
    rule.categoryId = classifyRuleCategory(rule, meta.sectionTitle);
    rule.tier = inferRuleTier(rule);
    return rule;
  }

  function parseFilterText(rawText, options = {}) {
    const eol = String(rawText || '').includes('\r\n') ? '\r\n' : '\n';
    const lines = String(rawText || '').split(/\r?\n/);
    const preambleLines = [];
    const rules = [];
    const imports = [];
    let currentSectionId = 'sec_0';
    let currentSectionTitle = 'General';
    let inPreamble = true;
    let i = 0;

    while (i < lines.length) {
      const line = lines[i];
      const t = line.trim();
      if (/^#\s*---\s*(.+?)\s*---/.test(t) || /^#\s*={4,}/.test(t) || /^#\s*\[\[/.test(t)) {
        const cleanTitle = t.replace(/^#\s*(?:---+\s*)?/, '').replace(/\s*---+\s*$/, '').replace(/^=+\s*/, '').trim();
        if (cleanTitle && cleanTitle.length < 100 && !/^={3,}$/.test(cleanTitle)) {
          currentSectionId = `sec_${rules.length}_${simpleHash(cleanTitle)}`;
          currentSectionTitle = cleanTitle;
        }
      }
      if (/^Import\s+/i.test(t)) {
        inPreamble = false;
        imports.push({ line: i + 1, raw: line, target: tokenizeQuotedArgs(t.slice(6))[0] || '' });
        i++;
        continue;
      }
      if (/^(Show|Hide)\b/.test(t)) {
        inPreamble = false;
        const startLine = i + 1;
        const block = [line];
        i++;
        while (i < lines.length) {
          const next = lines[i];
          const nt = next.trim();
          if (/^(Show|Hide|Import)\b/.test(nt)) break;
          if (/^#\s*(?:---|\[\[|===)/.test(nt) && block.length > 1) break;
          // Preserve trailing comments inside block only if indented or directly part of block, stop at blank line followed by top-level comment
          if (nt === '' && i + 1 < lines.length && /^(Show|Hide|Import|#\s*(?:---|\[\[|===))/.test(lines[i + 1].trim())) {
            break;
          }
          block.push(next);
          i++;
        }
        // Trim trailing empty lines from rawBlock (tracked cleanly)
        while (block.length > 1 && block[block.length - 1].trim() === '') block.pop();
        rules.push(parseRuleLines(block, {
          index: rules.length,
          startLine,
          endLine: startLine + block.length - 1,
          sectionId: currentSectionId,
          sectionTitle: currentSectionTitle,
          origin: options.origin || 'base',
          sourceLayer: options.sourceLayer || 'base'
        }));
        continue;
      }
      if (inPreamble) preambleLines.push(line);
      i++;
    }

    return {
      schemaVersion: 4,
      sourceVersion: options.sourceVersion || 'Conquerors V3.9',
      checksum: simpleHash(String(rawText || '')),
      eol,
      preamble: preambleLines.join('\n'),
      imports,
      rules
    };
  }

  function formatConditionLine(kw, cond) {
    if (kw === 'AlwaysShow') return '    AlwaysShow';
    if (Array.isArray(cond._multi)) {
      return cond._multi.map(sub => formatConditionLine(kw, sub)).join('\n');
    }
    const vals = (cond.values || []).map(v => {
      if (['Class', 'BaseType', 'HasExplicitMod', 'SocketGroup'].includes(kw)) return formatFilterToken(v);
      return String(v);
    });
    const op = cond.op ? `${cond.op} ` : '';
    return `    ${kw} ${op}${vals.join(' ')}`.trimEnd();
  }

  function serializeRule(rule) {
    if (!rule.enabled) {
      return rule.rawBlock.split(/\r?\n/).map(l => `# [DISABLED] ${l}`).join('\n');
    }
    if (!rule.dirty && rule.rawBlock) return rule.rawBlock;
    const head = `${rule.visibility || 'Show'}${rule.comment ? ` # ${rule.comment}` : ''}`;
    const out = [head];
    for (const [kw, cond] of Object.entries(rule.conditions || {})) {
      if (!cond) continue;
      out.push(formatConditionLine(kw, cond));
    }
    for (const u of (rule.unknownLines || [])) out.push(`    ${u}`);
    const a = rule.actions || {};
    if (Number.isFinite(a.fontSize)) out.push(`    SetFontSize ${Math.max(18, Math.min(45, Math.round(a.fontSize)))}`);
    if (Array.isArray(a.textColor) && a.textColor.length >= 3) {
      const alpha = a.textColor[3] ?? 255;
      out.push(`    SetTextColor ${a.textColor.slice(0, 3).join(' ')} ${alpha}`);
    }
    if (Array.isArray(a.borderColor) && a.borderColor.length >= 3) {
      const alpha = a.borderColor[3] ?? 255;
      out.push(`    SetBorderColor ${a.borderColor.slice(0, 3).join(' ')} ${alpha}`);
    }
    if (Array.isArray(a.bgColor) && a.bgColor.length >= 3) {
      const alpha = a.bgColor[3] ?? 255;
      out.push(`    SetBackgroundColor ${a.bgColor.slice(0, 3).join(' ')} ${alpha}`);
    }
    if (a.disableDropSound) out.push('    DisableDropSound');
    if (a.customSound) {
      out.push(`    ${a.customSoundOptional ? 'CustomAlertSoundOptional' : 'CustomAlertSound'} ${formatFilterToken(a.customSound)} ${a.customSoundVol ?? 200}`);
    } else if (Number.isFinite(a.soundId) && a.soundId > 0) {
      out.push(`    ${a.positional ? 'PlayAlertSoundPositional' : 'PlayAlertSound'} ${a.soundId} ${a.soundVol ?? 200}`);
    }
    if (a.beam) out.push(`    PlayEffect ${a.beam}`);
    if (a.minimapIcon) out.push(`    MinimapIcon ${a.minimapIcon}`);
    if (rule.continueMatching) out.push('    Continue');
    return out.join('\n');
  }

  function cloneRule(rule) {
    return JSON.parse(JSON.stringify(rule));
  }

  function buildOverrideRuleForItem(baseRule, baseName, ov) {
    const split = cloneRule(baseRule);
    split.ruleId = `${baseRule.ruleId}__ov_${simpleHash(baseName)}`;
    split.comment = `${baseName} (Customized)`;
    split.conditions = cloneRule(baseRule.conditions);
    if (split.conditions.BaseType) {
      split.conditions.BaseType = { op: '==', values: [baseName] };
    } else {
      split.conditions.BaseType = { op: '==', values: [baseName] };
    }
    if (ov.visibility === 'Show' || ov.visibility === 'Hide') split.visibility = ov.visibility;
    if (ov.tier) split.tier = ov.tier;
    if (ov.conditionsPatch && typeof ov.conditionsPatch === 'object') {
      Object.assign(split.conditions, cloneRule(ov.conditionsPatch));
    }
    if (ov.actionsPatch && typeof ov.actionsPatch === 'object') {
      split.actions = { ...split.actions, ...cloneRule(ov.actionsPatch) };
    }
    split.dirty = true;
    split.sourceLayer = 'customization';
    split.userChanges = ov;
    return split;
  }

  function strictnessShouldHideRule(rule, strictnessId) {
    if (!strictnessId || strictnessId === 'regular' || strictnessId === 'campaign' || strictnessId === 'custom') return false;
    if (rule.sourceLayer !== 'base' || rule.visibility !== 'Show') return false;
    const cat = rule.categoryId;
    const tier = rule.tier;
    if (cat === 'quest' || cat === 'keys' || cat === 'waystones' || cat === 'tablets') return false;
    if (tier === 'S+' || tier === 'S') return false;
    const c = `${rule.comment || ''} ${rule.sectionTitle || ''}`.toLowerCase();
    if (/scroll of wisdom|low.*tier|normal levelling|campaign/.test(c)) {
      if (['semi-strict', 'strict', 'very-strict', 'ultra-strict', 'currency-focus'].includes(strictnessId)) return true;
    }
    if (strictnessId === 'strict' && (tier === 'D') && ['weapons', 'body_armours', 'helmets', 'gloves', 'boots', 'offhand', 'campaign'].includes(cat)) {
      return true;
    }
    if (strictnessId === 'very-strict' && ['C', 'D'].includes(tier) && !['currency', 'essences_omens', 'uniques'].includes(cat)) {
      return true;
    }
    if (strictnessId === 'ultra-strict' && ['B', 'C', 'D'].includes(tier) && !['keys', 'waystones'].includes(cat)) {
      return true;
    }
    if (strictnessId === 'currency-focus' && !['currency', 'essences_omens', 'keys', 'waystones', 'tablets', 'runes', 'uniques'].includes(cat)) {
      return true;
    }
    if (strictnessId === 'craft-hunter' && ['weapons', 'body_armours', 'helmets', 'gloves', 'boots'].includes(cat) && tier === 'D') {
      return true;
    }
    return false;
  }

  function compileFilter(ast, state = {}) {
    const itemOverrides = state.itemOverrides || {};
    const ruleOverrides = state.ruleOverrides || {};
    const customRules = Array.isArray(state.customRules) ? state.customRules : [];
    const buildRules = Array.isArray(state.buildRules) ? state.buildRules : [];
    const strictness = state.strictness || 'regular';
    const eol = ast?.eol || '\n';

    const hasUserChanges =
      Object.keys(itemOverrides).length > 0 ||
      Object.keys(ruleOverrides).length > 0 ||
      customRules.length > 0 ||
      buildRules.length > 0 ||
      (strictness && strictness !== 'regular' && strictness !== 'custom');

    // Byte-for-byte guarantee when unmodified
    if (!hasUserChanges && typeof state.originalRawText === 'string' && state.originalRawText) {
      return { text: state.originalRawText, compiledRules: ast?.rules || [] };
    }

    const compiledRules = [];

    // Build Planner target rules go before general endgame catches (idempotent deduplication)
    const seenBuildKeys = new Set();
    for (const br of buildRules) {
      const k = `${br.visibility}:${(br.conditions?.BaseType?.values || []).join('|')}:${(br.conditions?.Class?.values || []).join('|')}`;
      if (seenBuildKeys.has(k)) continue;
      seenBuildKeys.add(k);
      const copy = cloneRule(br);
      copy.sourceLayer = 'profile';
      copy.dirty = true;
      compiledRules.push(copy);
    }

    // Custom user rules inserted safely at priority top
    for (const cr of customRules) {
      const copy = cloneRule(cr);
      copy.sourceLayer = 'customization';
      copy.dirty = true;
      compiledRules.push(copy);
    }

    const ovKeysLower = new Map(Object.entries(itemOverrides).map(([k, v]) => [k.toLowerCase(), { canonical: k, ov: v }]));

    for (const baseRule of (ast?.rules || [])) {
      let rule = cloneRule(baseRule);
      const rOv = ruleOverrides[baseRule.ruleId];
      if (rOv) {
        if (rOv.enabled === false) rule.enabled = false;
        if (rOv.visibility) rule.visibility = rOv.visibility;
        if (rOv.actionsPatch) rule.actions = { ...rule.actions, ...cloneRule(rOv.actionsPatch) };
        if (rOv.conditionsPatch) rule.conditions = { ...rule.conditions, ...cloneRule(rOv.conditionsPatch) };
        rule.dirty = true;
        rule.sourceLayer = 'customization';
      }

      // Safe rule splitting: if any BaseType inside this rule has a per-item override, split cleanly in-place
      // EXCEPT when the user set explicit Show/Hide in item scope (not anchored to preserve base gates like UnidentifiedItemTier >= 5):
      // those emit cleanly at top priority in standaloneOverrides with only the user's explicit conditions.
      const baseList = rule.conditions?.BaseType?.values;
      if (Array.isArray(baseList) && baseList.length > 0 && rule.enabled) {
        const splitOut = [];
        const remaining = [];
        for (const bt of baseList) {
          const hit = ovKeysLower.get(bt.toLowerCase());
          const isExplicitStandalone = hit && (hit.ov.visibility === 'Show' || hit.ov.visibility === 'Hide') && !hit.ov.preserveBaseConditions;
          if (hit && !isExplicitStandalone && (!hit.ov.ruleId || hit.ov.ruleId === baseRule.ruleId)) {
            if (hit.ov.visibility !== 'Inherit' || hit.ov.actionsPatch || hit.ov.conditionsPatch || hit.ov.tier) {
              splitOut.push(buildOverrideRuleForItem(rule, bt, hit.ov));
              continue;
            }
          }
          remaining.push(bt);
        }
        for (const sr of splitOut) compiledRules.push(sr);
        if (splitOut.length > 0) {
          if (remaining.length > 0) {
            rule.conditions.BaseType = { ...rule.conditions.BaseType, values: remaining };
            rule.dirty = true;
          } else {
            // Every item in this rule was individually split out -> omit original duplicate shell
            rule = null;
          }
        }
      }

      if (rule) {
        if (strictnessShouldHideRule(rule, strictness) && rule.sourceLayer === 'base') {
          rule.visibility = 'Hide';
          rule.dirty = true;
          rule.sourceLayer = 'profile';
        }
        compiledRules.push(rule);
      }
    }

    // Handle standalone item overrides (and explicit Show/Hide item overrides) at top priority
    const emittedOvItems = new Set(
      compiledRules
        .filter(r => r.sourceLayer === 'customization' && r.conditions?.BaseType?.values?.length === 1)
        .map(r => r.conditions.BaseType.values[0].toLowerCase())
    );
    const standaloneOverrides = [];
    for (const [itemName, ov] of Object.entries(itemOverrides)) {
      if (emittedOvItems.has(itemName.toLowerCase())) continue;
      if (ov.visibility === 'Inherit' && !ov.actionsPatch && !ov.conditionsPatch && !ov.tier) continue;
      standaloneOverrides.push({
        ruleId: `ov_standalone_${simpleHash(itemName)}`,
        comment: `${itemName} (User Override)`,
        visibility: ov.visibility === 'Hide' ? 'Hide' : 'Show',
        tier: ov.tier || '',
        continueMatching: false,
        conditions: {
          BaseType: { op: '==', values: [itemName] },
          ...(ov.conditionsPatch ? cloneRule(ov.conditionsPatch) : {})
        },
        actions: {
          fontSize: 40,
          textColor: [255, 240, 184, 255],
          borderColor: [216, 178, 106, 255],
          bgColor: [24, 28, 38, 255],
          ...(ov.actionsPatch ? cloneRule(ov.actionsPatch) : {})
        },
        unknownLines: [],
        enabled: true,
        dirty: true,
        sourceLayer: 'customization'
      });
    }

    const finalList = [...standaloneOverrides, ...compiledRules];
    const body = finalList.map(serializeRule).join('\n\n');
    const pre = ast?.preamble ? `${ast.preamble.trimEnd()}\n\n` : '';
    const text = (pre + body + '\n').replace(/\r?\n/g, eol);
    return { text, compiledRules: finalList };
  }

  function compareNumericOp(actual, op, targets) {
    if (actual === undefined || actual === null || Number.isNaN(Number(actual))) return 'unknown';
    const val = Number(actual);
    const t = Number(targets[0]);
    if (!Number.isFinite(t)) return 'unknown';
    if (op === '>=' ) return val >= t ? 'match' : 'fail';
    if (op === '<=') return val <= t ? 'match' : 'fail';
    if (op === '>') return val > t ? 'match' : 'fail';
    if (op === '<') return val < t ? 'match' : 'fail';
    if (op === '!=') return val !== t ? 'match' : 'fail';
    return targets.some(x => Number(x) === val) ? 'match' : 'fail';
  }

  const RARITY_RANK = { normal: 1, magic: 2, rare: 3, unique: 4 };

  function matchSingleCondition(kw, cond, item) {
    if (Array.isArray(cond._multi)) {
      let uncertain = false;
      for (const sub of cond._multi) {
        const res = matchSingleCondition(kw, sub, item);
        if (res === 'fail') return 'fail';
        if (res === 'unknown') uncertain = true;
      }
      return uncertain ? 'unknown' : 'match';
    }
    const op = cond.op || '==';
    const vals = cond.values || [];
    if (kw === 'AlwaysShow') return 'match';
    if (kw === 'BaseType') {
      const bt = String(item.baseType || item.name || '').trim().toLowerCase();
      if (!bt) return 'unknown';
      const exact = op === '==' || op === '=';
      const hit = vals.some(v => {
        const vl = String(v).toLowerCase();
        return exact ? bt === vl : bt.includes(vl);
      });
      return op === '!=' ? (!hit ? 'match' : 'fail') : (hit ? 'match' : 'fail');
    }
    if (kw === 'Class') {
      const cls = String(item.itemClass || '').trim().toLowerCase();
      if (!cls) return 'unknown';
      const exact = op === '==' || op === '=';
      const hit = vals.some(v => {
        const vl = String(v).toLowerCase();
        return exact ? cls === vl : cls.includes(vl);
      });
      return op === '!=' ? (!hit ? 'match' : 'fail') : (hit ? 'match' : 'fail');
    }
    if (kw === 'Rarity') {
      const r = RARITY_RANK[String(item.rarity || '').toLowerCase()];
      if (!r) return 'unknown';
      const t = RARITY_RANK[String(vals[0] || '').toLowerCase()];
      if (!t) return 'unknown';
      if (op === '>=' ) return r >= t ? 'match' : 'fail';
      if (op === '<=') return r <= t ? 'match' : 'fail';
      if (op === '>') return r > t ? 'match' : 'fail';
      if (op === '<') return r < t ? 'match' : 'fail';
      if (op === '!=') return r !== t ? 'match' : 'fail';
      return vals.some(v => RARITY_RANK[String(v).toLowerCase()] === r) ? 'match' : 'fail';
    }
    if (kw === 'ItemLevel') return compareNumericOp(item.itemLevel, op, vals);
    if (kw === 'AreaLevel') return compareNumericOp(item.areaLevel, op, vals);
    if (kw === 'DropLevel') return compareNumericOp(item.dropLevel, op, vals);
    if (kw === 'Quality') return compareNumericOp(item.quality, op, vals);
    if (kw === 'StackSize') return compareNumericOp(item.stackSize, op, vals);
    if (kw === 'WaystoneTier') return compareNumericOp(item.waystoneTier, op, vals);
    if (kw === 'GemLevel') return compareNumericOp(item.gemLevel, op, vals);
    if (kw === 'UnidentifiedItemTier') return compareNumericOp(item.unidentifiedTier, op, vals);
    if (kw === 'Corrupted' || kw === 'Identified' || kw === 'FracturedItem' || kw === 'Mirrored' || kw === 'TwiceCorrupted') {
      const propMap = { Corrupted: 'corrupted', Identified: 'identified', FracturedItem: 'fractured', Mirrored: 'mirrored', TwiceCorrupted: 'twiceCorrupted' };
      const rawVal = item[propMap[kw]];
      if (rawVal === undefined || rawVal === null) return 'unknown';
      const want = String(vals[0] || 'True').toLowerCase() === 'true';
      return Boolean(rawVal) === want ? 'match' : 'fail';
    }
    if (kw === 'Sockets') {
      if (item.sockets === undefined || item.sockets === null) return 'unknown';
      return compareNumericOp(Number(item.sockets), op, vals.map(v => String(v).replace(/[^0-9]/g, '')));
    }
    if (kw === 'HasExplicitMod') {
      const mods = Array.isArray(item.mods) ? item.mods : null;
      if (!mods) return 'unknown';
      const hit = vals.some(v => mods.some(m => m.toLowerCase().includes(String(v).toLowerCase())));
      return hit ? 'match' : 'fail';
    }
    return 'unknown';
  }

  function evaluateItemAgainstFilter(rules, item, context = {}) {
    const targetItem = { ...item, ...context };
    const matchedRules = [];
    const continueChain = [];
    const failedNearMatches = [];
    const unknownFields = new Set();
    let effectiveStyle = {
      fontSize: 32,
      textColor: [200, 200, 200, 255],
      borderColor: [0, 0, 0, 0],
      bgColor: [0, 0, 0, 190],
      soundId: 0,
      soundVol: 0,
      minimapIcon: '',
      beam: ''
    };
    let terminalRule = null;

    for (const rule of (rules || [])) {
      if (!rule.enabled) continue;
      let allMatch = true;
      let anyUnknown = false;
      const failedReasons = [];
      const itemMentioned = (rule.conditions?.BaseType?.values || []).some(v => String(targetItem.baseType || '').toLowerCase() === String(v).toLowerCase());

      for (const [kw, cond] of Object.entries(rule.conditions || {})) {
        if (!cond) continue;
        const r = matchSingleCondition(kw, cond, targetItem);
        if (r === 'fail') {
          allMatch = false;
          failedReasons.push(`${kw} ${cond.op || ''} ${(cond.values || []).join(' ')}`.trim());
        } else if (r === 'unknown') {
          anyUnknown = true;
          unknownFields.add(kw);
        }
      }

      if (!allMatch) {
        if (itemMentioned && failedReasons.length <= 2) {
          failedNearMatches.push({ ruleId: rule.ruleId, comment: rule.comment || rule.sectionTitle, visibility: rule.visibility, failedReasons });
        }
        continue;
      }

      const traceEntry = {
        ruleId: rule.ruleId,
        startLine: rule.startLine,
        sectionTitle: rule.sectionTitle,
        comment: rule.comment,
        visibility: rule.visibility,
        continueMatching: Boolean(rule.continueMatching),
        sourceLayer: rule.sourceLayer || 'base',
        uncertain: anyUnknown
      };
      matchedRules.push(traceEntry);

      const a = rule.actions || {};
      if (Number.isFinite(a.fontSize)) effectiveStyle.fontSize = a.fontSize;
      if (a.textColor) effectiveStyle.textColor = [...a.textColor];
      if (a.borderColor) effectiveStyle.borderColor = [...a.borderColor];
      if (a.bgColor) effectiveStyle.bgColor = [...a.bgColor];
      if (a.customSound) { effectiveStyle.customSound = a.customSound; effectiveStyle.soundVol = a.customSoundVol ?? 200; }
      else if (Number.isFinite(a.soundId) && a.soundId > 0) { effectiveStyle.soundId = a.soundId; effectiveStyle.soundVol = a.soundVol ?? 200; }
      if (a.disableDropSound) { effectiveStyle.soundId = 0; effectiveStyle.disableDropSound = true; }
      if (a.minimapIcon) effectiveStyle.minimapIcon = a.minimapIcon;
      if (a.beam) effectiveStyle.beam = a.beam;

      if (rule.continueMatching) {
        continueChain.push(traceEntry);
        continue;
      }
      terminalRule = traceEntry;
      break;
    }

    const finalVisibility = terminalRule
      ? (terminalRule.uncertain ? 'Uncertain' : terminalRule.visibility)
      : (continueChain.length ? continueChain[continueChain.length - 1].visibility : 'Show');

    return {
      item: targetItem,
      finalVisibility,
      effectiveStyle,
      matchedRules,
      continueChain,
      terminalRule,
      failedNearMatches,
      unknownFields: [...unknownFields],
      sourceLayer: terminalRule?.sourceLayer || 'default-fallback'
    };
  }

  function detectFilterConflicts(rules, validRegistrySet = null) {
    const issues = [];
    const seenExact = new Map();
    const baseSignatures = new Map();

    for (const r of (rules || [])) {
      if (!r.enabled) continue;
      // 1. Validate actions
      const a = r.actions || {};
      if (Number.isFinite(a.fontSize) && (a.fontSize < 18 || a.fontSize > 45)) {
        issues.push({ severity: 'Warning', code: 'invalid_font_size', ruleId: r.ruleId, line: r.startLine, message: `Font size ${a.fontSize} outside PoE 2 supported range (18–45).` });
      }
      for (const [colKey, arr] of [['SetTextColor', a.textColor], ['SetBorderColor', a.borderColor], ['SetBackgroundColor', a.bgColor]]) {
        if (Array.isArray(arr) && arr.some(v => !Number.isFinite(v) || v < 0 || v > 255)) {
          issues.push({ severity: 'Error', code: 'invalid_rgb', ruleId: r.ruleId, line: r.startLine, message: `${colKey} contains invalid RGBA values outside 0–255.` });
        }
      }
      if (Number.isFinite(a.soundId) && a.soundId !== 0 && (a.soundId < 1 || a.soundId > 16)) {
        issues.push({ severity: 'Warning', code: 'invalid_sound_id', ruleId: r.ruleId, line: r.startLine, message: `PlayAlertSound ID ${a.soundId} outside standard 1–16 range.` });
      }
      // 2. Contradictory ItemLevel ranges
      if (r.conditions?.ItemLevel?._multi) {
        let minIlvl = 0, maxIlvl = 100;
        for (const c of r.conditions.ItemLevel._multi) {
          const v = Number(c.values?.[0]);
          if (c.op === '>=' || c.op === '>') minIlvl = Math.max(minIlvl, c.op === '>' ? v + 1 : v);
          if (c.op === '<=' || c.op === '<') maxIlvl = Math.min(maxIlvl, c.op === '<' ? v - 1 : v);
        }
        if (minIlvl > maxIlvl) {
          issues.push({ severity: 'Error', code: 'impossible_ilvl', ruleId: r.ruleId, line: r.startLine, message: `Contradictory ItemLevel condition (${minIlvl} > ${maxIlvl}); rule can never match.` });
        }
      }
      // 3. Registry & Mojibake checks
      for (const bt of (r.conditions?.BaseType?.values || [])) {
        if (/Ã|\uFFFD/.test(bt)) {
          issues.push({ severity: 'Error', code: 'mojibake_basetype', ruleId: r.ruleId, line: r.startLine, item: bt, message: `Invalid encoding in BaseType "${bt}". PoE 2 will reject this filter.` });
        }
        if (validRegistrySet && r.conditions?.BaseType?.op === '==' && !validRegistrySet.has(bt.toLowerCase())) {
          issues.push({ severity: 'Info', code: 'unlisted_basetype', ruleId: r.ruleId, line: r.startLine, item: bt, message: `BaseType "${bt}" is not in bundled Trade catalogue (may be quest/drop-only or outdated).` });
        }
      }
      // 4. Exact duplicate blocks
      const sig = JSON.stringify({ v: r.visibility, c: r.conditions, a: r.actions, cont: r.continueMatching });
      if (seenExact.has(sig)) {
        issues.push({ severity: 'Warning', code: 'duplicate_block', ruleId: r.ruleId, line: r.startLine, otherLine: seenExact.get(sig).startLine, message: `Exact duplicate of rule on line ${seenExact.get(sig).startLine}.` });
      } else {
        seenExact.set(sig, r);
      }
      // 5. Same context duplicate BaseType without differentiating conditions (ignore StackSize/ItemLevel/AreaLevel/Rarity overrides)
      const ctxKey = JSON.stringify({
        cls: r.conditions?.Class || null,
        ilvl: r.conditions?.ItemLevel || null,
        dlvl: r.conditions?.DropLevel || null,
        area: r.conditions?.AreaLevel || null,
        stack: r.conditions?.StackSize || null,
        rarity: r.conditions?.Rarity || null,
        qual: r.conditions?.Quality || null,
        wt: r.conditions?.WaystoneTier || null,
        corr: r.conditions?.Corrupted || null,
        ench: r.conditions?.AnyEnchantment || null,
        sockets: r.conditions?.Sockets || null,
        cont: r.continueMatching
      });
      for (const bt of (r.conditions?.BaseType?.values || [])) {
        const k = `${bt.toLowerCase()}::${ctxKey}`;
        if (baseSignatures.has(k)) {
          const prev = baseSignatures.get(k);
          issues.push({
            severity: prev.visibility !== r.visibility ? 'Critical' : 'Warning',
            code: prev.visibility !== r.visibility ? 'show_hide_conflict' : 'duplicate_basetype_context',
            ruleId: r.ruleId,
            line: r.startLine,
            otherLine: prev.startLine,
            item: bt,
            message: `"${bt}" appears in both "${prev.visibility}" (line ${prev.startLine}) and "${r.visibility}" (line ${r.startLine}) under identical context.`
          });
        } else {
          baseSignatures.set(k, r);
        }
      }
    }
    return issues;
  }

  function buildFilterCatalog(ast, tradeCatalogueFlat = [], itemOverrides = {}) {
    const map = new Map();
    const ensureEntry = (name, categoryId, itemClass = '', rarity = 'normal') => {
      const clean = String(name || '').trim();
      if (!clean) return null;
      const k = clean.toLowerCase();
      if (!map.has(k)) {
        map.set(k, {
          key: k,
          name: clean,
          categoryId: categoryId || 'other',
          itemClass: itemClass || '',
          rarity: rarity || 'normal',
          rules: [],
          tiers: [],
          defaultVisibility: 'Show',
          override: itemOverrides[clean] || itemOverrides[k] || null
        });
      }
      return map.get(k);
    };

    for (const rule of (ast?.rules || [])) {
      const clsStr = (rule.conditions?.Class?.values || [])[0] || '';
      const rarityStr = (rule.conditions?.Rarity?.values || [])[0] || 'Normal';
      for (const bt of (rule.conditions?.BaseType?.values || [])) {
        const entry = ensureEntry(bt, rule.categoryId, clsStr, rarityStr);
        if (!entry) continue;
        if (entry.categoryId === 'other' && rule.categoryId !== 'other') entry.categoryId = rule.categoryId;
        if (!entry.itemClass && clsStr) entry.itemClass = clsStr;
        entry.rules.push({
          ruleId: rule.ruleId,
          startLine: rule.startLine,
          sectionTitle: rule.sectionTitle,
          comment: rule.comment,
          visibility: rule.visibility,
          tier: rule.tier,
          continueMatching: rule.continueMatching
        });
        if (!entry.tiers.includes(rule.tier)) entry.tiers.push(rule.tier);
      }
    }

    const slotToCat = {
      'Weapon 1': 'weapons', 'Weapon 2': 'offhand', Helmet: 'helmets', 'Body Armour': 'body_armours',
      Gloves: 'gloves', Boots: 'boots', Ring: 'rings', Amulet: 'amulets', Belt: 'belts',
      Flask: 'flasks_charms', Charm: 'flasks_charms', Jewel: 'jewels'
    };
    for (const c of (tradeCatalogueFlat || [])) {
      if (c.isRuneforged || c.rarity === 'unique') continue;
      const cat = slotToCat[c.slotHint] || 'other';
      ensureEntry(c.baseType, cat, c.slotHint || '', 'normal');
    }

    return [...map.values()].sort((a, b) => a.name.localeCompare(b.name));
  }

  const TIER_STYLES = {
    'S+': { textColor: [255, 0, 0, 255], borderColor: [255, 0, 0, 255], bgColor: [255, 255, 255, 255], fontSize: 45, soundId: 6, soundVol: 300, minimapIcon: '0 Red Star', beam: 'Red' },
    S: { textColor: [255, 255, 255, 255], borderColor: [255, 255, 255, 255], bgColor: [240, 90, 35, 255], fontSize: 42, soundId: 1, soundVol: 280, minimapIcon: '0 Orange Circle', beam: 'Orange' },
    A: { textColor: [255, 240, 184, 255], borderColor: [216, 178, 106, 255], bgColor: [110, 74, 28, 245], fontSize: 38, soundId: 2, soundVol: 220, minimapIcon: '1 Yellow Circle', beam: 'Yellow' },
    B: { textColor: [235, 225, 195, 255], borderColor: [185, 155, 95, 220], bgColor: [42, 38, 30, 225], fontSize: 34, soundId: 5, soundVol: 140, minimapIcon: '2 White Circle', beam: 'White Temp' },
    C: { textColor: [200, 200, 200, 255], borderColor: [110, 110, 110, 190], bgColor: [24, 26, 32, 205], fontSize: 30, soundId: 0, soundVol: 0, minimapIcon: '', beam: '' },
    D: { textColor: [165, 165, 170, 230], borderColor: [70, 70, 80, 140], bgColor: [15, 16, 20, 185], fontSize: 26, soundId: 0, soundVol: 0, minimapIcon: '', beam: '' },
    Hidden: { textColor: [125, 125, 130, 180], borderColor: [55, 55, 65, 120], bgColor: [12, 13, 16, 160], fontSize: 24, soundId: 0, soundVol: 0, minimapIcon: '', beam: '' }
  };

  function getTierStyleActions(tierId) {
    const s = TIER_STYLES[tierId] || TIER_STYLES.B;
    return JSON.parse(JSON.stringify(s));
  }

  function createEmptyFilterProfile(name = 'Default Conquerors V3.9', opts = {}) {
    return {
      id: opts.id || `prof_${simpleHash(name + '_' + Date.now() + '_' + Math.random())}`,
      name: String(name || 'Default Conquerors V3.9').trim(),
      linkedBuild: String(opts.linkedBuild || ''),
      baseVersion: opts.baseVersion || 'Conquerors V3.9',
      strictness: opts.strictness || 'regular',
      activeThemeId: opts.activeThemeId || '',
      itemOverrides: opts.itemOverrides ? JSON.parse(JSON.stringify(opts.itemOverrides)) : {},
      ruleOverrides: opts.ruleOverrides ? JSON.parse(JSON.stringify(opts.ruleOverrides)) : {},
      customRules: Array.isArray(opts.customRules) ? JSON.parse(JSON.stringify(opts.customRules)) : [],
      buildRules: Array.isArray(opts.buildRules) ? JSON.parse(JSON.stringify(opts.buildRules)) : [],
      favorites: Array.isArray(opts.favorites) ? [...opts.favorites] : [],
      currencyTiers: opts.currencyTiers ? JSON.parse(JSON.stringify(opts.currencyTiers)) : {},
      customThemes: Array.isArray(opts.customThemes) ? JSON.parse(JSON.stringify(opts.customThemes)) : [],
      exportFilename: opts.exportFilename || 'PoE2Companion_Conquerors',
      archived: Boolean(opts.archived),
      snapshots: Array.isArray(opts.snapshots) ? opts.snapshots : [],
      lastModified: new Date().toISOString(),
      lastExported: opts.lastExported || ''
    };
  }

  function migrateLegacyProfiles(rawLegacyJson, existingStore = null) {
    const store = existingStore && typeof existingStore === 'object'
      ? JSON.parse(JSON.stringify(existingStore))
      : { version: 4, activeProfileId: '', migratedLegacy: false, profiles: [] };
    if (!Array.isArray(store.profiles) || store.profiles.length === 0) {
      const def = createEmptyFilterProfile('Conquerors V3.9 Default', { id: 'prof_default_v39' });
      store.profiles = [def];
      store.activeProfileId = def.id;
    }
    if (store.migratedLegacy) return store;

    let legacyList = [];
    try {
      const parsed = typeof rawLegacyJson === 'string' ? JSON.parse(rawLegacyJson) : rawLegacyJson;
      if (Array.isArray(parsed)) legacyList = parsed;
    } catch {}

    for (const lp of legacyList) {
      if (!lp || !lp.name) continue;
      const customRules = [];
      for (const r of (lp.rules || [])) {
        if (!r || (!r.name && !r.itemClass)) continue;
        const cond = {};
        if (r.itemClass && r.itemClass !== 'Any') cond.Class = { op: '==', values: [r.itemClass] };
        if (r.name) cond.BaseType = { op: '==', values: [r.name] };
        if (r.rarity && r.rarity !== 'Any') cond.Rarity = { op: '>=', values: [r.rarity] };
        if (Number(r.ilvl) > 0) cond.ItemLevel = { op: '>=', values: [Number(r.ilvl)] };
        const style = getTierStyleActions(r.tier || 'A');
        customRules.push({
          ruleId: `legacy_${simpleHash(lp.name + '_' + (r.name || '') + '_' + (r.itemClass || ''))}`,
          comment: `Migrated from legacy profile: ${lp.name}`,
          visibility: r.show === false ? 'Hide' : 'Show',
          continueMatching: false,
          conditions: cond,
          actions: {
            ...style,
            fontSize: Number(r.fontSize) || style.fontSize,
            soundId: r.sound === false ? 0 : (Number(r.soundId) || style.soundId),
            disableDropSound: r.sound === false
          },
          unknownLines: [],
          enabled: true,
          dirty: true,
          sourceLayer: 'customization'
        });
      }
      if (lp.currencyBlock && String(lp.currencyBlock).trim()) {
        const subAst = parseFilterText(lp.currencyBlock, { sourceVersion: 'Legacy Currency' });
        for (const sr of subAst.rules) {
          sr.sourceLayer = 'customization';
          sr.dirty = true;
          customRules.push(sr);
        }
      }
      if (lp.importantBlock && String(lp.importantBlock).trim()) {
        const subAst = parseFilterText(lp.importantBlock, { sourceVersion: 'Legacy Important' });
        for (const sr of subAst.rules) {
          sr.sourceLayer = 'customization';
          sr.dirty = true;
          customRules.push(sr);
        }
      }
      if (customRules.length > 0 || lp.classPreset) {
        const migrated = createEmptyFilterProfile(`${lp.name} (Migrated)`, {
          linkedBuild: lp.name,
          customRules,
          exportFilename: `PoE2_${String(lp.name).replace(/[^a-z0-9_-]/gi, '_')}`
        });
        store.profiles.push(migrated);
      }
    }
    store.migratedLegacy = true;
    return store;
  }

  function computeProfileDiff(ast, profile) {
    const p = profile || {};
    const itemOverrides = p.itemOverrides || {};
    const ruleOverrides = p.ruleOverrides || {};
    const baseByName = new Map();
    const baseById = new Map();
    for (const r of (ast?.rules || [])) {
      baseById.set(r.ruleId, r);
      for (const bt of (r.conditions?.BaseType?.values || [])) {
        const k = bt.toLowerCase();
        if (!baseByName.has(k)) baseByName.set(k, r);
      }
    }

    const modifiedItems = [];
    for (const [key, ov] of Object.entries(itemOverrides)) {
      if (!ov) continue;
      const base = (ov.ruleId && baseById.get(ov.ruleId)) || baseByName.get(key.toLowerCase()) || null;
      const changes = [];
      if (ov.visibility && ov.visibility !== 'Inherit') changes.push(`Visibility -> ${ov.visibility}`);
      if (ov.tier) changes.push(`Tier -> ${ov.tier}`);
      if (ov.actionsPatch) {
        if (ov.actionsPatch.fontSize) changes.push(`Font ${ov.actionsPatch.fontSize}`);
        if (ov.actionsPatch.soundId !== undefined) changes.push(`Sound ${ov.actionsPatch.soundId || 'Muted'}`);
        if (ov.actionsPatch.customSound) changes.push(`Custom Sound "${ov.actionsPatch.customSound}"`);
        if (ov.actionsPatch.textColor || ov.actionsPatch.borderColor || ov.actionsPatch.bgColor) changes.push('Colors edited');
        if (ov.actionsPatch.beam) changes.push(`Beam ${ov.actionsPatch.beam}`);
        if (ov.actionsPatch.minimapIcon) changes.push(`Icon ${ov.actionsPatch.minimapIcon}`);
      }
      if (ov.conditionsPatch && Object.keys(ov.conditionsPatch).length) changes.push('Conditions edited');
      if (changes.length === 0) continue;
      modifiedItems.push({
        key,
        ruleId: ov.ruleId || base?.ruleId || '',
        defaultVisibility: base?.visibility || 'Fallback',
        defaultTier: base?.tier || 'Standard',
        currentVisibility: ov.visibility && ov.visibility !== 'Inherit' ? ov.visibility : (base?.visibility || 'Show'),
        currentTier: ov.tier || base?.tier || 'Custom',
        summary: changes.join(', ')
      });
    }

    const modifiedRules = [];
    for (const [ruleId, rOv] of Object.entries(ruleOverrides)) {
      if (!rOv) continue;
      const base = baseById.get(ruleId);
      const changes = [];
      if (rOv.enabled === false) changes.push('Disabled');
      if (rOv.visibility) changes.push(`Visibility -> ${rOv.visibility}`);
      if (rOv.actionsPatch) changes.push('Style edited');
      if (rOv.conditionsPatch) changes.push('Conditions edited');
      if (!changes.length) continue;
      modifiedRules.push({
        ruleId,
        label: base?.comment || base?.sectionTitle || ruleId,
        line: base?.startLine || 0,
        summary: changes.join(', ')
      });
    }

    let strictnessHiddenCount = 0;
    if (p.strictness && p.strictness !== 'regular' && p.strictness !== 'campaign' && p.strictness !== 'custom') {
      for (const r of (ast?.rules || [])) {
        if (strictnessShouldHideRule(r, p.strictness)) strictnessHiddenCount++;
      }
    }

    const customRulesCount = Array.isArray(p.customRules) ? p.customRules.length : 0;
    const buildRulesCount = Array.isArray(p.buildRules) ? p.buildRules.length : 0;
    const totalChanges = modifiedItems.length + modifiedRules.length + customRulesCount + buildRulesCount + (strictnessHiddenCount > 0 ? 1 : 0);

    return {
      strictnessHiddenCount,
      modifiedItems,
      modifiedRules,
      customRulesCount,
      buildRulesCount,
      totalChanges
    };
  }

  function buildRulesFromBuild(build, ast, profile, opts = {}) {
    if (!build) return { preview: [], rules: [] };
    const sets = Array.isArray(build.equipmentSets) && build.equipmentSets.length
      ? build.equipmentSets
      : [{ items: build.items || [] }];
    const activeSet = sets[0] || { items: [] };
    const items = [...(activeSet.items || []), ...(build.flasks || []), ...(build.charms || []), ...(build.jewels || [])];
    const existingBuildKeys = new Set(
      (profile?.buildRules || []).map(r => `${(r.conditions?.BaseType?.values || []).join('|').toLowerCase()}::${r.conditions?.Rarity?.values?.[0] || ''}`)
    );
    const seen = new Set();
    const preview = [];
    const rules = [];
    const includeLeveling = Boolean(opts.includeLeveling);
    const minIlvl = Number(opts.minIlvl) || 0;

    for (const item of items) {
      if (!item || !item.baseType) continue;
      const baseType = String(item.baseType).trim();
      if (!baseType) continue;
      const isUnique = String(item.rarity || '').toLowerCase() === 'unique';
      const targetRarity = isUnique ? 'Unique' : 'Rare';
      const key = `${baseType.toLowerCase()}::${targetRarity}`;
      if (seen.has(key)) continue;
      seen.add(key);

      // Evaluate current filter behavior before build rule
      const simEval = ast
        ? evaluateItemAgainstFilter(ast.rules, {
            baseType,
            name: item.name || baseType,
            rarity: isUnique ? 'Unique' : 'Normal',
            itemClass: item.itemClass || '',
            itemLevel: minIlvl || 82,
            areaLevel: includeLeveling ? 45 : 78
          })
        : null;

      const alreadyInBuildRules = existingBuildKeys.has(key);
      const status = alreadyInBuildRules
        ? 'covered'
        : (simEval?.finalVisibility === 'Show' && ['S+', 'S', 'A'].includes(simEval?.terminalRule?.tier || '') ? 'covered' : 'new');

      const cond = { BaseType: { op: '==', values: [baseType] } };
      if (isUnique) cond.Rarity = { op: '==', values: ['Unique'] };
      else if (minIlvl > 0) cond.ItemLevel = { op: '>=', values: [minIlvl] };

      const style = isUnique
        ? { textColor: [255, 165, 80, 255], borderColor: [255, 165, 80, 255], bgColor: [48, 22, 12, 245], fontSize: 40, soundId: 1, soundVol: 240, minimapIcon: '0 Orange Star', beam: 'Orange' }
        : { textColor: [216, 245, 175, 255], borderColor: [130, 215, 120, 255], bgColor: [22, 42, 28, 240], fontSize: 38, soundId: 3, soundVol: 200, minimapIcon: '1 Green Diamond', beam: 'Green' };

      const rule = {
        ruleId: `build_${simpleHash(key + '_' + (build.name || 'build'))}`,
        comment: `Build Target (${build.name || 'Active Build'}): ${isUnique && item.name ? `${item.name} — ` : ''}${baseType}`,
        visibility: 'Show',
        continueMatching: false,
        conditions: cond,
        actions: style,
        unknownLines: [],
        enabled: true,
        dirty: true,
        sourceLayer: 'profile'
      };
      rules.push(rule);
      preview.push({
        baseType,
        itemName: item.name || baseType,
        rarity: targetRarity,
        slot: item.slot || '',
        status,
        currentVisibility: simEval?.finalVisibility || 'Show',
        rule
      });
    }
    return { preview, rules };
  }

  function migrateFilterProfile(oldBaseAst, newBaseAst, profile) {
    const cloned = JSON.parse(JSON.stringify(profile || createEmptyFilterProfile('Migrated Profile')));
    // Save rollback snapshot
    const snapshot = {
      snapshotId: `snap_${Date.now()}`,
      date: new Date().toISOString(),
      baseVersion: cloned.baseVersion,
      itemOverrides: JSON.parse(JSON.stringify(cloned.itemOverrides || {})),
      ruleOverrides: JSON.parse(JSON.stringify(cloned.ruleOverrides || {})),
      strictness: cloned.strictness
    };
    cloned.snapshots = [snapshot, ...(cloned.snapshots || [])].slice(0, 5);

    const newRules = newBaseAst?.rules || [];
    const newById = new Map(newRules.map(r => [r.ruleId, r]));
    const newBySig = new Map();
    const newByBase = new Map();
    for (const r of newRules) {
      const sig = `${r.visibility}::${r.comment || ''}::${(r.conditions?.BaseType?.values || []).slice(0, 5).join('|')}`;
      newBySig.set(sig, r);
      for (const bt of (r.conditions?.BaseType?.values || [])) {
        const k = bt.toLowerCase();
        if (!newByBase.has(k)) newByBase.set(k, r);
      }
    }
    const oldById = new Map((oldBaseAst?.rules || []).map(r => [r.ruleId, r]));

    const nextRuleOv = {};
    const conflicts = [];
    let preservedCount = 0;

    for (const [oldId, rOv] of Object.entries(cloned.ruleOverrides || {})) {
      if (newById.has(oldId)) {
        nextRuleOv[oldId] = rOv;
        preservedCount++;
        continue;
      }
      const oldRule = oldById.get(oldId);
      if (oldRule) {
        const sig = `${oldRule.visibility}::${oldRule.comment || ''}::${(oldRule.conditions?.BaseType?.values || []).slice(0, 5).join('|')}`;
        const hit = newBySig.get(sig);
        if (hit) {
          nextRuleOv[hit.ruleId] = rOv;
          preservedCount++;
          continue;
        }
      }
      conflicts.push({
        type: 'rule_removed',
        id: oldId,
        label: oldRule?.comment || oldId,
        message: 'Edited base rule was removed or changed structurally in the new base filter.'
      });
    }

    for (const [itemKey, ov] of Object.entries(cloned.itemOverrides || {})) {
      if (!ov) continue;
      if (ov.ruleId && !newById.has(ov.ruleId)) {
        const remap = newByBase.get(itemKey.toLowerCase());
        if (remap) {
          ov.ruleId = remap.ruleId;
          preservedCount++;
        } else {
          ov.ruleId = '';
          conflicts.push({
            type: 'item_rule_changed',
            id: itemKey,
            label: itemKey,
            message: `"${itemKey}" moved out of its original base rule; kept as a standalone override.`
          });
        }
      } else {
        preservedCount++;
      }
    }

    cloned.ruleOverrides = nextRuleOv;
    cloned.baseVersion = newBaseAst?.sourceVersion || 'Updated Base';
    cloned.lastModified = new Date().toISOString();

    return {
      migratedProfile: cloned,
      report: {
        preservedCount,
        conflictCount: conflicts.length,
        conflicts,
        snapshotId: snapshot.snapshotId
      }
    };
  }

  const SYNTHETIC_SIMULATION_SCENARIOS = [
    {
      id: 'endgame',
      label: 'Endgame Map Drops (Synthetic Area 80)',
      areaLevel: 80,
      items: [
        { baseType: 'Divine Orb', itemClass: 'Stackable Currency', rarity: 'Normal', itemLevel: 80, stackSize: 1 },
        { baseType: 'Mirror of Kalandra', itemClass: 'Stackable Currency', rarity: 'Normal', itemLevel: 80, stackSize: 1 },
        { baseType: 'Exalted Orb', itemClass: 'Stackable Currency', rarity: 'Normal', itemLevel: 80, stackSize: 1 },
        { baseType: 'Chaos Orb', itemClass: 'Stackable Currency', rarity: 'Normal', itemLevel: 80, stackSize: 1 },
        { baseType: 'Scroll of Wisdom', itemClass: 'Stackable Currency', rarity: 'Normal', itemLevel: 80, stackSize: 1 },
        { baseType: 'Greatsword', itemClass: 'Two Hand Swords', rarity: 'Rare', itemLevel: 82 },
        { baseType: 'Paragon Greathelm', itemClass: 'Helmets', rarity: 'Rare', itemLevel: 82 },
        { baseType: 'Heavy Belt', name: 'Headhunter', itemClass: 'Belts', rarity: 'Unique', itemLevel: 82 },
        { baseType: 'Waystone (Tier 15)', itemClass: 'Waystones', rarity: 'Rare', itemLevel: 80, waystoneTier: 15 },
        { baseType: 'Crude Bow', itemClass: 'Bows', rarity: 'Normal', itemLevel: 79 }
      ]
    },
    {
      id: 'campaign',
      label: 'Campaign Leveling (Synthetic Area 32)',
      areaLevel: 32,
      items: [
        { baseType: 'Orb of Transmutation', itemClass: 'Stackable Currency', rarity: 'Normal', itemLevel: 32, stackSize: 1 },
        { baseType: 'Regal Orb', itemClass: 'Stackable Currency', rarity: 'Normal', itemLevel: 32, stackSize: 1 },
        { baseType: 'Greater Life Flask', itemClass: 'Life Flasks', rarity: 'Magic', itemLevel: 32 },
        { baseType: 'Steel Sword', itemClass: 'One Hand Swords', rarity: 'Rare', itemLevel: 32 },
        { baseType: 'Scroll of Wisdom', itemClass: 'Stackable Currency', rarity: 'Normal', itemLevel: 32, stackSize: 1 }
      ]
    },
    {
      id: 'currency',
      label: 'Currency & Craft Orb Showcase (Synthetic Area 78)',
      areaLevel: 78,
      items: [
        { baseType: 'Mirror of Kalandra', itemClass: 'Stackable Currency', rarity: 'Normal', itemLevel: 78, stackSize: 1 },
        { baseType: "Hinekora's Lock", itemClass: 'Stackable Currency', rarity: 'Normal', itemLevel: 78, stackSize: 1 },
        { baseType: 'Divine Orb', itemClass: 'Stackable Currency', rarity: 'Normal', itemLevel: 78, stackSize: 1 },
        { baseType: 'Perfect Jeweller\'s Orb', itemClass: 'Stackable Currency', rarity: 'Normal', itemLevel: 78, stackSize: 1 },
        { baseType: 'Greater Exalted Orb', itemClass: 'Stackable Currency', rarity: 'Normal', itemLevel: 78, stackSize: 1 },
        { baseType: 'Fracturing Orb', itemClass: 'Stackable Currency', rarity: 'Normal', itemLevel: 78, stackSize: 1 },
        { baseType: 'Orb of Annulment', itemClass: 'Stackable Currency', rarity: 'Normal', itemLevel: 78, stackSize: 1 },
        { baseType: 'Vaal Orb', itemClass: 'Stackable Currency', rarity: 'Normal', itemLevel: 78, stackSize: 1 },
        { baseType: 'Artificer\'s Orb', itemClass: 'Stackable Currency', rarity: 'Normal', itemLevel: 78, stackSize: 1 },
        { baseType: 'Orb of Augmentation', itemClass: 'Stackable Currency', rarity: 'Normal', itemLevel: 78, stackSize: 1 }
      ]
    },
    {
      id: 'crafting',
      label: 'High iLvl Crafting Bases (Synthetic Area 82)',
      areaLevel: 82,
      items: [
        { baseType: 'Greatsword', itemClass: 'Two Hand Swords', rarity: 'Normal', itemLevel: 82 },
        { baseType: 'Warlord Cuirass', itemClass: 'Body Armours', rarity: 'Normal', itemLevel: 82 },
        { baseType: 'Paragon Greathelm', itemClass: 'Helmets', rarity: 'Normal', itemLevel: 82 },
        { baseType: 'Destroyer Mitts', itemClass: 'Gloves', rarity: 'Normal', itemLevel: 82 },
        { baseType: 'Totemic Greaves', itemClass: 'Boots', rarity: 'Normal', itemLevel: 82 },
        { baseType: 'Jade Amulet', itemClass: 'Amulets', rarity: 'Rare', itemLevel: 82 }
      ]
    },
    {
      id: 'waystones',
      label: 'Waystones & Tablets (Synthetic Area 79)',
      areaLevel: 79,
      items: [
        { baseType: 'Waystone (Tier 15)', itemClass: 'Waystones', rarity: 'Rare', itemLevel: 80, waystoneTier: 15 },
        { baseType: 'Waystone (Tier 10)', itemClass: 'Waystones', rarity: 'Magic', itemLevel: 75, waystoneTier: 10 },
        { baseType: 'Waystone (Tier 3)', itemClass: 'Waystones', rarity: 'Normal', itemLevel: 68, waystoneTier: 3 },
        { baseType: 'Breach Precursor Tablet', itemClass: 'Tablet', rarity: 'Magic', itemLevel: 79 },
        { baseType: 'Ritual Precursor Tablet', itemClass: 'Tablet', rarity: 'Magic', itemLevel: 79 }
      ]
    }
  ];

  function parseClipboardItemForSimulation(rawText) {
    const lines = String(rawText || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    if (!lines.length) return null;
    const item = { name: '', baseType: '', itemClass: '', rarity: 'Normal', itemLevel: 78, quality: 0, stackSize: 1, corrupted: false, waystoneTier: undefined };
    const mods = [];
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i];
      if (l.startsWith('Item Class:')) item.itemClass = l.slice(11).trim();
      else if (l.startsWith('Rarity:')) item.rarity = l.slice(7).trim();
      else if (l.startsWith('Item Level:')) item.itemLevel = Number(l.slice(11).trim()) || 78;
      else if (l.startsWith('Quality:')) item.quality = Number(l.replace(/[^0-9]/g, '')) || 0;
      else if (l.startsWith('Waystone Tier:')) item.waystoneTier = Number(l.replace(/[^0-9]/g, '')) || undefined;
      else if (l.startsWith('Stack Size:')) item.stackSize = Number((l.match(/Stack Size:\s*(\d+)/i) || [])[1]) || 1;
      else if (l === 'Corrupted') item.corrupted = true;
      else if (!l.startsWith('--------') && i >= 1 && i <= 4 && !item.name && !l.includes(':')) item.name = l;
      else if (!l.startsWith('--------') && i >= 2 && i <= 5 && item.name && !item.baseType && !l.includes(':')) item.baseType = l;
      else if (i > 4 && !l.startsWith('--------') && !l.startsWith('{') && !l.startsWith('Requirements')) mods.push(l);
    }
    if (!item.baseType) item.baseType = item.name;
    if (!item.name) item.name = item.baseType;
    if (mods.length) item.mods = mods;
    return item.baseType ? item : null;
  }

  return {
    FILTER_CATEGORIES,
    STRICTNESS_PROFILES,
    THEME_PRESETS,
    TIER_STYLES,
    SYNTHETIC_SIMULATION_SCENARIOS,
    parseFilterText,
    serializeRule,
    compileFilter,
    evaluateItemAgainstFilter,
    detectFilterConflicts,
    buildFilterCatalog,
    getTierStyleActions,
    createEmptyFilterProfile,
    migrateLegacyProfiles,
    computeProfileDiff,
    buildRulesFromBuild,
    migrateFilterProfile,
    parseClipboardItemForSimulation
  };
});
