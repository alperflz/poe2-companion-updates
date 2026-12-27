'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const {
  normalizeGemQueryName,
  buildGemSlugCandidates,
  buildGemSearchUrl,
  extractSearchGemSlugs,
  parsePoe2dbGemHtml
} = require('../src/gem-tooltip');
const { formatBytes, buildUpdaterView } = require('../src/updater-model');
const { parsePoe2BuildJson } = require('../src/build-parser');

test('normalizeGemQueryName strips build level and meta parenthetical annotations', () => {
  assert.equal(normalizeGemQueryName('Cast on Shock [Lv20]'), 'Cast on Shock');
  assert.equal(normalizeGemQueryName('Cast on Shock (Ball Lightning)'), 'Cast on Shock');
  assert.equal(normalizeGemQueryName('Rapid Attacks II (Level 18)'), 'Rapid Attacks II');
  assert.equal(normalizeGemQueryName("Dialla's Desire"), "Dialla's Desire");
});

test('buildGemSlugCandidates resolves tiered supports, legacy PoE2 renames, and known gem hints', () => {
  const known = new Set(['close combat i', 'close combat ii', 'elemental armament i', 'concentrated area']);

  const ccSlugs = buildGemSlugCandidates('Close Combat', { kind: 'support', knownGemKeys: known });
  assert.equal(ccSlugs[0], 'Close_Combat_I');
  assert.ok(ccSlugs.includes('Close_Combat_II'));
  assert.ok(ccSlugs.includes('Close_Combat_III'));
  assert.ok(ccSlugs.includes('Close_Combat_Support'));

  const martialSlugs = buildGemSlugCandidates('Martial Tempo', { kind: 'support' });
  assert.ok(martialSlugs.includes('Rapid_Attacks_I'));
  assert.ok(martialSlugs.includes('Rapid_Attacks_II'));

  const inspSlugs = buildGemSlugCandidates('Inspiration', { kind: 'support' });
  assert.ok(inspSlugs.includes('Efficiency_I'));

  const tieredSlugs = buildGemSlugCandidates('Double Barrel II', { kind: 'support' });
  assert.equal(tieredSlugs[0], 'Double_Barrel_II');
  assert.ok(tieredSlugs.includes('Double_Barrel'));
  assert.ok(tieredSlugs.includes('Double_Barrel_Support'));

  assert.equal(buildGemSearchUrl('Overpower [Lv19]'), 'https://poe2db.tw/us/search?q=Overpower');
});

test('parsePoe2dbGemHtml handles GemPopup and SkillPopup while ignoring keywordPopups', () => {
  const keywordOnlyHtml = `
    <div class="newItemPopup ItemPopup keywordPopups">
      <div class="itemName"><span class="lc">Ancestral Boost</span></div>
      <div class="content"><div class="secDescrText">Keyword definition only.</div></div>
    </div>
  `;
  assert.equal(parsePoe2dbGemHtml(keywordOnlyHtml, 'Ancestral Boost', 'support'), null);

  const skillPopupHtml = `
    <div class="newItemPopup SkillPopup">
      <div class="itemHeader">
        <div class="itemName"><span class="lc">Time Freeze</span></div>
        <div class="itemName typeLine"><span class="lc">Spell, AoE, Duration</span></div>
      </div>
      <div class="content">
        <div class="property">Cooldown Time: 10.00 sec</div>
        <div class="secDescrText">Freezes nearby enemies in time.</div>
        <div class="explicitMod">Duration is 3.00 seconds</div>
      </div>
      <div class="itemboximage"><img src="https://cdn.poe2db.tw/image/art/2dart/skillicons/timefreeze.png"></div>
    </div>
  `;
  const parsed = parsePoe2dbGemHtml(skillPopupHtml, 'Time Freeze', 'skill', 'https://poe2db.tw/us/Time_Freeze');
  assert.ok(parsed);
  assert.equal(parsed.name, 'Time Freeze');
  assert.deepEqual(parsed.tags, ['Spell', 'AoE', 'Duration']);
  assert.equal(parsed.description, 'Freezes nearby enemies in time.');
  assert.equal(parsed.sections[0].stats[0], 'Duration is 3.00 seconds');
});

