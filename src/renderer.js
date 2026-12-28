const $ = (id) => document.getElementById(id);
const APP_RELEASE_VERSION = '0.8.15';
const CLASS_PRESETS = {
  Warrior: ['One Hand Maces', 'Two Hand Maces', 'Tower Shields'],
  Ranger: ['Bows', 'Quivers'],
  Huntress: ['Spears', 'Bucklers'],
  Witch: ['Wands', 'Sceptres', 'Foci'],
  Sorceress: ['Staves', 'Wands', 'Foci'],
  Mercenary: ['Crossbows'],
  Monk: ['Quarterstaves'],
  Druid: ['Talismans'],
  Shadow: ['Daggers', 'Traps'],
  Duelist: ['One Hand Swords', 'Two Hand Swords', 'Targes']
};
function initClassOptions() {
  const character = $('class-name');
  if (!character || character.options.length > 0) return;
  for (const name of Object.keys(CLASS_PRESETS)) {
    if (name !== 'Shadow') character.add(new Option(name));
  }
}
let activeProfile = null;
function decodeEntities(s) {
  return String(s || '').replace(/&apos;/g, "'").replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
}
function escapeHtml(s){return decodeEntities(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}

let activeBuildState = {
  name: '',
  className: 'Shadow',
  ascendancy: '',
  skill: '',
  notes: '',
  url: '',
  league: '',
  level: '',
  source: '',
  importedAt: '',
  buildText: ''
};
let selectedLibraryBuildName = '';
let editingLibraryBuildOriginalName = '';
let libHasUnsavedChanges = false;
let pendingImportDraft = null;
let pendingDeleteBuildName = '';
let openRowMenuName = '';

function getProfiles(){try{return JSON.parse(localStorage.getItem('poe2-profiles')||'[]')}catch{return []}}
function saveProfilesList(list){localStorage.setItem('poe2-profiles', JSON.stringify(list));}
function getPlannerStorage(name){
  if (!name) return {};
  try { return JSON.parse(localStorage.getItem('poe2-planner-' + name) || '{}'); } catch { return {}; }
}
function refreshProfiles(){ renderBuildLibrary(); }
function profileDataFromEditForm(){
  return {
    name: ($('profile-name')?.value || '').trim(),
    className: $('class-name')?.value || 'Shadow',
    ascendancy: ($('ascendancy-name')?.value || '').trim(),
    skill: ($('main-skill')?.value || '').trim(),
    notes: $('build-notes')?.value || '',
    league: ($('build-league')?.value || '').trim(),
    level: ($('build-level')?.value || '').trim(),
    url: ($('mobalytics-url')?.value || '').trim(),
    updatedAt: new Date().toISOString()
  };
}
function profileData(){
  return {
    name: activeBuildState.name || '',
    className: activeBuildState.className || 'Shadow',
    ascendancy: activeBuildState.ascendancy || '',
    skill: activeBuildState.skill || '',
    notes: activeBuildState.notes || '',
    league: activeBuildState.league || '',
    level: activeBuildState.level || '',
    source: activeBuildState.source || '',
    importedAt: activeBuildState.importedAt || '',
    url: activeBuildState.url || '',
    buildText: activeBuildState.buildText || '',
    updatedAt: new Date().toISOString()
  };
}
function applyProfile(p){
  if (!p) {
    activeProfile = null;
    activeBuildState = { name: '', className: 'Shadow', ascendancy: '', skill: '', notes: '', url: '', league: '', level: '', source: '', importedAt: '', buildText: '' };
    if ($('topbar-active-build')) $('topbar-active-build').textContent = 'No active build';
    window.filterWorkspace?.onActiveBuildChanged?.();
    renderBuildLibrary();
    return;
  }
  activeBuildState = {
    name: p.name || '',
    className: p.className || 'Shadow',
    ascendancy: p.ascendancy || '',
    skill: p.skill || '',
    notes: p.notes || '',
    url: p.url || '',
    league: p.league || '',
    level: p.level || '',
    source: p.source || '',
    importedAt: p.importedAt || '',
    buildText: p.buildText || ''
  };
  activeProfile = p.name || '';
  window.filterWorkspace?.onActiveBuildChanged?.();
  renderBuildLibrary();
}
document.querySelectorAll('.nav').forEach(btn=>btn.addEventListener('click',()=>{document.querySelectorAll('.nav').forEach(x=>x.classList.remove('active'));document.querySelectorAll('.page').forEach(x=>x.classList.remove('active'));btn.classList.add('active');$('page-'+btn.dataset.page).classList.add('active');$('page-title').textContent=btn.querySelector('span').textContent;if(btn.dataset.page==='filter')window.filterWorkspace?.init();if(btn.dataset.page==='upgrade')upgradeWorkspace?.init();if(btn.dataset.page==='map')mapWorkspace?.init();if(btn.dataset.page==='atlas')atlasWorkspace?.init();if(btn.dataset.page==='economy')window.economyWorkspace?.init();if(btn.dataset.page==='crafting')window.craftingWorkspace?.init();}));
$('open-market').addEventListener('click',async()=>{try{const lg=encodeURIComponent($('market-league')?.value||'Conquerors of Wraeclast');await window.poeCompanion.openOfficialMarket(`https://www.pathofexile.com/trade2/search/poe2/${lg}`);}catch(e){alert(e.message);}});
window.poeCompanion.getMarketSettings().then(({ league, hotkey }) => {
  $('market-league').value = league;
  $('market-hotkey').textContent = hotkey || 'Clipboard';
  if (hotkey) $('market-key-inline').textContent = hotkey;
  else $('market-instructions').textContent = 'Shortcut unavailable. Hover over an item in-game, press Ctrl+C, then load the clipboard.';
}).catch(() => {});
$('save-league').addEventListener('click', async () => {
  try {
    const league = await window.poeCompanion.setLeague($('market-league').value);
    $('market-message').textContent = 'Saved league: ' + league;
  } catch (error) { $('market-message').textContent = error.message; }
});
$('market-league').addEventListener('focus', async () => {
  try {
    const leagues = await window.poeCompanion.getTradeLeagues();
    $('trade-leagues').replaceChildren(...leagues.map(league => new Option(league.text, league.id)));
  } catch {}
}, { once: true });
async function openTradeItem(payload) {
  try { await window.poeCompanion.loadTradeItem(payload); }
  catch (error) { $('market-message').textContent = error.message; }
}

const PRICE_HISTORY_KEY = 'poe2-price-history-v1';
function loadPriceHistoryList() {
  try {
    const parsed = JSON.parse(localStorage.getItem(PRICE_HISTORY_KEY) || '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}
function savePriceHistoryList(list) {
  try { localStorage.setItem(PRICE_HISTORY_KEY, JSON.stringify(list || [])); } catch {}
}
function formatRelativeTime(ts) {
  const diffSec = Math.max(0, Math.floor((Date.now() - Number(ts || Date.now())) / 1000));
  if (diffSec < 60) return 'just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  return `${Math.floor(diffSec / 86400)}d ago`;
}
function recordPriceHistoryItem(entry) {
  if (!window.PoeGearEditor?.recordPriceHistoryEntry) return;
  const next = window.PoeGearEditor.recordPriceHistoryEntry(loadPriceHistoryList(), entry, 80);
  savePriceHistoryList(next);
  renderMarketHistory();
}
function renderMarketLiveResult(res) {
  const box = $('market-live-result');
  if (!box) return;
  if (!res || !res.ok) {
    box.hidden = true;
    box.innerHTML = '';
    return;
  }
  const entry = res.entry || {};
  const listings = Array.isArray(res.listings) ? res.listings : [];
  box.hidden = false;
  box.innerHTML = `
    <div class="mh-live-head">
      <div>
        <strong>${escapeHtml(entry.title || 'Price Check Result')}</strong>
        <small>${escapeHtml([entry.baseType && entry.baseType !== entry.title ? entry.baseType : '', entry.league || '', entry.priceSummary || ''].filter(Boolean).join(' · '))}</small>
      </div>
      ${res.url ? `<button type="button" class="secondary compact-btn" data-open-trade-url="${escapeHtml(res.url)}">Official Trade ↗</button>` : ''}
    </div>
    ${listings.length
      ? `<div class="mh-live-rows">${listings.slice(0, 6).map(l => `<div class="mh-live-row"><span class="mh-live-price">${escapeHtml(`${l.amount} ${l.currency}`)}</span><span class="mh-live-meta">${escapeHtml(l.account || 'Seller')}</span><span class="mh-live-time">${escapeHtml(l.indexed ? String(l.indexed).slice(0, 10) : '')}</span></div>`).join('')}</div>`
      : '<div class="mh-live-empty"><small>No live listings matched these filters.</small></div>'}`;
}
function renderMarketHistory() {
  const box = $('market-history-list');
  const countEl = $('market-history-count');
  if (!box) return;
  const full = loadPriceHistoryList();
  const query = $('market-history-search')?.value || '';
  const list = window.PoeGearEditor?.filterPriceHistory ? window.PoeGearEditor.filterPriceHistory(full, query) : full;
  if (countEl) countEl.textContent = `${full.length} ${full.length === 1 ? 'ITEM' : 'ITEMS'}`;
  if (!list.length) {
    box.innerHTML = `<div class="empty"><small>${full.length ? 'No saved lookups match your search.' : 'No price checks yet. Press Ctrl+D over an item in-game or paste item text above.'}</small></div>`;
    return;
  }
  box.innerHTML = list.map(item => {
    const rCls = item.rarity === 'unique' ? 'is-unique' : item.rarity === 'magic' ? 'is-magic' : item.rarity === 'normal' ? 'is-normal' : 'is-rare';
    const sub = [item.baseType && item.baseType !== item.title ? item.baseType : '', item.itemClass, item.league, formatRelativeTime(item.updatedAt)].filter(Boolean).join(' · ');
    const iconHtml = item.icon
      ? `<img class="mh-item-img" src="${escapeHtml(item.icon)}" alt="" loading="lazy">`
      : `<span class="mh-item-fallback">${escapeHtml((item.title || '?').slice(0, 2).toUpperCase())}</span>`;
    const modsPreview = (item.mods || []).slice(0, 3).map(m => `<span class="mh-mod-chip">${escapeHtml(m)}</span>`).join('');
    return `<div class="mh-card ${rCls}" data-mh-id="${escapeHtml(item.id)}">
      <div class="mh-icon-box">${iconHtml}</div>
      <div class="mh-main">
        <div class="mh-top-row">
          <div class="mh-title-wrap">
            <strong class="mh-title">${escapeHtml(item.title)}</strong>
            <small class="mh-sub">${escapeHtml(sub)}</small>
          </div>
          ${item.priceSummary ? `<span class="mh-price-pill">${escapeHtml(item.priceSummary)}</span>` : '<span class="mh-price-pill is-pending">Parsed</span>'}
        </div>
        ${modsPreview ? `<div class="mh-mods">${modsPreview}</div>` : ''}
        <div class="mh-actions">
          <button type="button" class="secondary compact-btn" data-mh-act="check">Check Live</button>
          <button type="button" class="secondary compact-btn" data-mh-act="overlay">Open Overlay</button>
          <button type="button" class="secondary compact-btn" data-mh-act="compare">Compare vs Build</button>
          <button type="button" class="secondary compact-btn" data-mh-act="load">Load Text</button>
          <button type="button" class="secondary compact-btn is-danger-txt" data-mh-act="delete">Remove</button>
        </div>
      </div>
    </div>`;
  }).join('');
}

async function runMarketQuickCheck(payload) {
  const msg = $('market-message');
  const league = $('market-league')?.value?.trim() || 'Conquerors of Wraeclast';
  if (msg) msg.textContent = 'Checking Trade prices…';
  try {
    const res = await window.poeCompanion.quickCheckMarket({ ...payload, league });
    if (!res?.ok) {
      if (msg) msg.textContent = res?.message || 'Could not check prices.';
      return;
    }
    if ($('item-raw') && res.entry?.raw) $('item-raw').value = res.entry.raw;
    recordPriceHistoryItem(res.entry);
    renderMarketLiveResult(res);
    if (msg) msg.textContent = res.entry?.priceSummary ? `Latest price: ${res.entry.priceSummary}` : 'Lookup complete ✓';
  } catch (err) {
    if (msg) msg.textContent = err.message || 'Quick price check failed.';
  }
}

$('market-load').addEventListener('click', () => {
  const raw = $('item-raw')?.value?.trim() || '';
  openTradeItem(raw ? { raw } : { clipboard: true });
});
$('market-load-manual')?.addEventListener('click', () => {
  openTradeItem({ raw: $('item-raw')?.value || '' });
});
$('market-quick-check')?.addEventListener('click', () => {
  const raw = $('item-raw')?.value?.trim() || '';
  runMarketQuickCheck(raw ? { raw } : { clipboard: true });
});
$('market-clipboard').addEventListener('click', async () => {
  try {
    const txt = await window.poeCompanion.readClipboardText?.();
    if (txt && txt.trim()) {
      if ($('item-raw')) $('item-raw').value = txt;
      runMarketQuickCheck({ raw: txt });
      return;
    }
  } catch {}
  openTradeItem({ clipboard: true });
});
$('market-history-search')?.addEventListener('input', renderMarketHistory);
$('market-history-clear')?.addEventListener('click', () => {
  savePriceHistoryList([]);
  renderMarketHistory();
  if ($('market-live-result')) $('market-live-result').hidden = true;
  if ($('market-message')) $('market-message').textContent = 'Cleared price check history.';
});
$('market-live-result')?.addEventListener('click', e => {
  const url = e.target.closest('[data-open-trade-url]')?.dataset.openTradeUrl;
  if (url) window.poeCompanion.openOfficialMarket(url).catch(() => {});
});
$('market-history-list')?.addEventListener('click', async e => {
  const btn = e.target.closest('[data-mh-act]');
  const card = e.target.closest('[data-mh-id]');
  if (!btn || !card) return;
  const entry = loadPriceHistoryList().find(x => x.id === card.dataset.mhId);
  if (!entry) return;
  const act = btn.dataset.mhAct;
  if (act === 'load') {
    if ($('item-raw')) $('item-raw').value = entry.raw || '';
    if ($('market-message')) $('market-message').textContent = `Loaded "${entry.title}" into item box ✓`;
  } else if (act === 'overlay') {
    if (entry.raw) openTradeItem({ raw: entry.raw });
  } else if (act === 'check') {
    if (entry.raw) runMarketQuickCheck({ raw: entry.raw });
  } else if (act === 'compare') {
    document.querySelector('.nav[data-page="planner"]')?.click();
    document.querySelector('.planner-tab[data-planner-tab="compare"]')?.click();
    compareRawItemInPlanner(entry.raw);
  } else if (act === 'delete') {
    const next = loadPriceHistoryList().filter(x => x.id !== entry.id);
    savePriceHistoryList(next);
    renderMarketHistory();
  }
});
window.poeCompanion?.onMarketHistoryRecord?.(recordPriceHistoryItem);
renderMarketHistory();
const META_BUILD_PRESETS = {
  'deadeye-la': {
    name: 'Ranger - Deadeye - Lightning Arrow Endgame',
    className: 'Ranger', ascendancy: 'Deadeye', mainSkill: 'Lightning Arrow',
    notes: 'High Physical/Lightning DPS bows; +Projectile Speed, Movement Speed, Evasion & Life, Elemental/Chaos resistances.',
    passives: 'Acrobatics / Tailwind path -> Projectile Damage & Lightning Penetration -> Attack Speed & Critical Chance',
    skills: '[Main] Lightning Arrow + Rapid Attacks I + Elemental Armament I + Lightning Infusion + Efficiency I\nLightning Rod + Multishot I + Concentrated Area\nHerald of Thunder + Wind Dancer',
    ascendancyOrder: '1. Gathering Winds\n2. Endless Munitions\n3. Far Shot\n4. Point Blank / Wind Ward',
    gear: 'Expert Dualstring Bow\nExpert Feathered Quiver\nExpert Studded Vest\nExpert Lizardscale Boots\nThief\'s Torment'
  },
  'stormweaver-spark': {
    name: 'Sorceress - Stormweaver - Spark Archmage',
    className: 'Sorceress', ascendancy: 'Stormweaver', mainSkill: 'Spark',
    notes: 'Archmage scaling Maximum Mana & Mana Regeneration; Energy Shield + Eldritch Battery / Mind Over Matter.',
    passives: 'Mana & Mana Regeneration nodes -> Spell/Lightning Damage -> Cast Speed & Skill Effect Duration',
    skills: '[Main] Spark + Rapid Casting I + Projectile Acceleration + Prolonged Duration I + Efficiency I + Considered Casting\nArchmage + Cast on Shock\nOrb of Storms + Font of Mana',
    ascendancyOrder: '1. Constant Gale\n2. Force of Will\n3. Scouring Winds\n4. Strike Twice',
    gear: 'Expert Siphoning Wand\nExpert Crystal Focus\nExpert Hexer\'s Robe\nExpert Feathered Tiara\nEverlasting Gaze'
  },
  'invoker-ice': {
    name: 'Monk - Invoker - Ice Strike / Tempest',
    className: 'Monk', ascendancy: 'Invoker', mainSkill: 'Ice Strike',
    notes: 'High crit Quarterstaff; Cold/Lightning hybrid damage, Evasion + Energy Shield, and Spirit management.',
    passives: 'Quarterstaff Crit nodes -> Cold & Elemental Damage -> Attack Speed & Evasion/ES',
    skills: '[Main] Ice Strike + Rapid Attacks I + Elemental Armament I + Ice Bite I + Rage I\nTempest Bell + Close Combat I + Ruthless\nHerald of Ice + Combat Frenzy',
    ascendancyOrder: '1. Lead me through Grace...\n2. ...and Protect me from Harm\n3. I am the Blizzard...\n4. ...and I Shall Rage',
    gear: 'Expert Gothic Quarterstaff\nExpert Waxed Jacket\nExpert Hunter Hood\nPolcirkeln'
  },
  'infernalist-minion': {
    name: 'Witch - Infernalist - Arsonist Minion',
    className: 'Witch', ascendancy: 'Infernalist', mainSkill: 'Skeletal Arsonist',
    notes: '+Level of all Minion Skills (Sceptre & Amulet), maximum Spirit, Energy Shield, and Fire Resistance.',
    passives: 'Minion Damage & Minion Life -> Spirit / Reservation Efficiency -> Energy Shield & Fire Resistance',
    skills: '[Main] Skeletal Arsonist + Multishot I + Rapid Attacks I + Fire Infusion + Feeding Frenzy I\nFlame Wall + Fortress\nRaging Spirits + Infernal Legion I',
    ascendancyOrder: '1. Loyal Hellhound\n2. Altered Flesh\n3. Beidat\'s Gaze\n4. Beidat\'s Will',
    gear: 'Rattling Sceptre\nExpert Keth Raiment\nExpert Antler Focus\nOaksworn'
  },
  'titan-slam': {
    name: 'Warrior - Titan - Hammer of the Gods',
    className: 'Warrior', ascendancy: 'Titan', mainSkill: 'Hammer of the Gods',
    notes: 'High Physical Damage Two-Hand Mace focused on Stun Buildup, Armour, and Maximum Life.',
    passives: 'Two-Handed Mace Physical Damage -> Stun Buildup & Area of Effect -> Maximum Life & Armour',
    skills: '[Main] Hammer of the Gods + Heft + Fist of War I + Supercritical + Hourglass\nRolling Slam + Stun I\nSeismic Cry + Herald of Ash',
    ascendancyOrder: '1. Crushing Impacts\n2. Hulking Form\n3. Surprising Strength\n4. Mysterious Lineage',
    gear: 'Expert Cultist Greathammer\nExpert Vaal Cuirass\nExpert Ironclad Boots'
  }
};

function isPoisonedIconUrl(url) {
  return /\/(?:passives|minimap|uiimages|endgamemaps)\/|endgamemap\d|soulcoressocketfilled|runesocketfilled/i.test(String(url || ''));
}

function sanitizeIconMap(rawMap) {
  const clean = {};
  if (!rawMap || typeof rawMap !== 'object') return clean;
  for (const [k, v] of Object.entries(rawMap)) {
    if (typeof v === 'string' && v.trim() && !isPoisonedIconUrl(v)) clean[k] = v;
  }
  return clean;
}

function uniqueProfileName(baseName, existingNames) {
  const clean = String(baseName || 'PoE 2 Build').trim() || 'PoE 2 Build';
  const used = new Set(existingNames.map(n => n.toLowerCase()));
  if (!used.has(clean.toLowerCase())) return clean;
  let n = 2;
  while (used.has(`${clean} (${n})`.toLowerCase())) n++;
  return `${clean} (${n})`;
}

function buildDraftFromExtracted(data, sourceLabel) {
  const matchedClass = Object.keys(CLASS_PRESETS).find(
    k => k.toLowerCase() === String(data.className || '').trim().toLowerCase()
  ) || 'Shadow';
  const existingNames = getProfiles().map(p => p.name);
  const name = uniqueProfileName(data.title || 'PoE 2 Build', existingNames);
  const now = new Date().toISOString();
  const eqSets = Array.isArray(data.equipmentSets) ? data.equipmentSets : [];
  const activeSetId = data.activeItemSetId || eqSets[0]?.id || '1';
  const initSet = eqSets.find(s => String(s.id) === String(activeSetId)) || eqSets[0];
  const gearItems = Array.isArray(data.gearItems) ? data.gearItems : [];
  const jewels = Array.isArray(data.jewels) ? data.jewels : [];
  const warnings = [];
  if (data.partial) warnings.push(data.message || 'Page partially read; some equipment or gem lines may be missing.');
  const unresolvedCount = eqSets.reduce((acc, s) => acc + (s.unresolved?.length || 0), 0);
  if (unresolvedCount > 0) warnings.push(`${unresolvedCount} item reference(s) could not be resolved in the source build.`);

  const profile = {
    name,
    className: matchedClass,
    ascendancy: data.ascendancy || '',
    skill: data.mainSkill || '',
    notes: data.description || '',
    url: data.url || '',
    league: data.league || '',
    level: data.level || '',
    source: sourceLabel || data.source || 'PoB2',
    importedAt: now,
    updatedAt: now,
    buildText: data.raw || ''
  };
  const planner = {
    passives: data.passives || '',
    skills: data.skills || '',
    ascendancy: data.ascendancyOrder || '',
    gear: data.gear || '',
    gearItems,
    equipmentSets: eqSets,
    jewels,
    activePassiveSpecId: data.activePassiveSpecId || '1',
    passiveSpecs: Array.isArray(data.passiveSpecs) ? data.passiveSpecs : [],
    activeEquipmentSetId: activeSetId,
    activeWeaponSetId: [1, 2, 3].includes(Number(initSet?.activeWeaponSet)) ? Number(initSet.activeWeaponSet) : 1,
    iconMap: sanitizeIconMap(data.iconMap),
    milestones: {},
    targetStats: ''
  };
  return { profile, planner, warnings };
}

function classMonogram(className) {
  const map = {
    Warrior: 'WA', Ranger: 'RA', Huntress: 'HU', Witch: 'WI',
    Sorceress: 'SO', Mercenary: 'ME', Monk: 'MO', Druid: 'DR',
    Duelist: 'DU', Shadow: 'SH'
  };
  return map[className] || String(className || 'PO').slice(0, 2).toUpperCase();
}

const PORTRAIT_ALIASES = {
  'master at arms': 'master-at-arms',
  weaponmaster: 'master-at-arms',
  gladiator: 'duelist',
  champion: 'duelist',
  slayer: 'duelist',
  deadeye: 'deadeye',
  pathfinder: 'pathfinder',
  titan: 'titan',
  warbringer: 'warbringer',
  'smith of kitava': 'smith-of-kitava',
  stormweaver: 'stormweaver',
  stormcaller: 'stormweaver',
  chronomancer: 'chronomancer',
  'disciple of varashta': 'disciple-of-varashta',
  infernalist: 'infernalist',
  bloodmage: 'blood-mage',
  'blood mage': 'blood-mage',
  lich: 'lich',
  'abyssal lich': 'abyssal-lich',
  invoker: 'invoker',
  'acolyte of chayula': 'acolyte-of-chayula',
  chayula: 'acolyte-of-chayula',
  witchhunter: 'witchhunter',
  'gemling legionnaire': 'gemling-legionnaire',
  tactician: 'tactician',
  amazon: 'amazon',
  ritualist: 'ritualist',
  shaman: 'shaman',
  oracle: 'oracle',
  duelist: 'duelist',
  ranger: 'ranger',
  warrior: 'warrior',
  sorceress: 'sorceress',
  witch: 'witch',
  monk: 'monk',
  mercenary: 'mercenary',
  huntress: 'huntress',
  druid: 'druid'
};

function resolveClassPortraitPath(className, ascendancy = '') {
  const ascKey = String(ascendancy || '').trim().toLowerCase();
  if (ascKey && PORTRAIT_ALIASES[ascKey]) return `../assets/portraits/${PORTRAIT_ALIASES[ascKey]}.webp`;
  const clsKey = String(className || '').trim().toLowerCase();
  if (clsKey && PORTRAIT_ALIASES[clsKey]) return `../assets/portraits/${PORTRAIT_ALIASES[clsKey]}.webp`;
  return '';
}

function renderClassAvatarHtml(className, ascendancy = '', sizeCls = '') {
  const portrait = resolveClassPortraitPath(className, ascendancy);
  const mono = escapeHtml(classMonogram(className));
  if (portrait) {
    return `<div class="lib-monogram ${sizeCls} has-portrait" title="${escapeHtml([className, ascendancy].filter(Boolean).join(' · '))}"><img class="class-portrait-img" src="${escapeHtml(portrait)}" alt="" loading="lazy" onerror="this.hidden=true;this.nextElementSibling.hidden=false"><span class="class-monogram-fb" hidden>${mono}</span></div>`;
  }
  return `<div class="lib-monogram ${sizeCls}">${mono}</div>`;
}

function formatShortDate(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-US', { day: '2-digit', month: 'short' });
}

function summarizePlannerContents(plannerData, profile) {
  const eqSets = Array.isArray(plannerData.equipmentSets) ? plannerData.equipmentSets : [];
  const activeSet = eqSets.find(s => String(s.id) === String(plannerData.activeEquipmentSetId)) || eqSets[0];
  let equipCount = 0;
  let weaponSetCount = 0;
  let previewItems = [];
  if (activeSet) {
    const primary = Object.values(activeSet.primary || {}).filter(Boolean);
    const utility = Array.isArray(activeSet.utility) ? activeSet.utility : [];
    const jewels = Array.isArray(plannerData.jewels) ? plannerData.jewels : [];
    equipCount = primary.length + utility.length + jewels.length;
    weaponSetCount = Array.isArray(activeSet.weaponSets) ? activeSet.weaponSets.length : 1;
    previewItems = [
      activeSet.primary?.['Weapon 1'],
      activeSet.primary?.['Body Armour'],
      ...primary.filter(it => it.rarity === 'unique' && it !== activeSet.primary?.['Weapon 1'] && it !== activeSet.primary?.['Body Armour']).slice(0, 2)
    ].filter(Boolean);
  } else {
    const legacy = Array.isArray(plannerData.gearItems) ? plannerData.gearItems : [];
    equipCount = legacy.length || (plannerData.gear || '').split(/\r?\n/).filter(Boolean).length;
    previewItems = legacy.slice(0, 3);
  }
  const skillGroups = (plannerData.skills || '').split(/\r?\n/).map(s => s.trim()).filter(Boolean).length;
  const pSpecs = Array.isArray(plannerData.passiveSpecs) ? plannerData.passiveSpecs : [];
  const activePSpec = pSpecs.find(s => String(s.id) === String(plannerData.activePassiveSpecId)) || pSpecs[0];
  const specAllocCount = activePSpec?.allocated ? Object.keys(activePSpec.allocated).length : 0;
  const nodeMatch = (plannerData.passives || '').match(/(?:düğüm sayısı|nodes?)\s*:\s*(\d+)|(\d+)\s*(?:düğüm|nodes?)/i);
  const nodeCount = specAllocCount > 0 ? `${specAllocCount}${pSpecs.length > 1 ? ` (${pSpecs.length} spec)` : ''}` : (nodeMatch ? (nodeMatch[1] || nodeMatch[2]) : '');
  const jewelCount = Array.isArray(plannerData.jewels) ? plannerData.jewels.length : 0;
  const msDone = Object.values(plannerData.milestones || {}).filter(Boolean).length;
  return {
    equipCount,
    eqSetCount: eqSets.length || (equipCount > 0 ? 1 : 0),
    weaponSetCount: weaponSetCount || (equipCount > 0 ? 1 : 0),
    skillGroups,
    nodeCount: nodeCount || (plannerData.passives ? 'Notes' : '0'),
    jewelCount,
    msDone,
    previewItems,
    iconMap: sanitizeIconMap(plannerData.iconMap)
  };
}

function renderImportPreview() {
  const card = $('import-preview-card');
  const saveOnlyBtn = $('import-save-only-btn');
  const saveActivateBtn = $('import-save-activate-btn');
  if (!card) return;
  if (!pendingImportDraft) {
    card.hidden = true;
    card.innerHTML = '';
    if (saveOnlyBtn) saveOnlyBtn.disabled = true;
    if (saveActivateBtn) saveActivateBtn.disabled = true;
    return;
  }
  const { profile, planner, warnings } = pendingImportDraft;
  const summary = summarizePlannerContents(planner, profile);
  const warnHtml = warnings.length
    ? `<div class="import-warnings">${warnings.map(w => `<div>• ${escapeHtml(w)}</div>`).join('')}</div>`
    : '';
  card.hidden = false;
  card.innerHTML = `
    <div class="import-preview-head">
      <div>
        <strong>${escapeHtml(profile.name)}</strong>
        <small>${escapeHtml([profile.className, profile.ascendancy, profile.skill].filter(Boolean).join(' · '))}</small>
      </div>
      <span class="lib-source-tag">${escapeHtml(profile.source || 'PoB2')}</span>
    </div>
    <div class="import-preview-stats">
      <div><span>Items</span><b>${summary.equipCount}</b></div>
      <div><span>Equipment Sets</span><b>${summary.eqSetCount}</b></div>
      <div><span>Weapon Sets</span><b>${summary.weaponSetCount}</b></div>
      <div><span>Gem Groups</span><b>${summary.skillGroups}</b></div>
      <div><span>Passives</span><b>${escapeHtml(String(summary.nodeCount))}</b></div>
      <div><span>Jewels</span><b>${summary.jewelCount}</b></div>
    </div>
    ${warnHtml}`;
  if (saveOnlyBtn) saveOnlyBtn.disabled = false;
  if (saveActivateBtn) saveActivateBtn.disabled = false;
}

function commitImportDraft(activateAfterSave) {
  if (!pendingImportDraft) return;
  const { profile, planner } = pendingImportDraft;
  const list = getProfiles();
  list.push(profile);
  saveProfilesList(list);
  localStorage.setItem('poe2-planner-' + profile.name, JSON.stringify(planner));
  selectedLibraryBuildName = profile.name;
  editingLibraryBuildOriginalName = '';
  closeImportModal();
  if (activateAfterSave) {
    localStorage.setItem('poe2-active-profile', profile.name);
    applyProfile(profile);
    loadPlanner();
    $('profile-message').textContent = `Added "${profile.name}" to library and set as active build ✓`;
  } else {
    renderBuildLibrary();
    $('profile-message').textContent = `Saved "${profile.name}" to library ✓`;
  }
}

function openImportModal(defaultTab = 'link') {
  const modal = $('build-import-modal');
  if (!modal) return;
  pendingImportDraft = null;
  renderImportPreview();
  if ($('import-message')) $('import-message').textContent = '';
  if ($('import-blocked-guide')) $('import-blocked-guide').hidden = true;
  modal.querySelectorAll('.import-method-tab').forEach(t => t.classList.toggle('active', t.dataset.importTab === defaultTab));
  modal.querySelectorAll('.import-pane').forEach(p => p.classList.toggle('active', p.id === `import-pane-${defaultTab}`));
  modal.hidden = false;
  renderTemplateOptions();
}

function closeImportModal() {
  const modal = $('build-import-modal');
  if (modal) modal.hidden = true;
}

function renderTemplateOptions() {
  const box = $('import-template-list');
  if (!box) return;
  box.innerHTML = Object.entries(META_BUILD_PRESETS).map(([id, preset]) => `
    <div class="import-template-row">
      <div class="lib-monogram">${classMonogram(preset.className)}</div>
      <div class="import-template-info">
        <strong>${escapeHtml(preset.name)}</strong>
        <small>${escapeHtml([preset.className, preset.ascendancy, preset.mainSkill].filter(Boolean).join(' · '))}</small>
      </div>
      <button type="button" class="secondary compact-btn" data-pick-template="${escapeHtml(id)}">Preview</button>
    </div>`).join('');
}

$('open-import-modal')?.addEventListener('click', () => openImportModal('link'));
$('close-import-modal')?.addEventListener('click', closeImportModal);
$('import-cancel-btn')?.addEventListener('click', closeImportModal);
$('import-save-only-btn')?.addEventListener('click', () => commitImportDraft(false));
$('import-save-activate-btn')?.addEventListener('click', () => commitImportDraft(true));

document.querySelectorAll('.import-method-tab').forEach(tab => tab.addEventListener('click', () => {
  const mode = tab.dataset.importTab;
  document.querySelectorAll('.import-method-tab').forEach(t => t.classList.toggle('active', t === tab));
  document.querySelectorAll('.import-pane').forEach(p => p.classList.toggle('active', p.id === `import-pane-${mode}`));
  if ($('import-blocked-guide')) $('import-blocked-guide').hidden = true;
  if (mode === 'template') renderTemplateOptions();
}));

$('import-template-list')?.addEventListener('click', e => {
  const key = e.target.closest('[data-pick-template]')?.dataset.pickTemplate;
  const preset = META_BUILD_PRESETS[key];
  if (!preset) return;
  const gearItems = preset.gear.split(/\r?\n/).map(l => l.trim()).filter(Boolean).map(line => {
    const isUnique = /Thief's Torment|Everlasting Gaze|Polcirkeln|Oaksworn|Headhunter/i.test(line);
    return { slot: inferSlotFromName(line), name: isUnique ? line : '', baseType: line, rarity: isUnique ? 'unique' : 'rare', mods: [], isBaseOnly: !isUnique };
  });
  pendingImportDraft = buildDraftFromExtracted({
    title: preset.name,
    className: preset.className,
    ascendancy: preset.ascendancy,
    mainSkill: preset.mainSkill,
    description: preset.notes,
    passives: preset.passives,
    skills: preset.skills,
    ascendancyOrder: preset.ascendancyOrder,
    gear: preset.gear,
    gearItems,
    source: 'Meta Template'
  }, 'Meta Template');
  $('import-message').textContent = `Prepared "${preset.name}" template ✓`;
  renderImportPreview();
});

$('open-mobalytics')?.addEventListener('click', async () => {
  const url = ($('import-url-input')?.value || $('mobalytics-url')?.value || '').trim();
  if (!/^https:\/\/(?:www\.)?(?:mobalytics\.gg|poe\.ninja|poe2\.ninja|pobb\.in)\//i.test(url)) {
    $('import-message').textContent = 'Enter a valid Mobalytics, poe.ninja, or pobb.in URL.';
    return;
  }
  try { await window.poeCompanion.openOfficialMarket(url); }
  catch (e) { $('import-message').textContent = e.message; }
});
$('fetch-build-url')?.addEventListener('click', async () => {
  const url = ($('import-url-input')?.value || '').trim();
  const blockedGuide = $('import-blocked-guide');
  if (blockedGuide) blockedGuide.hidden = true;
  if (!url) { $('import-message').textContent = 'Enter a Mobalytics, poe.ninja, or pobb.in link first.'; return; }
  if (!/^https:\/\/(?:www\.)?(?:mobalytics\.gg|poe\.ninja|poe2\.ninja|pobb\.in)\//i.test(url)) {
    $('import-message').textContent = 'Unsupported URL. Only pobb.in, mobalytics.gg, or poe.ninja links are supported.';
    return;
  }
  $('import-message').textContent = 'Fetching build details from link…';
  try {
    const data = await window.poeCompanion.fetchBuildUrl(url);
    if (data?.blocked) {
      pendingImportDraft = null;
      renderImportPreview();
      $('import-message').textContent = '';
      if (blockedGuide && $('import-blocked-text')) {
        $('import-blocked-text').textContent = data.message || 'Page cannot be read automatically due to anti-bot protection.';
        blockedGuide.dataset.externalUrl = url;
        blockedGuide.hidden = false;
      }
      return;
    }
    pendingImportDraft = buildDraftFromExtracted(data, data.source || 'Link');
    $('import-message').textContent = data.message || `Parsed ${data.source || 'Source'} data ✓`;
    renderImportPreview();
  } catch (e) {
    $('import-message').textContent = e.message;
  }
});
$('import-open-external')?.addEventListener('click', () => {
  const target = $('import-blocked-guide')?.dataset.externalUrl || ($('import-url-input')?.value || '').trim();
  if (target) window.poeCompanion.openOfficialMarket(target).catch(e => { $('import-message').textContent = e.message; });
});
$('import-paste-pob')?.addEventListener('click', async () => {
  const text = (await navigator.clipboard.readText().catch(() => '')).trim();
  const codeTab = document.querySelector('.import-method-tab[data-import-tab="code"]');
  codeTab?.click();
  if ($('build-import-content')) $('build-import-content').value = text;
  if (text) $('parse-build-import')?.click();
  else $('import-message').textContent = 'No PoB2 code found in clipboard; copy your export code from Mobalytics/PoB2 and paste it here.';
});
function poe2NinjaUrl() {
  const asc = activeBuildState.ascendancy || '';
  const cls = activeBuildState.className || '';
  const q = encodeURIComponent(asc || cls || '');
  return q ? `https://poe.ninja/poe2/builds?class=${q}` : 'https://poe.ninja/poe2/builds';
}
$('open-poe2-ninja')?.addEventListener('click', async () => {
  try { await window.poeCompanion.openOfficialMarket(poe2NinjaUrl()); }
  catch (e) { $('import-message').textContent = e.message; }
});
$('parse-build-import')?.addEventListener('click', async () => {
  const raw = ($('build-import-content')?.value || '').trim();
  if (!raw) { $('import-message').textContent = 'Paste a PoB2 code, XML, or JSON first.'; return; }
  if (/^<PathOfBuilding/i.test(raw) || raw.includes('<Build ') || /^[A-Za-z0-9+/_=-]{40,}$/.test(raw) || raw.startsWith('{')) {
    try {
      const pob = await window.poeCompanion.decodePob(raw);
      pendingImportDraft = buildDraftFromExtracted({ ...pob, raw }, 'PoB2 / Build');
      $('import-message').textContent = `Build parsed ✓ (${[pob.className, pob.ascendancy, pob.mainSkill].filter(Boolean).join(' · ')})`;
      renderImportPreview();
      return;
    } catch (err) {
      if (!raw.startsWith('{')) {
        $('import-message').textContent = `PoB2 parse error: ${err.message}`;
        return;
      }
    }
  }
  try {
    const json = JSON.parse(raw);
    pendingImportDraft = buildDraftFromExtracted({
      title: json.name || json.title || 'JSON Build',
      className: json.class || '',
      ascendancy: json.ascendancy || '',
      mainSkill: json.mainSkill || json.skill || '',
      description: json.notes || '',
      raw
    }, 'JSON');
    $('import-message').textContent = 'JSON build data parsed ✓';
    renderImportPreview();
  } catch {
    $('import-message').textContent = 'Could not recognize a valid PoB2 share code, XML, or JSON.';
  }
});
$('import-build')?.addEventListener('click', async () => {
  try {
    const data = await window.poeCompanion.importBuild();
    if (!data) return;
    if (data.parsed) {
      if ($('build-import-content')) $('build-import-content').value = data.content || '';
      pendingImportDraft = buildDraftFromExtracted(data.parsed, `File (${data.name})`);
      $('import-message').textContent = `Imported and verified ${data.name} ✓`;
      renderImportPreview();
      return;
    }
    const raw = String(data.content || '').trim();
    if ($('build-import-content')) $('build-import-content').value = raw;
    if (/^<PathOfBuilding/i.test(raw) || raw.includes('<Build ') || /^[A-Za-z0-9+/_=-]{40,}$/.test(raw) || raw.startsWith('{')) {
      const pob = await window.poeCompanion.decodePob(raw);
      pendingImportDraft = buildDraftFromExtracted({ ...pob, title: pob.title || data.name.replace(/\.[^.]+$/, ''), raw }, `File (${data.name})`);
      $('import-message').textContent = `Imported ${data.name} and parsed PoB2 data ✓`;
      renderImportPreview();
      return;
    }
    try {
      const json = JSON.parse(raw);
      pendingImportDraft = buildDraftFromExtracted({
        title: json.name || json.title || data.name.replace(/\.[^.]+$/, ''),
        className: json.class || '',
        ascendancy: json.ascendancy || '',
        mainSkill: json.mainSkill || json.skill || '',
        description: json.notes || '',
        raw
      }, `File (${data.name})`);
      $('import-message').textContent = `Parsed ${data.name} as JSON ✓`;
      renderImportPreview();
    } catch {
      $('import-message').textContent = `Read ${data.name}, but no valid PoB2/XML/JSON structure was found.`;
    }
  } catch (e) { $('import-message').textContent = 'Import error: ' + e.message; }
});
initClassOptions();
window.filterWorkspace?.init();

// Quick-access sidebar & topbar actions
$('qa-trade')?.addEventListener('click', () => {
  const lg = encodeURIComponent($('market-league')?.value || 'Conquerors of Wraeclast');
  window.poeCompanion.openOfficialMarket(`https://www.pathofexile.com/trade2/search/poe2/${lg}`).catch(() => {});
});
$('qa-ninja')?.addEventListener('click', () => window.poeCompanion.openOfficialMarket(poe2NinjaUrl()).catch(() => {}));
$('qa-mobalytics')?.addEventListener('click', () => window.poeCompanion.openOfficialMarket('https://mobalytics.gg/poe-2/builds').catch(() => {}));
$('qa-poe2db')?.addEventListener('click', () => window.poeCompanion.openOfficialMarket('https://poe2db.tw/us/').catch(() => {}));
$('qa-overlay')?.addEventListener('click', () => openTradeItem({ clipboard: true }));

// Build Planner: interactive gem links, gear trade/filter targets, campaign milestones & notes.
const CAMPAIGN_MILESTONES = [
  { cat: 'acts', title: 'Act 1 · King in the Mists (Freythorn)', reward: '+30 Spirit' },
  { cat: 'acts', title: 'Act 1 · Candlemass (Ogham Manor)', reward: '+20 Max Life' },
  { cat: 'acts', title: 'Act 2 · Kabala (Keth)', reward: '+2 Passive' },
  { cat: 'acts', title: 'Act 2 · Sisters of Garukhan (Spires of Deshar)', reward: '+10% Light Res' },
  { cat: 'acts', title: 'Act 3 · Ignagduk, Bog Witch (Azak Bog)', reward: '+30 Spirit' },
  { cat: 'acts', title: 'Act 3 · Blackjaw (Jiquani\'s Machinarium)', reward: '+10% Fire Res' },
  { cat: 'acts', title: 'Act 3 · Mighty Silverfist (Jungle Ruins)', reward: '+2 Passive' },
  { cat: 'endgame', title: 'Trial of the Sekhemas', reward: 'Ascendancy 1–2' },
  { cat: 'endgame', title: 'Trial of Chaos (Temple of Chaos)', reward: 'Ascendancy 3–4' },
  { cat: 'endgame', title: 'Endgame Elemental Resistances', reward: '75%+ Cap' }
];
let plannerMilestones = {};
let currentGearItems = [];
let currentEquipmentSets = [];
let currentJewels = [];
let activeEquipmentSetId = '1';
let activeWeaponSetId = 1;
let selectedSlotKey = 'Weapon 1';
let currentIconMap = {};
let GEM_ICON_DB = {};
fetch('../assets/gem-icons.json').then(r => r.json()).then(db => {
  GEM_ICON_DB = db || {};
  renderPlannerSkills();
}).catch(() => {});
let gemFilterMode = 'all';
let gearFilterMode = 'all';
let milestoneFilterMode = 'all';
let plannerStatCat = 'all';
let plannerStatQuery = '';
let plannerStatsExpanded = false;
let lastPlannerStats = null;
let autoSaveTimer;

function inferSlotFromName(text) {
  const t = String(text || '').toLowerCase();
  if (/bow|wand|staff|quarterstaff|warstaff|sword|mace|axe|dagger|kris|shank|knife|flail|spear|crossbow|sceptre|talisman|weapon/i.test(t)) return 'Weapon 1';
  if (/shield|buckler|quiver|focus|targe|crest|offhand/i.test(t)) return 'Weapon 2';
  if (/helm|hood|tiara|circlet|crown|mask|cap/i.test(t)) return 'Helmet';
  if (/robe|vest|jacket|raiment|cuirass|armour|coat|garb|chest|platemail|brigandine|mantle|mail|plate|regalia|markings|doublet|tunic|scales|frock|hauberk/i.test(t)) return 'Body Armour';
  if (/glove|gauntlet|mitt|wrap/i.test(t)) return 'Gloves';
  if (/boot|greave|slipper|sandal/i.test(t)) return 'Boots';
  if (/amulet|pendant|coin|chain|gaze/i.test(t)) return 'Amulet';
  if (/ring|signet|torment|polcirkeln/i.test(t)) return 'Ring';
  if (/belt|sash|headhunter|mageblood/i.test(t)) return 'Belt';
  if (/jewel|diamond|sapphire|emerald|ruby|timeless|time-lost|megalomaniac|from nothing|controlled metamorphosis|prism of belief|against the darkness|conqueror'?s demand|heroic tragedy|grand spectrum/i.test(t)) return 'Jewel';
  return 'Gear';
}

const PRIMARY_GEAR_SLOTS = [
  { key: 'Weapon 1', area: 'weapon1', label: 'Main Hand' },
  { key: 'Helmet', area: 'helmet', label: 'Helmet' },
  { key: 'Weapon 2', area: 'weapon2', label: 'Off Hand' },
  { key: 'Ring 1', area: 'ring1', label: 'Ring 1' },
  { key: 'Body Armour', area: 'body', label: 'Body Armour' },
  { key: 'Amulet', area: 'amulet', label: 'Amulet' },
  { key: 'Ring 2', area: 'ring2', label: 'Ring 2' },
  { key: 'Gloves', area: 'gloves', label: 'Gloves' },
  { key: 'Belt', area: 'belt', label: 'Belt' },
  { key: 'Boots', area: 'boots', label: 'Boots' }
];

function isTwoHandWeaponItem(item) {
  if (!item) return false;
  if (typeof item.isTwoHanded === 'boolean') return item.isTwoHanded;
  const cls = String(item.itemClass || '').toLowerCase();
  if (cls) {
    if (/two hand|2h|\bbows?\b|\bcrossbows?\b|\bstaves\b|\bstaff\b|\bquarterstaves\b|\bquarterstaff\b|\bwarstaves\b|\btalismans?\b/.test(cls)) return true;
    if (/one hand|1h|shield|buckler|quiver|focus|foci|wand|sceptre|dagger|flail|targe|crest|amulet/.test(cls)) return false;
  }
  const base = String(item.baseType || '').toLowerCase();
  if (/\b(?:shield|buckler|targe|focus|quiver|sceptre|wand|dagger|flail|amulet)\b/.test(base)) return false;
  return /\b(?:greatsword|greathammer|greatmace|greataxe|greatstaff|quarterstaff|warstaff|staff|talisman|crossbow|longbow|shortbow|bow|two[\s-]hand)\b/.test(base);
}

function getFallbackGearAsset(slot, baseType) {
  const s = `${slot || ''} ${baseType || ''}`.toLowerCase();
  if (/shield|buckler|quiver|focus|targe|crest|oaksworn|offhand|off hand/.test(s)) return 'offhand.png';
  if (/sword|greatsword|blade/.test(s)) return 'sword.png';
  if (/dagger|kris|shank|knife|stiletto|poignard|cinquedea|dirk|ripper|\bsai\b/.test(s)) return 'dagger.png';
  if (/sceptre/.test(s)) return 'sceptre.png';
  if (/bow/.test(s)) return 'bow.png';
  if (/wand/.test(s)) return 'wand.png';
  if (/weapon 1|weapon 2|main hand|spear|staff|quarterstaff|warstaff|talisman|flail|mace|axe|crossbow/.test(s)) return 'weapon.png';
  if (/helmet|helm|hood|tiara|circlet|crown|cap|mask/.test(s)) return 'helmet.png';
  if (/body|armour|robe|vest|jacket|raiment|cuirass|coat|platemail|brigandine|mantle|mail|plate|regalia|markings|doublet|tunic|scales|frock|hauberk|garb/.test(s)) return 'body.png';
  if (/gloves|gauntlet|mitt|wrap/.test(s)) return 'gloves.png';
  if (/boot|greave|slipper|sandal/.test(s)) return 'boots.png';
  if (/amulet|pendant|coin|gaze|chain/.test(s)) return 'amulet.png';
  if (/ring|signet|torment|polcirkeln/.test(s)) return 'ring.png';
  if (/belt|sash|headhunter|mageblood/.test(s)) return 'belt.png';
  return 'jewel.png';
}

function findIconInMapLoose(rawKey) {
  const exact = String(rawKey || '').trim().toLowerCase();
  if (!exact) return '';
  const val = currentIconMap[exact];
  if (val && typeof val === 'string' && !/SkillIcons/i.test(val) && !isPoisonedIconUrl(val)) return val;
  const loose = exact.replace(/[^a-z0-9]/g, '');
  if (!loose || loose.length < 4) return '';
  for (const [k, v] of Object.entries(currentIconMap || {})) {
    if (!v || typeof v !== 'string' || /SkillIcons/i.test(v) || isPoisonedIconUrl(v)) continue;
    if (k.replace(/[^a-z0-9]/g, '') === loose) return v;
  }
  return '';
}

function resolveItemAssetUrl(it, slotLabel = '') {
  if (!it) return { src: `../assets/gear/${getFallbackGearAsset(slotLabel, '')}`, isFallback: true };
  const isUnique = String(it.rarity || '').toLowerCase() === 'unique';
  const nameKey = String(it.name || '').trim().toLowerCase();
  const baseKey = String(it.baseType || '').trim().toLowerCase();
  const explicit = isUnique
    ? (findIconInMapLoose(nameKey) || findIconInMapLoose(baseKey))
    : findIconInMapLoose(baseKey);
  if (explicit) {
    return { src: explicit, isFallback: false };
  }
  return { src: `../assets/gear/${getFallbackGearAsset(slotLabel || it.slot, it.baseType)}`, isFallback: true };
}

window.__poeGetResolvedItemIcon = it => {
  if (!it) return '';
  const { src, isFallback } = resolveItemAssetUrl(it, it.slot || '');
  return !isFallback && src ? src : '';
};

function slotIconHtml(slot, baseType, itemName = '', itemObj = null) {
  const it = itemObj || { slot, baseType, name: itemName, rarity: itemName ? 'unique' : 'rare' };
  const { src, isFallback } = resolveItemAssetUrl(it, slot);
  const fallbackSrc = `../assets/gear/${getFallbackGearAsset(slot, baseType)}`;
  const cls = `gear-slot-img${isFallback ? ' is-fallback-img' : ''}`;
  return `<img class="${cls}" src="${escapeHtml(src)}" loading="lazy" alt="" onerror="this.onerror=null;this.src='${escapeHtml(fallbackSrc)}';this.classList.add('is-fallback-img')">`;
}

const SPIRIT_GEM_RX = /^(?:Herald|Archmage|Wind Dancer|Combat Frenzy|Cast on|Raging Spirits|Blasphemy|Attrition|Ghost Dance|Grim Feast|Blink|Withering Presence|Lingering Illusion|Time of Need|Berserk|Charge Infusion|Overwhelming Presence|Alchemist's Boon|Scavenged Plating|Magma Barrier|Sacrifice|Purity|War Banner|Defiance Banner|Dread Banner|Arctic Armour|Vitality|Clarity|Precision|Cannibalism|Blood of the Arena|Sand of the Dunes|Blood Pool|Convalescence|Elemental Conflux|Plague Bearer|Companion|Tame Beast)/i;

function looseGemIconKey(name) {
  return String(name || '').toLowerCase().replace(/\s*\[lv\d+\]/gi, '').replace(/[^a-z0-9]/g, '');
}

const GEM_ICON_LOOSE_ALIASES = {
  martialtempo: 'rapidattacksi',
  arcanetempo: 'rapidcastingi',
  arcanetempoii: 'rapidcastingii',
  scattershot: 'multishoti',
  concentratedeffect: 'concentratedarea',
  primalarmament: 'elementalarmamenti',
  inspiration: 'efficiencyi',
  inspirationii: 'efficiencyii',
  overpower: 'stuni',
  overpowerii: 'stunii',
  persistence: 'prolongeddurationi',
  comorbidity: 'escalatingpoison',
  decelerationii: 'heavyprojectilesii',
  additionalremnantii: 'abundantremnantsii',
  dissipateii: 'harmonicremnantsii',
  interludeii: 'remnantresonance',
  soulthief: 'manaleech',
  chaosinfusion: 'chaosattunement',
  coldinfusion: 'coldattunement',
  fireinfusion: 'fireattunement',
  lightninginfusion: 'lightningattunement'
};

let gemIconLooseCache = null;
function resolveLooseGemDbIcon(rawKey) {
  if (!gemIconLooseCache && Object.keys(GEM_ICON_DB).length) {
    gemIconLooseCache = new Map();
    for (const [k, v] of Object.entries(GEM_ICON_DB)) {
      const lk = looseGemIconKey(k);
      if (lk && !gemIconLooseCache.has(lk)) gemIconLooseCache.set(lk, v);
    }
  }
  const lk = looseGemIconKey(rawKey);
  if (!lk) return '';
  const aliased = GEM_ICON_LOOSE_ALIASES[lk];
  if (currentIconMap[rawKey]) return currentIconMap[rawKey];
  for (const [ck, cv] of Object.entries(currentIconMap || {})) {
    const lck = looseGemIconKey(ck);
    if (lck === lk || (aliased && lck === aliased)) return cv;
  }
  if (!gemIconLooseCache) return '';
  return gemIconLooseCache.get(lk) || (aliased ? gemIconLooseCache.get(aliased) : '') || '';
}

function gemIconUrl(name, fallback) {
  const clean = String(name || '').replace(/\s*\[Lv\d+\]/gi, '').trim().toLowerCase();
  const noRoman = clean.replace(/\s+(?:i|ii|iii|iv|v)$/i, '').trim();
  return currentIconMap[clean]
    || GEM_ICON_DB[clean]
    || resolveLooseGemDbIcon(clean)
    || currentIconMap[noRoman]
    || GEM_ICON_DB[noRoman]
    || resolveLooseGemDbIcon(noRoman)
    || fallback;
}

function renderPlannerSkills() {
  const box = $('planner-skills-visual');
  if (!box) return;
  const q = ($('planner-gem-search')?.value || '').trim().toLowerCase();
  const allLines = ($('planner-skills')?.value || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  if ($('planner-kpi-gems')) $('planner-kpi-gems').textContent = `${allLines.length} Gem Groups`;
  const lines = allLines.map((line, i) => ({ line, num: i + 1 })).filter(({ line }) => {
    const isMain = /^\[(?:Ana|Main)\]/i.test(line);
    const clean = line.replace(/^\[(?:Ana|Main|Spirit)\]\s*/i, '');
    const firstGem = clean.split(/\s*\+\s*/)[0].replace(/\s*\[Lv\d+\]/i, '').trim();
    const isSpirit = /^\[Spirit\]/i.test(line) || SPIRIT_GEM_RX.test(firstGem);
    if (gemFilterMode === 'main' && !isMain) return false;
    if (gemFilterMode === 'spirit' && !isSpirit) return false;
    return !q || line.toLowerCase().includes(q);
  });
  box.innerHTML = lines.length
    ? lines.map(({ line, num }) => {
        const isMain = /^\[(?:Ana|Main)\]/i.test(line);
        const clean = line.replace(/^\[(?:Ana|Main|Spirit)\]\s*/i, '');
        const parts = clean.split(/\s*\+\s*/).filter(Boolean);
        const rawActive = parts[0] || '';
        const lvMatch = rawActive.match(/\[Lv(\d+)\]/i);
        const active = rawActive.replace(/\s*\[Lv\d+\]/gi, '').trim();
        const supports = parts.slice(1).map(s => s.replace(/\s*\[Lv\d+\]/gi, '').trim());
        const isSpirit = /^\[Spirit\]/i.test(line) || SPIRIT_GEM_RX.test(active);
        const activeIcon = gemIconUrl(active, isSpirit ? '../assets/gems/spirit.png' : '../assets/gems/skill.png');
        const badgeCls = isMain ? 'is-main' : isSpirit ? 'is-spirit' : 'is-active';
        const badgeText = isMain ? 'MAIN' : isSpirit ? 'SPIRIT' : 'ACTIVE';
        const subMeta = [lvMatch ? `Level ${lvMatch[1]}` : '', isSpirit ? 'Spirit' : `${parts.length}L`].filter(Boolean).join(' · ');
        const supportsHtml = supports.length
          ? `<div class="skill-supports-v2">${supports.map(s => {
              const supIcon = gemIconUrl(s, '../assets/gems/support.png');
              return `<button type="button" class="support-row" data-copy-gem="${escapeHtml(s)}" data-gem-name="${escapeHtml(s)}" data-gem-kind="support" data-gem-icon="${escapeHtml(supIcon)}"><img class="gem-icon-v2" src="${escapeHtml(supIcon)}" alt=""><span>${escapeHtml(s)}</span></button>`;
            }).join('')}</div>`
          : '';
        return `<div class="skill-card-v2 ${badgeCls}">
          <div class="skill-card-head-v2">
            <button type="button" class="skill-active-btn-v2" data-copy-gem="${escapeHtml(active)}" data-gem-name="${escapeHtml(active)}" data-gem-kind="${isSpirit ? 'spirit' : 'skill'}" data-gem-level="${lvMatch ? escapeHtml(lvMatch[1]) : ''}" data-gem-icon="${escapeHtml(activeIcon)}">
              <span class="skill-icon-box"><img class="skill-active-icon-v2" src="${escapeHtml(activeIcon)}" alt=""><span class="skill-num-badge">${num}</span></span>
              <span class="skill-title-col"><strong class="skill-active-name">${escapeHtml(active)}</strong><small class="skill-sub-meta">${escapeHtml(subMeta)}</small></span>
            </button>
            <span class="skill-role-badge ${badgeCls}">${badgeText}</span>
          </div>
          ${supportsHtml}
        </div>`;
      }).join('')
    : '<div class="empty"><small>No skill links to display. Import a PoB2 code/template or add below.</small></div>';
  if (lines.length) prefetchVisibleGemTooltips(lines);
}

function normalizeManualOrLegacyItems() {
  const manualLines = ($('planner-gear')?.value || '').split(/\r?\n/).map(l => l.trim()).filter(l => l && !/^Crafted:/i.test(l));
  const items = currentGearItems.length
    ? currentGearItems.filter(it => !/^Crafted:/i.test(it.baseType || ''))
    : manualLines.map(line => {
        const m = line.match(/^(.+?)\s*\(([^)]+)\)$/);
        return {
          slot: inferSlotFromName(line),
          set: 1,
          name: m ? m[1].trim() : '',
          baseType: m ? m[2].trim() : line,
          rarity: m ? 'unique' : 'rare',
          mods: [],
          isBaseOnly: !m
        };
      });
  const primary = {};
  const utility = [];
  const jewels = [...currentJewels];
  const slotMatchOrder = [
    { key: 'Weapon 1', rx: /weapon 1|main hand/i },
    { key: 'Weapon 2', rx: /weapon 2|offhand/i },
    { key: 'Helmet', rx: /helmet/i },
    { key: 'Body Armour', rx: /body/i },
    { key: 'Gloves', rx: /gloves/i },
    { key: 'Boots', rx: /boots/i },
    { key: 'Amulet', rx: /amulet/i },
    { key: 'Ring 1', rx: /ring 1|^ring$/i },
    { key: 'Ring 2', rx: /ring 2|^ring$/i },
    { key: 'Belt', rx: /belt/i }
  ];
  for (const it of items) {
    const label = `${it.slot || ''} ${it.baseType || ''}`;
    if (/flask|charm/i.test(label)) {
      utility.push(it);
      continue;
    }
    if (/jewel/i.test(it.slot || '') || (/diamond|sapphire|emerald|ruby/i.test(label) && !/ring|amulet|flask|charm/i.test(label))) {
      if (!currentJewels.length) jewels.push(it);
      continue;
    }
    const inferredSlot = it.slot || inferSlotFromName(it.baseType);
    const target = slotMatchOrder.find(s => !primary[s.key] && s.rx.test(inferredSlot));
    if (target) primary[target.key] = it;
  }
  return {
    sets: [{ id: '1', title: 'Active Equipment', activeWeaponSet: 1, primary, weaponSets: [], utility, unresolved: [] }],
    activeSet: { id: '1', title: 'Active Equipment', activeWeaponSet: 1, primary, weaponSets: [], utility, unresolved: [] },
    primaryMap: primary,
    weaponSets: [],
    utility,
    unresolvedMap: new Map(),
    jewels
  };
}

function resolveActiveGearModel() {
  if (!currentEquipmentSets.length) return normalizeManualOrLegacyItems();
  const activeSet = currentEquipmentSets.find(s => String(s.id) === String(activeEquipmentSetId)) || currentEquipmentSets[0];
  const primaryMap = { ...(activeSet.primary || {}) };
  const weaponSets = Array.isArray(activeSet.weaponSets) ? activeSet.weaponSets : [];
  const hasExtraWeaponSets = weaponSets.some(ws => ws.id > 1 && (ws.slots?.['Weapon 1'] || ws.slots?.['Weapon 2']));
  if (hasExtraWeaponSets) {
    const ws = weaponSets.find(w => w.id === activeWeaponSetId) || weaponSets[0];
    if (ws?.slots) {
      if (ws.slots['Weapon 1']) primaryMap['Weapon 1'] = ws.slots['Weapon 1'];
      else delete primaryMap['Weapon 1'];
      if (ws.slots['Weapon 2']) primaryMap['Weapon 2'] = ws.slots['Weapon 2'];
      else delete primaryMap['Weapon 2'];
    }
  }
  const unresolvedMap = new Map();
  for (const u of (activeSet.unresolved || [])) {
    if (u?.slot) unresolvedMap.set(u.slot, u);
  }
  return {
    sets: currentEquipmentSets,
    activeSet,
    primaryMap,
    weaponSets: hasExtraWeaponSets ? weaponSets : [],
    utility: Array.isArray(activeSet.utility) ? activeSet.utility : [],
    unresolvedMap,
    jewels: Array.isArray(activeSet.jewels) && activeSet.jewels.length ? activeSet.jewels : currentJewels
  };
}

function itemRarityMeta(it) {
  const r = String(it?.rarity || '').toLowerCase();
  if (r === 'unique') return { cls: 'is-unique', label: 'Unique' };
  if (r === 'rare') return { cls: 'is-rare', label: 'Rare' };
  if (r === 'magic') return { cls: 'is-magic', label: 'Magic' };
  return { cls: 'is-normal', label: 'Normal' };
}

function inferPlannerItemClass(it, slotLabel = '') {
  if (it?.itemClass) return it.itemClass;
  const baseOrName = `${it?.baseType || ''} ${it?.name || ''}`.trim();
  const s = String(slotLabel || it?.slot || '').toLowerCase();
  if (/ring/.test(s)) return 'Rings';
  if (/amulet/.test(s)) return 'Amulets';
  if (/belt/.test(s)) return 'Belts';
  if (/helm/.test(s)) return 'Helmets';
  if (/glove/.test(s)) return 'Gloves';
  if (/boot/.test(s)) return 'Boots';
  if (/body/.test(s)) return 'Body Armours';
  if (/jewel/.test(s)) return 'Jewels';
  if (/flask/.test(s)) return 'Flasks';
  if (/charm/.test(s)) return 'Charms';
  return window.PoeCraftingCore?.inferItemClassHeuristic?.(baseOrName, '') || '';
}

function extractRawHeaderTierMap(it) {
  const map = new Map();
  const raw = String(it?.rawText || '');
  if (!raw || !/\{/.test(raw)) return map;
  let pending = null;
  for (const rawLine of raw.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || /^-{4,}$/.test(line)) { pending = null; continue; }
    if (line.startsWith('{') && line.endsWith('}')) {
      const affixMatch = line.match(/\b(Prefix|Suffix)\b/i);
      const tierMatch = line.match(/\(\s*(?:Tier|Rank)\s*:\s*(\d+)\s*\)/i);
      const nameMatch = line.match(/"([^"]+)"/);
      pending = {
        affix: affixMatch ? affixMatch[1].toLowerCase() : '',
        tierNum: tierMatch ? Number(tierMatch[1]) : null,
        affixName: nameMatch ? nameMatch[1] : ''
      };
      continue;
    }
    if (pending && (pending.affix || pending.tierNum)) {
      const cleanKey = line.replace(/\{[^}]+\}/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
      map.set(cleanKey, pending);
      pending = null;
    }
  }
  return map;
}

function resolvePlannerModTierSpec(line, item, groupKey, headerMap, slotLabel = '') {
  const kind = String(groupKey || 'explicit').toLowerCase();
  const isTr = window.PoeI18n?.getLanguage?.() === 'tr';
  const staticBadges = {
    implicit: { label: 'I', cls: 'tier-sq is-implicit', title: 'Implicit' },
    enchant: { label: 'E', cls: 'tier-sq is-enchant', title: 'Enchant' },
    rune: { label: 'R', cls: 'tier-sq is-rune', title: isTr ? 'Rün / Augment' : 'Rune / Augment' },
    augment: { label: 'R', cls: 'tier-sq is-rune', title: isTr ? 'Rün / Augment' : 'Rune / Augment' },
    bonded: { label: 'B', cls: 'tier-sq is-bonded', title: 'Bonded' }
  };
  if (staticBadges[kind]) return staticBadges[kind];

  const rarity = String(item?.rarity || '').toLowerCase();
  const originMap = { explicit: 'Explicit', fractured: 'Fractured', desecrated: 'Desecrated', crafted: 'Crafted', target: 'Explicit' };
  const kindCls = ['fractured', 'desecrated', 'crafted'].includes(kind) ? `is-${kind}` : '';

  if (rarity === 'unique' && ['explicit', 'crafted', 'target'].includes(kind)) {
    return { label: 'U', cls: 'tier-sq is-unique', title: isTr ? 'Unique Modu' : 'Unique Modifier' };
  }

  const hdr = headerMap?.get(String(line || '').replace(/\s+/g, ' ').trim().toLowerCase());
  const itemClass = inferPlannerItemClass(item, slotLabel);
  let affix = hdr?.affix || '';
  let tierNum = Number.isFinite(hdr?.tierNum) ? hdr.tierNum : null;
  let modLevel = null;
  let ranges = null;

  if (window.PoeCraftingCore?.resolveModifierDetails) {
    try {
      const det = window.PoeCraftingCore.resolveModifierDetails(line, itemClass, {
        defaultOrigin: originMap[kind] || 'Explicit',
        affixType: affix || undefined,
        tierNum: tierNum || undefined,
        fractured: kind === 'fractured',
        desecrated: kind === 'desecrated'
      });
      if (det) {
        if (!affix && (det.affixType === 'prefix' || det.affixType === 'suffix')) affix = det.affixType;
        if (!tierNum && Number.isFinite(det.tierNum)) tierNum = det.tierNum;
        if (Number.isFinite(det.modLevel)) modLevel = det.modLevel;
        if (Array.isArray(det.rollRanges) && det.rollRanges.length) ranges = det.rollRanges;
      }
    } catch {}
  }

  let label = '';
  let affixCls = '';
  if (affix === 'prefix') {
    affixCls = 'is-prefix';
    label = tierNum ? `P${tierNum}` : 'P';
  } else if (affix === 'suffix') {
    affixCls = 'is-suffix';
    label = tierNum ? `S${tierNum}` : 'S';
  } else if (tierNum) {
    label = `T${tierNum}`;
  } else {
    const fallback = { fractured: 'F', desecrated: 'D', crafted: 'C' };
    label = fallback[kind] || 'M';
  }

  const isT1 = /^[PS]1$/i.test(label);
  const tipParts = [];
  if (affix === 'prefix') tipParts.push('Prefix');
  else if (affix === 'suffix') tipParts.push('Suffix');
  if (tierNum) tipParts.push(`Tier ${tierNum}`);
  if (hdr?.affixName) tipParts.push(`"${hdr.affixName}"`);
  if (modLevel) tipParts.push(`mLvl ${modLevel}`);
  if (ranges?.length) tipParts.push(ranges.map(r => `[${r[0]}-${r[1]}]`).join(' / '));
  tipParts.push(originMap[kind] || 'Explicit');

  return {
    label,
    cls: ['tier-sq', affixCls, isT1 ? 'is-t1' : '', kindCls].filter(Boolean).join(' '),
    title: tipParts.join(' · ')
  };
}

function formatModLinesHtml(lines, item, groupKey, headerMap, slotLabel) {
  return lines.map(line => {
    const spec = resolvePlannerModTierSpec(line, item, groupKey, headerMap, slotLabel);
    return `<div class="insp-mod-line"><span class="${spec.cls}" title="${escapeHtml(spec.title)}">${escapeHtml(spec.label)}</span><span class="insp-mod-text">${escapeHtml(line)}</span></div>`;
  }).join('');
}

const IP = window.PoeItemPresentation || {
  resolveItemPresentation: it => ({ primaryName: it?.name || it?.baseType || 'Unknown', secondaryName: '', tooltipTitle: it?.name || it?.baseType || '' }),
  buildSocketSummary: () => ({ total: 0, knownTotal: 0, occupied: 0, empty: 0, sockets: [] }),
  classifyUtilityKind: it => (/charm/i.test(`${it?.slot} ${it?.baseType}`) ? 'charm' : 'flask'),
  buildModifierDisplayGroups: () => []
};

function neutralAugmentSvg(isEmpty) {
  if (isEmpty) {
    return `<svg class="aug-svg is-empty" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><polygon points="12 3 20 8.5 20 15.5 12 21 4 15.5 4 8.5"/></svg>`;
  }
  return `<svg class="aug-svg is-filled" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><polygon points="12 2.5 20 8.5 20 15.5 12 21.5 4 15.5 4 8.5"/><polygon points="12 7 16 12 12 17 8 12" fill="rgba(228,193,136,0.22)"/></svg>`;
}

function renderAugmentIconHtml(aug) {
  if (!aug || aug.state === 'empty') return neutralAugmentSvg(true);
  const url = aug.icon || findIconInMapLoose(aug.name);
  if (url && typeof url === 'string' && !/SkillIcons|passives|runesocketfilled|soulcoressocketfilled/i.test(url)) {
    return `<img class="aug-icon-img" src="${escapeHtml(url)}" loading="lazy" alt="" referrerpolicy="no-referrer" onerror="this.style.display='none';this.nextElementSibling.style.display='block'"><span class="aug-svg-fallback" style="display:none">${neutralAugmentSvg(false)}</span>`;
  }
  return neutralAugmentSvg(false);
}

function collectModifierGroups(it) {
  return IP.buildModifierDisplayGroups(it);
}

function collectCoreStats(it) {
  const stats = [];
  const off = it?.offence || {};
  const def = it?.defences || {};
  const req = it?.requirements || {};
  if (off.physicalDamage) stats.push({ k: 'Physical Damage', v: off.physicalDamage });
  if (off.elementalDamage) stats.push({ k: 'Elemental Damage', v: off.elementalDamage });
  if (off.chaosDamage) stats.push({ k: 'Chaos Damage', v: off.chaosDamage });
  if (off.attacksPerSecond) stats.push({ k: 'Attacks / sec', v: String(off.attacksPerSecond) });
  if (off.critChance) stats.push({ k: 'Critical Chance', v: `${off.critChance}%` });
  if (off.weaponRange) stats.push({ k: 'Weapon Range', v: String(off.weaponRange) });
  if (off.physDps > 0) stats.push({ k: 'Phys DPS (Calc)', v: String(off.physDps), calc: true });
  if (off.eleDps > 0) stats.push({ k: 'Ele DPS (Calc)', v: String(off.eleDps), calc: true });
  if (off.totalDps > 0) stats.push({ k: 'Total DPS (Calc)', v: String(off.totalDps), calc: true });
  if (def.armour > 0) stats.push({ k: 'Armour', v: String(def.armour) });
  if (def.evasion > 0) stats.push({ k: 'Evasion', v: String(def.evasion) });
  if (def.energyShield > 0) stats.push({ k: 'Energy Shield', v: String(def.energyShield) });
  if (def.blockChance > 0) stats.push({ k: 'Block Chance', v: `${def.blockChance}%` });
  if (def.spirit > 0) stats.push({ k: 'Spirit', v: String(def.spirit) });
  if (it?.quality > 0) stats.push({ k: 'Quality', v: `+${it.quality}%` });
  if (it?.itemLevel > 0) stats.push({ k: 'Item Level', v: String(it.itemLevel) });
  if (it?.sockets > 0) stats.push({ k: 'Sockets', v: it.socketString ? `${it.sockets} (${it.socketString})` : String(it.sockets) });
  const reqParts = [];
  if (it?.levelReq > 0) reqParts.push(`Lv ${it.levelReq}`);
  if (req.str > 0) reqParts.push(`${req.str} Str`);
  if (req.dex > 0) reqParts.push(`${req.dex} Dex`);
  if (req.int > 0) reqParts.push(`${req.int} Int`);
  if (reqParts.length) stats.push({ k: 'Requirements', v: reqParts.join(' · ') });
  return stats;
}

function buildFallbackRawText(it) {
  if (!it) return '';
  const rarityTitle = { unique: 'Unique', rare: 'Rare', magic: 'Magic', normal: 'Normal' }[String(it.rarity || 'rare').toLowerCase()] || 'Rare';
  const lines = [];
  if (it.itemClass) lines.push(`Item Class: ${it.itemClass}`);
  lines.push(`Rarity: ${rarityTitle}`);
  if (it.name) lines.push(it.name);
  if (it.baseType) lines.push(it.baseType);
  if (it.quality > 0) lines.push(`Quality: +${it.quality}%`);
  if (it.sockets > 0) lines.push(`Sockets: ${it.socketString || 'S '.repeat(it.sockets).trim()}`);
  if (it.itemLevel > 0) lines.push(`Item Level: ${it.itemLevel}`);
  const groups = collectModifierGroups(it);
  if (groups.length) {
    lines.push('--------');
    for (const g of groups) {
      for (const l of g.lines) lines.push(g.key === 'implicit' ? `${l} (implicit)` : l);
    }
  }
  if (it.flags?.corrupted) lines.push('Corrupted');
  if (it.flags?.mirrored) lines.push('Mirrored');
  return lines.join('\n');
}

function resolveSelectedEntry(model) {
  if (selectedSlotKey?.startsWith('utility:')) {
    const idx = Number(selectedSlotKey.split(':')[1]);
    const item = model.utility[idx];
    if (item) return { key: selectedSlotKey, slotLabel: item.slot || 'Utility', item };
  } else if (selectedSlotKey?.startsWith('jewel:')) {
    const idx = Number(selectedSlotKey.split(':')[1]);
    const item = model.jewels[idx];
    if (item) return { key: selectedSlotKey, slotLabel: item.nodeId ? `Passive Jewel (#${item.nodeId})` : 'Passive Jewel', item };
  } else if (selectedSlotKey) {
    const w1 = model.primaryMap['Weapon 1'];
    const w2 = model.primaryMap['Weapon 2'];
    if (selectedSlotKey === 'Weapon 2' && !w2 && w1 && isTwoHandWeaponItem(w1)) {
      return { key: 'Weapon 2', slotLabel: 'Off Hand', item: null, occupiedBy2H: w1 };
    }
    const item = model.primaryMap[selectedSlotKey];
    if (item) return { key: selectedSlotKey, slotLabel: PRIMARY_GEAR_SLOTS.find(s => s.key === selectedSlotKey)?.label || selectedSlotKey, item };
    const unresolved = model.unresolvedMap.get(selectedSlotKey);
    if (unresolved) return { key: selectedSlotKey, slotLabel: selectedSlotKey, item: null, unresolved };
    return { key: selectedSlotKey, slotLabel: PRIMARY_GEAR_SLOTS.find(s => s.key === selectedSlotKey)?.label || selectedSlotKey, item: null, empty: true };
  }
  const firstPrimary = PRIMARY_GEAR_SLOTS.find(s => model.primaryMap[s.key]);
  if (firstPrimary) {
    selectedSlotKey = firstPrimary.key;
    return { key: firstPrimary.key, slotLabel: firstPrimary.label, item: model.primaryMap[firstPrimary.key] };
  }
  if (model.utility.length) {
    selectedSlotKey = 'utility:0';
    return { key: selectedSlotKey, slotLabel: model.utility[0].slot || 'Utility', item: model.utility[0] };
  }
  if (model.jewels.length) {
    selectedSlotKey = 'jewel:0';
    return { key: selectedSlotKey, slotLabel: 'Passive Jewel', item: model.jewels[0] };
  }
  return null;
}

let activeInspectedItem = null;

function renderGearInspector(model) {
  const inspector = $('planner-gear-inspector');
  if (!inspector) return;
  const entry = resolveSelectedEntry(model);
  if (!entry) {
    activeInspectedItem = null;
    inspector.className = 'gear-inspector';
    inspector.innerHTML = '<div class="empty"><small>No items to display in this set. Import a PoB2 code or build link.</small></div>';
    return;
  }
  if (entry.occupiedBy2H) {
    activeInspectedItem = null;
    inspector.className = 'gear-inspector';
    const owner = entry.occupiedBy2H;
    inspector.innerHTML = `
      <div class="insp-state-box">
        <div class="insp-slot-kicker">OFF HAND · 2H OCCUPIED</div>
        <h4>Occupied by Two-Handed Weapon</h4>
        <p>In the active set, <strong>${escapeHtml(owner.name || owner.baseType)}</strong> (${escapeHtml(owner.itemClass || '2H Weapon')}) occupies both Main Hand and Off Hand slots. It will not be duplicated in trade or filter exports.</p>
      </div>`;
    return;
  }
  if (entry.unresolved) {
    activeInspectedItem = null;
    inspector.className = 'gear-inspector';
    inspector.innerHTML = `
      <div class="insp-state-box is-warn">
        <div class="insp-slot-kicker">${escapeHtml(entry.slotLabel.toUpperCase())} · UNRESOLVED</div>
        <h4>Item Reference Unresolved</h4>
        <p>Reference <code>itemId #${escapeHtml(String(entry.unresolved.itemId))}</code> was found in the source build set, but the corresponding item record is missing or corrupted.</p>
      </div>`;
    return;
  }
  if (entry.empty || !entry.item) {
    activeInspectedItem = null;
    inspector.className = 'gear-inspector';
    inspector.innerHTML = `
      <div class="insp-state-box">
        <div class="insp-slot-kicker">${escapeHtml(entry.slotLabel.toUpperCase())} · EMPTY</div>
        <h4>Empty Equipment Slot</h4>
        <p>No equipment is defined in this slot for the active set (<strong>${escapeHtml(model.activeSet?.title || 'Set')}</strong>).</p>
        <div class="insp-empty-actions">
          <button type="button" class="primary compact-btn" data-gear-edit-slot="${escapeHtml(entry.key)}">Equip / Add Custom Item…</button>
        </div>
      </div>`;
    return;
  }

  const it = entry.item;
  activeInspectedItem = it;
  const rMeta = itemRarityMeta(it);
  inspector.className = `gear-inspector ${rMeta.cls}`;
  const pres = IP.resolveItemPresentation(it);
  const isBaseOnly = Boolean(it.isBaseOnly && !collectModifierGroups(it).length);
  const sockSummary = IP.buildSocketSummary(it);

  const subParts = [];
  if (pres.secondaryName && pres.secondaryName !== 'Craft Base') subParts.push(pres.secondaryName);
  if (it.itemClass && (!pres.secondaryName || pres.secondaryName === it.name)) subParts.push(it.itemClass);
  if (it.nodeId) subParts.push(`Node #${it.nodeId}`);
  const subtitle = subParts.join(' · ') || 'BaseType';

  const flagTags = [];
  if (it.flags?.corrupted) flagTags.push('<span class="insp-flag is-danger">Corrupted</span>');
  if (it.flags?.mirrored) flagTags.push('<span class="insp-flag is-muted">Mirrored</span>');
  if (it.flags?.split) flagTags.push('<span class="insp-flag is-muted">Split</span>');
  if (it.flags?.fractured) flagTags.push('<span class="insp-flag is-gold">Fractured</span>');
  if (isBaseOnly) flagTags.push('<span class="insp-flag is-gold">Craft Base</span>');
  if (it.baseResolved === false && !it.name) flagTags.push('<span class="insp-flag is-warn" title="BaseType could not be verified in catalogue">Unverified BaseType</span>');

  const stats = collectCoreStats(it);
  const statsHtml = stats.length
    ? `<div class="insp-stats-grid">${stats.map(s => `<div class="insp-kv${s.calc ? ' is-calc' : ''}"><span class="insp-k">${escapeHtml(s.k)}</span><strong class="insp-v">${escapeHtml(s.v)}</strong></div>`).join('')}</div>`
    : '';

  const socketsBarHtml = sockSummary.knownTotal > 0
    ? `<div class="insp-sockets-section">
        <div class="insp-sockets-head">
          <span>Socketed Augments</span>
          <small>${sockSummary.occupied} / ${sockSummary.knownTotal} Filled${sockSummary.empty > 0 ? ` (${sockSummary.empty} Empty)` : ''}</small>
        </div>
        <div class="insp-sockets-bar">
          ${sockSummary.sockets.map(s => {
            const tipTitle = s.state === 'occupied' ? s.name : `Socket #${s.index} (Empty)`;
            const effectList = s.allEffects?.length ? s.allEffects.join('\n') : '';
            const boundTag = s.enchants?.includes('Socket-bound') ? ' · Socket-bound' : '';
            const tipSub = s.state === 'occupied'
              ? `${s.typeLabel}${boundTag} · Socket #${s.index}${effectList ? `\n${effectList}` : ''}`
              : 'Available empty socket';
            return `<div class="insp-socket-chip ${s.state === 'occupied' ? 'is-occupied' : 'is-empty'}${s.unresolved ? ' is-unresolved' : ''}" tabindex="0" data-tip-title="${escapeHtml(tipTitle)}" data-tip-sub="${escapeHtml(tipSub)}">
              <span class="aug-icon-wrap">${renderAugmentIconHtml(s)}</span>
              <span class="aug-meta">
                <strong class="aug-name">${escapeHtml(s.state === 'occupied' ? s.name : 'Empty Socket')}${s.enchants?.includes('Socket-bound') ? ' <em class="aug-bound-pill">Bound</em>' : ''}</strong>
                <small class="aug-type">${escapeHtml(s.typeLabel)}</small>
                ${s.primaryEffect ? `<span class="aug-effect">${escapeHtml(s.primaryEffect)}</span>` : ''}
              </span>
            </div>`;
          }).join('')}
        </div>
      </div>`
    : '';

  const groups = collectModifierGroups(it);
  const headerMap = extractRawHeaderTierMap(it);
  const modsHtml = groups.length
    ? `<div class="insp-mod-groups">${groups.map(g => `<div class="insp-mod-group${g.isBonded ? ' is-bonded' : ''}"><div class="insp-mod-head">${escapeHtml(g.label)} <span>${g.lines.length}</span></div>${formatModLinesHtml(g.lines, it, g.key, headerMap, entry.slotLabel)}</div>`).join('')}</div>`
    : `<div class="insp-empty-mods">${isBaseOnly
        ? 'This entry only specifies a Craft Base target; no modifier lines exist in the source data.'
        : 'No verified modifier lines found on this item.'}</div>`;

  const realModsCount = groups.reduce((acc, g) => acc + g.lines.length, 0);
  const tradeScopeNote = it.rarity === 'unique' && it.name
    ? `Unique search: "${it.name}" (${realModsCount} modifier lines)`
    : realModsCount > 0
      ? `BaseType ("${it.baseType}") + ${realModsCount} modifiers sent to Trade Overlay${it.flags?.corrupted ? ' (Corrupted)' : ''}`
      : `BaseType only ("${it.baseType}") sent to Trade or Filter search`;

  const rawText = buildFallbackRawText(it);
  const safeBaseForFilter = it.baseType || it.name || '';
  const searchNameForWeb = it.name || it.baseType || '';

  inspector.innerHTML = `
    <div class="insp-header ${rMeta.cls}">
      <div class="insp-thumb">${slotIconHtml(entry.slotLabel, it.baseType, it.name, it)}</div>
      <div class="insp-head-meta">
        <div class="insp-kicker-row">
          <span class="insp-slot-kicker">${escapeHtml(entry.slotLabel)}</span>
          <div class="insp-right-meta">
            <span class="insp-rarity-text ${rMeta.cls}">${escapeHtml(rMeta.label)}</span>
            ${it.itemLevel > 0 ? `<span class="insp-ilvl">iLvl ${it.itemLevel}</span>` : ''}
          </div>
        </div>
        <h4 class="insp-title">${escapeHtml(pres.primaryName)}</h4>
        <div class="insp-sub-row">
          <span class="insp-sub">${escapeHtml(subtitle)}</span>
          ${flagTags.length ? `<div class="insp-flags">${flagTags.join('')}</div>` : ''}
        </div>
      </div>
    </div>
    <div class="insp-body">
      ${statsHtml}
      ${socketsBarHtml}
      ${modsHtml}
      <details class="insp-raw-details">
        <summary>Raw Item Text (PoE2 Format)</summary>
        <pre class="insp-raw-pre">${escapeHtml(rawText)}</pre>
      </details>
    </div>
    <div class="insp-footer">
      <div class="insp-trade-note">${escapeHtml(tradeScopeNote)}</div>
      <div class="insp-actions">
        <button type="button" class="primary compact-btn" data-gear-trade-overlay="1" title="Price check in Trade Overlay">
          <svg class="ui-svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
          <span>Search in Overlay</span>
        </button>
        <button type="button" class="secondary compact-btn" data-gear-trade-web="${escapeHtml(searchNameForWeb)}" title="Open on Official PoE2 Trade and copy name">
          <svg class="ui-svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/></svg>
          <span>Official Trade</span>
        </button>
        <button type="button" class="secondary compact-btn" data-gear-filter="${escapeHtml(safeBaseForFilter)}" title="Add BaseType to Loot Filter Studio rules">
          <svg class="ui-svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14"/><path d="M12 5v14"/></svg>
          <span>Add to Filter</span>
        </button>
        <button type="button" class="secondary compact-btn" data-gear-edit-slot="${escapeHtml(entry.key)}" title="Change base, edit mods, or upgrade stats on this slot">
          <svg class="ui-svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 1 1 3 3L7 19l-4 1 1-4Z"/></svg>
          <span>Edit Item</span>
        </button>
        <button type="button" class="secondary compact-btn" data-gear-find-upgrade="${escapeHtml(entry.key)}" title="Search upgrades for this slot in Upgrade Finder">
          <svg class="ui-svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 17 17 7"/><path d="M7 7h10v10"/></svg>
          <span>Find Upgrades</span>
        </button>
        <button type="button" class="secondary compact-btn" data-gear-craft="${escapeHtml(entry.key)}" title="Analyze and plan crafting for this item in Crafting Lab">
          <span>Crafting Lab</span>
        </button>
        <button type="button" class="secondary icon-btn" data-gear-copy-raw="1" aria-label="Copy raw item text" title="Copy raw item text to clipboard">
          <svg class="ui-svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>
        </button>
      </div>
    </div>`;
}

function renderSetSwitchers(model) {
  const eqSwitcher = $('equipment-set-switcher');
  const wpSwitcher = $('weapon-set-switcher');
  const summaryEl = $('gear-set-summary');
  if (eqSwitcher) {
    if (model.sets.length > 1) {
      eqSwitcher.hidden = false;
      eqSwitcher.innerHTML = model.sets.map(s => {
        const isActive = String(s.id) === String(model.activeSet.id);
        return `<button type="button" class="set-btn${isActive ? ' active' : ''}" data-equipment-set="${escapeHtml(String(s.id))}" title="${escapeHtml(s.title)}">${escapeHtml(s.title)}</button>`;
      }).join('');
    } else {
      eqSwitcher.hidden = true;
      eqSwitcher.innerHTML = '';
    }
  }
  if (wpSwitcher) {
    if (model.weaponSets.length > 1) {
      wpSwitcher.hidden = false;
      wpSwitcher.innerHTML = model.weaponSets.map(ws => {
        const isActive = ws.id === activeWeaponSetId;
        return `<button type="button" class="set-btn${isActive ? ' active' : ''}" data-weapon-set="${ws.id}">${escapeHtml(ws.label)}</button>`;
      }).join('');
    } else {
      wpSwitcher.hidden = true;
      wpSwitcher.innerHTML = '';
    }
  }
  if (summaryEl) {
    const equippedPrimary = PRIMARY_GEAR_SLOTS.filter(s => Boolean(model.primaryMap[s.key])).length;
    const utilCount = model.utility.length;
    const jewelCount = model.jewels.length;
    const setName = model.activeSet?.title || 'Active Equipment';
    const activeWs = model.weaponSets.find(w => w.id === activeWeaponSetId) || model.weaponSets[0];
    const wsLabel = model.weaponSets.length > 1 ? ` · ${activeWs?.label || `Weapon Set ${activeWeaponSetId}`}` : '';
    summaryEl.textContent = `${setName}${wsLabel} — ${equippedPrimary} slot, ${utilCount} flask/charm, ${jewelCount} jewel`;
  }
}

function renderPlannerGear() {
  const box = $('planner-gear-visual');
  const flasksWrap = $('planner-flasks-wrap');
  const flasksRow = $('planner-flasks-row');
  const charmsWrap = $('planner-charms-wrap');
  const charmsRow = $('planner-charms-row');
  const jewelsStrip = $('planner-jewels-strip');
  if (!box) return;

  const model = resolveActiveGearModel();
  renderSetSwitchers(model);

  const w1 = model.primaryMap['Weapon 1'];
  const w2 = model.primaryMap['Weapon 2'];
  const isTwoHandW1 = Boolean(w1 && !w2 && isTwoHandWeaponItem(w1));

  const equippedPrimaryCount = PRIMARY_GEAR_SLOTS.filter(s => Boolean(model.primaryMap[s.key])).length;
  const totalCount = equippedPrimaryCount + model.utility.length + model.jewels.length;
  if ($('planner-kpi-gear')) $('planner-kpi-gear').textContent = `${totalCount} Items`;

  plannerTooltipItems.clear();
  const registerGearTip = (it, slotLabel) => {
    const id = `gt-${plannerTooltipItems.size + 1}`;
    plannerTooltipItems.set(id, { item: it, slotLabel });
    return id;
  };

  box.innerHTML = PRIMARY_GEAR_SLOTS.map(slot => {
    const it = model.primaryMap[slot.key];
    if (!it) {
      if (slot.key === 'Weapon 2' && isTwoHandW1) {
        const w1Pres = IP.resolveItemPresentation(w1);
        return `<div class="pd-slot pd-${slot.area} is-2h-occupied" role="listitem" title="Occupied by two-handed weapon (${escapeHtml(w1Pres.tooltipTitle)})">
          <span class="pd-occupied-badge">2H</span>
          <span class="pd-empty-label">Two-Handed</span>
        </div>`;
      }
      const unresolved = model.unresolvedMap.get(slot.key);
      if (unresolved) {
        return `<button type="button" class="pd-slot pd-${slot.area} is-unresolved ${selectedSlotKey === slot.key ? 'is-selected' : ''}" data-select-slot="${escapeHtml(slot.key)}" title="Unresolved (#${escapeHtml(String(unresolved.itemId))})">
          <span class="pd-empty-label">${escapeHtml(slot.label)}</span>
          <span class="pd-unresolved-tag">!</span>
        </button>`;
      }
      return `<button type="button" class="pd-slot pd-${slot.area} is-empty ${selectedSlotKey === slot.key ? 'is-selected' : ''}" data-select-slot="${escapeHtml(slot.key)}" title="${escapeHtml(slot.label)} (Empty)">
        <span class="pd-empty-label">${escapeHtml(slot.label)}</span>
      </button>`;
    }

    const rMeta = itemRarityMeta(it);
    const pres = IP.resolveItemPresentation(it);
    const sockSummary = IP.buildSocketSummary(it);
    const isSelected = selectedSlotKey === slot.key;
    const tipId = registerGearTip(it, slot.label);
    const socketsHtml = sockSummary.sockets.length > 0
      ? `<span class="pd-sockets" aria-hidden="true">${sockSummary.sockets.map(s => `<span class="pd-socket-dot ${s.state === 'occupied' ? 'is-occupied' : 'is-empty'}"></span>`).join('')}</span>`
      : '';
    return `<button type="button" class="pd-slot pd-${slot.area} ${rMeta.cls} ${isSelected ? 'is-selected' : ''}" data-select-slot="${escapeHtml(slot.key)}" data-gear-tip-id="${tipId}">
      ${socketsHtml}
      ${slotIconHtml(slot.label, it.baseType, it.name, it)}
      <span class="pd-slot-caption">${escapeHtml(pres.primaryName)}</span>
    </button>`;
  }).join('');

  const flaskEntries = [];
  const charmEntries = [];
  model.utility.forEach((it, idx) => {
    const kind = IP.classifyUtilityKind(it);
    if (kind === 'charm') charmEntries.push({ it, idx });
    else flaskEntries.push({ it, idx });
  });

  if (flasksWrap && flasksRow) {
    flasksWrap.hidden = !flaskEntries.length;
    if ($('flasks-count')) $('flasks-count').textContent = String(flaskEntries.length);
    flasksRow.innerHTML = flaskEntries.map(({ it, idx }) => {
      const selKey = `utility:${idx}`;
      const rMeta = itemRarityMeta(it);
      const tipId = registerGearTip(it, it.slot || 'Flask');
      return `<button type="button" class="pd-flask-slot ${rMeta.cls} ${selectedSlotKey === selKey ? 'is-selected' : ''}" data-select-slot="${selKey}" data-gear-tip-id="${tipId}">${slotIconHtml(it.slot || 'Flask', it.baseType, it.name, it)}</button>`;
    }).join('');
  }

  if (charmsWrap && charmsRow) {
    charmsWrap.hidden = !charmEntries.length;
    if ($('charms-count')) $('charms-count').textContent = String(charmEntries.length);
    charmsRow.innerHTML = charmEntries.map(({ it, idx }) => {
      const selKey = `utility:${idx}`;
      const rMeta = itemRarityMeta(it);
      const pres = IP.resolveItemPresentation(it);
      const tipId = registerGearTip(it, it.slot || 'Charm');
      return `<button type="button" class="pd-charm-slot ${rMeta.cls} ${selectedSlotKey === selKey ? 'is-selected' : ''}" data-select-slot="${selKey}" data-gear-tip-id="${tipId}">${slotIconHtml(it.slot || 'Charm', it.baseType, it.name, it)}<span>${escapeHtml(pres.primaryName)}</span></button>`;
    }).join('');
  }

  if ($('jewels-count')) $('jewels-count').textContent = `${model.jewels.length} Jewel`;
  if (jewelsStrip) {
    jewelsStrip.innerHTML = model.jewels.length
      ? model.jewels.map((it, i) => {
          const selKey = `jewel:${i}`;
          const rMeta = itemRarityMeta(it);
          const pres = IP.resolveItemPresentation(it);
          const tipId = registerGearTip(it, 'Passive Jewel');
          const nodeTag = it.nodeId ? `<small class="jewel-node">#${escapeHtml(String(it.nodeId))}</small>` : '';
          return `<button type="button" class="pd-extra-chip ${rMeta.cls} ${selectedSlotKey === selKey ? 'is-selected' : ''}" data-select-slot="${selKey}" data-gear-tip-id="${tipId}">${slotIconHtml('Jewel', it.baseType, it.name, it)}<span>${escapeHtml(pres.primaryName)}</span>${nodeTag}</button>`;
        }).join('')
      : '<span class="hint">No Passive Tree Jewels recorded.</span>';
  }

  renderGearInspector(model);
  renderPlannerFullStats(model);
  const toResolve = [...Object.values(model.primaryMap), ...model.utility, ...model.jewels];
  ensureMissingIcons(toResolve);
}

