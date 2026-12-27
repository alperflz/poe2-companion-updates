const test = require('node:test');
const assert = require('node:assert/strict');
const I18n = require('../src/i18n');

test('OS locale auto-detection chooses Turkish for tr* Windows locales and English otherwise', () => {
  assert.equal(I18n.resolveLocaleToLang('tr-TR'), 'tr');
  assert.equal(I18n.resolveLocaleToLang('tr'), 'tr');
  assert.equal(I18n.resolveLocaleToLang('TR_TR'), 'tr');
  assert.equal(I18n.resolveLocaleToLang('en-US'), 'en');
  assert.equal(I18n.resolveLocaleToLang('en-GB'), 'en');
  assert.equal(I18n.resolveLocaleToLang('de-DE'), 'en');
  assert.equal(I18n.resolveLocaleToLang(''), 'en');
});

test('EN <-> TR static and dynamic translation helpers map UI strings while preserving technical PoE2 metrics', () => {
  assert.equal(I18n.translateExact('Map Analyzer'), 'Harita Analizi');
  assert.equal(I18n.translateExact('Loot Filter Studio'), 'Loot Filter');
  assert.equal(I18n.translateExact('High-Risk High-Reward'), 'Riskli Ama Kazançlı');
  assert.equal(I18n.translateExact('Analyzed in 1.2 ms'), "1.2 ms'de analiz edildi");
  assert.equal(I18n.translateExact('3 Prefix / 3 Suffix · 0 Unknown'), '3 Prefix / 3 Suffix · 0 Bilinmeyen');
  assert.equal(I18n.translateExact('Waystone Comparison (3)'), 'Karşılaştırma (3)');
  assert.equal(I18n.translateExact('Monster Rarity'), 'Canavar Nadirliği');
  assert.equal(I18n.translateExact('Ideal for rebuilding Waystone pool rather than heavy Tablet currency investment.'), 'Yüksek maliyetli Tablet basmak yerine Waystone stokunu korumak için ideal.');
  assert.equal(I18n.translateExact('Update v0.8.2 available'), 'Yeni sürüm v0.8.2 mevcut!');
  assert.equal(I18n.translateExact('Downloading update… 45%'), 'Güncelleme indiriliyor… %45');

  // Unmapped PoE2 raw mod string must stay completely untouched
  const rawMod = 'Monsters deal 17% of Damage as Extra Cold';
  assert.equal(I18n.translateExact(rawMod), rawMod);

  I18n.setLanguage('tr', 'tr');
  assert.equal(I18n.t('Build Compatibility'), 'Build Uyumluluğu');
  I18n.setLanguage('en', 'en');
  assert.equal(I18n.t('Build Compatibility'), 'Build Compatibility');
});
