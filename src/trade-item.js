let CraftingCoreRef = null;
try { CraftingCoreRef = require('./crafting-core'); } catch {}

const RARITIES = new Set(['normal', 'magic', 'rare', 'unique']);
const MOD_KINDS = new Set(['explicit', 'implicit', 'fractured', 'crafted', 'enchant', 'rune', 'augment', 'desecrated', 'mutated', 'bonded', 'sanctified', 'veiled', 'skill']);
const METADATA = /^(?:Item Level|Requires|Requirements|Quality|Sockets|Item Class|Rarity|Level|Stack Size|Unidentified|Corrupted|Mirrored|Split|Note|Fractured Item|Limited to|Radius)(?:\s*:|$)|^(?:Armour|Evasion Rating|Energy Shield|Chance to Block|Block Chance|Physical Damage|Elemental Damage|Fire Damage|Cold Damage|Lightning Damage|Chaos Damage|Critical Hit Chance|Attacks per Second|Weapon Range|Charm Slots)\s*:/i;
const ARMOUR_CLASSES = /^(?:Body Armours|Boots|Gloves|Helmets|Bucklers|Crest Shields|Targes|Tower Shields|Foci)$/;
const MARTIAL_WEAPON_CLASSES = /^(?:One Hand Swords|Two Hand Swords|One Hand Axes|Two Hand Axes|One Hand Maces|Two Hand Maces|Bows|Crossbows|Daggers|Claws|Quarterstaves|Spears|Flails|Talons)$/;
const LOCAL_DEFENCE = /^(?:[+-]?\d+(?:\.\d+)? to |\d+(?:\.\d+)?% increased )(?:armour|evasion rating|maximum energy shield|block chance)(?: and (?:armour|evasion rating|maximum energy shield))*$/;
const LOCAL_WEAPON = /^(?:[+-]?\d+(?:\.\d+)? to accuracy rating|\d+(?:\.\d+)?% increased attack speed)$/;
const CANONICAL_DUP_HASHES = new Set([
  'stat_3981240776',     // # to Spirit (equipment)
  'stat_587431675',      // #% increased Critical Hit Chance (equipment/global)
  'stat_1379411836',     // # to all Attributes
  'stat_3984865854',     // #% increased Spirit
  'stat_2582079000',     // Has # Charm Slot
  'stat_3336230913',     // # to maximum Runic Ward
  'stat_57434274',       // #% increased Experience gain
  'stat_448592698|161',  // +# to Level of all Skeletal Sniper Skills (live active ID)
  'stat_448592698|199'   // +# to Level of all Herald of Blood Skills (live active ID)
]);

function plainStat(text) {
  return text.replace(/\[[^\[\]|]+\|([^\[\]]+)\]/g, '$1')
    .replace(/\[([a-z][a-z\d_ ]*)\]/gi, '$1').replace(/<[^>\n]*>/g, '').trim();
}

function clean(text) {
  return plainStat(text.normalize('NFKC')).replace(/[−–—]/g, '-');
}

