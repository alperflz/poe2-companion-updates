const $ = id => document.getElementById(id);
const api = window.poeCompanion;
const format = new Intl.NumberFormat('en-US', { maximumFractionDigits: 4 });
const isTr = () => window.PoeI18n?.getLanguage?.() === 'tr';
const tr = (en, trTxt) => (isTr() ? trTxt : en);

function modLabel(kind) {
  const trMap = {
    explicit: 'Explicit', implicit: 'Implicit', rune: 'Rün', augment: 'Rün',
    enchant: 'Enchant', fractured: 'Fractured', crafted: 'Crafted', desecrated: 'Desecrated', mutated: 'Mutated'
  };
  const enMap = {
    explicit: 'Explicit', implicit: 'Implicit', rune: 'Rune / Augment', augment: 'Rune / Augment',
    enchant: 'Enchant', fractured: 'Fractured', crafted: 'Crafted', desecrated: 'Desecrated', mutated: 'Mutated'
  };
  return (isTr() ? trMap[kind] : enMap[kind]) || kind;
}

function tierBadgeSpec(entry) {
  const kind = String(entry?.kind || entry?.id?.split('.')[0] || 'explicit').toLowerCase();
  const rawTier = String(entry?.tier || '').trim().toUpperCase();
  let label = rawTier;
  let affixCls = '';
  if (/^P\d*$/.test(rawTier) || entry?.affix === 'prefix') {
    affixCls = 'is-prefix';
    if (!label) label = 'P';
  } else if (/^S\d*$/.test(rawTier) || entry?.affix === 'suffix') {
    affixCls = 'is-suffix';
    if (!label) label = 'S';
  } else if (!label) {
    const shortKind = { implicit: 'I', rune: 'R', augment: 'R', enchant: 'E', bonded: 'B', crafted: 'C', desecrated: 'D', fractured: 'F' };
    label = shortKind[kind] || 'M';
  }
  const isT1 = /^[PS]1$/i.test(label);
  const kindCls = ['desecrated', 'fractured', 'implicit', 'crafted', 'rune', 'augment', 'bonded'].includes(kind) ? `is-${kind}` : '';
  const tipParts = [];
  if (affixCls === 'is-prefix') tipParts.push('Prefix');
  else if (affixCls === 'is-suffix') tipParts.push('Suffix');
  if (/^[PS]\d+$/i.test(label)) tipParts.push(`Tier ${label.slice(1)}`);
  if (entry?.affixName) tipParts.push(`"${entry.affixName}"`);
  if (entry?.modLevel) tipParts.push(`mLvl ${entry.modLevel}`);
  tipParts.push(modLabel(kind));
  if (Array.isArray(entry?.magnitudes) && entry.magnitudes.length) {
    tipParts.push(entry.magnitudes.map(m => `[${m.min}-${m.max}]`).join(' / '));
  }
  return { label, cls: ['tier-sq', affixCls, isT1 ? 'is-t1' : '', kindCls].filter(Boolean).join(' '), title: tipParts.join(' · ') };
}

function makeTierSquare(entry) {
  const spec = tierBadgeSpec(entry);
  const node = element('span', spec.label, spec.cls);
  if (spec.title) node.title = spec.title;
  return node;
}

