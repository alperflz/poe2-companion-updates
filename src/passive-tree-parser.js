(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./passive-tree-engine'));
  } else {
    root.PoePassiveTreeParser = factory(root.PoePassiveTreeEngine);
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Engine) {
  'use strict';

  function decodeXmlAttr(v) {
    return String(v || '')
      .replace(/&apos;/g, "'")
      .replace(/&#39;/g, "'")
      .replace(/&quot;/g, '"')
      .replace(/&amp;/g, '&');
  }

  function escapeXmlAttr(v) {
    return String(v || '')
      .replace(/&/g, '&amp;')
      .replace(/"/g, '&quot;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function normalizeSlugNodeId(raw) {
    return String(raw || '').trim().replace(/^node-/, '');
  }

  function decodeTreeUrlBytes(url) {
    const clean = String(url || '').trim();
    const tail = clean.split('/').pop()?.split('?')[0] || '';
    if (!tail || tail.length < 8) return null;
    const b64 = tail.replace(/-/g, '+').replace(/_/g, '/');
    let bytes;
    if (typeof Buffer !== 'undefined') {
      bytes = Uint8Array.from(Buffer.from(b64, 'base64'));
    } else {
      const bin = atob(b64);
      bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    }
    if (bytes.length < 7) return null;
    const ver = (bytes[0] << 24) | (bytes[1] << 16) | (bytes[2] << 8) | bytes[3];
    if (ver < 4 || ver > 6) return null;
    const classId = bytes[4];
    const ascByte = bytes[5];
    const ascId = ascByte & 3;
    const nodeLen = ver >= 5 ? bytes[6] : Math.floor((bytes.length - 6) / 2);
    const start = ver >= 5 ? 7 : 6;
    const nodeIds = [];
    for (let i = 0; i < nodeLen && start + i * 2 + 1 < bytes.length; i++) {
      const nid = (bytes[start + i * 2] << 8) | bytes[start + i * 2 + 1];
      nodeIds.push(String(nid));
    }
    return { ver, classId, ascId, nodeIds };
  }

  function encodeTreeUrl(specState, tree) {
    const clsRec = tree.classByName.get(String(specState.characterClass || '').toLowerCase());
    const classId = clsRec?.integerId ?? 0;
    const ascIdx = clsRec?.ascendancies?.findIndex(a => a.name.toLowerCase() === String(specState.ascendancy || '').toLowerCase()) ?? -1;
    const ascId = ascIdx >= 0 ? ascIdx + 1 : 0;

    const ids = Object.keys(specState.allocated || {})
      .filter(id => {
        const n = tree.nodes.get(id);
        const num = Number(id);
        return n && n.type !== 'classStart' && n.type !== 'ascStart' && Number.isFinite(num) && num < 65536;
      })
      .map(Number)
      .sort((a, b) => a - b)
      .slice(0, 255);

    const out = [0, 0, 0, 6, classId & 0xff, ascId & 0x03, ids.length & 0xff];
    for (const id of ids) {
      out.push((id >> 8) & 0xff, id & 0xff);
    }
    // 0 cluster, 0 mastery
    out.push(0, 0);
    const bytes = new Uint8Array(out);
    let b64;
    if (typeof Buffer !== 'undefined') {
      b64 = Buffer.from(bytes).toString('base64');
    } else {
      let s = '';
      for (const b of bytes) s += String.fromCharCode(b);
      b64 = btoa(s);
    }
    return `https://www.pathofexile.com/passive-skill-tree/${b64.replace(/\+/g, '-').replace(/\//g, '_')}`;
  }

  function resolvePobClassAndAsc(attrs, tree, fallbackClass, fallbackAsc) {
    let className = '';
    let ascendancy = '';

    if (attrs.classInternalId) {
      const cls = tree.classByIntegerId.get(Number(attrs.classInternalId));
      if (cls) className = cls.name;
    }
    if (!className && attrs.classId !== undefined) {
      const cls = tree.classes[Number(attrs.classId)] || tree.classByIntegerId.get(Number(attrs.classId));
      if (cls) className = cls.name;
    }
    if (!className && fallbackClass) {
      const cls = tree.classByName.get(String(fallbackClass).trim().toLowerCase());
      if (cls) className = cls.name;
    }

    if (attrs.ascendancyInternalId) {
      const asc = tree.ascByInternalId.get(attrs.ascendancyInternalId);
      if (asc) {
        ascendancy = asc.name;
        if (!className) className = asc.className;
      }
    }
    if (!ascendancy && attrs.ascendClassId !== undefined && Number(attrs.ascendClassId) > 0 && className) {
      const cls = tree.classByName.get(className.toLowerCase());
      const a = cls?.ascendancies?.[Number(attrs.ascendClassId) - 1];
      if (a) ascendancy = a.name;
    }
    if (!ascendancy && fallbackAsc) {
      const asc = tree.ascByName.get(String(fallbackAsc).trim().toLowerCase());
      if (asc && (!className || asc.className.toLowerCase() === className.toLowerCase())) {
        ascendancy = asc.name;
      }
    }
    return { className, ascendancy };
  }

  function parseXmlAttrs(attrStr) {
    const out = {};
    for (const m of String(attrStr || '').matchAll(/(\w+)="([^"]*)"/g)) {
      out[m[1]] = decodeXmlAttr(m[2]);
    }
    return out;
  }

  function parsePobPassiveSpecs(xml, tree, options = {}) {
    const treeMatch = String(xml || '').match(/<Tree\b([^>]*)>([\s\S]*?)<\/Tree>/i);
    const treeAttrs = treeMatch ? parseXmlAttrs(treeMatch[1]) : {};
    const treeBody = treeMatch ? treeMatch[2] : String(xml || '');
    const specMatches = [...treeBody.matchAll(/<Spec\b([^>]*?)(?:\s*\/>|>([\s\S]*?)<\/Spec>)/gi)];

    if (!specMatches.length) {
      return { activeSpecId: '1', specs: [] };
    }

    const activeIdxRaw = Number(treeAttrs.activeSpec || 1);
    const specs = specMatches.map((m, idx) => {
      const attrs = parseXmlAttrs(m[1]);
      const body = m[2] || '';
      const treeVersion = attrs.treeVersion || tree.meta?.treeVersion || '1_0';
      const url = body.match(/<URL>\s*([^<\s]+)\s*<\/URL>/i)?.[1] || '';

      let nodeIds = (attrs.nodes || '').split(',').map(s => s.trim()).filter(Boolean);
      const urlDecoded = !nodeIds.length && url ? decodeTreeUrlBytes(url) : null;
      if (!nodeIds.length && urlDecoded?.nodeIds?.length) nodeIds = urlDecoded.nodeIds;

      const { className, ascendancy } = resolvePobClassAndAsc(
        attrs,
        tree,
        options.className,
        options.ascendancy
      );

      const weaponSetByNode = {};
      for (const wsMatch of body.matchAll(/<WeaponSet([123])\b([^>]*?)\s*\/?>/gi)) {
        const wsNum = Number(wsMatch[1]);
        const wsAttrs = parseXmlAttrs(wsMatch[2]);
        for (const nid of (wsAttrs.nodes || '').split(',').map(s => s.trim()).filter(Boolean)) {
          if (!weaponSetByNode[nid]) weaponSetByNode[nid] = [];
          if (!weaponSetByNode[nid].includes(wsNum)) weaponSetByNode[nid].push(wsNum);
        }
      }

      const jewelAssignments = {};
      for (const sockMatch of body.matchAll(/<Socket\b([^>]*?)\s*\/?>/gi)) {
        const sa = parseXmlAttrs(sockMatch[1]);
        if (sa.nodeId && sa.itemId && sa.itemId !== '0') {
          jewelAssignments[String(sa.nodeId)] = String(sa.itemId);
        }
      }

      const attributeOverrides = {};
      const attrOvMatch = body.match(/<AttributeOverride\b([^>]*?)(?:\s*\/>|>([\s\S]*?)<\/AttributeOverride>)/i);
      if (attrOvMatch) {
        const aa = parseXmlAttrs(attrOvMatch[1]);
        for (const nid of (aa.strNodes || '').split(',').map(s => s.trim()).filter(Boolean)) attributeOverrides[nid] = 'Strength';
        for (const nid of (aa.dexNodes || '').split(',').map(s => s.trim()).filter(Boolean)) attributeOverrides[nid] = 'Dexterity';
        for (const nid of (aa.intNodes || '').split(',').map(s => s.trim()).filter(Boolean)) attributeOverrides[nid] = 'Intelligence';
        for (const oth of (attrOvMatch[2] || '').matchAll(/<other\b([^>]*?)\s*\/?>/gi)) {
          const oa = parseXmlAttrs(oth[1]);
          if (oa.id && oa.dn) attributeOverrides[String(oa.id)] = oa.dn;
        }
      }

      const variantOverrides = {};
      for (const varMatch of body.matchAll(/<VariantOverride\b([^>]*?)\s*\/?>/gi)) {
        const va = parseXmlAttrs(varMatch[1]);
        if (va.nodeId && va.effectId !== undefined) {
          variantOverrides[String(va.nodeId)] = Number(va.effectId) || va.effectId;
        }
      }

      return Engine.createSpecState(tree, {
        id: String(idx + 1),
        title: attrs.title || (specMatches.length > 1 ? `Spec ${idx + 1}` : 'Main Passive Plan'),
        treeVersion,
        characterClass: className,
        ascendancy,
        characterLevel: options.level ? Number(options.level) : null,
        nodeIds,
        weaponSetByNode,
        jewelAssignments,
        attributeOverrides,
        variantOverrides
      });
    });

    const clampedActive = activeIdxRaw >= 1 && activeIdxRaw <= specs.length ? String(activeIdxRaw) : '1';
    return { activeSpecId: clampedActive, specs };
  }

  function parseMobalyticsPassiveSpec(pt, meta = {}, tree) {
    if (!pt || typeof pt !== 'object') return null;
    const allocated = {};
    const unresolvedNodes = [];
    const seenUnresolved = new Set();

    const addNode = (rawId, wsNum) => {
      const id = normalizeSlugNodeId(rawId);
      if (!id) return;
      if (!tree.nodes.has(id)) {
        if (!seenUnresolved.has(id)) {
          seenUnresolved.add(id);
          unresolvedNodes.push({ id, weaponSets: wsNum > 0 ? [wsNum] : [] });
        }
        return;
      }
      if (wsNum === 0) {
        allocated[id] = { weaponSets: [] };
      } else if (!allocated[id]) {
        allocated[id] = { weaponSets: [wsNum] };
      } else if (allocated[id].weaponSets.length > 0 && !allocated[id].weaponSets.includes(wsNum)) {
        allocated[id].weaponSets.push(wsNum);
        allocated[id].weaponSets.sort((a, b) => a - b);
      }
    };

    const masteryWsByNode = new Map();
    for (const m of (pt.ascendancyTree?.masteries || [])) {
      const nid = normalizeSlugNodeId(m?.nodeSlug);
      const setNum = /^set(\d)$/i.test(m?.setId || '') ? Number(m.setId.replace(/\D/g, '')) : 0;
      if (nid && setNum >= 1 && setNum <= 3) {
        if (!masteryWsByNode.has(nid)) masteryWsByNode.set(nid, []);
        const arr = masteryWsByNode.get(nid);
        if (!arr.includes(setNum)) arr.push(setNum);
      }
    }

    for (const slug of (pt.mainTree?.selectedSlugs || [])) addNode(slug, 0);
    for (const slug of (pt.ascendancyTree?.selectedSlugs || [])) {
      const nid = normalizeSlugNodeId(slug);
      // Weapon Mastery nodes live exclusively in set1/set2/set3 via masteries — never overwrite with Shared []
      if (nid && (masteryWsByNode.has(nid) || tree.nodes.get(nid)?.isOnlyWeaponSet)) continue;
      addNode(slug, 0);
    }
    for (const slug of (pt.set1Tree?.selectedSlugs || [])) addNode(slug, 1);
    for (const slug of (pt.set2Tree?.selectedSlugs || [])) addNode(slug, 2);
    for (const slug of (pt.set3Tree?.selectedSlugs || [])) addNode(slug, 3);
    for (const [nid, setNums] of masteryWsByNode.entries()) {
      for (const setNum of setNums) addNode(nid, setNum);
    }

    const attrMap = { str: 'Strength', dex: 'Dexterity', int: 'Intelligence' };
    const attributeOverrides = {};
    for (const a of (pt.attributeNodes || [])) {
      const nid = normalizeSlugNodeId(a?.nodeSlug);
      const label = attrMap[String(a?.attribute || '').toLowerCase()];
      if (nid && label) attributeOverrides[nid] = label;
    }

    const variantOverrides = {};
    for (const c of (pt.choiceNodes || [])) {
      const nid = normalizeSlugNodeId(c?.nodeSlug);
      if (nid && c?.effectId !== undefined) variantOverrides[nid] = c.effectId;
    }

    const jewelAssignments = {};
    for (const j of (pt.jewels || [])) {
      const nid = normalizeSlugNodeId(j?.nodeSlug);
      if (nid && j?.jewelSlug) jewelAssignments[nid] = j.jewelSlug;
    }

    return Engine.createSpecState(tree, {
      id: String(meta.id || '1'),
      title: String(meta.title || 'Mobalytics Passive'),
      treeVersion: tree.meta?.treeVersion || '1_0',
      characterClass: meta.className || '',
      ascendancy: meta.ascendancy || '',
      allocated,
      attributeOverrides,
      variantOverrides,
      jewelAssignments,
      unresolvedNodes
    });
  }

  function parsePoe2BuildJsonPassives(passivesArr, meta = {}, tree) {
    const nodeIds = (Array.isArray(passivesArr) ? passivesArr : []).map(n => String(n)).filter(Boolean);
    return Engine.createSpecState(tree, {
      id: String(meta.id || '1'),
      title: String(meta.title || 'Imported .build Tree'),
      treeVersion: tree.meta?.treeVersion || '1_0',
      characterClass: meta.className || '',
      ascendancy: meta.ascendancy || '',
      nodeIds
    });
  }

  function serializeSpecToPobXml(specState, tree) {
    const clsRec = tree.classByName.get(String(specState.characterClass || '').toLowerCase());
    const ascIdx = clsRec?.ascendancies?.findIndex(a => a.name.toLowerCase() === String(specState.ascendancy || '').toLowerCase()) ?? -1;
    const ascRec = ascIdx >= 0 ? clsRec.ascendancies[ascIdx] : null;
    const classInternalId = clsRec?.integerId ?? 0;
    const ascInternalId = ascRec?.internalId || '';
    const ascClassId = ascIdx >= 0 ? ascIdx + 1 : 0;

    const allIds = [];
    const wsBuckets = { 1: [], 2: [], 3: [] };
    for (const id of Object.keys(specState.allocated || {}).sort((a, b) => Number(a) - Number(b))) {
      allIds.push(id);
      for (const w of (specState.allocated[id]?.weaponSets || [])) {
        if (wsBuckets[w]) wsBuckets[w].push(id);
      }
    }
    for (const u of (specState.unresolvedNodes || [])) {
      if (!allIds.includes(String(u.id))) allIds.push(String(u.id));
    }

    const strNodes = [];
    const dexNodes = [];
    const intNodes = [];
    const otherAttrs = [];
    for (const [id, name] of Object.entries(specState.attributeOverrides || {})) {
      if (!specState.allocated[id]) continue;
      if (name === 'Strength') strNodes.push(id);
      else if (name === 'Dexterity') dexNodes.push(id);
      else if (name === 'Intelligence') intNodes.push(id);
      else otherAttrs.push({ id, dn: name });
    }

    const lines = [];
    lines.push(
      `  <Spec title="${escapeXmlAttr(specState.title || 'Plan')}" treeVersion="${escapeXmlAttr(specState.treeVersion || tree.meta?.treeVersion || '1_0')}" classId="${classInternalId}" ascendClassId="${ascClassId}" classInternalId="${classInternalId}" ascendancyInternalId="${escapeXmlAttr(ascInternalId)}" nodes="${allIds.join(',')}">`
    );
    lines.push(`    <URL>${escapeXmlAttr(encodeTreeUrl(specState, tree))}</URL>`);
    for (const w of [1, 2, 3]) {
      if (wsBuckets[w].length) lines.push(`    <WeaponSet${w} nodes="${wsBuckets[w].join(',')}"/>`);
    }
    const sockets = Object.entries(specState.jewelAssignments || {});
    if (sockets.length) {
      lines.push('    <Sockets>');
      for (const [nodeId, itemId] of sockets) {
        lines.push(`      <Socket nodeId="${escapeXmlAttr(nodeId)}" itemId="${escapeXmlAttr(itemId)}"/>`);
      }
      lines.push('    </Sockets>');
    }
    const variants = Object.entries(specState.variantOverrides || {}).filter(([id]) => Boolean(specState.allocated[id]));
    if (strNodes.length || dexNodes.length || intNodes.length || otherAttrs.length || variants.length) {
      lines.push('    <Overrides>');
      if (strNodes.length || dexNodes.length || intNodes.length || otherAttrs.length) {
        const attrAttrs = [
          strNodes.length ? `strNodes="${strNodes.join(',')}"` : '',
          dexNodes.length ? `dexNodes="${dexNodes.join(',')}"` : '',
          intNodes.length ? `intNodes="${intNodes.join(',')}"` : ''
        ].filter(Boolean).join(' ');
        if (otherAttrs.length) {
          lines.push(`      <AttributeOverride ${attrAttrs}>`);
          for (const o of otherAttrs) lines.push(`        <other id="${escapeXmlAttr(o.id)}" dn="${escapeXmlAttr(o.dn)}"/>`);
          lines.push('      </AttributeOverride>');
        } else {
          lines.push(`      <AttributeOverride ${attrAttrs}/>`);
        }
      }
      for (const [nodeId, effectId] of variants) {
        lines.push(`      <VariantOverride nodeId="${escapeXmlAttr(nodeId)}" effectId="${escapeXmlAttr(effectId)}"/>`);
      }
      lines.push('    </Overrides>');
    }
    lines.push('  </Spec>');
    return lines.join('\n');
  }

  function extractItemGrantedPassives(itemsWithSetContext, tree) {
    const granted = {};
    if (!tree?.nodes) return granted;
    const byName = new Map();
    for (const node of tree.nodes.values()) {
      if (node.name && (node.isNotable || node.isKeystone)) {
        const k = node.name.toLowerCase();
        if (!byName.has(k)) byName.set(k, node.id);
      }
    }

    for (const entry of (Array.isArray(itemsWithSetContext) ? itemsWithSetContext : [])) {
      const it = entry?.item || entry;
      if (!it) continue;
      const ws = Array.isArray(entry?.weaponSets) ? entry.weaponSets : [];
      const lines = [
        ...(it.modifiers?.enchant || []),
        ...(it.modifiers?.implicit || []),
        ...(it.modifiers?.explicit || []),
        ...(it.modifiers?.corrupted || []),
        ...(it.mods || [])
      ];
      for (const line of lines) {
        const m = String(line || '').match(/\bAllocates\s+([A-Za-z0-9' -]{3,60})$/i);
        if (!m) continue;
        const targetName = m[1].trim().toLowerCase();
        const nodeId = byName.get(targetName);
        if (!nodeId) continue;
        if (!granted[nodeId]) {
          granted[nodeId] = {
            nodeId,
            sourceItemId: it.id || '',
            sourceItemName: it.name || it.baseType || 'Item',
            weaponSets: [...ws]
          };
        } else if (ws.length === 0 || granted[nodeId].weaponSets.length === 0) {
          granted[nodeId].weaponSets = [];
        } else {
          granted[nodeId].weaponSets = [...new Set([...granted[nodeId].weaponSets, ...ws])].sort((a, b) => a - b);
        }
      }
    }
    return granted;
  }

  return {
    decodeTreeUrlBytes,
    encodeTreeUrl,
    parsePobPassiveSpecs,
    parseMobalyticsPassiveSpec,
    parsePoe2BuildJsonPassives,
    serializeSpecToPobXml,
    extractItemGrantedPassives
  };
});