function normalizeStat(text) {
  return clean(text).replace(/(?<=\d)\s*\([+-]?\d+(?:\.\d+)?\s*-\s*[+-]?\d+(?:\.\d+)?\)(?=%|\s|$)/g, '')
    .replace(/\+(?=[\d#])/g, '').replace(/\s+/g, ' ').toLowerCase();
}

function statPattern(template) {
  const pattern = normalizeStat(template).split('#')
    .map(part => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('(-?\\d+(?:\\.\\d+)?)');
  return new RegExp('^' + pattern + '$');
}

function invertPolarity(normalized) {
  const hasReduced = /\breduced\b/i.test(normalized);
  const hasIncreased = /\bincreased\b/i.test(normalized);
  const hasLess = /\bless\b/i.test(normalized);
  const hasMore = /\bmore\b/i.test(normalized);
  if (hasReduced !== hasIncreased && !hasLess && !hasMore) {
    return normalized.replace(/\b(?:reduced|increased)\b/gi, m => (m.toLowerCase() === 'reduced' ? 'increased' : 'reduced'));
  }
  if (hasLess !== hasMore && !hasReduced && !hasIncreased) {
    return normalized.replace(/\b(?:less|more)\b/gi, m => (m.toLowerCase() === 'less' ? 'more' : 'less'));
  }
  return '';
}

function statValues(template, description) {
  const norm = normalizeStat(description);
  const pat = statPattern(template);
  const direct = pat.exec(norm);
  if (direct) return direct.slice(1).map(Number);
  const flipped = invertPolarity(norm);
  if (!flipped) return undefined;
  const inv = pat.exec(flipped);
  return inv ? inv.slice(1).map(v => -Number(v)) : undefined;
}

function parseItem(raw) {
  if (typeof raw !== 'string' || raw.length > 32000) throw new Error('Enter valid PoE 2 item text.');
  const sections = raw.split(/^\s*-{5,}\s*$/m).map(section => section.split(/\r?\n/).map(clean).filter(Boolean));
  const header = sections.shift();
  const rarityAt = header.findIndex(line => /^Rarity:\s+/i.test(line));
  const classLine = header.find(line => /^Item Class:\s+/i.test(line));
  const rarity = header[rarityAt]?.replace(/^Rarity:\s+/i, '').toLowerCase();
  const names = header.slice(rarityAt + 1);
  const named = (rarity === 'rare' || rarity === 'unique') && names.length === 2;
  if (rarityAt < 0 || !classLine || !names[0] || names.length > 2) {
    throw new Error('Could not read PoE 2 item text. Set the game language to English and press Ctrl+C while hovering over the item.');
  }
  const item = {
    rarity, name: named ? names[0] : '', type: named ? names[1] : names[0],
    itemClass: classLine.replace(/^Item Class:\s+/i, ''),
    level: undefined, corrupted: false, unidentified: false, modSections: []
  };
  const parseNumRangeAvg = val => {
    const nums = [...String(val || '').matchAll(/(\d+(?:\.\d+)?)\s*-\s*(\d+(?:\.\d+)?)/g)];
    if (!nums.length) return 0;
    return nums.reduce((acc, m) => acc + (Number(m[1]) + Number(m[2])) / 2, 0);
  };
  const props = {};
  const usageHints = [];
  const flavourLines = [];
  const isSocketHintLine = line => /^Place into an allocated (?:Jewel|Time-Lost) Socket\b|^Right click to remove from the Socket\.?$/i.test(line);
  const isFlavourSection = (section, idx) => {
    if (rarity !== 'unique' || !section.length || idx === 0) return false;
    return section.every(line =>
      /^["“”'].+["“”']$/.test(line) &&
      !/[\d+%]|\b(?:grants|allocates|adds|triggers|immune|cannot|increased|reduced|more|less)\b/i.test(line)
    );
  };
  for (let sIdx = 0; sIdx < sections.length; sIdx++) {
    const section = sections[sIdx];
    const level = section.find(line => /^Item Level: \d+$/i.test(line));
    if (level) item.level = Number(level.split(':')[1]);
    item.corrupted ||= section.includes('Corrupted');
    item.unidentified ||= section.includes('Unidentified');
    for (const line of section) {
      const m = line.match(/^(Armour|Evasion Rating|Energy Shield|Quality|Sockets|Physical Damage|Elemental Damage|Fire Damage|Cold Damage|Lightning Damage|Chaos Damage|Attacks per Second|Critical Hit Chance):\s*(.+)$/i);
      if (m) props[m[1].toLowerCase()] = m[2].trim();
    }
    if (section.length && section.every(isSocketHintLine)) {
      usageHints.push(...section);
      continue;
    }
    if (isFlavourSection(section, sIdx)) {
      flavourLines.push(...section);
      continue;
    }
    if (section.length && !section.some(line => METADATA.test(line))) {
      const cleanedSection = section.filter(line => {
        if (isSocketHintLine(line)) { usageHints.push(line); return false; }
        return true;
      });
      if (cleanedSection.length) item.modSections.push(cleanedSection);
    }
  }
  if (usageHints.length) item.usageHint = usageHints.join('\n');
  if (flavourLines.length) item.flavourText = flavourLines.join('\n');
  const aps = Number(String(props['attacks per second'] || '').match(/[\d.]+/)?.[0]) || 0;
  const physAvg = parseNumRangeAvg(props['physical damage']);
  const eleAvg = parseNumRangeAvg(props['elemental damage'])
    + parseNumRangeAvg(props['fire damage'])
    + parseNumRangeAvg(props['cold damage'])
    + parseNumRangeAvg(props['lightning damage']);
  const chaosAvg = parseNumRangeAvg(props['chaos damage']);
  const pdps = aps && physAvg ? Number((physAvg * aps).toFixed(1)) : 0;
  const edps = aps && eleAvg ? Number((eleAvg * aps).toFixed(1)) : 0;
  const cdps = aps && chaosAvg ? Number((chaosAvg * aps).toFixed(1)) : 0;
  const totalDps = Number((pdps + edps + cdps).toFixed(1));
  const ar = Number(String(props['armour'] || '').match(/\d+/)?.[0]) || 0;
  const ev = Number(String(props['evasion rating'] || '').match(/\d+/)?.[0]) || 0;
  const es = Number(String(props['energy shield'] || '').match(/\d+/)?.[0]) || 0;
  const q = Number(String(props['quality'] || '').match(/\d+/)?.[0]) || 0;
  const q20Pdps = pdps && q < 20 ? Number((pdps * (1.2 / (1 + q / 100))).toFixed(1)) : pdps;
  const q20TotalDps = totalDps && q < 20 && pdps ? Number((q20Pdps + edps + cdps).toFixed(1)) : totalDps;
  const socketsRaw = String(props['sockets'] || '').trim();
  const parsedSockets = /^\d+$/.test(socketsRaw)
    ? Number(socketsRaw)
    : ((socketsRaw.match(/\bS\b/gi) || []).length || (socketsRaw.match(/S/gi) || []).length);
  if (parsedSockets > 0) item.sockets = parsedSockets;
  if (totalDps || ar || ev || es || q || aps) {
    item.combatSummary = {
      ...(totalDps ? { totalDps: Math.round(totalDps), pdps: Math.round(pdps), edps: Math.round(edps), cdps: Math.round(cdps) } : {}),
      ...(q < 20 && q20TotalDps > totalDps ? { q20TotalDps: Math.round(q20TotalDps), q20Pdps: Math.round(q20Pdps) } : {}),
      ...(aps ? { aps } : {}),
      ...(ar ? { ar } : {}),
      ...(ev ? { ev } : {}),
      ...(es ? { es } : {}),
      ...(q ? { quality: q } : {})
    };
  }
  return item;
}

function resolveBase(item, groups) {
  const matches = new Map();
  const entries = groups.flatMap(group => group.entries || []);
  const uniqueEntries = item.rarity === 'unique' && item.name
    ? entries.filter(entry => entry.name === item.name && entry.type === item.type) : [];
  for (const entry of uniqueEntries.length ? uniqueEntries : entries.filter(entry => !entry.name)) {
    if (!entry.type) continue;
    const base = entry.type;
    if (item.type !== base && !(item.rarity === 'magic' && (
      item.type.endsWith(' ' + base) || item.type.startsWith(base + ' of ') || item.type.includes(' ' + base + ' of ')
    ))) continue;
    const existing = matches.get(base) || new Set();
    existing.add(entry.disc || '');
    matches.set(base, existing);
  }
  const candidates = [...matches].sort(([a], [b]) => b.length - a.length);
  if (!candidates.length) {
    if (item.rarity === 'magic') throw new Error('The Trade catalogue has no matching base type for this Magic item.');
    return { type: item.type };
  }
  const [type, discriminators] = candidates[0];
  if (candidates[1]?.[0].length === type.length || discriminators.size > 1) {
    throw new Error('Multiple Trade bases matched. Select the base type on the official Trade site.');
  }
  const [disc] = discriminators;
  return { type, disc };
}

function makeStatIndex(groups) {
  const index = new Map();
  for (const entry of groups.flatMap(group => group.entries || [])) {
    const kind = entry?.id?.split('.')[0];
    if (!MOD_KINDS.has(kind) || typeof entry.text !== 'string' || !entry.text || entry.option) continue;
    const local = /\s+\(Local\)$/i.test(entry.text);
    const template = plainStat(entry.text.replace(/\s+\(Local\)$/i, ''));
    const entries = index.get(kind) || [];
    entries.push({ id: entry.id, local, template, pattern: statPattern(template) });
    index.set(kind, entries);
  }
  return index;
}

function modLine(line, inheritedKind) {
  let kind = inheritedKind;
  const tags = [];
  const text = line.replace(/(?:\s+\([a-z]+\))+$/i, suffix => {
    const names = [...suffix.matchAll(/\(([a-z]+)\)/gi)].map(match => match[1].toLowerCase());
    if (!names.every(name => MOD_KINDS.has(name))) return suffix;
    tags.push(...names);
    return '';
  });
  if (tags.length === 1) [kind] = tags;
  if (new Set(tags).size > 1) kind = 'ambiguous';
  return { text, kind, tagged: tags.length > 0 };
}

function findStat(text, kind, index, ctx) {
  const opts = typeof ctx === 'boolean' ? { ordinaryArmour: ctx, martialWeapon: false, isArmourClass: ctx } : (ctx || {});
  const hasLocalTag = /\s+\(Local\)$/i.test(text);
  const normalized = normalizeStat(text.replace(/\s+\(Local\)$/i, ''));
  const kinds = kind === 'rune' || kind === 'augment'
    ? ['rune', 'augment']
    : (kind === 'explicit' && /^grants skill:/i.test(normalized) ? ['explicit', 'skill'] : [kind]);
  const lookup = (probe, searchKinds = kinds) => {
    const matches = new Map();
    for (const bucket of searchKinds) {
      for (const entry of index.get(bucket) || []) {
        const match = entry.pattern.exec(probe);
        if (match) matches.set(entry.id, { entry, rolls: match.slice(1).map(Number) });
      }
    }
    return [...matches.values()];
  };

  let negated = false;
  let probeNorm = normalized;
  let candidates = lookup(normalized);
  if (!candidates.length && /\bto physical damage taken\b/i.test(normalized)) {
    const droppedTo = normalized.replace(/\bto physical damage taken\b/i, 'physical damage taken');
    candidates = lookup(droppedTo);
    if (candidates.length) probeNorm = droppedTo;
  }
  if (!candidates.length) {
    const flipped = invertPolarity(normalized);
    if (flipped) {
      const invCandidates = lookup(flipped);
      if (invCandidates.length) {
        candidates = invCandidates;
        probeNorm = flipped;
        negated = true;
      }
    }
  }
  // Unique Jewels / Diamonds & Uniques sometimes display enchant/implicit/skill lines without section tags
  if (!candidates.length && kind === 'explicit') {
    for (const fallbackKind of ['enchant', 'implicit', 'skill']) {
      candidates = lookup(normalized, [fallbackKind]);
      if (candidates.length) break;
      const flipped = invertPolarity(normalized);
      if (flipped) {
        candidates = lookup(flipped, [fallbackKind]);
        if (candidates.length) { probeNorm = flipped; negated = true; break; }
      }
    }
  }
  if (hasLocalTag) candidates = candidates.filter(({ entry }) => entry.local);
  // Defensive affixes on ordinary armour modify the item's own defences; on weapons, Accuracy/Attack Speed are local.
  if (!hasLocalTag && candidates.length > 1 && ['explicit', 'fractured', 'crafted', 'desecrated'].includes(kind)) {
    if (LOCAL_DEFENCE.test(probeNorm)) {
      const scoped = opts.ordinaryArmour
        ? candidates.filter(({ entry }) => entry.local)
        : !opts.isArmourClass ? candidates.filter(({ entry }) => !entry.local) : [];
      if (scoped.length) candidates = scoped;
    } else if (LOCAL_WEAPON.test(probeNorm)) {
      const scoped = opts.martialWeapon
        ? candidates.filter(({ entry }) => entry.local)
        : candidates.filter(({ entry }) => !entry.local);
      if (scoped.length) candidates = scoped;
    }
  }
  if (!hasLocalTag && candidates.length > 1) {
    const direct = candidates.filter(({ entry }) => !entry.id.includes('|'));
    if (direct.length > 0 && direct.length < candidates.length) candidates = direct;
  }
  if (!hasLocalTag && candidates.length > 1) {
    const canonical = candidates.filter(({ entry }) => {
      const hashFull = entry.id.split('.')[1] || '';
      const hashBase = hashFull.split('|')[0];
      return CANONICAL_DUP_HASHES.has(hashFull) || CANONICAL_DUP_HASHES.has(hashBase);
    });
    if (canonical.length === 1) candidates = canonical;
  }
  if (!candidates.length || candidates.length > 4) {
    return { kind, reason: candidates.length ? 'Multiple Trade stats matched' : 'No Trade stat matched' };
  }
  const [{ entry, rolls }] = candidates;
  const altIds = candidates.length > 1 ? candidates.map(c => c.entry.id) : undefined;
  // Use the copied roll only when the catalogue defines one numeric field.
  return {
    id: entry.id,
    kind: entry.id.split('.')[0] || kind,
    local: entry.local,
    template: entry.template,
    roll: rolls.length === 1 ? rolls[0] : undefined,
    numeric: rolls.length > 0,
    ...(altIds ? { altIds } : {}),
    ...(negated ? { negated: true } : {})
  };
}

function resolveAffixTierCode(text, kind, itemClass, headerMeta = {}) {
  let affix = headerMeta.affix || '';
  let tierNum = Number.isFinite(headerMeta.tierNum) ? headerMeta.tierNum : null;
  let mLvl = Number.isFinite(headerMeta.modLevel) ? headerMeta.modLevel : null;
  if (CraftingCoreRef && ['explicit', 'desecrated', 'fractured', 'crafted', 'mutated'].includes(kind) && (!affix || !tierNum)) {
    try {
      const det = CraftingCoreRef.resolveModifierDetails(text, itemClass || '', {
        defaultOrigin: kind,
        affixType: affix === 'prefix' ? 'Prefix' : (affix === 'suffix' ? 'Suffix' : undefined),
        tierNum
      });
      if (det) {
        if (!affix && (det.affixType === 'Prefix' || det.affixType === 'Suffix')) {
          affix = det.affixType.toLowerCase();
        }
        if (!tierNum && Number.isFinite(det.tierNum)) tierNum = det.tierNum;
        if (!mLvl && Number.isFinite(det.modLevel)) mLvl = det.modLevel;
      }
    } catch {}
  }
  let tier = '';
  if (affix === 'prefix') tier = tierNum ? `P${tierNum}` : 'P';
  else if (affix === 'suffix') tier = tierNum ? `S${tierNum}` : 'S';
  else if (tierNum) tier = `T${tierNum}`;
  return {
    ...(tier ? { tier } : {}),
    ...(affix ? { affix } : {}),
    ...(headerMeta.affixName ? { affixName: headerMeta.affixName } : {}),
    ...(mLvl ? { modLevel: mLvl } : {})
  };
}

function resolveMods(item, index) {
  const stats = [];
  const seen = new Map();
  const isArmourClass = ARMOUR_CLASSES.test(item.itemClass);
  const statCtx = {
    ordinaryArmour: item.rarity !== 'unique' && isArmourClass,
    isArmourClass,
    martialWeapon: item.rarity !== 'unique' && MARTIAL_WEAPON_CLASSES.test(item.itemClass)
  };
  for (const section of item.modSections) {
    let kind = 'explicit';
    let headerMeta = {};
    for (let i = 0; i < section.length; i++) {
      const line = section[i];
      if (line.startsWith('{')) {
        const header = line.match(/^\{\s*(\w+)(?:\s+(Prefix|Suffix))?\s+Modifier(?:\s+"([^"]+)")?(?:[^}]*?\(\s*(?:Tier|Rank)\s*:\s*(\d+)\s*\))?/i);
        const tag = header?.[1]?.toLowerCase();
        kind = MOD_KINDS.has(tag) ? tag : 'explicit';
        const affixMatch = line.match(/\b(Prefix|Suffix)\b/i);
        const tierMatch = line.match(/\(\s*(?:Tier|Rank)\s*:\s*(\d+)\s*\)/i);
        const nameMatch = line.match(/"([^"]+)"/);
        headerMeta = {
          affix: affixMatch ? affixMatch[1].toLowerCase() : '',
          tierNum: tierMatch ? Number(tierMatch[1]) : null,
          affixName: nameMatch ? nameMatch[1] : ''
        };
        continue;
      }
      const first = modLine(line, kind);
      let stat = findStat(first.text, first.kind, index, statCtx);
      let text = first.text;
      for (let length = 2; length <= 4 && i + length <= section.length; length++) {
        const lines = section.slice(i, i + length);
        if (lines.slice(1).some(value => value.startsWith('{'))) break;
        const parts = lines.map(value => modLine(value, kind));
        const tagged = new Set(parts.filter(part => part.tagged).map(part => part.kind));
        if (tagged.size > 1) break;
        const groupKind = [...tagged][0] || kind;
        const joined = parts.map(part => part.text).join('\n');
        const candidate = findStat(joined, groupKind, index, statCtx);
        if (candidate.id) {
          stat = candidate;
          text = joined;
        }
      }
      i += text.split('\n').length - 1;
      const tierInfo = resolveAffixTierCode(text, stat.kind || kind, item.itemClass, headerMeta);
      headerMeta = {};
      const next = { text, ...stat, ...tierInfo };
      if (!stat.id) {
        stats.push(next);
        continue;
      }
      const [domain, hash] = stat.id.split('.');
      // Trade returns a single combined roll under the desecrated ID when that affix contributes.
      const key = Number.isFinite(stat.roll) && (domain === 'explicit' || domain === 'desecrated') ? hash : stat.id;
      const previous = seen.get(key);
      if (!previous) {
        seen.set(key, next);
        stats.push(next);
      } else if (Number.isFinite(previous.roll) && Number.isFinite(next.roll)) {
        const tierRank = t => {
          const m = /^([PS])(\d+)$/i.exec(String(t || ''));
          return m ? Number(m[2]) : 99;
        };
        previous.components ??= [previous.roll];
        previous.components.push(next.roll);
        if (previous.tier || next.tier) {
          previous.tiers ??= previous.tier ? [previous.tier] : [];
          if (next.tier) previous.tiers.push(next.tier);
        }
        previous.roll = Number(previous.components.reduce((total, roll) => total + roll, 0).toPrecision(12));
        previous.text = previous.template.replace('#', String(previous.roll));
        if (next.tier && (!previous.tier || tierRank(next.tier) < tierRank(previous.tier))) {
          previous.tier = next.tier;
        }
        if (next.id && previous.id && next.id !== previous.id) {
          previous.altIds = [...new Set([...(previous.altIds || [previous.id]), ...(next.altIds || [next.id])])];
        }
        if (domain === 'desecrated') {
          previous.id = next.id;
          previous.kind = next.kind;
          if (next.affix) previous.affix = next.affix;
        }
      } else {
        stats.push({ text, kind: stat.kind, ...tierInfo, reason: 'Duplicate Trade stat with multiple values' });
      }
    }
  }
  return stats;
}

function buildQuery(item, options = {}) {
  const type = item.disc ? { option: item.type, discriminator: item.disc } : item.type;
  const query = { status: { option: options.market === 'securable' ? 'securable' : 'available' }, type, stats: [], filters: {} };
  const rarity = options.rarity === 'any' ? '' : RARITIES.has(options.rarity) ? options.rarity : item.rarity;
  if (RARITIES.has(rarity)) query.filters.type_filters = { filters: { rarity: { option: rarity } } };
  if (item.rarity === 'unique' && item.name) query.name = item.disc
    ? { option: item.name, discriminator: item.disc } : item.name;
  const misc = {};
  if (options.corrupted === 'true' || options.corrupted === 'false') {
    misc.corrupted = { option: options.corrupted };
  } else if (options.corrupted !== 'any' && options.sameCorruption && RARITIES.has(item.rarity)) {
    misc.corrupted = { option: item.corrupted ? 'true' : 'false' };
  }
  if (Number.isFinite(options.minLevel) && options.minLevel > 0) misc.ilvl = { min: Math.floor(options.minLevel) };
  else if (options.sameItemLevel && item.level) misc.ilvl = { min: item.level };
  if (Object.keys(misc).length) query.filters.misc_filters = { filters: misc };
  const equip = {};
  if (Number.isFinite(options.minSockets) && options.minSockets > 0) {
    equip.rune_sockets = { min: Math.floor(options.minSockets) };
  }
  const dpsKey = ['dps', 'pdps', 'edps'].includes(options.dpsKind) ? options.dpsKind : 'dps';
  const minDps = Number.isFinite(options.minDps) && options.minDps > 0 ? Math.floor(options.minDps) : null;
  const maxDps = Number.isFinite(options.maxDps) && options.maxDps > 0 ? Math.floor(options.maxDps) : null;
  if (minDps !== null && maxDps !== null && minDps > maxDps) {
    throw new Error('Minimum DPS exceeds maximum DPS.');
  }
  if (minDps !== null || maxDps !== null) {
    equip[dpsKey] = {
      ...(minDps !== null ? { min: minDps } : {}),
      ...(maxDps !== null ? { max: maxDps } : {})
    };
  }
  if (Object.keys(equip).length) query.filters.equipment_filters = { filters: equip };
  const priceFilter = {};
  if (['exalted', 'divine', 'chaos'].includes(options.currency)) priceFilter.option = options.currency;
  if (Number.isFinite(options.minPrice) && options.minPrice > 0) priceFilter.min = options.minPrice;
  if (Number.isFinite(options.maxPrice) && options.maxPrice > 0) priceFilter.max = options.maxPrice;
  if (Object.keys(priceFilter).length) query.filters.trade_filters = { filters: { price: priceFilter } };

  const filters = [];
  const orGroups = [];
  const selected = new Set();
  const available = new Map(item.stats.filter(stat => stat.id).map(stat => [stat.id, stat]));
  for (const input of Array.isArray(options.stats) ? options.stats : []) {
    const stat = available.get(input?.id);
    if (!stat || selected.has(stat.id)) continue;
    const value = {};
    for (const bound of ['min', 'max']) {
      if (stat.numeric && Number.isFinite(input[bound])) value[bound] = input[bound];
    }
    if (value.min > value.max) throw new Error(`Minimum exceeds maximum: ${stat.text}`);
    if (stat.negated && Object.keys(value).length) {
      const inverted = {};
      if (Number.isFinite(value.min)) inverted.max = -value.min;
      if (Number.isFinite(value.max)) inverted.min = -value.max;
      delete value.min;
      delete value.max;
      Object.assign(value, inverted);
    }
    selected.add(stat.id);
    const valPart = Object.keys(value).length ? { value } : {};
    filters.push({ id: stat.id, ...valPart });
    if (Array.isArray(stat.altIds) && stat.altIds.length > 1) {
      orGroups.push({ statId: stat.id, altIds: stat.altIds, valPart });
    }
  }
  if (filters.length) {
    const min = Number.isInteger(options.minimum) ? Math.max(1, Math.min(filters.length, options.minimum)) : filters.length;
    if (min < filters.length) {
      query.stats.push({ type: 'count', value: { min }, filters });
    } else if (orGroups.length) {
      const orSet = new Set(orGroups.map(g => g.statId));
      const directFilters = filters.filter(f => !orSet.has(f.id));
      if (directFilters.length) query.stats.push({ type: 'and', filters: directFilters });
      for (const grp of orGroups) {
        query.stats.push({
          type: 'count',
          value: { min: 1 },
          filters: grp.altIds.map(id => ({ id, ...grp.valPart }))
        });
      }
    } else {
      query.stats.push({ type: 'and', filters });
    }
  }
  return { query, sort: { price: options.priceOrder === 'desc' ? 'desc' : 'asc' } };
}

module.exports = { parseItem, resolveBase, makeStatIndex, resolveMods, buildQuery, plainStat, statValues };