const OVERLAY_HISTORY_KEY = 'poe2.overlay.history.v1';
function loadOverlayHistory() {
  try { return JSON.parse(localStorage.getItem(OVERLAY_HISTORY_KEY) || '[]'); } catch { return []; }
}
function saveOverlayHistoryItem(data) {
  if (!data?.raw || !data?.item) return;
  try {
    const it = data.item;
    const title = [it.name, it.type].filter(Boolean).join(' · ') || 'Item';
    const next = [{ raw: data.raw, title, rarity: it.rarity || '', level: it.level || 0, ts: Date.now() },
      ...loadOverlayHistory().filter(x => x.raw !== data.raw)].slice(0, 12);
    localStorage.setItem(OVERLAY_HISTORY_KEY, JSON.stringify(next));
  } catch {}
}
function renderOverlayHistory() {
  const panel = $('overlay-history-panel');
  if (!panel) return;
  const list = loadOverlayHistory();
  if (!list.length) {
    panel.innerHTML = `<div class="overlay-hist-row"><small>${esc(tr('No recent searches in this session.', 'Henüz arama geçmişi yok.'))}</small></div>`;
    return;
  }
  panel.replaceChildren(...list.map(entry => {
    const btn = element('button', null, 'overlay-hist-row');
    btn.type = 'button';
    btn.append(
      element('strong', entry.title),
      element('small', [entry.level ? `iLv ${entry.level}` : '', formatAge(new Date(entry.ts).toISOString())].filter(Boolean).join(' · '))
    );
    btn.onclick = () => {
      panel.hidden = true;
      reload({ raw: entry.raw });
    };
    return btn;
  }));
}
function escapeHtmlStr(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
const esc = escapeHtmlStr;

let state;
let rows = [];
let busy = false;
let link;
let searched;
let dirty = false;
let searchId = 0;
let automaticSearch;
let currentResults;
let searchPhase = 'ready';
let overlayRates = null;
let viewMode = localStorage.getItem('poe2.overlay.viewMode') === 'compact' ? 'compact' : 'cards';

let weaponDpsState = null;

function resolveFallbackItemArt(item) {
  const hint = `${item?.itemClass || ''} ${item?.type || ''} ${item?.name || ''}`.trim();
  if (window.PoeEquipmentIcons?.getSlotPlaceholderSvg) {
    return window.PoeEquipmentIcons.getSlotPlaceholderSvg(hint);
  }
  return '';
}

function buildWeaponDpsSection(item) {
  const cs = item?.combatSummary || {};
  const values = {
    dps: Number(cs.totalDps) || 0,
    pdps: Number(cs.pdps) || 0,
    edps: Number(cs.edps) || 0
  };
  if (!values.dps && !values.pdps && !values.edps && !cs.aps) {
    weaponDpsState = null;
    return null;
  }

  const section = element('section', null, 'stat-group');
  section.dataset.modGroup = 'weapon_dps';
  section.append(element('h3', tr('Weapon DPS', 'Silah DPS')));

  const row = element('div', null, 'stat-row mod-kind-dps is-dps-row');
  const label = element('label');
  const box = element('input');
  box.type = 'checkbox';
  box.id = 'dps-box';
  box.checked = false;

  const badge = element('span', 'DPS', 'tier-sq is-dps');
  const wording = element('span', null, 'stat-wording');
  const pillsWrap = element('span', null, 'dps-kind-pills');
  pillsWrap.setAttribute('role', 'group');

  const kinds = [
    ['dps', tr('Total', 'Toplam')],
    ['pdps', tr('Phys', 'Fiziksel')],
    ['edps', tr('Ele', 'Elemental')]
  ];
  const pillButtons = [];
  for (const [k, text] of kinds) {
    const btn = element('button', text, 'dps-pill' + (k === 'dps' ? ' is-active' : ''));
    btn.type = 'button';
    btn.dataset.dpsKind = k;
    pillButtons.push(btn);
    pillsWrap.append(btn);
  }

  const hint = element('small', '');
  wording.append(pillsWrap, hint);
  label.append(box, badge, wording);

  const bounds = element('div', null, 'bounds');
  const min = element('input');
  const max = element('input');
  min.type = max.type = 'number';
  min.min = max.min = '0';
  min.step = max.step = '1';
  min.id = 'dps-min';
  max.id = 'dps-max';
  min.placeholder = 'Min';
  max.placeholder = 'Max';
  min.disabled = max.disabled = true;
  bounds.append(min, max);

  row.append(label, bounds);
  section.append(row);

  weaponDpsState = { kind: 'dps', values, box, min, max, hint, pillButtons };

  const syncDpsUi = (fillMin = false) => {
    const val = weaponDpsState.values[weaponDpsState.kind] || 0;
    const lblMap = { dps: tr('Total DPS', 'Toplam DPS'), pdps: tr('Phys DPS', 'Fiziksel DPS'), edps: tr('Ele DPS', 'Elemental DPS') };
    const q20Part = weaponDpsState.kind === 'dps' && cs.q20TotalDps ? ` · Q20: ${cs.q20TotalDps}` : '';
    hint.textContent = `${val} ${lblMap[weaponDpsState.kind]}${q20Part}`;
    min.placeholder = val > 0 ? String(val) : 'Min';
    for (const b of pillButtons) b.classList.toggle('is-active', b.dataset.dpsKind === weaponDpsState.kind);
    min.disabled = max.disabled = !box.checked;
    if (fillMin && val > 0) min.value = String(val);
  };
  syncDpsUi(false);

  box.addEventListener('change', () => {
    min.disabled = max.disabled = !box.checked;
    if (box.checked && !min.value) {
      const val = weaponDpsState.values[weaponDpsState.kind] || 0;
      if (val > 0) min.value = String(val);
    }
    markDirty();
  });
  for (const btn of pillButtons) {
    btn.addEventListener('click', event => {
      event.preventDefault();
      event.stopPropagation();
      weaponDpsState.kind = btn.dataset.dpsKind;
      box.checked = true;
      syncDpsUi(true);
      markDirty();
    });
  }
  min.addEventListener('input', markDirty);
  max.addEventListener('input', markDirty);

  return section;
}

function updateRateStrip() {
  const strip = $('overlay-rate-strip');
  if (!strip) return;
  const r = overlayRates?.ratios;
  if (!r || !r.divineExalted) { strip.hidden = true; return; }
  const divCh = r.divineChaos ? ` ≈ ${Number(r.divineChaos).toFixed(1)} Chaos` : '';
  strip.textContent = `1 Div${divCh} ≈ ${Math.round(r.divineExalted)} Ex`;
  strip.title = overlayRates.source || '';
  strip.hidden = false;
}

async function refreshOverlayRates(league) {
  if (!api?.getExchangeRates) return;
  try {
    const res = await api.getExchangeRates(league);
    if (res?.ok && res?.ratios) {
      overlayRates = res;
      updateRateStrip();
    }
  } catch {}
}

function formatApproxValue(amount, currency) {
  const r = overlayRates?.ratios;
  if (!r || !Number.isFinite(amount)) return '';
  const lc = String(currency || '').toLowerCase();
  const divEx = Number(r.divineExalted) || 340;
  const chEx = Number(r.chaosExalted) || 14;
  if (lc.includes('divine')) {
    return `~${Math.round(amount * divEx)} Ex`;
  }
  if (lc.includes('chaos') && amount * chEx >= divEx * 0.4) {
    return `~${(amount * chEx / divEx).toFixed(2)} Div`;
  }
  if (lc.includes('exalt') && amount >= chEx * 2) {
    return amount >= divEx ? `~${(amount / divEx).toFixed(2)} Div` : `~${(amount / chEx).toFixed(1)} Chaos`;
  }
  return '';
}

function setViewMode(mode, rerender = true) {
  viewMode = mode === 'compact' ? 'compact' : 'cards';
  localStorage.setItem('poe2.overlay.viewMode', viewMode);
  $('listings').classList.toggle('listings-compact', viewMode === 'compact');
  $('view-cards').setAttribute('aria-pressed', String(viewMode === 'cards'));
  $('view-compact').setAttribute('aria-pressed', String(viewMode === 'compact'));
  if (rerender && currentResults && !dirty) {
    const savedListings = [...(currentResults.listings || [])];
    const snapshot = { ...currentResults, listings: savedListings };
    currentResults = { ...snapshot, listings: [] };
    $('listings').replaceChildren();
    appendListings(snapshot);
  }
}

const CURRENCY_FILTER_KEYS = {
  'exalted orb': 'exalted',
  'divine orb': 'divine',
  'chaos orb': 'chaos'
};

function showSkeletons(count = 3) {
  const items = [];
  for (let i = 0; i < count; i++) {
    const li = element('li', null, 'listing listing-skeleton');
    li.setAttribute('aria-hidden', 'true');
    li.innerHTML = '<div class="skel-bar skel-title"></div><div class="skel-bar skel-row"></div><div class="skel-bar skel-row short"></div>';
    items.push(li);
  }
  $('listings').replaceChildren(...items);
}

function setSearchPhase(phase) {
  searchPhase = phase;
  $('workspace').dataset.phase = phase;
  $('search-state').textContent = ({
    ready: tr('Ready to search', 'Aramaya hazır'),
    loading: tr('Searching Trade…', 'Trade aranıyor…'),
    dirty: tr('Filters changed', 'Filtreler değişti'),
    current: tr('Results up to date', 'Sonuçlar güncel'),
    failed: tr('Search failed', 'Arama başarısız')
  })[phase];
}

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function icon(name) {
  const node = element('span', null, 'ui-icon icon-' + name);
  node.setAttribute('aria-hidden', 'true');
  return node;
}

const modifierGroups = [
  ['implicit', 'Implicit'], ['augment', 'Runes & augments'], ['bonded', 'Bonded'],
  ['affix', 'Affixes'], ['other', 'Other modifiers'], ['unmapped', 'Unmatched modifiers']
];

function modifierGroup(stat) {
  if (stat && stat.id === undefined && stat.state === undefined && stat.reason) return 'unmapped';
  const kind = stat.kind || stat.id?.split('.')[0];
  if (kind === 'bonded' || /^Bonded\s*:/i.test(stat.text)) return 'bonded';
  if (kind === 'implicit') return 'implicit';
  if (kind === 'rune' || kind === 'augment') return 'augment';
  return ['explicit', 'desecrated', 'fractured', 'crafted', 'mutated'].includes(kind) ? 'affix' : 'other';
}

function groupModifiers(entries, statOf = entry => entry) {
  const groups = new Map(modifierGroups.map(([key]) => [key, []]));
  for (const entry of entries) groups.get(modifierGroup(statOf(entry))).push(entry);
  return modifierGroups.flatMap(([key, title]) => {
    const values = groups.get(key);
    return values.length ? [{ key, title, values }] : [];
  });
}

function groupedStats(entries, statOf, render, list = false) {
  return groupModifiers(entries, statOf).map(({ key, title, values }) => {
    const trTitles = {
      implicit: tr('Implicit', 'Taban (Implicit)'),
      augment: tr('Runes & Augments', 'Rün & Soket'),
      bonded: tr('Bonded', 'Bonded'),
      affix: tr('Affixes', 'Statlar (Prefix / Suffix)'),
      other: tr('Other Modifiers', 'Diğer Statlar'),
      unmapped: tr('Not Added to Search (Unmatched)', 'Aramaya eklenemeyen statlar')
    };
    const section = element('section', null, 'stat-group');
    section.dataset.modGroup = key;
    section.append(element('h3', trTitles[key] || title));
    const content = list ? element('ul') : section;
    content.append(...values.map(render));
    if (list) section.append(content);
    return section;
  });
}

function combinedText(components) {
  return components?.map(value => format.format(value)).join(' + ');
}

function showNotice(message) {
  $('notice').textContent = message || '';
  $('notice').hidden = !message;
}

function updateSelection(changed = true) {
  if (changed) markDirty();
  const selected = rows.filter(row => row.box.checked).length;
  const selectable = rows.filter(row => !row.box.disabled).length;
  $('selected-count').textContent = `${selected} / ${selectable} ${tr('selected', 'seçili')}`;
  $('search-label').textContent = busy ? tr('Searching…', 'Aranıyor…') : searchPhase === 'dirty' ? tr('Apply filters', 'Filtreleri uygula') :
    searchPhase === 'failed' ? tr('Retry search', 'Tekrar ara') : selected
      ? tr(`Search with ${selected} ${selected === 1 ? 'stat' : 'stats'}`, `${selected} stat ile ara`)
      : tr('Search without stat filters', 'Statsız ara');
  const previous = $('minimum').value;
  const options = [new Option(selected ? `${tr('All selected', 'Tümü seçili')} (${selected}/${selected})` : tr('No stat filters', 'Stat filtresi yok'), 'all')];
  for (let i = selected - 1; i > 0; i--) options.push(new Option(`${tr('At least', 'En az')} ${i} / ${selected}`, String(i)));
  $('minimum').replaceChildren(...options);
  if (options.some(option => option.value === previous)) $('minimum').value = previous;
  $('minimum').disabled = selected < 2;
  const quick = [5, 4].filter(value => value < selected).map(value => {
    const button = element('button', `${value}/${selected}`, 'quiet');
    button.type = 'button';
    button.disabled = busy;
    button.onclick = () => {
      $('minimum').value = String(value);
      search();
    };
    return button;
  });
  $('quick-matches').replaceChildren(...quick);
  $('quick-matches').hidden = !quick.length;
}

function markDirty() {
  clearTimeout(automaticSearch);
  if (!searched) {
    $('price-status').textContent = tr('Ready. Search to apply these filters.', 'Hazır. Filtreleri uygulamak için ara.');
    return;
  }
  searchId++;
  busy = false;
  dirty = true;
  setSearchPhase('dirty');
  $('search').disabled = false;
  $('search-label').textContent = tr('Apply filters', 'Filtreleri uygula');
  $('load-more').hidden = true;
  $('page-notice').hidden = true;
  $('price-status').textContent = currentResults?.listings.length
    ? tr('Previous results · apply filters to refresh', 'Önceki sonuçlar · yenilemek için filtreleri uygulayın')
    : tr('Apply filters to search again.', 'Tekrar aramak için filtreleri uygulayın.');
  $('trade-link').hidden = !state?.item;
}

function statRow(stat, index) {
  const kind = stat.kind || stat.id?.split('.')[0] || 'explicit';
  const row = element('div', null, 'stat-row mod-kind-' + kind);
  const label = element('label');
  const box = element('input');
  box.type = 'checkbox';
  box.disabled = !stat.id;
  box.checked = Boolean(stat.id);

  const tierNode = makeTierSquare(stat);
  const text = element('span', stat.text, 'stat-wording');
  const parts = combinedText(stat.components);
  const tiersLabel = stat.tiers?.length > 1 ? stat.tiers.join(' + ') : '';
  const hint = stat.id
    ? [stat.local && tr('Local', 'Yerel'), tiersLabel && `Tier ${tiersLabel}`, parts && `${tr('Combined', 'Birleşik')} ${parts}`].filter(Boolean).join(' · ')
    : (stat.reason && stat.reason !== 'Multiple Trade stats matched' ? stat.reason : tr('Not matched', 'Eşleşmedi'));
  if (hint) text.append(element('small', hint, parts ? 'combined' : undefined));
  label.append(box, tierNode, text);
  row.append(label);
  let min;
  let max;
  if (stat.numeric) {
    const bounds = element('div', null, 'bounds');
    [min, max] = ['Min', 'Max'].map(bound => {
      const input = element('input');
      input.type = 'number';
      input.step = 'any';
      input.id = bound.toLowerCase() + '-' + index;
      input.placeholder = '—';
      input.setAttribute('aria-label', stat.text + ' ' + bound);
      input.addEventListener('input', markDirty);
      bounds.append(input);
      return input;
    });
    if (stat.roll !== undefined && stat.roll > 0 && !/\b(reduced|less|slower)\b/i.test(stat.text)) min.value = stat.roll;
    row.append(bounds);
  }
  box.addEventListener('change', () => {
    if (min) min.disabled = max.disabled = !box.checked;
    updateSelection();
  });
  return { row, box, stat, min, max };
}

function renderItem(data) {
  searchId++;
  clearTimeout(automaticSearch);
  state = data;
  setSearchPhase('ready');
  busy = false;
  dirty = false;
  searched = false;
  link = null;
  currentResults = null;
  $('load-more').hidden = true;
  $('page-notice').hidden = true;
  $('raw').value = data.raw || '';
  const notesBox = $('raw-item-notes');
  if (notesBox) {
    notesBox.replaceChildren();
    if (data.item?.usageHint) {
      notesBox.append(element('p', data.item.usageHint, 'raw-usage-hint'));
    }
    if (data.item?.flavourText) {
      notesBox.append(element('p', data.item.flavourText, 'raw-flavour-text'));
    }
    notesBox.hidden = !notesBox.childElementCount;
  }
  $('raw-box').open = Boolean(data.error && !data.error.startsWith('Capture ·'));
  $('workspace').hidden = !data.item;
  $('league-field').hidden = !data.item;
  $('item-name').textContent = 'Price check';
  $('item-meta').textContent = '';
  $('item-special').hidden = true;
  document.body.dataset.rarity = '';
  showNotice(data.error || (data.loading ? 'Loading item and Trade catalogue…' :
    data.item?.warning || (data.item?.bundledStats ? 'Using the bundled Trade stat catalogue.' : '')));
  if (!data.item) return;
  const item = data.item;
  document.body.dataset.rarity = String(item.rarity || '').toLowerCase();
  $('item-name').textContent = item.type;
  $('item-special').textContent = item.name;
  $('item-special').hidden = !item.name;
  $('item-meta').textContent = [item.itemClass, item.level && 'iLvl ' + item.level, item.sockets && `${item.sockets}S`, item.rarity,
    item.unidentified && tr('Unidentified', 'Tanımsız')].filter(Boolean).join(' · ');
  if (item.corrupted) $('item-meta').append(element('span', 'Corrupted', 'corrupted'));
  const heroMetrics = $('hero-metrics');
  if (heroMetrics) {
    const cs = item.combatSummary || {};
    const metricParts = [];
    if (cs.totalDps) {
      const split = [cs.pdps && `${cs.pdps}p`, cs.edps && `${cs.edps}e`, cs.cdps && `${cs.cdps}c`].filter(Boolean).join(' / ');
      metricParts.push(`${cs.totalDps} DPS${split ? ` (${split})` : ''}`);
    }
    if (cs.q20TotalDps) metricParts.push(`Q20: ${cs.q20TotalDps}`);
    if (cs.aps) metricParts.push(`${cs.aps} APS`);
    if (cs.ar) metricParts.push(`AR ${cs.ar}`);
    if (cs.ev) metricParts.push(`EV ${cs.ev}`);
    if (cs.es) metricParts.push(`ES ${cs.es}`);
    if (cs.quality) metricParts.push(`Q+${cs.quality}%`);
    heroMetrics.textContent = metricParts.join(' · ');
    heroMetrics.hidden = !metricParts.length;
  }
  saveOverlayHistoryItem(data);
  if ($('overlay-history-panel') && !$('overlay-history-panel').hidden) renderOverlayHistory();
  const iconEl = $('item-icon');
  if (iconEl) {
    const fallbackArt = resolveFallbackItemArt(item);
    const qName = item.rarity === 'unique' && item.name ? item.name : item.type;
    const bundledArt = window.PoeEquipmentIcons?.findItemIcon?.(qName, item.rarity) || '';
    iconEl.referrerPolicy = 'no-referrer';
    iconEl.dataset.isFallback = bundledArt ? '0' : '1';
    iconEl.src = bundledArt || fallbackArt;
    iconEl.onerror = () => {
      iconEl.onerror = null;
      iconEl.dataset.isFallback = '1';
      iconEl.src = fallbackArt;
    };
    if (!bundledArt && api?.resolveBuildIcons) {
      const qKind = item.rarity === 'unique' ? 'unique' : 'base';
      api.resolveBuildIcons([{ name: qName, kind: qKind }]).then(res => {
        const ic = res?.icons?.[String(qName).toLowerCase()];
        if (ic && !/\/(?:SkillIcons|passives)\//i.test(ic) && $('item-icon')) {
          $('item-icon').dataset.isFallback = '0';
          $('item-icon').src = ic;
        }
      }).catch(() => {});
    }
  }
  refreshOverlayRates(item.league);
  const leagues = item.leagues.length ? item.leagues : [
    { id: item.league, text: item.league }, { id: 'Standard', text: 'Standard' },
    { id: 'HC Conquerors of Wraeclast', text: 'HC Conquerors of Wraeclast' }, { id: 'Hardcore', text: 'Hardcore' }
  ];
  $('league').replaceChildren(...[...new Map(leagues.map(league => [league.id, league])).values()].map(league => new Option(league.text, league.id)));
  $('league').value = item.league;
  rows = item.stats.map(statRow);
  const selectable = rows.some(row => !row.box.disabled);
  const dpsSection = buildWeaponDpsSection(item);
  const grouped = groupedStats(rows, ({ stat }) => stat, ({ row }) => row);
  $('stats').replaceChildren(...(dpsSection ? [dpsSection, ...grouped] : grouped));
  if (!rows.length && !dpsSection) $('stats').append(element('p', 'No modifiers in the item text.'));
  $('stat-actions').hidden = !selectable && !dpsSection;
  $('minimum').value = 'all';
  $('currency').value = '';
  $('min-price').value = '';
  $('max-price').value = '';
  const hasRarity = ['normal', 'magic', 'rare', 'unique'].includes(item.rarity);
  $('corruption-filter').disabled = !hasRarity;
  $('corruption-filter').value = hasRarity ? (item.corrupted ? 'true' : 'false') : 'any';
  $('rarity-filter').disabled = !hasRarity;
  $('rarity-filter').value = '';
  $('min-level').value = '';
  $('min-level').placeholder = item.level ? String(item.level) : 'Any';
  if ($('min-sockets')) {
    $('min-sockets').value = '';
    const anyOpt = $('min-sockets').options[0];
    if (anyOpt) anyOpt.textContent = item.sockets ? `${tr('Any', 'Hepsi')} (${item.sockets}S)` : tr('Any', 'Hepsi');
  }
  $('scope').textContent = '';
  $('applied').open = false;
  $('applied').hidden = true;
  $('search').disabled = false;
  $('trade-link').hidden = !data?.item;
  $('listings').replaceChildren();
  $('estimates').replaceChildren();
  document.querySelector('.filter-scroll').scrollTop = 0;
  document.querySelector('.listing-scroll').scrollTop = 0;
  updateSelection(false);
  if (selectable || !rows.length) {
    $('price-status').textContent = tr('Ready to search…', 'Aramaya hazır…');
    automaticSearch = setTimeout(search, 120);
  }
  else $('price-status').textContent = tr('No modifiers could be matched. You can search by item only.', 'Eşleşen stat yok. Yalnızca eşya tabanıyla arayabilirsiniz.');
}

function renderApplied(applied) {
  const { stats, minimum, league, type, name, rarity, corruption, level, sockets, dpsFilter, currency } = applied;
  $('scope').textContent = stats.length ? `${minimum} / ${stats.length} ${tr('stats required', 'stat zorunlu')}` : tr('No stat filters', 'Stat filtresi yok');
  $('applied').hidden = false;
  const dpsLbl = ({ dps: 'DPS', pdps: 'pDPS', edps: 'eDPS' })[dpsFilter?.kind] || 'DPS';
  const dpsTag = dpsFilter
    ? [dpsLbl, Number.isFinite(dpsFilter.min) && `≥ ${dpsFilter.min}`, Number.isFinite(dpsFilter.max) && `≤ ${dpsFilter.max}`].filter(Boolean).join(' ')
    : '';
  $('applied-base').textContent = [
    type, name, rarity, league, corruption === 'true' ? 'Corrupted' : corruption === 'false' ? tr('Uncorrupted', 'Corrupted Değil') : '',
    level && 'iLvl ≥ ' + level, sockets && `${tr('Sockets ≥', 'Rün Slotu ≥')} ${sockets}`, dpsTag, currency, applied.market === 'securable' ? tr('Instant buyout', 'Anında Alım') : tr('All available', 'Tüm İlanlar')
  ].filter(Boolean).join(' · ');
  $('applied-stats').replaceChildren(...stats.map(({ text, id, value, components, negated }) => {
    const kind = id.split('.')[0];
    const dispMin = negated ? (Number.isFinite(value?.max) ? -value.max : undefined) : value?.min;
    const dispMax = negated ? (Number.isFinite(value?.min) ? -value.min : undefined) : value?.max;
    const label = [modLabel(kind),
      combinedText(components),
      Number.isFinite(dispMin) && 'Min ' + format.format(dispMin),
      Number.isFinite(dispMax) && 'Max ' + format.format(dispMax)].filter(Boolean).join(' · ');
    const row = element('li', text);
    row.append(element('small', label));
    return row;
  }));
  $('applied-stats').hidden = !stats.length;
}

function comparisonValues(stat) {
  const min = stat.range?.min;
  const max = stat.range?.max;
  const bounds = [
    Number.isFinite(min) && '≥' + format.format(min),
    Number.isFinite(max) && '≤' + format.format(max)
  ].filter(Boolean).join(' ');
  const listed = Number.isFinite(stat.roll) ? format.format(stat.roll) :
    ({ missing: tr('Missing', 'Yok'), unverified: tr('Unknown', 'Bilinmiyor'), matched: tr('Present', 'Mevcut') })[stat.state] || '—';
  // A difference is a distance to the requested bound, not a modifier-quality score.
  const baseline = stat.roll > max ? max : Number.isFinite(min) ? min : max;
  const delta = Number.isFinite(stat.roll) && Number.isFinite(baseline) ? stat.roll - baseline : null;
  const beneficial = stat.state === 'matched' && delta > 0 && Number.isFinite(min) && !Number.isFinite(max) &&
    (stat.negated || !/\b(reduced|less|slower)\b/i.test(stat.text));
  return { bounds: bounds || tr('Present', 'Mevcut'), listed, delta: delta === null ? '—' : (delta > 0 ? '+' : '') + format.format(delta), beneficial };
}

const CURRENCY_ICONS = {
  'divine orb': 'divine.png', divine: 'divine.png',
  'chaos orb': 'chaos.png', chaos: 'chaos.png',
  'greater chaos orb': 'greater-chaos-orb.png', 'greater-chaos-orb': 'greater-chaos-orb.png',
  'perfect chaos orb': 'perfect-chaos-orb.png', 'perfect-chaos-orb': 'perfect-chaos-orb.png',
  'exalted orb': 'exalted.png', exalted: 'exalted.png',
  'greater exalted orb': 'greater-exalted-orb.png', 'greater-exalted-orb': 'greater-exalted-orb.png',
  'perfect exalted orb': 'perfect-exalted-orb.png', 'perfect-exalted-orb': 'perfect-exalted-orb.png',
  'mirror of kalandra': 'mirror.png', mirror: 'mirror.png',
  'vaal orb': 'vaal.png', vaal: 'vaal.png',
  'regal orb': 'regal.png', regal: 'regal.png',
  'greater regal orb': 'greater-regal-orb.png', 'greater-regal-orb': 'greater-regal-orb.png',
  'perfect regal orb': 'perfect-regal-orb.png', 'perfect-regal-orb': 'perfect-regal-orb.png',
  'orb of alchemy': 'alch.png', alch: 'alch.png',
  'orb of annulment': 'annul.png', annul: 'annul.png',
  'orb of chance': 'chance.png', chance: 'chance.png',
  'orb of transmutation': 'transmute.png', transmute: 'transmute.png',
  'greater orb of transmutation': 'greater-orb-of-transmutation.png',
  'perfect orb of transmutation': 'perfect-orb-of-transmutation.png',
  'orb of augmentation': 'aug.png', aug: 'aug.png',
  'greater orb of augmentation': 'greater-orb-of-augmentation.png',
  'perfect orb of augmentation': 'perfect-orb-of-augmentation.png',
  'fracturing orb': 'fracturing-orb.png', 'fracturing-orb': 'fracturing-orb.png',
  "hinekora's lock": 'hinekoras-lock.png', 'hinekoras-lock': 'hinekoras-lock.png',
  "artificer's orb": 'artificers.png', artificers: 'artificers.png',
  "gemcutter's prism": 'gcp.png', gcp: 'gcp.png',
  "glassblower's bauble": 'bauble.png', bauble: 'bauble.png',
  "lesser jeweller's orb": 'lesser-jewellers-orb.png',
  "greater jeweller's orb": 'greater-jewellers-orb.png',
  "perfect jeweller's orb": 'perfect-jewellers-orb.png',
  'scroll of wisdom': 'wisdom.png', wisdom: 'wisdom.png',
  "armourer's scrap": 'scrap.png', scrap: 'scrap.png',
  "blacksmith's whetstone": 'whetstone.png', whetstone: 'whetstone.png',
  "arcanist's etcher": 'etcher.png', etcher: 'etcher.png'
};

function currencyOrb(currency) {
  const key = String(currency || '').trim().toLowerCase();
  const file = CURRENCY_ICONS[key];
  if (file) {
    const img = element('img', null, 'currency-icon');
    img.src = '../assets/currency/' + file;
    img.alt = '';
    img.setAttribute('aria-hidden', 'true');
    return img;
  }
  let tone = 'chaos';
  if (key.includes('divine')) tone = 'divine';
  else if (key.includes('exalt')) tone = 'exalted';
  else if (key.includes('mirror')) tone = 'mirror';
  else if (key.includes('vaal')) tone = 'vaal';
  else if (key.includes('regal')) tone = 'regal';
  else if (key.includes('alch')) tone = 'alchemy';
  else if (key.includes('annul')) tone = 'annul';
  const badge = element('span', null, `currency-orb currency-${tone}`);
  badge.setAttribute('aria-hidden', 'true');
  return badge;
}

function formatAge(iso) {
  if (!iso) return '';
  const seconds = Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / 1000));
  if (!Number.isFinite(seconds)) return '';
  if (seconds < 60) return tr('just now', 'az önce');
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return tr(`${minutes}m ago`, `${minutes}dk önce`);
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return tr(`${hours}h ago`, `${hours}sa önce`);
  const days = Math.floor(hours / 24);
  return tr(`${days}d ago`, `${days}g önce`);
}

