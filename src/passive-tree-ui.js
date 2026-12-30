(function (root) {
  'use strict';

  const TreeData = root.PoePassiveTreeData;
  const Engine = root.PoePassiveTreeEngine;
  const Parser = root.PoePassiveTreeParser;
  const Renderer = root.PoePassiveTreeRenderer;

  function esc(v) {
    return String(v ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function formatNodeTypeBadge(node) {
    if (!node) return '';
    if (node.type === 'classStart') return 'Class Start';
    if (node.type === 'ascStart') return 'Ascendancy Start';
    if (node.isAnointOnly) return 'Delirium Anoint';
    if (node.isKeystone) return 'Keystone';
    if (node.isJewelSocket) return 'Jewel Socket';
    if (node.isMultipleChoiceVariant) return 'Choice Variant';
    if (node.isMultipleChoice) return 'Choice Hub';
    if (node.isMultipleChoiceOption) return 'Choice Option';
    if (node.ascendancyName) return node.isNotable ? 'Ascendancy Notable' : 'Ascendancy';
    if (node.isNotable) return 'Notable';
    if (node.isAttribute) return 'Attribute Travel';
    return 'Small Passive';
  }

  function createPassiveTreeWorkspace(deps) {
    let treeIndex = null;
    let loadingTreePromise = null;
    let specs = [];
    let activeSpecId = '1';
    let canvasCtrl = null;
    let viewScope = 'main'; // 'main' | 'ascendancy'
    let selectedNodeId = null;
    let hoveredNodeId = null;
    let previewPlan = null;
    let inspectorTab = 'node'; // node | stats | compare | notes
    let searchQuery = '';
    let searchFilter = 'all';
    let searchHits = [];
    let searchIdx = 0;
    let showMinimap = true;
    let showCompareOverlay = false;
    let statSummaryMode = 0;
    let isFullscreen = false;
    let isInspectorCollapsed = false;
    let currentJewelsProvider = () => [];
    let currentIconMapProvider = () => ({});

    const $ = id => document.getElementById(id);

    function getActiveSpec() {
      return specs.find(s => String(s.id) === String(activeSpecId)) || specs[0] || null;
    }

    async function ensureTreeLoaded() {
      if (treeIndex) return treeIndex;
      if (loadingTreePromise) return loadingTreePromise;
      loadingTreePromise = (async () => {
        const raw = await window.poeCompanion.getPassiveTreeData();
        treeIndex = TreeData.buildTreeIndex(raw);
        return treeIndex;
      })();
      try {
        return await loadingTreePromise;
      } catch (err) {
        loadingTreePromise = null;
        throw err;
      }
    }

    function getNodeDisplayIconPath(node, spec) {
      if (!node) return '';
      if (node.isAttribute && spec?.attributeOverrides?.[node.id]) {
        const chosen = (node.options || []).find(o => o.name === spec.attributeOverrides[node.id]);
        if (chosen?.icon) return chosen.icon;
      } else if (node.isMultipleChoiceVariant && spec?.variantOverrides?.[node.id] !== undefined) {
        const chosen = (node.options || []).find(o => String(o.effectId) === String(spec.variantOverrides[node.id]));
        if (chosen?.icon) return chosen.icon;
      }
      return node.icon || '';
    }

    async function fetchIconsBatch(rawPaths) {
      if (!window.poeCompanion?.resolvePassiveIcons || !rawPaths?.length) return;
      try {
        const urls = await window.poeCompanion.resolvePassiveIcons(rawPaths);
        if (urls && Object.keys(urls).length) {
          canvasCtrl?.setResolvedIcons(urls);
          if (selectedNodeId) renderInspector();
        }
      } catch {}
    }

    function ensureCanvas() {
      if (canvasCtrl) return canvasCtrl;
      const canvas = $('pt-canvas');
      if (!canvas || !Renderer) return null;
      canvasCtrl = Renderer.createPassiveTreeCanvas(canvas, {
        tree: treeIndex,
        state: getActiveSpec(),
        onNeedIcons(batch) {
          fetchIconsBatch(batch);
        },
        onHover(node, ev) {
          hoveredNodeId = node ? node.id : null;
          updateHoverPreviewAndTooltip(node, ev);
        },
        onSelect(node, ev) {
          if (!node) {
            selectedNodeId = null;
            previewPlan = null;
            refreshCanvasAndInspector();
            return;
          }
          handleNodeClick(node, ev);
        },
        onContext(node) {
          if (!node) return;
          selectedNodeId = node.id;
          const spec = getActiveSpec();
          if (spec && treeIndex && spec.allocated[node.id]) {
            const prev = Engine.previewRefund(treeIndex, spec, node.id, spec.allocMode);
            if (prev.canRefundSingle) {
              const res = Engine.refundNode(treeIndex, spec, node.id, spec.allocMode, false);
              if (res.ok) notifyChanged('Node refunded.');
            } else {
              inspectorTab = 'node';
              if (isInspectorCollapsed) toggleInspectorCollapsed(false);
              refreshCanvasAndInspector();
            }
          } else {
            refreshCanvasAndInspector();
          }
        }
      });
      return canvasCtrl;
    }

    function updateHoverPreviewAndTooltip(node, ev) {
      const tip = $('pt-hover-tip');
      const spec = getActiveSpec();
      if (!node || !spec || !treeIndex) {
        previewPlan = null;
        if (tip) tip.hidden = true;
        if (canvasCtrl) canvasCtrl.setViewState({ previewPathIds: [] });
        return;
      }

      const hoverIconPath = getNodeDisplayIconPath(node, spec);
      if (hoverIconPath && !canvasCtrl?.getResolvedIconUrl(hoverIconPath)) {
        fetchIconsBatch([hoverIconPath]);
      }

      const isAlloc = Boolean(spec.allocated[node.id]);
      const plan = isAlloc ? null : Engine.findShortestPath(treeIndex, spec, node.id, spec.allocMode);
      previewPlan = plan?.reachable ? plan : null;
      if (canvasCtrl) canvasCtrl.setViewState({ previewPathIds: previewPlan ? previewPlan.pathNodeIds : [] });

      if (tip && ev) {
        const stats = Engine.getNodeEffectiveStats(treeIndex, spec, node.id);
        const ws = spec.allocated[node.id]?.weaponSets;
        const allocBadge = isAlloc
          ? (ws?.length ? `Weapon Set ${ws.join(' + ')}` : 'Shared')
          : spec.itemGranted?.[node.id]
            ? `Item: ${spec.itemGranted[node.id].sourceItemName}`
            : previewPlan
              ? `Path: ${previewPlan.pathNodeIds.length} node(s) (${previewPlan.costStandard || previewPlan.costAscendancy} pts)`
              : (plan?.reason || 'Unreachable');
        const iconUrl = hoverIconPath ? canvasCtrl?.getResolvedIconUrl(hoverIconPath) : '';
        tip.innerHTML = `
          <div class="pt-tip-head">
            ${iconUrl ? `<img class="pt-tip-ico" src="${esc(iconUrl)}" alt="">` : ''}
            <div class="pt-tip-titles"><strong>${esc(node.name || node.id)}</strong><span>${esc(formatNodeTypeBadge(node))}</span></div>
          </div>
          <div class="pt-tip-status">${esc(allocBadge)}</div>
          ${stats.length ? `<div class="pt-tip-stats">${stats.slice(0, 6).map(s => `<div>${esc(s)}</div>`).join('')}</div>` : ''}
          ${node.recipe?.length ? `<div class="pt-tip-recipe">Anoint: ${esc(node.recipe.join(' + '))}</div>` : ''}
        `;
        tip.hidden = false;
        const rect = $('pt-viewport-wrap')?.getBoundingClientRect();
        if (rect) {
          const tipRect = tip.getBoundingClientRect();
          const left = Math.max(8, Math.min(ev.clientX - rect.left + 16, rect.width - tipRect.width - 8));
          const top = Math.max(8, Math.min(ev.clientY - rect.top + 16, rect.height - tipRect.height - 8));
          tip.style.left = `${Math.round(left)}px`;
          tip.style.top = `${Math.round(top)}px`;
        }
      }
    }

    function handleNodeClick(node, ev) {
      const spec = getActiveSpec();
      if (!spec || !treeIndex) return;
      selectedNodeId = node.id;
      const clickIconPath = getNodeDisplayIconPath(node, spec);
      if (clickIconPath && !canvasCtrl?.getResolvedIconUrl(clickIconPath)) fetchIconsBatch([clickIconPath]);

      const isAlloc = Boolean(spec.allocated[node.id]);
      if (isAlloc) {
        if (ev?.shiftKey) {
          const res = Engine.refundNode(treeIndex, spec, node.id, spec.allocMode, false);
          if (res.ok) notifyChanged('Node refunded.');
          else setStatusMessage(res.reason || 'Cannot refund directly.');
        }
      } else {
        const plan = Engine.findShortestPath(treeIndex, spec, node.id, spec.allocMode);
        if (plan.reachable && plan.pathNodeIds.length === 1) {
          const res = Engine.allocatePath(treeIndex, spec, node.id, spec.allocMode);
          if (res.ok) {
            notifyChanged(`${node.name || 'Node'} allocated ✓`);
            return;
          }
          setStatusMessage(res.reason || 'Could not allocate.');
        } else if (plan.reachable && ev?.shiftKey) {
          const res = Engine.allocatePath(treeIndex, spec, node.id, spec.allocMode);
          if (res.ok) {
            notifyChanged(`Allocated ${plan.pathNodeIds.length}-node path ✓`);
            return;
          }
          setStatusMessage(res.reason || 'Could not allocate path.');
        } else if (!plan.reachable && plan.reason) {
          setStatusMessage(plan.reason);
        }
      }
      inspectorTab = 'node';
      refreshCanvasAndInspector();
    }

    function setStatusMessage(msg) {
      const el = $('pt-status-msg');
      if (el) el.textContent = msg || '';
    }

    function notifyChanged(msg) {
      if (msg) setStatusMessage(msg);
      recomputeSearch();
      refreshCanvasAndInspector();
      deps.onChanged?.();
    }

    function recomputeSearch() {
      const spec = getActiveSpec();
      if (!treeIndex || !spec) {
        searchHits = [];
        searchIdx = 0;
        return;
      }
      const q = String(searchQuery || '').trim().toLowerCase();
      const matches = [];
      for (const node of treeIndex.nodes.values()) {
        if (node.type === 'onlyImage') continue;
        if (searchFilter === 'allocated' && !spec.allocated[node.id]) continue;
        if (searchFilter === 'unallocated' && spec.allocated[node.id]) continue;
        if (searchFilter === 'notables' && !node.isNotable) continue;
        if (searchFilter === 'keystones' && !node.isKeystone) continue;
        if (searchFilter === 'sockets' && !node.isJewelSocket) continue;
        if (searchFilter === 'ascendancy' && (!node.ascendancyName || (spec.ascendancy && node.ascendancyName !== spec.ascendancy))) continue;
        if (searchFilter === 'reachable') {
          if (spec.allocated[node.id]) continue;
          if (!node.neighbors.some(nid => Boolean(spec.allocated[nid]))) continue;
        }
        if (q && !node.searchText.includes(q)) continue;
        if (q || searchFilter !== 'all') matches.push(node);
      }
      searchHits = matches;
      if (searchIdx >= matches.length) searchIdx = 0;
    }

    function jumpToSearchMatch(idx) {
      if (!searchHits.length) return;
      searchIdx = ((idx % searchHits.length) + searchHits.length) % searchHits.length;
      const target = searchHits[searchIdx];
      const activeAsc = getActiveSpec()?.ascendancy;
      if (target.ascendancyName && target.ascendancyName !== activeAsc) {
        setStatusMessage(`${target.name} (${target.ascendancyName}) does not belong to the selected Ascendancy.`);
      } else if (!target.ascendancyName && viewScope === 'ascendancy') {
        viewScope = 'main';
        canvasCtrl?.setViewScope('main');
      }
      selectedNodeId = target.id;
      inspectorTab = 'node';
      if (target.icon && !canvasCtrl?.getResolvedIconUrl(target.icon)) fetchIconsBatch([target.icon]);
      canvasCtrl?.focusNode(target.id, 0.14);
      refreshCanvasAndInspector();
    }

    function renderBudgetAndToolbar() {
      const spec = getActiveSpec();

      document.querySelectorAll('#pt-view-switcher [data-tree-scope]').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.treeScope === viewScope);
      });

      const specSel = $('pt-spec-select');
      if (specSel) {
        specSel.innerHTML = specs.map(s => `<option value="${esc(s.id)}" ${String(s.id) === String(activeSpecId) ? 'selected' : ''}>${esc(s.title)}</option>`).join('');
      }

      const clsSel = $('pt-class-select');
      const ascSel = $('pt-asc-select');
      if (treeIndex && clsSel && ascSel && spec) {
        clsSel.innerHTML = treeIndex.classes.map(c => `<option value="${esc(c.name)}" ${c.name === spec.characterClass ? 'selected' : ''}>${esc(c.name)}</option>`).join('');
        const clsRec = treeIndex.classByName.get(String(spec.characterClass || '').toLowerCase());
        const ascList = clsRec?.ascendancies || [];
        ascSel.innerHTML = `<option value="">No Ascendancy</option>` + ascList.map(a => `<option value="${esc(a.name)}" ${a.name === spec.ascendancy ? 'selected' : ''}>${esc(a.name)}</option>`).join('');
      }

      document.querySelectorAll('#pt-mode-switcher [data-alloc-mode]').forEach(btn => {
        const m = Number(btn.dataset.allocMode);
        btn.classList.toggle('active', Boolean(spec && spec.allocMode === m));
      });

      if ($('pt-undo-btn')) $('pt-undo-btn').disabled = !(spec?.undoStack?.length);
      if ($('pt-redo-btn')) $('pt-redo-btn').disabled = !(spec?.redoStack?.length);
      if ($('pt-compare-toggle')) $('pt-compare-toggle').classList.toggle('active', showCompareOverlay);
      if ($('pt-minimap-toggle')) $('pt-minimap-toggle').classList.toggle('active', showMinimap);

      const budgetEl = $('pt-budget-bar');
      if (budgetEl && treeIndex && spec) {
        const b = Engine.computeBudget(treeIndex, spec);
        const stdCls = b.standardUsed > b.standardMax ? ' is-over' : '';
        const ascCls = b.ascUsed > b.ascMax ? ' is-over' : '';
        const ws1Cls = (spec.allocMode === 1 ? ' is-active-ctx' : '') + (b.weaponSet1Used > b.weaponSetMax ? ' is-over' : '');
        const ws2Cls = (spec.allocMode === 2 ? ' is-active-ctx' : '') + (b.weaponSet2Used > b.weaponSetMax ? ' is-over' : '');
        const ws3Cls = (spec.allocMode === 3 ? ' is-active-ctx' : '') + (b.weaponSet3Used > b.weaponSetMax ? ' is-over' : '');
        const limitLbl = b.budgetIsExact ? `Lv${spec.characterLevel}` : 'Lv100 Limit';
        const versionWarn = spec.versionMismatch
          ? `<span class="pt-warn-pill" title="Source version ${esc(spec.treeVersion)}, active data ${esc(treeIndex.meta.treeVersion)}">Version: ${esc(spec.treeVersion)} ⚠</span>`
          : `<span class="pt-ver-pill">${esc(treeIndex.meta.gameVersion)} (${esc(treeIndex.meta.treeVersion)})</span>`;
        const unresPill = b.unresolvedCount > 0
          ? `<span class="pt-warn-pill" title="${b.unresolvedCount} unresolved node ID(s) preserved in this version">${b.unresolvedCount} Unknown Node${b.unresolvedCount === 1 ? '' : 's'}</span>`
          : '';
        budgetEl.innerHTML = `
          <div class="pt-kpi${stdCls}"><span>Passive Points</span><b>${b.standardUsed} / ${b.standardMax}</b><small>${esc(limitLbl)}</small></div>
          <div class="pt-kpi${ascCls}"><span>Ascendancy</span><b>${b.ascUsed} / ${b.ascMax}</b></div>
          <div class="pt-kpi${ws1Cls}"><span>Weapon I</span><b>${b.weaponSet1Used} / ${b.weaponSetMax}</b></div>
          <div class="pt-kpi${ws2Cls}"><span>Weapon II</span><b>${b.weaponSet2Used} / ${b.weaponSetMax}</b></div>
          <div class="pt-kpi${ws3Cls}"><span>Weapon III</span><b>${b.weaponSet3Used} / ${b.weaponSetMax}</b></div>
          <div class="pt-kpi"><span>Jewel Socket</span><b>${b.socketsAllocated}</b></div>
          <div class="pt-budget-meta">${versionWarn}${unresPill}</div>
        `;
      }

      const hasQuery = Boolean(searchQuery || searchFilter !== 'all');
      if ($('pt-search-clear')) $('pt-search-clear').hidden = !searchQuery;
      if ($('pt-search-nav')) $('pt-search-nav').hidden = !hasQuery;
      if ($('pt-search-count')) {
        $('pt-search-count').textContent = searchHits.length ? `${searchIdx + 1}/${searchHits.length}` : '0/0';
      }
      const searchListEl = $('pt-search-results');
      if (searchListEl) {
        if (searchHits.length) {
          searchListEl.innerHTML = searchHits.slice(0, 20).map((n, idx) => `
            <button type="button" class="pt-search-hit${idx === searchIdx ? ' is-cur' : ''}" data-focus-idx="${idx}" data-focus-node="${esc(n.id)}">
              <strong>${esc(n.name || n.id)}</strong>
              <small>${esc(formatNodeTypeBadge(n))}${n.ascendancyName ? ` · ${esc(n.ascendancyName)}` : ''}</small>
            </button>`).join('');
        } else {
          searchListEl.hidden = true;
          searchListEl.innerHTML = '';
        }
      }
    }

    function renderInspector() {
      const box = $('pt-inspector-body');
      const spec = getActiveSpec();
      if (!box) return;

      document.querySelectorAll('#pt-inspector-tabs [data-pt-insp]').forEach(b => {
        b.classList.toggle('active', b.dataset.ptInsp === inspectorTab);
      });

      if (!treeIndex || !spec) {
        box.innerHTML = '<div class="empty"><small>Passive Tree data is not ready.</small></div>';
        return;
      }

      if (inspectorTab === 'notes') {
        box.hidden = true;
        if ($('pt-notes-wrap')) $('pt-notes-wrap').hidden = false;
        const ascVisual = $('planner-ascendancy-visual');
        const manualAscLines = ($('planner-ascendancy')?.value || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean);
        if (ascVisual && !manualAscLines.length) {
          const allocAsc = Object.keys(spec.allocated || {})
            .map(id => treeIndex.nodes.get(id))
            .filter(n => n && n.ascendancyName && !n.isAscendancyStart && (n.isNotable || n.isMultipleChoice || n.isMultipleChoiceVariant || n.isOnlyWeaponSet));
          ascVisual.innerHTML = allocAsc.length
            ? allocAsc.map((n, i) => `<button type="button" class="pt-overview-chip is-asc" data-jump-node="${esc(n.id)}">${i + 1}. ${esc(n.name)}</button>`).join('')
            : '<span class="hint">No active Ascendancy nodes or manual notes.</span>';
        }
        return;
      }
      box.hidden = false;
      if ($('pt-notes-wrap')) $('pt-notes-wrap').hidden = true;

      if (inspectorTab === 'stats') {
        const summary = Engine.computeStatSummary(treeIndex, spec, statSummaryMode);
        const modeOpts = [
          { id: 0, label: 'Shared Only' },
          { id: 1, label: 'Weapon Set I Active' },
          { id: 2, label: 'Weapon Set II Active' },
          { id: 3, label: 'Weapon Set III Active' }
        ];
        box.innerHTML = `
          <div class="pt-stat-mode-bar">
            <select id="pt-stat-mode-select" aria-label="Stat view mode">
              ${modeOpts.map(o => `<option value="${o.id}" ${o.id === statSummaryMode ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}
            </select>
            <small>${summary.effectiveNodeCount} active nodes</small>
          </div>
          ${summary.flatTotals.length ? `<div class="pt-stat-sec"><div class="pt-sec-title">Flat Values</div>${summary.flatTotals.map(s => `<div class="pt-stat-row">${esc(s.text)}</div>`).join('')}</div>` : ''}
          ${summary.increasedTotals.length ? `<div class="pt-stat-sec"><div class="pt-sec-title">Increased / Reduced (Total)</div>${summary.increasedTotals.map(s => `<div class="pt-stat-row">${esc(s.text)}</div>`).join('')}</div>` : ''}
          ${(summary.moreModifiers.length || summary.lessModifiers.length) ? `<div class="pt-stat-sec"><div class="pt-sec-title">More / Less (Separate Multipliers)</div>${[...summary.moreModifiers, ...summary.lessModifiers].map(l => `<div class="pt-stat-row is-more">${esc(l)}</div>`).join('')}</div>` : ''}
          ${(summary.conversions.length || summary.gainAsExtra.length) ? `<div class="pt-stat-sec"><div class="pt-sec-title">Conversion &amp; Gain Extra</div>${[...summary.conversions, ...summary.gainAsExtra].map(x => `<div class="pt-stat-row"><b>${esc(x.nodeName)}:</b> ${esc(x.line)}</div>`).join('')}</div>` : ''}
          ${summary.conditionalModifiers.length ? `<div class="pt-stat-sec"><div class="pt-sec-title">Conditional Modifiers</div>${summary.conditionalModifiers.map(x => `<div class="pt-stat-row is-cond"><b>${esc(x.nodeName)}:</b> ${esc(x.line)}</div>`).join('')}</div>` : ''}
          ${summary.mechanics.length ? `<div class="pt-stat-sec"><div class="pt-sec-title">Keystones &amp; Special Mechanics</div>${summary.mechanics.map(x => `<div class="pt-stat-row${x.isKeystone ? ' is-ks' : ''}"><b>${esc(x.nodeName)}:</b> ${esc(x.line)}</div>`).join('')}</div>` : ''}
          ${!summary.flatTotals.length && !summary.increasedTotals.length && !summary.mechanics.length ? '<div class="empty"><small>No calculable stats in this view.</small></div>' : ''}
        `;
        return;
      }

      if (inspectorTab === 'compare') {
        const baseState = spec.baseline ? { ...spec.baseline, itemGranted: spec.itemGranted || {} } : null;
        if (!baseState) {
          box.innerHTML = '<div class="empty"><small>No imported baseline tree available for comparison.</small></div>';
          return;
        }
        const diff = Engine.compareSpecs(treeIndex, baseState, spec);
        if (!diff.compatible) {
          box.innerHTML = `<div class="insp-state-box is-warn"><h4>Version Mismatch</h4><p>${esc(diff.reason)}</p></div>`;
          return;
        }
        const fmtNames = ids => ids.map(id => treeIndex.nodes.get(id)?.name || `#${id}`);
        box.innerHTML = `
          <div class="pt-cmp-head">
            <div><span>Added</span><b class="is-good">+${diff.added.length}</b></div>
            <div><span>Removed</span><b class="is-bad">-${diff.removed.length}</b></div>
            <div><span>Point Delta</span><b>${diff.pointDelta >= 0 ? `+${diff.pointDelta}` : diff.pointDelta}</b></div>
            <div><span>Asc Delta</span><b>${diff.ascPointDelta >= 0 ? `+${diff.ascPointDelta}` : diff.ascPointDelta}</b></div>
          </div>
          ${diff.added.length ? `<div class="pt-stat-sec"><div class="pt-sec-title">Added Nodes (${diff.added.length})</div>${fmtNames(diff.added).slice(0, 25).map(n => `<div class="pt-stat-row is-good">+ ${esc(n)}</div>`).join('')}</div>` : ''}
          ${diff.removed.length ? `<div class="pt-stat-sec"><div class="pt-sec-title">Removed Nodes (${diff.removed.length})</div>${fmtNames(diff.removed).slice(0, 25).map(n => `<div class="pt-stat-row is-bad">- ${esc(n)}</div>`).join('')}</div>` : ''}
          ${diff.weaponSetChanged.length ? `<div class="pt-stat-sec"><div class="pt-sec-title">Weapon Set Changed (${diff.weaponSetChanged.length})</div>${fmtNames(diff.weaponSetChanged).slice(0, 15).map(n => `<div class="pt-stat-row">• ${esc(n)}</div>`).join('')}</div>` : ''}
          ${(diff.flatDiffs.length || diff.increasedDiffs.length) ? `<div class="pt-stat-sec"><div class="pt-sec-title">Verified Stat Differences</div>${[...diff.flatDiffs, ...diff.increasedDiffs].map(d => `<div class="pt-stat-row ${d.delta > 0 ? 'is-good' : 'is-bad'}">${d.delta > 0 ? '+' : ''}${d.delta}${d.isPct ? '% ' : ' '}${esc(d.key)}</div>`).join('')}</div>` : ''}
          ${!diff.added.length && !diff.removed.length && !diff.weaponSetChanged.length && !diff.attributeChanged.length && !diff.variantChanged.length ? '<div class="empty"><small>No changes made from the imported tree yet.</small></div>' : ''}
        `;
        return;
      }

      // Node Inspector or Default Spec Overview
      const node = selectedNodeId ? treeIndex.nodes.get(selectedNodeId) : null;
      if (!node) {
        const allocatedNodes = Object.keys(spec.allocated || {}).map(id => treeIndex.nodes.get(id)).filter(Boolean);
        const keystones = allocatedNodes.filter(n => n.isKeystone);
        const ascNotables = allocatedNodes.filter(n => n.ascendancyName && !n.isAscendancyStart && (n.isNotable || n.isMultipleChoice || n.isMultipleChoiceVariant || n.isOnlyWeaponSet));
        const notables = allocatedNodes.filter(n => n.isNotable && !n.ascendancyName);
        const sockets = allocatedNodes.filter(n => n.isJewelSocket);
        const summary = Engine.computeStatSummary(treeIndex, spec, spec.allocMode);
        const chipList = (arr, cls) => arr.map(n => `<button type="button" class="pt-overview-chip ${cls}" data-jump-node="${esc(n.id)}" data-jump-scope="${n.ascendancyName ? 'ascendancy' : 'main'}">${esc(n.name || `#${n.id}`)}</button>`).join('');
        box.innerHTML = `
          <div class="pt-node-head">
            <div class="pt-node-thumb">${esc((spec.characterClass || 'P').slice(0, 2).toUpperCase())}</div>
            <div>
              <div class="pt-node-kicker">SPEC OVERVIEW · ${esc(spec.characterClass || 'Class')}${spec.ascendancy ? ` · ${esc(spec.ascendancy)}` : ''}</div>
              <h4>${esc(spec.title || 'Active Passive Tree')}</h4>
              <div class="pt-node-status">${allocatedNodes.length} allocated nodes · ${summary.effectiveNodeCount} active</div>
            </div>
          </div>
          ${keystones.length ? `<div class="pt-stat-sec"><div class="pt-sec-title">Keystones (${keystones.length})</div><div class="pt-overview-chips">${chipList(keystones, 'is-ks')}</div></div>` : ''}
          ${ascNotables.length ? `<div class="pt-stat-sec"><div class="pt-sec-title">Ascendancy (${ascNotables.length})</div><div class="pt-overview-chips">${chipList(ascNotables, 'is-asc')}</div></div>` : ''}
          ${notables.length ? `<div class="pt-stat-sec"><div class="pt-sec-title">Notables (${notables.length})</div><div class="pt-overview-chips">${chipList(notables, '')}</div></div>` : ''}
          ${sockets.length ? `<div class="pt-stat-sec"><div class="pt-sec-title">Jewel Sockets (${sockets.length})</div><div class="pt-overview-chips">${chipList(sockets, 'is-ks')}</div></div>` : ''}
          ${summary.flatTotals.length ? `<div class="pt-stat-sec"><div class="pt-sec-title">Top Stats</div>${summary.flatTotals.slice(0, 5).map(s => `<div class="pt-stat-row">${esc(s.text)}</div>`).join('')}</div>` : ''}
        `;
        return;
      }

      const allocEntry = spec.allocated[node.id];
      const granted = spec.itemGranted?.[node.id];
      const stats = Engine.getNodeEffectiveStats(treeIndex, spec, node.id);
      const plan = !allocEntry ? Engine.findShortestPath(treeIndex, spec, node.id, spec.allocMode) : null;
      const refundPrev = allocEntry ? Engine.previewRefund(treeIndex, spec, node.id, spec.allocMode) : null;

      const statusText = allocEntry
        ? (allocEntry.weaponSets.length ? `Allocated · Weapon Set ${allocEntry.weaponSets.join(' + ')}` : 'Allocated · Shared')
        : granted
          ? `Item-Granted (${granted.sourceItemName})`
          : plan?.reachable
            ? `Reachable (${plan.pathNodeIds.length} nodes)`
            : (plan?.reason || 'Unreachable');

      const nodeIconPath = getNodeDisplayIconPath(node, spec);
      const nodeIconUrl = nodeIconPath ? canvasCtrl?.getResolvedIconUrl(nodeIconPath) : '';
      const thumbHtml = nodeIconUrl
        ? `<img src="${esc(nodeIconUrl)}" alt="">`
        : esc((node.name || 'N').slice(0, 2).toUpperCase());

      let optionsHtml = '';
      if (node.isAttribute && node.options?.length) {
        const curAttr = spec.attributeOverrides?.[node.id] || node.options[0].name;
        optionsHtml = `<div class="pt-node-opts"><div class="pt-sec-title">Attribute Selection</div><div class="pt-opt-pills">${node.options.map(o => {
          const locked = Array.isArray(o.unlockedBy) && o.unlockedBy.length && !o.unlockedBy.some(u => Boolean(spec.allocated[String(u)]));
          return `<button type="button" class="set-btn${o.name === curAttr ? ' active' : ''}" data-pt-attr="${esc(o.name)}" ${locked ? 'disabled title="Required node is not unlocked"' : ''}>${esc(o.name)}</button>`;
        }).join('')}</div></div>`;
      } else if (node.isMultipleChoiceVariant && node.options?.length) {
        const curEff = spec.variantOverrides?.[node.id];
        optionsHtml = `<div class="pt-node-opts"><div class="pt-sec-title">Variant Selection</div><div class="pt-opt-pills">${node.options.map(o => `<button type="button" class="set-btn${String(o.effectId) === String(curEff) ? ' active' : ''}" data-pt-variant="${esc(o.effectId)}">${esc(o.name)}</button>`).join('')}</div></div>`;
      } else if (node.isOnlyWeaponSet) {
        const curWs = allocEntry?.weaponSets || [];
        optionsHtml = `<div class="pt-node-opts"><div class="pt-sec-title">Weapon Set Assignment (Weapon Mastery)</div><div class="pt-opt-pills">${[1, 2, 3].map(w => `<button type="button" class="set-btn pt-ws-${w}${curWs.includes(w) ? ' active' : ''}" data-pt-ws-assign="${w}">Weapon ${w === 1 ? 'I' : w === 2 ? 'II' : 'III'}</button>`).join('')}</div></div>`;
      }

      let jewelHtml = '';
      if (node.isJewelSocket) {
        const assignedItemId = spec.jewelAssignments?.[node.id] || '';
        const jewelsList = currentJewelsProvider() || [];
        const assignedItem = jewelsList.find((j, idx) => String(j.id || `j-${idx}`) === String(assignedItemId) || (j.name && j.name.toLowerCase().replace(/[^a-z0-9]/g, '') === String(assignedItemId).replace(/-/g, '')) || String(j.nodeId || '') === String(node.id));
        const iconsMap = currentIconMapProvider() || {};
        const jewelIcon = assignedItem ? (iconsMap[(assignedItem.name || '').toLowerCase()] || iconsMap[(assignedItem.baseType || '').toLowerCase()] || '') : '';
        jewelHtml = `
          <div class="pt-node-jewel">
            <div class="pt-sec-title">Jewel Socket (#${esc(node.id)})</div>
            ${assignedItem ? `
              <div class="pt-jewel-card">
                ${jewelIcon ? `<img src="${esc(jewelIcon)}" alt="" width="34" height="34">` : ''}
                <div>
                  <strong>${esc(assignedItem.name || assignedItem.baseType)}</strong>
                  <small>${esc(assignedItem.baseType || 'Jewel')}</small>
                </div>
              </div>
              ${assignedItem.mods?.length ? `<div class="pt-jewel-mods">${assignedItem.mods.map(m => `<div>${esc(m)}</div>`).join('')}</div>` : ''}
            ` : `<small class="hint">No jewel socketed here.</small>`}
            ${jewelsList.length ? `
              <label class="pt-jewel-assign-lbl">Assign Build Jewel
                <select id="pt-jewel-assign-select">
                  <option value="">— Empty —</option>
                  ${jewelsList.map((j, idx) => {
                    const jKey = j.id || `j-${idx}`;
                    const sel = assignedItem === j || String(assignedItemId) === String(jKey);
                    return `<option value="${esc(jKey)}" ${sel ? 'selected' : ''}>${esc(j.name || j.baseType)}</option>`;
                  }).join('')}
                </select>
              </label>
            ` : ''}
          </div>`;
      }

      let actionHtml = '';
      if (!allocEntry) {
        if (plan?.reachable) {
          const pts = plan.costStandard > 0
            ? `${plan.costStandard} Passive`
            : plan.costAscendancy > 0
              ? `${plan.costAscendancy} Ascendancy`
              : 'Free Mastery';
          actionHtml = `<button type="button" class="primary compact-btn" id="pt-alloc-path-btn">${plan.pathNodeIds.length > 1 ? `Allocate Path (${plan.pathNodeIds.length} nodes · ${pts})` : `Allocate (${pts})`}</button>`;
        } else {
          actionHtml = `<button type="button" class="secondary compact-btn" disabled title="${esc(plan?.reason || 'Unreachable')}">${node.isAnointOnly ? 'Delirium Anoint Only' : 'Cannot Allocate'}</button>`;
        }
      } else if (node.type !== 'classStart' && node.type !== 'ascStart') {
        if (refundPrev?.canRefundSingle) {
          actionHtml = `<button type="button" class="secondary compact-btn" id="pt-refund-btn">Refund</button>`;
        } else if (refundPrev?.disconnectedIds?.length > 1) {
          actionHtml = `<button type="button" class="danger compact-btn" id="pt-refund-branch-btn">Refund Branch (${refundPrev.disconnectedIds.length} nodes)</button>`;
        }
      }

      box.innerHTML = `
        <div class="pt-node-head">
          <div class="pt-node-thumb">${thumbHtml}</div>
          <div>
            <div class="pt-node-kicker">${esc(formatNodeTypeBadge(node))}${node.ascendancyName ? ` · ${esc(node.ascendancyName)}` : ''}</div>
            <h4>${esc(node.name || `Node #${node.id}`)}</h4>
            <div class="pt-node-status">${esc(statusText)}</div>
          </div>
        </div>
        ${stats.length ? `<div class="pt-stat-sec"><div class="pt-sec-title">Node Modifiers</div>${stats.map(s => `<div class="pt-stat-row">${esc(s)}</div>`).join('')}</div>` : '<div class="pt-stat-sec"><small class="hint">No stat lines.</small></div>'}
        ${node.recipe?.length ? `<div class="pt-granted-note"><b>Delirium Anoint Oils:</b> ${esc(node.recipe.join(' + '))}</div>` : ''}
        ${node.flavourText ? `<blockquote class="pt-flavour">${esc(node.flavourText.replace(/\\n/g, '\n'))}</blockquote>` : ''}
        ${optionsHtml}
        ${jewelHtml}
        ${granted ? `<div class="pt-granted-note"><b>Item-Granted Passive:</b> Granted by ${esc(granted.sourceItemName)} (does not cost passive points).</div>` : ''}
        ${refundPrev && !refundPrev.canRefundSingle && refundPrev.disconnectedIds?.length > 1 ? `<div class="pt-branch-warn">${esc(refundPrev.reason)}</div>` : ''}
        <details class="insp-raw-details"><summary>Advanced Node Info</summary><div class="pt-adv-meta">Node ID: ${esc(node.id)} · Skill ID: ${esc(node.skill)} · Connections: ${node.neighbors.length}</div></details>
        <div class="pt-node-actions">
          ${actionHtml}
          <button type="button" class="secondary compact-btn" id="pt-copy-node-btn">Copy</button>
        </div>
      `;
    }

    function toggleInspectorCollapsed(forceState) {
      isInspectorCollapsed = forceState !== undefined ? forceState : !isInspectorCollapsed;
      $('pt-workspace')?.classList.toggle('is-insp-collapsed', isInspectorCollapsed);
      $('pt-toggle-inspector')?.classList.toggle('active', isInspectorCollapsed);
      setTimeout(() => canvasCtrl?.render(), 30);
    }

    function refreshCanvasAndInspector() {
      const spec = getActiveSpec();
      renderBudgetAndToolbar();
      renderInspector();
      const ctrl = ensureCanvas();
      if (ctrl && treeIndex && spec) {
        ctrl.setData(treeIndex, spec);
        ctrl.setJewelAssets(currentJewelsProvider(), currentIconMapProvider());
        const searchSet = new Set(searchHits.map(n => n.id));
        const reachableSet = new Set();
        for (const id of Object.keys(spec.allocated || {})) {
          const n = treeIndex.nodes.get(id);
          if (!n) continue;
          for (const adjId of n.neighbors) {
            if (!spec.allocated[adjId]) reachableSet.add(adjId);
          }
        }
        let compareSet = null;
        if (showCompareOverlay && spec.baseline && spec.baseline.treeVersion === spec.treeVersion) {
          const diff = Engine.compareSpecs(treeIndex, spec.baseline, spec);
          if (diff.compatible) {
            compareSet = { added: new Set(diff.added), removed: new Set(diff.removed) };
          }
        }
        ctrl.setViewState({
          viewMode: spec.allocMode,
          selectedId: selectedNodeId,
          previewPathIds: previewPlan?.pathNodeIds || [],
          searchMatches: searchSet,
          reachableSet,
          showMinimap,
          compareSet
        });
      }
    }

    function wireDomEvents() {
      const pane = $('planner-pane-passive');
      if (!pane || pane.dataset.ptWired) return;
      pane.dataset.ptWired = '1';

      $('pt-view-switcher')?.addEventListener('click', e => {
        const btn = e.target.closest('[data-tree-scope]');
        if (!btn) return;
        viewScope = btn.dataset.treeScope === 'ascendancy' ? 'ascendancy' : 'main';
        canvasCtrl?.setViewScope(viewScope);
        renderBudgetAndToolbar();
      });

      $('pt-spec-select')?.addEventListener('change', e => {
        activeSpecId = e.target.value;
        selectedNodeId = null;
        previewPlan = null;
        notifyChanged('Passive spec changed.');
      });

      $('pt-class-select')?.addEventListener('change', e => {
        const spec = getActiveSpec();
        if (!spec || !treeIndex) return;
        const prevAsc = spec.ascendancy;
        const res = Engine.setClassAndAscendancy(treeIndex, spec, e.target.value, '');
        if (res.ok) {
          viewScope = 'main';
          canvasCtrl?.setViewScope('main');
          canvasCtrl?.focusClassStart();
          notifyChanged(prevAsc ? `Class changed to ${e.target.value}.` : `Class: ${e.target.value}`);
        }
      });

      $('pt-asc-select')?.addEventListener('change', e => {
        const spec = getActiveSpec();
        if (!spec || !treeIndex) return;
        const nextAsc = e.target.value;
        const preview = Engine.previewClassOrAscendancyChange(treeIndex, spec, spec.characterClass, nextAsc);
        if (preview.lostAscIds.length > 0 && !confirm(`Changing Ascendancy will refund ${preview.lostAscIds.length} allocated Ascendancy node(s). Continue?`)) {
          e.target.value = spec.ascendancy || '';
          return;
        }
        const res = Engine.setClassAndAscendancy(treeIndex, spec, spec.characterClass, nextAsc);
        if (res.ok) notifyChanged(nextAsc ? `Ascendancy: ${nextAsc}` : 'Ascendancy removed.');
      });

      $('pt-mode-switcher')?.addEventListener('click', e => {
        const btn = e.target.closest('[data-alloc-mode]');
        const spec = getActiveSpec();
        if (!btn || !spec) return;
        spec.allocMode = Number(btn.dataset.allocMode) || 0;
        statSummaryMode = spec.allocMode;
        refreshCanvasAndInspector();
        deps.onChanged?.();
      });

      $('pt-undo-btn')?.addEventListener('click', () => {
        const spec = getActiveSpec();
        if (spec && Engine.undo(spec)) notifyChanged('Undone.');
      });
      $('pt-redo-btn')?.addEventListener('click', () => {
        const spec = getActiveSpec();
        if (spec && Engine.redo(spec)) notifyChanged('Redone.');
      });

      $('pt-toggle-inspector')?.addEventListener('click', () => toggleInspectorCollapsed());

      $('pt-more-btn')?.addEventListener('click', e => {
        e.stopPropagation();
        const menu = $('pt-more-menu');
        if (!menu) return;
        menu.hidden = !menu.hidden;
        $('pt-more-btn')?.setAttribute('aria-expanded', String(!menu.hidden));
      });
      document.addEventListener('click', e => {
        const menu = $('pt-more-menu');
        if (menu && !menu.hidden && !e.target.closest('.pt-more-wrap')) {
          menu.hidden = true;
          $('pt-more-btn')?.setAttribute('aria-expanded', 'false');
        }
      });

      // Resizable splitter between viewport and inspector
      const resizer = $('pt-resizer');
      const shell = $('pt-shell');
      if (resizer && shell) {
        let dragW = false;
        resizer.addEventListener('pointerdown', e => {
          dragW = true;
          resizer.classList.add('is-dragging');
          resizer.setPointerCapture?.(e.pointerId);
        });
        resizer.addEventListener('pointermove', e => {
          if (!dragW) return;
          const wsRect = $('pt-workspace')?.getBoundingClientRect();
          if (!wsRect) return;
          const nextW = Math.max(260, Math.min(460, Math.round(wsRect.right - e.clientX - 4)));
          shell.style.setProperty('--pt-insp-width', `${nextW}px`);
        });
        resizer.addEventListener('pointerup', e => {
          if (!dragW) return;
          dragW = false;
          resizer.classList.remove('is-dragging');
          resizer.releasePointerCapture?.(e.pointerId);
        });
      }

      $('pt-duplicate-spec')?.addEventListener('click', () => {
        $('pt-more-menu').hidden = true;
        const spec = getActiveSpec();
        if (!spec || !treeIndex) return;
        const copyId = String(Date.now());
        const cloned = Engine.createSpecState(treeIndex, {
          ...Engine.snapshotEditable(spec),
          id: copyId,
          title: `${spec.title} (Plan)`,
          treeVersion: spec.treeVersion,
          characterLevel: spec.characterLevel,
          itemGranted: spec.itemGranted,
          unresolvedNodes: spec.unresolvedNodes,
          baseline: spec.baseline
        });
        specs.push(cloned);
        activeSpecId = copyId;
        notifyChanged(`Created "${cloned.title}" as a new spec ✓`);
      });

      $('pt-reset-baseline')?.addEventListener('click', () => {
        $('pt-more-menu').hidden = true;
        const spec = getActiveSpec();
        if (!spec?.baseline || !treeIndex) return;
        if (!confirm('Reset current edits to the original imported Passive Tree state?')) return;
        Engine.pushUndo(spec, 'Reset to Imported');
        const restored = Engine.createSpecState(treeIndex, {
          ...spec.baseline,
          id: spec.id,
          title: spec.title,
          itemGranted: spec.itemGranted,
          baseline: spec.baseline
        });
        const idx = specs.findIndex(s => String(s.id) === String(spec.id));
        if (idx >= 0) specs[idx] = restored;
        notifyChanged('Reset to imported Passive Tree ✓');
      });

      $('pt-compare-toggle')?.addEventListener('click', () => {
        showCompareOverlay = !showCompareOverlay;
        if (showCompareOverlay) {
          inspectorTab = 'compare';
          if (isInspectorCollapsed) toggleInspectorCollapsed(false);
        }
        refreshCanvasAndInspector();
      });

      $('pt-export-pob')?.addEventListener('click', async () => {
        $('pt-more-menu').hidden = true;
        const spec = getActiveSpec();
        if (!spec || !treeIndex) return;
        const xml = Parser.serializeSpecToPobXml(spec, treeIndex);
        await navigator.clipboard.writeText(xml).catch(() => {});
        setStatusMessage('PoB2 <Spec> XML copied to clipboard ✓');
      });

      $('pt-fullscreen-btn')?.addEventListener('click', () => {
        isFullscreen = !isFullscreen;
        pane.classList.toggle('is-fullscreen', isFullscreen);
        $('pt-fullscreen-btn')?.classList.toggle('active', isFullscreen);
        setTimeout(() => canvasCtrl?.render(), 40);
      });

      $('pt-zoom-in')?.addEventListener('click', () => canvasCtrl?.zoomBy(1.25));
      $('pt-zoom-out')?.addEventListener('click', () => canvasCtrl?.zoomBy(0.8));
      $('pt-zoom-fit')?.addEventListener('click', () => canvasCtrl?.fitTree());
      $('pt-focus-alloc')?.addEventListener('click', () => canvasCtrl?.focusAllocated());
      $('pt-focus-start')?.addEventListener('click', () => canvasCtrl?.focusClassStart());
      $('pt-minimap-toggle')?.addEventListener('click', () => {
        showMinimap = !showMinimap;
        refreshCanvasAndInspector();
      });

      $('pt-search-input')?.addEventListener('input', e => {
        searchQuery = e.target.value || '';
        searchIdx = 0;
        recomputeSearch();
        refreshCanvasAndInspector();
      });
      $('pt-search-input')?.addEventListener('keydown', e => {
        if (e.key === 'Enter' && searchHits.length) {
          e.preventDefault();
          jumpToSearchMatch(searchIdx + (e.shiftKey ? -1 : 1));
        }
      });
      $('pt-search-filter')?.addEventListener('change', e => {
        searchFilter = e.target.value || 'all';
        searchIdx = 0;
        recomputeSearch();
        refreshCanvasAndInspector();
      });
      $('pt-search-prev')?.addEventListener('click', () => jumpToSearchMatch(searchIdx - 1));
      $('pt-search-next')?.addEventListener('click', () => jumpToSearchMatch(searchIdx + 1));
      $('pt-search-list-toggle')?.addEventListener('click', () => {
        const list = $('pt-search-results');
        if (list && searchHits.length) list.hidden = !list.hidden;
      });
      $('pt-search-clear')?.addEventListener('click', () => {
        searchQuery = '';
        if ($('pt-search-input')) $('pt-search-input').value = '';
        searchIdx = 0;
        recomputeSearch();
        refreshCanvasAndInspector();
      });

      $('pt-search-results')?.addEventListener('click', e => {
        const hitBtn = e.target.closest('[data-focus-node]');
        if (!hitBtn) return;
        const idx = Number(hitBtn.dataset.focusIdx || 0);
        $('pt-search-results').hidden = true;
        jumpToSearchMatch(idx);
        $('pt-search-results').hidden = true;
      });

      $('pt-inspector-tabs')?.addEventListener('click', e => {
        const tab = e.target.closest('[data-pt-insp]');
        if (!tab) return;
        inspectorTab = tab.dataset.ptInsp;
        renderInspector();
      });

      $('pt-inspector-body')?.addEventListener('click', async e => {
        const spec = getActiveSpec();
        if (!spec || !treeIndex) return;

        const jumpBtn = e.target.closest('[data-jump-node]');
        if (jumpBtn) {
          const targetScope = jumpBtn.dataset.jumpScope === 'ascendancy' ? 'ascendancy' : 'main';
          const jNode = treeIndex.nodes.get(String(jumpBtn.dataset.jumpNode));
          const staysInMainMedallion = viewScope === 'main' && jNode?.ascendancyName && jNode.ascendancyName === spec.ascendancy;
          if (!staysInMainMedallion && viewScope !== targetScope) {
            viewScope = targetScope;
            canvasCtrl?.setViewScope(viewScope);
          }
          selectedNodeId = jumpBtn.dataset.jumpNode;
          canvasCtrl?.focusNode(selectedNodeId, 0.145);
          refreshCanvasAndInspector();
          return;
        }

        if (e.target.closest('#pt-alloc-path-btn') && selectedNodeId) {
          const res = Engine.allocatePath(treeIndex, spec, selectedNodeId, spec.allocMode);
          if (res.ok) notifyChanged(`Allocated ${res.allocatedIds.length} node(s) ✓`);
          else setStatusMessage(res.reason);
          return;
        }
        if (e.target.closest('#pt-refund-btn') && selectedNodeId) {
          const res = Engine.refundNode(treeIndex, spec, selectedNodeId, spec.allocMode, false);
          if (res.ok) notifyChanged('Node refunded ✓');
          else setStatusMessage(res.reason);
          return;
        }
        if (e.target.closest('#pt-refund-branch-btn') && selectedNodeId) {
          const res = Engine.refundNode(treeIndex, spec, selectedNodeId, spec.allocMode, true);
          if (res.ok) notifyChanged(`Refunded ${res.removedIds.length}-node branch ✓`);
          else setStatusMessage(res.reason);
          return;
        }
        const attrBtn = e.target.closest('[data-pt-attr]');
        if (attrBtn && selectedNodeId) {
          const res = Engine.switchAttribute(treeIndex, spec, selectedNodeId, attrBtn.dataset.ptAttr);
          if (res.ok) notifyChanged(`Attribute: ${res.selected} ✓`);
          else setStatusMessage(res.reason);
          return;
        }
        const varBtn = e.target.closest('[data-pt-variant]');
        if (varBtn && selectedNodeId) {
          const res = Engine.switchVariant(treeIndex, spec, selectedNodeId, varBtn.dataset.ptVariant);
          if (res.ok) notifyChanged(`Variant: ${res.selected.name} ✓`);
          else setStatusMessage(res.reason);
          return;
        }
        const wsAssignBtn = e.target.closest('[data-pt-ws-assign]');
        if (wsAssignBtn && selectedNodeId) {
          const wNum = Number(wsAssignBtn.dataset.ptWsAssign);
          const curWs = spec.allocated[selectedNodeId]?.weaponSets || [];
          if (curWs.includes(wNum)) {
            const res = Engine.refundNode(treeIndex, spec, selectedNodeId, wNum, false);
            if (res.ok) notifyChanged(`Removed Weapon Set ${wNum} assignment.`);
            else setStatusMessage(res.reason);
          } else {
            const res = Engine.allocatePath(treeIndex, spec, selectedNodeId, wNum);
            if (res.ok) notifyChanged(`Assigned Weapon Mastery to Weapon Set ${wNum} ✓`);
            else setStatusMessage(res.reason);
          }
          return;
        }
        if (e.target.closest('#pt-copy-node-btn') && selectedNodeId) {
          const node = treeIndex.nodes.get(selectedNodeId);
          if (node) {
            const text = [`${node.name} (#${node.id})`, ...Engine.getNodeEffectiveStats(treeIndex, spec, node.id)].join('\n');
            await navigator.clipboard.writeText(text).catch(() => {});
            setStatusMessage('Node info copied to clipboard ✓');
          }
        }
      });

      $('pt-notes-wrap')?.addEventListener('click', e => {
        const jumpBtn = e.target.closest('[data-jump-node]');
        if (!jumpBtn) return;
        viewScope = 'ascendancy';
        canvasCtrl?.setViewScope('ascendancy');
        selectedNodeId = jumpBtn.dataset.jumpNode;
        inspectorTab = 'node';
        canvasCtrl?.focusNode(selectedNodeId, 0.16);
        refreshCanvasAndInspector();
      });

      $('pt-inspector-body')?.addEventListener('change', e => {
        const spec = getActiveSpec();
        if (!spec || !treeIndex) return;
        if (e.target.id === 'pt-stat-mode-select') {
          statSummaryMode = Number(e.target.value) || 0;
          renderInspector();
        } else if (e.target.id === 'pt-jewel-assign-select' && selectedNodeId) {
          const res = Engine.assignJewel(treeIndex, spec, selectedNodeId, e.target.value || '');
          if (res.ok) notifyChanged(e.target.value ? 'Jewel assigned ✓' : 'Jewel removed.');
        }
      });

      document.addEventListener('keydown', e => {
        if (!$('planner-pane-passive')?.classList.contains('active')) return;
        if (e.key === 'Escape') {
          if (isFullscreen) {
            isFullscreen = false;
            pane.classList.remove('is-fullscreen');
            $('pt-fullscreen-btn')?.classList.remove('active');
          }
          selectedNodeId = null;
          previewPlan = null;
          if ($('pt-search-results')) $('pt-search-results').hidden = true;
          refreshCanvasAndInspector();
        } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
          const spec = getActiveSpec();
          if (spec && document.activeElement?.tagName !== 'TEXTAREA' && document.activeElement?.tagName !== 'INPUT') {
            e.preventDefault();
            if (e.shiftKey ? Engine.redo(spec) : Engine.undo(spec)) notifyChanged(e.shiftKey ? 'Redone.' : 'Undone.');
          }
        } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
          const spec = getActiveSpec();
          if (spec && document.activeElement?.tagName !== 'TEXTAREA' && document.activeElement?.tagName !== 'INPUT') {
            e.preventDefault();
            if (Engine.redo(spec)) notifyChanged('Redone.');
          }
        }
      });
    }

    async function loadFromPlanner(plannerData, buildMeta, gearModel, jewelsProvider, iconMapProvider) {
      currentJewelsProvider = jewelsProvider || (() => []);
      currentIconMapProvider = iconMapProvider || (() => ({}));
      wireDomEvents();
      try {
        await ensureTreeLoaded();
      } catch (err) {
        setStatusMessage(`Failed to load Passive Tree data: ${err.message}`);
        return;
      }

      const savedSpecs = Array.isArray(plannerData?.passiveSpecs) ? plannerData.passiveSpecs : [];
      if (savedSpecs.length) {
        specs = savedSpecs.map((s, idx) => Engine.createSpecState(treeIndex, {
          ...s,
          id: s.id || String(idx + 1),
          characterClass: s.characterClass || buildMeta?.className || '',
          ascendancy: s.ascendancy !== undefined ? s.ascendancy : (buildMeta?.ascendancy || '')
        }));
        activeSpecId = String(plannerData.activePassiveSpecId || specs[0].id);
      } else {
        specs = [Engine.createSpecState(treeIndex, {
          id: '1',
          title: 'Main Passive Plan',
          characterClass: buildMeta?.className || 'Duelist',
          ascendancy: buildMeta?.ascendancy || ''
        })];
        activeSpecId = '1';
      }

      const spec = getActiveSpec();
      if (spec && gearModel) {
        const itemsWithSet = [
          ...Object.values(gearModel.primaryMap || {}).filter(Boolean).map(item => ({ item, weaponSets: [] })),
          ...(gearModel.jewels || []).map(item => ({ item, weaponSets: [] }))
        ];
        for (const ws of (gearModel.weaponSets || [])) {
          if (ws.id === 1) continue;
          for (const it of Object.values(ws.slots || {}).filter(Boolean)) {
            itemsWithSet.push({ item: it, weaponSets: [ws.id] });
          }
        }
        spec.itemGranted = Parser.extractItemGrantedPassives(itemsWithSet, treeIndex);
      }

      selectedNodeId = null;
      previewPlan = null;
      viewScope = 'main';
      recomputeSearch();
      refreshCanvasAndInspector();
      canvasCtrl?.setViewScope('main');
      canvasCtrl?.focusAllocated();
    }

    function onTabShown() {
      setTimeout(() => {
        if (treeIndex && getActiveSpec()) {
          refreshCanvasAndInspector();
          if (viewScope === 'main' && !canvasCtrl?.getMetrics()?.camX) {
            canvasCtrl?.focusAllocated();
          }
        }
      }, 40);
    }

    function exportToPlannerData() {
      const spec = getActiveSpec();
      const budget = (spec && treeIndex) ? Engine.computeBudget(treeIndex, spec) : null;
      return {
        activePassiveSpecId: activeSpecId,
        passiveSpecs: specs.map(s => ({
          id: s.id,
          title: s.title,
          treeVersion: s.treeVersion,
          versionMismatch: s.versionMismatch,
          characterClass: s.characterClass,
          ascendancy: s.ascendancy,
          characterLevel: s.characterLevel,
          questWeaponSetPoints: s.questWeaponSetPoints,
          allocMode: s.allocMode,
          allocated: s.allocated,
          attributeOverrides: s.attributeOverrides,
          variantOverrides: s.variantOverrides,
          jewelAssignments: s.jewelAssignments,
          itemGranted: s.itemGranted,
          unresolvedNodes: s.unresolvedNodes,
          baseline: s.baseline
        })),
        budget
      };
    }

    function getHeaderSummaryText() {
      const spec = getActiveSpec();
      if (!spec || !treeIndex) return 'Passive: —';
      const b = Engine.computeBudget(treeIndex, spec);
      return `${b.standardUsed}/${b.standardMax} Pts · ${b.ascUsed}/${b.ascMax} Asc`;
    }

    function getActiveKeystones() {
      const spec = getActiveSpec();
      if (!spec || !treeIndex) return [];
      const ks = [];
      for (const id of Object.keys(spec.allocated || {})) {
        const n = treeIndex.nodes.get(id);
        if (n?.isKeystone && n.name) ks.push(n.name);
      }
      return ks;
    }

    function selectSpecByTitle(title) {
      const target = String(title || '').trim().toLowerCase();
      if (!target || !specs.length) return false;
      const hit = specs.find(s => String(s.title || '').trim().toLowerCase() === target);
      if (!hit || hit.id === activeSpecId) return false;
      activeSpecId = hit.id;
      if (treeIndex) {
        const st = Engine.recomputeState(treeIndex, hit);
        hit.unresolvedNodes = st.unresolvedNodes;
      }
      selectedNodeId = null;
      previewPlan = null;
      recomputeSearch();
      refreshCanvasAndInspector();
      canvasCtrl?.focusAllocated();
      return true;
    }

    function getNodeInfo(id) {
      const n = treeIndex?.nodes?.get(String(id));
      if (!n) return null;
      return {
        id: String(id),
        name: n.name || '',
        isKeystone: Boolean(n.isKeystone),
        isNotable: Boolean(n.isNotable),
        isJewelSocket: Boolean(n.isJewelSocket),
        ascendancyName: n.ascendancyName || ''
      };
    }

    return {
      loadFromPlanner,
      onTabShown,
      selectSpecByTitle,
      exportToPlannerData,
      getHeaderSummaryText,
      getActiveKeystones,
      getNodeInfo,
      getStatSummary: () => (treeIndex && getActiveSpec()) ? Engine.computeStatSummary(treeIndex, getActiveSpec()) : null,
      getActiveSpec,
      getMetrics: () => canvasCtrl?.getMetrics() || null
    };
  }

  root.PoePassiveTreeUI = { createPassiveTreeWorkspace };
})(typeof globalThis !== 'undefined' ? globalThis : this);
