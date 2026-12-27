'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  decodeHtmlEntities,
  buildGemSlugCandidates,
  parsePoe2dbGemHtml
} = require('../src/gem-tooltip');

test('buildGemSlugCandidates generates clean PoE2DB slugs including apostrophe and tier fallbacks', () => {
  assert.deepEqual(buildGemSlugCandidates("Atalui's Bloodletting"), [
    'Ataluis_Bloodletting',
    "Atalui's_Bloodletting",
    'Ataluis_Bloodletting_Support'
  ]);
  const prolonged = buildGemSlugCandidates('Prolonged Duration II');
  assert.equal(prolonged[0], 'Prolonged_Duration_II');
  assert.ok(prolonged.includes('Prolonged_Duration'));
});

test('parsePoe2dbGemHtml parses multi-section active skill and excludes internal secondary collapse flags', () => {
  const html = `
    <div class="newItemPopup GemPopup item-popup--poe2">
      <div class="itemHeader doubleLine">
        <img class="gemSkill" src="https://cdn.poe2db.tw/image/art/2dart/skillicons/4k/duelistsandvortex.webp"/>
        <div class="itemName"><span class="lc">Sandblast</span></div>
        <div class="itemName typeLine"><span class="lc"><span class="GemTags"><span>Attack</span></span></span></div>
      </div>
      <div class="content">
        <div class="Stats">
          <div class="property"><span class="GemTags"><span>Sword</span></span>, <span class="GemTags"><span>Melee</span></span></div>
          <div class="property">Tier: <span class="colourDefault">13</span></div>
          <div class="property">Level: <span class="colourDefault">(13<span class="ndash">—</span>20)</span></div>
          <div class="property">Cost: <span class="colourDefault">(33<span class="ndash">—</span>60) Mana</span></div>
          <div class="requirements">Requires: <span class="colourDefault">Level (52<span class="ndash">—</span>90)</span></div>
          <div class="requirements">Requires: <span class="colourDefault"><a>One Hand Swords</a>, <a>Two Hand Swords</a></span></div>
          <div class="separator"></div>
          <div class="secDescrText">Build Glory by Hitting enemies with Attacks.</div>
        </div>
        <div class="hybridHeader gemTabs"><div class="TextGem TitleBar"><span class="ItemType align-middle">Base</span></div></div>
        <div class="Stats">
          <div class="explicitMod">Requires <span class="mod-value">100</span> Glory to use</div>
          <div class="explicitMod"><span class="secondary collapse">base deal no damage [1]</span></div>
        </div>
        <div class="hybridHeader gemTabs"><div class="TextGem TitleBar"><span class="ItemType align-middle">Sand Disk</span></div></div>
        <div class="Stats">
          <div class="hybridProperty">Attack Damage: <span class="colourDefault">(23<span class="ndash">—</span>36)%</span></div>
          <div class="explicitMod">Sends out +<span class="mod-value">1</span> Sand Disks</div>
          <div class="explicitMod"><span class="secondary collapse">is area damage [1]</span></div>
          <div class="qualityMod"><span class="mod-value">+(0<span class="ndash">—</span>3)</span> seconds to Disk Duration</div>
          <div class="secondaryQualityMod">Alternate quality ignored</div>
        </div>
        <div class="separator"></div>
        <div class="default fst-italic">Skills can be managed in the Skills Panel.</div>
      </div>
      <div class="itemboximage">
        <img class="gemSkill" src="https://cdn.poe2db.tw/image/art/2dart/skillicons/4k/duelistsandvortex.webp"/>
      </div>
    </div>`;

  const parsed = parsePoe2dbGemHtml(html, 'Sandblast', 'skill', 'https://poe2db.tw/us/Sandblast');
  assert.ok(parsed);
  assert.equal(parsed.name, 'Sandblast');
  assert.equal(parsed.kind, 'skill');
  assert.deepEqual(parsed.tags, ['Attack', 'Sword', 'Melee']);
  assert.deepEqual(parsed.properties, ['Tier: 13', 'Level: (13–20)', 'Cost: (33–60) Mana']);
  assert.equal(parsed.requirements.length, 2);
  assert.equal(parsed.description, 'Build Glory by Hitting enemies with Attacks.');
  assert.equal(parsed.sections.length, 2);
  assert.deepEqual(parsed.sections[0].stats, ['Requires 100 Glory to use']);
  assert.equal(parsed.sections[1].heading, 'Sand Disk');
  assert.deepEqual(parsed.sections[1].properties, ['Attack Damage: (23–36)%']);
  assert.deepEqual(parsed.sections[1].stats, ['Sends out +1 Sand Disks']);
  assert.deepEqual(parsed.quality, ['+(0–3) seconds to Disk Duration']);
});

test('parsePoe2dbGemHtml parses support gem and spirit reservation gem metadata accurately', () => {
  const supportHtml = `
    <div class="newItemPopup GemPopup item-popup--poe2">
      <div class="itemHeader doubleLine">
        <div class="itemName"><span class="lc">Prolonged Duration II</span></div>
        <div class="itemName typeLine"><span class="lc"><span class="GemTags"><span>Support</span></span></span></div>
      </div>
      <div class="content">
        <div class="Stats">
          <div class="property"><span class="GemTags"><span>Duration</span></span></div>
          <div class="property">Tier: <span class="colourDefault">3 (Item Level 33)</span></div>
          <div class="property"><span>Category</span>: <span class="colourDefault">Prolonged Duration</span></div>
          <div class="property">Cost Multiplier: <span class="colourDefault">120%</span></div>
          <div class="requirements">Support Requirements: <span class="colourDefault">+5 Str</span></div>
          <div class="secDescrText">Supports any Skill with a duration, making that duration longer.</div>
          <div class="explicitMod">Supported Skills have <span class="mod-value">35</span>% more Skill Effect Duration</div>
        </div>
        <div class="default fst-italic">Place into a Skill&#39;s Support Gem socket.</div>
      </div>
      <div class="itemboximage">
        <img src="https://cdn.poe2db.tw/image/Art/2DItems/Gems/New/NewSupport/MoreDurationSupportGem.webp"/>
        <img class="supportIcon" src="https://cdn.poe2db.tw/image/art/2dart/skillicons/support/4k/moredurationsupport.webp"/>
      </div>
    </div>`;

  const support = parsePoe2dbGemHtml(supportHtml, 'Prolonged Duration II', 'support');
  assert.ok(support);
  assert.equal(support.kind, 'support');
  assert.match(support.icon, /moredurationsupport\.webp/);
  assert.deepEqual(support.tags, ['Support', 'Duration']);
  assert.ok(support.properties.includes('Cost Multiplier: 120%'));
  assert.deepEqual(support.sections[0].stats, ['Supported Skills have 35% more Skill Effect Duration']);
  assert.equal(decodeHtmlEntities('Atalui&#39;s &amp; Blood'), "Atalui's & Blood");
});