function showEmptyListings() {
  const card = element('li', null, 'listing-empty');
  card.append(
    element('strong', tr('No matching listings found', 'Eşleşen ilan bulunamadı')),
    element('p', tr('Try lowering required matches, relaxing Min rolls (-10% / -20%), or setting Corrupted to Any.', 'Gerekli stat sayısını azaltın, -10% / -20% esnetin veya Corrupted filtresini "Hepsi" yapın.'))
  );
  $('listings').replaceChildren(card);
}

function renderComparison(stats, open, priceText, currency) {
  const comparison = element('details', null, 'stat-comparison');
  comparison.open = open;
  const summary = element('summary', null, 'listing-summary');
  summary.append(icon('chevron-right'));
  const matches = stats.filter(stat => stat.state === 'matched').length;
  const unverified = stats.filter(stat => stat.state === 'unverified').length;
  const countText = unverified
    ? `${matches} / ${stats.length} ${tr('stats matched', 'stat eşleşti')} · ${unverified} ${tr('unverified', 'doğrulanamadı')}`
    : `${matches} / ${stats.length} ${tr('stats matched', 'stat eşleşti')}`;
  const match = element('span', countText, 'comparison-count');
  summary.append(match);
  if (stats.length <= 8) {
    const checks = element('span', null, 'match-checks');
    checks.setAttribute('aria-hidden', 'true');
    for (const stat of stats) {
      const pipCls = stat.state === 'matched' ? 'is-matched' : (stat.state === 'unverified' ? 'is-unverified' : 'is-missed');
      const mark = element('span', stat.state === 'unverified' ? '?' : null, 'match-pip ' + pipCls);
      if (stat.state !== 'unverified') mark.append(icon(stat.state === 'matched' ? 'check' : 'x'));
      checks.append(mark);
    }
    summary.append(checks);
  }
  if (priceText) {
    const miniPrice = element('span', null, 'summary-price');
    miniPrice.append(currencyOrb(currency), element('span', priceText));
    summary.append(miniPrice);
  }
  comparison.append(summary);
  const list = element('table', null, 'compared-stats');
  const head = list.createTHead().insertRow();
  for (const title of [tr('Modifier', 'Stat'), tr('Requested', 'İstenen'), tr('Listed', 'İlandaki'), tr('Diff', 'Fark')]) head.append(element('th', title));
  list.setAttribute('aria-label', tr('Selected modifier comparison', 'Seçili stat karşılaştırması'));
  for (const { key, title, values } of groupModifiers(stats)) {
    const trGroupTitles = {
      implicit: tr('Implicit', 'Taban (Implicit)'),
      augment: tr('Runes & Augments', 'Rün & Soket'),
      bonded: tr('Bonded', 'Bonded'),
      affix: tr('Affixes', 'Statlar'),
      other: tr('Other', 'Diğer')
    };
    const body = list.createTBody();
    body.dataset.modGroup = key;
    const group = element('th', trGroupTitles[key] || title, 'comparison-group');
    group.colSpan = 4;
    group.scope = 'rowgroup';
    body.insertRow().append(group);
    body.append(...values.map(stat => {
      const row = element('tr', null, 'comparison-' + stat.state);
      const values = comparisonValues(stat);
      row.append(element('td', stat.text), element('td', values.bounds), element('td', values.listed, 'comparison-roll'),
        element('td', values.delta, values.beneficial ? 'positive' : undefined));
      return row;
    }));
  }
  comparison.append(list);
  return comparison;
}