test('extractSearchGemSlugs ranks matching gem pages ahead of generic links', () => {
  const html = `
    <a href="/us/search?q=test">Search</a>
    <a href="/us/Modifiers">Modifiers</a>
    <a href="/us/Efficiency_I">Efficiency I Support</a>
    <a href="/us/Some_Other_Item">Other Item</a>
  `;
  const slugs = extractSearchGemSlugs(html, 'Efficiency I', 4);
  assert.equal(slugs[0], 'Efficiency_I');
  assert.ok(!slugs.includes('Modifiers'));
});

test('PoeUpdaterModel formats all updater states cleanly in EN and TR', () => {
  assert.equal(formatBytes(5 * 1024 * 1024), '5.0 MB');

  const dlTr = buildUpdaterView({
    status: 'downloading',
    version: '0.8.7',
    latestVersion: '0.8.8',
    progress: 64,
    transferred: 64 * 1024 * 1024,
    total: 100 * 1024 * 1024,
    bytesPerSecond: 4.5 * 1024 * 1024,
    canDownload: false,
    canInstall: false
  }, 'tr');
  assert.equal(dlTr.curVer, 'v0.8.7');
  assert.equal(dlTr.targetVer, 'v0.8.8');
  assert.equal(dlTr.pct, 64);
  assert.equal(dlTr.showProgress, true);
  assert.equal(dlTr.stepStates.check, 'done');
  assert.equal(dlTr.stepStates.download, 'active');
  assert.ok(dlTr.bytesSummary.includes('64.0 MB / 100.0 MB'));
  assert.ok(dlTr.bytesSummary.includes('4.5 MB/s'));

  const readyEn = buildUpdaterView({
    status: 'downloaded',
    version: '0.8.7',
    latestVersion: '0.8.8',
    progress: 100,
    canInstall: true,
    releaseNotes: ['Fixed gem tooltips', 'Added in-place silent updater']
  }, 'en');
  assert.equal(readyEn.canInstall, true);
  assert.equal(readyEn.stepStates.download, 'done');
  assert.equal(readyEn.stepStates.install, 'active');
  assert.equal(readyEn.notes.length, 2);
});

test('package.json enforces one-click silent NSIS updates and standalone Obsidian updater exists', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8'));
  assert.equal(pkg.build.win.requestedExecutionLevel, 'asInvoker');
  assert.equal(pkg.build.nsis.oneClick, true);
  assert.equal(pkg.build.nsis.perMachine, false);
  assert.equal(pkg.build.nsis.deleteAppDataOnUninstall, false);

  const ps1Path = path.join(__dirname, '..', 'src', 'standalone-updater.ps1');
  assert.equal(fs.existsSync(ps1Path), true);
  const ps1 = fs.readFileSync(ps1Path, 'utf8');
  assert.ok(ps1.includes('PresentationFramework'));
  assert.ok(ps1.includes('/S --updated /D=$cleanDir'));
  assert.ok(!ps1.includes('/D=`"$cleanDir`"'), 'NSIS /D= argument must NEVER wrap path in quotes');

  const mainSrc = fs.readFileSync(path.join(__dirname, '..', 'src', 'main.js'), 'utf8');
  assert.ok(mainSrc.includes('wscript.exe') && mainSrc.includes('0xEF, 0xBB, 0xBF'), 'Windows updater must launch via WScript with UTF-8 BOM');

  const rendererSrc = fs.readFileSync(path.join(__dirname, '..', 'src', 'renderer.js'), 'utf8');
  const declIdx = rendererSrc.indexOf('const APP_RELEASE_VERSION');
  const initIdx = rendererSrc.indexOf('function initUpdaterUi()');
  assert.ok(declIdx >= 0 && initIdx > declIdx, 'APP_RELEASE_VERSION must be declared before initUpdaterUi()');
  assert.ok(rendererSrc.includes(`'${pkg.version}'`), 'APP_RELEASE_VERSION must match package.json version');
});

