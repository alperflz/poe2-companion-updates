(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.PoeCraftingData = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const DATASET_MANIFEST = {
    datasetVersion: '2026.12-craft-r1',
    modifierDatasetVersion: '2026.12-mod-r1',
    currencyRulesVersion: 'V1',
    omenRulesVersion: 'V1',
    gamePatch: 'PoE 2 · Conquerors of Wraeclast (0.4)',
    schemaVersion: 1,
    lastVerified: '2026-12-26',
    sources: [
      { name: 'Grinding Gear Games Official Docs & Exchange API', url: 'https://www.pathofexile.com/developer/docs', type: 'official', license: 'Public API / Docs' },
      { name: 'PoE2DB Modifiers & Currency Reference', url: 'https://poe2db.tw/us/Modifiers', type: 'secondary', license: 'Reference metadata' },
      { name: 'PoE2 Wiki Mechanics Reference', url: 'https://www.poe2wiki.net/', type: 'secondary', license: 'CC BY-SA 4.0' },
      { name: 'Craft of Exile PoE2 Methodology', url: 'https://www.craftofexile.com/?game=poe2', type: 'methodology', license: 'Conceptual workflow reference only' }
    ]
  };

  // PoE 2 verified affix capacities per item class & rarity
  const ITEM_CLASS_CAPACITIES = {
    _defaultEquipment: { maxPrefixMagic: 1, maxSuffixMagic: 1, maxPrefixRare: 3, maxSuffixRare: 3, maxSockets: 2, supportsRare: true, supportsDesecrate: true },
    'One Hand Swords': { maxPrefixMagic: 1, maxSuffixMagic: 1, maxPrefixRare: 3, maxSuffixRare: 3, maxSockets: 2, supportsRare: true, supportsDesecrate: true, category: 'weapon_melee' },
    'Two Hand Swords': { maxPrefixMagic: 1, maxSuffixMagic: 1, maxPrefixRare: 3, maxSuffixRare: 3, maxSockets: 3, supportsRare: true, supportsDesecrate: true, category: 'weapon_2h' },
    'One Hand Axes': { maxPrefixMagic: 1, maxSuffixMagic: 1, maxPrefixRare: 3, maxSuffixRare: 3, maxSockets: 2, supportsRare: true, supportsDesecrate: true, category: 'weapon_melee' },
    'Two Hand Axes': { maxPrefixMagic: 1, maxSuffixMagic: 1, maxPrefixRare: 3, maxSuffixRare: 3, maxSockets: 3, supportsRare: true, supportsDesecrate: true, category: 'weapon_2h' },
    'One Hand Maces': { maxPrefixMagic: 1, maxSuffixMagic: 1, maxPrefixRare: 3, maxSuffixRare: 3, maxSockets: 2, supportsRare: true, supportsDesecrate: true, category: 'weapon_melee' },
    'Two Hand Maces': { maxPrefixMagic: 1, maxSuffixMagic: 1, maxPrefixRare: 3, maxSuffixRare: 3, maxSockets: 3, supportsRare: true, supportsDesecrate: true, category: 'weapon_2h' },
    'Bows': { maxPrefixMagic: 1, maxSuffixMagic: 1, maxPrefixRare: 3, maxSuffixRare: 3, maxSockets: 2, supportsRare: true, supportsDesecrate: true, category: 'weapon_bow' },
    'Crossbows': { maxPrefixMagic: 1, maxSuffixMagic: 1, maxPrefixRare: 3, maxSuffixRare: 3, maxSockets: 2, supportsRare: true, supportsDesecrate: true, category: 'weapon_xbow' },
    'Staves': { maxPrefixMagic: 1, maxSuffixMagic: 1, maxPrefixRare: 3, maxSuffixRare: 3, maxSockets: 2, supportsRare: true, supportsDesecrate: true, category: 'weapon_caster' },
    'Quarterstaves': { maxPrefixMagic: 1, maxSuffixMagic: 1, maxPrefixRare: 3, maxSuffixRare: 3, maxSockets: 2, supportsRare: true, supportsDesecrate: true, category: 'weapon_melee' },
    'Wands': { maxPrefixMagic: 1, maxSuffixMagic: 1, maxPrefixRare: 3, maxSuffixRare: 3, maxSockets: 1, supportsRare: true, supportsDesecrate: true, category: 'weapon_caster' },
    'Sceptres': { maxPrefixMagic: 1, maxSuffixMagic: 1, maxPrefixRare: 3, maxSuffixRare: 3, maxSockets: 1, supportsRare: true, supportsDesecrate: true, category: 'weapon_minion' },
    'Daggers': { maxPrefixMagic: 1, maxSuffixMagic: 1, maxPrefixRare: 3, maxSuffixRare: 3, maxSockets: 2, supportsRare: true, supportsDesecrate: true, category: 'weapon_melee' },
    'Spears': { maxPrefixMagic: 1, maxSuffixMagic: 1, maxPrefixRare: 3, maxSuffixRare: 3, maxSockets: 2, supportsRare: true, supportsDesecrate: true, category: 'weapon_melee' },
    'Flails': { maxPrefixMagic: 1, maxSuffixMagic: 1, maxPrefixRare: 3, maxSuffixRare: 3, maxSockets: 2, supportsRare: true, supportsDesecrate: true, category: 'weapon_melee' },
    'Talismans': { maxPrefixMagic: 1, maxSuffixMagic: 1, maxPrefixRare: 3, maxSuffixRare: 3, maxSockets: 2, supportsRare: true, supportsDesecrate: true, category: 'weapon_melee' },
    'Quivers': { maxPrefixMagic: 1, maxSuffixMagic: 1, maxPrefixRare: 3, maxSuffixRare: 3, maxSockets: 0, supportsRare: true, supportsDesecrate: true, category: 'quiver' },
    'Shields': { maxPrefixMagic: 1, maxSuffixMagic: 1, maxPrefixRare: 3, maxSuffixRare: 3, maxSockets: 2, supportsRare: true, supportsDesecrate: true, category: 'shield' },
    'Bucklers': { maxPrefixMagic: 1, maxSuffixMagic: 1, maxPrefixRare: 3, maxSuffixRare: 3, maxSockets: 2, supportsRare: true, supportsDesecrate: true, category: 'shield' },
    'Foci': { maxPrefixMagic: 1, maxSuffixMagic: 1, maxPrefixRare: 3, maxSuffixRare: 3, maxSockets: 1, supportsRare: true, supportsDesecrate: true, category: 'focus' },
    'Body Armours': { maxPrefixMagic: 1, maxSuffixMagic: 1, maxPrefixRare: 3, maxSuffixRare: 3, maxSockets: 2, supportsRare: true, supportsDesecrate: true, category: 'armour_body' },
    'Helmets': { maxPrefixMagic: 1, maxSuffixMagic: 1, maxPrefixRare: 3, maxSuffixRare: 3, maxSockets: 2, supportsRare: true, supportsDesecrate: true, category: 'armour_helm' },
    'Gloves': { maxPrefixMagic: 1, maxSuffixMagic: 1, maxPrefixRare: 3, maxSuffixRare: 3, maxSockets: 2, supportsRare: true, supportsDesecrate: true, category: 'armour_gloves' },
    'Boots': { maxPrefixMagic: 1, maxSuffixMagic: 1, maxPrefixRare: 3, maxSuffixRare: 3, maxSockets: 2, supportsRare: true, supportsDesecrate: true, category: 'armour_boots' },
    'Rings': { maxPrefixMagic: 1, maxSuffixMagic: 1, maxPrefixRare: 3, maxSuffixRare: 3, maxSockets: 0, supportsRare: true, supportsDesecrate: true, category: 'jewellery' },
    'Amulets': { maxPrefixMagic: 1, maxSuffixMagic: 1, maxPrefixRare: 3, maxSuffixRare: 3, maxSockets: 0, supportsRare: true, supportsDesecrate: true, category: 'jewellery' },
    'Belts': { maxPrefixMagic: 1, maxSuffixMagic: 1, maxPrefixRare: 3, maxSuffixRare: 3, maxSockets: 0, supportsRare: true, supportsDesecrate: true, category: 'jewellery' },
    'Jewels': { maxPrefixMagic: 1, maxSuffixMagic: 1, maxPrefixRare: 2, maxSuffixRare: 2, maxSockets: 0, supportsRare: true, supportsDesecrate: true, category: 'jewel' },
    'Flasks': { maxPrefixMagic: 1, maxSuffixMagic: 1, maxPrefixRare: 1, maxSuffixRare: 1, maxSockets: 0, supportsRare: false, supportsDesecrate: false, category: 'flask' },
    'Charms': { maxPrefixMagic: 1, maxSuffixMagic: 1, maxPrefixRare: 1, maxSuffixRare: 1, maxSockets: 0, supportsRare: false, supportsDesecrate: false, category: 'charm' },
    'Waystones': { maxPrefixMagic: 1, maxSuffixMagic: 1, maxPrefixRare: 3, maxSuffixRare: 3, maxSockets: 0, supportsRare: true, supportsDesecrate: false, category: 'waystone' }
  };

  const SUMMARY_TR = {
    transmute: 'Normal bir eşyayı 1 rastgele stat ile Magic nadirliğine yükseltir.',
    greater_transmute: 'Normal eşyayı yüksek minimum mod seviyesi (mLvl >= 55) ile Magic yapar.',
    perfect_transmute: 'Normal eşyayı çok yüksek minimum mod seviyesi (mLvl >= 70) ile Magic yapar.',
    aug: '2\'den az statı olan Magic eşyaya 1 yeni stat ekler.',
    greater_aug: 'Magic eşyaya minimum mod seviyesi >= 55 tabanıyla 1 yeni stat ekler.',
    perfect_aug: 'Magic eşyaya minimum mod seviyesi >= 70 tabanıyla 1 yeni stat ekler.',
    regal: 'Magic eşyayı Rare yapar ve mevcutları bozmadan 1 rastgele stat ekler.',
    greater_regal: 'Magic eşyayı Rare yapar ve mLvl >= 35 tabanıyla 1 stat ekler.',
    perfect_regal: 'Magic eşyayı Rare yapar ve mLvl >= 50 tabanıyla 1 stat ekler (T1 garanti değildir).',
    alch: 'Normal bir eşyayı 4 rastgele stat ile Rare nadirliğine yükseltir.',
    exalted: 'Boş Prefix/Suffix slotu olan Rare eşyaya 1 rastgele yeni stat ekler.',
    greater_exalted: 'Rare eşyaya mLvl >= 35 tabanıyla 1 yeni stat ekler.',
    perfect_exalted: 'Rare eşyaya mLvl >= 50 tabanıyla 1 yeni stat ekler.',
    chaos: 'PoE 2 Chaos: Fractured olmayan 1 statı rastgele siler ve yerine 1 yeni stat ekler.',
    greater_chaos: 'PoE 2 Greater Chaos: 1 statı siler ve mLvl >= 35 tabanıyla yeni 1 stat ekler.',
    perfect_chaos: 'PoE 2 Perfect Chaos: 1 statı siler ve mLvl >= 50 tabanıyla yeni 1 stat ekler.',
    annul: 'Fractured olmayan rastgele 1 statı siler (Desecrated statlar için Omen of Light gerekir).',
    divine: 'Mevcut statların Tier\'ını değiştirmeden sayısal değerlerini kendi aralığında yeniden sallar.',
    fracturing: 'En az 4 statlı Rare eşyada 1 statı kalıcı olarak Fractured (kilitli) hale getirir (eşya başına 1 adet).',
    vaal: 'Eşyayı kalıcı olarak Corrupted yapar (Enchant/Soket/Stat değişimi); geri alınamaz.',
    chance: 'Normal eşyayı aynı tabandan Unique yapmayı dener veya eşyayı yok eder.',
    artificers: 'Eşya sınıfının izin verdiği maksimum sınıra kadar yeni Rün soketi açar.',
    whetstone: 'Fiziksel/Yakın Dövüş ve Yay sınıfı silahların Kalitesini %20\'ye kadar artırır.',
    scrap: 'Zırh, Kalkan ve Focus eşyalarının Kalitesini %20\'ye kadar artırır.',
    etcher: 'Wand, Staff ve Sceptre sınıfı büyü silahlarının Kalitesini %20\'ye kadar artırır.',
    bauble: 'Flask (İksir) eşyalarının Kalitesini %20\'ye kadar artırır.',
    hinekora_lock: 'Bir sonraki craft işleminin ne vereceğini önceden görmenizi sağlar; işlem uygulanınca tüketilir.',
    mirror: 'Unique veya Corrupted olmayan eşyanın değiştirilemez kopyasını oluşturur.',
    omen_sinistral_exaltation: 'Bir sonraki Exalted Orb\'un yalnızca Prefix stat eklemesini zorunlu kılar.',
    omen_dextral_exaltation: 'Bir sonraki Exalted Orb\'un yalnızca Suffix stat eklemesini zorunlu kılar.',
    omen_greater_exaltation: 'Bir sonraki Exalted Orb\'un (boş yer varsa) 2 stat birden eklemesini sağlar.',
    omen_homogenising_exaltation: 'Bir sonraki Exalted Orb\'un mevcut statlarla ortak etiket taşıyan bir stat eklemesini zorlar.',
    omen_catalysing_exaltation: 'Takıdaki Catalyst kalitesini tüketerek Exalted Orb sonucunu eşleşen etiketlere yönlendirir.',
    omen_sinistral_annulment: 'Bir sonraki Orb of Annulment\'ın yalnızca Prefix silmesini zorunlu kılar.',
    omen_dextral_annulment: 'Bir sonraki Orb of Annulment\'ın yalnızca Suffix silmesini zorunlu kılar.',
    omen_greater_annulment: 'Bir sonraki Orb of Annulment\'ın 1 yerine 2 stat birden silmesini sağlar.',
    omen_light: 'Bir sonraki Orb of Annulment\'ın yalnızca Desecrated statı silmesini zorunlu kılar (diğer statlar güvende kalır).',
    omen_whittling: 'Chaos Orb\'un en düşük gerekli Mod Seviyesine (mLvl) sahip statı silmesini sağlar (en düşük Tier değil). Yeni gelen slot tarafı kilitlenmez.',
    omen_sinistral_erasure: 'Chaos Orb\'un yalnızca Prefix bir statı silmesini zorunlu kılar; yeni stat boşalan slota gelir.',
    omen_dextral_erasure: 'Chaos Orb\'un yalnızca Suffix bir statı silmesini zorunlu kılar; yeni stat boşalan slota gelir.',
    omen_sinistral_coronation: 'Bir sonraki Regal Orb\'un yalnızca Prefix eklemesini sağlar.',
    omen_dextral_coronation: 'Bir sonraki Regal Orb\'un yalnızca Suffix eklemesini sağlar.',
    omen_homogenising_coronation: 'Bir sonraki Regal Orb\'u mevcut etiketlerle uyumlu stat eklemeye yönlendirir.',
    omen_sinistral_crystallisation: 'Perfect/Corrupted Essence\'ın mevcut statlardan yalnızca Prefix silmesini sağlar.',
    omen_dextral_crystallisation: 'Perfect/Corrupted Essence\'ın mevcut statlardan yalnızca Suffix silmesini sağlar.',
    omen_sinistral_necromancy: 'Bir sonraki Desecration kemiğinin Prefix Desecrated stat uygulamasını zorlar.',
    omen_dextral_necromancy: 'Bir sonraki Desecration kemiğinin Suffix Desecrated stat uygulamasını zorlar.',
    omen_abyssal_echoes: 'Well of Souls sunağında Desecrated seçeneklerini 1 kez yeniden görme hakkı verir.',
    omen_corruption: 'Vaal Orb kullanımında "Hiçbir şey değişmedi" sonucunu olasılık dışı bırakır.',
    omen_sanctification: 'Divine Orb\'un eşyayı Sanctified yapmasını sağlar (değerler normal sınırı aşabilir ancak eşya kilitlenir).',
    omen_blessed: 'Bir sonraki Divine Orb\'un eşyanın Implicit taban değerlerini de yeniden sallamasını sağlar.',
    omen_recombination: 'Recombination işleminde stat koruma şansını daha şanslı ağırlıklarla hesaplar.',
    gnawed_jawbone: 'Silah/Quiver için düşük seviye (mLvl 1–64) gizli Desecrated stat uygular.',
    preserved_jawbone: 'Silah/Quiver için standart (mLvl 1–100) gizli Desecrated stat uygular; Well of Souls\'ta 3 seçenek sunar.',
    ancient_jawbone: 'Silah/Quiver için yüksek tabanlı (mLvl 40+) gizli Desecrated stat uygular.',
    gnawed_rib: 'Zırh/Kalkan için düşük seviye (mLvl 1–64) gizli Desecrated stat uygular.',
    preserved_rib: 'Zırh/Kalkan için standart (mLvl 1–100) gizli Desecrated stat uygular.',
    ancient_rib: 'Zırh/Kalkan için yüksek tabanlı (mLvl 40+) gizli Desecrated stat uygular.',
    gnawed_collarbone: 'Yüzük/Kolye/Kemer için düşük seviye (mLvl 1–64) gizli Desecrated stat uygular.',
    preserved_collarbone: 'Yüzük/Kolye/Kemer için standart (mLvl 1–100) gizli Desecrated stat uygular.',
    ancient_collarbone: 'Yüzük/Kolye/Kemer için yüksek tabanlı (mLvl 40+) gizli Desecrated stat uygular.',
    preserved_cranium: 'Jewel için gizli Desecrated stat uygular; Well of Souls\'ta açılır.',
    runic_alloy: 'Conquerors özel rün/craft statları için Alloy materyali; kesin API ağırlığı yayınlanmamıştır.',
    celestial_alloy: 'Conquerors Celestial Alloy stat craftı; topluluk doğrulaması gerektiren kısmi veri.',
    sovereign_alloy: 'Conquerors Sovereign Alloy özel stat craftı.',
    perfect_flux: 'Conquerors Flux güçlendirme / infüzyon materyali.',
    vaal_catalysing_infuser: 'Özel Vaal / Conquerors katalizör infüzyon işlemi.',
    core_destabiliser: 'Özel Conquerors çekirdek (Core) manipülasyon işlemi.'
  };

  function getCapacityForItemClass(itemClass) {
    return ITEM_CLASS_CAPACITIES[itemClass] || ITEM_CLASS_CAPACITIES._defaultEquipment;
  }

  // Verified PoE 2 Crafting Currency Registry (PoE 2 mechanics — NO PoE1 Scour/Alt)
  const CURRENCIES = [
    {
      id: 'transmute', name: 'Orb of Transmutation', family: 'basic_upgrade', asset: '../assets/currency/transmute.png',
      supportedRarity: ['normal'], minModLevel: 1, addCount: 1, removeCount: 0, rarityTransition: 'magic',
      verificationStatus: 'Verified', summary: 'Upgrades a Normal item to Magic with 1 modifier.'
    },
    {
      id: 'greater_transmute', name: 'Greater Orb of Transmutation', family: 'basic_upgrade', asset: '../assets/currency/greater-orb-of-transmutation.png',
      supportedRarity: ['normal'], minModLevel: 55, addCount: 1, removeCount: 0, rarityTransition: 'magic',
      verificationStatus: 'Verified', summary: 'Upgrades Normal -> Magic with minimum modifier level floor.'
    },
    {
      id: 'perfect_transmute', name: 'Perfect Orb of Transmutation', family: 'basic_upgrade', asset: '../assets/currency/perfect-orb-of-transmutation.png',
      supportedRarity: ['normal'], minModLevel: 70, addCount: 1, removeCount: 0, rarityTransition: 'magic',
      verificationStatus: 'Verified', summary: 'Upgrades Normal -> Magic with high minimum modifier level floor.'
    },
    {
      id: 'aug', name: 'Orb of Augmentation', family: 'magic_add', asset: '../assets/currency/aug.png',
      supportedRarity: ['magic'], minModLevel: 1, addCount: 1, removeCount: 0, rarityTransition: null,
      verificationStatus: 'Verified', summary: 'Augments a Magic item (<2 mods) with 1 new modifier.'
    },
    {
      id: 'greater_aug', name: 'Greater Orb of Augmentation', family: 'magic_add', asset: '../assets/currency/greater-orb-of-augmentation.png',
      supportedRarity: ['magic'], minModLevel: 55, addCount: 1, removeCount: 0, rarityTransition: null,
      verificationStatus: 'Verified', summary: 'Augments Magic item with minimum modifier level floor.'
    },
    {
      id: 'perfect_aug', name: 'Perfect Orb of Augmentation', family: 'magic_add', asset: '../assets/currency/perfect-orb-of-augmentation.png',
      supportedRarity: ['magic'], minModLevel: 70, addCount: 1, removeCount: 0, rarityTransition: null,
      verificationStatus: 'Verified', summary: 'Augments Magic item with high minimum modifier level floor.'
    },
    {
      id: 'regal', name: 'Regal Orb', family: 'rarity_rare', asset: '../assets/currency/regal.png',
      supportedRarity: ['magic'], minModLevel: 1, addCount: 1, removeCount: 0, rarityTransition: 'rare',
      supportedOmens: ['omen_sinistral_coronation', 'omen_dextral_coronation', 'omen_homogenising_coronation'],
      verificationStatus: 'Verified', summary: 'Upgrades a Magic item to Rare and adds 1 random modifier.'
    },
    {
      id: 'greater_regal', name: 'Greater Regal Orb', family: 'rarity_rare', asset: '../assets/currency/greater-regal-orb.png',
      supportedRarity: ['magic'], minModLevel: 35, addCount: 1, removeCount: 0, rarityTransition: 'rare',
      supportedOmens: ['omen_sinistral_coronation', 'omen_dextral_coronation', 'omen_homogenising_coronation'],
      verificationStatus: 'Verified', summary: 'Upgrades Magic -> Rare and adds 1 modifier with >=35 mod level floor.'
    },
    {
      id: 'perfect_regal', name: 'Perfect Regal Orb', family: 'rarity_rare', asset: '../assets/currency/perfect-regal-orb.png',
      supportedRarity: ['magic'], minModLevel: 50, addCount: 1, removeCount: 0, rarityTransition: 'rare',
      supportedOmens: ['omen_sinistral_coronation', 'omen_dextral_coronation', 'omen_homogenising_coronation'],
      verificationStatus: 'Verified', summary: 'Upgrades Magic -> Rare and adds 1 modifier with >=50 mod level floor (not guaranteed T1).'
    },
    {
      id: 'alch', name: 'Orb of Alchemy', family: 'alch', asset: '../assets/currency/alch.png',
      supportedRarity: ['normal'], minModLevel: 1, addCount: 4, removeCount: 0, rarityTransition: 'rare',
      supportedOmens: ['omen_sinistral_alchemy', 'omen_dextral_alchemy'],
      verificationStatus: 'Verified', summary: 'Upgrades a Normal item to Rare with 4 modifiers.'
    },
    {
      id: 'exalted', name: 'Exalted Orb', family: 'exalt', asset: '../assets/currency/exalted.png',
      supportedRarity: ['rare'], minModLevel: 1, addCount: 1, removeCount: 0, rarityTransition: null,
      supportedOmens: ['omen_sinistral_exaltation', 'omen_dextral_exaltation', 'omen_greater_exaltation', 'omen_homogenising_exaltation', 'omen_catalysing_exaltation'],
      verificationStatus: 'Verified', summary: 'Adds 1 random explicit modifier to a Rare item with open affix slots.'
    },
    {
      id: 'greater_exalted', name: 'Greater Exalted Orb', family: 'exalt', asset: '../assets/currency/greater-exalted-orb.png',
      supportedRarity: ['rare'], minModLevel: 35, addCount: 1, removeCount: 0, rarityTransition: null,
      supportedOmens: ['omen_sinistral_exaltation', 'omen_dextral_exaltation', 'omen_greater_exaltation', 'omen_homogenising_exaltation', 'omen_catalysing_exaltation'],
      verificationStatus: 'Verified', summary: 'Adds 1 explicit modifier (mod level >=35 floor) to a Rare item.'
    },
    {
      id: 'perfect_exalted', name: 'Perfect Exalted Orb', family: 'exalt', asset: '../assets/currency/perfect-exalted-orb.png',
      supportedRarity: ['rare'], minModLevel: 50, addCount: 1, removeCount: 0, rarityTransition: null,
      supportedOmens: ['omen_sinistral_exaltation', 'omen_dextral_exaltation', 'omen_greater_exaltation', 'omen_homogenising_exaltation', 'omen_catalysing_exaltation'],
      verificationStatus: 'Verified', summary: 'Adds 1 explicit modifier (mod level >=50 floor) to a Rare item.'
    },
    {
      id: 'chaos', name: 'Chaos Orb', family: 'chaos', asset: '../assets/currency/chaos.png',
      supportedRarity: ['rare'], minModLevel: 1, addCount: 1, removeCount: 1, rarityTransition: null,
      supportedOmens: ['omen_whittling', 'omen_sinistral_erasure', 'omen_dextral_erasure'],
      verificationStatus: 'Verified', summary: 'PoE 2 Chaos: removes 1 random explicit modifier and adds 1 new random modifier.'
    },
    {
      id: 'greater_chaos', name: 'Greater Chaos Orb', family: 'chaos', asset: '../assets/currency/greater-chaos-orb.png',
      supportedRarity: ['rare'], minModLevel: 35, addCount: 1, removeCount: 1, rarityTransition: null,
      supportedOmens: ['omen_whittling', 'omen_sinistral_erasure', 'omen_dextral_erasure'],
      verificationStatus: 'Verified', summary: 'PoE 2 Greater Chaos: removes 1 modifier and adds 1 modifier (mod level >=35 floor).'
    },
    {
      id: 'perfect_chaos', name: 'Perfect Chaos Orb', family: 'chaos', asset: '../assets/currency/perfect-chaos-orb.png',
      supportedRarity: ['rare'], minModLevel: 50, addCount: 1, removeCount: 1, rarityTransition: null,
      supportedOmens: ['omen_whittling', 'omen_sinistral_erasure', 'omen_dextral_erasure'],
      verificationStatus: 'Verified', summary: 'PoE 2 Perfect Chaos: removes 1 modifier and adds 1 modifier (mod level >=50 floor).'
    },
    {
      id: 'annul', name: 'Orb of Annulment', family: 'annul', asset: '../assets/currency/annul.png',
      supportedRarity: ['magic', 'rare'], minModLevel: 1, addCount: 0, removeCount: 1, rarityTransition: null,
      supportedOmens: ['omen_sinistral_annulment', 'omen_dextral_annulment', 'omen_greater_annulment', 'omen_light'],
      verificationStatus: 'Verified', summary: 'Removes 1 random non-fractured modifier (or 2 with Greater Annulment; Desecrated only with Omen of Light).'
    },
    {
      id: 'divine', name: 'Divine Orb', family: 'divine', asset: '../assets/currency/divine.png',
      supportedRarity: ['magic', 'rare', 'unique'], minModLevel: 1, addCount: 0, removeCount: 0, rarityTransition: null,
      supportedOmens: ['omen_blessed', 'omen_sanctification'],
      verificationStatus: 'Verified', summary: 'Re-rolls numeric values within existing modifier tiers without adding/removing affixes.'
    },
    {
      id: 'fracturing', name: 'Fracturing Orb', family: 'fracture', asset: '../assets/currency/fracturing-orb.png',
      supportedRarity: ['rare'], minModsRequired: 4, minModLevel: 1, addCount: 0, removeCount: 0, rarityTransition: null,
      verificationStatus: 'Verified', summary: 'Locks 1 random explicit modifier on a >=4-mod Rare item as Fractured (1 fracture per item).'
    },
    {
      id: 'vaal', name: 'Vaal Orb', family: 'corrupt', asset: '../assets/currency/vaal.png',
      supportedRarity: ['normal', 'magic', 'rare', 'unique'], addCount: 0, removeCount: 0, irreversible: true,
      supportedOmens: ['omen_corruption'],
      verificationStatus: 'Verified', summary: 'Corrupts the item permanently (enchant/socket/mod/reroll/nothing); prevents further standard crafting.'
    },
    {
      id: 'chance', name: 'Orb of Chance', family: 'chance', asset: '../assets/currency/chance.png',
      supportedRarity: ['normal'], addCount: 0, removeCount: 0, irreversible: true,
      supportedOmens: ['omen_chance', 'omen_ancients'],
      verificationStatus: 'Verified', summary: 'Transforms a Normal base into a Unique of the same BaseType or destroys it.'
    },
    {
      id: 'artificers', name: "Artificer's Orb", family: 'socket', asset: '../assets/currency/artificers.png',
      supportedRarity: ['normal', 'magic', 'rare', 'unique'], addCount: 0, removeCount: 0,
      verificationStatus: 'Verified', summary: 'Adds an augment socket up to the item class maximum.'
    },
    {
      id: 'whetstone', name: "Blacksmith's Whetstone", family: 'quality', asset: '../assets/currency/whetstone.png',
      supportedRarity: ['normal', 'magic', 'rare', 'unique'], categoryFilter: 'martial_weapon',
      verificationStatus: 'Verified', summary: 'Increases Martial Weapon Quality up to +20%.'
    },
    {
      id: 'scrap', name: "Armourer's Scrap", family: 'quality', asset: '../assets/currency/scrap.png',
      supportedRarity: ['normal', 'magic', 'rare', 'unique'], categoryFilter: 'armour',
      verificationStatus: 'Verified', summary: 'Increases Armour / Shield / Focus Quality up to +20%.'
    },
    {
      id: 'etcher', name: "Arcanist's Etcher", family: 'quality', asset: '../assets/currency/etcher.png',
      supportedRarity: ['normal', 'magic', 'rare', 'unique'], categoryFilter: 'caster_weapon',
      verificationStatus: 'Verified', summary: 'Increases Wand / Staff / Sceptre Quality up to +20%.'
    },
    {
      id: 'bauble', name: "Glassblower's Bauble", family: 'quality', asset: '../assets/currency/bauble.png',
      supportedRarity: ['normal', 'magic', 'rare'], categoryFilter: 'flask',
      verificationStatus: 'Verified', summary: 'Increases Flask Quality up to +20%.'
    },
    {
      id: 'hinekora_lock', name: "Hinekora's Lock", family: 'foresight', asset: '../assets/currency/hinekoras-lock.png',
      supportedRarity: ['magic', 'rare', 'unique'], addCount: 0, removeCount: 0,
      verificationStatus: 'Verified', summary: 'Reveals the next crafting currency outcome; consumed/reset once an action modifies the item.'
    },
    {
      id: 'mirror', name: 'Mirror of Kalandra', family: 'mirror', asset: '../assets/currency/mirror.png',
      supportedRarity: ['rare'], addCount: 0, removeCount: 0, irreversible: true,
      verificationStatus: 'Verified', summary: 'Creates an uncraftable Mirrored duplicate of a non-Unique, non-Corrupted item.'
    }
  ];

  // Verified PoE 2 Crafting Omens
  const OMENS = [
    {
      id: 'omen_sinistral_exaltation', name: 'Omen of Sinistral Exaltation', triggersOn: ['exalt'],
      effectScope: 'addition', restrictAffixAdd: 'prefix', group: 'exalt_side',
      verificationStatus: 'Verified', summary: 'Forces your next Exalted Orb to add only a Prefix modifier.'
    },
    {
      id: 'omen_dextral_exaltation', name: 'Omen of Dextral Exaltation', triggersOn: ['exalt'],
      effectScope: 'addition', restrictAffixAdd: 'suffix', group: 'exalt_side',
      verificationStatus: 'Verified', summary: 'Forces your next Exalted Orb to add only a Suffix modifier.'
    },
    {
      id: 'omen_greater_exaltation', name: 'Omen of Greater Exaltation', triggersOn: ['exalt'],
      effectScope: 'addition', addCountOverride: 2, group: 'exalt_count',
      verificationStatus: 'Verified', summary: 'Next Exalted Orb adds two random modifiers (if slots allow).'
    },
    {
      id: 'omen_homogenising_exaltation', name: 'Omen of Homogenising Exaltation', triggersOn: ['exalt'],
      effectScope: 'pool_bias', tagMatchExisting: true, group: 'exalt_tag',
      verificationStatus: 'Verified', summary: 'Next Exalted Orb only adds a modifier sharing tags with existing modifiers on the item.'
    },
    {
      id: 'omen_catalysing_exaltation', name: 'Omen of Catalysing Exaltation', triggersOn: ['exalt'],
      effectScope: 'pool_bias', requiresCatalystQuality: true, consumesQuality: true, group: 'exalt_catalyst',
      verificationStatus: 'Verified', summary: 'Uses jewellery Catalyst quality to bias Exalted Orb outcomes toward matching tags.'
    },
    {
      id: 'omen_sinistral_annulment', name: 'Omen of Sinistral Annulment', triggersOn: ['annul'],
      effectScope: 'removal', restrictAffixRemove: 'prefix', group: 'annul_target',
      verificationStatus: 'Verified', summary: 'Forces next Orb of Annulment to remove only a Prefix modifier.'
    },
    {
      id: 'omen_dextral_annulment', name: 'Omen of Dextral Annulment', triggersOn: ['annul'],
      effectScope: 'removal', restrictAffixRemove: 'suffix', group: 'annul_target',
      verificationStatus: 'Verified', summary: 'Forces next Orb of Annulment to remove only a Suffix modifier.'
    },
    {
      id: 'omen_greater_annulment', name: 'Omen of Greater Annulment', triggersOn: ['annul'],
      effectScope: 'removal', removeCountOverride: 2, group: 'annul_count',
      verificationStatus: 'Verified', summary: 'Next Orb of Annulment removes two modifiers.'
    },
    {
      id: 'omen_light', name: 'Omen of Light', triggersOn: ['annul'],
      effectScope: 'removal', targetOriginOnly: 'Desecrated', group: 'annul_target',
      verificationStatus: 'Verified', summary: 'Forces next Orb of Annulment to remove only a Desecrated modifier.'
    },
    {
      id: 'omen_whittling', name: 'Omen of Whittling', triggersOn: ['chaos'],
      effectScope: 'removal', targetLowestModLevel: true, group: 'chaos_target',
      verificationStatus: 'Verified', summary: 'Forces Chaos Orb to remove the modifier with the lowest required Modifier Level (NOT lowest Tier). Replacement affix slot is not side-locked by Whittling.'
    },
    {
      id: 'omen_sinistral_erasure', name: 'Omen of Sinistral Erasure', triggersOn: ['chaos'],
      effectScope: 'removal', restrictAffixRemove: 'prefix', group: 'chaos_target',
      verificationStatus: 'Verified', summary: 'Forces Chaos Orb to remove a Prefix modifier; resulting open slot receives a random replacement.'
    },
    {
      id: 'omen_dextral_erasure', name: 'Omen of Dextral Erasure', triggersOn: ['chaos'],
      effectScope: 'removal', restrictAffixRemove: 'suffix', group: 'chaos_target',
      verificationStatus: 'Verified', summary: 'Forces Chaos Orb to remove a Suffix modifier; resulting open slot receives a random replacement.'
    },
    {
      id: 'omen_sinistral_coronation', name: 'Omen of Sinistral Coronation', triggersOn: ['rarity_rare'],
      effectScope: 'addition', restrictAffixAdd: 'prefix', group: 'regal_side',
      verificationStatus: 'Verified', summary: 'Next Regal Orb adds a Prefix modifier.'
    },
    {
      id: 'omen_dextral_coronation', name: 'Omen of Dextral Coronation', triggersOn: ['rarity_rare'],
      effectScope: 'addition', restrictAffixAdd: 'suffix', group: 'regal_side',
      verificationStatus: 'Verified', summary: 'Next Regal Orb adds a Suffix modifier.'
    },
    {
      id: 'omen_homogenising_coronation', name: 'Omen of Homogenising Coronation', triggersOn: ['rarity_rare'],
      effectScope: 'pool_bias', tagMatchExisting: true, group: 'regal_tag',
      verificationStatus: 'Verified', summary: 'Next Regal Orb prefers adding a modifier matching existing mod tags.'
    },
    {
      id: 'omen_sinistral_crystallisation', name: 'Omen of Sinistral Crystallisation', triggersOn: ['perfect_essence'],
      effectScope: 'removal', restrictAffixRemove: 'prefix', group: 'essence_side',
      verificationStatus: 'Verified', summary: 'Forces Perfect/Corrupted Essence to remove only a Prefix when replacing a modifier.'
    },
    {
      id: 'omen_dextral_crystallisation', name: 'Omen of Dextral Crystallisation', triggersOn: ['perfect_essence'],
      effectScope: 'removal', restrictAffixRemove: 'suffix', group: 'essence_side',
      verificationStatus: 'Verified', summary: 'Forces Perfect/Corrupted Essence to remove only a Suffix when replacing a modifier.'
    },
    {
      id: 'omen_sinistral_necromancy', name: 'Omen of Sinistral Necromancy', triggersOn: ['desecrate'],
      effectScope: 'addition', restrictAffixAdd: 'prefix', group: 'necro_side',
      verificationStatus: 'Verified', summary: 'Forces next Desecration bone to apply a Prefix Desecrated modifier.'
    },
    {
      id: 'omen_dextral_necromancy', name: 'Omen of Dextral Necromancy', triggersOn: ['desecrate'],
      effectScope: 'addition', restrictAffixAdd: 'suffix', group: 'necro_side',
      verificationStatus: 'Verified', summary: 'Forces next Desecration bone to apply a Suffix Desecrated modifier.'
    },
    {
      id: 'omen_abyssal_echoes', name: 'Omen of Abyssal Echoes', triggersOn: ['desecrate_reveal'],
      effectScope: 'reveal', rerollReveal: true, group: 'necro_reveal',
      verificationStatus: 'Verified', summary: 'Allows rerolling Desecrated reveal choices once at the Well of Souls.'
    },
    {
      id: 'omen_corruption', name: 'Omen of Corruption', triggersOn: ['corrupt'],
      effectScope: 'corrupt', removeNoChangeOutcome: true, group: 'vaal_mod',
      verificationStatus: 'Verified', summary: 'Vaal Orb skips the "No Change" outcome.'
    },
    {
      id: 'omen_sanctification', name: 'Omen of Sanctification', triggersOn: ['divine'],
      effectScope: 'divine', sanctifiesItem: true, irreversible: true, group: 'sanctify',
      verificationStatus: 'Partial', summary: 'Divine Orb Sanctifies the item (values can exceed normal ranges or randomize, preventing further modification).'
    },
    {
      id: 'omen_blessed', name: 'Omen of the Blessed', triggersOn: ['divine'],
      effectScope: 'divine', rerollImplicits: true, group: 'divine_imp',
      verificationStatus: 'Verified', summary: 'Next Divine Orb also re-rolls Implicit modifier magnitudes.'
    },
    {
      id: 'omen_recombination', name: 'Omen of Recombination', triggersOn: ['recombine'],
      effectScope: 'recombine', boostLuck: true, group: 'recomb',
      verificationStatus: 'Partial', summary: 'Recombination uses weighted modifier retention luckier chance.'
    }
  ];

  // Essences: Lesser/Normal/Greater upgrade Magic->Rare; Perfect/Corrupted target Rare with replacement!
  const ESSENCE_FAMILIES = [
    { key: 'abrasion', label: 'Physical Damage (Weapon) / Thorns', modFamily: 'local_phys_pct', modGroup: 'LocalPhysicalDamage', affixType: 'prefix', classes: ['Two Hand Swords', 'One Hand Swords', 'Bows', 'Crossbows', 'One Hand Maces', 'Two Hand Maces', 'Quarterstaves', 'Daggers', 'Spears'] },
    { key: 'flames', label: 'Added Fire / Fire Resistance', modFamily: 'fire_res', modGroup: 'FireResistance', affixType: 'suffix', classes: ['Body Armours', 'Helmets', 'Gloves', 'Boots', 'Rings', 'Amulets', 'Belts', 'Shields'] },
    { key: 'ice', label: 'Added Cold / Cold Resistance', modFamily: 'cold_res', modGroup: 'ColdResistance', affixType: 'suffix', classes: ['Body Armours', 'Helmets', 'Gloves', 'Boots', 'Rings', 'Amulets', 'Belts', 'Shields'] },
    { key: 'electricity', label: 'Added Lightning / Lightning Resistance', modFamily: 'lightning_res', modGroup: 'LightningResistance', affixType: 'suffix', classes: ['Body Armours', 'Helmets', 'Gloves', 'Boots', 'Rings', 'Amulets', 'Belts', 'Shields'] },
    { key: 'body', label: 'Maximum Life', modFamily: 'max_life', modGroup: 'IncreaseLife', affixType: 'prefix', classes: ['Body Armours', 'Helmets', 'Gloves', 'Boots', 'Rings', 'Amulets', 'Belts', 'Shields'] },
    { key: 'mind', label: 'Maximum Mana', modFamily: 'max_mana', modGroup: 'IncreaseMana', affixType: 'prefix', classes: ['Rings', 'Amulets', 'Helmets', 'Wands', 'Staves', 'Foci'] },
    { key: 'haste', label: 'Attack Speed / Movement Speed', modFamily: 'attack_speed', modGroup: 'AttackSpeed', affixType: 'suffix', classes: ['Two Hand Swords', 'One Hand Swords', 'Bows', 'Crossbows', 'Gloves', 'Boots', 'Quarterstaves', 'Daggers'] },
    { key: 'seeking', label: 'Critical Hit Chance', modFamily: 'local_crit', modGroup: 'CriticalStrikeChance', affixType: 'suffix', classes: ['Two Hand Swords', 'One Hand Swords', 'Bows', 'Crossbows', 'Wands', 'Daggers', 'Amulets', 'Rings'] },
    { key: 'battle', label: 'Level of all Attack Skills', modFamily: 'gem_attack_skills', modGroup: 'GlobalSkillLevel', affixType: 'suffix', classes: ['Two Hand Swords', 'One Hand Swords', 'Two Hand Maces', 'One Hand Maces', 'Bows', 'Crossbows', 'Quarterstaves', 'Gloves'] },
    { key: 'sorcery', label: 'Level of all Spell Skills', modFamily: 'gem_spell_skills', modGroup: 'GlobalSkillLevel', affixType: 'suffix', classes: ['Wands', 'Staves', 'Sceptres', 'Amulets', 'Foci'] },
    { key: 'command', label: 'Level of all Minion Skills', modFamily: 'gem_minion_skills', modGroup: 'GlobalSkillLevel', affixType: 'suffix', classes: ['Sceptres', 'Helmets', 'Amulets', 'Foci'] },
    { key: 'ruin', label: 'Chaos Resistance', modFamily: 'chaos_res', modGroup: 'ChaosResistance', affixType: 'suffix', classes: ['Body Armours', 'Helmets', 'Gloves', 'Boots', 'Rings', 'Amulets', 'Belts'] },
    { key: 'abyss', label: 'Desecrated Affinity (Add Mark)', modFamily: 'abyss_essence', modGroup: 'AbyssEssence', affixType: 'prefix', classes: ['Two Hand Swords', 'Body Armours', 'Amulets', 'Rings'] },
    { key: 'horror', label: 'Corrupted Essence of Horror', modFamily: 'special_essence', modGroup: 'EssenceSpecial', affixType: 'suffix', specialTierOnly: 'Corrupted', classes: ['Helmets', 'Body Armours', 'Gloves', 'Boots', 'Two Hand Swords'] }
  ];

  const ESSENCES = [];
  for (const fam of ESSENCE_FAMILIES) {
    if (fam.specialTierOnly) {
      ESSENCES.push({
        id: `essence_${fam.key}_corrupted`,
        name: fam.label,
        tier: 'Corrupted',
        mode: 'replace_rare',
        supportedRarity: ['rare'],
        guaranteedFamily: fam.modFamily,
        modGroup: fam.modGroup,
        affixType: fam.affixType,
        applicableClasses: fam.classes,
        supportedOmens: ['omen_sinistral_crystallisation', 'omen_dextral_crystallisation'],
        verificationStatus: 'Verified',
        summary: `Replaces 1 random modifier on a Rare item with special Essence modifier (${fam.affixType}).`
      });
      continue;
    }
    for (const [tier, mode, rarities] of [
      ['Lesser', 'magic_to_rare', ['magic']],
      ['Normal', 'magic_to_rare', ['magic']],
      ['Greater', 'magic_to_rare', ['magic']],
      ['Perfect', 'replace_rare', ['rare']]
    ]) {
      const prefix = tier === 'Normal' ? 'Essence of' : `${tier} Essence of`;
      const baseTitle = fam.key === 'abyss' ? 'the Abyss'
        : fam.key === 'body' ? 'the Body'
        : fam.key === 'mind' ? 'the Mind'
        : fam.key.charAt(0).toUpperCase() + fam.key.slice(1);
      const essSummaryTr = mode === 'replace_rare'
        ? `Yalnızca Rare eşya: mevcut 1 statı siler (hedef taraf için Sinistral/Dextral Crystallisation ile eşleyin) ve yüksek seviye ${fam.label} garantiler.`
        : `Magic eşyayı Rare yapar ve ${fam.label} statını (${tier} seviye) garanti olarak ekler.`;
      ESSENCES.push({
        id: `essence_${tier.toLowerCase()}_${fam.key}`,
        name: `${prefix} ${baseTitle}`,
        tier,
        mode,
        supportedRarity: rarities,
        guaranteedFamily: fam.modFamily,
        modGroup: fam.modGroup,
        affixType: fam.affixType,
        applicableClasses: fam.classes,
        supportedOmens: mode === 'replace_rare' ? ['omen_sinistral_crystallisation', 'omen_dextral_crystallisation'] : [],
        verificationStatus: 'Verified',
        summary: mode === 'replace_rare'
          ? `Rare item only: removes 1 existing modifier (pair with Sinistral/Dextral Crystallisation to target side) and guarantees high-tier ${fam.label}.`
          : `Upgrades Magic -> Rare and guarantees ${fam.label} (${tier} roll tier).`,
        summaryTr: essSummaryTr
      });
    }
  }

  // Abyssal Desecration Bones
  const DESECRATION_MATERIALS = [
    { id: 'gnawed_jawbone', name: 'Gnawed Jawbone', tier: 'Gnawed', minModLevel: 1, maxModLevel: 64, applicableClasses: ['Two Hand Swords', 'One Hand Swords', 'One Hand Axes', 'Two Hand Axes', 'One Hand Maces', 'Two Hand Maces', 'Bows', 'Crossbows', 'Staves', 'Quarterstaves', 'Wands', 'Sceptres', 'Daggers', 'Spears', 'Quivers'], verificationStatus: 'Verified' },
    { id: 'preserved_jawbone', name: 'Preserved Jawbone', tier: 'Preserved', minModLevel: 1, maxModLevel: 100, applicableClasses: ['Two Hand Swords', 'One Hand Swords', 'One Hand Axes', 'Two Hand Axes', 'One Hand Maces', 'Two Hand Maces', 'Bows', 'Crossbows', 'Staves', 'Quarterstaves', 'Wands', 'Sceptres', 'Daggers', 'Spears', 'Quivers'], verificationStatus: 'Verified' },
    { id: 'ancient_jawbone', name: 'Ancient Jawbone', tier: 'Ancient', minModLevel: 40, maxModLevel: 100, applicableClasses: ['Two Hand Swords', 'One Hand Swords', 'One Hand Axes', 'Two Hand Axes', 'One Hand Maces', 'Two Hand Maces', 'Bows', 'Crossbows', 'Staves', 'Quarterstaves', 'Wands', 'Sceptres', 'Daggers', 'Spears', 'Quivers'], verificationStatus: 'Verified' },
    { id: 'gnawed_rib', name: 'Gnawed Rib', tier: 'Gnawed', minModLevel: 1, maxModLevel: 64, applicableClasses: ['Body Armours', 'Helmets', 'Gloves', 'Boots', 'Shields', 'Bucklers', 'Foci'], verificationStatus: 'Verified' },
    { id: 'preserved_rib', name: 'Preserved Rib', tier: 'Preserved', minModLevel: 1, maxModLevel: 100, applicableClasses: ['Body Armours', 'Helmets', 'Gloves', 'Boots', 'Shields', 'Bucklers', 'Foci'], verificationStatus: 'Verified' },
    { id: 'ancient_rib', name: 'Ancient Rib', tier: 'Ancient', minModLevel: 40, maxModLevel: 100, applicableClasses: ['Body Armours', 'Helmets', 'Gloves', 'Boots', 'Shields', 'Bucklers', 'Foci'], verificationStatus: 'Verified' },
    { id: 'gnawed_collarbone', name: 'Gnawed Collarbone', tier: 'Gnawed', minModLevel: 1, maxModLevel: 64, applicableClasses: ['Rings', 'Amulets', 'Belts'], verificationStatus: 'Verified' },
    { id: 'preserved_collarbone', name: 'Preserved Collarbone', tier: 'Preserved', minModLevel: 1, maxModLevel: 100, applicableClasses: ['Rings', 'Amulets', 'Belts'], verificationStatus: 'Verified' },
    { id: 'ancient_collarbone', name: 'Ancient Collarbone', tier: 'Ancient', minModLevel: 40, maxModLevel: 100, applicableClasses: ['Rings', 'Amulets', 'Belts'], verificationStatus: 'Verified' },
    { id: 'preserved_cranium', name: 'Preserved Cranium', tier: 'Preserved', minModLevel: 1, maxModLevel: 100, applicableClasses: ['Jewels'], verificationStatus: 'Verified' }
  ];

  // Conquerors / Special League Materials (honest Partial verification where exact server RNG table is unverified)
  const SPECIAL_MATERIALS = [
    { id: 'runic_alloy', name: 'Runic Alloy', family: 'alloy', verificationStatus: 'Partial', summary: 'Conquerors Alloy crafting material for special rune/crafted modifiers; exact pool weights not published in official API.' },
    { id: 'celestial_alloy', name: 'Celestial Alloy', family: 'alloy', verificationStatus: 'Partial', summary: 'Conquerors Celestial Alloy modifier craft; exact pool weights require community data verification.' },
    { id: 'sovereign_alloy', name: 'Sovereign Alloy', family: 'alloy', verificationStatus: 'Partial', summary: 'Conquerors Sovereign Alloy modifier craft.' },
    { id: 'perfect_flux', name: 'Perfect Flux', family: 'flux', verificationStatus: 'Partial', summary: 'Conquerors Flux scaling/infusion material.' },
    { id: 'vaal_catalysing_infuser', name: "Vaal Catalysing Infuser", family: 'infuser', verificationStatus: 'Partial', summary: 'Special Vaal/Conquerors infuser operation.' },
    { id: 'core_destabiliser', name: 'Core Destabiliser', family: 'special', verificationStatus: 'Partial', summary: 'Special Conquerors core operation.' }
  ];

  // Curated, source-referenced PoE 2 Modifier Families (Prefixes & Suffixes separated cleanly, Hybrid separate from pure)
  // NOTE: weightStatus === 'Estimated' marks community baseline weights; never claimed as GGG official drop weights.
  const MARTIAL_WEAPONS = ['Two Hand Swords', 'One Hand Swords', 'Two Hand Axes', 'One Hand Axes', 'Two Hand Maces', 'One Hand Maces', 'Bows', 'Crossbows', 'Quarterstaves', 'Daggers', 'Spears', 'Flails'];
  const ALL_ARMOURS = ['Body Armours', 'Helmets', 'Gloves', 'Boots', 'Shields', 'Bucklers'];
  const ALL_JEWELLERY = ['Rings', 'Amulets', 'Belts'];
  const ALL_CASTER = ['Wands', 'Staves', 'Sceptres', 'Foci'];

  const MODIFIER_FAMILIES = [
    {
      familyId: 'local_phys_pct',
      name: '% increased Physical Damage',
      affixType: 'prefix',
      modGroup: 'LocalPhysicalDamage',
      scope: 'local',
      tags: ['physical', 'damage', 'attack'],
      applicableClasses: MARTIAL_WEAPONS,
      weight: 1000,
      weightStatus: 'Estimated',
      origin: 'Explicit',
      tiers: [
        { tier: 1, modLevel: 82, minIlvl: 82, rolls: [[170, 179]], template: '#% increased Physical Damage' },
        { tier: 2, modLevel: 73, minIlvl: 73, rolls: [[155, 169]], template: '#% increased Physical Damage' },
        { tier: 3, modLevel: 60, minIlvl: 60, rolls: [[135, 154]], template: '#% increased Physical Damage' },
        { tier: 4, modLevel: 46, minIlvl: 46, rolls: [[110, 134]], template: '#% increased Physical Damage' },
        { tier: 5, modLevel: 35, minIlvl: 35, rolls: [[85, 109]], template: '#% increased Physical Damage' },
        { tier: 6, modLevel: 23, minIlvl: 23, rolls: [[65, 84]], template: '#% increased Physical Damage' },
        { tier: 7, modLevel: 11, minIlvl: 11, rolls: [[40, 64]], template: '#% increased Physical Damage' },
        { tier: 8, modLevel: 1, minIlvl: 1, rolls: [[20, 39]], template: '#% increased Physical Damage' }
      ]
    },
    {
      familyId: 'local_phys_hybrid_acc',
      name: 'Hybrid % Physical Damage / Accuracy Rating',
      affixType: 'prefix',
      modGroup: 'LocalPhysicalDamageAndAccuracy',
      scope: 'local',
      isHybrid: true,
      tags: ['physical', 'damage', 'attack'],
      applicableClasses: MARTIAL_WEAPONS,
      weight: 850,
      weightStatus: 'Estimated',
      origin: 'Hybrid',
      tiers: [
        { tier: 1, modLevel: 83, minIlvl: 83, rolls: [[75, 79], [175, 220]], template: '#% increased Physical Damage / +# to Accuracy Rating' },
        { tier: 2, modLevel: 73, minIlvl: 73, rolls: [[65, 74], [140, 174]], template: '#% increased Physical Damage / +# to Accuracy Rating' },
        { tier: 3, modLevel: 60, minIlvl: 60, rolls: [[55, 64], [105, 139]], template: '#% increased Physical Damage / +# to Accuracy Rating' },
        { tier: 4, modLevel: 45, minIlvl: 45, rolls: [[45, 54], [90, 130]], template: '#% increased Physical Damage / +# to Accuracy Rating' },
        { tier: 5, modLevel: 30, minIlvl: 30, rolls: [[35, 44], [60, 89]], template: '#% increased Physical Damage / +# to Accuracy Rating' }
      ]
    },
    {
      familyId: 'local_phys_flat',
      name: 'Adds Physical Damage to Attacks',
      affixType: 'prefix',
      modGroup: 'LocalAddedPhysicalDamage',
      scope: 'local',
      tags: ['physical', 'damage', 'attack'],
      applicableClasses: [...MARTIAL_WEAPONS, 'Quivers', 'Rings', 'Gloves'],
      weight: 900,
      weightStatus: 'Estimated',
      origin: 'Explicit',
      tiers: [
        { tier: 1, modLevel: 77, minIlvl: 77, rolls: [[44, 60], [72, 98]], template: 'Adds # to # Physical Damage' },
        { tier: 2, modLevel: 65, minIlvl: 65, rolls: [[28, 43], [52, 71]], template: 'Adds # to # Physical Damage' },
        { tier: 3, modLevel: 54, minIlvl: 54, rolls: [[19, 27], [36, 51]], template: 'Adds # to # Physical Damage' },
        { tier: 4, modLevel: 36, minIlvl: 36, rolls: [[12, 18], [22, 35]], template: 'Adds # to # Physical Damage' },
        { tier: 5, modLevel: 12, minIlvl: 12, rolls: [[4, 11], [9, 21]], template: 'Adds # to # Physical Damage' }
      ]
    },
    {
      familyId: 'local_fire_flat',
      name: 'Adds Fire Damage to Attacks',
      affixType: 'prefix',
      modGroup: 'LocalAddedFireDamage',
      scope: 'local',
      tags: ['elemental', 'fire', 'damage', 'attack'],
      applicableClasses: [...MARTIAL_WEAPONS, 'Quivers', 'Rings', 'Gloves'],
      weight: 900,
      weightStatus: 'Estimated',
      origin: 'Explicit',
      tiers: [
        { tier: 1, modLevel: 78, minIlvl: 78, rolls: [[90, 135], [140, 210]], template: 'Adds # to # Fire Damage' },
        { tier: 2, modLevel: 64, minIlvl: 64, rolls: [[60, 89], [95, 139]], template: 'Adds # to # Fire Damage' },
        { tier: 3, modLevel: 44, minIlvl: 44, rolls: [[35, 59], [55, 94]], template: 'Adds # to # Fire Damage' },
        { tier: 4, modLevel: 16, minIlvl: 16, rolls: [[10, 34], [18, 54]], template: 'Adds # to # Fire Damage' }
      ]
    },
    {
      familyId: 'local_cold_flat',
      name: 'Adds Cold Damage to Attacks',
      affixType: 'prefix',
      modGroup: 'LocalAddedColdDamage',
      scope: 'local',
      tags: ['elemental', 'cold', 'damage', 'attack'],
      applicableClasses: [...MARTIAL_WEAPONS, 'Quivers', 'Rings', 'Gloves'],
      weight: 900,
      weightStatus: 'Estimated',
      origin: 'Explicit',
      tiers: [
        { tier: 1, modLevel: 78, minIlvl: 78, rolls: [[80, 120], [125, 188]], template: 'Adds # to # Cold Damage' },
        { tier: 2, modLevel: 64, minIlvl: 64, rolls: [[52, 79], [85, 124]], template: 'Adds # to # Cold Damage' },
        { tier: 3, modLevel: 44, minIlvl: 44, rolls: [[30, 51], [48, 84]], template: 'Adds # to # Cold Damage' }
      ]
    },
    {
      familyId: 'local_lightning_flat',
      name: 'Adds Lightning Damage to Attacks',
      affixType: 'prefix',
      modGroup: 'LocalAddedLightningDamage',
      scope: 'local',
      tags: ['elemental', 'lightning', 'damage', 'attack'],
      applicableClasses: [...MARTIAL_WEAPONS, 'Quivers', 'Rings', 'Gloves'],
      weight: 900,
      weightStatus: 'Estimated',
      origin: 'Explicit',
      tiers: [
        { tier: 1, modLevel: 78, minIlvl: 78, rolls: [[15, 25], [220, 330]], template: 'Adds # to # Lightning Damage' },
        { tier: 2, modLevel: 64, minIlvl: 64, rolls: [[10, 14], [140, 219]], template: 'Adds # to # Lightning Damage' },
        { tier: 3, modLevel: 44, minIlvl: 44, rolls: [[4, 9], [75, 139]], template: 'Adds # to # Lightning Damage' }
      ]
    },
    {
      familyId: 'local_accuracy',
      name: '+ to Accuracy Rating',
      affixType: 'suffix',
      modGroup: 'IncreasedAccuracy',
      scope: 'local',
      tags: ['attack'],
      applicableClasses: [...MARTIAL_WEAPONS, 'Quivers', 'Rings', 'Gloves', 'Helmets'],
      weight: 1000,
      weightStatus: 'Estimated',
      origin: 'Explicit',
      tiers: [
        { tier: 1, modLevel: 75, minIlvl: 75, rolls: [[300, 480]], template: '+# to Accuracy Rating' },
        { tier: 2, modLevel: 54, minIlvl: 54, rolls: [[170, 299]], template: '+# to Accuracy Rating' },
        { tier: 3, modLevel: 26, minIlvl: 26, rolls: [[70, 169]], template: '+# to Accuracy Rating' },
        { tier: 4, modLevel: 1, minIlvl: 1, rolls: [[20, 69]], template: '+# to Accuracy Rating' }
      ]
    },
    {
      familyId: 'mana_leech_phys',
      name: 'Leeches % of Physical Damage as Mana',
      affixType: 'suffix',
      modGroup: 'ManaLeech',
      scope: 'global',
      tags: ['mana', 'attack'],
      applicableClasses: [...MARTIAL_WEAPONS, 'Rings', 'Gloves'],
      weight: 600,
      weightStatus: 'Estimated',
      origin: 'Explicit',
      tiers: [
        { tier: 1, modLevel: 64, minIlvl: 64, rolls: [[7.5, 9.5]], template: 'Leeches #% of Physical Damage as Mana' },
        { tier: 2, modLevel: 38, minIlvl: 38, rolls: [[4.5, 7.4]], template: 'Leeches #% of Physical Damage as Mana' },
        { tier: 3, modLevel: 12, minIlvl: 12, rolls: [[2.0, 4.4]], template: 'Leeches #% of Physical Damage as Mana' }
      ]
    },
    {
      familyId: 'life_leech_phys',
      name: 'Leeches % of Physical Damage as Life',
      affixType: 'suffix',
      modGroup: 'LifeLeech',
      scope: 'global',
      tags: ['life', 'attack'],
      applicableClasses: [...MARTIAL_WEAPONS, 'Rings', 'Gloves'],
      weight: 600,
      weightStatus: 'Estimated',
      origin: 'Explicit',
      tiers: [
        { tier: 1, modLevel: 64, minIlvl: 64, rolls: [[7.5, 9.5]], template: 'Leeches #% of Physical Damage as Life' },
        { tier: 2, modLevel: 38, minIlvl: 38, rolls: [[4.5, 7.4]], template: 'Leeches #% of Physical Damage as Life' }
      ]
    },
    {
      familyId: 'local_ele_wed',
      name: '% increased Elemental Damage with Attacks',
      affixType: 'prefix',
      modGroup: 'ElementalDamageWithAttacks',
      scope: 'local',
      tags: ['elemental', 'attack', 'damage'],
      applicableClasses: [...MARTIAL_WEAPONS, 'Quivers', 'Amulets', 'Rings', 'Belts'],
      weight: 900,
      weightStatus: 'Estimated',
      origin: 'Explicit',
      tiers: [
        { tier: 1, modLevel: 81, minIlvl: 81, rolls: [[80, 100]], template: '#% increased Elemental Damage with Attacks' },
        { tier: 2, modLevel: 64, minIlvl: 64, rolls: [[55, 79]], template: '#% increased Elemental Damage with Attacks' },
        { tier: 3, modLevel: 42, minIlvl: 42, rolls: [[31, 54]], template: '#% increased Elemental Damage with Attacks' }
      ]
    },
    {
      familyId: 'attack_speed',
      name: '% increased Attack Speed',
      affixType: 'suffix',
      modGroup: 'AttackSpeed',
      scope: 'local',
      tags: ['attack', 'speed'],
      applicableClasses: [...MARTIAL_WEAPONS, 'Quivers', 'Gloves'],
      weight: 800,
      weightStatus: 'Estimated',
      origin: 'Explicit',
      tiers: [
        { tier: 1, modLevel: 77, minIlvl: 77, rolls: [[23, 27]], template: '#% increased Attack Speed' },
        { tier: 2, modLevel: 60, minIlvl: 60, rolls: [[17, 22]], template: '#% increased Attack Speed' },
        { tier: 3, modLevel: 38, minIlvl: 38, rolls: [[11, 16]], template: '#% increased Attack Speed' },
        { tier: 4, modLevel: 12, minIlvl: 12, rolls: [[5, 10]], template: '#% increased Attack Speed' }
      ]
    },
    {
      familyId: 'local_crit',
      name: '+% to Critical Hit Chance',
      affixType: 'suffix',
      modGroup: 'CriticalStrikeChance',
      scope: 'local',
      tags: ['critical', 'attack'],
      applicableClasses: [...MARTIAL_WEAPONS, 'Quivers', 'Wands', 'Staves'],
      weight: 700,
      weightStatus: 'Estimated',
      origin: 'Explicit',
      tiers: [
        { tier: 1, modLevel: 73, minIlvl: 73, rolls: [[3.5, 5.0]], template: '+#% to Critical Hit Chance' },
        { tier: 2, modLevel: 50, minIlvl: 50, rolls: [[2.5, 3.4]], template: '+#% to Critical Hit Chance' },
        { tier: 3, modLevel: 24, minIlvl: 24, rolls: [[1.2, 2.4]], template: '+#% to Critical Hit Chance' }
      ]
    },
    {
      familyId: 'crit_bonus_global',
      name: '+% to Critical Damage Bonus',
      affixType: 'suffix',
      modGroup: 'CriticalDamageBonus',
      scope: 'global',
      tags: ['critical'],
      applicableClasses: [...MARTIAL_WEAPONS, 'Amulets', 'Rings', 'Quivers', 'Gloves'],
      weight: 650,
      weightStatus: 'Estimated',
      origin: 'Explicit',
      tiers: [
        { tier: 1, modLevel: 78, minIlvl: 78, rolls: [[32, 38]], template: '+#% to Critical Damage Bonus' },
        { tier: 2, modLevel: 55, minIlvl: 55, rolls: [[22, 31]], template: '+#% to Critical Damage Bonus' }
      ]
    },
    {
      familyId: 'gem_attack_skills',
      name: '+ to Level of all Attack Skills',
      affixType: 'suffix',
      modGroup: 'GlobalAttackSkillLevel',
      scope: 'global',
      tags: ['attack', 'gem_level'],
      applicableClasses: ['Two Hand Swords', 'Two Hand Axes', 'Two Hand Maces', 'One Hand Swords', 'Bows', 'Crossbows', 'Quarterstaves'],
      weight: 300,
      weightStatus: 'Estimated',
      origin: 'Explicit',
      tiers: [
        { tier: 1, modLevel: 82, minIlvl: 82, rolls: [[5, 7]], template: '+# to Level of all Attack Skills' },
        { tier: 2, modLevel: 70, minIlvl: 70, rolls: [[3, 4]], template: '+# to Level of all Attack Skills' },
        { tier: 3, modLevel: 44, minIlvl: 44, rolls: [[1, 2]], template: '+# to Level of all Attack Skills' }
      ]
    },
    {
      familyId: 'gem_melee_skills',
      name: '+ to Level of all Melee Skills',
      affixType: 'suffix',
      modGroup: 'GlobalMeleeSkillLevel',
      scope: 'global',
      tags: ['attack', 'gem_level'],
      applicableClasses: ['Two Hand Swords', 'One Hand Swords', 'Two Hand Maces', 'One Hand Maces', 'Quarterstaves', 'Gloves'],
      weight: 280,
      weightStatus: 'Estimated',
      origin: 'Explicit',
      tiers: [
        { tier: 1, modLevel: 81, minIlvl: 81, rolls: [[4, 7]], template: '+# to Level of all Melee Skills' },
        { tier: 2, modLevel: 62, minIlvl: 62, rolls: [[2, 3]], template: '+# to Level of all Melee Skills' }
      ]
    },
    {
      familyId: 'gem_spell_skills',
      name: '+ to Level of all Spell Skills',
      affixType: 'suffix',
      modGroup: 'GlobalSpellSkillLevel',
      scope: 'global',
      tags: ['caster', 'gem_level'],
      applicableClasses: ['Wands', 'Staves', 'Amulets', 'Foci'],
      weight: 250,
      weightStatus: 'Estimated',
      origin: 'Explicit',
      tiers: [
        { tier: 1, modLevel: 81, minIlvl: 81, rolls: [[4, 5]], template: '+# to Level of all Spell Skills' },
        { tier: 2, modLevel: 55, minIlvl: 55, rolls: [[2, 3]], template: '+# to Level of all Spell Skills' }
      ]
    },
    {
      familyId: 'mana_on_kill',
      name: 'Gain Mana per Enemy Killed',
      affixType: 'suffix',
      modGroup: 'ManaPerKill',
      scope: 'global',
      tags: ['mana'],
      applicableClasses: [...MARTIAL_WEAPONS, ...ALL_CASTER, 'Rings', 'Amulets', 'Gloves'],
      weight: 1000,
      weightStatus: 'Estimated',
      origin: 'Explicit',
      tiers: [
        { tier: 1, modLevel: 62, minIlvl: 62, rolls: [[25, 38]], template: 'Gain # Mana per Enemy Killed' },
        { tier: 2, modLevel: 38, minIlvl: 38, rolls: [[12, 24]], template: 'Gain # Mana per Enemy Killed' },
        { tier: 3, modLevel: 10, minIlvl: 10, rolls: [[3, 11]], template: 'Gain # Mana per Enemy Killed' }
      ]
    },
    {
      familyId: 'max_life',
      name: '+ to maximum Life',
      affixType: 'prefix',
      modGroup: 'IncreaseLife',
      scope: 'global',
      tags: ['life'],
      applicableClasses: [...ALL_ARMOURS, ...ALL_JEWELLERY],
      weight: 1000,
      weightStatus: 'Estimated',
      origin: 'Explicit',
      tiers: [
        { tier: 1, modLevel: 81, minIlvl: 81, rolls: [[135, 174]], template: '+# to maximum Life' },
        { tier: 2, modLevel: 64, minIlvl: 64, rolls: [[100, 134]], template: '+# to maximum Life' },
        { tier: 3, modLevel: 44, minIlvl: 44, rolls: [[65, 99]], template: '+# to maximum Life' },
        { tier: 4, modLevel: 18, minIlvl: 18, rolls: [[30, 64]], template: '+# to maximum Life' }
      ]
    },
    {
      familyId: 'max_mana',
      name: '+ to maximum Mana',
      affixType: 'prefix',
      modGroup: 'IncreaseMana',
      scope: 'global',
      tags: ['mana'],
      applicableClasses: ['Helmets', 'Gloves', 'Boots', ...ALL_JEWELLERY, ...ALL_CASTER],
      weight: 1000,
      weightStatus: 'Estimated',
      origin: 'Explicit',
      tiers: [
        { tier: 1, modLevel: 76, minIlvl: 76, rolls: [[120, 169]], template: '+# to maximum Mana' },
        { tier: 2, modLevel: 50, minIlvl: 50, rolls: [[75, 119]], template: '+# to maximum Mana' },
        { tier: 3, modLevel: 12, minIlvl: 12, rolls: [[30, 74]], template: '+# to maximum Mana' }
      ]
    },
    {
      familyId: 'defences_pct',
      name: '% increased Armour / Evasion / Energy Shield',
      affixType: 'prefix',
      modGroup: 'LocalBaseDefencePercent',
      scope: 'local',
      tags: ['defences'],
      applicableClasses: ALL_ARMOURS,
      weight: 1000,
      weightStatus: 'Estimated',
      origin: 'Explicit',
      tiers: [
        { tier: 1, modLevel: 82, minIlvl: 82, rolls: [[101, 120]], template: '#% increased Armour / Evasion / Energy Shield' },
        { tier: 2, modLevel: 62, minIlvl: 62, rolls: [[75, 100]], template: '#% increased Armour / Evasion / Energy Shield' },
        { tier: 3, modLevel: 30, minIlvl: 30, rolls: [[40, 74]], template: '#% increased Armour / Evasion / Energy Shield' }
      ]
    },
    {
      familyId: 'movement_speed',
      name: '% increased Movement Speed',
      affixType: 'prefix',
      modGroup: 'MovementVelocity',
      scope: 'global',
      tags: ['speed', 'movement'],
      applicableClasses: ['Boots'],
      weight: 700,
      weightStatus: 'Estimated',
      origin: 'Explicit',
      tiers: [
        { tier: 1, modLevel: 82, minIlvl: 82, rolls: [[35, 35]], template: '#% increased Movement Speed' },
        { tier: 2, modLevel: 65, minIlvl: 65, rolls: [[30, 30]], template: '#% increased Movement Speed' },
        { tier: 3, modLevel: 40, minIlvl: 40, rolls: [[25, 25]], template: '#% increased Movement Speed' },
        { tier: 4, modLevel: 15, minIlvl: 15, rolls: [[15, 20]], template: '#% increased Movement Speed' }
      ]
    },
    {
      familyId: 'spirit_prefix',
      name: '+ to Spirit',
      affixType: 'prefix',
      modGroup: 'Spirit',
      scope: 'global',
      tags: ['spirit'],
      applicableClasses: ['Body Armours', 'Amulets', 'Sceptres'],
      weight: 400,
      weightStatus: 'Estimated',
      origin: 'Explicit',
      tiers: [
        { tier: 1, modLevel: 80, minIlvl: 80, rolls: [[51, 61]], template: '+# to Spirit' },
        { tier: 2, modLevel: 54, minIlvl: 54, rolls: [[35, 50]], template: '+# to Spirit' }
      ]
    },
    {
      familyId: 'fire_res',
      name: '+% to Fire Resistance',
      affixType: 'suffix',
      modGroup: 'FireResistance',
      scope: 'global',
      tags: ['elemental', 'fire', 'resistance'],
      applicableClasses: [...ALL_ARMOURS, ...ALL_JEWELLERY],
      weight: 1000,
      weightStatus: 'Estimated',
      origin: 'Explicit',
      tiers: [
        { tier: 1, modLevel: 81, minIlvl: 81, rolls: [[41, 45]], template: '+#% to Fire Resistance' },
        { tier: 2, modLevel: 60, minIlvl: 60, rolls: [[31, 40]], template: '+#% to Fire Resistance' },
        { tier: 3, modLevel: 24, minIlvl: 24, rolls: [[15, 30]], template: '+#% to Fire Resistance' }
      ]
    },
    {
      familyId: 'cold_res',
      name: '+% to Cold Resistance',
      affixType: 'suffix',
      modGroup: 'ColdResistance',
      scope: 'global',
      tags: ['elemental', 'cold', 'resistance'],
      applicableClasses: [...ALL_ARMOURS, ...ALL_JEWELLERY],
      weight: 1000,
      weightStatus: 'Estimated',
      origin: 'Explicit',
      tiers: [
        { tier: 1, modLevel: 81, minIlvl: 81, rolls: [[41, 45]], template: '+#% to Cold Resistance' },
        { tier: 2, modLevel: 60, minIlvl: 60, rolls: [[31, 40]], template: '+#% to Cold Resistance' },
        { tier: 3, modLevel: 24, minIlvl: 24, rolls: [[15, 30]], template: '+#% to Cold Resistance' }
      ]
    },
    {
      familyId: 'lightning_res',
      name: '+% to Lightning Resistance',
      affixType: 'suffix',
      modGroup: 'LightningResistance',
      scope: 'global',
      tags: ['elemental', 'lightning', 'resistance'],
      applicableClasses: [...ALL_ARMOURS, ...ALL_JEWELLERY],
      weight: 1000,
      weightStatus: 'Estimated',
      origin: 'Explicit',
      tiers: [
        { tier: 1, modLevel: 81, minIlvl: 81, rolls: [[41, 45]], template: '+#% to Lightning Resistance' },
        { tier: 2, modLevel: 60, minIlvl: 60, rolls: [[31, 40]], template: '+#% to Lightning Resistance' },
        { tier: 3, modLevel: 24, minIlvl: 24, rolls: [[15, 30]], template: '+#% to Lightning Resistance' }
      ]
    },
    {
      familyId: 'chaos_res',
      name: '+% to Chaos Resistance',
      affixType: 'suffix',
      modGroup: 'ChaosResistance',
      scope: 'global',
      tags: ['chaos', 'resistance'],
      applicableClasses: [...ALL_ARMOURS, ...ALL_JEWELLERY],
      weight: 500,
      weightStatus: 'Estimated',
      origin: 'Explicit',
      tiers: [
        { tier: 1, modLevel: 81, minIlvl: 81, rolls: [[24, 30]], template: '+#% to Chaos Resistance' },
        { tier: 2, modLevel: 54, minIlvl: 54, rolls: [[14, 23]], template: '+#% to Chaos Resistance' }
      ]
    },
    {
      familyId: 'desecrated_abyss_onslaught',
      name: "Gain Onslaught on Kill / Ulaman's Desecrated Mod",
      affixType: 'suffix',
      modGroup: 'DesecratedAbyssSpecial',
      scope: 'global',
      tags: ['desecrated', 'speed'],
      applicableClasses: [...MARTIAL_WEAPONS, ...ALL_ARMOURS, ...ALL_JEWELLERY],
      weight: null,
      weightStatus: 'Unknown',
      origin: 'Desecrated',
      restrictedMethod: 'Desecration',
      tiers: [
        { tier: 1, modLevel: 70, minIlvl: 68, rolls: [[4, 8]], template: 'Desecrated: Gain Onslaught for # seconds on Kill' }
      ]
    },
    {
      familyId: 'desecrated_kurgal_rage',
      name: 'Maximum Rage (Desecrated)',
      affixType: 'suffix',
      modGroup: 'MaximumRageDesecrated',
      scope: 'global',
      tags: ['desecrated', 'attack'],
      applicableClasses: [...MARTIAL_WEAPONS, 'Helmets', 'Gloves'],
      weight: null,
      weightStatus: 'Unknown',
      origin: 'Desecrated',
      restrictedMethod: 'Desecration',
      tiers: [
        { tier: 1, modLevel: 72, minIlvl: 68, rolls: [[6, 10]], template: '+# to Maximum Rage (Desecrated)' }
      ]
    },
    {
      familyId: 'jewel_crit',
      name: '% increased Critical Hit Chance (Jewel)',
      affixType: 'suffix',
      modGroup: 'JewelCrit',
      scope: 'global',
      tags: ['critical'],
      applicableClasses: ['Jewels'],
      weight: 600,
      weightStatus: 'Estimated',
      origin: 'Explicit',
      tiers: [
        { tier: 1, modLevel: 1, minIlvl: 1, rolls: [[12, 18]], template: '#% increased Critical Hit Chance' }
      ]
    },
    {
      familyId: 'jewel_attack_speed',
      name: '% increased Attack Speed (Jewel)',
      affixType: 'suffix',
      modGroup: 'JewelAttackSpeed',
      scope: 'global',
      tags: ['attack', 'speed'],
      applicableClasses: ['Jewels'],
      weight: 500,
      weightStatus: 'Estimated',
      origin: 'Explicit',
      tiers: [
        { tier: 1, modLevel: 1, minIlvl: 1, rolls: [[3, 5]], template: '#% increased Attack Speed' }
      ]
    },
    {
      familyId: 'jewel_max_life',
      name: '% increased maximum Energy Shield / Life (Jewel)',
      affixType: 'prefix',
      modGroup: 'JewelDefence',
      scope: 'global',
      tags: ['life', 'defences'],
      applicableClasses: ['Jewels'],
      weight: 700,
      weightStatus: 'Estimated',
      origin: 'Explicit',
      tiers: [
        { tier: 1, modLevel: 1, minIlvl: 1, rolls: [[8, 15]], template: '#% increased maximum Energy Shield' }
      ]
    }
  ];

  function getLocalizedSummary(entry, lang = 'en') {
    if (!entry) return '';
    if (lang === 'tr') {
      return entry.summaryTr || SUMMARY_TR[entry.id] || entry.summary || '';
    }
    return entry.summary || SUMMARY_TR[entry.id] || '';
  }

  return {
    DATASET_MANIFEST,
    ITEM_CLASS_CAPACITIES,
    CURRENCIES,
    OMENS,
    ESSENCES,
    DESECRATION_MATERIALS,
    SPECIAL_MATERIALS,
    MODIFIER_FAMILIES,
    getCapacityForItemClass,
    getLocalizedSummary
  };
});