function renderResults(result) {
  link = result.tradeUrl;
  $('trade-link').hidden = !link || dirty;
  if (dirty) return;
  if (result.applied) renderApplied(result.applied);
  if (!result.ok) {
    setSearchPhase('failed');
    $('listings').replaceChildren();
    $('price-status').textContent = result.message;
    return;
  }
  currentResults = { ...result, listings: [] };
  $('listings').replaceChildren();
  setSearchPhase(result.message ? 'failed' : 'current');
  appendListings(result);
}

function appendListings(page) {
  const result = currentResults;
  const firstIndex = result.listings.length;
  result.listings.push(...page.listings);
  result.hasMore = page.hasMore;
  const listed = result.listings.length;
  $('price-status').textContent = result.available
    ? listed === result.available
      ? `${listed} ${tr(listed === 1 ? 'listing' : 'listings', 'ilan')}`
      : `${listed} / ${result.available} ${tr('listings shown', 'ilan gösteriliyor')}`
    : tr('No matching listings. Try fewer required matches or lower minimum rolls.', 'Eşleşen ilan bulunamadı. Daha az zorunlu stat veya daha düşük minimum deneyin.');
  $('page-notice').textContent = page.message || (!page.hasMore && result.constrained
    ? tr('End of Trade results. Refine filters or open the official site for more.', 'Trade sonuçlarının sonu. Daha fazla ilan için resmi siteyi açabilirsiniz.') : '');
  $('page-notice').hidden = !$('page-notice').textContent;
  $('load-more').hidden = !page.hasMore;
  $('load-more').disabled = false;
  $('load-more').textContent = page.message ? tr('Retry loading listings', 'Tekrar yükle') : tr('Load 10 more', '10 ilan daha yükle');
  const byCurrency = new Map();
  for (const listing of result.listings || []) {
    if (!byCurrency.has(listing.currency)) byCurrency.set(listing.currency, []);
    byCurrency.get(listing.currency).push(listing.amount);
  }
  $('estimates').replaceChildren(...[...byCurrency].map(([currency, amounts]) => {
    amounts.sort((a, b) => a - b);
    const min = amounts[0];
    const max = amounts[amounts.length - 1];
    const middle = Math.floor(amounts.length / 2);
    const median = amounts.length % 2 ? amounts[middle] : (amounts[middle - 1] + amounts[middle]) / 2;
    const confidence = amounts.length >= 10 ? { label: tr('High', 'Yüksek'), cls: 'conf-high' }
      : amounts.length >= 4 ? { label: tr('Med', 'Orta'), cls: 'conf-med' }
      : { label: tr('Low', 'Düşük'), cls: 'conf-low' };
    const filterKey = CURRENCY_FILTER_KEYS[String(currency || '').toLowerCase()];
    const activeFilter = Boolean(filterKey && $('currency').value === filterKey);
    const line = element(filterKey ? 'button' : 'div', null, 'estimate' + (filterKey ? ' is-filterable' : '') + (activeFilter ? ' is-active' : ''));
    if (filterKey) {
      line.type = 'button';
      line.title = activeFilter ? tr('Clear currency filter', 'Filtreyi temizle') : `${tr('Filter by', 'Filtrele:')} ${currency}`;
      line.onclick = () => {
        $('currency').value = activeFilter ? '' : filterKey;
        search();
      };
    }
    const value = element('div', null, 'estimate-value');
    const shortCur = currency.replace(/\s*Orb$/i, '');
    const count = amounts.length;
    const estPrimary = count > 1
      ? `${tr('Median', 'Medyan')} ${format.format(median)} ${shortCur} · ${count} ${tr(count === 1 ? 'listing' : 'listings', 'ilan')}`
      : `${tr('Lowest', 'En düşük')} ${format.format(min)} ${shortCur} · 1 ${tr('listing', 'ilan')}`;
    value.append(currencyOrb(currency), element('strong', estPrimary));
    const approxMed = formatApproxValue(count > 1 ? median : min, currency);
    if (approxMed) value.append(element('span', approxMed, 'estimate-approx'));
    const meta = element('span', null, 'estimate-chip-meta');
    if (count > 1) {
      meta.append(element('span', `${tr('Lowest', 'En düşük')} ${format.format(min)} ${shortCur}`, 'estimate-lowest'));
    }
    meta.append(element('span', confidence.label, `estimate-conf ${confidence.cls}`));
    line.append(value, meta);
    return line;
  }));

  const fallbackArt = resolveFallbackItemArt(state?.item);
  const heroIconEl = $('item-icon');
  if (heroIconEl && heroIconEl.dataset.isFallback === '1') {
    const realListingIcon = page.listings.find(l => l.icon && (!state?.item?.rarity || state.item.rarity === 'unique' || l.rarity !== 'Unique'))?.icon
      || page.listings.find(l => l.icon)?.icon;
    if (realListingIcon) {
      heroIconEl.dataset.isFallback = '0';
      heroIconEl.src = realListingIcon;
    }
  }
  const extractListingCombat = l => {
    const ex = l?.extended || {};
    if (Number.isFinite(ex.dps) && ex.dps > 0) {
      return {
        dps: Math.round(ex.dps),
        pdps: Number.isFinite(ex.pdps) ? Math.round(ex.pdps) : 0,
        edps: Number.isFinite(ex.edps) ? Math.round(ex.edps) : 0,
        augQ20: Boolean(ex.dps_aug || ex.pdps_aug),
        ar: Number(ex.ar) || 0,
        ev: Number(ex.ev) || 0,
        es: Number(ex.es) || 0
      };
    }
    const props = l?.properties || [];
    const getProp = rx => {
      const p = props.find(x => rx.test(String(x?.name || '').replace(/\[[^|\]]+\|([^\]]+)\]|\[([^\]]+)\]/g, '$1$2')));
      return p?.values?.map(v => String(v?.[0] || '')).join(' ') || '';
    };
    const parseAvg = s => [...String(s || '').matchAll(/(\d+(?:\.\d+)?)\s*-\s*(\d+(?:\.\d+)?)/g)]
      .reduce((acc, m) => acc + (Number(m[1]) + Number(m[2])) / 2, 0);
    const aps = Number(getProp(/Attacks per Second/i).match(/[\d.]+/)?.[0]) || 0;
    const pAvg = parseAvg(getProp(/Physical Damage/i));
    const eAvg = parseAvg(getProp(/Elemental Damage/i)) + parseAvg(getProp(/Fire Damage/i)) + parseAvg(getProp(/Cold Damage/i)) + parseAvg(getProp(/Lightning Damage/i));
    const cAvg = parseAvg(getProp(/Chaos Damage/i));
    const pdps = aps && pAvg ? Math.round(pAvg * aps) : 0;
    const edps = aps && eAvg ? Math.round(eAvg * aps) : 0;
    const cdps = aps && cAvg ? Math.round(cAvg * aps) : 0;
    const dps = pdps + edps + cdps;
    return {
      dps, pdps, edps, augQ20: false,
      ar: Number(ex.ar || getProp(/^Armour$/i).match(/\d+/)?.[0]) || 0,
      ev: Number(ex.ev || getProp(/^Evasion/i).match(/\d+/)?.[0]) || 0,
      es: Number(ex.es || getProp(/Energy Shield/i).match(/\d+/)?.[0]) || 0
    };
  };
  const formatListingCombatStat = l => {
    const c = extractListingCombat(l);
    if (c.dps > 0) return `${c.dps} DPS`;
    if (c.ar > 0) return `AR ${c.ar}`;
    if (c.ev > 0) return `EV ${c.ev}`;
    if (c.es > 0) return `ES ${c.es}`;
    return '—';
  };
  if (viewMode === 'compact' && firstIndex === 0 && page.listings.length) {
    const tblHdr = element('li', null, 'listing-table-hdr');
    for (const h of [tr('Price', 'Fiyat'), 'DPS/Def', 'iLvl', tr('Skt', 'Skt'), tr('Match', 'Eşl'), tr('Age', 'Süre'), tr('Seller', 'Satıcı')]) {
      tblHdr.append(element('span', h));
    }
    $('listings').append(tblHdr);
  }

  $('listings').append(...page.listings.map((listing, index) => {
    const priceText = format.format(listing.amount) + ' ' + listing.currency;
    const approx = formatApproxValue(listing.amount, listing.currency);
    const matches = listing.statMatches?.filter(s => s.state === 'matched').length || 0;
    const totalReq = listing.statMatches?.length || 0;
    const age = formatAge(listing.indexed);
    const itemTitle = [listing.name, listing.type].filter(Boolean).join(' ');
    const leagueName = $('league').value || 'Conquerors of Wraeclast';
    const whisperText = listing.whisper || `@${listing.account} Hi, I would like to buy your ${itemTitle} listed for ${priceText} in ${leagueName}`;

    // Rich Card Banner & Tooltip Modifiers shared across full Card and Compact expandable row
    const buildDetailedBody = () => {
      const wrap = element('div', null, 'listing-detail-body');
      const banner = element('div', null, 'listing-banner');
      const artWrap = element('div', null, 'listing-art-wrap');
      const artImg = element('img', null, 'listing-art-img');
      artImg.referrerPolicy = 'no-referrer';
      artImg.src = listing.icon || fallbackArt;
      artImg.alt = '';
      artImg.onerror = () => { artImg.onerror = null; artImg.src = fallbackArt; };
      artWrap.append(artImg);

      const identity = element('div', null, 'listing-identity');
      if (listing.name) identity.append(element('span', listing.name, 'listing-special'));
      identity.append(element('strong', listing.type));

      const cStats = extractListingCombat(listing);
      const combatBits = [];
      if (cStats.dps > 0) {
        const split = [cStats.pdps && `${cStats.pdps}p`, cStats.edps && `${cStats.edps}e`].filter(Boolean).join('/');
        combatBits.push(`${cStats.dps} DPS${split ? ` (${split})` : ''}${cStats.augQ20 ? ' Q20' : ''}`);
      } else {
        if (cStats.ar > 0) combatBits.push(`AR ${cStats.ar}`);
        if (cStats.ev > 0) combatBits.push(`EV ${cStats.ev}`);
        if (cStats.es > 0) combatBits.push(`ES ${cStats.es}`);
      }
      const metaParts = [];
      if (listing.level) metaParts.push(`iLvl ${listing.level}`);
      if (listing.sockets?.length) metaParts.push(`${listing.sockets.length}S`);
      if (combatBits.length) metaParts.push(combatBits.join(' · '));
      const meta = element('span', metaParts.join(' · '), 'listing-meta');
      if (listing.corrupted) {
        if (meta.textContent) meta.append(' · ');
        meta.append(element('span', 'Corrupted', 'corrupted'));
      }
      if (meta.textContent) identity.append(meta);
      banner.append(artWrap, identity);
      wrap.append(banner);

      // In-game PoE2 Tooltip-style full mod display with square P1/S1 tier badges + inline match delta
      if (listing.mods?.length) {
        const modSheet = element('div', null, 'poe-tooltip-mods');
        const matchedMap = new Map((listing.statMatches || []).map(sm => [sm.text.toLowerCase(), sm]));
        const matchedIdMap = new Map((listing.statMatches || []).filter(sm => sm.id).map(sm => [sm.id, sm]));
        for (const { key, values } of groupModifiers(listing.mods, mod => mod)) {
          const sec = element('div', null, 'poe-tt-section is-' + key);
          for (const mod of values) {
            const line = element('div', null, 'poe-tt-line kind-' + (mod.kind || 'explicit'));
            const tierBadge = makeTierSquare(mod);
            const wording = modifierGroup(mod) === 'bonded' ? mod.text.replace(/^Bonded\s*:\s*/i, '') : mod.text;
            const txt = element('span', wording, 'poe-tt-text');
            line.append(tierBadge, txt);
            const sm = (mod.id && matchedIdMap.get(mod.id)) || matchedMap.get(mod.text.toLowerCase());
            if (sm && sm.state === 'matched') {
              line.classList.add('is-requested-match');
              const cv = comparisonValues(sm);
              const badgeTxt = cv.delta && cv.delta !== '—' && cv.delta !== '0' ? `✓ ${cv.delta}` : '✓';
              line.append(element('span', badgeTxt, 'poe-tt-match'));
            }
            sec.append(line);
          }
          modSheet.append(sec);
        }
        wrap.append(modSheet);
      }

      if (totalReq > 0) {
        // Keep redundant filter comparison table collapsed cleanly to declutter listing height
        wrap.append(renderComparison(listing.statMatches, false, priceText, listing.currency));
      }
      return wrap;
    };

    if (viewMode === 'compact') {
      const row = element('li', null, 'listing listing-table-row-wrap');
      const bar = element('button', null, 'listing-table-row');
      bar.type = 'button';
      const priceCell = element('span', null, 'tbl-cell-price');
      priceCell.append(currencyOrb(listing.currency), element('strong', `${format.format(listing.amount)}`), element('small', listing.currency.replace(/\s*Orb$/i, '')));
      const dpsCell = element('span', formatListingCombatStat(listing), 'tbl-cell-num');
      const lvlCell = element('span', listing.level ? String(listing.level) : '—', 'tbl-cell-num');
      const sockCell = element('span', listing.sockets?.length ? `${listing.sockets.length}S` : '—', 'tbl-cell-num');
      const matchCell = element('span', totalReq ? `${matches}/${totalReq}` : '—', 'tbl-cell-match ' + (totalReq && matches === totalReq ? 'is-full' : ''));
      const ageCell = element('span', age || '—', 'tbl-cell-age');
      const sellerCell = element('span', null, 'tbl-cell-seller');
      if (listing.account) {
        const wBtn = element('button', tr('Whisper', 'Fısılda'), 'listing-account mini-tbl-btn');
        wBtn.type = 'button';
        wBtn.onclick = async e => {
          e.stopPropagation();
          try { await navigator.clipboard.writeText(whisperText); } catch { return; }
          wBtn.textContent = '✓';
          wBtn.classList.add('is-copied');
          setTimeout(() => { wBtn.textContent = tr('Whisper', 'Fısılda'); wBtn.classList.remove('is-copied'); }, 1200);
        };
        sellerCell.append(wBtn);
      }
      bar.append(priceCell, dpsCell, lvlCell, sockCell, matchCell, ageCell, sellerCell);
      const drawer = element('div', null, 'listing-table-drawer');
      drawer.hidden = firstIndex + index !== 0;
      let built = false;
      if (!drawer.hidden) { drawer.append(buildDetailedBody()); built = true; }
      bar.onclick = () => {
        if (!built) { drawer.append(buildDetailedBody()); built = true; }
        drawer.hidden = !drawer.hidden;
        row.classList.toggle('is-expanded', !drawer.hidden);
      };
      if (!drawer.hidden) row.classList.add('is-expanded');
      row.append(bar, drawer);
      return row;
    }

    const row = element('li', null, 'listing');
    row.append(buildDetailedBody());

    const footer = element('div', null, 'listing-footer');
    const priceWrap = element('span', null, 'listing-price');
    priceWrap.append(currencyOrb(listing.currency), element('strong', priceText, 'price'));
    if (approx) priceWrap.append(element('span', `(${approx})`, 'listing-approx'));
    if (age) priceWrap.append(element('span', age, 'listing-age'));
    footer.append(priceWrap);
    if (listing.account) {
      const actions = element('span', null, 'listing-seller-actions');
      const copyBtn = element('button', listing.account, 'listing-account');
      copyBtn.type = 'button';
      copyBtn.title = tr('Copy whisper message', 'Whisper mesajını kopyala');
      let copyTimer;
      copyBtn.onclick = async () => {
        try { await navigator.clipboard.writeText(whisperText); }
        catch { return; }
        clearTimeout(copyTimer);
        copyBtn.textContent = tr('Whisper copied ✓', 'Kopyalandı ✓');
        copyBtn.classList.add('is-copied');
        copyTimer = setTimeout(() => {
          copyBtn.textContent = listing.account;
          copyBtn.classList.remove('is-copied');
        }, 1400);
      };
      const tyBtn = element('button', 'Ty', 'listing-quick-msg');
      tyBtn.type = 'button';
      tyBtn.title = `"@${listing.account} Thank you!"`;
      let tyTimer;
      tyBtn.onclick = async () => {
        try { await navigator.clipboard.writeText(`@${listing.account} Thank you!`); }
        catch { return; }
        clearTimeout(tyTimer);
        tyBtn.textContent = '✓';
        tyBtn.classList.add('is-copied');
        tyTimer = setTimeout(() => {
          tyBtn.textContent = 'Ty';
          tyBtn.classList.remove('is-copied');
        }, 1200);
      };
      actions.append(copyBtn, tyBtn);
      footer.append(actions);
    }
    row.append(footer);
    return row;
  }));
  if (!result.listings.length && !page.message) showEmptyListings();
}