function renderPlannerStatsListOnly() {
  const host = $('planner-stats-list-host');
  const exp = $('planner-stats-explorer');
  if (!host || !lastPlannerStats || !exp) return;
  exp.hidden = !plannerStatsExpanded;
  if (!plannerStatsExpanded) return;

  const isTr = window.PoeI18n?.getLanguage?.() === 'tr';
  const tr = (en, trTxt) => (isTr ? trTxt : en);
  const fmtSigned = window.PoePlannerStats?.formatSigned || (v => String(v));
  const q = plannerStatQuery.trim().toLowerCase();

  if (plannerStatCat === 'mechanics') {
    const mechs = (lastPlannerStats.mechanics || []).filter(m => !q || `${m.kind} ${m.text}`.toLowerCase().includes(q));
    host.innerHTML = mechs.length
      ? `<div class="pstat-mech-list">${mechs.map(m => `<div class="pstat-mech-row"><span class="badge no-i18n">${escapeHtml(m.kind)}</span><span>${escapeHtml(m.text)}</span></div>`).join('')}</div>`
      : `<div class="empty">${tr('No keystones or special passive mechanics matched.', 'Eşleşen keystone veya özel pasif mekanik yok.')}</div>`;
    return;
  }

  const rows = (lastPlannerStats.rows || []).filter(r => {
    if (plannerStatCat !== 'all' && r.cat !== plannerStatCat) return false;
    if (q && !`${r.label} ${r.displayTotal} ${r.cat}`.toLowerCase().includes(q)) return false;
    return true;
  });

  const mechs = plannerStatCat === 'all'
    ? (lastPlannerStats.mechanics || []).filter(m => !q || `${m.kind} ${m.text}`.toLowerCase().includes(q))
    : [];

  if (!rows.length && !mechs.length) {
    host.innerHTML = `<div class="empty">${tr('No stats recorded yet. Import a build or allocate passive nodes.', 'Henüz stat kaydı yok. Bir build içe aktarın veya pasif düğüm seçin.')}</div>`;
    return;
  }

  host.innerHTML = `
    ${rows.length ? `
      <table class="pstat-table">
        <thead>
          <tr>
            <th>${tr('Modifier / Stat', 'Stat / Modifier')}</th>
            <th>${tr('Gear', 'Ekipman')}</th>
            <th>${tr('Jewels', 'Mücevher')}</th>
            <th>${tr('Passive Tree', 'Pasif Ağacı')}</th>
            <th>${tr('Combined Bonus', 'Toplam Bonus')}</th>
          </tr>
        </thead>
        <tbody>
          ${rows.map(r => `
            <tr>
              <td><strong class="no-i18n">${escapeHtml(r.label)}</strong></td>
              <td class="no-i18n">${r.gear ? escapeHtml(fmtSigned(r.gear, r.unit)) : '—'}</td>
              <td class="no-i18n">${r.jewel ? escapeHtml(fmtSigned(r.jewel, r.unit)) : '—'}</td>
              <td class="no-i18n">${r.passive ? escapeHtml(fmtSigned(r.passive, r.unit)) : '—'}</td>
              <td class="no-i18n"><b style="color:var(--gold2)">${escapeHtml(r.displayTotal)}</b></td>
            </tr>
          `).join('')}
        </tbody>
      </table>` : ''}
    ${mechs.length ? `<div class="pstat-mech-list">${mechs.map(m => `<div class="pstat-mech-row"><span class="badge no-i18n">${escapeHtml(m.kind)}</span><span>${escapeHtml(m.text)}</span></div>`).join('')}</div>` : ''}
  `;
}

