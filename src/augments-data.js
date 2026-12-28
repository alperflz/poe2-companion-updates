(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PoeAugmentsData = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const AUGMENTS_BY_NAME = {
  "desert rune": {
    "name": "Desert Rune",
    "kind": "rune",
    "mods": [
      "Martial Weapon: Adds 7 to 11 Fire Damage",
      "Wand or Staff: Gain 14% of Damage as Extra Fire Damage",
      "Armour: +14% to Fire Resistance"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Runes/FireRune.webp"
  },
  "glacial rune": {
    "name": "Glacial Rune",
    "kind": "rune",
    "mods": [
      "Martial Weapon: Adds 6 to 10 Cold Damage",
      "Wand or Staff: Gain 14% of Damage as Extra Cold Damage",
      "Armour: +14% to Cold Resistance"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Runes/ColdRune.webp"
  },
  "storm rune": {
    "name": "Storm Rune",
    "kind": "rune",
    "mods": [
      "Martial Weapon: Adds 1 to 20 Lightning Damage",
      "Wand or Staff: Gain 14% of Damage as Extra Lightning Damage",
      "Armour: +14% to Lightning Resistance"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Runes/LightningRune.webp"
  },
  "iron rune": {
    "name": "Iron Rune",
    "kind": "rune",
    "mods": [
      "Martial Weapon: 16% increased Physical Damage",
      "Wand or Staff: 40% increased Spell Damage",
      "Armour: 16% increased Armour, Evasion and Energy Shield"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Runes/EnhanceRune.webp"
  },
  "body rune": {
    "name": "Body Rune",
    "kind": "rune",
    "mods": [
      "Martial Weapon: Leeches 6% of Physical Damage as Life",
      "Wand or Staff: +45 to maximum Energy Shield",
      "Armour: +60 to maximum Life"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Runes/LifeRune.webp"
  },
  "mind rune": {
    "name": "Mind Rune",
    "kind": "rune",
    "mods": [
      "Martial Weapon: Leeches 6% of Physical Damage as Mana",
      "Wand or Staff: +60 to maximum Mana",
      "Armour: +30 to maximum Mana"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Runes/ManaRune.webp"
  },
  "rebirth rune": {
    "name": "Rebirth Rune",
    "kind": "rune",
    "mods": [
      "Martial Weapon: Gain 25 Life per enemy killed",
      "Wand or Staff: 8% increased Energy Shield Recharge Rate",
      "Armour: Regenerate 0.4% of maximum Life per second"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Runes/LifeRecoveryRune.webp"
  },
  "inspiration rune": {
    "name": "Inspiration Rune",
    "kind": "rune",
    "mods": [
      "Martial Weapon: Gain 20 Mana per enemy killed",
      "Wand or Staff: 25% increased Mana Regeneration Rate",
      "Armour: 15% increased Mana Regeneration Rate"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Runes/ManaRecoveryRune.webp"
  },
  "stone rune": {
    "name": "Stone Rune",
    "kind": "rune",
    "mods": [
      "Martial Weapon: Causes 30% increased Stun Buildup",
      "Wand or Staff: Add 12% of maximum Energy Shield to your Stun Threshold",
      "Armour: +80 to Stun and Ailment Threshold"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Runes/StunRune.webp"
  },
  "vision rune": {
    "name": "Vision Rune",
    "kind": "rune",
    "mods": [
      "Martial Weapon: +90 to Accuracy Rating",
      "Wand or Staff: 20% increased Critical Hit Chance for Spells",
      "Armour: 12% increased Life and Mana Recovery from Flasks"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Runes/AccuracyRune.webp"
  },
  "lesser desert rune": {
    "name": "Lesser Desert Rune",
    "kind": "rune",
    "mods": [
      "Martial Weapon: Adds 4 to 6 Fire Damage",
      "Wand or Staff: Gain 12% of Damage as Extra Fire Damage",
      "Armour: +10% to Fire Resistance"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Runes/FireRuneTier1.webp"
  },
  "lesser glacial rune": {
    "name": "Lesser Glacial Rune",
    "kind": "rune",
    "mods": [
      "Martial Weapon: Adds 3 to 5 Cold Damage",
      "Wand or Staff: Gain 12% of Damage as Extra Cold Damage",
      "Armour: +10% to Cold Resistance"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Runes/ColdRuneTier1.webp"
  },
  "lesser storm rune": {
    "name": "Lesser Storm Rune",
    "kind": "rune",
    "mods": [
      "Martial Weapon: Adds 1 to 10 Lightning Damage",
      "Wand or Staff: Gain 12% of Damage as Extra Lightning Damage",
      "Armour: +10% to Lightning Resistance"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Runes/LightningRuneTier1.webp"
  },
  "lesser iron rune": {
    "name": "Lesser Iron Rune",
    "kind": "rune",
    "mods": [
      "Martial Weapon: 14% increased Physical Damage",
      "Wand or Staff: 25% increased Spell Damage",
      "Armour: 14% increased Armour, Evasion and Energy Shield"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Runes/EnhanceRuneTier1.webp"
  },
  "lesser body rune": {
    "name": "Lesser Body Rune",
    "kind": "rune",
    "mods": [
      "Martial Weapon: Leeches 5% of Physical Damage as Life",
      "Wand or Staff: +30 to maximum Energy Shield",
      "Armour: +30 to maximum Life"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Runes/LifeRuneTier1.webp"
  },
  "lesser mind rune": {
    "name": "Lesser Mind Rune",
    "kind": "rune",
    "mods": [
      "Martial Weapon: Leeches 5% of Physical Damage as Mana",
      "Wand or Staff: +45 to maximum Mana",
      "Armour: +20 to maximum Mana"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Runes/ManaRuneTier1.webp"
  },
  "lesser rebirth rune": {
    "name": "Lesser Rebirth Rune",
    "kind": "rune",
    "mods": [
      "Martial Weapon: Gain 15 Life per enemy killed",
      "Wand or Staff: 6% increased Energy Shield Recharge Rate",
      "Armour: Regenerate 0.35% of maximum Life per second"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Runes/LifeRecoveryRuneTier1.webp"
  },
  "lesser inspiration rune": {
    "name": "Lesser Inspiration Rune",
    "kind": "rune",
    "mods": [
      "Martial Weapon: Gain 10 Mana per enemy killed",
      "Wand or Staff: 20% increased Mana Regeneration Rate",
      "Armour: 12% increased Mana Regeneration Rate"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Runes/ManaRecoveryRuneTier1.webp"
  },
  "lesser stone rune": {
    "name": "Lesser Stone Rune",
    "kind": "rune",
    "mods": [
      "Martial Weapon: Causes 20% increased Stun Buildup",
      "Wand or Staff: Add 10% of maximum Energy Shield to your Stun Threshold",
      "Armour: +50 to Stun and Ailment Threshold"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Runes/StunRuneTier1.webp"
  },
  "lesser vision rune": {
    "name": "Lesser Vision Rune",
    "kind": "rune",
    "mods": [
      "Martial Weapon: +60 to Accuracy Rating",
      "Wand or Staff: 16% increased Critical Hit Chance for Spells",
      "Armour: 8% increased Life and Mana Recovery from Flasks"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Runes/AccuracyRuneTier1.webp"
  },
  "greater desert rune": {
    "name": "Greater Desert Rune",
    "kind": "rune",
    "mods": [
      "Martial Weapon: Adds 13 to 16 Fire Damage",
      "Wand or Staff: Gain 16% of Damage as Extra Fire Damage",
      "Armour: +18% to Fire Resistance"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Runes/FireRuneTier2.webp"
  },
  "greater glacial rune": {
    "name": "Greater Glacial Rune",
    "kind": "rune",
    "mods": [
      "Martial Weapon: Adds 9 to 15 Cold Damage",
      "Wand or Staff: Gain 16% of Damage as Extra Cold Damage",
      "Armour: +18% to Cold Resistance"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Runes/ColdRuneTier2.webp"
  },
  "greater storm rune": {
    "name": "Greater Storm Rune",
    "kind": "rune",
    "mods": [
      "Martial Weapon: Adds 1 to 30 Lightning Damage",
      "Wand or Staff: Gain 16% of Damage as Extra Lightning Damage",
      "Armour: +18% to Lightning Resistance"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Runes/LightningRuneTier2.webp"
  },
  "greater iron rune": {
    "name": "Greater Iron Rune",
    "kind": "rune",
    "mods": [
      "Martial Weapon: 18% increased Physical Damage",
      "Wand or Staff: 50% increased Spell Damage",
      "Armour: 18% increased Armour, Evasion and Energy Shield"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Runes/EnhanceRuneTier2.webp"
  },
  "greater body rune": {
    "name": "Greater Body Rune",
    "kind": "rune",
    "mods": [
      "Martial Weapon: Leeches 7% of Physical Damage as Life",
      "Wand or Staff: +60 to maximum Energy Shield",
      "Armour: +75 to maximum Life"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Runes/LifeRuneTier2.webp"
  },
  "greater mind rune": {
    "name": "Greater Mind Rune",
    "kind": "rune",
    "mods": [
      "Martial Weapon: Leeches 7% of Physical Damage as Mana",
      "Wand or Staff: +75 to maximum Mana",
      "Armour: +40 to maximum Mana"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Runes/ManaRuneTier2.webp"
  },
  "greater rebirth rune": {
    "name": "Greater Rebirth Rune",
    "kind": "rune",
    "mods": [
      "Martial Weapon: Gain 35 Life per enemy killed",
      "Wand or Staff: 10% increased Energy Shield Recharge Rate",
      "Armour: Regenerate 0.45% of maximum Life per second"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Runes/LifeRecoveryRuneTier2.webp"
  },
  "greater inspiration rune": {
    "name": "Greater Inspiration Rune",
    "kind": "rune",
    "mods": [
      "Martial Weapon: Gain 30 Mana per enemy killed",
      "Wand or Staff: 30% increased Mana Regeneration Rate",
      "Armour: 18% increased Mana Regeneration Rate"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Runes/ManaRecoveryRuneTier2.webp"
  },
  "greater stone rune": {
    "name": "Greater Stone Rune",
    "kind": "rune",
    "mods": [
      "Martial Weapon: Causes 40% increased Stun Buildup",
      "Wand or Staff: Add 14% of maximum Energy Shield to your Stun Threshold",
      "Armour: +110 to Stun and Ailment Threshold"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Runes/StunRuneTier2.webp"
  },
  "greater vision rune": {
    "name": "Greater Vision Rune",
    "kind": "rune",
    "mods": [
      "Martial Weapon: +120 to Accuracy Rating",
      "Wand or Staff: 24% increased Critical Hit Chance for Spells",
      "Armour: 16% increased Life and Mana Recovery from Flasks"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Runes/AccuracyRuneTier2.webp"
  },
  "perfect desert rune": {
    "name": "Perfect Desert Rune",
    "kind": "rune",
    "mods": [
      "Martial Weapon: Adds 17 to 20 Fire Damage",
      "Wand or Staff: Gain 18% of Damage as Extra Fire Damage",
      "Armour: +22% to Fire Resistance"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Runes/PerfectRuneFire.webp"
  },
  "perfect glacial rune": {
    "name": "Perfect Glacial Rune",
    "kind": "rune",
    "mods": [
      "Martial Weapon: Adds 16 to 20 Cold Damage",
      "Wand or Staff: Gain 18% of Damage as Extra Cold Damage",
      "Armour: +22% to Cold Resistance"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Runes/PerfectRuneCold.webp"
  },
  "perfect storm rune": {
    "name": "Perfect Storm Rune",
    "kind": "rune",
    "mods": [
      "Martial Weapon: Adds 1 to 40 Lightning Damage",
      "Wand or Staff: Gain 18% of Damage as Extra Lightning Damage",
      "Armour: +22% to Lightning Resistance"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Runes/PerfectRuneLightning.webp"
  },
  "perfect iron rune": {
    "name": "Perfect Iron Rune",
    "kind": "rune",
    "mods": [
      "Martial Weapon: 20% increased Physical Damage",
      "Wand or Staff: 60% increased Spell Damage",
      "Armour: 20% increased Armour, Evasion and Energy Shield"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Runes/PerfectRuneEnhance.webp"
  },
  "perfect body rune": {
    "name": "Perfect Body Rune",
    "kind": "rune",
    "mods": [
      "Martial Weapon: Leeches 8% of Physical Damage as Life",
      "Wand or Staff: +75 to maximum Energy Shield",
      "Armour: +90 to maximum Life"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Runes/PerfectRuneLife.webp"
  },
  "perfect mind rune": {
    "name": "Perfect Mind Rune",
    "kind": "rune",
    "mods": [
      "Martial Weapon: Leeches 8% of Physical Damage as Mana",
      "Wand or Staff: +90 to maximum Mana",
      "Armour: +50 to maximum Mana"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Runes/PerfectRuneMana.webp"
  },
  "perfect rebirth rune": {
    "name": "Perfect Rebirth Rune",
    "kind": "rune",
    "mods": [
      "Martial Weapon: Gain 45 Life per enemy killed",
      "Wand or Staff: 12% increased Energy Shield Recharge Rate",
      "Armour: Regenerate 0.5% of maximum Life per second"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Runes/PerfectRuneLifeRecovery.webp"
  },
  "perfect inspiration rune": {
    "name": "Perfect Inspiration Rune",
    "kind": "rune",
    "mods": [
      "Martial Weapon: Gain 40 Mana per enemy killed",
      "Wand or Staff: 35% increased Mana Regeneration Rate",
      "Armour: 21% increased Mana Regeneration Rate"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Runes/PerfectRuneManaRecovery.webp"
  },
  "perfect stone rune": {
    "name": "Perfect Stone Rune",
    "kind": "rune",
    "mods": [
      "Martial Weapon: Causes 50% increased Stun Buildup",
      "Wand or Staff: Add 16% of maximum Energy Shield to your Stun Threshold",
      "Armour: +140 to Stun and Ailment Threshold"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Runes/PerfectRuneStun.webp"
  },
  "perfect vision rune": {
    "name": "Perfect Vision Rune",
    "kind": "rune",
    "mods": [
      "Martial Weapon: +150 to Accuracy Rating",
      "Wand or Staff: 28% increased Critical Hit Chance for Spells",
      "Armour: 20% increased Life and Mana Recovery from Flasks"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Runes/PerfectRuneAccuracy.webp"
  },
  "lesser robust rune": {
    "name": "Lesser Robust Rune",
    "kind": "rune",
    "mods": [
      "All Equipment: +6 to Strength"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Runes/StrengthRuneTier1.webp"
  },
  "robust rune": {
    "name": "Robust Rune",
    "kind": "rune",
    "mods": [
      "All Equipment: +9 to Strength"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Runes/StrengthRune.webp"
  },
  "greater robust rune": {
    "name": "Greater Robust Rune",
    "kind": "rune",
    "mods": [
      "All Equipment: +12 to Strength"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Runes/StrengthRuneTier3.webp"
  },
  "perfect robust rune": {
    "name": "Perfect Robust Rune",
    "kind": "rune",
    "mods": [
      "All Equipment: +15 to Strength"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Runes/PerfectRuneStrength.webp"
  },
  "lesser adept rune": {
    "name": "Lesser Adept Rune",
    "kind": "rune",
    "mods": [
      "All Equipment: +6 to Dexterity"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Runes/DexRuneTier1.webp"
  },
  "adept rune": {
    "name": "Adept Rune",
    "kind": "rune",
    "mods": [
      "All Equipment: +9 to Dexterity"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Runes/DexRune.webp"
  },
  "greater adept rune": {
    "name": "Greater Adept Rune",
    "kind": "rune",
    "mods": [
      "All Equipment: +12 to Dexterity"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Runes/DexRuneTier3.webp"
  },
  "perfect adept rune": {
    "name": "Perfect Adept Rune",
    "kind": "rune",
    "mods": [
      "All Equipment: +15 to Dexterity"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Runes/PerfectRuneDexterity.webp"
  },
  "lesser resolve rune": {
    "name": "Lesser Resolve Rune",
    "kind": "rune",
    "mods": [
      "All Equipment: +6 to Intelligence"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Runes/IntRuneTier1.webp"
  },
  "resolve rune": {
    "name": "Resolve Rune",
    "kind": "rune",
    "mods": [
      "All Equipment: +9 to Intelligence"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Runes/IntRune.webp"
  },
  "greater resolve rune": {
    "name": "Greater Resolve Rune",
    "kind": "rune",
    "mods": [
      "All Equipment: +12 to Intelligence"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Runes/IntRuneTier3.webp"
  },
  "perfect resolve rune": {
    "name": "Perfect Resolve Rune",
    "kind": "rune",
    "mods": [
      "All Equipment: +15 to Intelligence"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Runes/PerfectRuneIntelligence.webp"
  },
  "lesser tempered rune": {
    "name": "Lesser Tempered Rune",
    "kind": "rune",
    "mods": [
      "Martial Weapon: Adds 3 to 4 Physical Damage",
      "Armour: 6 to 9 Physical Thorns damage"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Runes/PhyDmgRuneTier1.webp"
  },
  "tempered rune": {
    "name": "Tempered Rune",
    "kind": "rune",
    "mods": [
      "Martial Weapon: Adds 6 to 9 Physical Damage",
      "Armour: 14 to 21 Physical Thorns damage"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Runes/PhyDmgRune.webp"
  },
  "greater tempered rune": {
    "name": "Greater Tempered Rune",
    "kind": "rune",
    "mods": [
      "Martial Weapon: Adds 9 to 12 Physical Damage",
      "Armour: 31 to 52 Physical Thorns damage"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Runes/PhyDmgRuneTier3.webp"
  },
  "greater rune of leadership": {
    "name": "Greater Rune of Leadership",
    "kind": "rune",
    "mods": [
      "Martial Weapon: Minions Gain 10% of their Physical Damage as Extra Lightning Damage",
      "Armour: Minions take 10% of Physical Damage as Lightning Damage"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Runes/LightningRuneSpecial1.webp"
  },
  "greater rune of tithing": {
    "name": "Greater Rune of Tithing",
    "kind": "rune",
    "mods": [
      "Martial Weapon: Meta Skills gain 10% increased Energy",
      "Armour: 1 to 100 Lightning Thorns damage"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Runes/LightningRuneSpecial2.webp"
  },
  "greater rune of alacrity": {
    "name": "Greater Rune of Alacrity",
    "kind": "rune",
    "mods": [
      "Martial Weapon: 8% increased Skill Speed",
      "Armour: Debuffs on you expire 8% faster"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Runes/LightningRuneSpecial3.webp"
  },
  "greater rune of nobility": {
    "name": "Greater Rune of Nobility",
    "kind": "rune",
    "mods": [
      "Martial Weapon: Attacks with this Weapon have 10% chance to inflict Exposure",
      "Armour: 10% reduced effect of Shock on you"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Runes/LightningRuneSpecial4.webp"
  },
  "hedgewitch assandra s rune of wisdom": {
    "name": "Hedgewitch Assandra's Rune of Wisdom",
    "kind": "rune",
    "mods": [
      "Wand or Staff: +1 to Level of all Spell Skills"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Runes/NewRune1.webp"
  },
  "saqawal s rune of the sky": {
    "name": "Saqawal's Rune of the Sky",
    "kind": "rune",
    "mods": [
      "Martial Weapon: Gain 5% of Damage as Extra Damage of all Elements",
      "Wand or Staff: Gain 7% of Damage as Extra Damage of all Elements"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Runes/NewRune2.webp"
  },
  "fenumus rune of agony": {
    "name": "Fenumus' Rune of Agony",
    "kind": "rune",
    "mods": [
      "Martial Weapon: Gain 13% of Damage as Extra Chaos Damage",
      "Wand or Staff: Gain 13% of Damage as Extra Chaos Damage"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Runes/NewRune3.webp"
  },
  "farrul s rune of grace": {
    "name": "Farrul's Rune of Grace",
    "kind": "rune",
    "mods": [
      "Boots: 8% increased Deflection Rating while moving"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Runes/NewRune4.webp"
  },
  "farrul s rune of the chase": {
    "name": "Farrul's Rune of the Chase",
    "kind": "rune",
    "mods": [
      "Boots: 5% increased Movement Speed"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Runes/NewRune5.webp"
  },
  "craiceann s rune of warding": {
    "name": "Craiceann's Rune of Warding",
    "kind": "rune",
    "mods": [
      "Body Armours: 50% reduced effect of Curses on you"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Runes/NewRune6.webp"
  },
  "saqawal s rune of memory": {
    "name": "Saqawal's Rune of Memory",
    "kind": "rune",
    "mods": [
      "Helmets: 2% increased Experience gain"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Runes/NewRune7.webp"
  },
  "saqawal s rune of erosion": {
    "name": "Saqawal's Rune of Erosion",
    "kind": "rune",
    "mods": [
      "Helmets: 25% increased Exposure Effect"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Runes/NewRune8.webp"
  },
  "farrul s rune of the hunt": {
    "name": "Farrul's Rune of the Hunt",
    "kind": "rune",
    "mods": [
      "Martial Weapon: 50% increased Attack Damage against Rare or Unique Enemies"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Runes/NewRune9.webp"
  },
  "craiceann s rune of recovery": {
    "name": "Craiceann's Rune of Recovery",
    "kind": "rune",
    "mods": [
      "Body Armours: 30% increased Energy Shield Recharge Rate"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Runes/NewRune10.webp"
  },
  "courtesan mannan s rune of cruelty": {
    "name": "Courtesan Mannan's Rune of Cruelty",
    "kind": "rune",
    "mods": [
      "Gloves: 20% increased Magnitude of Damaging Ailments you inflict"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Runes/NewRune11.webp"
  },
  "thane grannell s rune of mastery": {
    "name": "Thane Grannell's Rune of Mastery",
    "kind": "rune",
    "mods": [
      "Gloves: 30% increased Magnitude of Non-Damaging Ailments you inflict"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Runes/NewRune12.webp"
  },
  "fenumus rune of spinning": {
    "name": "Fenumus' Rune of Spinning",
    "kind": "rune",
    "mods": [
      "Gloves: 8% increased Cast Speed"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Runes/NewRune13.webp"
  },
  "countess seske s rune of archery": {
    "name": "Countess Seske's Rune of Archery",
    "kind": "rune",
    "mods": [
      "Bows: Bow Attacks fire 1 additional Arrows"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Runes/NewRune14.webp"
  },
  "thane girt s rune of wildness": {
    "name": "Thane Girt's Rune of Wildness",
    "kind": "rune",
    "mods": [
      "Wand or Staff: 25% chance for Spell Skills to fire 2 additional Projectiles"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Runes/NewRune15.webp"
  },
  "fenumus rune of draining": {
    "name": "Fenumus' Rune of Draining",
    "kind": "rune",
    "mods": [
      "Gloves: 20% increased Withered Magnitude"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Runes/NewRune16.webp"
  },
  "thane myrk s rune of summer": {
    "name": "Thane Myrk's Rune of Summer",
    "kind": "rune",
    "mods": [
      "Martial Weapon: Adds 23 to 34 Fire Damage to Attacks against Ignited Enemies"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Runes/NewRune17.webp"
  },
  "lady hestra s rune of winter": {
    "name": "Lady Hestra's Rune of Winter",
    "kind": "rune",
    "mods": [
      "Martial Weapon: Adds 19 to 28 Cold Damage against Chilled Enemies"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Runes/NewRune18.webp"
  },
  "thane leld s rune of spring": {
    "name": "Thane Leld's Rune of Spring",
    "kind": "rune",
    "mods": [
      "Martial Weapon: Adds 1 to 60 Lightning Damage against Shocked Enemies"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Runes/NewRune19.webp"
  },
  "the greatwolf s rune of claws": {
    "name": "The Greatwolf's Rune of Claws",
    "kind": "rune",
    "mods": [
      "Gloves: Adds 5 to 12 Physical Damage to Attacks"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Runes/NewRune20.webp"
  },
  "the greatwolf s rune of willpower": {
    "name": "The Greatwolf's Rune of Willpower",
    "kind": "rune",
    "mods": [
      "Body Armours: 15% of Damage is taken from Mana before Life"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Runes/NewRune21.webp"
  },
  "masterwork rune": {
    "name": "Masterwork Rune",
    "kind": "rune",
    "mods": [
      "All Equipment: Upgrades a socketed Rune"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/UpgradeRune.webp"
  },
  "idol of sirrius": {
    "name": "Idol of Sirrius",
    "kind": "idol",
    "mods": [
      "Gloves: 8% increased Attack Speed",
      "Sceptres: Allies in your Presence have 8% increased Movement Speed"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/TormentedSpiritSocketables/AzmeriSocketableWolfSpecial.webp"
  },
  "idol of thruldana": {
    "name": "Idol of Thruldana",
    "kind": "idol",
    "mods": [
      "Martial Weapon: Poisons you inflict deal Damage 10% slower, Targets can be affected by +1 of your Poisons at the same time",
      "Sceptres: Allies in your Presence deal 13 to 27 added Attack Chaos Damage"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/TormentedSpiritSocketables/AzmeriSocketableSnakeSpecial.webp"
  },
  "idol of grold": {
    "name": "Idol of Grold",
    "kind": "idol",
    "mods": [
      "Boots: 50% increased total Power counted by Warcries",
      "Sceptres: 15% increased Damage per each different Companion in your Presence"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/TormentedSpiritSocketables/AzmeriSocketableBearSpecial.webp"
  },
  "idol of eeshta": {
    "name": "Idol of Eeshta",
    "kind": "idol",
    "mods": [
      "Helmets: 15% increased Cost Efficiency",
      "Sceptres: 15% increased Mana Recovery rate while your Companion is in your Presence"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/TormentedSpiritSocketables/AzmeriSocketableOwlSpecial.webp"
  },
  "idol of egrin": {
    "name": "Idol of Egrin",
    "kind": "idol",
    "mods": [
      "Helmets: Enemies you Curse take 6% increased Damage",
      "Sceptres: 20% increased Curse Duration"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/TormentedSpiritSocketables/AzmeriSocketableCatSpecial.webp"
  },
  "idol of maxarius": {
    "name": "Idol of Maxarius",
    "kind": "idol",
    "mods": [
      "Body Armours: +1 Charm Slots",
      "Sceptres: Flasks gain 0.3 charges per Second"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/TormentedSpiritSocketables/AzmeriSocketableStagSpecial.webp"
  },
  "idol of ralakesh": {
    "name": "Idol of Ralakesh",
    "kind": "idol",
    "mods": [
      "Helmets: 8% increased Reservation Efficiency of Minion Skills",
      "Sceptres: 40% increased Armour, Evasion and Energy Shield while your Companion is in your Presence"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/TormentedSpiritSocketables/AzmeriSocketableMonkeySpecial.webp"
  },
  "idol of greust": {
    "name": "Idol of Greust",
    "kind": "idol",
    "mods": [
      "Parrying Shields: Gain Deflection Rating equal to 20% of Evasion Rating",
      "Other Shields: +25% of Armour also applies to Elemental Damage",
      "Sceptres: Companions deal 10% more Damage for each different type of dead Companion you have"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/TormentedSpiritSocketables/IdolofGreust.webp"
  },
  "idol of yeena": {
    "name": "Idol of Yeena",
    "kind": "idol",
    "mods": [
      "Boots: 30% increased Skill Effect Duration for Plant Skills",
      "Sceptres: Plants have a 25% chance to immediately Overgrow when they enter your Presence for the first time"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/TormentedSpiritSocketables/IdolofYeena.webp"
  },
  "idol of eramir": {
    "name": "Idol of Eramir",
    "kind": "idol",
    "mods": [
      "Body Armours: Skills have 10% chance to not remove Charges but still count as consuming them",
      "Sceptres: Allies in your Presence share Charges with you"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/TormentedSpiritSocketables/IdolofEramir.webp"
  },
  "idol of oak": {
    "name": "Idol of Oak",
    "kind": "idol",
    "mods": [
      "Boots: 15% chance when you gain an Endurance Charge to gain an additional Endurance Charge",
      "Sceptres: If you would gain an Endurance Charge, Allies in your Presence gain that Charge instead"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/TormentedSpiritSocketables/IdolofOak.webp"
  },
  "idol of alira": {
    "name": "Idol of Alira",
    "kind": "idol",
    "mods": [
      "Helmets: 15% chance when you gain a Power Charge to gain an additional Power Charge",
      "Sceptres: If you would gain a Power Charge, Allies in your Presence gain that Charge instead"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/TormentedSpiritSocketables/IdoloAlira.webp"
  },
  "idol of kraityn": {
    "name": "Idol of Kraityn",
    "kind": "idol",
    "mods": [
      "Gloves: 15% chance when you gain a Frenzy Charge to gain an additional Frenzy Charge",
      "Sceptres: If you would gain a Frenzy Charge, Allies in your Presence gain that Charge instead"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/TormentedSpiritSocketables/IdoloKraityn.webp"
  },
  "idol of silk": {
    "name": "Idol of Silk",
    "kind": "idol",
    "mods": [
      "Shields: 15% increased Block chance while your Companion is in your Presence",
      "Bucklers: companions gain onslaught when you parry [1]",
      "Sceptres: Companions in your Presence gain 1 Rage on hit"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/TormentedSpiritSocketables/IdolofSilk.webp"
  },
  "idol of the sycophant": {
    "name": "Idol of the Sycophant",
    "kind": "idol",
    "mods": [
      "Martial Weapon, Wand or Staff: Gain 20% of Damage as Extra Damage of a random Element, -20% to all Elemental Resistances",
      "Sceptres: Companions in your Presence have -20% to all Elemental Resistances, Companions in your Presence Gain 20% of Damage as Extra Damage of a random Element"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/TormentedSpiritSocketables/RitualCorruptedIdol1.webp"
  },
  "idol of the martyr": {
    "name": "Idol of the Martyr",
    "kind": "idol",
    "mods": [
      "Martial Weapon, Wand or Staff: 25% reduced Spirit, Meta Skills gain 40% increased Energy",
      "Sceptres: 40% reduced Presence Area of Effect, Aura Skills have 25% increased Magnitudes"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/TormentedSpiritSocketables/RitualCorruptedIdol2.webp"
  },
  "idol of the pharisee": {
    "name": "Idol of the Pharisee",
    "kind": "idol",
    "mods": [
      "Martial Weapon, Wand or Staff: Gain 2% of Damage as Extra Physical Damage per ten percent missing Mana, 30% reduced maximum Mana",
      "Sceptres: 30% reduced Mana Cost Efficiency of Command Skills, Minions deal 60% increased Damage with Command Skills"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/TormentedSpiritSocketables/RitualCorruptedIdol3.webp"
  },
  "panther idol": {
    "name": "Panther Idol",
    "kind": "idol",
    "mods": [
      "Body Armours: +10% of Armour also applies to Chaos Damage",
      "Sceptres: Minions have +20% to Chaos Resistance"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/TormentedSpiritSocketables/AzmeriSocketablePanther.webp"
  },
  "hawk idol": {
    "name": "Hawk Idol",
    "kind": "idol",
    "mods": [
      "Body Armours: 10% increased Deflection Rating",
      "Sceptres: Companions have 12% increased Attack Speed"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/TormentedSpiritSocketables/AzmeriSocketableHawk.webp"
  },
  "stoat idol": {
    "name": "Stoat Idol",
    "kind": "idol",
    "mods": [
      "Body Armours: 5% of Damage taken bypasses Energy Shield",
      "Sceptres: Companions have 25% increased maximum Life"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/TormentedSpiritSocketables/AzmeriSocketableStoat.webp"
  },
  "bat idol": {
    "name": "Bat Idol",
    "kind": "idol",
    "mods": [
      "Boots: Drop Blood Ground while moving, dealing 25% of yourmaximum Life per second as Physical Damage",
      "Sceptres: Minions Leech 8% of Physical Attack Damage as Life"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/TormentedSpiritSocketables/IdolofBat.webp"
  },
  "hayoxi s soul core of heatproofing": {
    "name": "Hayoxi's Soul Core of Heatproofing",
    "kind": "soul_core",
    "mods": [
      "Helmets: +40% of Armour also applies to Cold Damage"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/SoulCores/NewSoulCoreIce.webp"
  },
  "zalatl s soul core of insulation": {
    "name": "Zalatl's Soul Core of Insulation",
    "kind": "soul_core",
    "mods": [
      "Boots: +40% of Armour also applies to Lightning Damage"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/SoulCores/NewSoulCoreLightning.webp"
  },
  "topotante s soul core of dampening": {
    "name": "Topotante's Soul Core of Dampening",
    "kind": "soul_core",
    "mods": [
      "Gloves: +40% of Armour also applies to Fire Damage"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/SoulCores/NewSoulCoreFire.webp"
  },
  "atmohua s soul core of retreat": {
    "name": "Atmohua's Soul Core of Retreat",
    "kind": "soul_core",
    "mods": [
      "Body Armours: 40% increased Energy Shield from Equipped Focus",
      "Foci: 30% increased Energy Shield from Equipped Body Armour"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/SoulCores/NewSoulCoreEnergyShield.webp"
  },
  "quipolatl s soul core of flow": {
    "name": "Quipolatl's Soul Core of Flow",
    "kind": "soul_core",
    "mods": [
      "Helmets: 8% increased Skill Effect Duration, 8% increased Cooldown Recovery Rate"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/SoulCores/NewSoulCoreTimeCooldown.webp"
  },
  "tzamoto s soul core of ferocity": {
    "name": "Tzamoto's Soul Core of Ferocity",
    "kind": "soul_core",
    "mods": [
      "Helmets: +4 to Maximum Rage"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/SoulCores/NewSoulCoreRage.webp"
  },
  "uromoti s soul core of attenuation": {
    "name": "Uromoti's Soul Core of Attenuation",
    "kind": "soul_core",
    "mods": [
      "Boots: 20% increased Curse Duration, 20% increased Poison Duration"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/SoulCores/NewSoulCoreCurses2.webp"
  },
  "opiloti s soul core of assault": {
    "name": "Opiloti's Soul Core of Assault",
    "kind": "soul_core",
    "mods": [
      "Martial Weapon: 50% chance when you gain a Frenzy Charge to gain an additional Frenzy Charge",
      "Wand or Staff: 50% chance when you gain a Frenzy Charge to gain an additional Frenzy Charge"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/SoulCores/NewSoulCoreFrenzyCharge.webp"
  },
  "guatelitzi s soul core of endurance": {
    "name": "Guatelitzi's Soul Core of Endurance",
    "kind": "soul_core",
    "mods": [
      "Martial Weapon: 50% chance when you gain an Endurance Charge to gain an additional Endurance Charge",
      "Wand or Staff: 50% chance when you gain an Endurance Charge to gain an additional Endurance Charge"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/SoulCores/NewSoulCoreEnduranceCharge.webp"
  },
  "xopec s soul core of power": {
    "name": "Xopec's Soul Core of Power",
    "kind": "soul_core",
    "mods": [
      "Martial Weapon: 50% chance when you gain a Power Charge to gain an additional Power Charge",
      "Wand or Staff: 50% chance when you gain a Power Charge to gain an additional Power Charge"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/SoulCores/NewSoulCorePowerCharge.webp"
  },
  "estazunti s soul core of convalescence": {
    "name": "Estazunti's Soul Core of Convalescence",
    "kind": "soul_core",
    "mods": [
      "Boots: 15% increased speed of Recoup Effects",
      "Helmets: 10% of Damage taken Recouped as Life"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/SoulCores/NewSoulCoreTimeSlow.webp"
  },
  "tacati s soul core of affliction": {
    "name": "Tacati's Soul Core of Affliction",
    "kind": "soul_core",
    "mods": [
      "Helmets: Enemies you Curse have -5% to Chaos Resistance"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/SoulCores/NewSoulCoreChaos1.webp"
  },
  "cholotl s soul core of war": {
    "name": "Cholotl's Soul Core of War",
    "kind": "soul_core",
    "mods": [
      "Bows: Projectiles have 20% chance to Chain an additional time from terrain"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/SoulCores/NewSoulCoreProjectile.webp"
  },
  "citaqualotl s soul core of foulness": {
    "name": "Citaqualotl's Soul Core of Foulness",
    "kind": "soul_core",
    "mods": [
      "Martial Weapon: Adds 19 to 29 Chaos damage"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/SoulCores/NewSoulCoreChaos2.webp"
  },
  "xipocado s soul core of dominion": {
    "name": "Xipocado's Soul Core of Dominion",
    "kind": "soul_core",
    "mods": [
      "Wand or Staff: Minions deal 40% increased Damage with Command Skills",
      "Sceptres: Minions deal 40% increased Damage with Command Skills"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/SoulCores/NewSoulCoreMinion.webp"
  },
  "jiquani s soul core of automation": {
    "name": "Jiquani's Soul Core of Automation",
    "kind": "soul_core",
    "mods": [
      "Weapon: +1 to Level of all Totem Skill Gems"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/SoulCores/RareSoulCoreTotems.webp"
  },
  "jiquani s soul core of malediction": {
    "name": "Jiquani's Soul Core of Malediction",
    "kind": "soul_core",
    "mods": [
      "Weapon: +1 to Level of all Curse Skills"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/SoulCores/RareSoulCoreCurses.webp"
  },
  "jiquani s soul core of targeting": {
    "name": "Jiquani's Soul Core of Targeting",
    "kind": "soul_core",
    "mods": [
      "Weapon: +1 to Level of all Mark Skills"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/SoulCores/RareSoulCoreMarks.webp"
  },
  "jiquani s soul core of rallying": {
    "name": "Jiquani's Soul Core of Rallying",
    "kind": "soul_core",
    "mods": [
      "Weapon: +1 to Level of all Warcry Skill Gems"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/SoulCores/RareSoulCoreWarcries.webp"
  },
  "jiquani s soul core of radiance": {
    "name": "Jiquani's Soul Core of Radiance",
    "kind": "soul_core",
    "mods": [
      "Weapon: +1 to Level of all Herald Skill Gems"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/SoulCores/RareSoulCoreHeralds.webp"
  },
  "jiquani s soul core of severing": {
    "name": "Jiquani's Soul Core of Severing",
    "kind": "soul_core",
    "mods": [
      "Weapon: +1 to Level of all Strike Skill Gems"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/SoulCores/RareSoulCoreStrikes.webp"
  },
  "jiquani s soul core of rippling": {
    "name": "Jiquani's Soul Core of Rippling",
    "kind": "soul_core",
    "mods": [
      "Weapon: +1 to Level of all Nova Skill Gems"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/SoulCores/RareSoulCoreNovas.webp"
  },
  "jiquani s soul core of quaking": {
    "name": "Jiquani's Soul Core of Quaking",
    "kind": "soul_core",
    "mods": [
      "Weapon: +1 to Level of all Slam Skill Gems"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/SoulCores/RareSoulCoreSlams.webp"
  },
  "jiquani s soul core of munitions": {
    "name": "Jiquani's Soul Core of Munitions",
    "kind": "soul_core",
    "mods": [
      "Weapon: +1 to Level of all Grenade Skill Gems"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/SoulCores/RareSoulCoreGrenades.webp"
  },
  "jiquani s soul core of snares": {
    "name": "Jiquani's Soul Core of Snares",
    "kind": "soul_core",
    "mods": [
      "Weapon: +1 to Level of all Hazard Skill Gems"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/SoulCores/RareSoulCoreHazards.webp"
  },
  "jiquani s soul core of abundance": {
    "name": "Jiquani's Soul Core of Abundance",
    "kind": "soul_core",
    "mods": [
      "Weapon: +1 to Level of all Plant Skill Gems"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/SoulCores/RareSoulCorePlants.webp"
  },
  "jiquani s soul core of squalls": {
    "name": "Jiquani's Soul Core of Squalls",
    "kind": "soul_core",
    "mods": [
      "Weapon: +1 to Level of all Wind Skill Gems"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/SoulCores/RareSoulCoreWind.webp"
  },
  "jiquani s soul core of thundering": {
    "name": "Jiquani's Soul Core of Thundering",
    "kind": "soul_core",
    "mods": [
      "Weapon: +1 to Level of all Storm Skill Gems"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/SoulCores/RareSoulCoreStorms.webp"
  },
  "atziri s soul core of devotion": {
    "name": "Atziri's Soul Core of Devotion",
    "kind": "soul_core",
    "mods": [
      "Helmets: 1% increased Spirit for each Corrupted Item Equipped, Corrupting will always result in change"
    ],
    "enchants": [
      "Socket-bound"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/SoulCores/SoulCoreSpecialHelmet.webp"
  },
  "atziri s soul core of vitality": {
    "name": "Atziri's Soul Core of Vitality",
    "kind": "soul_core",
    "mods": [
      "Body Armours: 1% increased Maximum Life for each Corrupted Item Equipped, Corrupting will always result in change"
    ],
    "enchants": [
      "Socket-bound"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/SoulCores/SoulCoreSpecialBodyArmour.webp"
  },
  "atziri s soul core of alacrity": {
    "name": "Atziri's Soul Core of Alacrity",
    "kind": "soul_core",
    "mods": [
      "Gloves: 1% increased Skill Speed for each Corrupted Item Equipped, Corrupting will always result in change"
    ],
    "enchants": [
      "Socket-bound"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/SoulCores/SoulCoreSpecialGloves.webp"
  },
  "atziri s soul core of inoculation": {
    "name": "Atziri's Soul Core of Inoculation",
    "kind": "soul_core",
    "mods": [
      "Boots: +2% to Chaos Resistance for each Corrupted Item Equipped, Corrupting will always result in change"
    ],
    "enchants": [
      "Socket-bound"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/SoulCores/SoulCoreSpecialBoots.webp"
  },
  "soul core of vizoma": {
    "name": "Soul Core of Vizoma",
    "kind": "soul_core",
    "mods": [
      "Martial Weapon: +150 to Accuracy Rating",
      "Wand or Staff: 20% increased Critical Hit Chance for Spells"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/SoulCores/GreaterSoulCoreVision.webp"
  },
  "soul core of tacati": {
    "name": "Soul Core of Tacati",
    "kind": "soul_core",
    "mods": [
      "Martial Weapon: 25% increased Magnitude of Poison you inflict",
      "Armour: +13% to Chaos Resistance"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/SoulCores/GreaterSoulCoreChaos.webp"
  },
  "soul core of opiloti": {
    "name": "Soul Core of Opiloti",
    "kind": "soul_core",
    "mods": [
      "Martial Weapon: 40% increased Magnitude of Bleeding you inflict",
      "Helmets: 25% increased Pin Duration"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/SoulCores/GreaterSoulCorePhysical.webp"
  },
  "soul core of jiquani": {
    "name": "Soul Core of Jiquani",
    "kind": "soul_core",
    "mods": [
      "Martial Weapon: Recover 5% of maximum Life on Kill",
      "Body Armours: 5% increased maximum Life"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/SoulCores/GreaterSoulCoreLife.webp"
  },
  "soul core of zalatl": {
    "name": "Soul Core of Zalatl",
    "kind": "soul_core",
    "mods": [
      "Martial Weapon: Recover 4% of maximum Mana on Kill",
      "Helmets: 5% increased maximum Mana"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/SoulCores/GreaterSoulCoreMana.webp"
  },
  "soul core of citaqualotl": {
    "name": "Soul Core of Citaqualotl",
    "kind": "soul_core",
    "mods": [
      "Martial Weapon: 40% increased Elemental Damage with Attacks",
      "Armour: +6% to all Elemental Resistances"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/SoulCores/GreaterSoulCoreElementalResist.webp"
  },
  "soul core of puhuarte": {
    "name": "Soul Core of Puhuarte",
    "kind": "soul_core",
    "mods": [
      "Martial Weapon: 40% increased Ignite Magnitude",
      "Gloves: +2% to Maximum Fire Resistance"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/SoulCores/GreaterSoulCoreFire.webp"
  },
  "soul core of tzamoto": {
    "name": "Soul Core of Tzamoto",
    "kind": "soul_core",
    "mods": [
      "Martial Weapon: 60% increased Freeze Buildup",
      "Helmets: +2% to Maximum Cold Resistance"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/SoulCores/GreaterSoulCoreCold.webp"
  },
  "soul core of xopec": {
    "name": "Soul Core of Xopec",
    "kind": "soul_core",
    "mods": [
      "Martial Weapon: 25% increased Magnitude of Shock you inflict",
      "Boots: +2% to Maximum Lightning Resistance"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/SoulCores/GreaterSoulCoreLightning.webp"
  },
  "soul core of azcapa": {
    "name": "Soul Core of Azcapa",
    "kind": "soul_core",
    "mods": [
      "Martial Weapon: +15 to Spirit",
      "Gloves: 10% increased Quantity of Gold Dropped by Slain Enemies"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/SoulCores/GreaterSoulCoreWealthRarity.webp"
  },
  "soul core of topotante": {
    "name": "Soul Core of Topotante",
    "kind": "soul_core",
    "mods": [
      "Martial Weapon: Attacks with this Weapon Penetrate 25% Elemental Resistances",
      "Boots: 25% reduced Effect of Non-Damaging Ailments on you"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/SoulCores/GreaterSoulCoreTriElement.webp"
  },
  "soul core of quipolatl": {
    "name": "Soul Core of Quipolatl",
    "kind": "soul_core",
    "mods": [
      "Martial Weapon: 5% increased Attack Speed",
      "Boots: 15% reduced Slowing Potency of Debuffs on You"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/SoulCores/GreaterSoulCoreSpeed.webp"
  },
  "soul core of ticaba": {
    "name": "Soul Core of Ticaba",
    "kind": "soul_core",
    "mods": [
      "Martial Weapon: +5% to Critical Damage Bonus",
      "Body Armours: Hits against you have 50% reduced Critical Damage Bonus",
      "Shields: Hits against you have 50% reduced Critical Damage Bonus"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/SoulCores/GreaterSoulCoreCrit.webp"
  },
  "soul core of atmohua": {
    "name": "Soul Core of Atmohua",
    "kind": "soul_core",
    "mods": [
      "Martial Weapon: Convert 40% of Requirements to Strength",
      "Armour: Convert 40% of Requirements to Strength"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/SoulCores/GreaterSoulCoreStrength.webp"
  },
  "soul core of cholotl": {
    "name": "Soul Core of Cholotl",
    "kind": "soul_core",
    "mods": [
      "Martial Weapon: Convert 40% of Requirements to Dexterity",
      "Armour: Convert 40% of Requirements to Dexterity"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/SoulCores/GreaterSoulCoreDex.webp"
  },
  "soul core of zantipi": {
    "name": "Soul Core of Zantipi",
    "kind": "soul_core",
    "mods": [
      "Martial Weapon: Convert 40% of Requirements to Intelligence",
      "Armour: Convert 40% of Requirements to Intelligence"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/SoulCores/GreaterSoulCoreint.webp"
  },
  "snake idol": {
    "name": "Snake Idol",
    "kind": "idol",
    "mods": [
      "Gloves: 8% increased Curse Magnitudes",
      "Sceptres: Allies in your Presence have 10% increased Attack Speed"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/TormentedSpiritSocketables/AzmeriSocketableSnake.webp"
  },
  "primate idol": {
    "name": "Primate Idol",
    "kind": "idol",
    "mods": [
      "Helmets: Minions have 15% increased maximum Life",
      "Sceptres: Allies in your Presence deal 40% increased Damage"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/TormentedSpiritSocketables/AzmeriSocketableMonkey.webp"
  },
  "owl idol": {
    "name": "Owl Idol",
    "kind": "idol",
    "mods": [
      "Foci: 12% increased Cooldown Recovery Rate",
      "Sceptres: Allies in your Presence have 10% increased Cast Speed"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/TormentedSpiritSocketables/AzmeriSocketableOwl.webp"
  },
  "cat idol": {
    "name": "Cat Idol",
    "kind": "idol",
    "mods": [
      "Gloves: 25% increased Accuracy Rating",
      "Sceptres: Allies in your Presence have 14% increased Critical Hit Chance"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/TormentedSpiritSocketables/AzmeriSocketableCat.webp"
  },
  "wolf idol": {
    "name": "Wolf Idol",
    "kind": "idol",
    "mods": [
      "Gloves: 15% increased Magnitude of Bleeding you inflict",
      "Sceptres: Allies in your Presence have 20% increased Critical Damage Bonus"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/TormentedSpiritSocketables/AzmeriSocketableWolf.webp"
  },
  "stag idol": {
    "name": "Stag Idol",
    "kind": "idol",
    "mods": [
      "Helmets: Projectiles have 15% chance to Fork",
      "Sceptres: Allies in your Presence deal 1 to 40 added Attack Lightning Damage"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/TormentedSpiritSocketables/AzmeriSocketableStag.webp"
  },
  "boar idol": {
    "name": "Boar Idol",
    "kind": "idol",
    "mods": [
      "Gloves: Gain 1 Rage on Melee Hit",
      "Sceptres: Allies in your Presence Regenerate 0.5% of your Maximum Life per second"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/TormentedSpiritSocketables/AzmeriSocketableBoar.webp"
  },
  "bear idol": {
    "name": "Bear Idol",
    "kind": "idol",
    "mods": [
      "Helmets: 10% increased Area of Effect",
      "Sceptres: Allies in your Presence deal 12 to 18 added Attack Physical Damage"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/TormentedSpiritSocketables/AzmeriSocketableBear.webp"
  },
  "ox idol": {
    "name": "Ox Idol",
    "kind": "idol",
    "mods": [
      "Shields: 15% increased Block chance",
      "Sceptres: Allies in your Presence have +12% to all Elemental Resistances"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/TormentedSpiritSocketables/AzmeriSocketableOx.webp"
  },
  "rabbit idol": {
    "name": "Rabbit Idol",
    "kind": "idol",
    "mods": [
      "Body Armours: 12% increased Rarity of Items found",
      "Sceptres: 15% increased Spirit"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/TormentedSpiritSocketables/AzmeriSocketableRabbit.webp"
  },
  "fox idol": {
    "name": "Fox Idol",
    "kind": "idol",
    "mods": [
      "Body Armours: Other Idols socketed in this item gain the benefits of their Bonded modifiers, display additional socketable mods for idols [1]",
      "Sceptres: 50% increased Presence Area of Effect"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/TormentedSpiritSocketables/AzmeriSocketableFox.webp"
  },
  "amanamu s gaze": {
    "name": "Amanamu's Gaze",
    "kind": "rune",
    "mods": [
      "Helmets: Remove a Damaging Ailment when you use a Command Skill",
      "Body Armours: +2 to Armour per 1 Spirit",
      "Boots: 1% increased Movement Speed per 15 Spirit, up to a maximum of 40%Other Modifiers to Movement Speed except for Sprinting do not apply"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/AbyssalEyeSocketables/AmanamusGaze.webp"
  },
  "tecrod s gaze": {
    "name": "Tecrod's Gaze",
    "kind": "rune",
    "mods": [
      "Body Armours: Regenerate 1.5% of maximum Life per second",
      "Gloves: 25% increased Life Cost Efficiency",
      "Boots: 10% increased Movement Speed when on Low Life"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/AbyssalEyeSocketables/TecrodsGaze.webp"
  },
  "kurgal s gaze": {
    "name": "Kurgal's Gaze",
    "kind": "rune",
    "mods": [
      "Helmets: Increases and Reductions to Life Regeneration Rate also apply to Mana Regeneration Rate",
      "Gloves: 40% increased effect of Arcane Surge on you",
      "Boots: 15% increased Mana Cost Efficiency if you haven't Dodge Rolled Recently"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/AbyssalEyeSocketables/KurgalsGaze.webp"
  },
  "ulaman s gaze": {
    "name": "Ulaman's Gaze",
    "kind": "rune",
    "mods": [
      "Helmets: +1 to Accuracy Rating per 1 Item Evasion Rating on Equipped Helmet",
      "Gloves: Critical Hit chance is Lucky against Parried enemies",
      "Body Armours: Prevent +3% of Damage from Deflected Hits"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/AbyssalEyeSocketables/UlamansGaze.webp"
  },
  "guatelitzi s thesis": {
    "name": "Guatelitzi's Thesis",
    "kind": "soul_core",
    "mods": [
      "Helmets: Gain Armour equal to 35% of Life Lost from Hits in the past 8 seconds",
      "Body Armours: 10% of Physical Damage prevented Recouped as Life",
      "Boots: Lose 5% of maximum Life per second while Sprinting, 25% increased Movement Speed while Sprinting"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/PerfectSoulCores/SoulCoreBlood.webp"
  },
  "citaqualotl s thesis": {
    "name": "Citaqualotl's Thesis",
    "kind": "soul_core",
    "mods": [
      "Body Armours: You Recoup 50% of Damage taken by your Offerings as Life",
      "Gloves: One of your Persistent Minions revives when an Offering expires",
      "Boots: Sacrifice 10% of maximum Life to gain that much Guard when you Dodge Roll"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/PerfectSoulCores/SoulCoreSacrifice.webp"
  },
  "jiquani s thesis": {
    "name": "Jiquani's Thesis",
    "kind": "soul_core",
    "mods": [
      "Helmets: +1 to maximum Mana per 3 Item Armour on Equipped Helmet",
      "Gloves: Energy Shield Recharge starts after spending a total of 2000 Mana, no more than once every 2 seconds",
      "Boots: Increases and Reductions to Movement Speed also apply to Energy Shield Recharge Rate"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/PerfectSoulCores/SoulCoreSoul.webp"
  },
  "quipolatl s thesis": {
    "name": "Quipolatl's Thesis",
    "kind": "soul_core",
    "mods": [
      "Helmets: A random Skill that requires Glory generates 50% of its maximum Glory when your Marks Activate",
      "Gloves: Your Energy Shield Recharge starts when your Minions are Revived by the timer",
      "Body Armours: +75% of Armour also applies to Chaos Damage while on full Energy Shield"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/PerfectSoulCores/SoulCoreScience.webp"
  },
  "emergent vigour": {
    "name": "Emergent Vigour",
    "kind": "rune",
    "mods": [
      "Helmets: +1 to maximum Life per 8 Armour on Equipped Helmet",
      "Body Armours: Gain Maximum Energy Shield equal to 50% of totalStrength Requirements of Equipped Armour Items",
      "Boots: Hits against you have no Critical Damage Bonus while on Consecrated Ground"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/ExpeditionReligionAncientAugment.webp"
  },
  "emergent possibility": {
    "name": "Emergent Possibility",
    "kind": "rune",
    "mods": [
      "Body Armours: 15% of Chaos Damage from Hits taken as Damage of a random Element",
      "Gloves: Gain 1% of Damage as Extra Damage of a random Element perRune Socketed in Equipped Items",
      "Boots: 50% increased Runic Ward Regeneration Rate while Sprinting"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/ExpeditionScienceAncientAugment.webp"
  },
  "emergent protection": {
    "name": "Emergent Protection",
    "kind": "rune",
    "mods": [
      "Helmets: Gain 1 Endurance Charge on reaching Low Life, only once every 2 seconds",
      "Gloves: Banners also grant 2% of Life Regenerated per second to affected targets",
      "Boots: When you stop Sprinting, gain Guard equal to 4% of maximum Life per second spent Sprinting, up to a maximum of 20%, for 4 seconds"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/ExpeditionValorAncientAugment.webp"
  },
  "emergent instinct": {
    "name": "Emergent Instinct",
    "kind": "rune",
    "mods": [
      "Helmets: Targets that are Blinded, Maimed, and Bleeding cannot Evade your Hits",
      "Gloves: Regenerate 5% of maximum Life per Second if you have used a Command Skill Recently",
      "Body Armours: Thorns Damage is Lucky against targets with Fully Broken Armour"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/ExpeditionWarAncientAugment.webp"
  },
  "carved cunning": {
    "name": "Carved Cunning",
    "kind": "rune",
    "mods": [
      "Helmets: Enemies which are on Full Life cannot Evade your Hits",
      "Body Armours: Prevent +5% of Damage from Deflected Hits if you'veDeflected no Hits Recently",
      "Boots: Gain Onslaught for 4 seconds when your Marks Activate"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Ritual/RitualAmbushPredators.webp"
  },
  "carved majesty": {
    "name": "Carved Majesty",
    "kind": "rune",
    "mods": [
      "Body Armours: +3 to Spirit per Idol socketed in your Equipment",
      "Gloves: Companions gain Onslaught for 4 seconds on Hitting your Marked targets",
      "Boots: 1% increased Movement Speed while Sprinting per Persistent Minion"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Ritual/RitualMajesticBeasts.webp"
  },
  "carved mischief": {
    "name": "Carved Mischief",
    "kind": "rune",
    "mods": [
      "Helmets: Gain Guard equal to 10% of maximum Life for 4 seconds on taking Savage Hit",
      "Gloves: +5% to maximum Block chance if you've Blocked a Hit with a Blocking Skill Recently",
      "Body Armours: 200% increased Stun Threshold if you've been Stunned Recently"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Ritual/RitualMischievousCreatures.webp"
  },
  "carved tenacity": {
    "name": "Carved Tenacity",
    "kind": "rune",
    "mods": [
      "Helmets: Enemies have no Critical Damage Bonus for 4 seconds after you Blind them",
      "Gloves: Enemies you Critically Hit get 100% reduced Life Regeneration Rate for 4 seconds",
      "Boots: Your speed is unaffected by Slows while Sprinting"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Ritual/RitualTenaciousBeasts.webp"
  },
  "raven touched shard": {
    "name": "Raven-Touched Shard",
    "kind": "rune",
    "mods": [
      "Helmets: Raven-Touched"
    ],
    "enchants": [
      "Socket-bound"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Delirium/DeliriumEndgameSocketable.webp"
  },
  "lesser ward rune": {
    "name": "Lesser Ward Rune",
    "kind": "rune",
    "mods": [
      "Armour: +15 to maximum Runic Ward"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/AddedWardLesser.webp"
  },
  "ward rune": {
    "name": "Ward Rune",
    "kind": "rune",
    "mods": [
      "Armour: +20 to maximum Runic Ward"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/AddedWardNormal.webp"
  },
  "greater ward rune": {
    "name": "Greater Ward Rune",
    "kind": "rune",
    "mods": [
      "Armour: +25 to maximum Runic Ward"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/AddedWardGreater.webp"
  },
  "perfect ward rune": {
    "name": "Perfect Ward Rune",
    "kind": "rune",
    "mods": [
      "Armour: +30 to maximum Runic Ward"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/AddedWardPerfect.webp"
  },
  "lesser charging rune": {
    "name": "Lesser Charging Rune",
    "kind": "rune",
    "mods": [
      "Armour: 8% increased Runic Ward Regeneration Rate"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/WardRegenerationLesser.webp"
  },
  "charging rune": {
    "name": "Charging Rune",
    "kind": "rune",
    "mods": [
      "Armour: 12% increased Runic Ward Regeneration Rate"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/WardRegenerationNormal.webp"
  },
  "greater charging rune": {
    "name": "Greater Charging Rune",
    "kind": "rune",
    "mods": [
      "Armour: 16% increased Runic Ward Regeneration Rate"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/WardRegenerationGreater.webp"
  },
  "perfect charging rune": {
    "name": "Perfect Charging Rune",
    "kind": "rune",
    "mods": [
      "Armour: 20% increased Runic Ward Regeneration Rate"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/WardRegenerationPerfect.webp"
  },
  "warding rune of reinforcement": {
    "name": "Warding Rune of Reinforcement",
    "kind": "rune",
    "mods": [
      "Armour: 20% increased Runic Ward"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/RunicWard1.webp"
  },
  "warding rune of protection": {
    "name": "Warding Rune of Protection",
    "kind": "rune",
    "mods": [
      "Armour: Every 4 seconds, gain Guard equal to 20% of maximum Runic Ward for 2 seconds"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/RunicWard2.webp"
  },
  "warding rune of disintegration": {
    "name": "Warding Rune of Disintegration",
    "kind": "rune",
    "mods": [
      "Martial Weapon: Attacks Break Armour equal to 15% of maximum Runic Ward"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/RunicWard3.webp"
  },
  "warding rune of desperation": {
    "name": "Warding Rune of Desperation",
    "kind": "rune",
    "mods": [
      "Wand or Staff: Spell damage Penetrates 25% of enemy Elemental Resistances while on Low Runic Ward"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/RunicWard4.webp"
  },
  "warding rune of symbiosis": {
    "name": "Warding Rune of Symbiosis",
    "kind": "rune",
    "mods": [
      "Boots: 1% increased Energy Shield Recharge Rate per 30 maximum Runic Ward"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/RunicWard8.webp"
  },
  "warding rune of courage": {
    "name": "Warding Rune of Courage",
    "kind": "rune",
    "mods": [
      "Helmets: 25% increased Armour and Evasion Rating while on Low Runic Ward"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/RunicWard9.webp"
  },
  "warding rune of stability": {
    "name": "Warding Rune of Stability",
    "kind": "rune",
    "mods": [
      "Shields: +4 to Stun Threshold per 10 maximum Runic Ward"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/RunicWard10.webp"
  },
  "warding rune of glancing": {
    "name": "Warding Rune of Glancing",
    "kind": "rune",
    "mods": [
      "Body Armours: +3 to Deflection Rating per 10 maximum Runic Ward"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/RunicWard13.webp"
  },
  "warding rune of heart": {
    "name": "Warding Rune of Heart",
    "kind": "rune",
    "mods": [
      "Body Armours: Gain 5% of maximum Life as Extra maximum Runic Ward"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/RunicWard14.webp"
  },
  "warding rune of nourishment": {
    "name": "Warding Rune of Nourishment",
    "kind": "rune",
    "mods": [
      "Armour: 15% Life Recovery from Flasks also applies to Runic Ward"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/RunicWard15.webp"
  },
  "warding rune of annihilation": {
    "name": "Warding Rune of Annihilation",
    "kind": "rune",
    "mods": [
      "Martial Weapon: Attacks spend 5% of your maximum Runic Ward if possible to gain that much added Physical damage"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/RunicWard16.webp"
  },
  "warding rune of armature": {
    "name": "Warding Rune of Armature",
    "kind": "rune",
    "mods": [
      "Martial Weapon: Gain maximum Runic Ward equal to 15% of this Weapon's maximum damage"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/RunicWard18.webp"
  },
  "warding rune of obsession": {
    "name": "Warding Rune of Obsession",
    "kind": "rune",
    "mods": [
      "Wands: All damage taken bypasses Runic Ward, Runic Ward Regeneration Rate is doubled"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/RunicWard19.webp"
  },
  "warding rune of equinox": {
    "name": "Warding Rune of Equinox",
    "kind": "rune",
    "mods": [
      "Caster Weapon: 60% less Mana Regeneration Rate, Mana Recovery from Regeneration is also applied to Runic Ward"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/RunicWard20.webp"
  },
  "warding rune of salvaging": {
    "name": "Warding Rune of Salvaging",
    "kind": "rune",
    "mods": [
      "Sceptres: Recover 3% of maximum Runic Ward when one of your Reviving Minions is Killed"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/RunicWard21.webp"
  },
  "warding rune of bodyguards": {
    "name": "Warding Rune of Bodyguards",
    "kind": "rune",
    "mods": [
      "Sceptres: Minions in your Presence have Onslaught while you are on Low Runic Ward"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/RunicWard23.webp"
  },
  "warding rune of hollowing": {
    "name": "Warding Rune of Hollowing",
    "kind": "rune",
    "mods": [
      "Caster Weapon: Gain 15% of maximum Life as Extra maximum Runic Ward, 15% less maximum Life"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/RunicWard24.webp"
  },
  "passion of aldur": {
    "name": "Passion of Aldur",
    "kind": "rune",
    "mods": [
      "Weapon: Transforms all Cold and Lightning modifiers on the item into equivalent Fire modifiers"
    ],
    "enchants": [
      "Socket-bound"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/ElementalConversionRuneFire.webp"
  },
  "breath of aldur": {
    "name": "Breath of Aldur",
    "kind": "rune",
    "mods": [
      "Weapon: When socketed, transforms all Fire and Lightning modifiers to equivalent Cold modifiers"
    ],
    "enchants": [
      "Socket-bound"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/ElementalConversionRuneCold.webp"
  },
  "ire of aldur": {
    "name": "Ire of Aldur",
    "kind": "rune",
    "mods": [
      "Weapon: Transforms all Fire and Cold modifiers on the item into equivalent Lightning modifiers"
    ],
    "enchants": [
      "Socket-bound"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/ElementalConversionRuneLightning.webp"
  },
  "betrayal of aldur": {
    "name": "Betrayal of Aldur",
    "kind": "rune",
    "mods": [
      "Weapon: Transforms all Fire, Cold and Lightning modifiers on the item into equivalent Chaos modifiers"
    ],
    "enchants": [
      "Socket-bound"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/ElementalConversionRuneChaos.webp"
  },
  "ancient rune of splinters": {
    "name": "Ancient Rune of Splinters",
    "kind": "rune",
    "mods": [
      "Bows: Bow Attacks have +50% Surpassing chance to fire an additional Projectile"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/EndgameRune1.webp"
  },
  "ancient rune of dueling": {
    "name": "Ancient Rune of Dueling",
    "kind": "rune",
    "mods": [
      "Parrying Shields: 30% increased Parried Debuff Magnitude"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/EndgameRune2.webp"
  },
  "ancient rune of the titan": {
    "name": "Ancient Rune of the Titan",
    "kind": "rune",
    "mods": [
      "Two Hand Maces: 10% Surpassing chance for Slam Skills you use yourself to cause an Aftershock"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/EndgameRune3.webp"
  },
  "ancient rune of shattering": {
    "name": "Ancient Rune of Shattering",
    "kind": "rune",
    "mods": [
      "One Hand Maces: 40% increased effect of Fully Broken Armour"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/EndgameRune4.webp"
  },
  "ancient rune of prowess": {
    "name": "Ancient Rune of Prowess",
    "kind": "rune",
    "mods": [
      "Spears: 30% chance when you gain a Charge to gain an additional Charge"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/EndgameRune5.webp"
  },
  "ancient rune of control": {
    "name": "Ancient Rune of Control",
    "kind": "rune",
    "mods": [
      "Quarterstaves: 50% increased Immobilisation Buildup"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/EndgameRune6.webp"
  },
  "ancient rune of discovery": {
    "name": "Ancient Rune of Discovery",
    "kind": "rune",
    "mods": [
      "Staves: 30% chance to create an additional Remnant"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/EndgameRune7.webp"
  },
  "ancient rune of decay": {
    "name": "Ancient Rune of Decay",
    "kind": "rune",
    "mods": [
      "Wands: 25% increased Withered Magnitude"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/EndgameRune8.webp"
  },
  "ancient rune of witchcraft": {
    "name": "Ancient Rune of Witchcraft",
    "kind": "rune",
    "mods": [
      "Foci: 40% increased Area of Effect of Curses"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/EndgameRune9.webp"
  },
  "ancient rune of the horde": {
    "name": "Ancient Rune of the Horde",
    "kind": "rune",
    "mods": [
      "Sceptres: Minions have 8% increased Attack and Cast Speed"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/EndgameRune10.webp"
  },
  "ancient rune of animosity": {
    "name": "Ancient Rune of Animosity",
    "kind": "rune",
    "mods": [
      "Talismans: Gain 2 Druidic Prowess when you Heavy Stun a Rare or Unique Enemy"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/EndgameRune11.webp"
  },
  "ancient rune of detonation": {
    "name": "Ancient Rune of Detonation",
    "kind": "rune",
    "mods": [
      "Crossbows: Grenades have 10% chance to activate a second time"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/EndgameRune12.webp"
  },
  "ancient rune of retaliation": {
    "name": "Ancient Rune of Retaliation",
    "kind": "rune",
    "mods": [
      "Shields: 8% increased Attack Speed if you have Blocked Recently"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/EndgameRune13.webp"
  },
  "rune of vitality": {
    "name": "Rune of Vitality",
    "kind": "rune",
    "mods": [
      "Weapon: +80 to maximum Life",
      "Shields: Recover 15 Life when you Block"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/EarlyMythicRune1.webp"
  },
  "rune of the hunt": {
    "name": "Rune of the Hunt",
    "kind": "rune",
    "mods": [
      "Boots: 8% increased Movement Speed while Sprinting",
      "Sceptres: Companions deal 30% increased Damage"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/EarlyMythicRune2.webp"
  },
  "rune of liberation": {
    "name": "Rune of Liberation",
    "kind": "rune",
    "mods": [
      "Weapon: +1 Charm Slots",
      "Boots: +0.3 metres to Dodge Roll distance"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/EarlyMythicRune3.webp"
  },
  "rune of culmination": {
    "name": "Rune of Culmination",
    "kind": "rune",
    "mods": [
      "Gloves: 50% chance to build an additional Combo on Hit",
      "One Hand Mace or Quarterstaff: Rolls only the minimum or maximum Damage value for Physical Damage"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/EarlyMythicRune4.webp"
  },
  "rune of renown": {
    "name": "Rune of Renown",
    "kind": "rune",
    "mods": [
      "Gloves: 50% increased Glory generation",
      "Caster Weapon: Archon recovery period expires 30% faster"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/EarlyMythicRune5.webp"
  },
  "rune of accumulation": {
    "name": "Rune of Accumulation",
    "kind": "rune",
    "mods": [
      "Gloves: Gain 3 Life per Enemy Hit with Attacks, Gain 1 Mana per Enemy Hit with Attacks",
      "Crossbow, Bow or Spear: On Hitting an enemy, gains maximum added Cold damage equal to the enemy's Power for 20 seconds, up to a total of 32"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/EarlyMythicRune6.webp"
  },
  "rune of foundations": {
    "name": "Rune of Foundations",
    "kind": "rune",
    "mods": [
      "Body Armours: +30 to Armour, +30 to Evasion Rating, +10 to maximum Energy Shield"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/EarlyMythicRune7.webp"
  },
  "rune of the prism": {
    "name": "Rune of the Prism",
    "kind": "rune",
    "mods": [
      "Body Armours: -10% to all Maximum Elemental Resistances, +20% to all Elemental Resistances"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/EarlyMythicRune8.webp"
  },
  "rune of the blossom": {
    "name": "Rune of the Blossom",
    "kind": "rune",
    "mods": [
      "Body Armours: +50 to Spirit, -1 to Spirit per 2 Levels"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/EarlyMythicRune9.webp"
  },
  "rune of consistency": {
    "name": "Rune of Consistency",
    "kind": "rune",
    "mods": [
      "Helmets: 200% increased Critical Hit Chance, You have no Critical Damage Bonus",
      "Caster Weapon: 50% increased Spell Damage while your Companion is in your Presence"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/EarlyMythicRune10.webp"
  },
  "rune of reach": {
    "name": "Rune of Reach",
    "kind": "rune",
    "mods": [
      "Helmets: Remnants you create have 15% increased effect",
      "Wand or Staff: Remnants you create have 25% reduced effect, Remnants can be collected from 50% further away"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/EarlyMythicRune11.webp"
  },
  "rune of vital flame": {
    "name": "Rune of Vital Flame",
    "kind": "rune",
    "mods": [
      "One Hand Mace, Two Hand Mace or Talisman: Adds 13 to 16 Fire Damage, 15% of Skill Mana Costs Converted to Life Costs"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/EarlyMythicRune12.webp"
  },
  "rune of confrontation": {
    "name": "Rune of Confrontation",
    "kind": "rune",
    "mods": [
      "Quarterstaff or Spear: Gain 4 Rage on Melee Hit, -10 to Maximum Rage"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/EarlyMythicRune13.webp"
  },
  "ancient rune of extraction": {
    "name": "Ancient Rune of Extraction",
    "kind": "rune",
    "mods": [
      "Daggers: 30% Surpassing chance to extract an additional Impale"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/EndgameRune1.webp"
  },
  "ancient rune of blades": {
    "name": "Ancient Rune of Blades",
    "kind": "rune",
    "mods": [
      "Sword: 20% reduced Movement Speed Penalty while Readied"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/EndgameRune2.webp"
  },
  "ancient rune of mechanism": {
    "name": "Ancient Rune of Mechanism",
    "kind": "rune",
    "mods": [
      "Traps: Traps have 15% Surpassing Chance to Rearm"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/EndgameRune3.webp"
  },
  "serle s triumph": {
    "name": "Serle's Triumph",
    "kind": "rune",
    "mods": [
      "All Equipment: +1 Suffix Modifier allowed, local maximum mods allowed + [1]"
    ],
    "enchants": [
      "Socket-bound"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/GameWarpRune2.webp"
  },
  "cadigan s epiphany": {
    "name": "Cadigan's Epiphany",
    "kind": "rune",
    "mods": [
      "Gloves: Destroys all Augment Sockets on the item to create a Jewel Socket"
    ],
    "enchants": [
      "Socket-bound"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/GameWarpRune3.webp"
  },
  "astrid s creativity": {
    "name": "Astrid's Creativity",
    "kind": "rune",
    "mods": [
      "All Equipment: Can have 1 additional Crafted Modifiers"
    ],
    "enchants": [
      "Socket-bound"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/GameWarpRune1.webp"
  },
  "uhtred s sidereus": {
    "name": "Uhtred's Sidereus",
    "kind": "rune",
    "mods": [
      "Boots: Can roll Chronomancy modifiers"
    ],
    "enchants": [
      "Socket-bound"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/GameWarpRuneTime.webp"
  },
  "kolr s hunt": {
    "name": "Kolr's Hunt",
    "kind": "rune",
    "mods": [
      "Gloves: Can roll Marksman modifiers"
    ],
    "enchants": [
      "Socket-bound"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/GameWarpRuneDex.webp"
  },
  "vorana s carnage": {
    "name": "Vorana's Carnage",
    "kind": "rune",
    "mods": [
      "Helmets: Can roll Berserking modifiers"
    ],
    "enchants": [
      "Socket-bound"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/GameWarpRunePhysical.webp"
  },
  "thrud s might": {
    "name": "Thrud's Might",
    "kind": "rune",
    "mods": [
      "Weapon: Can roll Destruction modifiers"
    ],
    "enchants": [
      "Socket-bound"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/GameWarpRuneFire.webp"
  },
  "medved s tending": {
    "name": "Medved's Tending",
    "kind": "rune",
    "mods": [
      "Body Armours: Can roll Soul modifiers"
    ],
    "enchants": [
      "Socket-bound"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/GameWarpRuneCold.webp"
  },
  "katla s gloom": {
    "name": "Katla's Gloom",
    "kind": "rune",
    "mods": [
      "Gloves: Can roll Decay modifiers"
    ],
    "enchants": [
      "Socket-bound"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/GameWarpRuneChaos.webp"
  },
  "aldur s legacy": {
    "name": "Aldur's Legacy",
    "kind": "rune",
    "mods": [
      "All Equipment: When socketed into a Unique Kalguuran or Ezomyte item, destroys the item to create a Rune imbued with that item's power"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/GameWarpRuneUnique.webp"
  },
  "legacy of bramblejack": {
    "name": "Legacy of Bramblejack",
    "kind": "rune",
    "mods": [
      "Body Armours: 250% of Melee Physical Damage taken reflected to Attacker"
    ],
    "enchants": [
      "Socket-bound"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/GameWarpRuneUniqueFragment.webp"
  },
  "legacy of blackbraid": {
    "name": "Legacy of Blackbraid",
    "kind": "rune",
    "mods": [
      "Body Armours: +50% of Armour also applies to Elemental Damage"
    ],
    "enchants": [
      "Socket-bound"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/GameWarpRuneUniqueFragment.webp"
  },
  "legacy of edyrn s tusks": {
    "name": "Legacy of Edyrn's Tusks",
    "kind": "rune",
    "mods": [
      "Body Armours: 120 to 160 Physical Thorns damage"
    ],
    "enchants": [
      "Socket-bound"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/GameWarpRuneUniqueFragment.webp"
  },
  "legacy of kingsguard": {
    "name": "Legacy of Kingsguard",
    "kind": "rune",
    "mods": [
      "Body Armours: Recover 5% of maximum Life for each Endurance Charge consumed"
    ],
    "enchants": [
      "Socket-bound"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/GameWarpRuneUniqueFragment.webp"
  },
  "legacy of bristleboar": {
    "name": "Legacy of Bristleboar",
    "kind": "rune",
    "mods": [
      "Body Armours: Every Rage also grants 1 Life Regeneration per second, Gain 5 Rage when Hit by an Enemy"
    ],
    "enchants": [
      "Socket-bound"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/GameWarpRuneUniqueFragment.webp"
  },
  "legacy of foxshade": {
    "name": "Legacy of Foxshade",
    "kind": "rune",
    "mods": [
      "Body Armours: 10% increased Movement Speed when on Full Life, 100% increased Evasion Rating when on Full Life"
    ],
    "enchants": [
      "Socket-bound"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/GameWarpRuneUniqueFragment.webp"
  },
  "legacy of ashrend": {
    "name": "Legacy of Ashrend",
    "kind": "rune",
    "mods": [
      "Body Armours: Cannot be Ignited, -10 Physical Damage taken from Attack Hits"
    ],
    "enchants": [
      "Socket-bound"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/GameWarpRuneUniqueFragment.webp"
  },
  "legacy of briskwrap": {
    "name": "Legacy of Briskwrap",
    "kind": "rune",
    "mods": [
      "Body Armours: Gain Deflection Rating equal to 30% of Evasion Rating"
    ],
    "enchants": [
      "Socket-bound"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/GameWarpRuneUniqueFragment.webp"
  },
  "legacy of the unleashed": {
    "name": "Legacy of The Unleashed",
    "kind": "rune",
    "mods": [
      "Body Armours: 20% of Damage taken from Hits bypasses Energy Shield if Energy Shield is below half"
    ],
    "enchants": [
      "Socket-bound"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/GameWarpRuneUniqueFragment.webp"
  },
  "legacy of horns of brynden": {
    "name": "Legacy of Horns of Brynden",
    "kind": "rune",
    "mods": [
      "Helmets: Every Rage also grants 1% increased Armour, Gain 1 Rage on Melee Hit"
    ],
    "enchants": [
      "Socket-bound"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/GameWarpRuneUniqueFragment.webp"
  },
  "legacy of wings of caelyn": {
    "name": "Legacy of Wings of Caelyn",
    "kind": "rune",
    "mods": [
      "Helmets: Gain 1 Rage on Melee Hit, Every Rage also grants 1% increased Stun Threshold"
    ],
    "enchants": [
      "Socket-bound"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/GameWarpRuneUniqueFragment.webp"
  },
  "legacy of ezomyte peak": {
    "name": "Legacy of Ezomyte Peak",
    "kind": "rune",
    "mods": [
      "Helmets: 15% increased Area of Effect, Unwavering Stance"
    ],
    "enchants": [
      "Socket-bound"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/GameWarpRuneUniqueFragment.webp"
  },
  "legacy of deidbell": {
    "name": "Legacy of Deidbell",
    "kind": "rune",
    "mods": [
      "Helmets: Warcries Explode Corpses dealing 10% of their Life as Physical Damage"
    ],
    "enchants": [
      "Socket-bound"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/GameWarpRuneUniqueFragment.webp"
  },
  "legacy of elevore": {
    "name": "Legacy of Elevore",
    "kind": "rune",
    "mods": [
      "Helmets: Use a Random Charm when you Deflect a Hit"
    ],
    "enchants": [
      "Socket-bound"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/GameWarpRuneUniqueFragment.webp"
  },
  "legacy of starkonja s head": {
    "name": "Legacy of Starkonja's Head",
    "kind": "rune",
    "mods": [
      "Helmets: 100% increased Global Evasion Rating when on Low Life, 5% of Damage from Hits is taken from your Damageable Companion's Life before you"
    ],
    "enchants": [
      "Socket-bound"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/GameWarpRuneUniqueFragment.webp"
  },
  "legacy of crown of thorns": {
    "name": "Legacy of Crown of Thorns",
    "kind": "rune",
    "mods": [
      "Helmets: Pain Attunement"
    ],
    "enchants": [
      "Socket-bound"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/GameWarpRuneUniqueFragment.webp"
  },
  "legacy of greymake": {
    "name": "Legacy of Greymake",
    "kind": "rune",
    "mods": [
      "Helmets: +50 to all Attributes"
    ],
    "enchants": [
      "Socket-bound"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/GameWarpRuneUniqueFragment.webp"
  },
  "legacy of erian s cobble": {
    "name": "Legacy of Erian's Cobble",
    "kind": "rune",
    "mods": [
      "Helmets: +30 to Accuracy Rating, +10 to maximum Life, +10 to maximum Mana, 10% increased Rarity of Items found, 10% increased Critical Hit Chance, +5 to all Attributes, +5% to all Elemental Resistances, 3 Life Regeneration per second"
    ],
    "enchants": [
      "Socket-bound"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/GameWarpRuneUniqueFragment.webp"
  },
  "legacy of the smiling knight": {
    "name": "Legacy of The Smiling Knight",
    "kind": "rune",
    "mods": [
      "Helmets: 50% chance to Aggravate Bleeding on targets you Critically Hit with Attacks"
    ],
    "enchants": [
      "Socket-bound"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/GameWarpRuneUniqueFragment.webp"
  },
  "legacy of the vile knight": {
    "name": "Legacy of The Vile Knight",
    "kind": "rune",
    "mods": [
      "Helmets: Deal 4% increased Damage with Hits to Rare or Unique Enemies for each second they've ever been in your Presence, up to a maximum of 200%"
    ],
    "enchants": [
      "Socket-bound"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/GameWarpRuneUniqueFragment.webp"
  },
  "legacy of northpaw": {
    "name": "Legacy of Northpaw",
    "kind": "rune",
    "mods": [
      "Gloves: Base Critical Hit Chance for Attacks with Weapons is 7%"
    ],
    "enchants": [
      "Socket-bound"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/GameWarpRuneUniqueFragment.webp"
  },
  "legacy of candlemaker": {
    "name": "Legacy of Candlemaker",
    "kind": "rune",
    "mods": [
      "Gloves: 40% increased Fire Damage, Flammability Magnitude is doubled"
    ],
    "enchants": [
      "Socket-bound"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/GameWarpRuneUniqueFragment.webp"
  },
  "legacy of deathblow": {
    "name": "Legacy of Deathblow",
    "kind": "rune",
    "mods": [
      "Gloves: Culling Strike"
    ],
    "enchants": [
      "Socket-bound"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/GameWarpRuneUniqueFragment.webp"
  },
  "legacy of legionstride": {
    "name": "Legacy of Legionstride",
    "kind": "rune",
    "mods": [
      "Boots: +10% to Block chance"
    ],
    "enchants": [
      "Socket-bound"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/GameWarpRuneUniqueFragment.webp"
  },
  "legacy of trampletoe": {
    "name": "Legacy of Trampletoe",
    "kind": "rune",
    "mods": [
      "Boots: Deal 10% of Overkill damage to enemies within 2 metres of the enemy killed"
    ],
    "enchants": [
      "Socket-bound"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/GameWarpRuneUniqueFragment.webp"
  },
  "legacy of briarpatch": {
    "name": "Legacy of Briarpatch",
    "kind": "rune",
    "mods": [
      "Boots: +15% to Thorns Critical Hit Chance"
    ],
    "enchants": [
      "Socket-bound"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/GameWarpRuneUniqueFragment.webp"
  },
  "legacy of bushwhack": {
    "name": "Legacy of Bushwhack",
    "kind": "rune",
    "mods": [
      "Boots: Physical Damage is Pinning"
    ],
    "enchants": [
      "Socket-bound"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/GameWarpRuneUniqueFragment.webp"
  },
  "legacy of wanderlust": {
    "name": "Legacy of Wanderlust",
    "kind": "rune",
    "mods": [
      "Boots: 66% reduced Slowing Potency of Debuffs on You"
    ],
    "enchants": [
      "Socket-bound"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/GameWarpRuneUniqueFragment.webp"
  },
  "legacy of the knight errant": {
    "name": "Legacy of The Knight-errant",
    "kind": "rune",
    "mods": [
      "Boots: Iron Reflexes"
    ],
    "enchants": [
      "Socket-bound"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/GameWarpRuneUniqueFragment.webp"
  },
  "legacy of obern s bastion": {
    "name": "Legacy of Obern's Bastion",
    "kind": "rune",
    "mods": [
      "Boots: 200% increased Stun Recovery"
    ],
    "enchants": [
      "Socket-bound"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/GameWarpRuneUniqueFragment.webp"
  },
  "legacy of dionadair": {
    "name": "Legacy of Dionadair",
    "kind": "rune",
    "mods": [
      "Shields: Stun Threshold is Doubled while Blocking"
    ],
    "enchants": [
      "Socket-bound"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/GameWarpRuneUniqueFragment.webp"
  },
  "legacy of wulfsbane": {
    "name": "Legacy of Wulfsbane",
    "kind": "rune",
    "mods": [
      "Shields: Intimidate Enemies on Block for 8 seconds"
    ],
    "enchants": [
      "Socket-bound"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/GameWarpRuneUniqueFragment.webp"
  },
  "legacy of chernobog s pillar": {
    "name": "Legacy of Chernobog's Pillar",
    "kind": "rune",
    "mods": [
      "Shields: Gain 1% of damage as Fire damage per 2% Chance to Block"
    ],
    "enchants": [
      "Socket-bound"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/GameWarpRuneUniqueFragment.webp"
  },
  "legacy of alkem eira": {
    "name": "Legacy of Alkem Eira",
    "kind": "rune",
    "mods": [
      "Shields: 30% of damage Blocked is Recouped as Mana"
    ],
    "enchants": [
      "Socket-bound"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/GameWarpRuneUniqueFragment.webp"
  },
  "legacy of oaksworn": {
    "name": "Legacy of Oaksworn",
    "kind": "rune",
    "mods": [
      "Shields: 50% increased Life Regeneration rate"
    ],
    "enchants": [
      "Socket-bound"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/GameWarpRuneUniqueFragment.webp"
  },
  "legacy of dunkelhalt": {
    "name": "Legacy of Dunkelhalt",
    "kind": "rune",
    "mods": [
      "Bucklers: 50% increased Parried Debuff Magnitude"
    ],
    "enchants": [
      "Socket-bound"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/GameWarpRuneUniqueFragment.webp"
  },
  "legacy of rondel de ezo": {
    "name": "Legacy of Rondel de Ezo",
    "kind": "rune",
    "mods": [
      "Bucklers: Curse Enemies with Enfeeble on Block"
    ],
    "enchants": [
      "Socket-bound"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/GameWarpRuneUniqueFragment.webp"
  },
  "legacy of brynhand s mark": {
    "name": "Legacy of Brynhand's Mark",
    "kind": "rune",
    "mods": [
      "One Hand Maces: Causes Double Stun Buildup"
    ],
    "enchants": [
      "Socket-bound"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/GameWarpRuneUniqueFragment.webp"
  },
  "legacy of trenchtimbre": {
    "name": "Legacy of Trenchtimbre",
    "kind": "rune",
    "mods": [
      "One Hand Maces: Increases and Reductions to Minion Attack Speed also affect you"
    ],
    "enchants": [
      "Socket-bound"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/GameWarpRuneUniqueFragment.webp"
  },
  "legacy of mj lner": {
    "name": "Legacy of Mjölner",
    "kind": "rune",
    "mods": [
      "One Hand Maces: +200 Intelligence Requirement, +3 to Level of all Lightning Skills"
    ],
    "enchants": [
      "Socket-bound"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/GameWarpRuneUniqueFragment.webp"
  },
  "legacy of twisted empyrean": {
    "name": "Legacy of Twisted Empyrean",
    "kind": "rune",
    "mods": [
      "Two Hand Maces: Attacks with this Weapon have Added Cold Damage equal to 6% to 10% of maximum Mana"
    ],
    "enchants": [
      "Socket-bound"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/GameWarpRuneUniqueFragment.webp"
  },
  "legacy of hoghunt": {
    "name": "Legacy of Hoghunt",
    "kind": "rune",
    "mods": [
      "Two Hand Maces: +3% to Critical Hit Chance, Maim on Critical Hit"
    ],
    "enchants": [
      "Socket-bound"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/GameWarpRuneUniqueFragment.webp"
  },
  "legacy of hrimnor s hymn": {
    "name": "Legacy of Hrimnor's Hymn",
    "kind": "rune",
    "mods": [
      "Two Hand Maces: 40% Surpassing chance for Slam Skills you use yourself to cause an Aftershock"
    ],
    "enchants": [
      "Socket-bound"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/GameWarpRuneUniqueFragment.webp"
  },
  "legacy of brain rattler": {
    "name": "Legacy of Brain Rattler",
    "kind": "rune",
    "mods": [
      "Two Hand Maces: All damage with this Weapon causes Electrocution buildup"
    ],
    "enchants": [
      "Socket-bound"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/GameWarpRuneUniqueFragment.webp"
  },
  "legacy of lifesprig": {
    "name": "Legacy of Lifesprig",
    "kind": "rune",
    "mods": [
      "Wands: After spending 200 mana your next Plant skill will be Overgrown"
    ],
    "enchants": [
      "Socket-bound"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/GameWarpRuneUniqueFragment.webp"
  },
  "legacy of duality": {
    "name": "Legacy of Duality",
    "kind": "rune",
    "mods": [
      "Quarterstaves: Gain 250 Guard for 0.5 seconds per Combo expended when using Skills"
    ],
    "enchants": [
      "Socket-bound"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/GameWarpRuneUniqueFragment.webp"
  },
  "legacy of tyranny s grip": {
    "name": "Legacy of Tyranny's Grip",
    "kind": "rune",
    "mods": [
      "Spears: Strikes deal Splash Damage"
    ],
    "enchants": [
      "Socket-bound"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/GameWarpRuneUniqueFragment.webp"
  },
  "legacy of the sentry": {
    "name": "Legacy of The Sentry",
    "kind": "rune",
    "mods": [
      "Quarterstaves: Adds 23 to 34 Fire damage to Attacks, 100% increased Flammability Magnitude"
    ],
    "enchants": [
      "Socket-bound"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/GameWarpRuneUniqueFragment.webp"
  },
  "legacy of adonia s ego": {
    "name": "Legacy of Adonia's Ego",
    "kind": "rune",
    "mods": [
      "Wands: +1 to Maximum Power Charges"
    ],
    "enchants": [
      "Socket-bound"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/GameWarpRuneUniqueFragment.webp"
  },
  "legacy of cursecarver": {
    "name": "Legacy of Cursecarver",
    "kind": "rune",
    "mods": [
      "Wands: +3 to Level of all Curse Skills"
    ],
    "enchants": [
      "Socket-bound"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/GameWarpRuneUniqueFragment.webp"
  },
  "legacy of dusk vigil": {
    "name": "Legacy of Dusk Vigil",
    "kind": "rune",
    "mods": [
      "Staves: Gain 30% of Physical Damage as Extra Fire Damage"
    ],
    "enchants": [
      "Socket-bound"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/GameWarpRuneUniqueFragment.webp"
  },
  "legacy of the blood thorn": {
    "name": "Legacy of The Blood Thorn",
    "kind": "rune",
    "mods": [
      "Quarterstaves: Adds 10 to 17 Physical Damage"
    ],
    "enchants": [
      "Socket-bound"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/GameWarpRuneUniqueFragment.webp"
  },
  "legacy of quill rain": {
    "name": "Legacy of Quill Rain",
    "kind": "rune",
    "mods": [
      "Bows: 50% increased Attack Speed, 20% less Attack Damage"
    ],
    "enchants": [
      "Socket-bound"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/GameWarpRuneUniqueFragment.webp"
  },
  "legacy of ironbound": {
    "name": "Legacy of Ironbound",
    "kind": "rune",
    "mods": [
      "Bows: Hits with this weapon have 1 to 3 Added Physical Damage per 1% Block Chance"
    ],
    "enchants": [
      "Socket-bound"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/GameWarpRuneUniqueFragment.webp"
  },
  "legacy of amor mandragora": {
    "name": "Legacy of Amor Mandragora",
    "kind": "rune",
    "mods": [
      "Talismans: Gain 1 Druidic Prowess for every 20 total Rage spent"
    ],
    "enchants": [
      "Socket-bound"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/GameWarpRuneUniqueFragment.webp"
  },
  "legacy of spiteful floret": {
    "name": "Legacy of Spiteful Floret",
    "kind": "rune",
    "mods": [
      "Talismans: Every 5 Rage also grants 5% of Damage taken Recouped as Life"
    ],
    "enchants": [
      "Socket-bound"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/GameWarpRuneUniqueFragment.webp"
  },
  "legacy of svalinn": {
    "name": "Legacy of Svalinn",
    "kind": "rune",
    "mods": [
      "Shields: Chance to Block Damage is Lucky, You take 20% of damage from Blocked Hits"
    ],
    "enchants": [
      "Socket-bound"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/GameWarpRuneUniqueFragment.webp"
  },
  "legacy of keeper of the arc": {
    "name": "Legacy of Keeper of the Arc",
    "kind": "rune",
    "mods": [
      "Helmets: Runic Influx"
    ],
    "enchants": [
      "Socket-bound"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/GameWarpRuneUniqueFragment.webp"
  },
  "legacy of olrovasara": {
    "name": "Legacy of Olrovasara",
    "kind": "rune",
    "mods": [
      "One Hand Maces: On Hitting an enemy, gains maximum added Lightning damage equal tothe enemy's Power for 20 seconds, up to a total of 120"
    ],
    "enchants": [
      "Socket-bound"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/GameWarpRuneUniqueFragment.webp"
  },
  "legacy of eyes of the runefather": {
    "name": "Legacy of Eyes of the Runefather",
    "kind": "rune",
    "mods": [
      "Shields: Off-hand Hits inflict Runefather's Challenge"
    ],
    "enchants": [
      "Socket-bound"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/GameWarpRuneUniqueFragment.webp"
  },
  "legacy of serle s grit": {
    "name": "Legacy of Serle's Grit",
    "kind": "rune",
    "mods": [
      "One Hand Maces: Maximum Quality is 40%"
    ],
    "enchants": [
      "Socket-bound"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/GameWarpRuneUniqueFragment.webp"
  },
  "legacy of runeseeker s call": {
    "name": "Legacy of Runeseeker's Call",
    "kind": "rune",
    "mods": [
      "Wands: 65% increased effect of Socketed Runes"
    ],
    "enchants": [
      "Socket-bound"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/GameWarpRuneUniqueFragment.webp"
  },
  "legacy of facebreaker": {
    "name": "Legacy of Facebreaker",
    "kind": "rune",
    "mods": [
      "Gloves: +1 to Armour per Strength"
    ],
    "enchants": [
      "Socket-bound"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/GameWarpRuneUniqueFragment.webp"
  },
  "legacy of winter s bite": {
    "name": "Legacy of Winter's Bite",
    "kind": "rune",
    "mods": [
      "Daggers: Treat Cold Damage as though it was Physical for determining Impale Magnitude"
    ],
    "enchants": [
      "Socket-bound"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/GameWarpRuneUniqueFragment.webp"
  },
  "legacy of shiversting": {
    "name": "Legacy of Shiversting",
    "kind": "rune",
    "mods": [
      "Two Hand Swords: Cannot be Frozen"
    ],
    "enchants": [
      "Socket-bound"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/GameWarpRuneUniqueFragment.webp"
  },
  "legacy of greentusk": {
    "name": "Legacy of Greentusk",
    "kind": "rune",
    "mods": [
      "One Hand Swords: Parried Debuff lasts for an additional +1 second"
    ],
    "enchants": [
      "Socket-bound"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/GameWarpRuneUniqueFragment.webp"
  },
  "legacy of bluetongue": {
    "name": "Legacy of Bluetongue",
    "kind": "rune",
    "mods": [
      "One Hand Swords: 75% increased Damage while on Low Mana"
    ],
    "enchants": [
      "Socket-bound"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/GameWarpRuneUniqueFragment.webp"
  },
  "legacy of redbeak": {
    "name": "Legacy of Redbeak",
    "kind": "rune",
    "mods": [
      "One Hand Swords: 75% increased Damage while on Low Life"
    ],
    "enchants": [
      "Socket-bound"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/GameWarpRuneUniqueFragment.webp"
  },
  "legacy of aegis aurora": {
    "name": "Legacy of Aegis Aurora",
    "kind": "rune",
    "mods": [
      "Shields: +5% Chance to Block"
    ],
    "enchants": [
      "Socket-bound"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/GameWarpRuneUniqueFragment.webp"
  },
  "legacy of the fallen formation": {
    "name": "Legacy of The Fallen Formation",
    "kind": "rune",
    "mods": [
      "Body Armours: Allies in your Presence Regenerate Life equal to 2% of your maximum Life per second, Allies in your Presence Regenerate Mana equal to 2% of your maximum Mana per second"
    ],
    "enchants": [
      "Socket-bound"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/GameWarpRuneUniqueFragment.webp"
  },
  "legacy of seske s spoon": {
    "name": "Legacy of Seske's Spoon",
    "kind": "rune",
    "mods": [
      "Daggers: Hits Daze enemies that are on full life"
    ],
    "enchants": [
      "Socket-bound"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/GameWarpRuneUniqueFragment.webp"
  },
  "legacy of ervig s cane": {
    "name": "Legacy of Ervig's Cane",
    "kind": "rune",
    "mods": [
      "Staves: Enemies you Heavy Stun are permanently Crushed"
    ],
    "enchants": [
      "Socket-bound"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/GameWarpRuneUniqueFragment.webp"
  },
  "legacy of gatecrasher": {
    "name": "Legacy of Gatecrasher",
    "kind": "rune",
    "mods": [
      "Crossbows: Physical Damage from Hits also Contributes to Shock Chance"
    ],
    "enchants": [
      "Socket-bound"
    ],
    "icon": "https://cdn.poe2db.tw/image/Art/2DItems/Currency/Expedition2/GameWarpRuneUniqueFragment.webp"
  }
};
  return { AUGMENTS_BY_NAME };
});