function currentSearchOptions() {
  const stats = rows.filter(row => row.box.checked).map(({ stat, min, max }) => ({
    id: stat.id, min: min?.valueAsNumber, max: max?.valueAsNumber
  }));
  const minimum = $('minimum').value === 'all' ? stats.length : Number($('minimum').value);
  const minSock = Number($('min-sockets')?.value);
  const dpsChecked = Boolean(weaponDpsState?.box?.checked);
  const minDpsRaw = dpsChecked ? weaponDpsState.min?.valueAsNumber : NaN;
  const maxDpsRaw = dpsChecked ? weaponDpsState.max?.valueAsNumber : NaN;
  return {
    stats, minimum, currency: $('currency').value,
    corrupted: $('corruption-filter').value,
    rarity: $('rarity-filter').value,
    minLevel: $('min-level').valueAsNumber,
    minSockets: Number.isFinite(minSock) && minSock > 0 ? minSock : undefined,
    minDps: Number.isFinite(minDpsRaw) && minDpsRaw > 0 ? minDpsRaw : undefined,
    maxDps: Number.isFinite(maxDpsRaw) && maxDpsRaw > 0 ? maxDpsRaw : undefined,
    dpsKind: weaponDpsState?.kind || 'dps',
    minPrice: $('min-price').valueAsNumber,
    maxPrice: $('max-price').valueAsNumber,
    priceOrder: $('price-order').value, market: $('market-kind').value
  };
}