function renderPlannerFullStats(modelArg) {
  const kpiHost = $('planner-stats-kpis');
  const toggleBtn = $('planner-stats-toggle');
  if (!kpiHost || !window.PoePlannerStats) return;

  const model = modelArg || resolveActiveGearModel();
  const passiveSummary = passiveWorkspace?.getStatSummary?.() || null;
  const keystones = passiveWorkspace?.getActiveKeystones?.() || [];
  const className = $('class-name')?.value?.trim() || '';
  const ascendancy = $('ascendancy-name')?.value?.trim() || '';

  const stats = window.PoePlannerStats.computeBuildFullStats({
    model,
    passiveSummary,
    keystones,
    className,
    ascendancy
  });
  lastPlannerStats = stats;

  const isTr = window.PoeI18n?.getLanguage?.() === 'tr';
  const tr = (en, trTxt) => (isTr ? trTxt : en);
  const fmtSigned = window.PoePlannerStats.formatSigned;

  if ($('planner-stats-heading')) $('planner-stats-heading').textContent = tr('Build Full Stat Overview', 'Build Tam Stat Özeti');
  if ($('planner-stats-sub')) {
    $('planner-stats-sub').textContent = tr(
      'Aggregated from active Equipment Set + Weapon Set + Passive Tree & Jewels (parsed values only; no fabricated PoB pool).',
      'Aktif Ekipman Seti + Silah Seti + Pasif Ağacı ve Mücevherlerden derlenir (yalnızca gerçek veriler; sahte havuz üretilmez).'
    );
  }
  if ($('planner-stats-search')) {
    $('planner-stats-search').placeholder = tr(
      'Search stat, resistance, skill level, armour, keystone...',
      'Stat, direnç, skill seviyesi, zırh veya keystone ara...'
    );
  }
  const catLabels = {
    all: tr('All', 'Tümü'),
    offense: tr('Offense', 'Saldırı'),
    defence: tr('Defence', 'Savunma'),
    resistances: tr('Resistances', 'Dirençler'),
    attributes: tr('Attributes', 'Nitelikler'),
    mechanics: tr('Keystones & Mechanics', 'Keystone & Mekanikler')
  };
  $('planner-stats-cats')?.querySelectorAll('[data-pstat-cat]').forEach(btn => {
    const lbl = catLabels[btn.dataset.pstatCat];
    if (lbl) btn.textContent = lbl;
  });
  if ($('planner-stats-scope-pill')) {
    const m = stats.meta;
    $('planner-stats-scope-pill').textContent = `${m.equippedCount} ${tr('Gear', 'Eşya')} · ${m.jewelsCount} Jewel${m.hasPassiveTree ? ` · ${m.passiveNodesActive} ${tr('Nodes', 'Düğüm')}` : ''}`;
  }

  const k = stats.kpis;
  const fmtDual = (b, incB, unit = '') => {
    const flatTxt = b.total > 0 ? `+${b.total}${unit}` : '0';
    const incTxt = incB.total > 0 ? ` (+${incB.total}%)` : '';
    return `${flatTxt}${incTxt}`;
  };
  const srcNote = b => {
    const parts = [];
    if (b.gear) parts.push(`${tr('G', 'E')}: ${b.gear}`);
    if (b.jewel) parts.push(`J: ${b.jewel}`);
    if (b.passive) parts.push(`${tr('T', 'A')}: ${b.passive}`);
    return parts.length > 1 ? ` <small class="pstat-sub">(${parts.join(' · ')})</small>` : '';
  };

  const mainWep = stats.weapons[0];
  const offWep = stats.weapons[1];
  const hasAny = stats.meta.equippedCount > 0 || stats.meta.hasPassiveTree || stats.meta.jewelsCount > 0;
  if (!hasAny) {
    kpiHost.innerHTML = `<div class="empty" style="grid-column:1/-1">${tr('Import a build or equip items to view full aggregated build statistics.', 'Tam build statlarını görmek için bir build yükleyin veya ekipman ekleyin.')}</div>`;
    if (toggleBtn) toggleBtn.hidden = true;
    renderPlannerStatsListOnly();
    return;
  }

  const totalCount = stats.rows.length + stats.mechanics.length;
  if (toggleBtn) {
    toggleBtn.hidden = totalCount === 0;
    toggleBtn.textContent = plannerStatsExpanded
      ? tr(`Hide Modifier Table (${totalCount})`, `Stat Tablosunu Gizle (${totalCount})`)
      : tr(`Show All Modifiers (${totalCount})`, `Tüm Statları Göster (${totalCount})`);
  }

  const renderWeaponCardRow = wep => {
    if (!wep) return '';
    if (wep.totalDps > 0) {
      return `<div class="pstat-row"><span>${escapeHtml(wep.slot)} DPS</span><b class="is-gold no-i18n">${wep.totalDps.toLocaleString('en-US')}${wep.aps ? ` <small class="pstat-sub">@ ${wep.aps}/s · ${wep.critChance}%</small>` : ''}</b></div>`;
    }
    const modsList = (wep.highlights || []).slice(0, 2);
    return `
      <div class="pstat-wep-block">
        <div class="pstat-wep-head">
          <span class="no-i18n">${escapeHtml(wep.slot)} · ${escapeHtml(wep.baseType || wep.name)}</span>
          <b>${wep.aps ? `${wep.aps}/s` : ''}</b>
        </div>
        ${modsList.length ? `<div class="pstat-wep-mods">${modsList.map(line => `<small class="no-i18n" title="${escapeHtml(line)}">${escapeHtml(line)}</small>`).join('')}</div>` : ''}
      </div>`;
  };

  const offRows = [
    renderWeaponCardRow(mainWep),
    renderWeaponCardRow(offWep),
    k.attackSpeed.total ? `<div class="pstat-row"><span>${tr('Attack Speed', 'Saldırı Hızı')}</span><b>${fmtSigned(k.attackSpeed.total, '%')}</b></div>` : '',
    k.castSpeed.total ? `<div class="pstat-row"><span>${tr('Cast Speed', 'Büyü Hızı')}</span><b>${fmtSigned(k.castSpeed.total, '%')}</b></div>` : '',
    k.critChanceGlobal.total ? `<div class="pstat-row"><span>${tr('Crit Chance (Inc.)', 'Kritik Şans (Artış)')}</span><b>${fmtSigned(k.critChanceGlobal.total, '%')}</b></div>` : '',
    k.critDamage.total ? `<div class="pstat-row"><span>${tr('Crit Damage Bonus', 'Kritik Hasar Bonusu')}</span><b>${fmtSigned(k.critDamage.total, '%')}</b></div>` : '',
    ...stats.skillLevels.slice(0, 4).map(sl => `<div class="pstat-row"><span>${escapeHtml(sl.label)}</span><b class="is-gold">+${sl.total}</b></div>`)
  ].filter(Boolean).join('') || `<div class="pstat-row"><span>${tr('Inspect modifier table below for full weapon lines', 'Silah modları için aşağıdaki tabloyu açın')}</span><b>—</b></div>`;

  const defRows = [
    `<div class="pstat-row"><span>${tr('Life (Bonus)', 'Can (Bonus)')}</span><b class="is-gold">${fmtDual(k.lifeFlat, k.lifeInc)}${srcNote(k.lifeFlat)}</b></div>`,
    `<div class="pstat-row"><span>${tr('Energy Shield', 'Enerji Kalkanı')}</span><b>${fmtDual(k.energyShield, k.incEs)}${srcNote(k.energyShield)}</b></div>`,
    `<div class="pstat-row"><span>${tr('Armour', 'Zırh')}</span><b>${fmtDual(k.armour, k.incArmour)}</b></div>`,
    `<div class="pstat-row"><span>${tr('Evasion Rating', 'Kaçınma (Evasion)')}</span><b>${fmtDual(k.evasion, k.incEvasion)}</b></div>`,
    k.blockChance.total ? `<div class="pstat-row"><span>${tr('Block Chance', 'Blok Şansı')}</span><b>+${k.blockChance.total}%</b></div>` : ''
  ].filter(Boolean).join('');

  const resRows = [
    `<div class="pstat-row"><span>${tr('Fire Resistance', 'Ateş Direnci')}</span><b class="is-fire">${fmtSigned(k.fireRes.total, '%')}${srcNote(k.fireRes)}</b></div>`,
    `<div class="pstat-row"><span>${tr('Cold Resistance', 'Buz Direnci')}</span><b class="is-cold">${fmtSigned(k.coldRes.total, '%')}${srcNote(k.coldRes)}</b></div>`,
    `<div class="pstat-row"><span>${tr('Lightning Resistance', 'Yıldırım Direnci')}</span><b class="is-light">${fmtSigned(k.lightningRes.total, '%')}${srcNote(k.lightningRes)}</b></div>`,
    `<div class="pstat-row"><span>${tr('Chaos Resistance', 'Kaos Direnci')}</span><b class="is-chaos">${fmtSigned(k.chaosRes.total, '%')}${srcNote(k.chaosRes)}</b></div>`,
    `<div class="pstat-row"><span>${tr('Movement Speed', 'Hareket Hızı')}</span><b class="${k.moveSpeed.total ? 'is-gold' : ''}">${fmtSigned(k.moveSpeed.total, '%')}</b></div>`
  ].join('');

  const attrRows = [
    `<div class="pstat-row"><span>${tr('Strength / Dex / Int', 'Str / Dex / Int')}</span><b class="is-gold no-i18n">${k.str.total} / ${k.dex.total} / ${k.int.total}</b></div>`,
    `<div class="pstat-row"><span>${tr('Spirit (Gear + Tree)', 'Spirit (Eşya + Ağaç)')}</span><b class="is-gold">${k.spirit.total ? `+${k.spirit.total}` : '0'}</b></div>`,
    `<div class="pstat-row"><span>${tr('Mana (Bonus)', 'Mana (Bonus)')}</span><b>${fmtDual(k.manaFlat, k.manaInc)}</b></div>`,
    k.rarity.total ? `<div class="pstat-row"><span>${tr('Item Rarity (IIR)', 'Eşya Nadirliği')}</span><b>+${k.rarity.total}%</b></div>` : '',
    stats.meta.totalSockets ? `<div class="pstat-row"><span>${tr('Sockets / Runes', 'Soket / Rune')}</span><b>${stats.meta.occupiedSockets} / ${stats.meta.totalSockets}</b></div>` : ''
  ].filter(Boolean).join('');

  const keystoneHtml = keystones.length
    ? `<div class="pstat-badges">${keystones.map(ks => `<span class="pstat-chip no-i18n">${escapeHtml(ks)}</span>`).join('')}</div>`
    : '';

  kpiHost.innerHTML = `
    <div class="pstat-card">
      <div class="pstat-card-title"><span>${tr('Offense & Skills', 'Saldırı & Skill')}</span>${mainWep ? `<small class="no-i18n">${escapeHtml(mainWep.baseType || mainWep.name)}</small>` : ''}</div>
      ${offRows}
    </div>
    <div class="pstat-card">
      <div class="pstat-card-title"><span>${tr('Defences & Life', 'Savunma & Can')}</span><small>${tr('Gear + Tree', 'Eşya + Ağaç')}</small></div>
      ${defRows}
    </div>
    <div class="pstat-card">
      <div class="pstat-card-title"><span>${tr('Resistances & Speed', 'Dirençler & Hız')}</span><small>${tr('Pre-Penalty Bonus', 'Ceza Öncesi')}</small></div>
      ${resRows}
    </div>
    <div class="pstat-card">
      <div class="pstat-card-title"><span>${tr('Attributes & Spirit', 'Nitelikler & Spirit')}</span><small>${escapeHtml(ascendancy || className || '')}</small></div>
      ${attrRows}
      ${keystoneHtml}
    </div>
  `;

  renderPlannerStatsListOnly();
}

