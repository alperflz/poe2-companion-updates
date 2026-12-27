'use strict';

function decodeHtmlEntities(str) {
  return String(str || '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#0*39;|&#x0*27;/gi, "'")
    .replace(/&ndash;/gi, '–')
    .replace(/&mdash;/gi, '—')
    .replace(/&#(\d+);/g, (_m, n) => String.fromCharCode(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex) => String.fromCharCode(parseInt(hex, 16)));
}

function cleanInlineHtml(html) {
  const normalized = String(html || '')
    .replace(/<span[^>]*class="[^"]*ndash[^"]*"[^>]*>[\s\S]*?<\/span>/gi, '–')
    .replace(/<br\s*\/?>/gi, ' ');
  return decodeHtmlEntities(normalized.replace(/<[^>]+>/g, ''))
    .replace(/\s+/g, ' ')
    .replace(/\s*:\s*/g, ': ')
    .trim();
}

const LEGACY_GEM_ALIASES = {
  'martial tempo': ['Rapid Attacks I', 'Rapid Attacks II'],
  'arcane tempo': ['Rapid Casting I', 'Rapid Casting II'],
  'scattershot': ['Multishot I', 'Multishot II'],
  'concentrated effect': ['Concentrated Area'],
  'primal armament': ['Elemental Armament I', 'Elemental Armament II'],
  'inspiration': ['Efficiency I', 'Efficiency II'],
  'persistence': ['Prolonged Duration I', 'Prolonged Duration II'],
  'prolonged duration': ['Prolonged Duration I', 'Prolonged Duration II'],
  'acceleration': ['Projectile Acceleration', 'Projectile Acceleration I', 'Projectile Acceleration II'],
  'overpower': ['Stun I', 'Stun II', 'Overpowering Fury'],
  'twofold': ['Heightened Charges'],
  'magnified effect': ['Magnified Area I', 'Magnified Area II', 'Magnified Area'],
  'life thief': ['Life Leech I', 'Life Leech II', 'Life Leech III'],
  'soul thief': ['Mana Leech'],
  'ingenuity': ['Cooldown Recovery I', 'Cooldown Recovery II', 'Cooldown Recovery'],
  'comorbidity': ['Escalating Poison'],
  'deceleration': ['Heavy Projectiles I', 'Heavy Projectiles II'],
  'additional remnant': ['Abundant Remnants I', 'Abundant Remnants II'],
  'additional remnants': ['Abundant Remnants I', 'Abundant Remnants II'],
  'dissipate': ['Harmonic Remnants I', 'Harmonic Remnants II'],
  'interlude': ['Remnant Potency', 'Remnant Resonance', 'Remnant Potency III'],
  'interlude ii': ['Remnant Resonance', 'Remnant Potency III', 'Remnant Potency'],
  'interlude iii': ['Remnant Potency III', 'Remnant Resonance', 'Remnant Potency'],
  'chaos infusion': ['Chaos Attunement'],
  'cold infusion': ['Cold Attunement'],
  'fire infusion': ['Fire Attunement'],
  'lightning infusion': ['Lightning Attunement'],
  'tacatis ire': ["Tacati's Ire"],
  'khatals rejuvenation': ["Khatal's Rejuvenation"],
  'uul netols embrace': ["Uul-Netol's Embrace"],
  'ataluis bloodletting': ["Atalui's Bloodletting"],
  'atalui bloodletting': ["Atalui's Bloodletting"]
};

function looseGemKey(str) {
  return String(str || '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

function normalizeGemQueryName(raw) {
  let clean = String(raw || '')
    .replace(/\s*\[(?:Lv\.?|Level)\s*\d+\]/gi, '')
    .replace(/\s*\((?:Lv\.?|Level)\s*\d+[^)]*\)/gi, '')
    .replace(/\s*\((?:Active|Support|Spirit|Meta|Weapon)\)/gi, '')
    .replace(/\s*\([^)]+\)\s*$/g, '')
    .replace(/^\s*Support\s*Gem\s*:\s*/i, '')
    .replace(/\s+/g, ' ')
    .trim();
  return clean;
}

function buildGemSlugCandidates(name, options = {}) {
  const clean = normalizeGemQueryName(name);
  if (!clean) return [];
  const kind = String(options?.kind || '').toLowerCase();
  const knownGemKeys = options?.knownGemKeys instanceof Set ? options.knownGemKeys : null;
  const noQuotes = clean.replace(/['’`]/g, '');
  const hasTier = /\s+(?:I|II|III|IV|V)$/i.test(clean);
  const noTier = clean.replace(/\s+(?:I|II|III|IV|V)$/i, '').trim();
  const noTierNoQuotes = noTier.replace(/['’`]/g, '');

  const rawVariants = [];
  const pushVar = v => {
    const t = String(v || '').trim();
    if (t && !rawVariants.includes(t)) rawVariants.push(t);
  };

  // If gem-icons.json has an exact, tiered, or loose-punctuation match, check those first to avoid 404 roundtrips
  if (knownGemKeys && knownGemKeys.size) {
    const lowerClean = clean.toLowerCase();
    const lowerNoTier = noTier.toLowerCase();
    const looseMap = new Map();
    for (const gk of knownGemKeys) {
      const lk = looseGemKey(gk);
      if (lk && !looseMap.has(lk)) looseMap.set(lk, gk);
    }
    const formatGemTitle = rawKey => String(rawKey || '').replace(/\b([ivx]+)$/i, m => m.toUpperCase()).replace(/\b\w/g, (ch, idx, str) => {
      const prev = idx > 0 ? str[idx - 1] : '';
      if (prev === "'" || prev === '’') return ch.toLowerCase();
      const wordMatch = str.slice(idx).match(/^[a-z0-9'’]+/i);
      const w = wordMatch ? wordMatch[0].toLowerCase() : '';
      if (idx > 0 && /^(of|the|and|in|on|to|for|with|from|at|into)$/i.test(w)) return ch.toLowerCase();
      return ch.toUpperCase();
    });
    for (const probe of [
      lowerClean,
      `${lowerClean} i`,
      `${lowerClean} ii`,
      `${lowerClean} iii`,
      `${lowerNoTier} i`,
      `${lowerNoTier} ii`,
      `${lowerNoTier} support`
    ]) {
      const matched = knownGemKeys.has(probe) ? probe : looseMap.get(looseGemKey(probe));
      if (matched) {
        const exact = matched === lowerClean ? clean : formatGemTitle(matched);
        pushVar(exact.replace(/['’`]/g, ''));
        pushVar(exact);
      }
    }
  }

  pushVar(noQuotes);
  pushVar(clean);
  pushVar(noTierNoQuotes);
  pushVar(noTier);

  const hasOptions = Boolean(options && (options.kind || options.knownGemKeys || options.includeTiers));

  // Tiered PoE 2 support gems (e.g., Close Combat -> Close Combat I / II / III)
  if (!hasTier && noTierNoQuotes) {
    if (kind === 'support') {
      pushVar(`${noTierNoQuotes} I`);
      pushVar(`${noTierNoQuotes} II`);
      pushVar(`${noTierNoQuotes} III`);
      pushVar(`${noTierNoQuotes} Support`);
    } else if (hasOptions) {
      pushVar(`${noTierNoQuotes} Support`);
      pushVar(`${noTierNoQuotes} I`);
      pushVar(`${noTierNoQuotes} II`);
    } else if (!/\bSupport$/i.test(noQuotes)) {
      pushVar(`${noTierNoQuotes} Support`);
    }
  } else if (hasOptions && hasTier && !/\bSupport$/i.test(noTierNoQuotes)) {
    pushVar(`${noTierNoQuotes} Support`);
  }

  // Legacy PoE 2 gem renames (Early Access / older PoB2 builds -> Conquerors names)
  // Preserve incoming tier (e.g. Inspiration II -> Efficiency II before Efficiency I)
  const tierSuffix = clean.match(/\s+(I|II|III|IV|V)$/i)?.[1]?.toUpperCase() || '';
  for (const key of [clean.toLowerCase(), noTier.toLowerCase()]) {
    const aliases = LEGACY_GEM_ALIASES[key];
    if (Array.isArray(aliases)) {
      const sortedAliases = tierSuffix
        ? [
            ...aliases.filter(a => new RegExp(`\\b${tierSuffix}$`, 'i').test(a)),
            ...aliases.map(a => {
              const base = a.replace(/\s+(?:I|II|III|IV|V)$/i, '').trim();
              return `${base} ${tierSuffix}`;
            }),
            ...aliases
          ]
        : aliases;
      for (const a of sortedAliases) {
        pushVar(a.replace(/['’`]/g, ''));
        pushVar(a);
      }
    }
  }

  const slugs = [];
  const seen = new Set();
  for (const variant of rawVariants) {
    const underscored = variant.replace(/\s+/g, '_');
    const encoded = encodeURIComponent(underscored);
    if (encoded && !seen.has(encoded)) {
      seen.add(encoded);
      slugs.push(encoded);
    }
  }
  return slugs;
}

function buildGemSearchUrl(name) {
  const clean = normalizeGemQueryName(name);
  if (!clean) return '';
  return `https://poe2db.tw/us/search?q=${encodeURIComponent(clean)}`;
}

function extractSearchGemSlugs(html, queryName, limit = 4) {
  const src = String(html || '');
  const qWords = normalizeGemQueryName(queryName)
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(w => w.length > 2);
  const hrefRx = /href="\/us\/([^"?#]+)"[^>]*>([\s\S]*?)<\/a>/gi;
  const scored = [];
  const seen = new Set();
  let m;
  while ((m = hrefRx.exec(src)) !== null) {
    const rawSlug = m[1];
    if (!rawSlug || /^(?:search|modifiers|items|currency|passives|quest|gem|skill_gems|support_gems)/i.test(rawSlug)) continue;
    if (rawSlug.includes('/') || seen.has(rawSlug)) continue;
    seen.add(rawSlug);
    const label = cleanInlineHtml(m[2]).toLowerCase();
    const slugNorm = decodeURIComponent(rawSlug).replace(/_/g, ' ').toLowerCase();
    let score = 0;
    for (const w of qWords) {
      if (slugNorm.includes(w)) score += 3;
      else if (label.includes(w)) score += 1;
    }
    if (/\b(?:i|ii|iii|support)\b/i.test(slugNorm)) score += 1;
    if (score > 0) scored.push({ slug: rawSlug, score });
  }
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map(x => x.slug);
}

function extractTagTexts(fragment) {
  const tags = [];
  const seen = new Set();
  const clean = cleanInlineHtml(fragment);
  for (const part of clean.split(',')) {
    const p = part.trim();
    if (p && !seen.has(p.toLowerCase())) {
      seen.add(p.toLowerCase());
      tags.push(p);
    }
  }
  return tags;
}

function isSimpleTagLine(propHtml) {
  if (!/class="[^"]*GemTags/i.test(propHtml)) return false;
  const stripped = cleanInlineHtml(propHtml);
  return Boolean(stripped) && !stripped.includes(':');
}

function parseStatsAndProperties(blockHtml, target) {
  const tokenRx = /<div\s+class="([^"]*(?:property|hybridProperty|requirements|secDescrText|explicitMod|qualityMod)[^"]*)"[^>]*>([\s\S]*?)<\/div>/gi;
  let m;
  while ((m = tokenRx.exec(blockHtml)) !== null) {
    const cls = m[1];
    const body = m[2];
    if (/\bproperty\b|\bhybridProperty\b/i.test(cls)) {
      if (isSimpleTagLine(body)) {
        for (const t of extractTagTexts(body)) {
          if (!target.tags.some(x => x.toLowerCase() === t.toLowerCase())) target.tags.push(t);
        }
      } else {
        const line = cleanInlineHtml(body);
        if (line && !target.properties.includes(line)) target.properties.push(line);
      }
    } else if (/\brequirements\b/i.test(cls)) {
      const line = cleanInlineHtml(body);
      if (line && !target.requirements.includes(line)) target.requirements.push(line);
    } else if (/\bsecDescrText\b/i.test(cls)) {
      const line = cleanInlineHtml(body);
      if (line && !target.description) target.description = line;
    } else if (/\bexplicitMod\b/i.test(cls)) {
      if (/class="[^"]*secondary\s+collapse/i.test(body)) continue;
      const line = cleanInlineHtml(body);
      if (line && !target.stats.includes(line)) target.stats.push(line);
    } else if (/\bqualityMod\b/i.test(cls) && !/\bsecondaryQualityMod\b/i.test(cls)) {
      const line = cleanInlineHtml(body);
      if (line && !target.quality.includes(line)) target.quality.push(line);
    }
  }
}

function parsePoe2dbGemHtml(html, fallbackName = '', kind = 'skill', sourceUrl = '') {
  const src = String(html || '');
  let popupIdx = src.indexOf('newItemPopup GemPopup');
  if (popupIdx < 0) {
    const altMatch = src.match(/<div\s+class="newItemPopup\s+(?:SkillPopup|ItemPopup)"[^>]*>/i);
    if (altMatch && altMatch.index != null) {
      const probeSlice = src.slice(altMatch.index, altMatch.index + 6000);
      if (!/keywordPopups/i.test(probeSlice) && /gemSkill|secDescrText|GemTags|explicitMod/i.test(probeSlice)) {
        popupIdx = altMatch.index;
      }
    }
  }
  if (popupIdx < 0) return null;

  const endMarker = src.indexOf('itemboximage', popupIdx);
  const tailIdx = endMarker > 0 ? Math.min(src.length, endMarker + 600) : Math.min(src.length, popupIdx + 24000);
  const slice = src.slice(Math.max(0, popupIdx - 30), tailIdx);

  const icon =
    slice.match(/<img[^>]*class="[^"]*(?:gemSkill|supportIcon)[^"]*"[^>]*src="([^"]+)"/i)?.[1]
    || slice.match(/<img[^>]*src="(https:\/\/cdn\.poe2db\.tw\/image\/art\/2dart\/skillicons\/[^"]+)"/i)?.[1]
    || slice.match(/<div\s+class="itemboximage"[\s\S]*?<img[^>]*src="([^"]+)"/i)?.[1]
    || '';

  const nameMatch = slice.match(/<div\s+class="itemName"[^>]*>\s*<span\s+class="lc"[^>]*>([\s\S]*?)<\/span>/i);
  const name = cleanInlineHtml(nameMatch?.[1] || '') || String(fallbackName || '').trim();
  if (!name) return null;

  const typeLineMatch = slice.match(/<div\s+class="itemName\s+typeLine"[^>]*>\s*<span\s+class="lc"[^>]*>([\s\S]*?)<\/span>/i);
  const tags = [];
  if (typeLineMatch) {
    for (const t of extractTagTexts(typeLineMatch[1])) {
      if (!tags.some(x => x.toLowerCase() === t.toLowerCase())) tags.push(t);
    }
  }

  // Extract body between .content and the italic footer separator
  const contentStart = slice.indexOf('<div class="content">');
  const footerStart = slice.indexOf('<div class="default fst-italic">', contentStart > 0 ? contentStart : 0);
  const bodyHtml = contentStart >= 0
    ? slice.slice(contentStart, footerStart > contentStart ? footerStart : slice.indexOf('<div class="itemboximage"', contentStart))
    : slice;

  // Split by hybridHeader sections if PoE2DB renders multiple skill forms/sub-effects (e.g. Base / Sand Disk)
  const hybridParts = bodyHtml.split(/<div\s+class="hybridHeader[^"]*">/i);
  const topState = {
    tags,
    properties: [],
    requirements: [],
    description: '',
    stats: [],
    quality: []
  };

  parseStatsAndProperties(hybridParts[0] || '', topState);

  const sections = [];
  if (topState.stats.length) {
    sections.push({
      heading: hybridParts.length > 1 ? 'Base' : '',
      properties: [],
      stats: topState.stats
    });
  }

  for (let i = 1; i < hybridParts.length; i++) {
    const part = hybridParts[i];
    const headingRaw = part.match(/<span\s+class="ItemType[^"]*"[^>]*>([\s\S]*?)<\/span>/i)?.[1] || '';
    const heading = cleanInlineHtml(headingRaw);
    const subState = {
      tags: topState.tags,
      properties: [],
      requirements: topState.requirements,
      description: topState.description,
      stats: [],
      quality: topState.quality
    };
    parseStatsAndProperties(part, subState);
    if (!topState.description && subState.description) topState.description = subState.description;
    if (subState.properties.length || subState.stats.length) {
      sections.push({
        heading: /^base$/i.test(heading) ? '' : heading,
        properties: subState.properties,
        stats: subState.stats
      });
    }
  }

  const resolvedKind = tags.some(t => /^Support$/i.test(t))
    ? 'support'
    : (topState.properties.some(p => /Spirit/i.test(p)) || kind === 'spirit' ? 'spirit' : kind || 'skill');

  return {
    name,
    kind: resolvedKind,
    icon,
    tags: topState.tags,
    properties: topState.properties,
    requirements: topState.requirements,
    description: topState.description,
    sections,
    quality: topState.quality,
    sourceUrl
  };
}

module.exports = {
  LEGACY_GEM_ALIASES,
  decodeHtmlEntities,
  cleanInlineHtml,
  normalizeGemQueryName,
  buildGemSlugCandidates,
  buildGemSearchUrl,
  extractSearchGemSlugs,
  parsePoe2dbGemHtml
};