async function search() {
  if (!state?.item) return;
  clearTimeout(automaticSearch);
  const token = state.token;
  const revision = ++searchId;
  currentResults = null;
  $('load-more').hidden = true;
  $('page-notice').hidden = true;
  const options = currentSearchOptions();
  const { stats, minimum } = options;
  busy = searched = true;
  setSearchPhase('loading');
  dirty = false;
  $('search').disabled = true;
  updateSelection(false);
  $('scope').textContent = stats.length ? `${minimum} / ${stats.length} ${tr('stats required', 'stat zorunlu')}` : tr('Item only', 'Yalnızca eşya');
  $('price-status').textContent = tr('Searching Trade…', 'Trade aranıyor…');
  $('applied').hidden = true;
  showSkeletons();
  document.querySelector('.listing-scroll').scrollTop = 0;
  $('estimates').replaceChildren();
  try {
    const result = await api.searchTrade({
      token, searchId: revision, league: $('league').value, options
    });
    if (searchId === revision && result) renderResults(result);
  } catch (error) {
    if (searchId === revision && !dirty) {
      setSearchPhase('failed');
      $('listings').replaceChildren();
      $('price-status').textContent = error.message;
    }
  } finally {
    if (searchId === revision) {
      busy = false;
      $('search').disabled = false;
      updateSelection(false);
    }
  }
}