let resolvingIcons = false;
const triedIconsSession = new Set();
async function ensureMissingIcons(items) {
  if (resolvingIcons || !window.poeCompanion?.resolveBuildIcons) return;
  const needed = [];
  const seenKeys = new Set();
  const queueAsset = (key, kind) => {
    const clean = String(key || '').trim();
    const lc = clean.toLowerCase();
    if (!clean || seenKeys.has(`${kind}:${lc}`)) return;
    seenKeys.add(`${kind}:${lc}`);
    const cur = currentIconMap[lc];
    if (!cur || /SkillIcons/i.test(String(cur)) || isPoisonedIconUrl(cur)) {
      if (!triedIconsSession.has(`${kind}:${lc}`)) needed.push({ name: clean, kind });
    }
  };
  for (const it of items) {
    if (!it) continue;
    const isUnique = String(it.rarity || '').toLowerCase() === 'unique';
    const key = String(isUnique ? (it.name || it.baseType) : (it.baseType || '')).trim();
    const lc = key.toLowerCase();
    if (key) {
      const cur = currentIconMap[lc];
      if ((!cur || /SkillIcons/i.test(String(cur)) || isPoisonedIconUrl(cur) || (isUnique && !it.mods?.length)) && !seenKeys.has(`item:${lc}`) && !triedIconsSession.has('item:' + lc)) {
        seenKeys.add(`item:${lc}`);
        needed.push({ name: key, kind: isUnique ? 'unique' : 'base' });
      }
    }
    const sock = IP.buildSocketSummary(it);
    for (const s of sock.sockets) {
      if (s.state === 'occupied' && s.name) queueAsset(s.name, 'augment');
    }
  }
  for (const line of ($('planner-skills')?.value || '').split(/\r?\n/)) {
    for (const part of line.replace(/^\[(?:Ana|Main|Spirit)\]\s*/i, '').replace(/\s*\[Lv\d+\]/gi, '').split(/\s*\+\s*/)) {
      const g = cleanGemLookupKey(part);
      const gl = g.toLowerCase();
      if (g && !currentIconMap[gl] && !GEM_ICON_DB[gl] && !resolveLooseGemDbIcon(gl)) {
        if (!triedIconsSession.has('gem:' + gl)) needed.push({ name: g, kind: 'gem' });
      }
    }
  }
  if (!needed.length) return;
  resolvingIcons = true;
  for (const n of needed) triedIconsSession.add(`${n.kind}:${n.name.toLowerCase()}`);
  try {
    const resolved = await window.poeCompanion.resolveBuildIcons(needed);
    const icons = sanitizeIconMap(resolved?.icons || resolved);
    const itemMods = resolved?.itemMods || {};
    let changed = false;
    if (Object.keys(icons).length) {
      Object.assign(currentIconMap, icons);
      changed = true;
    }
    const applyResolvedModsToItem = it => {
      if (!it || (it.rarity !== 'unique' && !it.name)) return;
      if (it.mods?.length) return;
      const k = String(it.name || it.baseType || '').trim().toLowerCase();
      if (itemMods[k]?.length) {
        it.mods = [...itemMods[k]];
        if (it.modifiers) it.modifiers.explicit = [...itemMods[k]];
        it.isBaseOnly = false;
        changed = true;
      }
    };
    currentGearItems.forEach(applyResolvedModsToItem);
    currentJewels.forEach(applyResolvedModsToItem);
    for (const eqSet of currentEquipmentSets) {
      Object.values(eqSet.primary || {}).forEach(applyResolvedModsToItem);
      (eqSet.utility || []).forEach(applyResolvedModsToItem);
      (eqSet.weaponSets || []).forEach(ws => Object.values(ws.slots || {}).forEach(applyResolvedModsToItem));
    }
    if (changed) {
      renderPlannerGear();
      renderPlannerSkills();
      scheduleAutoSave();
    }
  } catch {}
  resolvingIcons = false;
}