test('Shadow Daggers .build internal gem IDs resolve cleanly to Conquerors names and preserve tiers', () => {
  const sampleBuild = parsePoe2BuildJson({
    name: 'Shadow Test',
    ascendancy: 'Shadow1',
    skills: [
      {
        id: 'Metadata/Items/Gems/SkillGemViperStrike',
        support_skills: [
          { id: 'Metadata/Items/Gems/SupportGemComorbidity' },
          { id: 'Metadata/Items/Gem/SupportGemTacatisIre' }
        ]
      },
      {
        id: 'Metadata/Items/Gems/SkillGemEclipse',
        level_interval: [52, 100],
        support_skills: [
          { id: 'Metadata/Items/Gems/SupportGemInspirationTwo' },
          { id: 'Metadata/Items/Gems/SupportGemArcaneTempoTwo' }
        ]
      },
      {
        id: 'Metadata/Items/Gems/SkillGemRemnantsOfKalguur',
        support_skills: [
          { id: 'Metadata/Items/Gems/SupportGemAdditionalRemnantTwo' },
          { id: 'Metadata/Items/Gem/SupportGemDissipateTwo' },
          { id: 'Metadata/Items/Gem/SupportGemInterludeTwo' },
          { id: 'Metadata/Items/Gem/SupportGemKhatalsRejuvenation' }
        ]
      },
      {
        id: 'Metadata/Items/Gem/SkillGemHeraldOfBlood',
        support_skills: [
          { id: 'Metadata/Items/Gems/SupportGemSoulThief' }
        ]
      },
      {
        id: 'Metadata/Items/Gems/SkillGemBatwingBrume',
        support_skills: [
          { id: 'Metadata/Items/Gems/SupportGemChaosInfusion' }
        ]
      },
      {
        id: 'Metadata/Items/Gems/SkillGemBladeVortex',
        support_skills: [
          { id: 'Metadata/Items/Gem/SupportGemUulNetolsEmbrace' }
        ]
      },
      {
        id: 'Metadata/Items/Gems/SkillGemEtherealKnives',
        support_skills: [
          { id: 'Metadata/Items/Gems/SupportGemDecelerationTwo' }
        ]
      },
      {
        id: 'Metadata/Items/Gems/SkillGemBlasphemy',
        support_skills: [
          { id: 'Metadata/Items/Gems/SupportGemOverpowerTwo' }
        ]
      }
    ]
  });

  assert.ok(sampleBuild.skills.includes("Escalating Poison"));
  assert.ok(sampleBuild.skills.includes("Tacati's Ire"));
  assert.ok(sampleBuild.skills.includes("Efficiency II"));
  assert.ok(sampleBuild.skills.includes("Rapid Casting II"));
  assert.ok(sampleBuild.skills.includes("Abundant Remnants II"));
  assert.ok(sampleBuild.skills.includes("Harmonic Remnants II"));
  assert.ok(sampleBuild.skills.includes("Remnant Resonance"));
  assert.ok(sampleBuild.skills.includes("Khatal's Rejuvenation"));
  assert.ok(sampleBuild.skills.includes("Mana Leech"));
  assert.ok(sampleBuild.skills.includes("Chaos Attunement"));
  assert.ok(sampleBuild.skills.includes("Uul-Netol's Embrace"));
  assert.ok(sampleBuild.skills.includes("Heavy Projectiles II"));
  assert.ok(sampleBuild.skills.includes("Stun II"));

  const inspII = buildGemSlugCandidates('Inspiration II', { kind: 'support' });
  assert.ok(inspII.includes('Efficiency_II'));
  assert.ok(inspII.indexOf('Efficiency_II') < inspII.indexOf('Efficiency_I'));
  const atkII = buildGemSlugCandidates('Arcane Tempo II', { kind: 'support' });
  assert.ok(atkII.includes('Rapid_Casting_II'));
  assert.ok(atkII.indexOf('Rapid_Casting_II') < atkII.indexOf('Rapid_Casting_I'));
});
