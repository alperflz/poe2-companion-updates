(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PoeAtlasTreeRenderer = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function getNodeRadius(node) {
    if (node.type === 'start') return 56;
    if (node.type === 'keystone' || node.type === 'multi_choice') return 48;
    if (node.type === 'notable') return 38;
    return 24;
  }

  function traceNodePath(ctx, cx, cy, node, r) {
    ctx.beginPath();
    if (node.type === 'keystone' || node.type === 'multi_choice') {
      const spikes = 8;
      for (let i = 0; i < spikes * 2; i++) {
        const ang = (i * Math.PI) / spikes - Math.PI / 8;
        const rad = i % 2 === 0 ? r * 1.15 : r * 0.88;
        const x = cx + Math.cos(ang) * rad;
        const y = cy + Math.sin(ang) * rad;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      return;
    }
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
  }

  /**
   * Computes SVG-compatible circular arc center & angles when a cross-group curved edge is used.
   */
  function drawRichEdge(ctx, a, b, arcMeta) {
    if (!arcMeta) {
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      return;
    }
    if (arcMeta.kind === 'same_orbit' && arcMeta.radius > 0) {
      const angA = Math.atan2(a.y - arcMeta.cy, a.x - arcMeta.cx);
      const angB = Math.atan2(b.y - arcMeta.cy, b.x - arcMeta.cx);
      let diff = angB - angA;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      ctx.arc(arcMeta.cx, arcMeta.cy, arcMeta.radius, angA, angB, diff < 0);
      return;
    }
    if (arcMeta.kind === 'cross_arc' && arcMeta.radius > 0) {
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const r = arcMeta.radius;
      if (d > 1 && d < 2 * r) {
        const mx = (a.x + b.x) / 2;
        const my = (a.y + b.y) / 2;
        const h = Math.sqrt(Math.max(0, r * r - (d * d) / 4));
        const nx = -dy / d;
        const ny = dx / d;
        const sign = arcMeta.sweepFlag ? -1 : 1;
        const cx = mx + sign * h * nx;
        const cy = my + sign * h * ny;
        const angA = Math.atan2(a.y - cy, a.x - cx);
        const angB = Math.atan2(b.y - cy, b.x - cx);
        let diff = angB - angA;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        ctx.arc(cx, cy, r, angA, angB, diff < 0);
        return;
      }
    }
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
  }

  function createAtlasTreeCanvas(canvas, options = {}) {
    const ctx = canvas.getContext('2d', { alpha: false });
    let treesList = []; // May render a single tree OR unified overview of all 7 Atlas trees
    let activeTreeId = 'core';
    let allocatedByTree = new Map();
    let plannedByTree = new Map();
    let blockedByTree = new Map();
    let diffByTree = new Map();
    let hoveredId = null;
    let hoveredTreeId = null;
    let selectedId = null;
    let previewPathIds = [];
    let searchMatches = new Set();
    let showMinimap = true;
    let unifiedView = false;

    const cameraByMode = new Map();
    let camX = 0;
    let camY = -2900;
    let scale = 0.14;
    const minScale = 0.045;
    const maxScale = 1.65;

    const iconUrlMap = new Map();
    const imgCache = new Map();
    const queuedIconFetch = new Set();
    let iconFetchTimer = null;

    let dragging = false;
    let dragStartX = 0;
    let dragStartY = 0;
    let dragCamX = 0;
    let dragCamY = 0;
    let pointerMoved = false;
    let rafPending = false;
    let minimapRect = null;
    let minimapDragging = false;
    let lastRenderMs = 0;

    function queueIconFetch(paths) {
      if (!options.onNeedIcons || !paths.length) return;
      let added = false;
      for (const p of paths) {
        if (p && !iconUrlMap.has(p) && !queuedIconFetch.has(p)) {
          queuedIconFetch.add(p);
          added = true;
        }
      }
      if (!added) return;
      clearTimeout(iconFetchTimer);
      iconFetchTimer = setTimeout(async () => {
        const batch = [...queuedIconFetch].filter(p => !iconUrlMap.has(p)).slice(0, 320);
        batch.forEach(p => queuedIconFetch.delete(p));
        if (!batch.length) return;
        try {
          const resolved = await options.onNeedIcons(batch);
          if (resolved && typeof resolved === 'object') {
            for (const [k, url] of Object.entries(resolved)) {
              if (url) iconUrlMap.set(k, url);
            }
            scheduleRender();
          }
        } catch {}
      }, 16);
    }

    function getNodeIconImage(node) {
      if (!node?.icon) return null;
      const url = iconUrlMap.get(node.icon);
      if (!url) return null;
      let img = imgCache.get(url);
      if (!img) {
        img = new Image();
        img.onload = () => scheduleRender();
        imgCache.set(url, img);
        img.src = url;
      }
      return (img.complete && img.naturalWidth > 0) ? img : null;
    }

    function getVisibleTrees() {
      if (unifiedView && treesList.length) return treesList;
      const hit = treesList.find(t => t.id === activeTreeId);
      return hit ? [hit] : (treesList.length ? [treesList[0]] : []);
    }

    function getBounds() {
      const vis = getVisibleTrees();
      if (!vis.length) return { minX: -1500, maxX: 1500, minY: -5800, maxY: -200 };
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (const tr of vis) {
        for (const n of (tr.nodes || [])) {
          if (n.x < minX) minX = n.x;
          if (n.x > maxX) maxX = n.x;
          if (n.y < minY) minY = n.y;
          if (n.y > maxY) maxY = n.y;
        }
      }
      return { minX: minX - 280, maxX: maxX + 280, minY: minY - 280, maxY: maxY + 280 };
    }

    function cameraKey() {
      return unifiedView ? 'ALL' : activeTreeId;
    }

    function fitView() {
      if (!canvas) return;
      const dpr = Math.max(1, window.devicePixelRatio || 1);
      const w = canvas.width / dpr;
      const h = canvas.height / dpr;
      if (!w || !h) return;
      const b = getBounds();
      const bw = Math.max(600, b.maxX - b.minX);
      const bh = Math.max(600, b.maxY - b.minY);
      scale = Math.max(minScale, Math.min(maxScale, Math.min((w - 50) / bw, (h - 50) / bh)));
      camX = (b.minX + b.maxX) / 2;
      camY = (b.minY + b.maxY) / 2;
      cameraByMode.set(cameraKey(), { camX, camY, scale });
      scheduleRender();
    }

    function setData(next = {}) {
      const prevKey = cameraKey();
      cameraByMode.set(prevKey, { camX, camY, scale });

      if (next.trees !== undefined) treesList = next.trees || [];
      else if (next.tree) treesList = [next.tree];
      if (next.activeTreeId !== undefined) activeTreeId = next.activeTreeId;
      else if (next.tree?.id) activeTreeId = next.tree.id;
      if (next.unifiedView !== undefined) unifiedView = Boolean(next.unifiedView);

      if (next.allocatedByTree !== undefined) allocatedByTree = next.allocatedByTree;
      else if (next.allocatedIds !== undefined && activeTreeId) {
        allocatedByTree = new Map([[activeTreeId, new Set(next.allocatedIds)]]);
      }
      if (next.plannedByTree !== undefined) plannedByTree = next.plannedByTree;
      else if (next.plannedIds !== undefined && activeTreeId) {
        plannedByTree = new Map([[activeTreeId, new Set(next.plannedIds)]]);
      }
      if (next.blockedByTree !== undefined) blockedByTree = next.blockedByTree;
      else if (next.blockedReasons !== undefined && activeTreeId) {
        blockedByTree = new Map([[activeTreeId, next.blockedReasons]]);
      }
      if (next.diffByTree !== undefined) diffByTree = next.diffByTree;
      else if (next.compareDiff !== undefined && activeTreeId) {
        diffByTree = new Map([[activeTreeId, next.compareDiff]]);
      }

      if (next.selectedId !== undefined) selectedId = next.selectedId;
      if (next.previewPathIds !== undefined) previewPathIds = next.previewPathIds || [];
      if (next.searchMatches !== undefined) searchMatches = new Set(next.searchMatches || []);
      if (next.showMinimap !== undefined) showMinimap = Boolean(next.showMinimap);

      const iconsToLoad = [];
      for (const tr of getVisibleTrees()) {
        for (const n of (tr.nodes || [])) {
          if (n.icon && !iconUrlMap.has(n.icon)) iconsToLoad.push(n.icon);
        }
      }
      if (iconsToLoad.length) queueIconFetch(iconsToLoad);

      const nextKey = cameraKey();
      if (nextKey !== prevKey) {
        const saved = cameraByMode.get(nextKey);
        if (saved) {
          camX = saved.camX;
          camY = saved.camY;
          scale = saved.scale;
        } else {
          fitView();
        }
      } else if (!cameraByMode.has(nextKey)) {
        fitView();
      }
      draw();
    }

    function resize() {
      const parent = canvas.parentElement;
      if (!parent) return;
      const rect = parent.getBoundingClientRect();
      const dpr = Math.max(1, window.devicePixelRatio || 1);
      const w = Math.max(320, Math.floor(rect.width));
      const h = Math.max(340, Math.floor(rect.height));
      if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
        canvas.width = Math.floor(w * dpr);
        canvas.height = Math.floor(h * dpr);
        canvas.style.width = w + 'px';
        canvas.style.height = h + 'px';
        scheduleRender();
      }
    }

    function screenToWorld(sx, sy, w, h) {
      return {
        x: (sx - w / 2) / scale + camX,
        y: (sy - h / 2) / scale + camY
      };
    }

    function findNodeAtScreen(sx, sy) {
      const dpr = Math.max(1, window.devicePixelRatio || 1);
      const w = canvas.width / dpr;
      const h = canvas.height / dpr;
      const world = screenToWorld(sx, sy, w, h);
      let best = null;
      let bestTreeId = null;
      let bestDist = Infinity;
      for (const tr of getVisibleTrees()) {
        for (const n of (tr.nodes || [])) {
          const hitR = getNodeRadius(n) + 12 / scale;
          const d = Math.hypot(world.x - n.x, world.y - n.y);
          if (d <= hitR && d < bestDist) {
            best = n;
            bestTreeId = tr.id;
            bestDist = d;
          }
        }
      }
      return best ? { node: best, treeId: bestTreeId } : null;
    }

    function scheduleRender() {
      if (rafPending) return;
      rafPending = true;
      requestAnimationFrame(draw);
    }

    function draw() {
      rafPending = false;
      const t0 = performance.now();
      const dpr = Math.max(1, window.devicePixelRatio || 1);
      const w = canvas.width / dpr;
      const h = canvas.height / dpr;
      if (!w || !h) return;

      ctx.save();
      ctx.scale(dpr, dpr);

      // Ashmark Deep Graphite (#0B0D0F) backdrop
      const grad = ctx.createRadialGradient(w / 2, h / 2, 40, w / 2, h / 2, Math.max(w, h) * 0.72);
      grad.addColorStop(0, '#14181B');
      grad.addColorStop(0.55, '#0F1316');
      grad.addColorStop(1, '#0B0D0F');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      const visibleTrees = getVisibleTrees();
      if (!visibleTrees.length) {
        ctx.restore();
        return;
      }

      const halfW = w / (2 * scale) + 320;
      const halfH = h / (2 * scale) + 320;
      const minVX = camX - halfW;
      const maxVX = camX + halfW;
      const minVY = camY - halfH;
      const maxVY = camY + halfH;

      ctx.save();
      ctx.translate(w / 2, h / 2);
      ctx.scale(scale, scale);
      ctx.translate(-camX, -camY);

      const baseLineW = Math.max(5.5, 1.35 / scale);
      const activeLineW = Math.max(10.5, 2.5 / scale);
      const previewSet = new Set(previewPathIds || []);
      const hasSearch = searchMatches.size > 0;
      const pendingLabels = [];

      for (const tr of visibleTrees) {
        const allocSet = allocatedByTree.get(tr.id) || new Set([tr.startNodeId]);
        const planSet = plannedByTree.get(tr.id) || new Set();
        const blockedMap = blockedByTree.get(tr.id) || new Map();
        const diffObj = diffByTree.get(tr.id) || null;
        const nodesById = new Map((tr.nodes || []).map(n => [n.id, n]));
        const isCurrentActiveTree = tr.id === activeTreeId;

        // Subtle tree region title placed cleanly below its bottom-most node or above start in Unified Atlas mode
        if (unifiedView) {
          const sn = nodesById.get(tr.startNodeId);
          if (sn && scale >= 0.05) {
            let maxY = sn.y;
            for (const nn of (tr.nodes || [])) if (nn.y > maxY) maxY = nn.y;
            const labelPx = Math.max(58, Math.round(11 / scale));
            ctx.save();
            ctx.font = `700 ${labelPx}px "Segoe UI", sans-serif`;
            ctx.textAlign = 'center';
            ctx.fillStyle = isCurrentActiveTree ? 'rgba(242, 245, 250, 0.90)' : 'rgba(177, 190, 208, 0.62)';
            ctx.fillText(String(options.getTreeLabel ? options.getTreeLabel(tr) : tr.name).toUpperCase(), sn.x, maxY + 135);
            ctx.restore();
          }
        }

        // Draw PoE 2 edges (straight & authentic curved orbit arcs)
        const richList = tr.richEdges || (tr.edges || []).map(([from, to]) => ({ from, to, arc: null }));
        for (const edge of richList) {
          const a = nodesById.get(edge.from);
          const b = nodesById.get(edge.to);
          if (!a || !b) continue;
          if ((a.x < minVX && b.x < minVX) || (a.x > maxVX && b.x > maxVX) || (a.y < minVY && b.y < minVY) || (a.y > maxVY && b.y > maxVY)) {
            continue;
          }
          const bothAlloc = allocSet.has(a.id) && allocSet.has(b.id);
          const oneAlloc = allocSet.has(a.id) || allocSet.has(b.id);
          const onPreview = isCurrentActiveTree && (planSet.has(a.id) || allocSet.has(a.id) || previewSet.has(a.id))
            && (planSet.has(b.id) || allocSet.has(b.id) || previewSet.has(b.id))
            && (previewSet.has(a.id) || previewSet.has(b.id));
          const bothPlanned = (planSet.has(a.id) || allocSet.has(a.id)) && (planSet.has(b.id) || allocSet.has(b.id)) && !bothAlloc;

          ctx.save();
          ctx.beginPath();
          drawRichEdge(ctx, a, b, edge.arc);
          if (bothAlloc) {
            ctx.strokeStyle = '#A6C69E';
            ctx.lineWidth = activeLineW;
          } else if (onPreview) {
            ctx.strokeStyle = '#D4B66D';
            ctx.lineWidth = activeLineW * 0.96;
            ctx.setLineDash([12, 10]);
          } else if (bothPlanned) {
            ctx.strokeStyle = '#A6C0D0';
            ctx.lineWidth = activeLineW * 0.92;
            ctx.setLineDash([28, 16]);
          } else if (oneAlloc) {
            ctx.strokeStyle = '#5E6A73';
            ctx.lineWidth = baseLineW * 1.15;
          } else {
            ctx.strokeStyle = '#414A52';
            ctx.lineWidth = baseLineW;
          }
          ctx.stroke();
          ctx.restore();
        }

        // Draw Nodes (sorted so selected/hovered/allocated/planned render on top)
        const sorted = (tr.nodes || [])
          .filter(n => n.x >= minVX && n.x <= maxVX && n.y >= minVY && n.y <= maxVY)
          .sort((a, b) => {
            const za = a.id === selectedId ? 5 : a.id === hoveredId ? 4 : allocSet.has(a.id) ? 3 : planSet.has(a.id) ? 2 : 0;
            const zb = b.id === selectedId ? 5 : b.id === hoveredId ? 4 : allocSet.has(b.id) ? 3 : planSet.has(b.id) ? 2 : 0;
            return za - zb;
          });

        const strokeStd = Math.max(4.5, 1.35 / scale);
        const wantIcons = scale >= 0.065;

        for (const n of sorted) {
          const r = getNodeRadius(n);
          const isAlloc = allocSet.has(n.id);
          const isPlannedOnly = !isAlloc && planSet.has(n.id);
          const isPreview = isCurrentActiveTree && !isAlloc && previewSet.has(n.id);
          const isHovered = hoveredId === n.id;
          const isSelected = selectedId === n.id;
          const isMatch = searchMatches.has(n.id);
          const isBlocked = blockedMap.has(n.id);
          const isDiffAdd = !isAlloc && (isPlannedOnly || Boolean(diffObj?.toAdd?.has?.(n.id)));
          const isDiffRemove = Boolean(diffObj?.toRemove?.has?.(n.id));
          const dimSearch = hasSearch && !isMatch && !isAlloc && !isPlannedOnly && !isSelected && !isHovered;

          ctx.save();
          if (dimSearch) ctx.globalAlpha = 0.25;

          // Selection / Diff / Search halo
          if (isSelected || isHovered || isMatch || isDiffAdd || isDiffRemove || isPreview) {
            ctx.beginPath();
            ctx.arc(n.x, n.y, r + strokeStd * 2.4, 0, Math.PI * 2);
            ctx.lineWidth = strokeStd * 1.9;
            if (isSelected) ctx.strokeStyle = '#A6C0D0';
            else if (isMatch || isPreview) ctx.strokeStyle = '#D4B66D';
            else if (isDiffAdd) ctx.strokeStyle = '#A6C0D0';
            else if (isDiffRemove) ctx.strokeStyle = '#E0A7A2';
            else ctx.strokeStyle = 'rgba(237, 240, 242, 0.78)';
            ctx.stroke();
          }

          traceNodePath(ctx, n.x, n.y, n, r);
          ctx.fillStyle = isAlloc ? '#222F29' : (isPreview ? '#353126' : (isPlannedOnly ? '#3B4954' : (isBlocked ? '#342628' : '#262C31')));
          ctx.fill();

          // Real clipped PoE 2 node icon
          if (wantIcons && (scale >= 0.1 || n.type !== 'small' || isAlloc || isPlannedOnly)) {
            const img = getNodeIconImage(n);
            if (img) {
              ctx.save();
              traceNodePath(ctx, n.x, n.y, n, r * 0.88);
              ctx.clip();
              ctx.globalAlpha = dimSearch ? 0.2 : (isAlloc || isPlannedOnly ? 0.95 : (isBlocked ? 0.45 : 0.8));
              const drawR = r * 0.94;
              ctx.drawImage(img, n.x - drawR, n.y - drawR, drawR * 2, drawR * 2);
              ctx.restore();
            }
          }

          traceNodePath(ctx, n.x, n.y, n, r);
          ctx.lineWidth = n.type === 'keystone' || n.type === 'start' || n.type === 'multi_choice'
            ? strokeStd * 1.7
            : (n.type === 'notable' ? strokeStd * 1.4 : strokeStd);
          ctx.strokeStyle = isAlloc ? '#A6C69E'
            : isPreview ? '#D4B66D'
            : isPlannedOnly ? '#A6C0D0'
            : isBlocked ? '#E0A7A2'
            : (n.type === 'keystone' || n.type === 'multi_choice' ? '#D4B66D' : (n.type === 'notable' ? '#B8C2CB' : '#5E6A73'));
          if (isPlannedOnly || isPreview) ctx.setLineDash([14, 9]);
          ctx.stroke();
          ctx.setLineDash([]);

          if (n.type === 'notable' || n.type === 'keystone' || n.type === 'multi_choice') {
            ctx.beginPath();
            ctx.arc(n.x, n.y, r * 0.82, 0, Math.PI * 2);
            ctx.lineWidth = strokeStd * 0.65;
            ctx.strokeStyle = isAlloc ? 'rgba(166, 198, 158, 0.55)' : 'rgba(212, 182, 109, 0.28)';
            ctx.stroke();
          }

          if (isBlocked && !isAlloc && scale >= 0.08) {
            const lx = n.x + r * 0.66;
            const ly = n.y - r * 0.66;
            ctx.beginPath();
            ctx.arc(lx, ly, r * 0.34, 0, Math.PI * 2);
            ctx.fillStyle = '#342628';
            ctx.fill();
            ctx.strokeStyle = '#E0A7A2';
            ctx.lineWidth = strokeStd * 0.9;
            ctx.stroke();
          }

          ctx.restore();

          if (n.name && (isSelected || isHovered || isMatch || (n.type === 'keystone' && scale >= 0.14) || ((n.type === 'notable' || n.type === 'multi_choice') && scale >= 0.19) || (n.type === 'small' && scale >= 0.34))) {
            const prio = isSelected ? 4 : isHovered ? 3 : isMatch ? 2 : (n.type === 'keystone' ? 1 : 0);
            pendingLabels.push({ n, r, isAlloc, isSelected, isHovered, prio });
          }
        }
      }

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
          const { n, r, isAlloc, isSelected, isHovered } = item;
          const label = String(options.getNodeLabel ? options.getNodeLabel(n) : n.name);
          const short = label.length > 26 ? label.slice(0, 24) + '…' : label;
          const tw = ctx.measureText(short).width + 12 / scale;
          const th = 16 / scale;
          const lx = n.x - tw / 2;
          const ly = n.y + r + 8 / scale;
          if (!isSelected && !isHovered) {
            if (placedBoxes.some(b => !(lx + tw < b.x || lx > b.x + b.w || ly + th < b.y || ly > b.y + b.h))) continue;
          }
          placedBoxes.push({ x: lx, y: ly, w: tw, h: th });
          ctx.strokeStyle = 'rgba(23, 27, 30, 0.94)';
          ctx.strokeText(short, n.x, ly);
          ctx.fillStyle = (isAlloc || isSelected || isHovered) ? '#EDF0F2' : '#BAC2C9';
          ctx.fillText(short, n.x, ly);
        }
      }

      ctx.restore();

      // Minimap
      if (showMinimap && w >= 420 && h >= 280) {
        const mw = 148, mh = 104, mx = w - mw - 12, my = h - mh - 12;
        minimapRect = { x: mx, y: my, w: mw, h: mh };
        const b = getBounds();
        const bw = Math.max(200, b.maxX - b.minX);
        const bh = Math.max(200, b.maxY - b.minY);
        const mScale = Math.min((mw - 14) / bw, (mh - 14) / bh);
        const mOffX = mx + mw / 2 - ((b.minX + b.maxX) / 2) * mScale;
        const mOffY = my + mh / 2 - ((b.minY + b.maxY) / 2) * mScale;

        ctx.save();
        ctx.fillStyle = 'rgba(29, 34, 38, 0.94)';
        ctx.strokeStyle = '#5E6A73';
        ctx.lineWidth = 1;
        ctx.fillRect(mx, my, mw, mh);
        ctx.strokeRect(mx, my, mw, mh);

        for (const tr of visibleTrees) {
          const allocSet = allocatedByTree.get(tr.id) || new Set();
          for (const n of (tr.nodes || [])) {
            ctx.fillStyle = allocSet.has(n.id) ? '#A6C69E' : '#5E6A73';
            ctx.beginPath();
            ctx.arc(n.x * mScale + mOffX, n.y * mScale + mOffY, n.type === 'small' ? 1.4 : 2.5, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        const tl = screenToWorld(0, 0, w, h);
        const br = screenToWorld(w, h, w, h);
        ctx.strokeStyle = '#A6C0D0';
        ctx.strokeRect(
          Math.max(mx, tl.x * mScale + mOffX),
          Math.max(my, tl.y * mScale + mOffY),
          Math.min(mw, Math.max(8, (br.x - tl.x) * mScale)),
          Math.min(mh, Math.max(8, (br.y - tl.y) * mScale))
        );
        ctx.restore();
      } else {
        minimapRect = null;
      }

      ctx.restore();
      lastRenderMs = Math.round((performance.now() - t0) * 100) / 100;
    }

    function getCanvasCoords(e) {
      const rect = canvas.getBoundingClientRect();
      return { sx: e.clientX - rect.left, sy: e.clientY - rect.top };
    }

    function panViaMinimap(sx, sy) {
      if (!minimapRect) return;
      const b = getBounds();
      const bw = Math.max(200, b.maxX - b.minX);
      const bh = Math.max(200, b.maxY - b.minY);
      const mScale = Math.min((minimapRect.w - 14) / bw, (minimapRect.h - 14) / bh);
      const mOffX = minimapRect.x + minimapRect.w / 2 - ((b.minX + b.maxX) / 2) * mScale;
      const mOffY = minimapRect.y + minimapRect.h / 2 - ((b.minY + b.maxY) / 2) * mScale;
      camX = (sx - mOffX) / mScale;
      camY = (sy - mOffY) / mScale;
      cameraByMode.set(cameraKey(), { camX, camY, scale });
      scheduleRender();
    }

    canvas.addEventListener('mousedown', e => {
      if (e.button !== 0) return;
      const { sx, sy } = getCanvasCoords(e);
      if (minimapRect && sx >= minimapRect.x && sx <= minimapRect.x + minimapRect.w && sy >= minimapRect.y && sy <= minimapRect.y + minimapRect.h) {
        minimapDragging = true;
        panViaMinimap(sx, sy);
        return;
      }
      dragging = true;
      pointerMoved = false;
      dragStartX = e.clientX;
      dragStartY = e.clientY;
      dragCamX = camX;
      dragCamY = camY;
    });

    window.addEventListener('mousemove', e => {
      if (minimapDragging) {
        const { sx, sy } = getCanvasCoords(e);
        panViaMinimap(sx, sy);
        return;
      }
      if (dragging) {
        const dx = e.clientX - dragStartX;
        const dy = e.clientY - dragStartY;
        if (Math.abs(dx) > 3 || Math.abs(dy) > 3) pointerMoved = true;
        camX = dragCamX - dx / scale;
        camY = dragCamY - dy / scale;
        cameraByMode.set(cameraKey(), { camX, camY, scale });
        scheduleRender();
        return;
      }
      const rect = canvas.getBoundingClientRect();
      if (e.clientX >= rect.left && e.clientX <= rect.right && e.clientY >= rect.top && e.clientY <= rect.bottom) {
        const { sx, sy } = getCanvasCoords(e);
        const hit = findNodeAtScreen(sx, sy);
        const nextHover = hit?.node?.id || null;
        if (nextHover !== hoveredId) {
          hoveredId = nextHover;
          hoveredTreeId = hit?.treeId || null;
          scheduleRender();
        }
        options.onHoverNode?.(hit?.node || null, e.clientX, e.clientY, hit?.treeId || null);
      } else if (hoveredId) {
        hoveredId = null;
        hoveredTreeId = null;
        scheduleRender();
        options.onHoverNode?.(null, e.clientX, e.clientY, null);
      }
    });

    window.addEventListener('mouseup', e => {
      if (minimapDragging) {
        minimapDragging = false;
        return;
      }
      if (!dragging) return;
      dragging = false;
      if (!pointerMoved) {
        const { sx, sy } = getCanvasCoords(e);
        const hit = findNodeAtScreen(sx, sy);
        if (hit) {
          selectedId = hit.node.id;
          scheduleRender();
          options.onClickNode?.(hit.node, hit.treeId, e);
        } else {
          selectedId = null;
          scheduleRender();
          options.onClearSelection?.();
        }
      }
    });

    canvas.addEventListener('wheel', e => {
      e.preventDefault();
      const { sx, sy } = getCanvasCoords(e);
      const dpr = Math.max(1, window.devicePixelRatio || 1);
      const w = canvas.width / dpr;
      const h = canvas.height / dpr;
      const before = screenToWorld(sx, sy, w, h);
      const factor = e.deltaY < 0 ? 1.14 : 0.87;
      scale = Math.max(minScale, Math.min(maxScale, scale * factor));
      camX = before.x - (sx - w / 2) / scale;
      camY = before.y - (sy - h / 2) / scale;
      cameraByMode.set(cameraKey(), { camX, camY, scale });
      scheduleRender();
    }, { passive: false });

    canvas.addEventListener('dblclick', e => {
      const { sx, sy } = getCanvasCoords(e);
      if (!findNodeAtScreen(sx, sy)) fitView();
    });

    return {
      setData,
      resize,
      fitView,
      zoomBy(factor) {
        scale = Math.max(minScale, Math.min(maxScale, scale * factor));
        cameraByMode.set(cameraKey(), { camX, camY, scale });
        scheduleRender();
      },
      focusNode(nodeId) {
        for (const tr of getVisibleTrees()) {
          const target = (tr.nodes || []).find(n => n.id === nodeId);
          if (target) {
            camX = target.x;
            camY = target.y;
            scale = Math.max(scale, 0.35);
            selectedId = nodeId;
            cameraByMode.set(cameraKey(), { camX, camY, scale });
            scheduleRender();
            return;
          }
        }
      },
      getPerfStats: () => ({ lastRenderMs, scale: Math.round(scale * 1000) / 1000 })
    };
  }

  return {
    createAtlasTreeCanvas
  };
});