async function loadMore() {
  if (!currentResults?.hasMore || $('load-more').disabled) return;
  const revision = searchId;
  $('load-more').disabled = true;
  $('load-more').textContent = 'Loading…';
  try {
    const page = await api.moreTradeListings({ token: state.token, searchId: revision });
    if (searchId !== revision) return;
    if (page?.ok) {
      setSearchPhase('current');
      appendListings(page);
    }
    else if (page) throw new Error(page.message);
  } catch (error) {
    if (searchId !== revision) return;
    $('page-notice').textContent = error.message;
    $('page-notice').hidden = false;
  } finally {
    if (searchId === revision && !$('load-more').hidden) {
      $('load-more').disabled = false;
      if ($('load-more').textContent === 'Loading…') $('load-more').textContent = 'Retry loading listings';
    }
  }
}

function selectStats(checked) {
  for (const row of rows) {
    if (row.box.disabled) continue;
    row.box.checked = checked;
    if (row.min) row.min.disabled = row.max.disabled = !checked;
  }
  if (!checked && weaponDpsState?.box) {
    weaponDpsState.box.checked = false;
    weaponDpsState.min.disabled = weaponDpsState.max.disabled = true;
  }
  updateSelection();
}

function applyRollTolerance(factor) {
  let changed = false;
  for (const { box, stat, min } of rows) {
    if (!box.checked || !min || stat.roll === undefined || stat.roll <= 0) continue;
    if (/\b(reduced|less|slower)\b/i.test(stat.text)) continue;
    const next = factor === 1
      ? stat.roll
      : Number.isInteger(stat.roll)
        ? Math.max(1, Math.floor(stat.roll * factor))
        : Number((stat.roll * factor).toFixed(2));
    if (String(next) !== min.value) {
      min.value = next;
      changed = true;
    }
  }
  if (weaponDpsState?.box?.checked) {
    const baseVal = weaponDpsState.values[weaponDpsState.kind] || 0;
    if (baseVal > 0) {
      const next = factor === 1 ? baseVal : Math.max(1, Math.floor(baseVal * factor));
      if (String(next) !== weaponDpsState.min.value) {
        weaponDpsState.min.value = String(next);
        changed = true;
      }
    }
  }
  if (changed) markDirty();
}