function renderMilestones() {
  const box = $('planner-milestones');
  if (!box) return;
  const visible = CAMPAIGN_MILESTONES.map((m, idx) => ({ ...m, idx })).filter(m => {
    if (milestoneFilterMode === 'acts') return m.cat === 'acts';
    if (milestoneFilterMode === 'endgame') return m.cat === 'endgame';
    if (milestoneFilterMode === 'todo') return !plannerMilestones[m.idx];
    return true;
  });
  box.innerHTML = visible.length
    ? visible.map(m => `<label class="milestone-item"><input type="checkbox" data-milestone="${m.idx}" ${plannerMilestones[m.idx] ? 'checked' : ''}><span class="ms-title">${escapeHtml(m.title)}</span><span class="ms-reward">${escapeHtml(m.reward)}</span></label>`).join('')
    : '<div class="empty"><small>No remaining quests in this filter ✓</small></div>';
  const done = CAMPAIGN_MILESTONES.filter((_, i) => plannerMilestones[i]).length;
  if ($('milestone-progress')) $('milestone-progress').textContent = `${done} / ${CAMPAIGN_MILESTONES.length} Quests`;
  if ($('milestone-pct')) $('milestone-pct').textContent = `${Math.round((done / CAMPAIGN_MILESTONES.length) * 100)}%`;
}

const passiveWorkspace = window.PoePassiveTreeUI?.createPassiveTreeWorkspace({
  onChanged() {
    renderAscendancyAndTree();
    renderPlannerFullStats();
    scheduleAutoSave();
  }
});

function renderAscendancyAndTree() {
  const box = $('planner-ascendancy-visual');
  if (box) {
    const steps = ($('planner-ascendancy')?.value || '').split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    box.innerHTML = steps.length
      ? steps.map((s, i) => `<span class="asc-step"><b>${i + 1}</b>${escapeHtml(s.replace(/^\d+\.\s*/, ''))}</span>`).join('')
      : '<span class="hint">No Ascendancy order entered.</span>';
  }
  const specSummary = passiveWorkspace?.getHeaderSummaryText?.();
  const passivesText = $('planner-passives')?.value || '';
  const countMatch = passivesText.match(/(?:düğüm sayısı|nodes?)\s*:\s*(\d+)|(\d+)\s*(?:düğüm|nodes?)/i);
  const nodeNum = countMatch?.[1] || countMatch?.[2];
  if ($('planner-kpi-passives')) {
    $('planner-kpi-passives').textContent = (specSummary && specSummary !== 'Passive: —')
      ? specSummary
      : (nodeNum ? `${nodeNum} Nodes` : 'Passive: Notes');
  }
  renderPlannerFullStats();
  const urlMatch = passivesText.match(/https?:\/\/\S+/i);
  const treeBtn = $('planner-open-tree');
  if (treeBtn) {
    treeBtn.hidden = !urlMatch;
    treeBtn.dataset.treeUrl = urlMatch?.[0] || '';
  }
}

const upgradeWorkspace = window.PoeUpgradeFinderUI?.createUpgradeFinderWorkspace({
  getProfiles: () => getProfiles(),
  resolveItemImage: (item, slotKey) => resolveItemAssetUrl(item, slotKey),
  getLeagues: () => {
    const dl = $('trade-leagues');
    const opts = dl ? [...dl.querySelectorAll('option')].map(o => o.value).filter(Boolean) : [];
    const cur = $('market-league')?.value?.trim();
    const list = opts.length ? opts : ['Conquerors of Wraeclast', 'HC Conquerors of Wraeclast', 'Standard', 'Hardcore'];
    if (cur && !list.includes(cur)) list.unshift(cur);
    return list;
  },
  getTargetBuild(buildName, eqSetId, weaponSetId) {
    const profiles = getProfiles();
    const name = buildName || activeProfile || activeBuildState.name || profiles[0]?.name || '';
    const prof = profiles.find(p => p.name === name) || null;
    const isCurrentActive = Boolean(name && name === (activeProfile || activeBuildState.name));
    let planner = null;
    if (isCurrentActive) {
      const m = resolveActiveGearModel();
      planner = {
        skills: $('planner-skills')?.value || '',
        passives: $('planner-passives')?.value || '',
        equipmentSets: m.sets,
        activeEquipmentSetId: eqSetId || m.activeSet?.id,
        jewels: m.jewels,
        iconMap: currentIconMap
      };
    } else if (name) {
      try { planner = JSON.parse(localStorage.getItem('poe2-planner-' + name) || 'null'); } catch {}
    }
    const sets = Array.isArray(planner?.equipmentSets) ? planner.equipmentSets : [];
    const activeSet = sets.find(s => String(s.id) === String(eqSetId || planner?.activeEquipmentSetId)) || sets[0] || null;
    const primaryMap = { ...(activeSet?.primary || {}) };
    const weaponSets = Array.isArray(activeSet?.weaponSets) ? activeSet.weaponSets : [];
    const ws = weaponSets.find(w => Number(w.id) === Number(weaponSetId || activeSet?.activeWeaponSet || 1)) || weaponSets[0];
    if (ws?.slots) {
      if (ws.slots['Weapon 1']) primaryMap['Weapon 1'] = ws.slots['Weapon 1'];
      if (ws.slots['Weapon 2']) primaryMap['Weapon 2'] = ws.slots['Weapon 2'];
    }
    // Detect active keystones (e.g. Giant's Blood) from loaded passive workspace or active build primary weapons
    let keystones = passiveWorkspace?.getActiveKeystones?.() || [];
    const is2H = window.PoeUpgradeContext?.isTwoHandedWeapon || isTwoHandWeaponItem;
    if (!keystones.length && is2H(primaryMap['Weapon 1']) && is2H(primaryMap['Weapon 2'])) {
      keystones = ["Giant's Blood"];
    }
    return {
      buildName: name,
      className: prof?.className || '',
      ascendancy: prof?.ascendancy || '',
      mainSkill: prof?.skill || '',
      skillsText: planner?.skills || '',
      passivesText: planner?.passives || '',
      keystones,
      passiveSummary: null,
      sets,
      activeSetId: activeSet?.id || '',
      weaponSets,
      activeWeaponSetId: ws?.id || 1,
      primaryMap,
      utility: Array.isArray(activeSet?.utility) ? activeSet.utility : [],
      jewels: Array.isArray(activeSet?.jewels) && activeSet.jewels.length ? activeSet.jewels : (planner?.jewels || []),
      iconMap: planner?.iconMap || currentIconMap || {}
    };
  }
});

const mapWorkspace = window.PoeWaystoneUI?.createMapAnalyzerWorkspace({
  getProfiles: () => getProfiles(),
  getTargetBuildData(buildName) {
    const profiles = getProfiles();
    const name = buildName || activeProfile || activeBuildState.name || profiles[0]?.name || '';
    const isCurrentActive = Boolean(name && name === (activeProfile || activeBuildState.name));
    let planner = null;
    if (isCurrentActive) {
      const m = resolveActiveGearModel();
      planner = {
        skills: $('planner-skills')?.value || '',
        passives: $('planner-passives')?.value || '',
        equipmentSets: m.sets,
        activeEquipmentSetId: m.activeSet?.id
      };
    } else if (name) {
      try { planner = JSON.parse(localStorage.getItem('poe2-planner-' + name) || 'null'); } catch {}
    }
    const sets = Array.isArray(planner?.equipmentSets) ? planner.equipmentSets : [];
    const activeSet = sets.find(s => String(s.id) === String(planner?.activeEquipmentSetId)) || sets[0] || null;
    const slots = { ...(activeSet?.primary || {}) };
    const keystones = passiveWorkspace?.getActiveKeystones?.() || [];
    return { buildName: name, slots, keystones, skillsText: planner?.skills || '', passivesText: planner?.passives || '' };
  },
  readClipboardWaystone: () => window.poeCompanion?.readClipboardText?.(),
  openInTradeOverlay: raw => window.poeCompanion?.loadTradeItem?.({ raw, forceTrade: true }),
  resolveAssetIcon: async (name, kind) => {
    const res = await window.poeCompanion?.resolveBuildIcons?.([{ name, kind }]);
    return res?.icons?.[String(name).trim().toLowerCase()] || '';
  }
});

window.poeCompanion?.onOpenWaystoneAnalyzer?.(raw => {
  document.querySelector('.nav[data-page="map"]')?.click();
  mapWorkspace?.openExternalWaystone(raw);
});

const atlasWorkspace = window.PoeAtlasUI?.createAtlasWorkspace({
  getLanguage: () => window.PoeI18n?.getLanguage?.() || 'en',
  getActiveBuildProfile: () => (activeBuildState?.name ? activeBuildState : null),
  getLatestWaystoneAnalysis: () => (window.PoeWaystoneStorage?.loadHistory?.()?.[0] || null),
  navigateToPage: pageId => document.querySelector(`.nav[data-page="${pageId}"]`)?.click(),
  openLootFilterWithAdvisory: adv => {
    try { localStorage.setItem('poe2-atlas-filter-advisory-v1', JSON.stringify(adv)); } catch {}
  }
});

function updatePlannerBadge() {
  const badge = $('planner-active-badge');
  const topPill = $('topbar-active-build');
  const avatarEl = $('planner-class-avatar');
  const hasActive = Boolean(activeProfile || activeBuildState.name);
  const parts = [activeBuildState.className, activeBuildState.ascendancy, activeBuildState.skill].filter(Boolean);
  const label = hasActive ? (parts.join(' · ') || activeBuildState.name) : 'No active build selected';
  if (badge) badge.textContent = label;
  if (topPill) topPill.textContent = hasActive ? (activeBuildState.name || label) : 'No active build';
  if (avatarEl) {
    const portrait = hasActive ? resolveClassPortraitPath(activeBuildState.className, activeBuildState.ascendancy) : '';
    const mono = classMonogram(activeBuildState.className);
    if (portrait) {
      avatarEl.classList.add('has-portrait');
      avatarEl.innerHTML = `<img class="class-portrait-img" src="${escapeHtml(portrait)}" alt="" onerror="this.hidden=true;this.nextElementSibling.hidden=false"><span class="class-monogram-fb" hidden>${escapeHtml(mono)}</span>`;
    } else {
      avatarEl.classList.remove('has-portrait');
      avatarEl.textContent = hasActive ? mono : '?';
    }
  }
  renderPlannerSkills();
  renderPlannerGear();
  renderAscendancyAndTree();
}
function saveActiveState(statusText = 'Auto-saved ✓') {
  const name = activeProfile || activeBuildState.name;
  if (!name) return;
  const passiveExport = passiveWorkspace?.exportToPlannerData?.() || {};
  const p = { ...profileData(), name };
  const list = getProfiles();
  const idx = list.findIndex(x => x.name === name);
  if (idx >= 0) list[idx] = { ...list[idx], ...p };
  else list.push(p);
  saveProfilesList(list);
  localStorage.setItem('poe2-active-profile', name);
  const plannerData = {
    passives: $('planner-passives')?.value || '',
    skills: $('planner-skills')?.value || '',
    ascendancy: $('planner-ascendancy')?.value || '',
    gear: $('planner-gear')?.value || '',
    gearItems: currentGearItems,
    equipmentSets: currentEquipmentSets,
    jewels: currentJewels,
    activeEquipmentSetId,
    activeWeaponSetId,
    activePassiveSpecId: passiveExport.activePassiveSpecId || '1',
    passiveSpecs: Array.isArray(passiveExport.passiveSpecs) ? passiveExport.passiveSpecs : [],
    iconMap: currentIconMap,
    milestones: plannerMilestones,
    targetStats: $('planner-target-stats')?.value || ''
  };
  localStorage.setItem('poe2-planner-' + name, JSON.stringify(plannerData));
  renderBuildLibrary();
  if ($('planner-save-status')) $('planner-save-status').textContent = statusText;
}

function scheduleAutoSave() {
  if (!activeProfile && !activeBuildState.name) return;
  if ($('planner-save-status')) $('planner-save-status').textContent = 'Saving…';
  clearTimeout(autoSaveTimer);
  autoSaveTimer = setTimeout(() => saveActiveState(), 300);
}

// Planner sub-tabs
document.querySelectorAll('.planner-tab').forEach(tab => tab.addEventListener('click', () => {
  document.querySelectorAll('.planner-tab').forEach(t => t.classList.remove('active'));
  document.querySelectorAll('.planner-pane').forEach(p => p.classList.remove('active'));
  tab.classList.add('active');
  $('planner-pane-' + tab.dataset.plannerTab)?.classList.add('active');
  if (tab.dataset.plannerTab === 'passive') passiveWorkspace?.onTabShown();
}));

function plannerKey(){ return 'poe2-planner-' + (activeProfile || activeBuildState.name || ''); }
function loadPlanner(){
  const key = plannerKey();
  if (!activeProfile && !activeBuildState.name) {
    if ($('planner-passives')) $('planner-passives').value = '';
    if ($('planner-skills')) $('planner-skills').value = '';
    if ($('planner-ascendancy')) $('planner-ascendancy').value = '';
    if ($('planner-gear')) $('planner-gear').value = '';
    currentGearItems = [];
    currentEquipmentSets = [];
    currentJewels = [];
    plannerMilestones = {};
    if ($('planner-target-stats')) $('planner-target-stats').value = '';
    passiveWorkspace?.loadFromPlanner({}, { className: '', ascendancy: '' }, null, () => [], () => ({}));
    updatePlannerBadge();
    renderMilestones();
    return;
  }
  let parsedPlanner = {};
  try {
    const p=JSON.parse(localStorage.getItem(key)||'{}');
    parsedPlanner = p;
    $('planner-passives').value=p.passives||'';
    $('planner-skills').value=p.skills||'';
    $('planner-ascendancy').value=p.ascendancy||'';
    $('planner-gear').value=p.gear||'';
    currentGearItems = Array.isArray(p.gearItems) ? p.gearItems : [];
    currentEquipmentSets = Array.isArray(p.equipmentSets) ? p.equipmentSets : [];
    currentJewels = Array.isArray(p.jewels) ? p.jewels : [];
    activeEquipmentSetId = p.activeEquipmentSetId || currentEquipmentSets[0]?.id || '1';
    const loadedSet = currentEquipmentSets.find(s => String(s.id) === String(activeEquipmentSetId)) || currentEquipmentSets[0];
    activeWeaponSetId = p.activeWeaponSetId || loadedSet?.activeWeaponSet || 1;
    selectedSlotKey = 'Weapon 1';
    currentIconMap = sanitizeIconMap(p.iconMap);
    plannerMilestones = p.milestones || {};
    if ($('planner-target-stats')) $('planner-target-stats').value = p.targetStats || '';
  } catch {
    plannerMilestones = {};
    currentGearItems = [];
    currentEquipmentSets = [];
    currentJewels = [];
  }
  updatePlannerBadge();
  renderMilestones();
  passiveWorkspace?.loadFromPlanner(
    parsedPlanner,
    { className: activeBuildState.className, ascendancy: activeBuildState.ascendancy },
    resolveActiveGearModel(),
    () => {
      const m = resolveActiveGearModel();
      return m.jewels || currentJewels;
    },
    () => currentIconMap
  )?.then(() => renderAscendancyAndTree());
}
$('save-planner').addEventListener('click',()=>{ saveActiveState('Saved ✓'); $('planner-message').textContent='Build plan saved to this profile ✓'; });
$('planner-skills')?.addEventListener('input', () => { renderPlannerSkills(); scheduleAutoSave(); });
$('planner-gear')?.addEventListener('input', () => {
  currentGearItems = [];
  currentEquipmentSets = [];
  currentJewels = [];
  renderPlannerGear();
  scheduleAutoSave();
});
$('planner-passives')?.addEventListener('input', () => { renderAscendancyAndTree(); scheduleAutoSave(); });
$('planner-ascendancy')?.addEventListener('input', () => { renderAscendancyAndTree(); scheduleAutoSave(); });
$('planner-target-stats')?.addEventListener('input', scheduleAutoSave);
$('planner-gem-search')?.addEventListener('input', renderPlannerSkills);
$('planner-gear-search')?.addEventListener('input', renderPlannerGear);
$('planner-gem-filters')?.addEventListener('click', e => {
  const btn = e.target.closest('[data-gem-filter]');
  if (!btn) return;
  gemFilterMode = btn.dataset.gemFilter;
  $('planner-gem-filters').querySelectorAll('.filter-pill').forEach(p => p.classList.toggle('active', p === btn));
  renderPlannerSkills();
});
$('planner-gear-filters')?.addEventListener('click', e => {
  const btn = e.target.closest('[data-gear-filter-type]');
  if (!btn) return;
  gearFilterMode = btn.dataset.gearFilterType;
  $('planner-gear-filters').querySelectorAll('.filter-pill').forEach(p => p.classList.toggle('active', p === btn));
  renderPlannerGear();
});
$('planner-stats-toggle')?.addEventListener('click', () => {
  plannerStatsExpanded = !plannerStatsExpanded;
  renderPlannerFullStats();
});
$('planner-stats-search')?.addEventListener('input', e => {
  plannerStatQuery = e.target.value || '';
  renderPlannerStatsListOnly();
});
$('planner-stats-cats')?.addEventListener('click', e => {
  const btn = e.target.closest('[data-pstat-cat]');
  if (!btn) return;
  plannerStatCat = btn.dataset.pstatCat || 'all';
  $('planner-stats-cats').querySelectorAll('[data-pstat-cat]').forEach(p => p.classList.toggle('active', p === btn));
  renderPlannerStatsListOnly();
});
$('milestone-filters')?.addEventListener('click', e => {
  const btn = e.target.closest('[data-ms-filter]');
  if (!btn) return;
  milestoneFilterMode = btn.dataset.msFilter;
  $('milestone-filters').querySelectorAll('.filter-pill').forEach(p => p.classList.toggle('active', p === btn));
  renderMilestones();
});
$('planner-skills-visual')?.addEventListener('click', async e => {
  const gem = e.target.closest('[data-copy-gem]')?.dataset.copyGem;
  if (!gem) return;
  await navigator.clipboard.writeText(gem).catch(() => {});
  $('planner-message').textContent = `Copied "${gem}" gem name to clipboard ✓`;
});
$('planner-open-tree')?.addEventListener('click', e => {
  const url = e.currentTarget.dataset.treeUrl;
  if (url) window.poeCompanion.openOfficialMarket(url).catch(() => {});
});
$('planner-poe2db-tree')?.addEventListener('click', () => {
  window.poeCompanion.openOfficialMarket('https://poe2db.tw/us/passive-skill-tree/').catch(() => {});
});
$('compare-price-check')?.addEventListener('click', () => openTradeItem({ clipboard: true }));
async function compareRawItemInPlanner(rawOverride) {
  const box = $('build-compare-result');
  try {
    const parsed = await window.poeCompanion.parseBuildItem(rawOverride ? { raw: rawOverride } : { clipboard: true });
    const activeModel = resolveActiveGearModel();
    const customTargets = ($('planner-target-stats')?.value || '').split(/[,;\n]+/).map(s => s.trim()).filter(Boolean);
    const buildContext = {
      name: activeProfile || activeBuildState.name || '',
      skills: activeBuildState.skill || $('planner-skills')?.value || '',
      passives: $('planner-passives')?.value || '',
      notes: activeBuildState.notes || '',
      keystones: passiveWorkspace?.getActiveKeystones?.() || []
    };
    const res = window.PoeBuildCompare.compareClipboardItemToBuild({
      rawText: parsed.raw || parsed.item?.rawText || '',
      item: parsed.item,
      activeModel,
      customTargets,
      buildContext
    });

    const c = res.candidate;
    const scoreCls = res.score >= 60 ? 'is-good' : res.score >= 35 ? 'is-mid' : 'is-low';
    const title = [c.name, c.baseType].filter(Boolean).join(' — ');
    const subMeta = [res.resolvedSlot, c.itemClass, c.itemLevel ? `iLvl ${c.itemLevel}` : '', c.rarity ? c.rarity[0].toUpperCase() + c.rarity.slice(1) : '', c.flags?.corrupted ? 'Corrupted' : ''].filter(Boolean).join(' · ');

    const metricsHtml = res.metricHighlights.length
      ? `<div class="compare-metrics-strip">${res.metricHighlights.map(m => {
          const deltaTxt = m.delta !== null && m.delta !== 0
            ? `<small class="${m.delta > 0 ? 'is-good' : 'is-bad'}">(${m.delta > 0 ? '+' : ''}${Number.isInteger(m.delta) ? m.delta : m.delta.toFixed(1)} vs target)</small>`
            : '';
          const tarTxt = m.targetFormatted ? `<small>Target: ${escapeHtml(m.targetFormatted)}</small>` : '';
          return `<div class="compare-metric-chip"><span>${escapeHtml(m.label)}</span><b>${escapeHtml(m.candidateFormatted)}</b>${deltaTxt || tarTxt}</div>`;
        }).join('')}</div>`
      : '';

    const compatMsgs = [
      ...(res.compatibility?.conflicts || []).map(w => ({ cls: 'is-bad', txt: `${w.label}: ${w.detail || ''}` })),
      ...(res.compatibility?.warnings || []).map(w => ({ cls: '', txt: `${w.label}: ${w.detail || ''}` }))
    ];
    const compatHtml = compatMsgs.length
      ? compatMsgs.map(m => `<div class="compare-compat-note ${m.cls}">${escapeHtml(m.txt)}</div>`).join('')
      : '';

    const tarModsPreview = res.target?.mods?.slice(0, 3) || [];
    const tarAllCount = res.target?.mods?.length || 0;
    const tarMore = tarAllCount > 3 ? ` (+${tarAllCount - 3} more)` : '';
    const buildRefHtml = res.target
      ? `<div class="compare-slot-ref">
          <div>
            <span>Build (${escapeHtml(res.resolvedSlot)}):</span>
            <strong>${escapeHtml(res.targetPresentation?.primaryName || res.target.baseType)}</strong>
            ${res.targetPresentation?.secondaryName ? `<small>(${escapeHtml(res.targetPresentation.secondaryName)})</small>` : ''}
            ${tarModsPreview.length ? `<small>· ${escapeHtml(tarModsPreview.join(' | '))}${escapeHtml(tarMore)}</small>` : `<small>· Craft Base (no mods defined)</small>`}
          </div>
          <button type="button" class="mini-btn" data-compare-upgrade-slot="${escapeHtml(res.resolvedSlot)}">Search in Upgrade Finder ↗</button>
        </div>`
      : `<div class="compare-slot-ref">
          <div><span>Build (${escapeHtml(res.resolvedSlot)}):</span> <small>No target item for this slot in build.</small></div>
          <button type="button" class="mini-btn" data-compare-upgrade-slot="${escapeHtml(res.resolvedSlot)}">Search in Upgrade Finder ↗</button>
        </div>`;

    const matchedRows = [
      ...res.matched.map(m => `<div class="cmp-row good"><span>✓ ${escapeHtml(m.label || m.mod)}</span>${m.detail ? `<small>${escapeHtml(m.detail)}</small>` : ''}</div>`),
      ...res.belowTarget.map(m => `<div class="cmp-row warn"><span>~ ${escapeHtml(m.label)}</span>${m.detail ? `<small>${escapeHtml(m.detail)}</small>` : ''}</div>`)
    ];

    const missingRows = res.missing.map(m => `<div class="cmp-row miss"><span>! ${escapeHtml(m.label || m)}</span></div>`);
    const extraHtml = res.extra.length
      ? `<div class="compare-extra-section"><b>Additional Candidate Stats (${res.extra.length})</b><div class="compare-extra-grid">${res.extra.map(e => `<div class="cmp-row extra"><span>+ ${escapeHtml(e.label)}</span></div>`).join('')}</div></div>`
      : '';

    box.innerHTML = `
      <div class="compare-head">
        <div><strong>${escapeHtml(title)}</strong><small>${escapeHtml(subMeta)}</small></div>
        <span class="compare-score ${scoreCls}" title="${escapeHtml(res.explanation || '')}">${escapeHtml(res.badgeText)}</span>
      </div>
      ${buildRefHtml}
      ${compatHtml}
      ${metricsHtml}
      <div class="compare-cols">
        <div class="compare-col"><b>✓ Matched &amp; Near Target Stats (${res.matched.length + res.belowTarget.length})</b>${matchedRows.length ? matchedRows.join('') : '<div class="hint">No match with target stats.</div>'}</div>
        <div class="compare-col"><b>! Missing Target Stats (${res.missing.length})</b>${missingRows.length ? missingRows.join('') : '<div class="hint">All target stats present ✓</div>'}</div>
      </div>
      ${extraHtml}`;
  } catch (e) {
    box.innerHTML = `<div class="empty"><small>${escapeHtml(e.message)}</small></div>`;
  }
}
$('compare-clipboard-item')?.addEventListener('click', () => compareRawItemInPlanner(''));
$('build-compare-result')?.addEventListener('click', e => {
  const slotBtn = e.target.closest('[data-compare-upgrade-slot]')?.dataset?.compareUpgradeSlot;
  if (!slotBtn) return;
  document.querySelector('.nav[data-page="upgrade"]')?.click();
  upgradeWorkspace?.openWithSlotContext({
    slotKey: slotBtn,
    targetBuildName: activeProfile || activeBuildState.name || '',
    targetEquipmentSetId: activeEquipmentSetId,
    targetWeaponSetId: activeWeaponSetId
  });
});
$('planner-milestones')?.addEventListener('change', e => {
  const idx = e.target.dataset?.milestone;
  if (idx === undefined) return;
  plannerMilestones[idx] = e.target.checked;
  renderMilestones();
  saveActiveState();
});
$('equipment-set-switcher')?.addEventListener('click', e => {
  const btn = e.target.closest('[data-equipment-set]');
  if (!btn) return;
  activeEquipmentSetId = btn.dataset.equipmentSet;
  const newSet = currentEquipmentSets.find(s => String(s.id) === String(activeEquipmentSetId));
  const nextWs = Number(newSet?.activeWeaponSet);
  activeWeaponSetId = [1, 2, 3].includes(nextWs) ? nextWs : 1;
  if (newSet?.skills && $('planner-skills')) {
    $('planner-skills').value = newSet.skills;
    renderPlannerSkills();
  }
  if (newSet?.title) {
    passiveWorkspace?.selectSpecByTitle?.(newSet.title);
    renderAscendancyAndTree();
  }
  renderPlannerGear();
  scheduleAutoSave();
});
$('weapon-set-switcher')?.addEventListener('click', e => {
  const btn = e.target.closest('[data-weapon-set]');
  if (!btn) return;
  const nextWs = Number(btn.dataset.weaponSet);
  activeWeaponSetId = [1, 2, 3].includes(nextWs) ? nextWs : 1;
  renderPlannerGear();
  scheduleAutoSave();
});
$('planner-pane-gear')?.addEventListener('click', async e => {
  const editSlotBtn = e.target.closest('[data-gear-edit-slot]')?.dataset.gearEditSlot;
  if (editSlotBtn) {
    openGearEditorModal(editSlotBtn);
    return;
  }
  const slotKey = e.target.closest('[data-select-slot]')?.dataset.selectSlot;
  if (slotKey !== undefined) {
    selectedSlotKey = slotKey;
    renderPlannerGear();
    return;
  }
  const upgradeSlotKey = e.target.closest('[data-gear-find-upgrade]')?.dataset.gearFindUpgrade;
  if (upgradeSlotKey) {
    const cleanSlot = upgradeSlotKey.startsWith('utility:')
      ? (activeInspectedItem?.slot || 'Flask 1')
      : upgradeSlotKey.startsWith('jewel:')
        ? 'Jewel'
        : upgradeSlotKey;
    document.querySelector('.nav[data-page="upgrade"]')?.click();
    upgradeWorkspace?.openWithSlotContext({
      slotKey: cleanSlot,
      targetBuildName: activeProfile || activeBuildState.name || '',
      targetEquipmentSetId: activeEquipmentSetId,
      targetWeaponSetId: activeWeaponSetId
    });
    return;
  }
  const craftSlotKey = e.target.closest('[data-gear-craft]')?.dataset.gearCraft;
  if (craftSlotKey && activeInspectedItem) {
    const resolved = resolveItemAssetUrl(activeInspectedItem, craftSlotKey);
    const payload = (!resolved.isFallback && resolved.src)
      ? { ...activeInspectedItem, icon: resolved.src }
      : activeInspectedItem;
    window.craftingWorkspace?.openWithExternalItem?.(payload, 'build_planner');
    return;
  }
  const copyRawBtn = e.target.closest('[data-gear-copy-raw]');
  if (copyRawBtn && activeInspectedItem) {
    try {
      const raw = await window.poeCompanion.itemToTrade(activeInspectedItem);
      await navigator.clipboard.writeText(raw || buildFallbackRawText(activeInspectedItem));
      $('planner-message').textContent = `Copied raw data for "${activeInspectedItem.name || activeInspectedItem.baseType}" to clipboard ✓`;
    } catch (err) { $('planner-message').textContent = err.message; }
    return;
  }
  const tradeOverlayBtn = e.target.closest('[data-gear-trade-overlay]');
  if (tradeOverlayBtn && activeInspectedItem) {
    try {
      const raw = await window.poeCompanion.itemToTrade(activeInspectedItem);
      await openTradeItem({ raw: raw || buildFallbackRawText(activeInspectedItem) });
      $('planner-message').textContent = `Loaded "${activeInspectedItem.name || activeInspectedItem.baseType}" into Trade Overlay with active set data ✓`;
    } catch (err) { $('planner-message').textContent = err.message; }
    return;
  }
  const tradeTarget = e.target.closest('[data-gear-trade-web]')?.dataset.gearTradeWeb;
  const filterTarget = e.target.closest('[data-gear-filter]')?.dataset.gearFilter;
  if (tradeTarget) {
    const league = encodeURIComponent($('market-league')?.value || 'Conquerors of Wraeclast');
    const qParam = encodeURIComponent(JSON.stringify({ query: { status: { option: 'available' }, type: tradeTarget } }));
    try { await window.poeCompanion.openOfficialMarket(`https://www.pathofexile.com/trade2/search/poe2/${league}?q=${qParam}`); }
    catch {}
    await navigator.clipboard.writeText(tradeTarget).catch(() => {});
    $('planner-message').textContent = `Copied "${tradeTarget}" to clipboard and opened Official Trade.`;
  } else if (filterTarget) {
    const baseName = filterTarget.trim();
    if (!baseName) return;
    window.filterWorkspace?.addBaseType?.(baseName);
  }
});
$('planner-open-ninja')?.addEventListener('click', async () => {
  try { await window.poeCompanion.openOfficialMarket(poe2NinjaUrl()); }
  catch (e) { $('planner-message').textContent = e.message; }
});
$('planner-open-mobalytics')?.addEventListener('click', async () => {
  const url = (activeBuildState.url || '').trim();
  const target = /^https:\/\/(?:www\.)?mobalytics\.gg\//i.test(url) ? url : 'https://mobalytics.gg/poe-2/builds';
  try { await window.poeCompanion.openOfficialMarket(target); }
  catch (e) { $('planner-message').textContent = e.message; }
});
$('planner-send-to-filter')?.addEventListener('click', () => {
  const model = resolveActiveGearModel();
  const items = [...Object.values(model.primaryMap || {})].filter(Boolean);
  const flasks = model.utility || [];
  const jewels = model.jewels || [];
  if (!items.length && !flasks.length && !jewels.length) {
    $('planner-message').textContent = 'No item BaseTypes found in active set to filter.';
    return;
  }
  window.filterWorkspace?.syncBuildBases?.({
    name: activeBuildState.name || 'Active Build',
    className: activeBuildState.className,
    ascendancy: activeBuildState.ascendancy,
    items,
    flasks,
    jewels
  });
  document.querySelector('.nav[data-page="filter"]')?.click();
  window.filterWorkspace?.openTab?.('changes');
  const setLabel = model.activeSet?.title || 'Active Set';
  $('planner-message').textContent = `Synced targets from "${setLabel}" to Loot Filter Studio ✓`;
});
window.getActiveBuildForFilter = () => {
  if (!activeBuildState.name) return null;
  const model = resolveActiveGearModel();
  return {
    name: activeBuildState.name,
    className: activeBuildState.className,
    ascendancy: activeBuildState.ascendancy,
    items: [...Object.values(model.primaryMap || {})].filter(Boolean),
    flasks: model.utility || [],
    jewels: model.jewels || []
  };
};
for (const id of ['class-name', 'ascendancy-name', 'main-skill']) $(id)?.addEventListener('input', updatePlannerBadge);
function openBuildInPlanner(name) {
  const list = getProfiles();
  const hit = list.find(p => p.name === name);
  if (!hit) return;
  localStorage.setItem('poe2-active-profile', hit.name);
  applyProfile(hit);
  loadPlanner();
  document.querySelector('.nav[data-page="planner"]')?.click();
}

