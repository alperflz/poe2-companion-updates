(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./waystone-data'), require('./atlas-tree-raw-1_0'));
  } else {
    root.PoeAtlasDataset = factory(root.PoeWaystoneData, root.PoeAtlasRaw10);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (WaystoneData, RawAtlasData) {
  'use strict';

  function computeChecksum(payload) {
    if (WaystoneData && typeof WaystoneData.computeChecksum === 'function') {
      return WaystoneData.computeChecksum(payload);
    }
    const json = typeof payload === 'string' ? payload : JSON.stringify(payload);
    let hash = 2166136261;
    for (let i = 0; i < json.length; i++) {
      hash ^= json.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return 'atlas-' + (hash >>> 0).toString(16).padStart(8, '0');
  }

  const DATASET_MANIFEST = {
    datasetVersion: '2026.12-atlas-1_0-official',
    schemaVersion: '1.0.0',
    gameVersion: 'Path of Exile 2 1.0 (Conquerors of Wraeclast)',
    minGameVersion: '1.0.0',
    maxGameVersion: '1.0.x',
    hotfixRevision: '1.0.1',
    lastVerifiedDate: '2026-12-26',
    defaultLeague: 'Conquerors of Wraeclast',
    verificationStatus: 'verified',
    sources: [
      {
        id: 'poe2_1_0_atlas_tree',
        name: 'PoE 2 1.0 Game-Extracted Atlas Skill Tree (281 Nodes / 212 Groups)',
        url: 'https://poe2db.tw/us/atlas-skill-tree',
        scope: 'Exact PoE 2 1.0 groups, orbitRadii, node coordinates, connections, curved arcs, icons & requirements',
        license: 'Game Data Reference / Dynamic Icon Cache via cdn.poe2db.tw',
        verificationStatus: 'verified'
      },
      {
        id: 'ggg_endgame_castles',
        name: 'Grinding Gear Games Official API (Endgame Castles & Trade)',
        url: 'https://web.poecdn.com/api/endgame-castles/Conquerors%20of%20Wraeclast',
        scope: 'Conquerors Castles live siege topology, bundled trade-items & trade-stats',
        license: 'Official GGG Public API / Game Client Companion Usage',
        verificationStatus: 'verified'
      },
      {
        id: 'ggg_patch_notes',
        name: 'Path of Exile 2 Official 1.0 & 1.0.1 Patch Notes',
        url: 'https://www.pathofexile.com/developer/docs',
        scope: '1.0 Atlas 75-pt Core + Mechanic sub-trees, Tablet 1/2/3 slot rule (0-2/3-5/6+), 1.0.1 fixes',
        license: 'Official GGG Documentation',
        verificationStatus: 'verified'
      }
    ],
    upstreamGapNotice: {
      en: 'Powered by exact PoE 2 1.0 Atlas Skill Tree geometry (281 nodes, 212 groups, original orbits & arcs) and official Conquerors APIs. Undisclosed drop rates remain marked Unverified.',
      tr: 'Birebir PoE 2 1.0 Atlas Ağacı geometrisi (281 düğüm, 212 grup, orijinal yörünge/yay bağlantıları) ve resmî Conquerors API verileri kullanılmaktadır. Gizli drop oranları "Doğrulanmadı" olarak tutulur.'
    }
  };

  /**
   * Computes exact PoE 2 angle tables matching PoE2 client & PoE2DB renderer (16 & 40 special angle spacing).
   */
  function buildOrbitAngles(skillsPerOrbit) {
    const degToRad = Math.PI / 180;
    const angles16 = [0, 30, 45, 60, 90, 120, 135, 150, 180, 210, 225, 240, 270, 300, 315, 330];
    const angles40 = [0, 10, 20, 30, 40, 45, 50, 60, 70, 80, 90, 100, 110, 120, 130, 135, 140, 150, 160, 170, 180, 190, 200, 210, 220, 225, 230, 240, 250, 260, 270, 280, 290, 300, 310, 315, 320, 330, 340, 350];
    const table = {};
    for (const [orbKey, count] of Object.entries(skillsPerOrbit || {})) {
      let degs;
      if (count === 16) degs = angles16;
      else if (count === 40) degs = angles40;
      else {
        degs = new Array(count);
        const step = 360 / Math.max(1, count);
        for (let i = 0; i < count; i++) degs[i] = step * i;
      }
      table[orbKey] = degs.map(d => d * degToRad);
    }
    return table;
  }

  function cleanStatText(rawLine) {
    return String(rawLine || '')
      .replace(/<br\s*\/?>/gi, ' ')
      .replace(/<[^>]+>/g, '')
      .replace(/\[[^\]|]+\|([^\]]+)\]/g, '$1')
      .replace(/\[([^\]]+)\]/g, '$1')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function normalizeIconPath(icon) {
    const clean = String(icon || '').trim().replace(/\\/g, '/');
    if (!clean) return '';
    return clean.replace(/\.(?:png|dds)$/i, '.webp');
  }

  function parseRequirementsMeta(name, reqTable) {
    const rec = reqTable?.[String(name || '').toLowerCase()];
    const prerequisites = [];
    const minAreaLevel = rec?.minAreaLevel || null;

    for (const rText of (rec?.requires || [])) {
      const clean = cleanStatText(rText);
      if (/Burning Monolith/i.test(clean)) {
        prerequisites.push({ type: 'quest', id: 'prog_burning_monolith', label: 'Complete Burning Monolith (Arbiter of Ash)', labelTr: 'Burning Monolith (Arbiter of Ash) tamamla' });
      } else if (/Precursor Fortress Pinnacle Boss|Arbiter of Divinity|Origin Tower/i.test(clean)) {
        prerequisites.push({ type: 'boss', id: 'prog_origin_tower', label: 'Defeat Arbiter of Divinity (Origin Tower)', labelTr: 'Origin Tower\'da Arbiter of Divinity\'yi yen' });
      } else if (/Patriarch Halls|Matriarch Halls/i.test(clean)) {
        prerequisites.push({ type: 'quest', id: 'prog_halls', label: clean, labelTr: clean });
      } else if (/Western Enigma|Eastern Enigma/i.test(clean)) {
        prerequisites.push({ type: 'quest', id: 'prog_enigma_chambers', label: clean, labelTr: clean });
      } else if (/Gateway/i.test(clean)) {
        prerequisites.push({ type: 'quest', id: 'prog_gateways', label: 'Clear Eastern or Western Gateway', labelTr: 'Doğu veya Batı Geçidini temizle' });
      } else if (/Ritual Pinnacle/i.test(clean)) {
        prerequisites.push({ type: 'boss', id: 'prog_ritual_boss', label: 'Defeat Ritual Pinnacle Boss', labelTr: 'Ritual Pinnacle bossunu yen' });
      } else if (/Breach Pinnacle/i.test(clean)) {
        prerequisites.push({ type: 'boss', id: 'prog_breach_boss', label: 'Defeat Breach Pinnacle Boss', labelTr: 'Breach Pinnacle bossunu yen' });
      } else if (/Simulacrum|Delirium Pinnacle/i.test(clean)) {
        prerequisites.push({ type: 'boss', id: 'prog_delirium_boss', label: clean, labelTr: clean });
      } else if (/Southern Abyssal Wounds|Northern Abyssal Wounds/i.test(clean)) {
        prerequisites.push({ type: 'boss', id: 'prog_abyss_boss', label: clean, labelTr: clean });
      }
    }
    return { prerequisites, minAreaLevel };
  }

  /**
   * Derives semantic stats cleanly from verified PoE 2 1.0 stat lines for the Strategy Effect Engine.
   */
  function extractSemanticEffects(stats, nodeName, minAreaLevel) {
    const effects = [];
    const biomeCond = /\bForest Areas\b/i.test(stats.join(' ')) ? ['forest']
      : /\bSwamp Areas\b/i.test(stats.join(' ')) ? ['swamp']
      : /\bMountain Areas\b/i.test(stats.join(' ')) ? ['mountain']
      : /\bGrass Areas\b/i.test(stats.join(' ')) ? ['grass']
      : /\bWater Areas\b/i.test(stats.join(' ')) ? ['water']
      : /\bDesert Areas\b/i.test(stats.join(' ')) ? ['desert']
      : /\bCity Areas\b/i.test(stats.join(' ')) ? ['ezomyte_city', 'faridun_city', 'vaal_city']
      : null;
    const baseScope = biomeCond ? 'biome_conditional' : 'area';

    for (const raw of stats) {
      const line = cleanStatText(raw);
      if (!line) continue;
      const m = line.match(/([+-]?\d+(?:\.\d+)?)\s*%/);
      const val = m ? Number(m[1]) : 1;

      if (/Tablets? may be upgraded to Rare/i.test(line)) {
        effects.push({ statId: 'tablet_rare_upgrade', label: 'Allow Rare Tablet Upgrade (+1 Mod Cap)', unit: 'flag', op: 'unlock', value: 1, scope: 'atlas', minAreaLevel });
      } else if (/chance to not consume Tablet uses/i.test(line)) {
        effects.push({ statId: 'tablet_preserve_use_chance', label: 'Chance to Not Consume Tablet Use', unit: 'pct', op: 'chance', value: val, scope: 'tablet_cost', minAreaLevel });
      } else if (/Quantity of Waystones dropped by Map Bosses/i.test(line)) {
        effects.push({ statId: 'boss_waystone_qty', label: 'Waystone Quantity from Map Bosses', unit: 'pct', op: 'increased', value: val, scope: 'boss_only', minAreaLevel });
      } else if (/Rarity of Items dropped by Map Bosses/i.test(line)) {
        effects.push({ statId: 'boss_item_rarity', label: 'Item Rarity from Map Bosses', unit: 'pct', op: 'increased', value: val, scope: 'boss_only', minAreaLevel });
      } else if (/Quantity of Items dropped by Map Bosses/i.test(line)) {
        effects.push({ statId: 'boss_item_qty', label: 'Item Quantity from Map Bosses', unit: 'pct', op: 'increased', value: val, scope: 'boss_only', minAreaLevel });
      } else if (/Quantity of Waystones found in/i.test(line)) {
        effects.push({ statId: 'waystone_qty', label: 'Waystone Quantity', unit: 'pct', op: 'increased', value: val, scope: baseScope, conditionBiome: biomeCond, minAreaLevel });
      } else if (/Effect of Modifiers on.*Tablets/i.test(line)) {
        effects.push({ statId: 'tablet_mod_effect', label: 'Tablet Modifier Effect', unit: 'pct', op: 'increased', value: val, scope: baseScope, conditionBiome: biomeCond, minAreaLevel });
      } else if (/Effect of Explicit Modifiers on.*Waystones/i.test(line)) {
        effects.push({ statId: 'waystone_mod_effect', label: 'Waystone Modifier Effect', unit: 'pct', op: 'increased', value: val, scope: baseScope, conditionBiome: biomeCond, minAreaLevel });
      } else if (/Quantity of Tablets found/i.test(line)) {
        effects.push({ statId: 'tablet_drop_chance', label: 'Tablet Quantity Found', unit: 'pct', op: 'increased', value: val, scope: baseScope, conditionBiome: biomeCond, minAreaLevel });
      } else if (/Rarity of Items found/i.test(line)) {
        effects.push({ statId: biomeCond ? 'item_rarity_city' : 'item_rarity', label: biomeCond ? `Item Rarity (${biomeCond[0]})` : 'Item Rarity in Area', unit: 'pct', op: 'increased', value: val, scope: baseScope, conditionBiome: biomeCond, minAreaLevel });
      } else if (/Quantity of Items found/i.test(line)) {
        effects.push({ statId: 'item_quantity', label: 'Item Quantity in Area', unit: 'pct', op: 'increased', value: val, scope: baseScope, conditionBiome: biomeCond, minAreaLevel });
      } else if (/Pack Size/i.test(line)) {
        effects.push({ statId: 'pack_size', label: 'Monster Pack Size', unit: 'pct', op: 'increased', value: val, scope: baseScope, conditionBiome: biomeCond, minAreaLevel });
      } else if (/Rare Monsters.*chance to have an Additional Rare/i.test(line) || /increased number of Rare Monsters/i.test(line)) {
        effects.push({ statId: 'rare_monsters', label: 'Additional / Increased Rare Monsters', unit: 'pct', op: 'increased', value: val, scope: baseScope, conditionBiome: biomeCond, minAreaLevel });
      } else if (/Abyssal Depths/i.test(line)) {
        effects.push({ statId: 'abyss_depths_chance', label: 'Abyssal Depths Chance', unit: 'pct', op: 'increased', value: val, scope: 'mechanic_abyss' });
      } else if (/Abysses.*spawn.*Monsters/i.test(line)) {
        effects.push({ statId: 'abyss_monsters', label: 'Abyss Monsters', unit: 'pct', op: 'increased', value: val, scope: 'mechanic_abyss' });
      } else if (/Tribute/i.test(line) && /Ritual/i.test(line + ' ' + nodeName)) {
        effects.push({ statId: 'ritual_tribute', label: 'Ritual Tribute Gained', unit: 'pct', op: 'increased', value: val, scope: 'mechanic_ritual' });
      } else if (/Expedition Logbooks/i.test(line)) {
        effects.push({ statId: 'expedition_logbook_qty', label: 'Expedition Logbook Quantity', unit: 'pct', op: 'increased', value: val, scope: 'mechanic_expedition' });
      } else if (/Wombgifts found/i.test(line)) {
        effects.push({ statId: 'breach_wombgift_bonus', label: 'Breach Wombgift Quantity', unit: 'pct', op: 'increased', value: val, scope: 'mechanic_breach' });
      } else if (/Grand Mirror/i.test(line)) {
        effects.push({ statId: 'delirium_emotions', label: 'Delirium Grand Mirror Chance', unit: 'pct', op: 'increased', value: val, scope: 'mechanic_delirium' });
      } else if (/Temple/i.test(line) && /Destabilisation|Modifier/i.test(line)) {
        effects.push({ statId: 'temple_pack_size', label: 'Temple Room Synergy', unit: 'pct', op: 'increased', value: val, scope: 'mechanic_temple' });
      }
    }
    return effects;
  }

  const START_TREE_SPECS = [
    { id: 'core', rawStartId: '25703', name: 'Core Atlas Tree', nameTr: 'Çekirdek Atlas Ağacı', displayStartName: 'Ziggurat Atlas Origin', displayStartNameTr: 'Ziggurat Atlas Başlangıcı', maxPoints: 75, description: 'Full 81-node PoE 2 1.0 Core Atlas Fan (Precursor Towers, Waystones, Tablets, Biomes, Cities & Pinnacles).', descriptionTr: '81 düğümlü gerçek PoE 2 1.0 Çekirdek Atlas Yelpazesi.' },
    { id: 'abyss', rawStartId: '63227', name: 'Abyss Sub-Tree', nameTr: 'Abyss Alt Ağacı', displayStartName: 'Abyss Origin', displayStartNameTr: 'Abyss Başlangıcı', maxPoints: 30, description: '36-node PoE 2 1.0 Abyss tree (Well of Souls, Overrun, Desecrated rewards).', descriptionTr: '36 düğümlü gerçek Abyss alt ağacı.' },
    { id: 'breach', rawStartId: '5477', name: 'Breach Sub-Tree', nameTr: 'Breach Alt Ağacı', displayStartName: 'Breach Origin', displayStartNameTr: 'Breach Başlangıcı', maxPoints: 30, description: '33-node PoE 2 1.0 Breach & Wombgifts constellation.', descriptionTr: '33 düğümlü gerçek Breach ve Wombgifts alt ağacı.' },
    { id: 'ritual', rawStartId: '18887', name: 'Ritual Sub-Tree', nameTr: 'Ritual Alt Ağacı', displayStartName: 'Ritual Origin', displayStartNameTr: 'Ritual Başlangıcı', maxPoints: 24, description: '37-node PoE 2 1.0 Ritual & Rite of the Nameless tree.', descriptionTr: '37 düğümlü gerçek Ritual alt ağacı.' },
    { id: 'delirium', rawStartId: '30679', name: 'Delirium Sub-Tree', nameTr: 'Delirium Alt Ağacı', displayStartName: 'Delirium Origin', displayStartNameTr: 'Delirium Başlangıcı', maxPoints: 24, description: '32-node PoE 2 1.0 concentric Delirium Mirror & Simulacrum wheel.', descriptionTr: '32 düğümlü gerçek dairesel Delirium çarkı.' },
    { id: 'expedition', rawStartId: '25844', name: 'Expedition Sub-Tree', nameTr: 'Expedition Alt Ağacı', displayStartName: 'Expedition Origin', displayStartNameTr: 'Expedition Başlangıcı', maxPoints: 24, description: '25-node PoE 2 1.0 Kalguuran Expedition & Logbook tree.', descriptionTr: '25 düğümlü gerçek Expedition alt ağacı.' },
    { id: 'temple', rawStartId: '14255', name: 'Fate of the Vaal (Incursion)', nameTr: 'Vaal\'ın Kaderi (Tapınak)', displayStartName: 'Vaal Temple Origin', displayStartNameTr: 'Vaal Tapınağı Başlangıcı', maxPoints: 24, description: '37-node PoE 2 1.0 Atziri Temple & Incursion tree.', descriptionTr: '37 düğümlü gerçek Vaal Tapınağı alt ağacı.' }
  ];

  function buildOfficialTreesFromRaw() {
    if (!RawAtlasData || !RawAtlasData.nodes || !RawAtlasData.groups) {
      throw new Error('Bundled PoE 2 1.0 Atlas raw dataset missing.');
    }

    const rawNodes = RawAtlasData.nodes;
    const rawGroups = RawAtlasData.groups;
    const constants = RawAtlasData.constants || {};
    const reqTable = RawAtlasData.nodeRequirementsByName || {};
    const orbitAngles = buildOrbitAngles(constants.skillsPerOrbit);
    const orbitRadii = constants.orbitRadii || [0, 82, 162, 335, 493, 662, 846, 248, 1086, 1326];

    // Precompute exact world coordinates for every node
    const computedNodes = new Map();
    const adj = new Map();
    for (const id of Object.keys(rawNodes)) {
      if (id === 'root') continue;
      adj.set(id, new Set());
    }

    for (const [id, n] of Object.entries(rawNodes)) {
      if (id === 'root') continue;
      const grp = rawGroups[String(n.group)];
      const orb = Number(n.orbit || 0);
      const orbIdx = Number(n.orbitIndex || 0);
      const ang = orbitAngles[orb]?.[orbIdx] ?? 0;
      const rad = orbitRadii[orb] ?? 0;
      const x = grp ? Math.round(Number(grp.x || 0) + rad * Math.sin(ang)) : 0;
      const y = grp ? Math.round(Number(grp.y || 0) - rad * Math.cos(ang)) : 0;

      const isStart = START_TREE_SPECS.some(s => s.rawStartId === id);
      const rawStats = Array.isArray(n.stats) ? n.stats.map(cleanStatText).filter(Boolean) : [];
      const variants = Array.isArray(n.variantEffects)
        ? n.variantEffects.map(v => ({
            id: String(v.effect),
            label: (v.stats || []).map(cleanStatText).join(' / ')
          }))
        : [];
      const parsedReq = parseRequirementsMeta(n.name, reqTable);
      const effects = extractSemanticEffects(rawStats, n.name || '', parsedReq.minAreaLevel);

      let type = 'small';
      if (isStart) type = 'start';
      else if (n.isMultipleChoiceVariant && variants.length) type = 'multi_choice';
      else if (n.isKeystone) type = 'keystone';
      else if (n.isNotable) type = 'notable';

      computedNodes.set(id, {
        id,
        skill: Number(n.skill ?? id),
        stringId: String(n.id || id),
        name: String(n.name || id),
        type,
        group: String(n.group),
        orbit: orb,
        orbitIndex: orbIdx,
        x,
        y,
        icon: normalizeIconPath(n.icon),
        stats: rawStats,
        choices: variants.map(v => v.label).filter(Boolean),
        variantChoices: variants,
        prerequisites: parsedReq.prerequisites,
        minAreaLevel: parsedReq.minAreaLevel,
        effects,
        verificationStatus: 'verified'
      });

      for (const c of (n.connections || [])) {
        const cid = String(c.id ?? c.to ?? c);
        if (cid !== 'root' && rawNodes[cid] && cid !== id) {
          adj.get(id).add(cid);
          adj.get(cid).add(id);
        }
      }
    }

    // Build each isolated tree using BFS component from its official start node
    const builtTrees = [];
    for (const spec of START_TREE_SPECS) {
      const startNode = computedNodes.get(spec.rawStartId);
      if (!startNode) continue;

      const compIds = new Set([spec.rawStartId]);
      const q = [spec.rawStartId];
      while (q.length) {
        const cur = q.shift();
        for (const nxt of (adj.get(cur) || [])) {
          if (!compIds.has(nxt) && computedNodes.has(nxt)) {
            compIds.add(nxt);
            q.push(nxt);
          }
        }
      }

      const nodesList = [];
      for (const nid of compIds) {
        const nodeCopy = { ...computedNodes.get(nid) };
        if (nid === spec.rawStartId) {
          nodeCopy.name = spec.displayStartName;
          nodeCopy.nameTr = spec.displayStartNameTr;
          nodeCopy.stats = [spec.description];
        }
        nodesList.push(nodeCopy);
      }

      const edgeSeen = new Set();
      const edgesList = [];
      const richEdges = [];
      const skillsPerOrbit = constants.skillsPerOrbit || [];

      for (const nid of compIds) {
        const rawN = rawNodes[nid];
        const aNode = computedNodes.get(nid);
        for (const conn of (rawN?.connections || [])) {
          const cid = String(conn.id ?? conn.to ?? conn);
          if (!compIds.has(cid) || cid === nid) continue;
          const bNode = computedNodes.get(cid);
          if (!bNode) continue;

          const a = nid < cid ? nid : cid;
          const b = nid < cid ? cid : nid;
          const key = `${a}:${b}`;
          if (edgeSeen.has(key)) continue;
          edgeSeen.add(key);

          edgesList.push([nid, cid]);

          // Determine curved PoE 2 arc parameters matching PoE2DB & PoE 2 client
          const connOrbit = Number(conn.orbit || 0);
          let arcMeta = null;
          if (aNode.group === bNode.group && aNode.orbit === bNode.orbit && orbitRadii[aNode.orbit] > 0) {
            const grp = rawGroups[aNode.group];
            const totalSlots = skillsPerOrbit[aNode.orbit] || 24;
            const diff = (aNode.orbitIndex - bNode.orbitIndex + totalSlots) % totalSlots;
            arcMeta = {
              kind: 'same_orbit',
              cx: Number(grp.x || 0),
              cy: Number(grp.y || 0),
              radius: orbitRadii[aNode.orbit],
              anticlockwise: diff <= totalSlots / 2
            };
          } else if (connOrbit !== 0 && orbitRadii[Math.abs(connOrbit)] > 0) {
            arcMeta = {
              kind: 'cross_arc',
              radius: orbitRadii[Math.abs(connOrbit)],
              sweepFlag: connOrbit > 0 ? 0 : 1
            };
          }

          richEdges.push({ from: nid, to: cid, arc: arcMeta });
        }
      }

      builtTrees.push({
        id: spec.id,
        name: spec.name,
        nameTr: spec.nameTr,
        maxPoints: spec.maxPoints,
        poolId: spec.id,
        startNodeId: spec.rawStartId,
        description: spec.description,
        descriptionTr: spec.descriptionTr,
        verificationStatus: 'verified',
        nodes: nodesList,
        edges: edgesList,
        richEdges
      });
    }

    return builtTrees;
  }

  const BIOMES = [
    { id: 'grass', name: 'Grassland', nameTr: 'Çayır', category: 'standard', color: '#4f7a49', verificationStatus: 'verified', notes: 'Standard open terrain biome.', notesTr: 'Standart açık arazi biyomu.' },
    { id: 'forest', name: 'Forest', nameTr: 'Orman', category: 'standard', color: '#2f623d', verificationStatus: 'verified', notes: 'Dense woodland terrain.', notesTr: 'Yoğun orman arazisi.' },
    { id: 'swamp', name: 'Swamp', nameTr: 'Bataklık', category: 'standard', color: '#4b5e46', verificationStatus: 'verified', notes: 'Wetland terrain.', notesTr: 'Sulak bataklık biyomu.' },
    { id: 'desert', name: 'Desert', nameTr: 'Çöl', category: 'standard', color: '#8f7245', verificationStatus: 'verified', notes: 'Arid dunes and canyons.', notesTr: 'Kurak çöl ve kanyonlar.' },
    { id: 'mountain', name: 'Mountain', nameTr: 'Dağ', category: 'standard', color: '#6b6f7a', verificationStatus: 'verified', notes: 'Highland cliffs and passes.', notesTr: 'Yüksek kayalıklar ve geçitler.' },
    { id: 'water', name: 'Water', nameTr: 'Su', category: 'standard', color: '#39698c', verificationStatus: 'verified', notes: 'Rivers, coves, and coastal tiles.', notesTr: 'Nehir, koy ve kıyı haritaları.' },
    { id: 'ocean', name: 'Ocean', nameTr: 'Okyanus', category: 'standard', color: '#2b5274', verificationStatus: 'verified', notes: 'Deep coastal & maritime zones.', notesTr: 'Açık deniz ve liman bölgeleri.' },
    { id: 'island', name: 'Island', nameTr: 'Ada', category: 'standard', color: '#537b78', verificationStatus: 'verified', notes: 'Insular map cluster.', notesTr: 'Ada kümesi bölgeleri.' },
    { id: 'ezomyte_city', name: 'Ezomyte City', nameTr: 'Ezomyte Şehri', category: 'special', citadel: 'iron_citadel', color: '#5587c9', verificationStatus: 'verified', notes: 'Clusters around Iron Citadel (Blue Beam). Summoning Circles & Reactivation Runes.', notesTr: 'Iron Citadel (Mavi Işık) çevresinde kümelenir. Summoning Circle ve Reactivation Rune mekanikleriyle öne çıkar.' },
    { id: 'faridun_city', name: 'Faridun City', nameTr: 'Faridun Şehri', category: 'special', citadel: 'copper_citadel', color: '#c47b45', verificationStatus: 'verified', notes: 'Clusters around Copper Citadel (Orange Beam). Shrines & Rogue Exiles.', notesTr: 'Copper Citadel (Turuncu Işık) çevresinde kümelenir. Shrine ve Rogue Exile karşılaşmalarıyla öne çıkar.' },
    { id: 'vaal_city', name: 'Vaal City', nameTr: 'Vaal Şehri', category: 'special', citadel: 'stone_citadel', color: '#a84747', verificationStatus: 'verified', notes: 'Clusters around Stone Citadel (Red Beam). Essences & Corruption.', notesTr: 'Stone Citadel (Kırmızı Işık) çevresinde kümelenir. Essence ve Corruption mekanikleriyle öne çıkar.' },
    { id: 'breach_stronghold', name: 'Breach Stronghold', nameTr: 'Breach Kalesi', category: 'special', citadel: null, color: '#8c4fa6', verificationStatus: 'verified', notes: 'Specialized Breach-warped stronghold biome.', notesTr: 'Breach enerjisiyle bozulmuş özel kale biyomu.' }
  ];

  const UNLOCK_LABELS = {
    core_atlas_start: { en: 'Core Atlas Start', tr: 'Çekirdek Atlas Başlangıcı' },
    waystone_t1: { en: 'Tier 1 Waystones', tr: 'Tier 1 Waystone' },
    atlas_vision: { en: 'Atlas Fog Reveal', tr: 'Atlas Sis Açma' },
    tablet_acquisition: { en: 'Precursor Tablet Drops', tr: 'Precursor Tablet Düşüşü' },
    eastern_enigma_chamber: { en: 'Eastern Enigma Chamber', tr: 'Doğu Enigma Odası' },
    western_enigma_chamber: { en: 'Western Enigma Chamber', tr: 'Batı Enigma Odası' },
    core_points_gateway: { en: 'Gateway Core Atlas Points', tr: 'Geçit Çekirdek Atlas Puanları' },
    burning_monolith_route: { en: 'Burning Monolith Access', tr: 'Burning Monolith Erişimi' },
    ancient_crisis_fragment: { en: 'Ancient Crisis Fragment', tr: 'Ancient Crisis Fragment' },
    faded_crisis_fragment: { en: 'Faded Crisis Fragment', tr: 'Faded Crisis Fragment' },
    weathered_crisis_fragment: { en: 'Weathered Crisis Fragment', tr: 'Weathered Crisis Fragment' },
    burning_monolith: { en: 'The Burning Monolith', tr: 'Yanan Monolit (Burning Monolith)' },
    environment_of_the_exceptional: { en: 'Environment of the Exceptional', tr: 'Environment of the Exceptional' },
    patriarch_matriarch_access: { en: 'Patriarch & Matriarch Halls', tr: 'Patriarch & Matriarch Salonları' },
    origin_spark: { en: 'Origin Spark', tr: 'Origin Spark' },
    origin_cradle: { en: 'Origin Cradle', tr: 'Origin Cradle' },
    origin_tower: { en: 'Origin Tower', tr: 'Köken Kulesi (Origin Tower)' },
    divine_power: { en: 'Divine Power', tr: 'Divine Power' },
    core_points_pinnacle: { en: 'Pinnacle Core Atlas Points', tr: 'Pinnacle Çekirdek Atlas Puanları' },
    breach_points: { en: 'Breach Atlas Points', tr: 'Breach Atlas Puanları' },
    delirium_points: { en: 'Delirium Atlas Points', tr: 'Delirium Atlas Puanları' },
    ritual_points: { en: 'Ritual Atlas Points', tr: 'Ritual Atlas Puanları' },
    expedition_points: { en: 'Expedition Atlas Points', tr: 'Expedition Atlas Puanları' },
    abyss_points: { en: 'Abyss Atlas Points', tr: 'Abyss Atlas Puanları' },
    atlas_traversal: { en: 'Atlas Traversal & Biomes', tr: 'Atlas İlerlemesi & Biyomlar' }
  };

  const MAPS_CATALOG = [
    { id: 'map_vaal_ziggurat', name: 'Ziggurat Refuge', nameTr: 'Ziggurat Sığınağı', category: 'gateway', biomes: ['vaal_city', 'forest'], minTier: 1, mechanics: ['Campaign Bridge', 'Map Device Hub'], boss: { name: 'Doryani (Atlas Device Hub)', nameTr: 'Doryani (Atlas Cihazı)', dangerousMechanics: ['Endgame Quest Hub'] }, layoutScore: 'Hub', layoutNote: 'Endgame Atlas starting hub and Map Device gateway.', layoutNoteTr: 'Endgame Atlas başlangıç merkezi ve Map Device üssü.', failWarning: '', unlocks: ['core_atlas_start', 'waystone_t1'], verificationStatus: 'verified' },
    { id: 'map_precursor_tower', name: 'Precursor Tower', nameTr: 'Precursor Kulesi', category: 'tower', biomes: ['grass', 'mountain', 'desert'], minTier: 1, mechanics: ['Fog Reveal', 'Tablet Drops'], boss: { name: 'Precursor Construct Guardian', nameTr: 'Precursor Yapı Muhafızı', dangerousMechanics: ['Beam barrage'] }, layoutScore: 'Linear', layoutNote: 'Reveals surrounding Atlas fog and drops Precursor Tablets; Fortress Wall Towers grant Core Atlas points.', layoutNoteTr: 'Çevre Atlas sisini açar ve Precursor Tablet düşürür; Fortress sur kuleleri ayrıca Çekirdek Atlas puanı verir.', failWarning: 'Fortress Wall Tower failure pauses wall progress until retried.', failWarningTr: 'Fortress sur kulesinde başarısızlık, tekrar deneyene kadar sur ilerlemesini durdurur.', unlocks: ['atlas_vision', 'tablet_acquisition'], verificationStatus: 'verified' },
    { id: 'map_eastern_gateway', name: 'Eastern Gateway', nameTr: 'Doğu Geçidi', category: 'gateway', biomes: ['mountain', 'vaal_city'], minTier: 5, mechanics: ['Levers', 'Elevator', 'Beacon'], boss: { name: 'Precursor Refiner', nameTr: 'Precursor Arıtıcısı', dangerousMechanics: ['Smelting slams', 'Fire ground pulses'] }, layoutScore: 'Linear Checkpoint', layoutNote: 'Pull levers, defeat Precursor Refiner, ride elevator and light beacon to open the Eastern Enigma Chamber.', layoutNoteTr: 'Kolları çekip Precursor Refiner bossunu kestikten sonra asansörle feneri yakarak Doğu Enigma Odası yolunu açar.', failWarning: 'Gateway checkpoint — failing requires a fresh Waystone.', failWarningTr: 'Geçit kontrol noktası haritasıdır — başarısız olursa yeni Waystone ile tekrar açılmalıdır.', unlocks: ['eastern_enigma_chamber', 'core_points_gateway'], verificationStatus: 'verified' },
    { id: 'map_western_gateway', name: 'Western Gateway', nameTr: 'Batı Geçidi', category: 'gateway', biomes: ['mountain', 'ezomyte_city'], minTier: 5, mechanics: ['Levers', 'Beacon', 'Fortress Wall'], boss: { name: 'Precursor Warden', nameTr: 'Precursor Gardiyanı', dangerousMechanics: ['Shocking runes', 'Heavy sweep'] }, layoutScore: 'Linear Checkpoint', layoutNote: 'Mirrors Eastern Gateway on the western Fortress wall, opening access to Western Enigma Chamber.', layoutNoteTr: 'Batı Fortress surundaki geçittir; Batı Enigma Odası erişimini açar.', failWarning: 'Gateway checkpoint — failing requires re-entering with a fresh Waystone.', failWarningTr: 'Geçit kontrol noktası — başarısız olursa yeni Waystone ile tekrar girilmelidir.', unlocks: ['western_enigma_chamber', 'core_points_gateway'], verificationStatus: 'verified' },
    { id: 'map_enigma_chambers', name: 'Enigma Chambers (East & West)', nameTr: 'Enigma Odaları (Doğu & Batı)', category: 'fortress', biomes: ['vaal_city'], minTier: 10, mechanics: ['Ancient Modifiers', 'Core Atlas Points'], boss: { name: 'Enigma Custodian', nameTr: 'Enigma Koruyucusu', dangerousMechanics: ['Void beams', 'High physical hits'] }, layoutScore: 'Medium Chambers', layoutNote: 'Inner Precursor Fortress chambers unlocked after clearing Eastern/Western Gateways.', layoutNoteTr: 'Doğu ve Batı Geçitleri aşıldıktan sonra erişilen iç kale odalarıdır.', failWarning: 'Inner Fortress progression nodes require strong defenses.', failWarningTr: 'İç kale ilerleme düğümleridir; yüksek savunma hazırlığı gerektirir.', unlocks: ['burning_monolith_route'], verificationStatus: 'partial_verified' },
    { id: 'map_iron_citadel', name: 'Iron Citadel', nameTr: 'Demir Hisar (Iron Citadel)', category: 'citadel', biomes: ['ezomyte_city'], minTier: 15, mechanics: ['Ancient Crisis Fragment', 'Blue Fog Beam'], boss: { name: 'Count Geonor', nameTr: 'Kont Geonor', dangerousMechanics: ['Cold/Blood phases', 'Frost arena slashes'] }, layoutScore: 'Citadel Siege', layoutNote: 'Marked by a Blue Beam in Atlas fog amid Ezomyte City tiles. Drops Ancient Crisis Fragment (T15+ required).', layoutNoteTr: 'Atlas sisinde Mavi Işık sütunu ve Ezomyte City haritalarıyla işaretlenir. Ancient Crisis Fragment düşürür (Min T15).', failWarning: 'Critical Citadel node — losing all portals forfeits the fragment drop.', failWarningTr: 'Kritik Citadel haritasıdır — tüm portallar tükenirse fragment düşmez.', unlocks: ['ancient_crisis_fragment', 'burning_monolith'], verificationStatus: 'verified' },
    { id: 'map_copper_citadel', name: 'Copper Citadel', nameTr: 'Bakır Hisar (Copper Citadel)', category: 'citadel', biomes: ['faridun_city'], minTier: 15, mechanics: ['Faded Crisis Fragment', 'Orange Fog Beam'], boss: { name: 'Jamanra, the Abomination', nameTr: 'Jamanra, the Abomination', dangerousMechanics: ['Lightning tempest', 'Sandstorm phase'] }, layoutScore: 'Citadel Siege', layoutNote: 'Marked by an Orange Beam amid Faridun City biome. Drops Faded Crisis Fragment (T15+ required).', layoutNoteTr: 'Faridun City biyomunda Turuncu Işık ile görünür. Faded Crisis Fragment düşürür (Min T15).', failWarning: 'Failing all portals forfeits this Copper Citadel instance.', failWarningTr: 'Tüm portallar kaybedilirse yeni Copper Citadel bulana kadar boss kapanır.', unlocks: ['faded_crisis_fragment', 'burning_monolith'], verificationStatus: 'verified' },
    { id: 'map_stone_citadel', name: 'Stone Citadel', nameTr: 'Taş Hisar (Stone Citadel)', category: 'citadel', biomes: ['vaal_city'], minTier: 15, mechanics: ['Weathered Crisis Fragment', 'Red Fog Beam'], boss: { name: 'Doryani, Royal Thaumaturge', nameTr: 'Doryani, Kraliyet Büyücüsü', dangerousMechanics: ['Elemental beams', 'Mech phase'] }, layoutScore: 'Citadel Siege', layoutNote: 'Marked by a Red Beam amid Vaal City biome. Drops Weathered Crisis Fragment (T15+ required).', layoutNoteTr: 'Vaal City biyomunda Kırmızı Işık ile görünür. Weathered Crisis Fragment düşürür (Min T15).', failWarning: 'High burst elemental damage — capped resistances advised.', failWarningTr: 'Yüksek element hasarı içerir — maksimum direnç önerilir.', unlocks: ['weathered_crisis_fragment', 'burning_monolith'], verificationStatus: 'verified' },
    { id: 'map_burning_monolith', name: 'The Burning Monolith', nameTr: 'Yanan Monolit (Burning Monolith)', category: 'pinnacle', biomes: ['mountain', 'vaal_city'], minTier: 15, mechanics: ['Crisis Fragments', 'Arbiter of Ash'], boss: { name: 'The Arbiter of Ash', nameTr: 'Kül Hakemi (Arbiter of Ash)', dangerousMechanics: ['Meteor Corridor', 'Flame Wave One-Shots', 'Arena Sweep'] }, layoutScore: 'Arena', layoutNote: 'Uses all 3 Crisis Fragments. Defeat awards Arbiter progress and unlocks Environment of the Exceptional.', layoutNoteTr: '3 Crisis Fragment gerektirir. Kazanmak Environment of the Exceptional düğümünü ve Arbiter puanlarını açar.', failWarning: 'Consumes inserted Crisis Fragments on entry.', failWarningTr: 'Girişte Crisis Fragment setini tüketir.', unlocks: ['environment_of_the_exceptional', 'patriarch_matriarch_access'], verificationStatus: 'verified' },
    { id: 'map_patriarch_halls', name: 'Patriarch Halls', nameTr: 'Patrik Salonları (Patriarch Halls)', category: 'fortress', biomes: ['ezomyte_city', 'mountain'], minTier: 15, mechanics: ['Origin Spark', 'Fortress Inner'], boss: { name: 'Phyx, the Patriarch', nameTr: 'Phyx, Patrik', dangerousMechanics: ['High physical slams'] }, layoutScore: 'Fortress Hall', layoutNote: 'Inner Precursor Fortress hall leading to Origin Spark for Origin Tower.', layoutNoteTr: 'Origin Tower girişi için gerekli Origin Spark parçasını verir.', failWarning: 'Boss death resets attempt.', failWarningTr: 'Boss ölümünde deneme sıfırlanır.', unlocks: ['origin_spark', 'origin_tower'], verificationStatus: 'verified' },
    { id: 'map_matriarch_halls', name: 'Matriarch Halls', nameTr: 'Matrik Salonları (Matriarch Halls)', category: 'fortress', biomes: ['faridun_city', 'mountain'], minTier: 15, mechanics: ['Origin Cradle', 'Fortress Inner'], boss: { name: 'Phya, the Matriarch', nameTr: 'Phya, Matrik', dangerousMechanics: ['Elemental AoE barrages'] }, layoutScore: 'Fortress Hall', layoutNote: 'Inner Precursor Fortress hall leading to Origin Cradle for Origin Tower.', layoutNoteTr: 'Origin Tower girişi için gerekli Origin Cradle parçasını verir.', failWarning: 'Failing forfeits Origin Cradle drop until retried.', failWarningTr: 'Başarısızlık hâlinde Origin Cradle alınamaz.', unlocks: ['origin_cradle', 'origin_tower'], verificationStatus: 'verified' },
    { id: 'map_origin_tower', name: 'Origin Tower', nameTr: 'Köken Kulesi (Origin Tower)', category: 'pinnacle', biomes: ['vaal_city'], minTier: 16, mechanics: ['Origin Core', 'Arbiter of Divinity'], boss: { name: 'The Arbiter of Divinity', nameTr: 'Kutsallık Hakemi (Arbiter of Divinity)', dangerousMechanics: ['Multi-phase Pinnacle beams', 'Massive Slam Zones'] }, layoutScore: 'Pinnacle Spire', layoutNote: 'Requires Origin Core (Spark + Cradle). Unlocks Divine Power (+1 Rare Tablet mod cap + 8% preserve use).', layoutNoteTr: 'Origin Core ile açılır. Yendiğinizde Divine Power düğümü açılır.', failWarning: 'Consumes Origin Core on activation.', failWarningTr: 'Açılışta Origin Core anahtarını tüketir.', unlocks: ['divine_power', 'core_points_pinnacle'], verificationStatus: 'verified' },
    { id: 'map_breach_stronghold', name: 'Breach Stronghold / Monastery', nameTr: 'Breach Kalesi / Manastır', category: 'unique', biomes: ['breach_stronghold'], minTier: 12, mechanics: ['Breachstone', 'Xesht / Breachlord'], boss: { name: 'Xesht / Breachlord Domain', nameTr: 'Xesht / Breachlord Alanı', dangerousMechanics: ['Timed Breach rush', 'Chaos bursts'] }, layoutScore: 'Stronghold', layoutNote: 'Grants Breach Atlas Sub-Tree points (+3 per clear as area owner).', layoutNoteTr: 'Breach Atlas alt ağacı puanları kazandırır (alan sahibi olarak +3 puan).', failWarning: 'Breachstone is consumed on activation.', failWarningTr: 'Breachstone açılışta harcanır.', unlocks: ['breach_points'], verificationStatus: 'verified' },
    { id: 'map_simulacrum', name: 'The Simulacrum', nameTr: 'Simulacrum', category: 'unique', biomes: ['mountain', 'ezomyte_city'], minTier: 12, mechanics: ['Delirium Waves', 'Simulacrum Splinters'], boss: { name: 'Kosis & Omniphobia', nameTr: 'Kosis & Omniphobia', dangerousMechanics: ['Escalating Deliriousness wave scaling'] }, layoutScore: 'Wave Arena', layoutNote: 'Wave-based Delirium pinnacle encounter granting Delirium Sub-Tree points.', layoutNoteTr: 'Dalga tabanlı Delirium pinnacle karşılaşmasıdır; Delirium ağacı puanı verir.', failWarning: 'Simulacrum key consumed on entry.', failWarningTr: 'Simulacrum anahtarı girişte tüketilir.', unlocks: ['delirium_points'], verificationStatus: 'verified' },
    { id: 'map_crux_nothingness', name: 'Crux of Nothingness (Ritual)', nameTr: 'Hiçlik Kavşağı (Ritual)', category: 'unique', biomes: ['forest', 'swamp'], minTier: 12, mechanics: ['Audience with the King', 'Ritual Boss'], boss: { name: 'The King in the Mists', nameTr: 'Sisler Kralı (King in the Mists)', dangerousMechanics: ['Ritual Wisp maze', 'Chaos degens'] }, layoutScore: 'Boss Arena', layoutNote: 'Grants Ritual Atlas Sub-Tree points upon victory.', layoutNoteTr: 'An Audience with the King ile açılır; Ritual alt ağacı puanı verir.', failWarning: 'Consumes Audience with the King on activation.', failWarningTr: 'Giriş eşyası aktive edildiğinde harcanır.', unlocks: ['ritual_points'], verificationStatus: 'verified' },
    { id: 'map_expedition_logbook', name: 'Expedition Logbook Site', nameTr: 'Expedition Logbook Alanı', category: 'unique', biomes: ['island', 'water', 'desert'], minTier: 11, mechanics: ['Expedition', 'Olroth Boss'], boss: { name: 'Olroth, Origin of the Fall', nameTr: 'Olroth, Origin of the Fall', dangerousMechanics: ['Runic beam', 'Remnant-scaled mods'] }, layoutScore: 'Excavation', layoutNote: 'Kalguuran Logbook zones; Olroth defeats award Expedition Sub-Tree points.', layoutNoteTr: 'Kalguuran Logbook bölgeleri; Olroth zaferi Expedition puanı kazandırır.', failWarning: 'Remnant immunities can brick builds if chained carelessly.', failWarningTr: 'Yanlış Remnant bağışıklıkları karakteri kilitleyebilir.', unlocks: ['expedition_points'], verificationStatus: 'verified' },
    { id: 'map_well_of_souls', name: 'Well of Souls (Abyssal Depths)', nameTr: 'Ruhlar Kuyusu (Abyssal Depths)', category: 'unique', biomes: ['swamp', 'desert', 'vaal_city'], minTier: 12, mechanics: ['Abyss', 'Kulemak\'s Invitation'], boss: { name: 'Kulemak / Abyssal Lich', nameTr: 'Kulemak / Abyssal Lich', dangerousMechanics: ['Abyssal Wasting', 'Desecrated bursts'] }, layoutScore: 'Linear Cavern', layoutNote: 'Awards Abyss Atlas Sub-Tree points upon victory.', layoutNoteTr: 'Abyssal Depths / Kulemak\'s Invitation üzerinden ulaşılır; Abyss puanı verir.', failWarning: 'High chaos & physical Abyssal Wasting damage.', failWarningTr: 'Yüksek Abyssal Wasting hasarına dikkat edin.', unlocks: ['abyss_points'], verificationStatus: 'verified' },
    { id: 'map_anomaly_standard_cluster', name: 'Standard Biome & Anomaly Maps', nameTr: 'Standart Biyom & Anomali Haritaları', category: 'standard', biomes: ['grass', 'forest', 'swamp', 'desert', 'mountain', 'water', 'ocean', 'island'], minTier: 1, mechanics: ['Ancient Modifiers', 'Lineage Supports'], boss: { name: 'Biome Map Boss', nameTr: 'Biyom Harita Bossu', dangerousMechanics: ['Varies by Waystone & Biome'] }, layoutScore: 'Varies', layoutNote: 'Regular Atlas nodes across the 8 standard biomes.', layoutNoteTr: '8 standart biyomdaki normal Atlas haritaları.', failWarning: 'Standard 6-portal limit applies.', failWarningTr: 'Standart portallar biterse harita başarısız sayılır.', unlocks: ['atlas_traversal'], verificationStatus: 'partial_verified' }
  ];

  const TREE_DEFINITIONS = buildOfficialTreesFromRaw();

  const ATLAS_MASTERS = [
    { id: 'doryani', name: 'Doryani', role: 'Atlas Device & Precursor Architecture', roleTr: 'Atlas Cihazı ve Precursor Mimarisi', focus: 'Waystones & Fortress', focusTr: 'Waystone & Fortress', verificationStatus: 'verified' },
    { id: 'alva', name: 'Alva', role: 'Fate of the Vaal Explorer', roleTr: 'Fate of the Vaal Araştırmacısı', focus: 'Vaal Beacons & Temple', focusTr: 'Vaal İşaretleri & Tapınak', verificationStatus: 'verified' },
    { id: 'ange', name: 'Kalguuran Syndicate (Dannig, Rog, Tujen)', role: 'Expedition & Verisium Alloys', roleTr: 'Expedition & Verisium Alloys', focus: 'Logbooks & Artifacts', focusTr: 'Logbooklar & Artifactlar', verificationStatus: 'verified' },
    { id: 'conqueror_steward', name: 'Conquerors Siege Command', role: 'Ezomyte / Maraketh / Karui War', roleTr: 'Conquerors Fraksiyon Savaşı', focus: 'Endgame Castles Control', focusTr: 'Endgame Kaleleri Kontrolü', verificationStatus: 'verified' }
  ];

  const PROGRESSION_MILESTONES = [
    { id: 'prog_ziggurat', name: 'Ziggurat Refuge & Map Device', nameTr: 'Ziggurat Sığınağı & Map Device', stage: 1, prerequisites: [], unlocks: ['prog_precursor_towers', 'prog_gateways'], grants: 'Unlocks Atlas Mapping, Tier 1 Waystones & Core Atlas Start', grantsTr: 'Atlas Haritalamayı, Tier 1 Waystone\'ları ve Çekirdek Atlası açar', lossRisk: 'None (hub safety)', lossRiskTr: 'Yok (güvenli üs)', verificationStatus: 'verified' },
    { id: 'prog_precursor_towers', name: 'Precursor Towers (Fog & Wall Points)', nameTr: 'Precursor Kuleleri (Sis & Sur Puanları)', stage: 2, prerequisites: ['prog_ziggurat'], unlocks: ['prog_gateways'], grants: 'Reveals fog, drops Tablets; Fortress Wall Towers grant Core Atlas Points', grantsTr: 'Sisi açar, Tablet düşürür; Sur Kuleleri Çekirdek Puan verir', lossRisk: 'Low (Waystone consumed if all portals lost)', lossRiskTr: 'Düşük (Tüm portallar giderse Waystone harcanır)', verificationStatus: 'verified' },
    { id: 'prog_gateways', name: 'Eastern & Western Gateways (T5+)', nameTr: 'Doğu & Batı Geçitleri (T5+)', stage: 3, prerequisites: ['prog_ziggurat', 'prog_precursor_towers'], unlocks: ['prog_enigma_chambers'], grants: 'Breaches outer Fortress walls & grants Core Atlas points', grantsTr: 'Dış Fortress surlarını açar ve Çekirdek Atlas puanı kazandırır', lossRisk: 'Medium — failing checkpoint requires a fresh T5+ Waystone', lossRiskTr: 'Orta — kaybedilirse yeni T5+ Waystone gerekir', verificationStatus: 'verified' },
    { id: 'prog_enigma_chambers', name: 'Eastern & Western Enigma Chambers', nameTr: 'Doğu & Batı Enigma Odaları', stage: 4, prerequisites: ['prog_gateways'], unlocks: ['prog_citadels', 'prog_burning_monolith'], grants: 'Unlocks deep Fortress sectors & Ancient Modifiers', grantsTr: 'Derin Fortress sektörlerini ve Ancient Modifierları açar', lossRisk: 'High physical/chaos burst in fortress chambers', lossRiskTr: 'Yüksek fiziksel/kaos ani hasarı', verificationStatus: 'partial_verified' },
    { id: 'prog_citadels', name: 'Three Citadels (Iron, Copper, Stone — T15+)', nameTr: 'Üç Citadel (Demir, Bakır, Taş — T15+)', stage: 5, prerequisites: ['prog_enigma_chambers'], unlocks: ['prog_burning_monolith'], grants: 'Iron (Geonor -> Ancient), Copper (Jamanra -> Faded), Stone (Doryani -> Weathered Fragment)', grantsTr: '3 Citadel\'den Crisis Fragmentları düşürür (Min T15)', lossRisk: 'HIGH: Losing all portals forfeits the fragment drop.', lossRiskTr: 'YÜKSEK: Portalları kaybetmek fragment düşüşünü iptal eder.', verificationStatus: 'verified' },
    { id: 'prog_burning_monolith', name: 'Burning Monolith — Arbiter of Ash', nameTr: 'Burning Monolith — Arbiter of Ash', stage: 6, prerequisites: ['prog_citadels'], unlocks: ['prog_halls'], grants: 'Unlocks Environment of the Exceptional (+1 Rare Tablet mod cap) + 3 Core Points per defeat', grantsTr: 'Environment of the Exceptional (+1 Rare Tablet modu) düğümünü açar', lossRisk: 'CRITICAL: Consumes all 3 Crisis Fragments on entry.', lossRiskTr: 'KRİTİK: Girişte 3 Crisis Fragment tüketilir.', verificationStatus: 'verified' },
    { id: 'prog_halls', name: 'Patriarch & Matriarch Halls', nameTr: 'Patriarch & Matriarch Salonları', stage: 7, prerequisites: ['prog_burning_monolith'], unlocks: ['prog_origin_tower'], grants: 'Yields Origin Spark & Origin Cradle -> forms Origin Core', grantsTr: 'Origin Spark + Cradle (-> Origin Core) sağlar', lossRisk: 'HIGH: Boss death resets attempt.', lossRiskTr: 'YÜKSEK: Boss ölümünde deneme sıfırlanır.', verificationStatus: 'verified' },
    { id: 'prog_origin_tower', name: 'Origin Tower — Arbiter of Divinity', nameTr: 'Origin Tower — Arbiter of Divinity', stage: 8, prerequisites: ['prog_halls'], unlocks: [], grants: 'Unlocks Divine Power (4-mod Rare Tablet cap + 8% preserve tablet use)', grantsTr: 'Divine Power düğümünü (4 mod Tablet limiti + %8 kullanım koruması) açar', lossRisk: 'CRITICAL: Consumes Origin Core on activation.', lossRiskTr: 'KRİTİK: Aktivasyonda Origin Core tüketilir.', verificationStatus: 'verified' },
    { id: 'prog_abyss_boss', name: 'Abyss Pinnacle (Well of Souls)', nameTr: 'Abyss Pinnacle (Well of Souls)', stage: 5, prerequisites: ['prog_ziggurat'], unlocks: [], grants: '+3 Abyss Sub-Tree Points per clear as area owner', grantsTr: 'Alan sahibi olarak +3 Abyss Puanı', lossRisk: 'Invitation consumed on entry.', lossRiskTr: 'Giriş eşyası girişte harcanır.', verificationStatus: 'verified' },
    { id: 'prog_breach_boss', name: 'Breach Pinnacle (Xesht / Breachstone)', nameTr: 'Breach Pinnacle (Xesht)', stage: 5, prerequisites: ['prog_ziggurat'], unlocks: [], grants: '+3 Breach Sub-Tree Points per clear as area owner', grantsTr: 'Alan sahibi olarak +3 Breach Puanı', lossRisk: 'Breachstone consumed on entry.', lossRiskTr: 'Breachstone girişte harcanır.', verificationStatus: 'verified' },
    { id: 'prog_ritual_boss', name: 'Ritual Pinnacle (King in the Mists)', nameTr: 'Ritual Pinnacle (King in the Mists)', stage: 5, prerequisites: ['prog_ziggurat'], unlocks: [], grants: '+3 Ritual Sub-Tree Points per clear as area owner', grantsTr: 'Alan sahibi olarak +3 Ritual Puanı', lossRisk: 'Audience consumed on entry.', lossRiskTr: 'An Audience with the King tüketilir.', verificationStatus: 'verified' },
    { id: 'prog_delirium_boss', name: 'Delirium Pinnacle (The Simulacrum)', nameTr: 'Delirium Pinnacle (Simulacrum)', stage: 5, prerequisites: ['prog_ziggurat'], unlocks: [], grants: '+3 Delirium Sub-Tree Points per clear as area owner', grantsTr: 'Alan sahibi olarak +3 Delirium Puanı', lossRisk: 'Simulacrum consumed on entry.', lossRiskTr: 'Simulacrum tüketilir.', verificationStatus: 'verified' },
    { id: 'prog_expedition_boss', name: 'Expedition Pinnacle (Olroth)', nameTr: 'Expedition Pinnacle (Olroth)', stage: 5, prerequisites: ['prog_ziggurat'], unlocks: [], grants: '+3 Expedition Sub-Tree Points per clear as area owner', grantsTr: 'Alan sahibi olarak +3 Expedition Puanı', lossRisk: 'Logbook consumed on launch.', lossRiskTr: 'Logbook açılışta tüketilir.', verificationStatus: 'verified' }
  ];

  const ENCOUNTER_CATALOG = [
    { id: 'enc_abyss', name: 'Abyss (Well of Souls / Desecrated)', nameTr: 'Abyss (Well of Souls / Desecrated)', tabletBase: 'Abyss Tablet', treeId: 'abyss', economyKeys: ['Essence of the Abyss', 'Kulemak\'s Invitation', 'Abyss Tablet'], summary: 'Spawns Abyss fissures & monsters leading to Desecrated currency, Omens & Kulemak.', summaryTr: 'Abyss yarıkları, Desecrated ödüller, Omen ve Kulemak\'a giden karşılaşmalar açar.', verificationStatus: 'verified' },
    { id: 'enc_breach', name: 'Breach (Rifts, Hives & Wombgifts)', nameTr: 'Breach (Yarıklar & Wombgift)', tabletBase: 'Breach Tablet', treeId: 'breach', economyKeys: ['Breachstone', 'Breach Tablet'], summary: 'Expands rifts dropping Breach Splinters, Catalysts, Wombgifts & Clasped Hands.', summaryTr: 'Breach Splinter, Catalyst ve Wombgift düşüren yarıklar açar; Breachstone ile Xesht\'e gider.', verificationStatus: 'verified' },
    { id: 'enc_ritual', name: 'Ritual Altars & King Favours', nameTr: 'Ritual Sunakları & Ödüller', tabletBase: 'Ritual Tablet', treeId: 'ritual', economyKeys: ['An Audience with the King', 'Omen of Whittling', 'Ritual Tablet'], summary: 'Sacrifice monsters for Tribute to buy/defer Omens and An Audience with the King.', summaryTr: 'Toplanan Tribute ile Omen, orb ve An Audience with the King satın almanızı sağlar.', verificationStatus: 'verified' },
    { id: 'enc_delirium', name: 'Delirium Mirror & Liquid Emotions', nameTr: 'Delirium Aynası & Liquid Emotions', tabletBase: 'Delirium Tablet', treeId: 'delirium', economyKeys: ['Simulacrum', 'Simulacrum Splinter', 'Liquid Paranoia', 'Delirium Tablet'], summary: 'Deliriousness mist spawning Simulacrum Splinters & Liquid Emotions.', summaryTr: 'Simulacrum Splinter ve Liquid Emotion düşüren yoğun sis katmanı oluşturur.', verificationStatus: 'verified' },
    { id: 'enc_expedition', name: 'Kalguuran Expedition & Logbooks', nameTr: 'Kalguuran Expedition & Logbooklar', tabletBase: 'Expedition Tablet', treeId: 'expedition', economyKeys: ['Expedition Logbook', 'Expedition Tablet'], summary: 'Detonate Remnants for Artifacts, Verisium Alloys (fixed 1.0.1) & Logbooks.', summaryTr: 'Patlayıcılarla Artifact, Verisium Alloy (1.0.1) ve Logbook düşürür.', verificationStatus: 'verified' },
    { id: 'enc_irradiated', name: 'Irradiated Area Empowerments', nameTr: 'Irradiated Alan Güçlendirmesi', tabletBase: 'Irradiated Tablet', treeId: 'core', economyKeys: ['Irradiated Tablet'], summary: 'Raises map area level & loot scaling for Lv 75+/81+ gear bases.', summaryTr: 'Harita alan seviyesini ve ganimet kalitesini yükseltir.', verificationStatus: 'verified' },
    { id: 'enc_temple', name: 'Fate of the Vaal (Temple / Incursion)', nameTr: 'Fate of the Vaal (Tapınak)', tabletBase: 'Temple Tablet', treeId: 'temple', economyKeys: ['Temple Tablet'], summary: 'Adds Vaal Beacons & Temple Rooms toward Tier 4 rewards & Atziri.', summaryTr: 'Vaal İşaretleri ve Tier 4 Tapınak odaları açar.', verificationStatus: 'verified' },
    { id: 'enc_overseer', name: 'Powerful Map Bosses & Overseer', nameTr: 'Güçlü Harita Bossları & Overseer', tabletBase: 'Overseer Tablet', treeId: 'core', economyKeys: ['Overseer Tablet'], summary: 'Empowers Map Bosses for Waystone & Citadel sustain.', summaryTr: 'Harita bossunu güçlendirerek Waystone ve nadir ganimet düşüşünü artırır.', verificationStatus: 'verified' },
    { id: 'enc_essence', name: 'Frozen Essences', nameTr: 'Donmuş Essence\'lar', tabletBase: null, treeId: 'core', economyKeys: ['Essence of the Abyss'], summary: 'Imprisoned rares yielding deterministic crafting Essences (boosted around Vaal City).', summaryTr: 'Garantili craft statları veren Essence canavarları.', verificationStatus: 'verified' },
    { id: 'enc_strongbox', name: 'Strongboxes', nameTr: 'Strongbox Sandıkları', tabletBase: null, treeId: 'core', economyKeys: [], summary: 'Trapped lockboxes craftable before opening.', summaryTr: 'Açmadan önce mod eklenebilen tuzaklı sandıklar.', verificationStatus: 'verified' },
    { id: 'enc_shrine', name: 'Shrines', nameTr: 'Sunaklar (Shrines)', tabletBase: null, treeId: 'core', economyKeys: [], summary: 'Temporary buff shrines (boosted around Faridun City).', summaryTr: 'Geçici güçlendirme sunakları (Faridun Şehri çevresinde yoğunlaşır).', verificationStatus: 'verified' },
    { id: 'enc_rogue_exile', name: 'Rogue Exiles', nameTr: 'Rogue Exile\'lar', tabletBase: null, treeId: 'core', economyKeys: [], summary: 'Hostile Exiles dropping socketed rare/unique gear.', summaryTr: 'Nadir/unique eşyalar düşüren düşman Exile karakterler.', verificationStatus: 'verified' },
    { id: 'enc_azmeri', name: 'Azmeri Spirits', nameTr: 'Azmeri Ruhları', tabletBase: null, treeId: 'core', economyKeys: [], summary: 'Possesses monsters and Bosses for amplified drops & danger.', summaryTr: 'Boss ve canavarları ele geçirerek ganimet ve zorluğu artırır.', verificationStatus: 'verified' },
    { id: 'enc_summoning_circle', name: 'Summoning Circles & Citadels', nameTr: 'Çağırma Çemberleri & Hisarlar', tabletBase: null, treeId: 'core', economyKeys: ['Ancient Crisis Fragment', 'Faded Crisis Fragment', 'Weathered Crisis Fragment'], summary: 'Ezomyte Summoning Circles and the three Citadel bosses for Crisis Fragments.', summaryTr: 'Ezomyte çemberleri ve Burning Monolith fragmentları veren 3 Citadel bossu.', verificationStatus: 'verified' },
    { id: 'enc_ancient_mods', name: 'Ancient Modifiers & Conquerors Siege', nameTr: 'Ancient Modifier\'lar & Kaleler', tabletBase: null, treeId: 'core', economyKeys: ['Divine Orb', 'Exalted Orb', 'Chaos Orb'], summary: 'Precursor Fortress Ancient modifiers and live Conquerors Endgame Castles territory war.', summaryTr: 'Precursor Fortress Ancient modları ve canlı Conquerors Kale savaşı.', verificationStatus: 'verified' }
  ];

  const TABLET_IMPLICIT_RULES = {
    'Abyss Tablet': { tradeStatId: 'implicit.stat_2369421690', text: 'Adds Abysses to a Map', mechanic: 'abyss', defaultUses: 10 },
    'Breach Tablet': { tradeStatId: 'implicit.stat_2219129443', text: 'Adds an Otherworldly Breach to a Map', mechanic: 'breach', defaultUses: 10 },
    'Delirium Tablet': { tradeStatId: 'implicit.stat_3879011313', text: 'Adds a Mirror of Delirium to a Map', mechanic: 'delirium', defaultUses: 10 },
    'Expedition Tablet': { tradeStatId: 'implicit.stat_1714888636', text: 'Adds a Kalguuran Expedition to a Map', mechanic: 'expedition', defaultUses: 10 },
    'Irradiated Tablet': { tradeStatId: 'implicit.stat_4041853756', text: 'Adds Irradiated to a Map', mechanic: 'irradiated', defaultUses: 10 },
    'Temple Tablet': { tradeStatId: 'implicit.stat_3035440454', text: 'Adds Vaal Beacons to a Map', mechanic: 'temple', defaultUses: 10 },
    'Overseer Tablet': { tradeStatId: 'implicit.stat_3376302538', text: 'Empowers the Map Boss of a Map', mechanic: 'map_boss', defaultUses: 10 },
    'Ritual Tablet': { tradeStatId: 'implicit.stat_3166002380', text: 'Adds Ritual Altars to a Map', mechanic: 'ritual', defaultUses: 10 }
  };

  const VERIFIED_TABLET_MOD_POOL = [
    { id: 'tab_mod_qty', tradeStatId: 'explicit.stat_2390685262', pattern: '#% increased Quantity of Items found in Map', affix: 'prefix', statId: 'item_quantity', unit: 'pct', op: 'increased', scope: 'area', minRoll: 5, maxRoll: 15, verificationStatus: 'verified' },
    { id: 'tab_mod_rarity', tradeStatId: 'explicit.stat_2306002879', pattern: '#% increased Rarity of Items found in Map', affix: 'suffix', statId: 'item_rarity', unit: 'pct', op: 'increased', scope: 'area', minRoll: 15, maxRoll: 40, verificationStatus: 'verified' },
    { id: 'tab_mod_pack', tradeStatId: 'explicit.stat_2017682521', pattern: '#% increased Pack Size in Map', affix: 'prefix', statId: 'pack_size', unit: 'pct', op: 'increased', scope: 'area', minRoll: 5, maxRoll: 15, verificationStatus: 'verified' },
    { id: 'tab_mod_waystone', tradeStatId: 'explicit.stat_2777224821', pattern: '#% increased Quantity of Waystones found in Map', affix: 'prefix', statId: 'waystone_qty', unit: 'pct', op: 'increased', scope: 'area', minRoll: 15, maxRoll: 40, verificationStatus: 'verified' },
    { id: 'tab_mod_rare_monsters', tradeStatId: 'explicit.stat_3793155082', pattern: 'Map has #% increased number of Rare Monsters', affix: 'prefix', statId: 'rare_monsters', unit: 'pct', op: 'increased', scope: 'area', minRoll: 15, maxRoll: 35, verificationStatus: 'verified' },
    { id: 'tab_mod_magic_monsters', tradeStatId: 'explicit.stat_3873704640', pattern: 'Map has #% increased Magic Monsters', affix: 'prefix', statId: 'magic_monsters', unit: 'pct', op: 'increased', scope: 'area', minRoll: 15, maxRoll: 35, verificationStatus: 'verified' },
    { id: 'tab_mod_boss_qty', tradeStatId: 'explicit.stat_3119172063', pattern: '#% increased Quantity of Items dropped by Map Bosses', affix: 'suffix', statId: 'boss_item_qty', unit: 'pct', op: 'increased', scope: 'boss_only', minRoll: 10, maxRoll: 30, verificationStatus: 'verified' },
    { id: 'tab_mod_boss_rarity', tradeStatId: 'explicit.stat_4255069232', pattern: '#% increased Rarity of Items dropped by Map Bosses', affix: 'suffix', statId: 'boss_item_rarity', unit: 'pct', op: 'increased', scope: 'boss_only', minRoll: 20, maxRoll: 60, verificationStatus: 'verified' },
    { id: 'tab_mod_breach_density', tradeStatId: 'explicit.stat_1210760818', pattern: 'Breaches in Map have #% increased Pack Size', affix: 'prefix', statId: 'breach_density', unit: 'pct', op: 'increased', scope: 'mechanic_breach', minRoll: 10, maxRoll: 25, verificationStatus: 'verified' },
    { id: 'tab_mod_breach_splinter', tradeStatId: 'explicit.stat_624534143', pattern: '#% increased Quantity of Breach Splinters dropped by Breach Monsters in Map', affix: 'suffix', statId: 'breach_splinter_qty', unit: 'pct', op: 'increased', scope: 'mechanic_breach', minRoll: 15, maxRoll: 40, verificationStatus: 'verified' },
    { id: 'tab_mod_ritual_tribute', tradeStatId: 'explicit.stat_159726667', pattern: 'Monsters Sacrificed at Ritual Altars in Map grant #% increased Tribute', affix: 'prefix', statId: 'ritual_tribute', unit: 'pct', op: 'increased', scope: 'mechanic_ritual', minRoll: 15, maxRoll: 40, verificationStatus: 'verified' },
    { id: 'tab_mod_ritual_omen', tradeStatId: 'explicit.stat_4219853180', pattern: 'Ritual Favours in Map have #% increased chance to be Omens', affix: 'suffix', statId: 'ritual_omen_chance', unit: 'pct', op: 'increased', scope: 'mechanic_ritual', minRoll: 20, maxRoll: 60, verificationStatus: 'verified' },
    { id: 'tab_mod_delirium_pack', tradeStatId: 'explicit.stat_3465791711', pattern: 'Delirium Monsters in Map have #% increased Pack Size', affix: 'prefix', statId: 'delirium_pack', unit: 'pct', op: 'increased', scope: 'mechanic_delirium', minRoll: 10, maxRoll: 30, verificationStatus: 'verified' },
    { id: 'tab_mod_exp_logbook', tradeStatId: 'explicit.stat_1083387327', pattern: '#% increased Quantity of Expedition Logbooks dropped by Runic Monsters in Map', affix: 'suffix', statId: 'expedition_logbook_qty', unit: 'pct', op: 'increased', scope: 'mechanic_expedition', minRoll: 15, maxRoll: 40, verificationStatus: 'verified' },
    { id: 'tab_mod_abyss_monsters', tradeStatId: 'explicit.stat_944630113', pattern: 'Abysses in Map spawn #% increased Monsters', affix: 'prefix', statId: 'abyss_monsters', unit: 'pct', op: 'increased', scope: 'mechanic_abyss', minRoll: 15, maxRoll: 35, verificationStatus: 'verified' },
    { id: 'tab_mod_abyss_depths', tradeStatId: 'explicit.stat_2722831300', pattern: 'Abysses in Map have #% increased chance to lead to an Abyssal Depths', affix: 'suffix', statId: 'abyss_depths_chance', unit: 'pct', op: 'increased', scope: 'mechanic_abyss', minRoll: 15, maxRoll: 45, verificationStatus: 'verified' }
  ];

  const FARM_FOCUS_PROFILES = [
    { id: 'currency_sustain', name: 'Currency & Rare Drop Farming', nameTr: 'Currency & Nadir Drop Farmı', preferredStats: ['item_quantity', 'item_rarity', 'pack_size', 'rare_monsters'] },
    { id: 'waystone_sustain', name: 'Waystone T15–T16 Sustain', nameTr: 'Waystone T15–T16 Sürdürülebilirliği', preferredStats: ['waystone_qty', 'boss_waystone_qty', 'pack_size'] },
    { id: 'abyss_desecrated', name: 'Abyss Depths & Desecrated Hunt', nameTr: 'Abyss Depths & Desecrated Avı', preferredStats: ['abyss_monsters', 'abyss_depths_chance', 'pack_size'] },
    { id: 'breach_splinters', name: 'Breach Splinter & Density Swarm', nameTr: 'Breach Splinter & Kalabalık Yoğunluğu', preferredStats: ['breach_wombgift_bonus', 'pack_size'] },
    { id: 'ritual_omens', name: 'Ritual Tribute & Omen Farming', nameTr: 'Ritual Tribute & Omen Avı', preferredStats: ['ritual_tribute', 'item_rarity'] },
    { id: 'delirium_simulacrum', name: 'Delirium & Liquid Emotion Farm', nameTr: 'Delirium & Liquid Emotion Farmı', preferredStats: ['delirium_emotions', 'pack_size'] },
    { id: 'expedition_logbooks', name: 'Expedition Artifacts & Logbooks', nameTr: 'Expedition Artifact & Logbook', preferredStats: ['expedition_logbook_qty', 'pack_size'] },
    { id: 'boss_citadel', name: 'Citadel & Pinnacle Fragment Rush', nameTr: 'Citadel & Pinnacle Fragment Koşusu', preferredStats: ['boss_item_qty', 'boss_item_rarity', 'boss_waystone_qty'] }
  ];

  function buildFullDataset() {
    const tabletBases = (WaystoneData && Array.isArray(WaystoneData.TABLET_BASE_TYPES))
      ? WaystoneData.TABLET_BASE_TYPES.map(x => typeof x === 'string' ? x : (x.baseType || x.name)).filter(Boolean)
      : Object.keys(TABLET_IMPLICIT_RULES);
    const uniqueTablets = (WaystoneData && Array.isArray(WaystoneData.UNIQUE_TABLETS))
      ? WaystoneData.UNIQUE_TABLETS.map(x => typeof x === 'string' ? { name: x, baseType: '' } : x).filter(x => x && x.name)
      : [];

    const payload = {
      manifest: { ...DATASET_MANIFEST },
      biomes: BIOMES,
      maps: MAPS_CATALOG,
      trees: TREE_DEFINITIONS,
      masters: ATLAS_MASTERS,
      progression: PROGRESSION_MILESTONES,
      encounters: ENCOUNTER_CATALOG,
      unlockLabels: UNLOCK_LABELS,
      tabletBases,
      uniqueTablets,
      tabletImplicits: TABLET_IMPLICIT_RULES,
      tabletModPool: VERIFIED_TABLET_MOD_POOL,
      farmFocusProfiles: FARM_FOCUS_PROFILES
    };
    payload.manifest.checksum = computeChecksum({
      datasetVersion: payload.manifest.datasetVersion,
      schemaVersion: payload.manifest.schemaVersion,
      trees: payload.trees.map(t => ({ id: t.id, maxPoints: t.maxPoints, nodes: t.nodes.map(n => n.id) })),
      maps: payload.maps.map(m => m.id),
      progression: payload.progression.map(p => p.id)
    });
    return payload;
  }

  function validateDatasetCandidate(candidate, fallbackDataset) {
    const current = fallbackDataset || buildFullDataset();
    if (!candidate || typeof candidate !== 'object') {
      return { ok: false, error: 'Dataset payload is empty or invalid.', preserved: current };
    }
    if (!candidate.manifest || !candidate.manifest.schemaVersion || !Array.isArray(candidate.trees) || !candidate.trees.length) {
      return { ok: false, error: 'Missing required manifest.schemaVersion or trees array.', preserved: current };
    }
    if (String(candidate.manifest.schemaVersion).split('.')[0] !== '1') {
      return { ok: false, error: `Unsupported schemaVersion: ${candidate.manifest.schemaVersion}`, preserved: current };
    }
    for (const t of candidate.trees) {
      if (!t.id || !Array.isArray(t.nodes) || !t.nodes.length || !t.startNodeId) {
        return { ok: false, error: `Invalid tree definition: ${t?.id || 'unknown'}`, preserved: current };
      }
      const nodeIds = new Set(t.nodes.map(n => n.id));
      if (!nodeIds.has(t.startNodeId)) {
        return { ok: false, error: `Tree ${t.id} missing startNodeId ${t.startNodeId}`, preserved: current };
      }
    }
    const expectedChecksum = computeChecksum({
      datasetVersion: candidate.manifest.datasetVersion,
      schemaVersion: candidate.manifest.schemaVersion,
      trees: candidate.trees.map(t => ({ id: t.id, maxPoints: t.maxPoints, nodes: t.nodes.map(n => n.id) })),
      maps: (candidate.maps || []).map(m => m.id),
      progression: (candidate.progression || []).map(p => p.id)
    });
    if (candidate.manifest.checksum && candidate.manifest.checksum !== expectedChecksum) {
      return { ok: false, error: 'Dataset checksum verification failed; keeping existing verified dataset.', preserved: current };
    }
    return { ok: true, dataset: candidate };
  }

  return {
    DATASET_MANIFEST,
    BIOMES,
    MAPS_CATALOG,
    TREE_DEFINITIONS,
    ATLAS_MASTERS,
    PROGRESSION_MILESTONES,
    ENCOUNTER_CATALOG,
    UNLOCK_LABELS,
    TABLET_IMPLICIT_RULES,
    VERIFIED_TABLET_MOD_POOL,
    FARM_FOCUS_PROFILES,
    computeChecksum,
    buildFullDataset,
    validateDatasetCandidate
  };
});