async function reload(payload) {
  try { await api.loadTradeItem(payload); }
  catch (error) { showNotice(error.message); }
}

function selectValuableStats() {
  let anySelected = false;
  for (const row of rows) {
    if (row.box.disabled) continue;
    const t = String(row.stat.text || '').toLowerCase();
    const isFiller = /\b(light radius|stun threshold|thorns|reduced attribute requirements|life regeneration per second|mana regeneration)\b/i.test(t);
    const keep = !isFiller;
    row.box.checked = keep;
    if (row.min) row.min.disabled = row.max.disabled = !keep;
    if (keep) anySelected = true;
  }
  if (!anySelected) selectStats(true);
  else updateSelection();
}

setViewMode(viewMode, false);
api.onOverlayState(renderItem);
$('filters').addEventListener('submit', event => { event.preventDefault(); search(); });
$('roll-valuable')?.addEventListener('click', selectValuableStats);
$('roll-90').onclick = () => applyRollTolerance(0.9);
$('roll-80').onclick = () => applyRollTolerance(0.8);
$('roll-exact').onclick = () => applyRollTolerance(1);
$('view-cards').onclick = () => setViewMode('cards', true);
$('view-compact').onclick = () => setViewMode('compact', true);
$('select-all').onclick = () => selectStats(true);
$('clear-stats').onclick = () => selectStats(false);
$('load-more').onclick = loadMore;
for (const id of ['price-order', 'market-kind']) $(id).addEventListener('change', search);
$('league').addEventListener('change', () => {
  markDirty();
  refreshOverlayRates($('league').value);
});
for (const id of ['minimum', 'currency', 'corruption-filter', 'rarity-filter', 'min-sockets']) $(id)?.addEventListener('change', markDirty);
for (const id of ['min-level', 'min-price', 'max-price']) $(id)?.addEventListener('input', markDirty);
$('trade-link').onclick = async () => {
  try {
    let targetUrl = link && !dirty ? link : null;
    if (!targetUrl && state?.item) {
      targetUrl = await api.buildTradeWebUrl({
        token: state.token,
        league: $('league').value,
        options: currentSearchOptions()
      });
    }
    if (targetUrl) await api.openOfficialMarket(targetUrl);
  }
  catch (error) { showNotice(error.message); }
};
$('reload').onclick = () => reload({ raw: $('raw').value });
$('overlay-history-btn')?.addEventListener('click', () => {
  const panel = $('overlay-history-panel');
  if (!panel) return;
  panel.hidden = !panel.hidden;
  if (!panel.hidden) renderOverlayHistory();
});
$('overlay-crafting-btn')?.addEventListener('click', () => {
  const txt = $('raw')?.value || state?.raw || '';
  if (txt) api?.openCraftingWithItem?.(txt);
});
$('clipboard').onclick = () => reload({ clipboard: true });
$('close').onclick = () => api.hideOverlay();
document.addEventListener('keydown', event => { if (event.key === 'Escape') api.hideOverlay(); });
if (window.PoeI18n) {
  window.PoeI18n.installObserver();
  api?.onLanguageChanged?.(st => window.PoeI18n.setLanguage(st.language, st.preference));
  api?.getLanguage?.().then(st => window.PoeI18n.setLanguage(st.language, st.preference)).catch(() => {});
}