function setActiveLibraryBuild(name) {
  const list = getProfiles();
  const hit = list.find(p => p.name === name);
  if (!hit) return;
  localStorage.setItem('poe2-active-profile', hit.name);
  applyProfile(hit);
  loadPlanner();
  if ($('profile-message')) $('profile-message').textContent = `Activated "${hit.name}" (synced to Filter Studio and Planner) ✓`;
}

function enterLibraryEditMode(name) {
  const list = getProfiles();
  const hit = list.find(p => p.name === name);
  if (!hit) return;
  editingLibraryBuildOriginalName = hit.name;
  libHasUnsavedChanges = false;
  if ($('lib-unsaved-badge')) $('lib-unsaved-badge').hidden = true;
  if ($('profile-name')) $('profile-name').value = hit.name || '';
  if ($('class-name')) $('class-name').value = hit.className || 'Shadow';
  if ($('ascendancy-name')) $('ascendancy-name').value = hit.ascendancy || '';
  if ($('main-skill')) $('main-skill').value = hit.skill || '';
  if ($('build-league')) $('build-league').value = hit.league || '';
  if ($('build-level')) $('build-level').value = hit.level || '';
  if ($('mobalytics-url')) $('mobalytics-url').value = hit.url || '';
  if ($('build-notes')) $('build-notes').value = hit.notes || '';
  renderBuildLibrary();
}

function exitLibraryEditMode() {
  editingLibraryBuildOriginalName = '';
  libHasUnsavedChanges = false;
  if ($('lib-unsaved-badge')) $('lib-unsaved-badge').hidden = true;
  renderBuildLibrary();
}

function openDeleteBuildModal(name) {
  const list = getProfiles();
  const hit = list.find(p => p.name === name);
  if (!hit) return;
  pendingDeleteBuildName = hit.name;
  const isAct = hit.name === activeProfile;
  const body = $('delete-modal-body');
  if (body) {
    body.innerHTML = `<p>Are you sure you want to delete <strong>${escapeHtml(hit.name)}</strong> from your library?</p>${isAct
      ? '<p class="delete-active-warn">This is currently your <b>Active Build</b>. Deleting it clears the active selection; other builds are not activated automatically.</p>'
      : ''}`;
  }
  if ($('build-delete-modal')) $('build-delete-modal').hidden = false;
}

function closeDeleteBuildModal() {
  pendingDeleteBuildName = '';
  if ($('build-delete-modal')) $('build-delete-modal').hidden = true;
}

function renderBuildOverview(build) {
  const overview = $('lib-overview-view');
  const editForm = $('lib-edit-form');
  if (!overview || !editForm) return;

  if (editingLibraryBuildOriginalName && build && editingLibraryBuildOriginalName === build.name) {
    overview.hidden = true;
    editForm.hidden = false;
    return;
  }
  editForm.hidden = true;
  overview.hidden = false;

  if (!build) {
    overview.innerHTML = `<div class="empty lib-empty-detail">
      <strong>No build selected</strong>
      <small>Select a build on the left to inspect its details or import a new build.</small>
    </div>`;
    return;
  }

  const plannerData = getPlannerStorage(build.name);
  const summary = summarizePlannerContents(plannerData, build);
  const isAct = build.name === activeProfile;
  const subParts = [build.className, build.ascendancy, build.skill].filter(Boolean);
  if (build.level) subParts.push(`Lv ${build.level}`);
  if (build.league) subParts.push(build.league);

  const previewHtml = summary.previewItems.length
    ? `<div class="lib-preview-items">
        ${summary.previewItems.map(it => {
          const pres = IP.resolveItemPresentation(it);
          const { src, isFallback } = (() => {
            const k = (it.rarity === 'unique' ? (it.name || it.baseType) : (it.baseType || '')).toLowerCase();
            const explicit = k && summary.iconMap[k];
            if (explicit && !/SkillIcons|passives/i.test(explicit)) return { src: explicit, isFallback: false };
            return { src: `../assets/gear/${getFallbackGearAsset(it.slot, it.baseType)}`, isFallback: true };
          })();
          return `<div class="lib-preview-chip is-${escapeHtml(pres.rarity)}" title="${escapeHtml(pres.tooltipTitle)}">
            <img class="${isFallback ? 'is-fallback-img' : ''}" src="${escapeHtml(src)}" alt="" onerror="this.onerror=null;this.src='../assets/gear/weapon.png'">
            <span><b>${escapeHtml(pres.primaryName)}</b>${pres.secondaryName ? `<small>${escapeHtml(pres.secondaryName)}</small>` : ''}</span>
          </div>`;
        }).join('')}
      </div>`
    : '<div class="hint" style="margin-top:0">No equipment preview available.</div>';

  const hasValidUrl = /^https?:\/\//i.test(build.url || '');
  overview.innerHTML = `
    <div class="lib-ov-head">
      ${renderClassAvatarHtml(build.className, build.ascendancy, 'is-lg')}
      <div class="lib-ov-title-col">
        <div class="lib-ov-title-row">
          <h3>${escapeHtml(build.name)}</h3>
          ${isAct ? '<span class="lib-active-tag">Active Build</span>' : ''}
        </div>
        <div class="lib-ov-sub">${escapeHtml(subParts.join(' · ') || 'Class unspecified')}</div>
        <div class="lib-ov-dates">
          <span>Source: <b>${escapeHtml(build.source || 'Profile')}</b></span>
          ${build.importedAt ? `<span>· Imported: ${escapeHtml(formatShortDate(build.importedAt))}</span>` : ''}
          <span>· Updated: ${escapeHtml(formatShortDate(build.updatedAt))}</span>
        </div>
      </div>
    </div>

    <div class="lib-ov-actions">
      <button type="button" class="primary compact-btn" data-lib-open-planner="${escapeHtml(build.name)}">Open in Build Planner</button>
      ${isAct ? '' : `<button type="button" class="secondary compact-btn" data-lib-activate="${escapeHtml(build.name)}">Set Active Build</button>`}
      <button type="button" class="secondary compact-btn" data-lib-edit="${escapeHtml(build.name)}">Edit</button>
      ${hasValidUrl ? `<button type="button" class="secondary compact-btn" data-lib-open-url="${escapeHtml(build.url)}">Source ↗</button>` : ''}
      <button type="button" class="secondary danger-subtle compact-btn" data-lib-delete="${escapeHtml(build.name)}">Delete</button>
    </div>

    <div class="lib-contents-section">
      <div class="lib-sec-title">Build Summary</div>
      <div class="lib-summary-grid">
        <div><span>Items</span><strong>${summary.equipCount}</strong></div>
        <div><span>Equipment Sets</span><strong>${summary.eqSetCount}</strong></div>
        <div><span>Weapon Sets</span><strong>${summary.weaponSetCount}</strong></div>
        <div><span>Gem Groups</span><strong>${summary.skillGroups}</strong></div>
        <div><span>Passives</span><strong>${escapeHtml(String(summary.nodeCount))}</strong></div>
        <div><span>Jewels</span><strong>${summary.jewelCount}</strong></div>
        <div><span>Quests</span><strong>${summary.msDone} / ${CAMPAIGN_MILESTONES.length}</strong></div>
      </div>
    </div>

    <div class="lib-contents-section">
      <div class="lib-sec-title">Featured Equipment</div>
      ${previewHtml}
    </div>

    ${build.notes ? `<div class="lib-contents-section"><div class="lib-sec-title">Notes &amp; Focus</div><div class="lib-notes-text">${escapeHtml(build.notes)}</div></div>` : ''}

    ${build.buildText ? `<details class="planner-raw-edit"><summary>Raw Source / PoB2 Data</summary><pre class="insp-raw-pre">${escapeHtml(build.buildText.slice(0, 2000))}${build.buildText.length > 2000 ? '\n…' : ''}</pre></details>` : ''}`;
}

