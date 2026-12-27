(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PoePassiveTreeRenderer = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const SET_COLORS = {
    0: '#e4c188', // Shared (Warm Gold)
    1: '#63a4e6', // Weapon Set I (Muted Blue)
    2: '#db7c5e', // Weapon Set II (Muted Copper)
    3: '#52b89a'  // Weapon Set III (Muted Teal)
  };

  function getNodeBaseRadius(node) {
    if (node.type === 'classStart') return 72;
    if (node.type === 'ascStart') return 58;
    if (node.isKeystone) return 56;
    if (node.isJewelSocket) return 44;
    if (node.isNotable || node.isMultipleChoice || node.isMultipleChoiceVariant) return 42;
    if (node.isAnointOnly) return 38;
    return 25;
  }

  function createPassiveTreeCanvas(canvas, options = {}) {
    const ctx = canvas.getContext('2d', { alpha: false });
    let tree = options.tree || null;
    let state = options.state || null;
    let viewScope = 'main'; // 'main' | 'ascendancy'
    let viewMode = 0; // 0: Shared, 1/2/3: Weapon Set
    let hoveredId = null;
    let selectedId = null;
    let previewPathIds = [];
    let searchMatches = new Set();
    let reachableSet = new Set();
    let showMinimap = true;
    let compareSet = null; // { added: Set, removed: Set }
    let jewelsById = new Map();
    let itemIconUrlMap = {};

    // Per-view camera persistence so toggling Passive <-> Ascendancy preserves user zoom/pan
    const cameraByView = { main: null, ascendancy: null };
    let camX = 0;
    let camY = 0;
    let scale = 0.045;
    const minScale = 0.016;
    const maxScale = 0.45;

    // Asset cache: rawIconPath -> HTMLImageElement ('loading' | loaded)
    const iconUrlMap = new Map();
    const imgCache = new Map();
    const queuedIconFetch = new Set();
    let iconFetchTimer = null;

    // Offscreen minimap silhouette cache & center-medallion Ascendancy projection cache
    let minimapBgCanvas = null;
    let minimapBgKey = '';
    let ascProjKey = '';
    let ascProjVal = null;

    let dragging = false;
    let dragStartX = 0;
    let dragStartY = 0;
    let dragCamX = 0;
    let dragCamY = 0;
    let pointerMoved = false;
    let minimapRect = null;
    let minimapDragging = false;
    let rafPending = false;
    let lastRenderMs = 0;
    let lastVisibleNodes = 0;
    let lastTreeRef = null;
    let lastStateId = '';
    let lastStateAsc = '';

    function saveCurrentCamera() {
      cameraByView[viewScope] = { camX, camY, scale };
    }

    function getCenterAscProjection() {
      if (!tree || !state?.ascendancy) return null;
      const key = `${tree.meta?.treeVersion || '1_0'}:${state.ascendancy}`;
      if (ascProjKey === key) return ascProjVal;
      ascProjKey = key;
      const box = tree.ascendancyGroups.get(state.ascendancy);
      if (!box) {
        ascProjVal = null;
        return null;
      }
      const cx = (box.minX + box.maxX) / 2;
      const cy = (box.minY + box.maxY) / 2;
      let maxR = 1;
      for (const n of tree.nodes.values()) {
        if (n.ascendancyName === state.ascendancy && n.type !== 'onlyImage') {
          const d = Math.hypot(n.x - cx, n.y - cy);
          if (d > maxR) maxR = d;
        }
      }
      const projScale = Math.min(0.68, 950 / maxR);
      ascProjVal = {
        ascName: state.ascendancy,
        cx,
        cy,
        scale: projScale,
        nodeScale: Math.max(0.76, projScale),
        medallionRadius: 1140
      };
      return ascProjVal;
    }

    function getNodePos(node) {
      if (!node) return { x: 0, y: 0, isCenterAsc: false, nodeScale: 1 };
      if (viewScope === 'main' && node.ascendancyName && node.ascendancyName === state?.ascendancy) {
        const proj = getCenterAscProjection();
        if (proj) {
          return {
            x: (node.x - proj.cx) * proj.scale,
            y: (node.y - proj.cy) * proj.scale,
            isCenterAsc: true,
            nodeScale: proj.nodeScale
          };
        }
      }
      return { x: node.x, y: node.y, isCenterAsc: false, nodeScale: 1 };
    }

    function getActiveBounds() {
      if (!tree) return { minX: -13000, maxX: 13000, minY: -13000, maxY: 13000 };
      if (viewScope === 'ascendancy') {
        const ascBox = state?.ascendancy ? tree.ascendancyGroups.get(state.ascendancy) : null;
        if (ascBox) {
          return {
            minX: ascBox.minX - 650,
            maxX: ascBox.maxX + 650,
            minY: ascBox.minY - 650,
            maxY: ascBox.maxY + 650
          };
        }
        return { minX: -1500, maxX: 1500, minY: -1500, maxY: 1500 };
      }
      return tree.mainBounds || tree.bounds;
    }

    function isNodeInScope(node) {
      if (!node || node.type === 'onlyImage') return false;
      if (viewScope === 'ascendancy') {
        return Boolean(state?.ascendancy && node.ascendancyName === state.ascendancy);
      }
      return !node.ascendancyName || Boolean(state?.ascendancy && node.ascendancyName === state.ascendancy);
    }

    function isEdgeInScope(edge) {
      if (viewScope === 'ascendancy') {
        return Boolean(state?.ascendancy && edge.ascendancyName === state.ascendancy);
      }
      return !edge.ascendancyName || Boolean(state?.ascendancy && edge.ascendancyName === state.ascendancy);
    }

    function getCanvasSize() {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(300, Math.round(rect.width || canvas.clientWidth || 800));
      const h = Math.max(240, Math.round(rect.height || canvas.clientHeight || 500));
      if (canvas.width !== w * dpr || canvas.height !== h * dpr) {
        canvas.width = w * dpr;
        canvas.height = h * dpr;
      }
      return { w, h, dpr };
    }

    function screenToWorld(sx, sy) {
      const rect = canvas.getBoundingClientRect();
      const lx = sx - rect.left;
      const ly = sy - rect.top;
      const w = rect.width || canvas.clientWidth || 800;
      const h = rect.height || canvas.clientHeight || 500;
      return {
        x: camX + (lx - w / 2) / scale,
        y: camY + (ly - h / 2) / scale,
        lx,
        ly
      };
    }

    function getNodeActiveSets(id) {
      return state?.allocated?.[id]?.weaponSets || null;
    }

    function primaryColorForSets(ws) {
      if (!ws || ws.length === 0) return SET_COLORS[0];
      if (viewMode > 0 && ws.includes(viewMode)) return SET_COLORS[viewMode];
      return SET_COLORS[ws[0]] || SET_COLORS[0];
    }

    function traceNodePath(px, py, node, r) {
      ctx.beginPath();
      if (node.isKeystone) {
        ctx.moveTo(px, py - r * 1.08);
        ctx.lineTo(px + r * 0.82, py - r * 0.44);
        ctx.lineTo(px + r * 1.08, py);
        ctx.lineTo(px + r * 0.44, py + r * 0.82);
        ctx.lineTo(px, py + r * 1.08);
        ctx.lineTo(px - r * 0.82, py + r * 0.44);
        ctx.lineTo(px - r * 1.08, py);
        ctx.lineTo(px - r * 0.44, py - r * 0.82);
        ctx.closePath();
      } else if (node.isJewelSocket) {
        ctx.moveTo(px, py - r);
        ctx.lineTo(px + r, py);
        ctx.lineTo(px, py + r);
        ctx.lineTo(px - r, py);
        ctx.closePath();
      } else if (node.isNotable || node.isMultipleChoice || node.isMultipleChoiceVariant) {
        for (let i = 0; i < 8; i++) {
          const a = (i * Math.PI) / 4 + Math.PI / 8;
          const x = px + Math.cos(a) * r;
          const y = py + Math.sin(a) * r;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
      } else if (node.type === 'classStart' || node.type === 'ascStart') {
        for (let i = 0; i < 6; i++) {
          const a = (i * Math.PI) / 3 - Math.PI / 6;
          const x = px + Math.cos(a) * r;
          const y = py + Math.sin(a) * r;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
      } else {
        ctx.arc(px, py, r, 0, Math.PI * 2);
      }
    }

    function getNodeEffectiveIconPath(node) {
      if (!node) return '';
      let iconPath = node.icon || '';
      if (node.isAttribute && state?.attributeOverrides?.[node.id]) {
        const chosen = (node.options || []).find(o => o.name === state.attributeOverrides[node.id]);
        if (chosen?.icon) iconPath = chosen.icon;
      } else if (node.isMultipleChoiceVariant && state?.variantOverrides?.[node.id] !== undefined) {
        const chosen = (node.options || []).find(o => String(o.effectId) === String(state.variantOverrides[node.id]));
        if (chosen?.icon) iconPath = chosen.icon;
      }
      return iconPath;
    }

    function getNodeIconImage(node) {
      if (!node) return null;
      if (node.isJewelSocket && state?.jewelAssignments?.[node.id]) {
        const jKey = String(state.jewelAssignments[node.id]);
        const jObj = jewelsById.get(jKey);
        const jUrl = jObj && (itemIconUrlMap[(jObj.name || '').toLowerCase()] || itemIconUrlMap[(jObj.baseType || '').toLowerCase()]);
        if (jUrl) {
          let img = imgCache.get(jUrl);
          if (!img) {
            img = new Image();
            img.onload = () => requestRender();
            imgCache.set(jUrl, img);
            img.src = jUrl;
          }
          if (img.complete && img.naturalWidth > 0) return img;
        }
      }
      const iconPath = getNodeEffectiveIconPath(node);
      if (!iconPath) return null;
      const url = iconUrlMap.get(iconPath);
      if (!url) return null;
      let img = imgCache.get(url);
      if (!img) {
        img = new Image();
        img.onload = () => requestRender();
        imgCache.set(url, img);
        img.src = url;
      }
      return (img.complete && img.naturalWidth > 0) ? img : null;
    }

    function queueIconResolution(iconPaths, immediate = false) {
      if (!options.onNeedIcons || !iconPaths.length) return;
      let added = false;
      for (const p of iconPaths) {
        if (p && !iconUrlMap.has(p) && !queuedIconFetch.has(p)) {
          queuedIconFetch.add(p);
          added = true;
        }
      }
      if (!added) return;
      if (immediate) {
        clearTimeout(iconFetchTimer);
        const batch = [...queuedIconFetch].filter(p => !iconUrlMap.has(p)).slice(0, 500);
        batch.forEach(p => queuedIconFetch.delete(p));
        if (batch.length) options.onNeedIcons(batch);
        return;
      }
      clearTimeout(iconFetchTimer);
      iconFetchTimer = setTimeout(() => {
        const batch = [...queuedIconFetch].filter(p => !iconUrlMap.has(p)).slice(0, 180);
        batch.forEach(p => queuedIconFetch.delete(p));
        if (batch.length) options.onNeedIcons(batch);
      }, 24);
    }

    function preloadPriorityIcons() {
      if (!tree || !options.onNeedIcons) return;
      const tier1 = [];
      const tier2 = [];
      const activeAsc = state?.ascendancy || '';
      const allocMap = state?.allocated || {};
      for (const id of Object.keys(allocMap)) {
        const n = tree.nodes.get(id);
        const p = getNodeEffectiveIconPath(n);
        if (p) tier1.push(p);
      }
      for (const node of tree.nodes.values()) {
        if (node.type === 'onlyImage') continue;
        const p = getNodeEffectiveIconPath(node);
        if (!p) continue;
        if (activeAsc && node.ascendancyName === activeAsc) {
          tier1.push(p);
        } else if (node.isKeystone || node.isNotable || node.isJewelSocket || node.type === 'classStart') {
          tier2.push(p);
        }
      }
      const combined = [...new Set([...tier1, ...tier2])].slice(0, 550);
      if (combined.length) queueIconResolution(combined, true);
    }

    function drawEdgeSegment(edge, strokeStyle, lineWidth, dashed) {
      const a = tree.nodes.get(edge.from);
      const b = tree.nodes.get(edge.to);
      if (!a || !b) return;
      const pa = getNodePos(a);
      const pb = getNodePos(b);
      ctx.save();
      ctx.beginPath();
      ctx.strokeStyle = strokeStyle;
      ctx.lineWidth = lineWidth;
      if (dashed) ctx.setLineDash([28, 20]);
      if (edge.isCurved && edge.radius > 0 && scale >= 0.022) {
        let ecx = edge.cx;
        let ecy = edge.cy;
        let er = edge.radius;
        if (pa.isCenterAsc && pb.isCenterAsc) {
          const proj = getCenterAscProjection();
          if (proj) {
            ecx = (edge.cx - proj.cx) * proj.scale;
            ecy = (edge.cy - proj.cy) * proj.scale;
            er = edge.radius * proj.scale;
          }
        }
        const angA = Math.atan2(pa.y - ecy, pa.x - ecx);
        const angB = Math.atan2(pb.y - ecy, pb.x - ecx);
        let diff = angB - angA;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        ctx.arc(ecx, ecy, er, angA, angB, diff < 0);
      } else {
        ctx.moveTo(pa.x, pa.y);
        ctx.lineTo(pb.x, pb.y);
      }
      ctx.stroke();
      ctx.restore();
    }

    function getMinimapSilhouette(mw, mh) {
      if (!tree) return null;
      const ascKey = state?.ascendancy || 'none';
      const key = `${viewScope}:${ascKey}:${mw}x${mh}`;
      if (minimapBgCanvas && minimapBgKey === key) return minimapBgCanvas;
      const off = document.createElement('canvas');
      off.width = mw;
      off.height = mh;
      const mctx = off.getContext('2d');
      const b = getActiveBounds();
      const tw = Math.max(1, b.maxX - b.minX);
      const th = Math.max(1, b.maxY - b.minY);
      const mScale = Math.min((mw - 10) / tw, (mh - 10) / th);
      const ox = mw / 2 - ((b.minX + b.maxX) / 2) * mScale;
      const oy = mh / 2 - ((b.minY + b.maxY) / 2) * mScale;

      if (viewScope === 'main' && state?.ascendancy) {
        mctx.beginPath();
        mctx.strokeStyle = 'rgba(228, 193, 136, 0.35)';
        mctx.lineWidth = 0.9;
        mctx.arc(ox, oy, 1140 * mScale, 0, Math.PI * 2);
        mctx.stroke();
      }

      mctx.strokeStyle = 'rgba(130, 145, 175, 0.22)';
      mctx.lineWidth = 0.8;
      mctx.beginPath();
      for (const edge of tree.edges) {
        if (!isEdgeInScope(edge)) continue;
        const a = tree.nodes.get(edge.from);
        const nb = tree.nodes.get(edge.to);
        if (!a || !nb) continue;
        const pa = getNodePos(a);
        const pb = getNodePos(nb);
        mctx.moveTo(ox + pa.x * mScale, oy + pa.y * mScale);
        mctx.lineTo(ox + pb.x * mScale, oy + pb.y * mScale);
      }
      mctx.stroke();

      mctx.fillStyle = 'rgba(140, 155, 185, 0.35)';
      for (const node of tree.nodes.values()) {
        if (!isNodeInScope(node)) continue;
        if (!node.isNotable && !node.isKeystone && !node.isJewelSocket) continue;
        const p = getNodePos(node);
        mctx.fillRect(ox + p.x * mScale - 0.8, oy + p.y * mScale - 0.8, 1.6, 1.6);
      }

      minimapBgCanvas = off;
      minimapBgKey = key;
      return off;
    }

    function renderFrame() {
      rafPending = false;
      const t0 = performance.now();
      const { w, h, dpr } = getCanvasSize();
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = '#0c0f15';
      ctx.fillRect(0, 0, w, h);

      if (!tree) {
        ctx.fillStyle = '#9ea6b6';
        ctx.font = '13px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('Loading Passive Tree data…', w / 2, h / 2);
        ctx.restore();
        return;
      }

      if (viewScope === 'ascendancy' && !state?.ascendancy) {
        ctx.fillStyle = '#9ea6b6';
        ctx.font = '13px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('Select an Ascendancy above to view its Ascendancy tree.', w / 2, h / 2);
        ctx.restore();
        return;
      }

      const halfW = w / (2 * scale) + 180;
      const halfH = h / (2 * scale) + 180;
      const minVX = camX - halfW;
      const maxVX = camX + halfW;
      const minVY = camY - halfH;
      const maxVY = camY + halfH;

      ctx.translate(w / 2, h / 2);
      ctx.scale(scale, scale);
      ctx.translate(-camX, -camY);

      const previewSet = new Set(previewPathIds);
      const previewPairs = new Set();
      if (previewPathIds.length) {
        for (let i = 0; i < previewPathIds.length - 1; i++) {
          const x = previewPathIds[i];
          const y = previewPathIds[i + 1];
          previewPairs.add(x < y ? `${x}:${y}` : `${y}:${x}`);
        }
      }

      // Draw Ascendancy hub medallion backdrop (either center medallion in main view or standalone in ascendancy view)
      if (viewScope === 'main') {
        const proj = getCenterAscProjection();
        const mr = proj ? proj.medallionRadius : 1140;
        const grad = ctx.createRadialGradient(0, 0, 80, 0, 0, mr);
        grad.addColorStop(0, 'rgba(30, 26, 22, 0.55)');
        grad.addColorStop(0.82, 'rgba(15, 19, 28, 0.85)');
        grad.addColorStop(1, 'rgba(11, 14, 21, 0.94)');
        ctx.beginPath();
        ctx.arc(0, 0, mr, 0, Math.PI * 2);
        ctx.fillStyle = grad;
        ctx.fill();
        ctx.strokeStyle = state?.ascendancy ? 'rgba(228,193,136,0.34)' : 'rgba(120,135,160,0.22)';
        ctx.lineWidth = Math.max(7, 1.5 / scale);
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(0, 0, mr - 55, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(228,193,136,0.12)';
        ctx.lineWidth = Math.max(4, 0.9 / scale);
        ctx.stroke();

        if (state?.ascendancy && proj) {
          // Subtle dashed tether from Character Class start to Ascendancy start inside the central medallion
          const cls = state.characterClass ? tree.classByName.get(state.characterClass.toLowerCase()) : null;
          const ascMeta = tree.ascByName.get(state.ascendancy.toLowerCase());
          const cStart = cls?.startNodeId ? tree.nodes.get(cls.startNodeId) : null;
          const aStart = ascMeta?.startNodeId ? tree.nodes.get(ascMeta.startNodeId) : null;
          if (cStart && aStart) {
            const pc = getNodePos(cStart);
            const pa = getNodePos(aStart);
            ctx.save();
            ctx.beginPath();
            ctx.setLineDash([28, 22]);
            ctx.strokeStyle = 'rgba(228,193,136,0.32)';
            ctx.lineWidth = Math.max(7, 1.4 / scale);
            ctx.moveTo(pc.x, pc.y);
            ctx.lineTo(pa.x, pa.y);
            ctx.stroke();
            ctx.restore();
          }
          if (scale >= 0.032) {
            const titlePx = Math.max(36, Math.round(12 / scale));
            ctx.save();
            ctx.font = `700 ${titlePx}px "Segoe UI", sans-serif`;
            ctx.fillStyle = 'rgba(228,193,136,0.38)';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(state.ascendancy.toUpperCase(), 0, -mr + Math.max(85, 22 / scale));
            ctx.restore();
          }
        } else if (scale >= 0.025) {
          const hintPx = Math.max(34, Math.round(11 / scale));
          ctx.save();
          ctx.font = `600 ${hintPx}px "Segoe UI", sans-serif`;
          ctx.fillStyle = 'rgba(158,166,182,0.45)';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('No Ascendancy Selected', 0, 0);
          ctx.restore();
        }
      } else if (viewScope === 'ascendancy' && state?.ascendancy) {
        const box = tree.ascendancyGroups.get(state.ascendancy);
        if (box) {
          const cx = (box.minX + box.maxX) / 2;
          const cy = (box.minY + box.maxY) / 2;
          const rad = Math.max(box.maxX - box.minX, box.maxY - box.minY) * 0.58 + 160;
          ctx.beginPath();
          ctx.arc(cx, cy, rad, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(228,193,136,0.035)';
          ctx.fill();
          ctx.strokeStyle = 'rgba(228,193,136,0.28)';
          ctx.lineWidth = Math.max(6, 1.5 / scale);
          ctx.stroke();
        }
      }

      // Draw Edges (unallocated -> available -> allocated -> preview)
      const availEdges = [];
      const activeEdges = [];
      const previewEdges = [];
      const baseLineW = Math.max(6, 1.15 / scale);
      const activeLineW = Math.max(11, 2.35 / scale);

      for (const edge of tree.edges) {
        if (!isEdgeInScope(edge)) continue;
        const na = tree.nodes.get(edge.from);
        const nb = tree.nodes.get(edge.to);
        if (!na || !nb) continue;
        const pa = getNodePos(na);
        const pb = getNodePos(nb);
        if ((pa.x < minVX && pb.x < minVX) || (pa.x > maxVX && pb.x > maxVX) || (pa.y < minVY && pb.y < minVY) || (pa.y > maxVY && pb.y > maxVY)) {
          continue;
        }
        const pairKey = `${edge.a}:${edge.b}`;
        const wsA = getNodeActiveSets(edge.from);
        const wsB = getNodeActiveSets(edge.to);
        if (previewPairs.has(pairKey)) {
          previewEdges.push(edge);
        } else if (wsA && wsB) {
          const edgeColor = (wsA.length === 0 && wsB.length === 0)
            ? SET_COLORS[0]
            : primaryColorForSets(wsA.length ? wsA : wsB);
          activeEdges.push({ edge, edgeColor });
        } else if ((wsA || wsB) && scale >= 0.04) {
          availEdges.push(edge);
        } else {
          drawEdgeSegment(edge, '#262e3e', baseLineW, false);
        }
      }

      for (const edge of availEdges) {
        drawEdgeSegment(edge, '#49566e', baseLineW * 1.15, false);
      }
      for (const { edge, edgeColor } of activeEdges) {
        drawEdgeSegment(edge, edgeColor, activeLineW, false);
      }
      for (const edge of previewEdges) {
        drawEdgeSegment(edge, '#f3d9a4', activeLineW * 1.2, true);
      }

      // Draw Nodes (collect visible -> sort allocated on top so stacked choice nodes never hide active picks)
      const visibleNodes = [];
      for (const node of tree.nodes.values()) {
        if (!isNodeInScope(node)) continue;
        const pos = getNodePos(node);
        if (pos.x < minVX || pos.x > maxVX || pos.y < minVY || pos.y > maxVY) continue;
        const zPrio = (node.id === selectedId ? 4 : node.id === hoveredId ? 3 : state?.allocated?.[node.id] ? 2 : 0);
        visibleNodes.push({ node, pos, zPrio });
      }
      visibleNodes.sort((a, b) => a.zPrio - b.zPrio);

      const visibleCount = visibleNodes.length;
      const strokeStd = Math.max(5.5, 1.4 / scale);
      const pendingLabels = [];
      const neededIcons = [];
      const wantIcons = scale >= 0.045 || viewScope === 'ascendancy';
      const hasSearchFilter = searchMatches.size > 0;

      for (const { node, pos } of visibleNodes) {
        const px = pos.x;
        const py = pos.y;
        const r = getNodeBaseRadius(node) * pos.nodeScale;
        const ws = getNodeActiveSets(node.id);
        const isAlloc = Boolean(ws);
        const isGranted = Boolean(state?.itemGranted?.[node.id]);
        const isSel = node.id === selectedId;
        const isHov = node.id === hoveredId;
        const isPreview = previewSet.has(node.id);
        const isSearch = hasSearchFilter && searchMatches.has(node.id);
        const isReach = reachableSet.has(node.id);

        const effIcon = getNodeEffectiveIconPath(node);
        if (wantIcons && effIcon && (node.isNotable || node.isKeystone || node.ascendancyName || scale >= 0.065)) {
          if (!iconUrlMap.has(effIcon)) neededIcons.push(effIcon);
        }

        let fill = '#151923';
        let stroke = '#374152';
        let lineW = strokeStd;

        if (isAlloc) {
          fill = '#251e13';
          stroke = primaryColorForSets(ws);
          lineW = strokeStd * 1.65;
          if (viewMode > 0 && ws.length > 0 && !ws.includes(viewMode)) {
            fill = '#141821';
            stroke = '#444b5c';
          }
        } else if (isGranted) {
          fill = '#21192e';
          stroke = '#b892e6';
          lineW = strokeStd * 1.6;
        } else if (isReach) {
          fill = '#1b2230';
          stroke = '#7688a3';
        }

        if (isPreview) {
          stroke = '#f3d9a4';
          lineW = strokeStd * 1.9;
        }

        const shouldDim = hasSearchFilter && !isSearch && !isAlloc && !isSel && !isHov && !isPreview;
        if (shouldDim) ctx.save(), (ctx.globalAlpha = 0.28);

        traceNodePath(px, py, node, r);
        ctx.fillStyle = fill;
        ctx.fill();

        // Draw authentic game artwork clipped inside node frame when LOD allows and cached
        if (wantIcons && (scale >= 0.075 || node.isKeystone || node.isNotable || node.isJewelSocket || node.ascendancyName || isAlloc)) {
          const img = getNodeIconImage(node);
          if (img) {
            ctx.save();
            traceNodePath(px, py, node, r * 0.9);
            ctx.clip();
            ctx.globalAlpha = isAlloc ? 1 : (shouldDim ? 0.25 : 0.65);
            const drawR = r * 0.96;
            ctx.drawImage(img, px - drawR, py - drawR, drawR * 2, drawR * 2);
            ctx.restore();
          }
        }

        traceNodePath(px, py, node, r);
        ctx.strokeStyle = stroke;
        ctx.lineWidth = lineW;
        ctx.stroke();

        // Segmented multi-weapon-set rings (e.g. Set I + Set III)
        if (isAlloc && ws.length > 1) {
          const segAngle = (Math.PI * 2) / ws.length;
          ws.forEach((setNum, idx) => {
            ctx.beginPath();
            ctx.strokeStyle = SET_COLORS[setNum] || SET_COLORS[0];
            ctx.lineWidth = lineW * 1.1;
            ctx.arc(px, py, r + lineW * 0.75, idx * segAngle, (idx + 1) * segAngle - 0.14);
            ctx.stroke();
          });
        }

        // Socketed jewel fallback dot when texture unavailable
        if (node.isJewelSocket && state?.jewelAssignments?.[node.id] && !getNodeIconImage(node)) {
          ctx.beginPath();
          ctx.fillStyle = '#e4c188';
          ctx.arc(px, py, r * 0.42, 0, Math.PI * 2);
          ctx.fill();
        }

        // Comparison overlay (added green / removed red)
        if (compareSet) {
          if (compareSet.added.has(node.id)) {
            ctx.beginPath();
            ctx.strokeStyle = '#52c48c';
            ctx.lineWidth = lineW * 1.5;
            ctx.arc(px, py, r + lineW * 2, 0, Math.PI * 2);
            ctx.stroke();
          } else if (compareSet.removed.has(node.id)) {
            ctx.beginPath();
            ctx.strokeStyle = '#e06c6c';
            ctx.lineWidth = lineW * 1.5;
            ctx.arc(px, py, r + lineW * 2, 0, Math.PI * 2);
            ctx.stroke();
          }
        }

        // Search highlight halo
        if (isSearch) {
          ctx.beginPath();
          ctx.strokeStyle = '#f2c76b';
          ctx.lineWidth = strokeStd * 2;
          ctx.arc(px, py, r + strokeStd * 3.1, 0, Math.PI * 2);
          ctx.stroke();
        }

        // Selected / Hovered crisp ring
        if (isSel || isHov) {
          ctx.beginPath();
          ctx.strokeStyle = isSel ? '#fff3d6' : '#e4c188';
          ctx.lineWidth = strokeStd * 2.1;
          ctx.arc(px, py, r + strokeStd * 2.1, 0, Math.PI * 2);
          ctx.stroke();
        }

        if (shouldDim) ctx.restore();

        // LOD labels
        if (scale >= 0.048) {
          if (node.isAttribute && isAlloc && scale >= 0.075 && !getNodeIconImage(node)) {
            const attrName = state.attributeOverrides?.[node.id] || node.options?.[0]?.name || 'A';
            const letter = attrName.charAt(0).toUpperCase();
            ctx.fillStyle = letter === 'S' ? '#e07b5c' : letter === 'D' ? '#63c48c' : '#63a4e6';
            ctx.font = `700 ${Math.round(r * 0.9)}px sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(letter, px, py + 1);
          } else if (node.name && (
            isSel || isHov || isSearch
            || (node.type === 'classStart' && scale >= 0.045)
            || (node.isKeystone && scale >= 0.068)
            || ((node.isNotable || node.isMultipleChoiceVariant || node.isMultipleChoiceOption || node.isOnlyWeaponSet)
              && (viewScope === 'ascendancy' || (pos.isCenterAsc ? scale >= 0.095 : scale >= 0.135)))
          )) {
            const prio = isSel ? 5 : isHov ? 4 : isSearch ? 3 : (node.isKeystone || node.type === 'classStart') ? 2 : isAlloc ? 1 : 0;
            pendingLabels.push({ node, px, py, r, isAlloc, isSel, isHov, prio });
          }
        }
      }

      if (neededIcons.length) queueIconResolution(neededIcons);

      if (pendingLabels.length) {
        pendingLabels.sort((a, b) => b.prio - a.prio);
        const fontPx = Math.max(24, Math.round(11 / scale));
        ctx.font = `600 ${fontPx}px "Segoe UI", sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.lineJoin = 'round';
        ctx.lineWidth = Math.max(8, 3.5 / scale);
        const placedBoxes = [];
        for (const item of pendingLabels) {
          const { node, px, py, r, isAlloc, isSel, isHov } = item;
          const tw = ctx.measureText(node.name).width + 12 / scale;
          const th = 16 / scale;
          const lx = px - tw / 2;
          const ly = py + r + 6 / scale;
          if (!isSel && !isHov) {
            const collides = placedBoxes.some(b => !(lx + tw < b.x || lx > b.x + b.w || ly + th < b.y || ly > b.y + b.h));
            if (collides) continue;
          }
          placedBoxes.push({ x: lx, y: ly, w: tw, h: th });
          ctx.strokeStyle = 'rgba(12,15,21,0.94)';
          ctx.strokeText(node.name, px, ly);
          ctx.fillStyle = (isAlloc || isSel || isHov) ? '#f3e5cb' : '#a8b1c2';
          ctx.fillText(node.name, px, ly);
        }
      }
      lastVisibleNodes = visibleCount;
      ctx.restore();

      // Synchronized Real Minimap with pre-rendered full tree silhouette
      minimapRect = null;
      if (showMinimap && w >= 420 && h >= 280) {
        const mw = 144;
        const mh = 144;
        const mx = w - mw - 12;
        const my = h - mh - 12;
        minimapRect = { x: mx, y: my, w: mw, h: mh };
        ctx.save();
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.fillStyle = 'rgba(11, 14, 20, 0.90)';
        ctx.strokeStyle = 'rgba(228, 193, 136, 0.28)';
        ctx.lineWidth = 1;
        ctx.fillRect(mx, my, mw, mh);

        const sil = getMinimapSilhouette(mw, mh);
        if (sil) ctx.drawImage(sil, mx, my);

        const b = getActiveBounds();
        const tw = Math.max(1, b.maxX - b.minX);
        const th = Math.max(1, b.maxY - b.minY);
        const mScale = Math.min((mw - 10) / tw, (mh - 10) / th);
        const ox = mx + mw / 2 - ((b.minX + b.maxX) / 2) * mScale;
        const oy = my + mh / 2 - ((b.minY + b.maxY) / 2) * mScale;

        for (const id of Object.keys(state?.allocated || {})) {
          const n = tree.nodes.get(id);
          if (!n || !isNodeInScope(n)) continue;
          const p = getNodePos(n);
          ctx.fillStyle = n.type === 'classStart' || n.type === 'ascStart' ? '#ffffff' : primaryColorForSets(state.allocated[id].weaponSets);
          const dotSize = (n.type === 'classStart' || n.type === 'ascStart') ? 3.8 : 2.3;
          ctx.fillRect(ox + p.x * mScale - dotSize / 2, oy + p.y * mScale - dotSize / 2, dotSize, dotSize);
        }

        const vx1 = ox + minVX * mScale;
        const vy1 = oy + minVY * mScale;
        const vw = (maxVX - minVX) * mScale;
        const vh = (maxVY - minVY) * mScale;
        ctx.strokeStyle = '#e4c188';
        ctx.lineWidth = 1.2;
        ctx.strokeRect(
          Math.max(mx + 1, vx1),
          Math.max(my + 1, vy1),
          Math.min(mw - 2, Math.max(6, vw)),
          Math.min(mh - 2, Math.max(6, vh))
        );
        ctx.strokeStyle = 'rgba(228, 193, 136, 0.28)';
        ctx.strokeRect(mx, my, mw, mh);
        ctx.restore();
      }

      lastRenderMs = Number((performance.now() - t0).toFixed(2));
    }

    function requestRender() {
      if (rafPending) return;
      rafPending = true;
      requestAnimationFrame(renderFrame);
    }

    function hitTest(clientX, clientY) {
      if (!tree) return null;
      const world = screenToWorld(clientX, clientY);
      const hitPad = Math.max(24, 14 / scale);
      let best = null;
      let bestScore = Infinity;
      for (const node of tree.nodes.values()) {
        if (!isNodeInScope(node)) continue;
        const pos = getNodePos(node);
        const r = getNodeBaseRadius(node) * pos.nodeScale + hitPad;
        const dx = pos.x - world.x;
        const dy = pos.y - world.y;
        const dSq = dx * dx + dy * dy;
        if (dSq <= r * r) {
          // Prefer allocated nodes over stacked multiple-choice siblings at the exact same position
          const score = dSq - (state?.allocated?.[node.id] ? 1e6 : 0);
          if (score < bestScore) {
            best = node;
            bestScore = score;
          }
        }
      }
      return best;
    }

    function handleMinimapJump(clientX, clientY) {
      if (!tree || !minimapRect) return false;
      const rect = canvas.getBoundingClientRect();
      const lx = clientX - rect.left;
      const ly = clientY - rect.top;
      if (lx < minimapRect.x || lx > minimapRect.x + minimapRect.w || ly < minimapRect.y || ly > minimapRect.y + minimapRect.h) {
        return false;
      }
      const b = getActiveBounds();
      const tw = Math.max(1, b.maxX - b.minX);
      const th = Math.max(1, b.maxY - b.minY);
      const mScale = Math.min((minimapRect.w - 10) / tw, (minimapRect.h - 10) / th);
      const ox = minimapRect.x + minimapRect.w / 2 - ((b.minX + b.maxX) / 2) * mScale;
      const oy = minimapRect.y + minimapRect.h / 2 - ((b.minY + b.maxY) / 2) * mScale;
      camX = (lx - ox) / mScale;
      camY = (ly - oy) / mScale;
      saveCurrentCamera();
      requestRender();
      return true;
    }

    canvas.addEventListener('pointerdown', e => {
      if (e.button === 0 && handleMinimapJump(e.clientX, e.clientY)) {
        minimapDragging = true;
        return;
      }
      if (e.button !== 0) return;
      dragging = true;
      pointerMoved = false;
      dragStartX = e.clientX;
      dragStartY = e.clientY;
      dragCamX = camX;
      dragCamY = camY;
      canvas.setPointerCapture?.(e.pointerId);
    });

    canvas.addEventListener('pointermove', e => {
      if (minimapDragging) {
        handleMinimapJump(e.clientX, e.clientY);
        return;
      }
      if (dragging) {
        const dx = e.clientX - dragStartX;
        const dy = e.clientY - dragStartY;
        if (Math.hypot(dx, dy) > 5) pointerMoved = true;
        if (pointerMoved) {
          camX = dragCamX - dx / scale;
          camY = dragCamY - dy / scale;
          saveCurrentCamera();
          requestRender();
        }
        return;
      }
      const hit = hitTest(e.clientX, e.clientY);
      const nextHover = hit ? hit.id : null;
      if (nextHover !== hoveredId) {
        hoveredId = nextHover;
        canvas.style.cursor = hoveredId ? 'pointer' : 'grab';
        options.onHover?.(hit, e);
        requestRender();
      }
    });

    canvas.addEventListener('pointerup', e => {
      if (minimapDragging) {
        minimapDragging = false;
        return;
      }
      if (!dragging) return;
      dragging = false;
      canvas.releasePointerCapture?.(e.pointerId);
      if (!pointerMoved && e.button === 0) {
        const hit = hitTest(e.clientX, e.clientY);
        options.onSelect?.(hit, e);
      }
    });

    canvas.addEventListener('pointerleave', () => {
      if (hoveredId !== null) {
        hoveredId = null;
        options.onHover?.(null);
        requestRender();
      }
    });

    canvas.addEventListener('contextmenu', e => {
      e.preventDefault();
      const hit = hitTest(e.clientX, e.clientY);
      if (hit) options.onContext?.(hit, e);
    });

    canvas.addEventListener('wheel', e => {
      e.preventDefault();
      const before = screenToWorld(e.clientX, e.clientY);
      const factor = e.deltaY < 0 ? 1.16 : 1 / 1.16;
      const nextScale = Math.max(minScale, Math.min(maxScale, scale * factor));
      if (nextScale === scale) return;
      scale = nextScale;
      const after = screenToWorld(e.clientX, e.clientY);
      camX += before.x - after.x;
      camY += before.y - after.y;
      saveCurrentCamera();
      requestRender();
    }, { passive: false });

    function fitTree() {
      if (!tree) return;
      const { w, h } = getCanvasSize();
      const b = getActiveBounds();
      camX = (b.minX + b.maxX) / 2;
      camY = (b.minY + b.maxY) / 2;
      scale = Math.max(minScale, Math.min(0.28, Math.min((w - 40) / (b.maxX - b.minX), (h - 40) / (b.maxY - b.minY))));
      saveCurrentCamera();
      requestRender();
    }

    function focusAllocated() {
      if (!tree || !state) return fitTree();
      if (viewScope === 'ascendancy') return fitTree();
      const ids = Object.keys(state.allocated || {});
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (const id of ids) {
        const n = tree.nodes.get(id);
        if (!n || !isNodeInScope(n)) continue;
        const p = getNodePos(n);
        if (p.x < minX) minX = p.x;
        if (p.x > maxX) maxX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.y > maxY) maxY = p.y;
      }
      if (!Number.isFinite(minX) || (maxX - minX < 300 && maxY - minY < 300)) return focusClassStart();
      const { w, h } = getCanvasSize();
      camX = (minX + maxX) / 2;
      camY = (minY + maxY) / 2;
      const spanX = Math.max(1800, maxX - minX + 1400);
      const spanY = Math.max(1800, maxY - minY + 1400);
      scale = Math.max(minScale, Math.min(0.13, Math.min(w / spanX, h / spanY)));
      saveCurrentCamera();
      requestRender();
    }

    function focusClassStart() {
      if (!tree) return;
      if (viewScope === 'ascendancy') return fitTree();
      const cls = state?.characterClass ? tree.classByName.get(state.characterClass.toLowerCase()) : null;
      const n = cls?.startNodeId ? tree.nodes.get(cls.startNodeId) : null;
      if (!n) return fitTree();
      const p = getNodePos(n);
      camX = p.x;
      camY = p.y;
      scale = 0.085;
      saveCurrentCamera();
      requestRender();
    }

    function focusNode(nodeId, targetScale = 0.135) {
      if (!tree) return;
      const n = tree.nodes.get(String(nodeId));
      if (!n) return;
      const p = getNodePos(n);
      camX = p.x;
      camY = p.y;
      scale = Math.max(minScale, Math.min(maxScale, Math.max(scale, targetScale)));
      saveCurrentCamera();
      requestRender();
    }

    function zoomBy(factor) {
      scale = Math.max(minScale, Math.min(maxScale, scale * factor));
      saveCurrentCamera();
      requestRender();
    }

    const ro = typeof ResizeObserver === 'function'
      ? new ResizeObserver(() => requestRender())
      : null;
    if (ro && canvas.parentElement) ro.observe(canvas.parentElement);

    return {
      setData(nextTree, nextState) {
        const nextId = String(nextState?.id || '');
        const nextAsc = String(nextState?.ascendancy || '');
        const sameContext = (nextTree === lastTreeRef && nextId === lastStateId && nextAsc === lastStateAsc);
        tree = nextTree;
        state = nextState;
        if (!sameContext) {
          lastTreeRef = nextTree;
          lastStateId = nextId;
          lastStateAsc = nextAsc;
          minimapBgCanvas = null;
          ascProjKey = '';
          preloadPriorityIcons();
        }
        requestRender();
      },
      setViewScope(nextScope) {
        const clean = nextScope === 'ascendancy' ? 'ascendancy' : 'main';
        if (clean === viewScope) return;
        saveCurrentCamera();
        viewScope = clean;
        minimapBgCanvas = null;
        const saved = cameraByView[viewScope];
        if (saved) {
          camX = saved.camX;
          camY = saved.camY;
          scale = saved.scale;
          requestRender();
        } else {
          focusAllocated();
        }
      },
      getViewScope: () => viewScope,
      setResolvedIcons(urlsObj) {
        let changed = false;
        for (const [k, v] of Object.entries(urlsObj || {})) {
          if (v && iconUrlMap.get(k) !== v) {
            iconUrlMap.set(k, v);
            changed = true;
            if (!imgCache.has(v)) {
              const img = new Image();
              img.onload = () => requestRender();
              imgCache.set(v, img);
              img.src = v;
            }
          }
        }
        if (changed) requestRender();
      },
      getResolvedIconUrl: rawPath => iconUrlMap.get(rawPath) || '',
      setJewelAssets(jewelsList, itemIcons) {
        jewelsById = new Map();
        (Array.isArray(jewelsList) ? jewelsList : []).forEach((j, idx) => {
          jewelsById.set(String(j.id || `j-${idx}`), j);
          if (j.name) jewelsById.set(j.name.toLowerCase().replace(/[^a-z0-9]/g, ''), j);
        });
        itemIconUrlMap = itemIcons || {};
      },
      setViewState(patch) {
        if (patch.viewMode !== undefined) viewMode = patch.viewMode;
        if (patch.selectedId !== undefined) selectedId = patch.selectedId;
        if (patch.previewPathIds !== undefined) previewPathIds = patch.previewPathIds;
        if (patch.searchMatches !== undefined) searchMatches = patch.searchMatches;
        if (patch.reachableSet !== undefined) reachableSet = patch.reachableSet;
        if (patch.showMinimap !== undefined) showMinimap = Boolean(patch.showMinimap);
        if (patch.compareSet !== undefined) compareSet = patch.compareSet;
        requestRender();
      },
      fitTree,
      focusAllocated,
      focusClassStart,
      focusNode,
      zoomBy,
      render: requestRender,
      getMetrics: () => ({ lastRenderMs, lastVisibleNodes, scale, camX, camY, viewScope, cachedIconsCount: iconUrlMap.size })
    };
  }

  return { SET_COLORS, getNodeBaseRadius, createPassiveTreeCanvas };
});