function renderBuildLibrary() {
  const listEl = $('lib-build-list');
  const countEl = $('lib-count-meta');
  const activeEl = $('lib-active-summary');
  const clsSel = $('lib-class-filter');
  const lgSel = $('lib-league-filter');
  if (!listEl) return;

  const all = getProfiles();
  if (countEl) countEl.textContent = `${all.length} saved builds`;
  if (activeEl) activeEl.textContent = activeProfile ? `Active: ${activeProfile}` : 'No active build';

  if (clsSel) {
    const prevCls = clsSel.value;
    const realClasses = [...new Set(all.map(p => p.className).filter(Boolean))].sort();
    clsSel.innerHTML = '<option value="">All Classes</option>' + realClasses.map(c => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('');
    if (realClasses.includes(prevCls)) clsSel.value = prevCls;
  }
  if (lgSel) {
    const prevLg = lgSel.value;
    const leagues = [...new Set(all.map(p => (p.league || '').trim()).filter(Boolean))].sort();
    lgSel.hidden = leagues.length === 0;
    lgSel.innerHTML = '<option value="">All Leagues</option>' + leagues.map(l => `<option value="${escapeHtml(l)}">${escapeHtml(l)}</option>`).join('');
    if (leagues.includes(prevLg)) lgSel.value = prevLg;
  }

  const q = ($('lib-search')?.value || '').trim().toLowerCase();
  const clsFilter = clsSel?.value || '';
  const lgFilter = lgSel?.value || '';
  const activeOnly = $('lib-active-only')?.classList.contains('active');
  const sortMode = $('lib-sort')?.value || 'recent';

  const filtered = all.filter(p => {
    if (clsFilter && p.className !== clsFilter) return false;
    if (lgFilter && (p.league || '').trim() !== lgFilter) return false;
    if (activeOnly && p.name !== activeProfile) return false;
    if (q) {
      const hay = `${p.name} ${p.className} ${p.ascendancy} ${p.skill} ${p.league || ''} ${p.source || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  }).sort((a, b) => {
    if (sortMode === 'name') return String(a.name || '').localeCompare(String(b.name || ''), 'en');
    return String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''));
  });

  if (!all.length) {
    selectedLibraryBuildName = '';
    listEl.innerHTML = `<div class="empty lib-empty-state">
      <strong>No saved builds yet</strong>
      <small>Build your library by importing a pobb.in link, PoB2 code, or meta template.</small>
      <button type="button" class="primary compact-btn" id="lib-empty-import-btn">+ Import Build</button>
    </div>`;
    renderBuildOverview(null);
    return;
  }

  if (!selectedLibraryBuildName || !all.some(p => p.name === selectedLibraryBuildName)) {
    selectedLibraryBuildName = activeProfile && all.some(p => p.name === activeProfile)
      ? activeProfile
      : (filtered[0]?.name || all[0].name);
  }

  listEl.innerHTML = filtered.length
    ? filtered.map(p => {
        const isSel = p.name === selectedLibraryBuildName;
        const isAct = p.name === activeProfile;
        const meta = [p.className, p.ascendancy, p.skill, p.league, p.level ? `Lv${p.level}` : ''].filter(Boolean).join(' · ');
        const hasUrl = /^https?:\/\//i.test(p.url || '');
        const menuOpen = openRowMenuName === p.name;
        return `<div class="lib-row${isSel ? ' is-selected' : ''}${isAct ? ' is-active-build' : ''}${menuOpen ? ' is-menu-open' : ''}" role="option" aria-selected="${isSel ? 'true' : 'false'}" data-lib-select="${escapeHtml(p.name)}" tabindex="0">
          ${renderClassAvatarHtml(p.className, p.ascendancy)}
          <div class="lib-row-main">
            <div class="lib-row-top">
              <strong class="lib-row-title">${escapeHtml(p.name)}</strong>
              ${isAct ? '<span class="lib-active-tag">Active</span>' : ''}
            </div>
            <div class="lib-row-sub">${escapeHtml(meta || 'Class unspecified')}</div>
            <div class="lib-row-foot">${escapeHtml(p.source || 'Profile')} · ${escapeHtml(formatShortDate(p.updatedAt))}</div>
          </div>
          <div class="lib-row-actions">
            <button type="button" class="secondary compact-btn" data-lib-open-planner="${escapeHtml(p.name)}" title="Open in Build Planner">Open</button>
            <div class="lib-menu-wrap">
              <button type="button" class="secondary icon-btn" data-lib-menu="${escapeHtml(p.name)}" aria-label="More actions" title="Actions">⋮</button>
              ${menuOpen ? `<div class="lib-row-menu">
                ${isAct ? '' : `<button type="button" data-lib-activate="${escapeHtml(p.name)}">Set Active Build</button>`}
                <button type="button" data-lib-edit="${escapeHtml(p.name)}">Edit</button>
                ${hasUrl ? `<button type="button" data-lib-open-url="${escapeHtml(p.url)}">Open Source ↗</button>` : ''}
                <button type="button" class="is-danger" data-lib-delete="${escapeHtml(p.name)}">Delete</button>
              </div>` : ''}
            </div>
          </div>
        </div>`;
      }).join('')
    : '<div class="empty"><small>No builds matching your search or filters.</small></div>';

  const selectedObj = all.find(p => p.name === selectedLibraryBuildName) || null;
  renderBuildOverview(selectedObj);
}

// Library filters & actions
['lib-search', 'lib-class-filter', 'lib-league-filter', 'lib-sort'].forEach(id => {
  $(id)?.addEventListener('input', renderBuildLibrary);
  $(id)?.addEventListener('change', renderBuildLibrary);
});
$('lib-active-only')?.addEventListener('click', e => {
  const btn = e.currentTarget;
  const active = btn.classList.toggle('active');
  btn.setAttribute('aria-pressed', active ? 'true' : 'false');
  renderBuildLibrary();
});

$('page-build')?.addEventListener('click', async e => {
  if (e.target.closest('#lib-empty-import-btn')) { openImportModal('link'); return; }
  const menuBtn = e.target.closest('[data-lib-menu]');
  if (menuBtn) {
    e.stopPropagation();
    const targetName = menuBtn.dataset.libMenu;
    openRowMenuName = openRowMenuName === targetName ? '' : targetName;
    renderBuildLibrary();
    return;
  }
  const openBtn = e.target.closest('[data-lib-open-planner]');
  if (openBtn) { openRowMenuName = ''; openBuildInPlanner(openBtn.dataset.libOpenPlanner); return; }
  const actBtn = e.target.closest('[data-lib-activate]');
  if (actBtn) { openRowMenuName = ''; selectedLibraryBuildName = actBtn.dataset.libActivate; setActiveLibraryBuild(actBtn.dataset.libActivate); return; }
  const editBtn = e.target.closest('[data-lib-edit]');
  if (editBtn) { openRowMenuName = ''; selectedLibraryBuildName = editBtn.dataset.libEdit; enterLibraryEditMode(editBtn.dataset.libEdit); return; }
  const urlBtn = e.target.closest('[data-lib-open-url]');
  if (urlBtn) { openRowMenuName = ''; window.poeCompanion.openOfficialMarket(urlBtn.dataset.libOpenUrl).catch(() => {}); return; }
  const delBtn = e.target.closest('[data-lib-delete]');
  if (delBtn) { openRowMenuName = ''; openDeleteBuildModal(delBtn.dataset.libDelete); return; }
  const row = e.target.closest('[data-lib-select]');
  if (row) {
    openRowMenuName = '';
    if (editingLibraryBuildOriginalName && editingLibraryBuildOriginalName !== row.dataset.libSelect) {
      editingLibraryBuildOriginalName = '';
      libHasUnsavedChanges = false;
    }
    selectedLibraryBuildName = row.dataset.libSelect;
    renderBuildLibrary();
  }
});

$('lib-build-list')?.addEventListener('keydown', e => {
  if (e.key === 'Enter' || e.key === ' ') {
    const row = e.target.closest('[data-lib-select]');
    if (row) { e.preventDefault(); selectedLibraryBuildName = row.dataset.libSelect; renderBuildLibrary(); }
  }
});

document.addEventListener('click', e => {
  if (openRowMenuName && !e.target.closest('.lib-menu-wrap')) {
    openRowMenuName = '';
    renderBuildLibrary();
  }
});

$('lib-edit-form')?.addEventListener('input', () => {
  libHasUnsavedChanges = true;
  if ($('lib-unsaved-badge')) $('lib-unsaved-badge').hidden = false;
});

$('cancel-edit-profile')?.addEventListener('click', exitLibraryEditMode);

$('save-profile')?.addEventListener('click', () => {
  const edited = profileDataFromEditForm();
  if (!edited.name) { $('profile-message').textContent = 'Build name cannot be empty.'; return; }
  const list = getProfiles();
  const oldName = editingLibraryBuildOriginalName || selectedLibraryBuildName;
  const idx = list.findIndex(p => p.name === oldName);
  if (idx < 0) return;

  if (edited.name !== oldName && list.some((p, i) => i !== idx && p.name.toLowerCase() === edited.name.toLowerCase())) {
    $('profile-message').textContent = `A build named "${edited.name}" already exists.`;
    return;
  }

  const prevObj = list[idx];
  const updated = { ...prevObj, ...edited };
  list[idx] = updated;
  saveProfilesList(list);

  if (edited.name !== oldName) {
    const oldPlanner = localStorage.getItem('poe2-planner-' + oldName);
    if (oldPlanner !== null) {
      localStorage.setItem('poe2-planner-' + edited.name, oldPlanner);
      localStorage.removeItem('poe2-planner-' + oldName);
    }
    if (activeProfile === oldName) {
      localStorage.setItem('poe2-active-profile', edited.name);
      activeProfile = edited.name;
    }
  }
  if (activeProfile === updated.name) applyProfile(updated);
  selectedLibraryBuildName = updated.name;
  exitLibraryEditMode();
  if ($('profile-message')) $('profile-message').textContent = `Updated "${updated.name}" ✓`;
});

$('cancel-delete-build')?.addEventListener('click', closeDeleteBuildModal);
$('confirm-delete-build')?.addEventListener('click', () => {
  const targetName = pendingDeleteBuildName;
  if (!targetName) { closeDeleteBuildModal(); return; }
  const list = getProfiles();
  const next = list.filter(p => p.name !== targetName);
  saveProfilesList(next);
  localStorage.removeItem('poe2-planner-' + targetName);
  if (editingLibraryBuildOriginalName === targetName) editingLibraryBuildOriginalName = '';
  if (selectedLibraryBuildName === targetName) selectedLibraryBuildName = next[0]?.name || '';
  if (activeProfile === targetName) {
    localStorage.removeItem('poe2-active-profile');
    applyProfile(null);
    loadPlanner();
  }
  closeDeleteBuildModal();
  renderBuildLibrary();
  if ($('profile-message')) $('profile-message').textContent = `Deleted "${targetName}".`;
});

// Viewport-safe tooltip for socketed augments & PoE2 skill/support gems
const appTooltipEl = $('app-tooltip');
const gemTooltipClientCache = new Map();
const plannerTooltipItems = new Map();
let activeTooltipEl = null;
let gemPrefetchGeneration = 0;

function cleanGemLookupKey(name) {
  return String(name || '')
    .replace(/\s*\[(?:Lv\.?|Level)\s*\d+\]/gi, '')
    .replace(/\s*\((?:Lv\.?|Level)\s*\d+[^)]*\)/gi, '')
    .replace(/\s*\((?:Active|Support|Spirit|Meta|Weapon)\)/gi, '')
    .replace(/\s*\([^)]+\)\s*$/g, '')
    .replace(/^\s*Support\s*Gem\s*:\s*/i, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function fetchGemInfoCached(name, kind = 'skill') {
  const clean = cleanGemLookupKey(name);
  const key = `${clean.toLowerCase()}::${String(kind || 'skill').toLowerCase()}`;
  if (!clean) return Promise.resolve({ ok: false });
  const existing = gemTooltipClientCache.get(key);
  if (existing && !existing.then) return Promise.resolve({ ok: true, gem: existing });
  if (existing && existing.then) return existing;
  if (!window.poeCompanion?.getGemInfo) return Promise.resolve({ ok: false });
  const req = window.poeCompanion.getGemInfo(clean, kind).then(res => {
    if (res?.ok && res.gem) {
      gemTooltipClientCache.set(key, res.gem);
      if (res.gem.icon) {
        const lk = clean.toLowerCase();
        if (!GEM_ICON_DB[lk]) GEM_ICON_DB[lk] = res.gem.icon;
        document.querySelectorAll('#planner-skills-visual [data-gem-name]').forEach(btn => {
          if (cleanGemLookupKey(btn.dataset.gemName).toLowerCase() === lk) {
            btn.dataset.gemIcon = res.gem.icon;
            const img = btn.querySelector('img');
            if (img && (/\/assets\/gems\/(?:skill|support|spirit)\.png$/i.test(img.getAttribute('src') || '') || !img.getAttribute('src'))) {
              img.src = res.gem.icon;
            }
          }
        });
      }
    } else {
      gemTooltipClientCache.delete(key);
    }
    return res || { ok: false };
  }).catch(() => {
    gemTooltipClientCache.delete(key);
    return { ok: false };
  });
  gemTooltipClientCache.set(key, req);
  return req;
}

function prefetchVisibleGemTooltips(lines) {
  const gen = ++gemPrefetchGeneration;
  const items = [];
  const seen = new Set();
  for (const { line } of lines) {
    const isSpirit = /^\[Spirit\]/i.test(line);
    const clean = line.replace(/^\[(?:Ana|Main|Spirit)\]\s*/i, '');
    const parts = clean.split(/\s*\+\s*/).filter(Boolean);
    parts.forEach((raw, idx) => {
      const name = cleanGemLookupKey(raw);
      const kind = idx === 0 ? (isSpirit || SPIRIT_GEM_RX.test(name) ? 'spirit' : 'skill') : 'support';
      const key = `${name.toLowerCase()}::${kind}`;
      if (!name || seen.has(key)) return;
      const cached = gemTooltipClientCache.get(key);
      if (cached && !cached.then) return;
      seen.add(key);
      items.push({ name, kind });
    });
  }
  if (!items.length || !window.poeCompanion?.getGemInfo) return;
  (async () => {
    for (let i = 0; i < items.length; i += 4) {
      if (gen !== gemPrefetchGeneration) return;
      await Promise.all(items.slice(i, i + 4).map(it => fetchGemInfoCached(it.name, it.kind)));
    }
  })();
}

function formatGemPropLine(line) {
  const idx = String(line || '').indexOf(':');
  if (idx <= 0) return `<div class="gem-tip-meta">${escapeHtml(line)}</div>`;
  const k = line.slice(0, idx + 1);
  const v = line.slice(idx + 1).trim();
  return `<div class="gem-tip-meta"><span class="gem-tip-lbl">${escapeHtml(k)}</span> <span class="gem-tip-val">${escapeHtml(v)}</span></div>`;
}

function renderGemTooltipHtml(name, kind, buildLevel, fallbackIcon, gem, isLoading) {
  const isTr = window.PoeI18n?.getLanguage?.() === 'tr';
  const displayName = gem?.name || cleanGemLookupKey(name) || name;
  const icon = gem?.icon || fallbackIcon || '';
  const tagsLine = gem?.tags?.length
    ? gem.tags.join(', ')
    : (kind === 'support' ? (isTr ? 'Destek (Support)' : 'Support') : kind === 'spirit' ? (isTr ? 'Spirit Cevheri' : 'Spirit Gem') : (isTr ? 'Aktif Yetenek' : 'Active Skill Gem'));
  const props = [];
  if (gem?.properties?.length) {
    for (const p of gem.properties) props.push(p);
  } else if (buildLevel) {
    props.push(`${isTr ? 'Build Cevher Seviyesi' : 'Build Gem Level'}: ${buildLevel}`);
  }
  const propsHtml = props.map(formatGemPropLine).join('');
  const reqHtml = gem?.requirements?.length
    ? gem.requirements.map(r => formatGemPropLine(r)).join('')
    : '';
  const matchedHtml = gem?.matchedFrom
    ? `<div class="gem-tip-matched">${isTr ? `Eşleşen: "${escapeHtml(gem.matchedFrom)}"` : `Matched from "${escapeHtml(gem.matchedFrom)}"`}</div>`
    : '';
  const descHtml = gem?.description
    ? `<div class="gem-tip-sep"></div><div class="gem-tip-desc">${escapeHtml(gem.description)}</div>`
    : '';
  const sectionsHtml = (gem?.sections || []).map(sec => {
    const head = sec.heading ? `<div class="gem-tip-subhead">${escapeHtml(sec.heading)}</div>` : '';
    const sProps = (sec.properties || []).map(formatGemPropLine).join('');
    const sStats = (sec.stats || []).map(st => `<div class="gem-tip-stat">${escapeHtml(st)}</div>`).join('');
    return `<div class="gem-tip-sep"></div>${head}${sProps}${sStats}`;
  }).join('');
  const qualHtml = gem?.quality?.length
    ? `<div class="gem-tip-sep"></div><div class="gem-tip-qual-title">${isTr ? 'Kaliteden Gelen Ek Etkiler:' : 'Additional Effects From Quality:'}</div>${gem.quality.map(q => `<div class="gem-tip-stat">${escapeHtml(q)}</div>`).join('')}`
    : '';
  const statusHtml = !gem
    ? `<div class="gem-tip-sep"></div><div class="gem-tip-status">${isLoading ? (isTr ? "PoE2DB'den yetenek detayları yükleniyor…" : 'Loading skill details from PoE2DB…') : (isTr ? 'PoE2DB yetenek detayı şu an alınamadı.' : 'PoE2DB skill details unavailable offline.')}</div>`
    : '';
  const copyHint = `<div class="gem-tip-foot">${buildLevel && gem ? `<span>${isTr ? 'Build Lv' : 'Build Lv'} ${escapeHtml(buildLevel)}</span> · ` : ''}${isTr ? 'İsmi kopyalamak için tıkla' : 'Click gem to copy name'}</div>`;
  return `<div class="gem-tip-card ${kind === 'support' ? 'is-support' : kind === 'spirit' ? 'is-spirit' : 'is-skill'}">
    <div class="gem-tip-head">
      ${icon ? `<img class="gem-tip-icon" src="${escapeHtml(icon)}" alt="">` : ''}
      <div class="gem-tip-title-wrap">
        <div class="gem-tip-name">${escapeHtml(displayName)}</div>
        <div class="gem-tip-tags">${escapeHtml(tagsLine)}</div>
        ${matchedHtml}
      </div>
    </div>
    <div class="gem-tip-body">
      ${propsHtml}
      ${reqHtml}
      ${descHtml}
      ${sectionsHtml}
      ${qualHtml}
      ${statusHtml}
      ${copyHint}
    </div>
  </div>`;
}

function renderGearTooltipHtml(entry) {
  const it = entry?.item;
  if (!it) return '';
  const rMeta = itemRarityMeta(it);
  const pres = IP.resolveItemPresentation(it);
  const groups = collectModifierGroups(it);
  const headerMap = extractRawHeaderTierMap(it);
  const sockSummary = IP.buildSocketSummary(it);
  const core = collectCoreStats(it);
  const metaBits = [
    entry.slotLabel,
    it.itemLevel > 0 ? `iLvl ${it.itemLevel}` : '',
    sockSummary.knownTotal > 0 ? `${sockSummary.knownTotal}S` : '',
    it.flags?.corrupted ? 'Corrupted' : '',
    it.flags?.fractured ? 'Fractured' : ''
  ].filter(Boolean);

  const coreLine = core.slice(0, 6).map(s => `<span class="gear-tip-stat"><b>${escapeHtml(s.k)}:</b> ${escapeHtml(s.v)}</span>`).join('');
  const occupiedSockets = sockSummary.sockets.filter(s => s.state === 'occupied');
  const augTipHtml = occupiedSockets.length
    ? `<div class="gear-tip-group">
        <div class="gear-tip-ghead">Socketed Augments (${occupiedSockets.length}/${sockSummary.knownTotal})</div>
        ${occupiedSockets.map(s => `<div class="insp-mod-line"><span class="tier-sq is-rune" title="${escapeHtml(s.typeLabel)}">R</span><span class="insp-mod-text"><b>${escapeHtml(s.name)}</b>${s.primaryEffect ? `: ${escapeHtml(s.primaryEffect)}` : ''}</span></div>`).join('')}
      </div>`
    : '';
  const modsHtml = groups.length
    ? groups.map(g => `
        <div class="gear-tip-group">
          <div class="gear-tip-ghead">${escapeHtml(g.label)}</div>
          ${formatModLinesHtml(g.lines, it, g.key, headerMap, entry.slotLabel)}
        </div>`).join('')
    : (!occupiedSockets.length ? '<div class="gear-tip-empty">No modifiers on item.</div>' : '');

  return `<div class="gear-tip-card ${rMeta.cls}">
    <div class="gear-tip-head ${rMeta.cls}">
      <div class="gear-tip-icon">${slotIconHtml(entry.slotLabel, it.baseType, it.name, it)}</div>
      <div class="gear-tip-title-wrap">
        <div class="gear-tip-title">${escapeHtml(pres.primaryName)}</div>
        ${pres.secondaryName ? `<div class="gear-tip-sub">${escapeHtml(pres.secondaryName)}</div>` : ''}
        <div class="gear-tip-meta">${escapeHtml(metaBits.join(' · '))}</div>
      </div>
    </div>
    ${coreLine ? `<div class="gear-tip-core">${coreLine}</div>` : ''}
    <div class="gear-tip-body">${augTipHtml}${modsHtml}</div>
  </div>`;
}

function positionFloatingTooltip(el) {
  if (!appTooltipEl || !el || appTooltipEl.hidden) return;
  const rect = el.getBoundingClientRect();
  const tipRect = appTooltipEl.getBoundingClientRect();
  const margin = 8;
  let left = rect.left + rect.width / 2 - tipRect.width / 2;
  left = Math.max(margin, Math.min(left, window.innerWidth - tipRect.width - margin));
  let top = rect.top - tipRect.height - 8;
  if (top < margin) {
    if (rect.bottom + 8 + tipRect.height <= window.innerHeight - margin) {
      top = rect.bottom + 8;
    } else if (rect.right + 10 + tipRect.width <= window.innerWidth - margin) {
      left = rect.right + 10;
      top = Math.max(margin, Math.min(rect.top, window.innerHeight - tipRect.height - margin));
    } else if (rect.left - 10 - tipRect.width >= margin) {
      left = rect.left - 10 - tipRect.width;
      top = Math.max(margin, Math.min(rect.top, window.innerHeight - tipRect.height - margin));
    } else {
      top = Math.max(margin, window.innerHeight - tipRect.height - margin);
    }
  }
  appTooltipEl.style.left = `${Math.round(left)}px`;
  appTooltipEl.style.top = `${Math.round(top)}px`;
}

function showFloatingTooltip(el) {
  if (!appTooltipEl || !el) return;
  if (el.dataset.gearTipId) {
    const entry = plannerTooltipItems.get(el.dataset.gearTipId);
    if (!entry?.item) return;
    activeTooltipEl = el;
    const rMeta = itemRarityMeta(entry.item);
    appTooltipEl.className = `app-tooltip is-gear-card ${rMeta.cls}`;
    appTooltipEl.innerHTML = renderGearTooltipHtml(entry);
    appTooltipEl.hidden = false;
    positionFloatingTooltip(el);
    return;
  }
  if (el.dataset.gemName) {
    activeTooltipEl = el;
    const name = el.dataset.gemName;
    const kind = el.dataset.gemKind || 'skill';
    const buildLevel = el.dataset.gemLevel || '';
    const icon = el.dataset.gemIcon || '';
    const key = name.trim().toLowerCase();
    const cached = gemTooltipClientCache.get(key);
    const resolved = cached && !cached.then ? cached : null;
    appTooltipEl.className = 'app-tooltip is-gem-card';
    appTooltipEl.innerHTML = renderGemTooltipHtml(name, kind, buildLevel, icon, resolved, !resolved);
    appTooltipEl.hidden = false;
    positionFloatingTooltip(el);
    if (!resolved) {
      fetchGemInfoCached(name, kind).then(res => {
        if (activeTooltipEl !== el || appTooltipEl.hidden) return;
        appTooltipEl.innerHTML = renderGemTooltipHtml(name, kind, buildLevel, icon, res?.ok ? res.gem : null, false);
        positionFloatingTooltip(el);
      });
    }
    return;
  }
  const title = el.dataset.tipTitle || '';
  const sub = el.dataset.tipSub || '';
  if (!title) return;
  activeTooltipEl = el;
  appTooltipEl.className = 'app-tooltip';
  appTooltipEl.innerHTML = `<strong>${escapeHtml(title)}</strong>${sub ? `<small>${escapeHtml(sub).replace(/\n/g, '<br>')}</small>` : ''}`;
  appTooltipEl.hidden = false;
  positionFloatingTooltip(el);
}
function hideFloatingTooltip() {
  activeTooltipEl = null;
  if (appTooltipEl) {
    appTooltipEl.hidden = true;
    appTooltipEl.className = 'app-tooltip';
  }
}
document.addEventListener('pointerover', e => {
  const tipEl = e.target.closest('[data-gem-name], [data-gear-tip-id], [data-tip-title]');
  if (tipEl) showFloatingTooltip(tipEl);
});
document.addEventListener('pointerout', e => {
  const tipEl = e.target.closest('[data-gem-name], [data-gear-tip-id], [data-tip-title]');
  if (tipEl && (!e.relatedTarget || !tipEl.contains(e.relatedTarget))) hideFloatingTooltip();
});
document.addEventListener('focusin', e => {
  const tipEl = e.target.closest('[data-gem-name], [data-gear-tip-id], [data-tip-title]');
  if (tipEl) showFloatingTooltip(tipEl);
});
document.addEventListener('focusout', e => {
  const tipEl = e.target.closest('[data-gem-name], [data-gear-tip-id], [data-tip-title]');
  if (tipEl && (!e.relatedTarget || !tipEl.contains(e.relatedTarget))) hideFloatingTooltip();
});
window.addEventListener('scroll', hideFloatingTooltip, true);

const originalApplyProfile=applyProfile;
applyProfile=function(p){
  originalApplyProfile(p);
  if (p?.name) localStorage.setItem('poe2-active-profile', p.name);
};
(function restoreLastActiveProfile() {
  const savedName = localStorage.getItem('poe2-active-profile');
  const list = getProfiles();
  if (savedName) {
    const idx = list.findIndex(p => p.name === savedName);
    if (idx >= 0) {
      selectedLibraryBuildName = list[idx].name;
      applyProfile(list[idx]);
      loadPlanner();
      return;
    }
  }
  if (list.length) {
    selectedLibraryBuildName = list[0].name;
    applyProfile(list[0]);
    loadPlanner();
    return;
  }
  applyProfile(null);
  loadPlanner();
})();

(function initI18nLayer() {
  const i18n = window.PoeI18n;
  if (!i18n) return;
  const applyState = st => {
    if (!st) return;
    i18n.setLanguage(st.language, st.preference);
    const activeNav = document.querySelector('.nav.active span');
    if ($('page-title') && activeNav) $('page-title').textContent = activeNav.textContent;
    // Re-render JS-driven modules so switching TR <-> EN updates every dynamic view immediately
    try { window.filterWorkspace?.renderCurrentView?.(); } catch {}
    try { window.craftingWorkspace?.reRenderForLanguage?.(); } catch {}
    try { window.economyWorkspace?.reRenderForLanguage?.(); } catch {}
    try { mapWorkspace?.render?.(); } catch {}
    try { atlasWorkspace?.onLanguageChanged?.(); } catch {}
    try { renderBuildLibrary(); } catch {}
    try { renderPlannerGear(); } catch {}
    try { renderPlannerSkills(); } catch {}
    try { renderAscendancyAndTree(); } catch {}
    try { renderMarketHistory(); } catch {}
    try { i18n.applyDomTranslations(document.body, st.language); } catch {}
  };
  i18n.installObserver();
  document.querySelectorAll('[data-lang-pref]').forEach(btn => {
    btn.addEventListener('click', async () => {
      const pref = btn.dataset.langPref || 'auto';
      if (window.poeCompanion?.setLanguage) {
        const next = await window.poeCompanion.setLanguage(pref);
        applyState(next);
      } else {
        const fallbackLang = pref === 'auto' ? i18n.resolveLocaleToLang(navigator.language) : pref;
        applyState({ language: fallbackLang, preference: pref });
      }
    });
  });
  window.poeCompanion?.onLanguageChanged?.(applyState);
  if (window.poeCompanion?.getLanguage) {
    window.poeCompanion.getLanguage().then(applyState).catch(() => {
      applyState({ language: i18n.resolveLocaleToLang(navigator.language), preference: 'auto' });
    });
  } else {
    applyState({ language: i18n.resolveLocaleToLang(navigator.language), preference: 'auto' });
  }
})();

(function initUpdaterUi() {
  const banner = $('update-banner');
  const txt = $('update-banner-text');
  const openScreenBtn = $('update-open-screen-btn');
  const dlBtn = $('update-download-btn');
  const instBtn = $('update-install-btn');
  const dismissBtn = $('update-dismiss-btn');
  const checkBtn = $('btn-check-updates');

  const modal = $('updater-modal');
  const closeBtn = $('updater-modal-close');
  const laterBtn = $('updater-modal-later');
  const modalCheckBtn = $('updater-modal-check');
  const modalGithubBtn = $('updater-modal-github');
  const modalDlBtn = $('updater-modal-download');
  const modalInstBtn = $('updater-modal-install');

  let latestState = { status: 'idle', version: APP_RELEASE_VERSION, progress: 0 };
  let manualCheckRequested = false;
  let dismissedVersion = '';

  const openModal = () => {
    if ($('whats-new-modal')) $('whats-new-modal').hidden = true;
    if (modal) modal.hidden = false;
    renderUpdaterModal(latestState);
  };
  const closeModal = () => {
    if (modal) modal.hidden = true;
    if (latestState?.latestVersion) dismissedVersion = String(latestState.latestVersion);
  };

  function renderUpdaterModal(st) {
    if (!modal || !st) return;
    const lang = window.PoeI18n?.getLanguage?.() === 'tr' ? 'tr' : 'en';
    const vm = window.PoeUpdaterModel?.buildUpdaterView?.(st, lang);
    if (!vm) return;

    const setTxt = (id, v) => { const el = $(id); if (el) el.textContent = v; };
    setTxt('updater-eyebrow', vm.labels.eyebrow);
    setTxt('updater-modal-title', vm.labels.title);
    setTxt('updater-lbl-current', vm.labels.current);
    setTxt('updater-lbl-target', vm.labels.target);
    setTxt('updater-ver-current', vm.curVer);
    setTxt('updater-ver-target', vm.targetVer);
    setTxt('updater-step-1', vm.labels.step1);
    setTxt('updater-step-2', vm.labels.step2);
    setTxt('updater-step-3', vm.labels.step3);
    setTxt('updater-notes-head', vm.labels.notesHead);
    setTxt('updater-silent-hint', vm.labels.silentHint);
    setTxt('updater-hero-title', vm.heroTitle);
    setTxt('updater-hero-desc', vm.heroDesc);

    const pillEl = $('updater-status-pill');
    if (pillEl) {
      pillEl.textContent = vm.pillText;
      pillEl.className = `updater-status-pill ${vm.pillClass}`;
    }

    ['check', 'download', 'install'].forEach(stepKey => {
      const el = modal.querySelector(`.updater-step[data-step="${stepKey}"]`);
      if (!el) return;
      const s = vm.stepStates[stepKey] || 'pending';
      el.classList.toggle('is-active', s === 'active');
      el.classList.toggle('is-done', s === 'done');
      el.classList.toggle('is-error', s === 'error');
    });

    const progWrap = $('updater-progress-wrap');
    const progFill = $('updater-progress-fill');
    if (progWrap) progWrap.hidden = !vm.showProgress;
    if (progFill) progFill.style.width = `${vm.pct}%`;
    setTxt('updater-progress-pct', `${vm.pct}%`);
    setTxt('updater-progress-bytes', vm.bytesSummary);

    const notesWrap = $('updater-notes-wrap');
    const notesList = $('updater-notes-list');
    let noteLines = vm.notes;
    if (!noteLines.length && vm.targetVer && vm.targetVer !== '—' && window.PoeReleaseNotes) {
      const targetClean = vm.targetVer.replace(/^v/i, '');
      const localNote = window.PoeReleaseNotes.getAllNotesLocalized?.(lang)?.find(n => n.version === targetClean);
      if (localNote?.sections?.length) {
        noteLines = localNote.sections.flatMap(sec => sec.items || []).slice(0, 8);
      }
    }
    if (notesWrap && notesList) {
      notesWrap.hidden = noteLines.length === 0;
      notesList.innerHTML = noteLines.map(line => `<li>${escapeHtml(String(line).replace(/^•\s*/, ''))}</li>`).join('');
    }

    if (laterBtn) laterBtn.textContent = vm.labels.later;
    if (modalCheckBtn) {
      modalCheckBtn.textContent = vm.labels.checkAgain;
      modalCheckBtn.disabled = !vm.canCheck;
      modalCheckBtn.hidden = vm.canInstall || vm.status === 'downloading' || vm.status === 'installing';
    }
    if (modalGithubBtn) {
      modalGithubBtn.textContent = vm.labels.github;
      modalGithubBtn.hidden = !vm.showGithubFallback;
    }
    if (modalDlBtn) {
      modalDlBtn.textContent = vm.labels.download;
      modalDlBtn.hidden = !vm.canDownload;
    }
    if (modalInstBtn) {
      modalInstBtn.textContent = vm.labels.install;
      modalInstBtn.hidden = !vm.canInstall;
    }
    if (openScreenBtn) openScreenBtn.textContent = vm.labels.details;
  }

  const renderUpdater = st => {
    if (!st) return;
    latestState = st;
    const lang = window.PoeI18n?.getLanguage?.() === 'tr' ? 'tr' : 'en';
    const vm = window.PoeUpdaterModel?.buildUpdaterView?.(st, lang);
    const tr = window.PoeI18n?.translateExact || (s => s);
    if (banner && txt) {
      const showPassive = manualCheckRequested && modal?.hidden && ['checking', 'up-to-date', 'no-release', 'error', 'dev-mode'].includes(st.status);
      const showImportant = ['available', 'downloading', 'downloaded'].includes(st.status);
      banner.hidden = !(showImportant || showPassive);
      banner.classList.toggle('is-ready', st.status === 'downloaded');
      txt.textContent = vm ? vm.heroTitle : tr(st.message || '');
      if (openScreenBtn && vm) openScreenBtn.textContent = vm.labels.details;
      if (dlBtn) dlBtn.hidden = !st.canDownload;
      if (instBtn) instBtn.hidden = !st.canInstall;
    }
    if (checkBtn) checkBtn.disabled = st.status === 'checking' || st.status === 'downloading' || st.status === 'installing';

    const autoOpenForImportant = (st.status === 'available' || st.status === 'downloaded')
      && st.latestVersion
      && String(st.latestVersion) !== dismissedVersion
      && !manualCheckRequested;
    if (autoOpenForImportant && modal?.hidden) {
      modal.hidden = false;
    }
    if (modal && !modal.hidden) renderUpdaterModal(st);
  };

  checkBtn?.addEventListener('click', async () => {
    manualCheckRequested = true;
    dismissedVersion = '';
    openModal();
    try {
      const st = await window.poeCompanion?.checkForUpdates?.();
      renderUpdater(st);
    } catch {}
  });
  modalCheckBtn?.addEventListener('click', async () => {
    dismissedVersion = '';
    try {
      const st = await window.poeCompanion?.checkForUpdates?.();
      renderUpdater(st);
    } catch {}
  });
  openScreenBtn?.addEventListener('click', openModal);
  dlBtn?.addEventListener('click', () => {
    openModal();
    window.poeCompanion?.downloadUpdate?.();
  });
  modalDlBtn?.addEventListener('click', () => window.poeCompanion?.downloadUpdate?.());
  instBtn?.addEventListener('click', () => {
    openModal();
    window.poeCompanion?.installUpdate?.();
  });
  modalInstBtn?.addEventListener('click', () => window.poeCompanion?.installUpdate?.());
  modalGithubBtn?.addEventListener('click', () => window.poeCompanion?.openExternal?.('https://github.com/alperflz/poe2-companion-updates/releases'));
  dismissBtn?.addEventListener('click', () => {
    manualCheckRequested = false;
    if (latestState?.latestVersion) dismissedVersion = String(latestState.latestVersion);
    if (banner) banner.hidden = true;
  });
  closeBtn?.addEventListener('click', closeModal);
  laterBtn?.addEventListener('click', closeModal);
  modal?.addEventListener('click', e => {
    if (e.target.id === 'updater-modal' && latestState?.status !== 'installing') closeModal();
  });
  window.poeCompanion?.onLanguageChanged?.(() => {
    renderUpdater(latestState);
  });
  document.querySelectorAll('[data-lang-pref]').forEach(btn => {
    btn.addEventListener('click', () => setTimeout(() => renderUpdater(latestState), 60));
  });
  window.poeCompanion?.onUpdaterStatus?.(renderUpdater);
  window.poeCompanion?.getUpdaterStatus?.().then(renderUpdater).catch(() => {});
})();

// Build Planner Right-Click Context Menu & Gear Editor / Stat Upgrader (v0.8.3)
const gearContextMenuEl = $('gear-context-menu');
let contextTargetSlotKey = '';
let catalogueFlatCache = null;
let catalogueStatsCache = null;
let gearEditorSlotKey = '';
let gearEditorFilterMode = 'all';
let gearEditorStatKind = 'all';
let gearEditorBaseItem = null;

function resolveItemInSlotKey(slotKey) {
  const model = resolveActiveGearModel();
  if (!slotKey) return null;
  if (slotKey.startsWith('utility:')) return model.utility[Number(slotKey.split(':')[1])] || null;
  if (slotKey.startsWith('jewel:')) return model.jewels[Number(slotKey.split(':')[1])] || null;
  return model.primaryMap[slotKey] || null;
}

function slotDisplayLabel(slotKey) {
  if (!slotKey) return 'Gear';
  if (slotKey.startsWith('utility:')) return resolveItemInSlotKey(slotKey)?.slot || 'Flask / Charm';
  if (slotKey.startsWith('jewel:')) return 'Passive Jewel';
  return PRIMARY_GEAR_SLOTS.find(s => s.key === slotKey)?.label || slotKey;
}

async function applyEditedItemToPlanner(slotKey, nextItem, statusMsg = 'Item updated ✓') {
  const result = window.PoeGearEditor.applySlotItemToModel({
    sets: currentEquipmentSets,
    gearItems: currentGearItems,
    jewels: currentJewels,
    activeEquipmentSetId,
    activeWeaponSetId,
    slotKey,
    nextItem
  });
  currentEquipmentSets = result.equipmentSets;
  currentGearItems = result.gearItems;
  currentJewels = result.jewels;
  selectedSlotKey = slotKey;
  if (nextItem) {
    const isU = String(nextItem.rarity || '').toLowerCase() === 'unique';
    const assetName = isU ? (nextItem.name || nextItem.baseType) : nextItem.baseType;
    if (assetName && window.poeCompanion?.resolveBuildIcons) {
      try {
        const res = await window.poeCompanion.resolveBuildIcons([{ name: assetName, kind: isU ? 'unique' : 'base' }]);
        if (res?.icons) Object.assign(currentIconMap, res.icons);
      } catch {}
    }
  }
  renderPlannerGear();
  scheduleAutoSave();
  if ($('planner-message')) $('planner-message').textContent = statusMsg;
}

function hideGearContextMenu() {
  if (gearContextMenuEl) gearContextMenuEl.hidden = true;
}

$('planner-pane-gear')?.addEventListener('contextmenu', e => {
  const slotEl = e.target.closest('[data-select-slot]');
  if (!slotEl || !gearContextMenuEl) return;
  e.preventDefault();
  const slotKey = slotEl.dataset.selectSlot;
  if (!slotKey) return;
  selectedSlotKey = slotKey;
  contextTargetSlotKey = slotKey;
  renderPlannerGear();

  const existing = resolveItemInSlotKey(slotKey);
  const upgBtn = gearContextMenuEl.querySelector('[data-ctx-action="upgrade-rolls"]');
  const clearBtn = gearContextMenuEl.querySelector('[data-ctx-action="clear"]');
  const ovBtn = gearContextMenuEl.querySelector('[data-ctx-action="trade-overlay"]');
  if (upgBtn) upgBtn.disabled = !existing || !(existing.explicits?.length || existing.mods?.length);
  if (clearBtn) clearBtn.disabled = !existing;
  if (ovBtn) ovBtn.disabled = !existing;

  gearContextMenuEl.hidden = false;
  const r = gearContextMenuEl.getBoundingClientRect();
  const x = Math.max(8, Math.min(e.clientX, window.innerWidth - r.width - 8));
  const y = Math.max(8, Math.min(e.clientY, window.innerHeight - r.height - 8));
  gearContextMenuEl.style.left = `${x}px`;
  gearContextMenuEl.style.top = `${y}px`;
});

document.addEventListener('click', e => {
  if (gearContextMenuEl && !gearContextMenuEl.hidden && !e.target.closest('#gear-context-menu')) {
    hideGearContextMenu();
  }
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') {
    hideGearContextMenu();
    closeGearEditorModal();
    closeWhatsNewModal();
  }
});

gearContextMenuEl?.addEventListener('click', async e => {
  const btn = e.target.closest('[data-ctx-action]');
  if (!btn || btn.disabled) return;
  const action = btn.dataset.ctxAction;
  const slotKey = contextTargetSlotKey || selectedSlotKey;
  hideGearContextMenu();
  if (!slotKey) return;

  if (action === 'edit') {
    openGearEditorModal(slotKey);
  } else if (action === 'upgrade-rolls') {
    const prev = resolveItemInSlotKey(slotKey);
    if (!prev) return;
    const upgradedExplicits = window.PoeGearEditor.scaleModifierList(prev.explicits?.length ? prev.explicits : prev.mods, 15);
    const next = window.PoeGearEditor.buildSlotItemFromEditor(prev, {
      ...prev,
      keepStats: true,
      implicits: prev.implicits || [],
      explicits: upgradedExplicits,
      augments: prev.runeNames || prev.augments || []
    }, slotKey);
    await applyEditedItemToPlanner(slotKey, next, `Upgraded stats (+15%) on "${next.name || next.baseType}" ✓`);
  } else if (action === 'paste-clipboard') {
    try {
      const parsed = await window.poeCompanion.parseBuildItem({ clipboard: true });
      const it = parsed?.item;
      if (!it) return;
      const lines = it.modSections?.flat().filter(l => !l.startsWith('{')) || it.modLines || [];
      const next = window.PoeGearEditor.buildSlotItemFromEditor(resolveItemInSlotKey(slotKey), {
        baseType: it.type || it.baseType || '',
        name: it.name || '',
        rarity: it.rarity || 'rare',
        itemClass: it.itemClass || '',
        itemLevel: it.ilvl || it.itemLevel || 0,
        quality: it.quality || 0,
        corrupted: Boolean(it.corrupted),
        keepStats: false,
        implicits: (it.modSections?.[0] && it.modSections.length > 1) ? it.modSections[0].filter(l => !l.startsWith('{')) : [],
        explicits: lines,
        augments: []
      }, slotKey);
      await applyEditedItemToPlanner(slotKey, next, `Equipped pasted "${next.name || next.baseType}" into ${slotDisplayLabel(slotKey)} ✓`);
    } catch (err) {
      if ($('planner-message')) $('planner-message').textContent = err.message || 'Clipboard does not contain a valid PoE 2 item.';
    }
  } else if (action === 'trade-overlay') {
    const it = resolveItemInSlotKey(slotKey);
    if (!it) return;
    const raw = await window.poeCompanion.itemToTrade(it);
    await openTradeItem({ raw: raw || buildFallbackRawText(it) });
  } else if (action === 'find-upgrades') {
    const cleanSlot = slotKey.startsWith('utility:')
      ? (resolveItemInSlotKey(slotKey)?.slot || 'Flask 1')
      : slotKey.startsWith('jewel:') ? 'Jewel' : slotKey;
    document.querySelector('.nav[data-page="upgrade"]')?.click();
    upgradeWorkspace?.openWithSlotContext({
      slotKey: cleanSlot,
      targetBuildName: activeProfile || activeBuildState.name || '',
      targetEquipmentSetId: activeEquipmentSetId,
      targetWeaponSetId: activeWeaponSetId
    });
  } else if (action === 'clear') {
    await applyEditedItemToPlanner(slotKey, null, `Cleared ${slotDisplayLabel(slotKey)} ✓`);
  }
});

const SLOT_QUICK_MODS = {
  weapon: ['25% increased Physical Damage', 'Adds 14 to 28 Physical Damage', '12% increased Attack Speed', '+3 to Level of all Melee Skills', '+2.5% to Critical Hit Chance', '35% increased Elemental Damage with Attacks'],
  boots: ['+30% increased Movement Speed', '+85 to maximum Life', '+35% to Fire Resistance', '+35% to Lightning Resistance', '+25% to Chaos Resistance'],
  armour: ['+110 to maximum Life', '+90 to maximum Energy Shield', '+38% to Cold Resistance', '+38% to Fire Resistance', '+25 to Spirit', '+40 to Strength'],
  accessory: ['+75 to maximum Life', '+35% to All Elemental Resistances', '+35 to Strength', '+35 to Dexterity', '+25 to Spirit', '+2 to Level of all Projectile Skills'],
  jewel: ['12% increased Attack Damage', '10% increased Maximum Energy Shield', '12% increased Critical Hit Chance', '6% increased Attack Speed']
};

function quickModPresetsForSlot(slotKey) {
  if (slotKey === 'Weapon 1' || slotKey === 'Weapon 2') return SLOT_QUICK_MODS.weapon;
  if (slotKey === 'Boots') return SLOT_QUICK_MODS.boots;
  if (slotKey.startsWith('jewel:') || slotKey === 'Jewel') return SLOT_QUICK_MODS.jewel;
  if (slotKey === 'Ring 1' || slotKey === 'Ring 2' || slotKey === 'Amulet' || slotKey === 'Belt') return SLOT_QUICK_MODS.accessory;
  return SLOT_QUICK_MODS.armour;
}

function updateGearEditorPreview() {
  const box = $('gear-ed-preview-card');
  if (!box) return;
  const draft = collectGearEditorDraft();
  const rMeta = itemRarityMeta(draft);
  const pres = IP.resolveItemPresentation(draft);
  box.innerHTML = `
    <div class="gear-ed-preview-icon ${rMeta.cls}">${slotIconHtml(gearEditorSlotKey, draft.baseType, draft.name, draft)}</div>
    <div class="gear-ed-preview-meta">
      <div class="gear-ed-preview-title ${rMeta.cls}">${escapeHtml(pres.primaryName || 'Choose BaseType or Unique')}</div>
      <small>${escapeHtml([draft.rarity?.toUpperCase(), draft.itemClass, draft.explicits.length ? `${draft.explicits.length} mods` : 'No mods'].filter(Boolean).join(' · '))}</small>
    </div>`;
}

function collectGearEditorDraft() {
  const baseType = $('gear-ed-base')?.value?.trim() || '';
  const name = $('gear-ed-name')?.value?.trim() || '';
  const rarity = $('gear-ed-rarity')?.value || 'rare';
  const itemLevel = Number($('gear-ed-ilvl')?.value || 0);
  const quality = Number($('gear-ed-quality')?.value || 0);
  const corrupted = Boolean($('gear-ed-corrupted')?.checked);
  const keepStats = Boolean($('gear-ed-keep-stats')?.checked);
  const implicits = ($('gear-ed-implicits')?.value || '').split(/\r?\n/).map(s => s.trim()).filter(Boolean);
  const explicits = ($('gear-ed-explicits')?.value || '').split(/\r?\n/).map(s => s.trim()).filter(Boolean);
  const augments = ($('gear-ed-augments')?.value || '').split(/\r?\n/).map(s => s.trim()).filter(Boolean);
  return window.PoeGearEditor.buildSlotItemFromEditor(gearEditorBaseItem, {
    baseType, name, rarity, itemLevel, quality, corrupted, keepStats, implicits, explicits, augments
  }, gearEditorSlotKey);
}

async function renderGearEditorCatalogue() {
  const listEl = $('gear-ed-catalogue-list');
  if (!listEl) return;
  if (!catalogueFlatCache && window.poeCompanion?.getCatalogueItems) {
    listEl.innerHTML = '<div class="empty"><small>Loading PoE 2 catalogue…</small></div>';
    catalogueFlatCache = await window.poeCompanion.getCatalogueItems().catch(() => []);
  }
  const q = $('gear-ed-search')?.value || '';
  const matches = window.PoeGearEditor.filterCatalogueForSlot(catalogueFlatCache || [], gearEditorSlotKey, {
    query: q,
    rarity: gearEditorFilterMode,
    limit: 55
  });
  if (!matches.length) {
    listEl.innerHTML = '<div class="empty"><small>No matching PoE 2 items for this slot. Type a custom BaseType on the right.</small></div>';
    return;
  }
  const activeBase = ($('gear-ed-base')?.value || '').trim().toLowerCase();
  const activeName = ($('gear-ed-name')?.value || '').trim().toLowerCase();
  listEl.innerHTML = matches.map((m, idx) => {
    const isSel = m.rarity === 'unique'
      ? (activeName && activeName === m.name.toLowerCase())
      : (activeBase && activeBase === m.baseType.toLowerCase());
    const stub = { slot: gearEditorSlotKey, baseType: m.baseType, name: m.name, rarity: m.rarity };
    return `<button type="button" class="gear-ed-cat-row ${m.rarity === 'unique' ? 'is-unique' : ''} ${isSel ? 'is-selected' : ''}" data-cat-idx="${idx}">
      <span class="gear-ed-cat-ico">${slotIconHtml(gearEditorSlotKey, m.baseType, m.name, stub)}</span>
      <span class="gear-ed-cat-txt">
        <strong>${escapeHtml(m.name || m.baseType)}</strong>
        <small>${escapeHtml(m.name ? m.baseType : m.slotHint)}</small>
      </span>
    </button>`;
  }).join('');
  listEl._matches = matches;

  if (window.poeCompanion?.resolveBuildIcons) {
    const toAsk = matches.slice(0, 14).filter(m => {
      const k = (m.name || m.baseType).toLowerCase();
      return k && !currentIconMap[k];
    }).map(m => ({ name: m.name || m.baseType, kind: m.rarity === 'unique' ? 'unique' : 'item' }));
    if (toAsk.length) {
      window.poeCompanion.resolveBuildIcons(toAsk).then(res => {
        if (!res?.icons) return;
        let changed = false;
        for (const [k, v] of Object.entries(res.icons)) {
          if (v && !currentIconMap[k]) { currentIconMap[k] = v; changed = true; }
        }
        if (changed && !$('gear-editor-modal')?.hidden) {
          updateGearEditorPreview();
          listEl.querySelectorAll('.gear-ed-cat-row').forEach(row => {
            const m = matches[Number(row.dataset.catIdx)];
            if (!m) return;
            const url = currentIconMap[(m.name || m.baseType).toLowerCase()];
            const img = row.querySelector('img');
            if (url && img && img.src !== url) { img.src = url; img.classList.remove('is-fallback-img'); }
          });
        }
      }).catch(() => {});
    }
  }
}

async function renderGearStatFinder() {
  const listEl = $('gear-ed-stat-results');
  if (!listEl) return;
  if (!catalogueStatsCache && window.poeCompanion?.getCatalogueStats) {
    listEl.innerHTML = '<div class="empty"><small>Loading PoE 2 stat filters…</small></div>';
    catalogueStatsCache = await window.poeCompanion.getCatalogueStats().catch(() => []);
  }
  const q = $('gear-ed-stat-search')?.value || '';
  const matches = window.PoeGearEditor.filterTradeStats(catalogueStatsCache || [], {
    query: q,
    kind: gearEditorStatKind,
    limit: 30
  });
  if (!matches.length) {
    listEl.innerHTML = '<div class="empty"><small>No PoE 2 stats match your search.</small></div>';
    return;
  }
  listEl.innerHTML = matches.map((s, idx) => {
    const valInputs = s.placeholders >= 2
      ? '<input type="number" class="sf-v1" value="15" aria-label="Min"><input type="number" class="sf-v2" value="30" aria-label="Max">'
      : s.placeholders === 1
        ? '<input type="number" class="sf-v1" value="25" aria-label="Value">'
        : '';
    const srcCls = s.kind === 'implicit' ? 'is-implicit' : s.kind === 'augment' ? 'is-augment' : '';
    return `<div class="gear-ed-stat-row" data-sf-idx="${idx}">
      <span class="gear-ed-stat-src ${srcCls}">${escapeHtml(s.sourceLabel)}</span>
      <span class="gear-ed-stat-tmpl">${escapeHtml(s.template)}</span>
      <div class="gear-ed-stat-vals">${valInputs}<button type="button" class="secondary compact-btn" data-sf-add="${idx}">+ Add</button></div>
    </div>`;
  }).join('');
  listEl._matches = matches;
}

function renderGearModsList() {
  const listEl = $('gear-ed-mods-list');
  const countEl = $('gear-ed-mods-count');
  if (!listEl) return;
  const rows = [];
  const parseLines = id => ($(id)?.value || '').split(/\r?\n/).map(s => s.trim()).filter(Boolean);
  parseLines('gear-ed-implicits').forEach((txt, i) => rows.push({ kind: 'implicit', label: 'Implicit', idx: i, txt }));
  parseLines('gear-ed-explicits').forEach((txt, i) => rows.push({ kind: 'explicit', label: 'Explicit', idx: i, txt }));
  parseLines('gear-ed-augments').forEach((txt, i) => rows.push({ kind: 'augment', label: 'Rune', idx: i, txt }));
  if (countEl) countEl.textContent = String(rows.length);
  if (!rows.length) {
    listEl.innerHTML = '<div class="empty"><small>No modifiers yet. Search PoE 2 stats above or click a quick stat chip.</small></div>';
    return;
  }
  listEl.innerHTML = rows.map(r => {
    const srcCls = r.kind === 'implicit' ? 'is-implicit' : r.kind === 'augment' ? 'is-augment' : '';
    return `<div class="gear-ed-mod-row" data-mod-kind="${r.kind}" data-mod-idx="${r.idx}">
      <span class="gear-ed-stat-src ${srcCls}">${r.label}</span>
      <input type="text" class="gear-ed-mod-input" value="${escapeHtml(r.txt)}">
      <button type="button" class="gear-ed-mod-del" title="Remove modifier" aria-label="Remove">×</button>
    </div>`;
  }).join('');
}

function closeGearEditorModal() {
  if ($('gear-editor-modal')) $('gear-editor-modal').hidden = true;
}

function openGearEditorModal(slotKey) {
  const modal = $('gear-editor-modal');
  if (!modal) return;
  gearEditorSlotKey = slotKey;
  gearEditorFilterMode = 'all';
  const item = resolveItemInSlotKey(slotKey);
  gearEditorBaseItem = item ? { ...item } : null;

  const model = resolveActiveGearModel();
  if ($('gear-ed-slot-kicker')) $('gear-ed-slot-kicker').textContent = `${slotDisplayLabel(slotKey).toUpperCase()} · ${(model.activeSet?.title || 'ACTIVE SET').toUpperCase()}`;
  if ($('gear-ed-search')) $('gear-ed-search').value = '';
  if ($('gear-ed-base')) $('gear-ed-base').value = item?.baseType || '';
  if ($('gear-ed-name')) $('gear-ed-name').value = item?.name || '';
  if ($('gear-ed-rarity')) $('gear-ed-rarity').value = String(item?.rarity || 'rare').toLowerCase();
  if ($('gear-ed-ilvl')) $('gear-ed-ilvl').value = String(item?.itemLevel || 82);
  if ($('gear-ed-quality')) $('gear-ed-quality').value = String(item?.quality ?? 20);
  if ($('gear-ed-corrupted')) $('gear-ed-corrupted').checked = Boolean(item?.flags?.corrupted);
  if ($('gear-ed-keep-stats')) $('gear-ed-keep-stats').checked = Boolean(item && (item.explicits?.length || item.mods?.length || item.implicits?.length));
  if ($('gear-ed-implicits')) $('gear-ed-implicits').value = (item?.implicits || []).join('\n');
  if ($('gear-ed-explicits')) $('gear-ed-explicits').value = (item?.explicits?.length ? item.explicits : (item?.mods || [])).join('\n');
  if ($('gear-ed-augments')) $('gear-ed-augments').value = (item?.runeNames || item?.augments || []).join('\n');
  if ($('gear-ed-status')) $('gear-ed-status').textContent = '';

  modal.querySelectorAll('[data-ed-filter]').forEach(b => b.classList.toggle('active', b.dataset.edFilter === 'all'));
  gearEditorStatKind = 'all';
  $('gear-ed-stat-kind-tabs')?.querySelectorAll('[data-stat-kind]').forEach(b => b.classList.toggle('active', b.dataset.statKind === 'all'));
  if ($('gear-ed-stat-search')) $('gear-ed-stat-search').value = '';
  const qBox = $('gear-ed-quick-mods');
  if (qBox) {
    const presets = quickModPresetsForSlot(slotKey);
    qBox.innerHTML = `<span class="gear-ed-qm-lbl">Add stat:</span>${presets.map(p => `<button type="button" class="gear-ed-qm-chip" data-add-mod="${escapeHtml(p)}">+ ${escapeHtml(p)}</button>`).join('')}`;
  }
  modal.hidden = false;
  updateGearEditorPreview();
  renderGearModsList();
  renderGearEditorCatalogue();
  renderGearStatFinder();
}

$('gear-ed-close')?.addEventListener('click', closeGearEditorModal);
$('gear-ed-cancel')?.addEventListener('click', closeGearEditorModal);
$('gear-editor-modal')?.addEventListener('click', e => {
  if (e.target.id === 'gear-editor-modal') closeGearEditorModal();
});
$('gear-ed-search')?.addEventListener('input', () => renderGearEditorCatalogue());
$('gear-ed-rarity-tabs')?.addEventListener('click', e => {
  const btn = e.target.closest('[data-ed-filter]');
  if (!btn) return;
  gearEditorFilterMode = btn.dataset.edFilter;
  $('gear-ed-rarity-tabs').querySelectorAll('[data-ed-filter]').forEach(b => b.classList.toggle('active', b === btn));
  renderGearEditorCatalogue();
});
$('gear-ed-catalogue-list')?.addEventListener('click', async e => {
  const row = e.target.closest('[data-cat-idx]');
  const matches = $('gear-ed-catalogue-list')?._matches || [];
  const chosen = row ? matches[Number(row.dataset.catIdx)] : null;
  if (!chosen) return;
  const keepStats = Boolean($('gear-ed-keep-stats')?.checked);
  if ($('gear-ed-base')) $('gear-ed-base').value = chosen.baseType;
  if ($('gear-ed-rarity')) $('gear-ed-rarity').value = chosen.rarity === 'unique' ? 'unique' : 'rare';
  if ($('gear-ed-name')) {
    $('gear-ed-name').value = chosen.rarity === 'unique'
      ? chosen.name
      : (keepStats && gearEditorBaseItem?.rarity === 'rare' ? (gearEditorBaseItem.name || '') : '');
  }
  if (!keepStats) {
    if ($('gear-ed-implicits')) $('gear-ed-implicits').value = '';
    if ($('gear-ed-explicits')) $('gear-ed-explicits').value = '';
    if ($('gear-ed-augments')) $('gear-ed-augments').value = '';
    if (chosen.rarity === 'unique' && window.poeCompanion?.resolveBuildIcons) {
      try {
        const res = await window.poeCompanion.resolveBuildIcons([{ name: chosen.name, kind: 'unique' }]);
        if (res?.icons) Object.assign(currentIconMap, res.icons);
        const uMods = res?.itemMods?.[chosen.name.toLowerCase()];
        if (Array.isArray(uMods) && uMods.length && $('gear-ed-explicits')) {
          $('gear-ed-explicits').value = uMods.join('\n');
        }
      } catch {}
    }
  }
  updateGearEditorPreview();
  renderGearModsList();
  renderGearEditorCatalogue();
});
for (const id of ['gear-ed-base', 'gear-ed-name', 'gear-ed-rarity', 'gear-ed-ilvl', 'gear-ed-quality', 'gear-ed-explicits', 'gear-ed-implicits', 'gear-ed-augments', 'gear-ed-corrupted']) {
  $(id)?.addEventListener('input', () => {
    updateGearEditorPreview();
    if (id.includes('explicits') || id.includes('implicits') || id.includes('augments')) renderGearModsList();
  });
  $(id)?.addEventListener('change', updateGearEditorPreview);
}
$('gear-ed-stat-search')?.addEventListener('input', () => renderGearStatFinder());
$('gear-ed-stat-kind-tabs')?.addEventListener('click', e => {
  const btn = e.target.closest('[data-stat-kind]');
  if (!btn) return;
  gearEditorStatKind = btn.dataset.statKind || 'all';
  $('gear-ed-stat-kind-tabs').querySelectorAll('[data-stat-kind]').forEach(b => b.classList.toggle('active', b === btn));
  renderGearStatFinder();
});
$('gear-ed-stat-results')?.addEventListener('click', e => {
  const addBtn = e.target.closest('[data-sf-add]');
  if (!addBtn) return;
  const row = addBtn.closest('[data-sf-idx]');
  const matches = $('gear-ed-stat-results')?._matches || [];
  const stat = matches[Number(addBtn.dataset.sfAdd)];
  if (!stat) return;
  const v1 = row?.querySelector('.sf-v1')?.value || '';
  const v2 = row?.querySelector('.sf-v2')?.value || '';
  const modLine = window.PoeGearEditor.instantiateStatTemplate(stat.template, v1, v2);
  const targetId = stat.kind === 'implicit' ? 'gear-ed-implicits' : stat.kind === 'augment' ? 'gear-ed-augments' : 'gear-ed-explicits';
  const ta = $(targetId);
  if (ta) {
    const cur = (ta.value || '').split(/\r?\n/).map(s => s.trim()).filter(Boolean);
    cur.push(modLine);
    ta.value = cur.join('\n');
    updateGearEditorPreview();
    renderGearModsList();
    if ($('gear-ed-status')) $('gear-ed-status').textContent = `Added "${modLine}" ✓`;
  }
});
$('gear-ed-mods-list')?.addEventListener('input', e => {
  const inp = e.target.closest('.gear-ed-mod-input');
  const row = e.target.closest('.gear-ed-mod-row');
  if (!inp || !row) return;
  const targetId = row.dataset.modKind === 'implicit' ? 'gear-ed-implicits' : row.dataset.modKind === 'augment' ? 'gear-ed-augments' : 'gear-ed-explicits';
  const ta = $(targetId);
  if (!ta) return;
  const lines = (ta.value || '').split(/\r?\n/).map(s => s.trim()).filter(Boolean);
  lines[Number(row.dataset.modIdx)] = inp.value;
  ta.value = lines.filter(Boolean).join('\n');
  updateGearEditorPreview();
});
$('gear-ed-mods-list')?.addEventListener('click', e => {
  const del = e.target.closest('.gear-ed-mod-del');
  const row = e.target.closest('.gear-ed-mod-row');
  if (!del || !row) return;
  const targetId = row.dataset.modKind === 'implicit' ? 'gear-ed-implicits' : row.dataset.modKind === 'augment' ? 'gear-ed-augments' : 'gear-ed-explicits';
  const ta = $(targetId);
  if (!ta) return;
  const lines = (ta.value || '').split(/\r?\n/).map(s => s.trim()).filter(Boolean);
  lines.splice(Number(row.dataset.modIdx), 1);
  ta.value = lines.join('\n');
  updateGearEditorPreview();
  renderGearModsList();
});
$('gear-editor-modal')?.addEventListener('click', e => {
  const scaleBtn = e.target.closest('[data-scale-mods]');
  if (scaleBtn) {
    const pct = Number(scaleBtn.dataset.scaleMods);
    const cur = ($('gear-ed-explicits')?.value || '').split(/\r?\n/).map(s => s.trim()).filter(Boolean);
    if (!cur.length) return;
    $('gear-ed-explicits').value = window.PoeGearEditor.scaleModifierList(cur, pct).join('\n');
    updateGearEditorPreview();
    renderGearModsList();
    if ($('gear-ed-status')) $('gear-ed-status').textContent = `Scaled numeric stats (${pct > 0 ? '+' : ''}${pct}%) ✓`;
    return;
  }
  const addModBtn = e.target.closest('[data-add-mod]');
  if (addModBtn && $('gear-ed-explicits')) {
    const mod = addModBtn.dataset.addMod;
    const cur = ($('gear-ed-explicits').value || '').split(/\r?\n/).map(s => s.trim()).filter(Boolean);
    cur.push(mod);
    $('gear-ed-explicits').value = cur.join('\n');
    updateGearEditorPreview();
    renderGearModsList();
  }
});
$('gear-ed-paste-btn')?.addEventListener('click', async () => {
  try {
    const parsed = await window.poeCompanion.parseBuildItem({ clipboard: true });
    const it = parsed?.item;
    if (!it) return;
    if ($('gear-ed-base')) $('gear-ed-base').value = it.type || it.baseType || '';
    if ($('gear-ed-name')) $('gear-ed-name').value = it.name || '';
    if ($('gear-ed-rarity')) $('gear-ed-rarity').value = String(it.rarity || 'rare').toLowerCase();
    if ($('gear-ed-ilvl')) $('gear-ed-ilvl').value = String(it.ilvl || it.itemLevel || 82);
    if ($('gear-ed-quality')) $('gear-ed-quality').value = String(it.quality || 0);
    if ($('gear-ed-corrupted')) $('gear-ed-corrupted').checked = Boolean(it.corrupted);
    const lines = it.modSections?.flat().filter(l => !l.startsWith('{')) || it.modLines || [];
    if ($('gear-ed-explicits')) $('gear-ed-explicits').value = lines.join('\n');
    updateGearEditorPreview();
    renderGearModsList();
    if ($('gear-ed-status')) $('gear-ed-status').textContent = `Loaded "${it.name || it.type}" from clipboard ✓`;
  } catch (err) {
    if ($('gear-ed-status')) $('gear-ed-status').textContent = err.message || 'Clipboard does not contain a PoE 2 item.';
  }
});
$('gear-ed-save')?.addEventListener('click', async () => {
  const draft = collectGearEditorDraft();
  if (!draft.baseType && !draft.name) {
    if ($('gear-ed-status')) $('gear-ed-status').textContent = 'Select or type an item BaseType first.';
    return;
  }
  await applyEditedItemToPlanner(gearEditorSlotKey, draft, `Updated ${slotDisplayLabel(gearEditorSlotKey)} → "${draft.name || draft.baseType}" ✓`);
  closeGearEditorModal();
});

// Bilingual Release Notes Modal (v0.8.10)
window.poeCompanion?.onOpenCraftingLab?.(raw => {
  if (raw) window.craftingWorkspace?.openWithExternalItem?.(raw, 'overlay');
});
const SEEN_VERSION_KEY = 'poe2-last-seen-version';
function renderWhatsNewContent() {
  const bodyEl = $('whats-new-body');
  const titleEl = $('whats-new-title');
  const badgeEl = $('whats-new-badge');
  const okBtn = $('whats-new-ok');
  if (!bodyEl || !window.PoeReleaseNotes) return;
  const lang = window.PoeI18n?.getLanguage?.() || 'en';
  const allNotes = window.PoeReleaseNotes.getAllNotesLocalized
    ? window.PoeReleaseNotes.getAllNotesLocalized(lang)
    : [window.PoeReleaseNotes.localizeNote(window.PoeReleaseNotes.getNotesForVersion(APP_RELEASE_VERSION), lang)];
  const note = allNotes.find(n => n.version === APP_RELEASE_VERSION) || allNotes[0];
  const prevNotes = allNotes.filter(n => n.version !== note.version);
  if (badgeEl) badgeEl.textContent = `v${note.version} · ${note.date}`;
  if (titleEl) titleEl.textContent = lang === 'tr' ? `Yama Notları — v${note.version}` : `What's New — v${note.version}`;
  if (okBtn) okBtn.textContent = lang === 'tr' ? 'Anladım' : 'Got it';
  const historyHeading = lang === 'tr' ? 'Önceki Güncellemeler (v0.8.1 – v0.8.4)' : 'Previous Releases (v0.8.1 – v0.8.4)';
  bodyEl.innerHTML = `
    <div class="wn-hero">
      <h4>${escapeHtml(note.title)}</h4>
      <p>${escapeHtml(note.summary)}</p>
    </div>
    <div class="wn-sections">
      ${note.sections.map(sec => `
        <div class="wn-section">
          <h5>${escapeHtml(sec.heading)}</h5>
          <ul>${sec.items.map(it => `<li>${escapeHtml(it)}</li>`).join('')}</ul>
        </div>
      `).join('')}
    </div>
    ${prevNotes.length ? `
      <div class="wn-history-block">
        <div class="wn-history-head">${escapeHtml(historyHeading)}</div>
        <div class="wn-history-list">
          ${prevNotes.map(pn => `
            <div class="wn-history-card">
              <div class="wn-history-title-row">
                <span class="wn-ver-pill">v${escapeHtml(pn.version)}</span>
                <strong>${escapeHtml(pn.title)}</strong>
                <small>${escapeHtml(pn.date)}</small>
              </div>
              <p class="wn-history-sum">${escapeHtml(pn.summary)}</p>
              <ul>${(pn.sections || []).flatMap(s => s.items || []).map(it => `<li>${escapeHtml(it)}</li>`).join('')}</ul>
            </div>
          `).join('')}
        </div>
      </div>` : ''}`;
}
function openWhatsNewModal() {
  renderWhatsNewContent();
  if ($('whats-new-modal')) $('whats-new-modal').hidden = false;
  try { localStorage.setItem(SEEN_VERSION_KEY, APP_RELEASE_VERSION); } catch {}
}
function closeWhatsNewModal() {
  if ($('whats-new-modal')) $('whats-new-modal').hidden = true;
}
$('btn-whats-new')?.addEventListener('click', openWhatsNewModal);
$('whats-new-close')?.addEventListener('click', closeWhatsNewModal);
$('whats-new-ok')?.addEventListener('click', closeWhatsNewModal);
$('whats-new-modal')?.addEventListener('click', e => {
  if (e.target.id === 'whats-new-modal') closeWhatsNewModal();
});
window.poeCompanion?.onLanguageChanged?.(() => {
  if ($('whats-new-modal') && !$('whats-new-modal').hidden) renderWhatsNewContent();
});
document.querySelectorAll('[data-lang-pref]').forEach(btn => {
  btn.addEventListener('click', () => {
    setTimeout(() => {
      if ($('whats-new-modal') && !$('whats-new-modal').hidden) renderWhatsNewContent();
    }, 60);
  });
});
(function maybeShowWhatsNewOnce() {
  try {
    if (localStorage.getItem(SEEN_VERSION_KEY) !== APP_RELEASE_VERSION) {
      setTimeout(() => openWhatsNewModal(), 650);
    }
  } catch {}
})();


