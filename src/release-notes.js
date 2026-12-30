(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.PoeReleaseNotes = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const RELEASE_NOTES = [
    {
      version: '0.9.1',
      date: '2026-12-30',
      title: {
        en: 'poe.ninja Build Import Fix & Full Character Extraction',
        tr: 'poe.ninja Linkten Build Çekme Düzeltmesi'
      },
      summary: {
        en: 'Fixes build importing and link syncing from poe.ninja PoE 2 character URLs by waiting safely on SPA hydration without timing out on slow ad scripts, matching native Chromium Client-Hints, capturing /pob-export JSON and Build Planner .build downloads, and inferring league & character metadata cleanly.',
        tr: 'poe.ninja PoE 2 karakter linklerinden build çekme ve link güncelleme hatalarını giderir: yavaş reklam betikleri nedeniyle oluşan zaman aşımını ve User-Agent uyumsuzluğunu çözer, /pob-export PoB2 kodunu ve .build indirme akışını yakalayarak tüm ekipman, gem ve pasif ağacını eksiksiz aktarır.'
      },
      sections: [
        {
          heading: {
            en: 'poe.ninja Build Link Fetching & Syncing',
            tr: 'poe.ninja Build Linki Çekme & Senkronizasyon'
          },
          items: {
            en: [
              'Captures PoB2 export codes directly from poe.ninja /pob-export responses and clipboard writes without relying on DOM input elements.',
              'Added automatic Build Planner (.build file) fallback download extraction and clean league inference from poe.ninja character URLs.',
              'Replaced fixed page-load hard timeouts and mismatched User-Agent headers with dom-ready SPA hydration detection so slow ad requests no longer fail imports.'
            ],
            tr: [
              'poe.ninja "Copy PoB code" butonunun /pob-export API JSON yanıtı doğrudan yakalanarak tüm ekipman, yetenek gemleri, mücevherler ve pasif ağacı tam aktarılır.',
              'Alternatif olarak Build Planner (.build indirme) yedeği ve URL üzerinden otomatik lig algılama eklendi.',
              'Reklam betiklerinin sayfa yüklemesini zaman aşımına uğratması ve tarayıcı User-Agent uyumsuzluğu giderildi; engellenen sayfalarda ilgili site adı doğru gösterilir.'
            ]
          }
        }
      ]
    },
    {
      version: '0.9.0',
      date: '2026-12-30',
      title: {
        en: 'PoE2 Ashmark Rebrand, Home Hub, Build Link Sync & Diff, Atlas Readiness & Waystone Endgame Calibration',
        tr: 'PoE2 Ashmark Marka Dönüşümü, Ana Sayfa Hub, Linkten Build Güncelleme & Diff, Atlas Hazırlık ve Waystone Optimizasyonu'
      },
      summary: {
        en: 'Rebrands the application, executable, installer, and updater to PoE2 Ashmark with an Obsidian Graphite & Brushed Silver design, blurred Windows titlebar, and custom backdrops across every module. Adds an interactive Home Hub, Build Link Sync & Diff Changelog, in-place Atlas build/readiness planning, a Trade matching fix for Diamond option modifiers, and calibrated 8–10 Mod / High-Rarity Waystone scoring.',
        tr: 'Uygulamayı, EXE/kurulum paketini ve güncelleyiciyi PoE2 Ashmark markasına taşır; koyu grafit & mat gümüş yüzeyler, buzlu cam Windows başlık çubuğu ve tüm sayfalara özel atmosfer görselleri sunar. Yeni Ana Sayfa Hub, Linkten Build Güncelleme & Değişiklik Raporu (Diff), Atlas "Haritaya Girmeden Önce" risk kartı, Trade Diamond stat düzeltmesi ve 8–10 Mod / Yüksek Rarity Waystone puanlamasını içerir.'
      },
      sections: [
        {
          heading: {
            en: 'PoE2 Ashmark Brand, Design System & Home Hub',
            tr: 'PoE2 Ashmark Marka Kimliği, Tasarım Dili & Ana Sayfa Hub'
          },
          items: {
            en: [
              'Full visual rebrand to PoE2 Ashmark (logo, EXE & Setup icon, frosted smoky Windows titlebar, obsidian graphite panels, brushed silver CTAs, and atmospheric backdrops across all 10 workspaces).',
              'Added the Home Hub start screen showing your active build portrait, quick Planner/Library actions, active league & filter strip, recent price check history, and categorized module launcher.',
              'Updated the In-App Updater Center, standalone silent PowerShell updater, and Trade / Waystone overlays to PoE2 Ashmark branding and colors.'
            ],
            tr: [
              'Uygulama adı, EXE/kurulum ikonu, buzlu cam Windows başlık çubuğu, koyu grafit kartlar, gümüş birincil butonlar ve 10 modül arka planıyla PoE2 Ashmark kimliğine geçildi.',
              'Uygulama açılışını aktif build kartı, lig/filtre durumu, son fiyat sorguları ve tek tıkla araç erişimi sunan Ana Sayfa Hub ile yeniledi.',
              'Uygulama içi Güncelleme Merkezi, sessiz PowerShell güncelleyici ve Trade / Waystone overlay ekranları PoE2 Ashmark logosu ve renkleriyle uyarlandı.'
            ]
          }
        },
        {
          heading: {
            en: 'Build Link Sync & Changelog Diff + Atlas Readiness',
            tr: 'Linkten Build Güncelleme (Diff) & Atlas Harita Hazırlığı'
          },
          items: {
            en: [
              'Added Build Link Sync & Changelog Diff: re-fetch pobb.in, Mobalytics, or poe.ninja builds via button or optional background pobb.in auto-check, inspect slot-by-slot gear/mod/rune, gem level, and passive node differences, and preserve personal quest/note progress.',
              'Integrated a direct build selector & URL importer into Atlas & Endgame, added the "Before Entering Map" Waystone + Tablet compatibility card, and highlighted next Atlas passive routes.'
            ],
            tr: [
              'Build Arşivi ve Planlayıcı\'ya "Linkten Güncelle" ve arka plan pobb.in otomatik kontrolü eklendi; yeni sürümde değişen eşyalar, rün/stat farkları, gem seviyeleri ve pasif düğümler net değişiklik raporu olarak gösterilir.',
              'Atlas & Endgame ekranına doğrudan build seçici/içe aktarma, "Haritaya Girmeden Önce" risk kartı ve sıradaki Atlas hedef rotası vurgulaması eklendi.'
            ]
          }
        },
        {
          heading: {
            en: 'Map / Waystone Analyzer & Trade Overlay Fixes',
            tr: 'Harita / Waystone Analizi & Trade Overlay İyileştirmeleri'
          },
          items: {
            en: [
              'Fixed the packaged .exe "Bundled dataset loader is only available in Node/Electron main process" crash in Map Analyzer by loading Passive Tree keystone data safely via IPC.',
              'Calibrated Waystone scoring for PoE 2 Endgame (8–10 Mod corrupted maps, 30–40%+ Item/Monster Rarity, Overrun by the Abyssal), added Market/Farm Tier badges (S+ / S / A / B / C), and added a poe2way-style Stash Regex copy tool.',
              'Fixed Diamond option-suffixed Trade stat matching (0/2 vs 2/2 mismatch), locked listing filter snapshots against live edits, separated lowest vs median prices, and raised right-panel readability.'
            ],
            tr: [
              'Paketli .exe açılışında Harita Analizi\'nin "Bundled dataset loader..." hatası verip çalışmaması IPC tabanlı güvenli pasif ağaç yüklemesiyle tamamen giderildi.',
              'Waystone puanlaması PoE 2 Endgame metasına uyarlandı (8–10 Mod, %30–40+ Rarity ve Overrun Abyssal çarpanları), Tier S+/S/A/B/C değerleme rozeti ve poe2way tarzı Stash Filter Regex kopyalayıcı eklendi.',
              'Trade Overlay\'de Diamond option statlarının ilan karşılaştırmasında 0/2 görünme hatası çözüldü, en düşük / medyan fiyat özeti ayrıştırıldı ve panel opaklığı güçlendirildi.'
            ]
          }
        }
      ]
    },
    {
      version: '0.8.15',
      date: '2026-12-28',
      title: {
        en: 'Economy Forgemarks & Hides, Unique/Diamond Trade Stats, DPS Filter & Full Rune Effects',
        tr: 'Ekonomi Forgemark/Iron/Hide, Unique/Diamond Trade Statları, DPS Filtresi & Tam Rün Özellikleri'
      },
      summary: {
        en: 'Adds missing Conquerors Forgemarks (Crimson/Sanguine/Sovereign Iron & Scarlet/Incurable/Undying Hide) and Verisium items with fixed icons in Economy Hub; makes Unique/Diamond (Prism of Belief, Megalomaniac, From Nothing, Astramentis, Grants Skill) stats selectable; adds weapon Total/Phys/Ele DPS filtering, Q20 DPS normalization, and T1 hybrid tier merging in Trade Overlay; and syncs all 319 PoE 2 Rune, Soul Core & Idol effects in Build Planner.',
        tr: 'Ekonomi Merkezine eksik Conquerors Forgemark (Crimson/Sanguine/Sovereign Iron, Scarlet/Incurable/Undying Hide) ve Verisium kategorileri ile görseller eklendi; Trade Overlay\'de Unique/Diamond statları seçilebilir yapıldı, silah Total/Phys/Ele DPS filtresi ve T1 hibrit eşleşme düzeltildi; Build Planlayıcı\'da tüm 319 PoE 2 Rün/Soul Core/Idol özellikleri senkronize edildi.'
      },
      sections: [
        {
          heading: {
            en: 'Economy Hub — Conquerors Forgemarks, Verisium & Item Icons',
            tr: 'Ekonomi & Piyasa — Forgemark, Verisium & Görsel Çözümlemesi'
          },
          items: {
            en: [
              'Added Forgemarks & Hides (Crimson Iron, Sanguine Iron, Sovereign Iron, Scarlet Hide, Incurable Hide, Undying Hide, Bloodvials, Sanguar items) and Verisium Alloys/Crests to Economy syncing.',
              'Improved GGG metadata leaf matching for Uncut Gems and Runes, and added no-referrer CDN loading with category fallback icons.'
            ],
            tr: [
              'Ekonomi senkronizasyonuna Forgemark & Deriler (Crimson/Sanguine/Sovereign Iron, Scarlet/Incurable/Undying Hide, Bloodvial\'lar) ve Verisium Alloy/Crest kalemleri eklendi.',
              'Uncut Gem ve Rün metadata görsel eşlemeleri iyileştirildi; harici görseller için fallback koruması eklendi.'
            ]
          }
        },
        {
          heading: {
            en: 'Trade Overlay — Unique/Diamond Stats, DPS Filtering & Hybrid T1 Fix',
            tr: 'Trade Overlay — Unique/Diamond Statları, DPS Filtreleme & T1 Hibrit Düzeltmesi'
          },
          items: {
            en: [
              'Refreshed bundled PoE 2 stat & item catalogues (9,666 stats / 4,445 items) and fixed selection on Diamond/Unique jewels (Prism of Belief, Megalomaniac with OR altIds, Astramentis, Grants Skill, Limited to/Radius headers).',
              'Added Fire/Cold/Lightning Damage parsing + Q20 normalized DPS display and a Total DPS / Phys DPS / Ele DPS ≥ search filter for weapons.',
              'Preserved highest combined tier (e.g. P1 + P4) on T1 Hybrid Physical weapons and summed multi-line same-hash rolls during listing comparison.'
            ],
            tr: [
              'Güncel PoE 2 stat ve eşya katalogları yenilendi; Diamond ve Unique eşya statları (Prism of Belief, Megalomaniac, Astramentis, Grants Skill) seçilebilir hale getirildi.',
              'Silah DPS hesabına Fire/Cold/Lightning hasarları ve Q20 normalize DPS eklendi; Total DPS / Phys DPS / Ele DPS ≥ arama filtresi getirildi.',
              'T1 Hibrit stat birleşimlerinde en yüksek tier korunur ve ilan karşılaştırmasında aynı hash satırları toplam değer üzerinden eşleştirilir.'
            ]
          }
        },
        {
          heading: {
            en: 'Build Planner — Complete PoE 2 Rune, Soul Core & Idol Sync',
            tr: 'Build Planlayıcı — Tam PoE 2 Rün, Soul Core & Idol Özellikleri'
          },
          items: {
            en: [
              'Synchronized 319 PoE 2 Augments (including Perfect Iron Rune and special Socket-bound runes like Astrid\'s Creativity +1 Crafted Modifiers) with slot-aware effects on socket chips and hover cards.'
            ],
            tr: [
              'Perfect Iron Rune ve Astrid\'s Creativity (+1 Crafted Modifiers / Socket-bound) dahil 319 PoE 2 Rün/Soul Core/Idol özelliğinin tamamı yuva çiplerine ve hover kartlarına entegre edildi.'
            ]
          }
        }
      ]
    },
    {
      version: '0.8.14',
      date: '2026-12-27',
      title: {
        en: 'Trade Rune Socket Filter, Unmatched Stat Fix & Build Planner Tier Cards',
        tr: 'Trade Rün Slotu Filtresi, Stat Eşleşme Düzeltmesi & Build Planlayıcı Tier Kartları'
      },
      summary: {
        en: 'Adds minimum Rune Socket filtering (rune_sockets) in Trade Overlay, resolves previously unmatched Spirit / Accuracy / Attack Speed / Reduced Duration & Attribute Requirement stats against the official PoE 2 Trade catalogue, and brings live P1–P10 / S1–S10 tier badges to Build Planner item tooltips and inspector.',
        tr: 'Trade Overlay\'e hızlı Rün Slotu filtresi (Sockets ≥), resmî PoE 2 kataloğunda eşleşmeyen Spirit / Accuracy / Attack Speed / Reduced Duration ve Attribute Requirements statlarının düzeltilmesi ile Build Planlayıcı eşya hover kartları ve inceleyicisine P1–P10 / S1–S10 tier rozetleri eklendi.'
      },
      sections: [
        {
          heading: {
            en: 'Trade Overlay — Rune Sockets & Stat Matching Fixes',
            tr: 'Trade Overlay — Rün Slotu Filtresi & Stat Eşleşme Düzeltmeleri'
          },
          items: {
            en: [
              'Added a compact Rune Sockets selector (Sockets ≥ Any / 1+ / 2+ / 3+ / 4+) mapped directly to PoE 2 Trade equipment_filters.rune_sockets, plus header socket count display (e.g. 3S).',
              'Fixed duplicate Trade hash collisions (such as +to Spirit on body armours, to all Attributes, Critical Hit Chance, and Keystone variants) and added Martial Weapon vs Ring/Armour Local/Global disambiguation (Accuracy Rating, Attack Speed, Foci ES).',
              'Added automatic inverted polarity handling for negated PoE 2 stats stored as negative "increased" values on the Trade server (reduced Poison Duration on you, reduced Attribute Requirements, reduced Slowing Potency) with clean positive UI bounds and green listing comparison.'
            ],
            tr: [
              'Trade Overlay\'e doğrudan PoE 2 Trade equipment_filters.rune_sockets ile çalışan Rün Slotu ≥ (Hepsi / 1+ / 2+ / 3+ / 4+) seçici ve eşya başlığında soket sayısı (3S) göstergesi eklendi.',
              'Zırhlardaki +to Spirit, tüm nitelikler, Critical Hit Chance ve Keystone çakışmalarının "Eşleşmedi" hatası vermesi düzeltildi; silah ve yüzük/eldivenlerdeki yerel/global (Accuracy, Attack Speed, Foci ES) ayrımı netleştirildi.',
              'PoE 2 Trade sunucusunda negatif "increased" olarak tutulan statlar (reduced Poison Duration on you, reduced Attribute Requirements, reduced Slowing Potency) otomatik çözülür; arayüzde normal pozitif Min/Fark değerleriyle çalışır.'
            ]
          }
        },
        {
          heading: {
            en: 'Build Planner — Hover Item Cards & Affix Tier Badges',
            tr: 'Build Planlayıcı — Eşya Hover Kartları & Affix Tier Rozetleri'
          },
          items: {
            en: [
              'Hovering equipped gear slots, flasks, charms, or Passive Tree jewels in Build Planner now opens a rarity-themed PoE 2 card displaying core stats and square P1–P10 / S1–S10 / I / R / F / D / C / B / U tier badges.',
              'Added matching square tier badges with Prefix/Suffix, Tier, and modifier level tooltips in the right-side Equipment Inspector and improved Mobalytics standalone range tier matching.'
            ],
            tr: [
              'Build Planlayıcı\'da ekipman slotları, flasklar, charmlar ve jewel\'ların üzerine gelince nadirlik renkli PoE 2 kartı içinde tüm statlar ve P1–P10 / S1–S10 / I / R / F / D / C / B / U tier rozetleri görüntülenir.',
              'Sağ Eşya İnceleyici satırlarına da aynı kare tier rozetleri ve hover detayları eklendi; Mobalytics parantezli aralık modları (45-54% gibi) için tier eşleştirmesi güçlendirildi.'
            ]
          }
        }
      ]
    },
    {
      version: '0.8.13',
      date: '2026-12-27',
      title: {
        en: 'Trade Overlay Mod Tiers (P1/S1), Loot Filter Override Fix & Mobalytics Multi-Stage Import',
        tr: 'Trade Overlay P1/S1 Tier Rozetleri, Loot Filter Kural Düzeltmesi & Mobalytics Aşamalı Build Aktarımı'
      },
      summary: {
        en: 'Major quality update across Trade Overlay (square P1–P10 / S1–S10 tier badges, DPS summary, decluttered listings & history), Loot Filter Studio (top-priority item Show/Hide overrides), Mobalytics Early/Leveling/Endgame stage import, Crafting Lab fast clipboard flow, Economy 95% sync fix, and Build Planner rarity cards.',
        tr: 'Trade Overlay (kare P1–P10 / S1–S10 tier rozetleri, DPS özeti, sadeleştirilmiş ilanlar ve geçmiş), Loot Filter Studio (en üst öncelikli eşya kuralları), Mobalytics tüm aşamalar, Crafting Lab hızlı pano yükleme, Ekonomi %95 takılma düzeltmesi ve Build Planlayıcı nadirlik renklerini içerir.'
      },
      sections: [
        {
          heading: {
            en: 'Trade Overlay Tiers & Streamlined UI',
            tr: 'Trade Overlay Tier Rozetleri & Sade Arayüz'
          },
          items: {
            en: [
              'Extracts live Prefix/Suffix tiers (P1–P10, S1–S10), affix names, mod levels, and roll brackets from both official PoE 2 Trade API listings and copied items.',
              'Replaces verbose mod tags with compact square P/S tier badges, adds weapon DPS / armour summary chips, collapses redundant comparison tables, adds compact estimate pills, and includes a quick History drawer.',
              'Fixed oversized item artwork overflowing Trade Overlay boxes and resolved PoE2DB item asset loading across searches.'
            ],
            tr: [
              'Resmi PoE 2 Trade API ilanlarından ve kopyalanan eşyalardan Prefix/Suffix tier (P1–P10, S1–S10), affix adı ve mLvl bilgilerini çeker.',
              'Uzun etiketler yerine yanlarda kare P/S tier rozetleri gösterir; DPS/Defans satırı, tek satır fiyat chipleri, sade ilan kartları ve son aramalar geçmişi eklendi.',
              'Trade Overlay kutularından taşan ve bazı aramalarda yüklenmeyen eşya görselleri düzeltildi.'
            ]
          }
        },
        {
          heading: {
            en: 'Mobalytics Progression Stages, Artwork & Loot Filter Fix',
            tr: 'Mobalytics Aşamaları, Eşya Görselleri & Loot Filter Düzeltmesi'
          },
          items: {
            en: [
              'Fixed Mobalytics imports discarding Leveling / Early Endgame / Endgame sets and synced switching across gear sets, weapon sets, skills, and passive specs.',
              'Eliminated PoE2DB search navbar image poisoning (endgamemap1.webp) on Rare/Magic items and added Mobalytics-style rarity colors in Build Planner.',
              'Fixed Loot Filter Studio item Show/Hide overrides (e.g. Greatsword) silently inheriting hidden UnidentifiedItemTier >= 5 gates from Duelist Tier 5.'
            ],
            tr: [
              'Mobalytics importlarında artık Leveling / Early Endgame / Endgame aşamalarının tamamı (ekipman, silah seti, skill ve pasif ağacıyla) içe aktarılır.',
              'Rare/Magic eşyalarda yanlış çıkan tablet ikonu hatası (endgamemap1.webp) giderildi ve Build Planlayıcıya nadirlik çerçeve/arka plan renkleri (Sarı/Mavi/Turuncu) eklendi.',
              'Loot Filter Studio\'da eşyaya özel Her Zaman Göster / Gizle kuralları artık taban kuraldaki gizli UnidentifiedItemTier >= 5 şartını miras almadan en üst öncelikle çalışır.'
            ]
          }
        },
        {
          heading: {
            en: 'Crafting Lab & Economy Sync Reliability',
            tr: 'Crafting Lab Hızlı Pano & Ekonomi Senkronizasyonu'
          },
          items: {
            en: [
              'Promoted one-click Load Clipboard (Ctrl+C) and direct Ctrl+V pasting inside Crafting Lab, and fixed item icon resolution.',
              'Fixed Economy Hub progress stalling at 95% (or intermediate percentages) by guaranteeing terminal completion events.'
            ],
            tr: [
              'Crafting Lab\'de tek tık Panodan Yükle (Ctrl+C) ve doğrudan Ctrl+V desteği eklendi; eşya görselleri düzeltildi.',
              'Ekonomi & Piyasa senkronizasyonunun %95 veya ara yüzdelerde takılma hatası giderildi.'
            ]
          }
        }
      ]
    },
    {
      version: '0.8.12',
      date: '2026-12-27',
      title: {
        en: 'Mobalytics URL Build Import Fix & Verified Obsidian Updater',
        tr: 'Mobalytics Linkten Build Çekme Düzeltmesi & Özel Obsidian Güncelleyici'
      },
      summary: {
        en: 'Fixes a template-escaping bug breaking Mobalytics URL build imports and bundles all standalone Obsidian & Gold Updater, UTF-8 BOM Turkish encoding, and Build Planner audit fixes.',
        tr: 'Mobalytics linkinden build çekerken oluşan şablon regex kaçış hatasını giderir; özel Obsidian & Altın Güncelleyici, UTF-8 BOM Türkçe karakter düzeltmeleri ve Build Planner audit geliştirmelerini içerir.'
      },
      sections: [
        {
          heading: {
            en: 'Mobalytics Import & Obsidian Updater',
            tr: 'Mobalytics İçe Aktarma & Obsidian Güncelleyici'
          },
          items: {
            en: [
              'Converted browser DOM extractor to extractMobalyticsDomData.toString() so Mobalytics builds cleanly load all equipment sets, skill groups, artwork, and passive trees.',
              'Includes WScript detached Obsidian & Gold Updater with UTF-8 BOM and unquoted NSIS /D= install path.'
            ],
            tr: [
              'Mobalytics DOM ayrıştırıcı extractMobalyticsDomData.toString() yapısına taşındı; tüm ekipman setleri, skiller, ikonlar ve pasif ağacı eksiksiz içe aktarılır.',
              'WScript ayrık başlatıcı, UTF-8 BOM ve tırnaksız NSIS /D= destekli özel Obsidian & Altın Güncelleyici penceresi dahildir.'
            ]
          }
        }
      ]
    },
    {
      version: '0.8.11',
      date: '2026-12-27',
      title: {
        en: 'Full Build Planner Audit: Item Classes, Skill Icons & Apostrophe Resolution',
        tr: 'Kapsamlı Build Planlayıcı Audit: Eşya Sınıfları, Skill İkonları & Açıklamalar'
      },
      summary: {
        en: 'Deep audit fix across PoB2/Mobalytics item classification (Druid Talismans, Daggers, Flails, Conquerors Body Armours/Accessories), SkillIcons preservation across saves, PoE2DB itembox/search fallback, and rune/unique loose artwork matching.',
        tr: 'Build Planlayıcıdaki tüm eşya ve skill zincirini denetler: kayıt sonrası kaybolan skill ikonları, Conquerors silah/zırh/takı/jewel sınıflandırmaları, kesme işaretsiz PoE2DB ve Mobalytics görsel/mod çözümlemesi eksiksiz düzeltildi.'
      },
      sections: [
        {
          heading: {
            en: 'Item Classification, Artwork & Unique Mod Resolution',
            tr: 'Eşya Sınıflandırma, İkon ve Unique Mod Çözümlemesi'
          },
          items: {
            en: [
              'Fixed Druid Talismans misclassified as Amulets (now properly treated as 2H Weapons with Weapon 2 lock & DPS support) and added Conquerors Daggers/Knives, Flails, Axes, Plate/Regalia/Markings Body Armours, Pendants, Signets, and Time-Lost Jewels.',
              'Preserved /SkillIcons/ URLs in sanitizeIconMap, increased icon quota to 90 skipping already-cached local gems, added PoE2DB itemboximage + search fallback for Runes/Soul Cores/apostrophe Uniques, and extracted Mobalytics DOM item filenames cleanly.'
            ],
            tr: [
              'Druid Talismanları yanlışlıkla Amulet yerine artık 2H Silah (Talismans) olarak tanınıyor; Conquerors Daggers/Knives, Flails, Baltalar, Plate/Regalia/Markings zırhlar, Pendant/Signet takılar ve Jewel tipleri eklendi.',
              'Kayıt sırasında SkillIcons URL’lerini silen sanitizeIconMap hatası giderildi; PoE2DB Rune/Soul Core/Unique görsel ve mod çözümlemesi güçlendirildi, Mobalytics dosya adlarından ikon eşlemesi ve Flask hover kartları eklendi.'
            ]
          }
        }
      ]
    },
    {
      version: '0.8.10',
      date: '2026-12-27',
      title: {
        en: 'Hotfix: Fixed Update Center & Patch Notes Button Initialization',
        tr: 'Düzeltme: Güncelle ve Yama Notları Butonları Düzeltildi'
      },
      summary: {
        en: 'Resolves a script initialization order bug that prevented the sidebar Check Updates button, Patch Notes modal, and right-click gear editor from opening in v0.8.8/v0.8.9.',
        tr: 'v0.8.8 ve v0.8.9 sürümlerinde Güncelle butonu, Yama Notları penceresi ve sağ tık menüsünün açılmasını engelleyen başlatma sırası hatasını düzeltir.'
      },
      sections: [
        {
          heading: {
            en: 'Updater & Release Notes Hotfix',
            tr: 'Güncelleme & Yama Notları Düzeltmesi'
          },
          items: {
            en: [
              'Moved APP_RELEASE_VERSION declaration to top of renderer.js so initUpdaterUi, Check Updates, Patch Notes modal, and Build Planner context menus initialize with zero errors.',
              'Includes all Conquerors 1.0 gem name/icon sync improvements and the standalone Obsidian & Gold Updater.'
            ],
            tr: [
              'APP_RELEASE_VERSION tanımı renderer.js en başına alındı; Güncelle butonu, Yama Notları modalı ve Build Planlayıcı sağ tık menüleri hatasız çalışır hale getirildi.',
              'Conquerors 1.0 skill/support isim-ikon eşleşmeleri ve özel Obsidian & Altın güncelleyici penceresi dahildir.'
            ]
          }
        }
      ]
    },
    {
      version: '0.8.9',
      date: '2026-12-27',
      title: {
        en: 'Conquerors 1.0 Gem Name & Icon Sync + Standalone Obsidian Updater',
        tr: 'Conquerors 1.0 Skill/Support İsim & İkon Optimizasyonu + Özel Obsidian Güncelleyici'
      },
      summary: {
        en: 'Fixes internal Mobalytics/.build gem names & icons (Shadow Daggers & Conquerors 1.0 gems) and introduces a standalone Obsidian & Gold Updater window that applies updates silently and restarts the app.',
        tr: 'Mobalytics/.build ithalatlarındaki dahili skill/support isimlerini ve eksik ikonları Conquerors 1.0 gerçek adlarıyla düzeltir; Setup penceresi yerine özel Obsidian & Altın bağımsız güncelleyici ekranını devreye alır.'
      },
      sections: [
        {
          heading: {
            en: 'Skill & Support Gem Name, Icon & Tooltip Sync',
            tr: 'Skill & Support İsim, İkon ve Tooltip Senkronizasyonu'
          },
          items: {
            en: [
              'Mapped Conquerors 1.0 internal .build gem IDs to real in-game names (Comorbidity -> Escalating Poison, Deceleration II -> Heavy Projectiles II, Inspiration II -> Efficiency II, Arcane Tempo II -> Rapid Casting II, Overpower II -> Stun II, Soul Thief -> Mana Leech, Chaos Infusion -> Chaos Attunement, Additional Remnant II -> Abundant Remnants II, Dissipate II -> Harmonic Remnants II, Interlude II -> Remnant Resonance, plus Tacati\'s Ire, Khatal\'s Rejuvenation, Uul-Netol\'s Embrace).',
              'Added tier-preserving tooltip lookup, loose apostrophe/hyphen gem icon matching, and dynamic PoE2DB icon backfill directly onto skill group cards.'
            ],
            tr: [
              'Conquerors 1.0 dahili .build gem ID’leri gerçek oyun adlarına çevrildi (Comorbidity -> Escalating Poison, Deceleration II -> Heavy Projectiles II, Inspiration II -> Efficiency II, Arcane Tempo II -> Rapid Casting II, Overpower II -> Stun II, Soul Thief -> Mana Leech, Chaos Infusion -> Chaos Attunement, Additional Remnant II -> Abundant Remnants II, Dissipate II -> Harmonic Remnants II, Interlude II -> Remnant Resonance, Tacati\'s Ire, Khatal\'s Rejuvenation, Uul-Netol\'s Embrace).',
              'Tier koruyan tooltip çözümlemesi, kesme işaretsiz/tiresiz ikon eşleşmesi ve skill kartlarına otomatik PoE2DB ikon aktarımı eklendi.'
            ]
          }
        },
        {
          heading: {
            en: 'Standalone Obsidian & Gold Updater Window',
            tr: 'Özel Obsidian & Altın Bağımsız Güncelleyici Penceresi'
          },
          items: {
            en: [
              'Added a dedicated frameless Obsidian & Gold WPF updater screen (standalone-updater.ps1) that opens on Update & Restart, applies the verified package silently in-place without NSIS Setup dialogs, and relaunches PoE 2 Companion automatically.'
            ],
            tr: [
              'Kur ve Yeniden Başlat tıklandığında Setup penceresi açmadan kendi Obsidian & Altın arayüzümüzde güncellemeyi sessizce kurup uygulamayı otomatik yeniden başlatan bağımsız güncelleyici ekranı eklendi.'
            ]
          }
        }
      ]
    },
    {
      version: '0.8.8',
      date: '2026-12-26',
      title: {
        en: 'Atlas & Endgame Studio V1, Complete Gem Tooltips & In-App Silent Updater',
        tr: 'Atlas & Endgame Studio V1, Eksiksiz Skill Gem Tooltip\'ları & Uygulama İçi Sessiz Güncelleyici'
      },
      summary: {
        en: 'Introduces the authentic 281-node PoE 2 1.0 Conquerors Atlas Passive Tree & Endgame Studio, fixes tiered/renamed Skill & Support Gem hover tooltips, and replaces repetitive Setup wizards with an in-app Obsidian & Gold Update Center.',
        tr: 'Gerçek PoE 2 1.0 Conquerors 281 düğümlü Atlas Pasif Ağacı & Endgame Studio modülü eklendi, eksik skill/support gem hover tooltip\'ları giderildi ve tekrarlayan Setup sihirbazı yerine uygulama içi sessiz güncelleme merkezi getirildi.'
      },
      sections: [
        {
          heading: {
            en: 'Atlas & Endgame Studio V1 (PoE 2 1.0 Conquerors)',
            tr: 'Atlas & Endgame Studio V1 (PoE 2 1.0 Conquerors)'
          },
          items: {
            en: [
              'Built authentic PoE 2 1.0 (Conquerors of Wraeclast) 281-node Atlas Passive Tree across 212 groups with curved orbitRadii arcs, real PoE2DB skill icons, BFS auto-pathing, multi-tree isolation, and Current vs Planned diff.',
              'Added Tablet Laboratory (0-2/3-5/6+ slots + Economy cost), Farm Strategy semantic builder, Progression & Encounters hub, and live Conquerors Castles map snapshot tracker.'
            ],
            tr: [
              'PoE 2 1.0 (Conquerors of Wraeclast) ile uyumlu 281 düğüm / 212 gruplu, kıvrımlı yay bağlantılı ve gerçek ikonlu Atlas Pasif Ağacı, en kısa yol (BFS) planlayıcı, çoklu alt-ağaç bütçesi ve Mevcut/Planlanan karşılaştırması eklendi.',
              'Tablet Laboratuvarı, Farm Stratejisi kurucu, Endgame İlerleme/Karşılaşmalar ve canlı Conquerors Kaleleri ağ haritası takipçisi tek modülde toplandı.'
            ]
          }
        },
        {
          heading: {
            en: 'Skill & Support Gem Hover Tooltips Overhaul',
            tr: 'Skill & Support Gem Hover Bilgileri Düzeltildi'
          },
          items: {
            en: [
              'Resolved missing hover cards for tiered supports without numerals (Close Combat, Feeding Frenzy, Execute, Rapid Attacks), legacy PoE 2 renames (Martial Tempo -> Rapid Attacks I, Scattershot -> Multishot I, Primal Armament -> Elemental Armament I, Inspiration -> Efficiency I, Persistence -> Prolonged Duration I), and meta parenthetical skill names.',
              'Added PoE2DB search fallback, localized EN/TR tooltip labels, and gem-icons fast slug matching.'
            ],
            tr: [
              'Romen rakamı olmayan kademeli support gem’ler (Close Combat, Feeding Frenzy, Execute vb.), eski/değişen PoE 2 isimleri (Martial Tempo -> Rapid Attacks I, Scattershot -> Multishot I, Primal Armament -> Elemental Armament I, Inspiration -> Efficiency I) ve parantezli skill adları için eksik tooltip sorunu çözüldü.',
              'PoE2DB arama fallback’i, hızlı yerel ikon eşleşmesi ve Türkçe/İngilizce tooltip etiket desteği eklendi.'
            ]
          }
        },
        {
          heading: {
            en: 'Silent One-Click Auto-Updater & In-App Update Screen',
            tr: 'Sessiz Tek Tık Güncelleyici & Obsidian Güncelleme Merkezi'
          },
          items: {
            en: [
              'Switched Windows packaging to one-click per-user NSIS (asInvoker) with autoInstallOnAppQuit disabled so future updates apply silently in-place without popping Setup wizards or UAC prompts.',
              'Added a dedicated Obsidian & Gold Update Center modal with 3-step pipeline status, real-time download progress bar & speed, and release highlights.'
            ],
            tr: [
              'Windows kurulumu tek tık (one-click, asInvoker) ve uygulama içi sessiz güncellemeye geçirildi; bundan sonraki sürümlerde tekrar Setup ekranı açılmaz.',
              '3 adımlı durum göstergesi, canlı indirme çubuğu (%, MB/sn) ve sürüm notları önizlemeli Obsidian & Altın Güncelleme Merkezi eklendi.'
            ]
          }
        }
      ]
    },
    {
      version: '0.8.7',
      date: '2026-12-26',
      title: {
        en: 'Economy Hub V1, Crafting Laboratory V1 & Build Full Stat Overview',
        tr: 'Economy Hub V1, Crafting Laboratory V1 & Build Tam Stat Özeti'
      },
      summary: {
        en: 'Major desktop utility expansion adding Economy Hub (GGG Official Exchange + poe.ninja), Crafting Laboratory V1, Build Planner Full Stat Overview, Trade Overlay PoE2MT visual refresh, non-blurring search inputs, and responsive layout fixes.',
        tr: 'Economy Hub (GGG Resmi Borsa + poe.ninja), Crafting Laboratory V1, Build Planlayıcı Tam Stat Özeti, Trade Overlay PoE2MT tasarım yenilemesi, input odak düzeltmeleri ve responsive UI/UX iyileştirmelerini içeren kapsamlı sürüm.'
      },
      sections: [
        {
          heading: {
            en: 'Economy Hub & Currency Market Tracker V1',
            tr: 'Ekonomi & Piyasa Takip Merkezi V1'
          },
          items: {
            en: [
              'Centralized market engine syncing GGG Official Currency Exchange hourly aggregates, trade2/data/static official artwork, and 13 poe.ninja PoE 2 Exchange categories with strict league isolation.',
              'Interactive Price Line + Verified Min/Max Spread Band + Volume Bar charts, full-precision cross-currency converter, 4-item side-by-side comparison, Watchlist groups, and cooldown-protected desktop price alerts.',
              'Integrated live exchange ratios across Crafting Lab, Upgrade Finder, Map Analyzer, and advisory Loot Filter Tier recommendations & Material Cost Basket.'
            ],
            tr: [
              'GGG Resmi Currency Exchange saatlik verileri, resmi statik eşya görselleri ve 13 kategorilik poe.ninja PoE 2 Exchange verilerini lig izolasyonuyla senkronize eden merkezi piyasa motoru eklendi.',
              'Etkileşimli Fiyat + Min/Max Aralığı + Hacim grafikleri, tam hassasiyetli kur dönüştürücü, 4 eşyaya kadar yan yana kıyaslama, Favori grupları ve masaüstü fiyat alarmları getirildi.',
              'Canlı kurlar Crafting Lab, Ekipman Yükseltme, Harita Analizi ve Loot Filter katman önerileri + Materyal Sepeti ile merkezi olarak bağlandı.'
            ]
          }
        },
        {
          heading: {
            en: 'Crafting Laboratory V1 & Trade Overlay PoE2MT',
            tr: 'Crafting Laboratory V1 & Trade Overlay PoE2MT'
          },
          items: {
            en: [
              'Added PoE 2 Crafting Laboratory with Prefix/Suffix inspector, Whittling mod-level targeting, multi-Omen/Essence/Desecration compatibility matrix, bounded Route Finder, seeded Monte Carlo simulator, and 6-axis confidence indicators.',
              'Aligned Trade Overlay & Ctrl+D Price Checker cards, item artwork, currency badges, and Obsidian & Gold visual identity with the PoE2MT desktop standard.'
            ],
            tr: [
              'Prefix/Suffix denetçisi, Whittling mod-seviyesi hedefleme, çoklu Omen/Essence/Desecration matrisi, Rota Bulucu, Monte Carlo simülatörü ve 6 eksenli güvenilirlik göstergeli Crafting Lab modülü eklendi.',
              'Oyun içi Ctrl+D Trade Overlay kartları, eşya görselleri, kur rozetleri ve Obsidian & Altın tasarım dili baştan sona yenilendi.'
            ]
          }
        },
        {
          heading: {
            en: 'Build Planner Full Stat Overview, Input Focus & UI Fixes',
            tr: 'Build Tam Stat Özeti, Input Odak & Arayüz Düzeltmeleri'
          },
          items: {
            en: [
              'Added Build Full Stat Overview between Equipment and Skills combining Gear, Weapon Sets, Jewels, Passives, and Keystones (with PoB tag cleanup, hybrid defences, dual resistances, elemental spell skill levels, and searchable modifier breakdown).',
              'Fixed input focus loss while typing across Crafting Lab, Economy Hub, and Waystone History search fields, resolved Map Analyzer startup regression, and prevented long weapon modifier cards from overflowing narrow panels.'
            ],
            tr: [
              'Build Planlayıcı\'da eşyalar ile skiller arasına Ekipman + Silah Seti + Mücevher + Pasif Ağacı + Keystone verilerini birleştiren aranabilir Build Tam Stat Özeti paneli eklendi (PoB etiketleri, hibrit zırh/ES, çift dirençler, element skill seviyeleri dahil).',
              'Crafting Lab, Ekonomi Hub ve Harita Geçmişi arama/miktar kutularında yazı yazarken oluşan focus kaybı, Harita Analizi açılış hatası ve dar ekranlarda silah modlarının karttan taşma sorunu giderildi.'
            ]
          }
        }
      ]
    },
    {
      version: '0.8.6',
      date: '2026-12-26',
      title: {
        en: 'Loot Filter Studio V4, Full Turkish Overhaul & UI/UX Polish',
        tr: 'Loot Filter Studio V4, Tam Türkçe Çeviri & Arayüz İyileştirmeleri'
      },
      summary: {
        en: 'Rebuilds Loot Filter Studio into a visual non-code editor for Conquerors V3.9 with Currency Tier Board, Theme/Sound Studio, Loot Simulator & Rule Inspector, Profile Management, full Turkish localization, and desktop viewport responsiveness.',
        tr: 'Loot Filter Studio baştan aşağı görsel bir editöre dönüştürüldü (Currency Tahtası, Tema/Ses Stüdyosu, Drop Simülatörü, Kural Denetçisi, Profil Yönetimi); Türkçe çevirideki tüm eksikler tamamlandı ve masaüstü arayüz düzenlemeleri yapıldı.'
      },
      sections: [
        {
          heading: {
            en: 'Loot Filter Studio V4 — Visual Filter Editing',
            tr: 'Loot Filter Studio V4 — Görsel Filtre Editörü'
          },
          items: {
            en: [
              'Editable Conquerors V3.9 base filter layered cleanly with per-item rule splitting and byte-for-byte preservation when unmodified.',
              '3-column Filter Editor with 24 item categories, Ctrl+K instant search, multi-select bulk editing, live drop preview, RGB+Alpha colors, sounds, beams, and minimap icons.',
              'Appearance & Sounds: drag-and-drop Currency Tier Board, 11 Theme Presets with Base vs Custom preview, Sound Studio, and custom .mp3/.wav audio picker.',
              'Loot Simulator & "Why Is This Item Hidden?" Rule Inspector, Conflict & Syntax Diagnostics, Idempotent Build Planner sync, Multi-Profile manager with 3-way base migration, and verified atomic .filter saving with .bak backup.'
            ],
            tr: [
              'Conquerors V3.9 varsayılan filtresi kod yazmadan düzenlenebilir hale getirildi; değiştirilmeyen taban kurallar birebir korunur.',
              '24 kategori, Ctrl+K anlık arama, çoklu seçimle toplu düzenleme, canlı drop etiketi önizlemesi, RGBA renk/ses/ışık/harita ikonu kontrolleriyle 3 panelli Filtre Editörü eklendi.',
              'Currency Katman Tahtası (sürükle-bırak ve tek tıkla taşıma), 11 hazır tema, ses önizleme ve özel .mp3/.wav ses dosyası bağlama özellikleri getirildi.',
              'Drop Simülatörü, "Bu Eşya Neden Gizli?" Kural Denetçisi, Çakışma Analizi, Build Planlayıcı ile tek tık eşitleme, Profil & Yedekleme sistemi ve doğrulamalı güvenli kaydetme (.bak yedeği dahil) eklendi.'
            ]
          }
        },
        {
          heading: {
            en: 'Complete Turkish Localization & Responsive UI/UX',
            tr: 'Kapsamlı Türkçe Çeviri & Arayüz Düzeni'
          },
          items: {
            en: [
              'Completed missing Turkish translations across all views, modals, overlays, placeholders, and button tooltips while keeping game item/BaseType terms accurate.',
              'Eliminated sidebar scrolling and improved input styling on 1366x768 laptop displays.'
            ],
            tr: [
              'Tüm sayfalar, pencereler, overlay ekranları, ipucu metinleri ve yer tutuculardaki eksik/hatalı Türkçe çeviriler gözden geçirilip tamamlandı.',
              '1366x768 dizüstü ekranlarda yan menü taşmaları ve modal girdi stilleri düzeltildi.'
            ]
          }
        }
      ]
    },
    {
      version: '0.8.5',
      date: '2026-12-26',
      title: {
        en: 'Default Loot Filter Fix, Real Class Portraits & Full Changelog',
        tr: 'Varsayılan Filtre Onarımı, Karakter Portreleri & Tüm Sürüm Geçmişi'
      },
      summary: {
        en: 'Fixes the UTF-8 BaseType parsing error in the default Conquerors filter, adds official PoE 2 Class & Ascendancy portraits to Build Library and Build Planner, and consolidates all release notes since v0.8.1.',
        tr: 'Varsayılan Conquerors filtresindeki BaseType kodlama hatası giderildi; Build Arşivi ve Build Planlayıcıya resmi PoE 2 sınıf/ascendancy görselleri eklendi ve v0.8.1\'den bugüne tüm yama notları tek ekranda toplandı.'
      },
      sections: [
        {
          heading: {
            en: 'Default Conquerors Loot Filter Fix',
            tr: 'Varsayılan Loot Filter Düzeltmesi'
          },
          items: {
            en: [
              'Fixed double-encoded UTF-8 characters ("MÃ³rrigan\'s Insight" → "Mórrigan\'s Insight", "OisÃ­n\'s Oath" → "Oisín\'s Oath") that prevented PoE 2 from loading Line 2588 in ALPER_V3_9_Conquerors.filter.',
              'Verified balanced quotes and BaseType syntax across the entire bundled filter; re-save once from Loot Filter Studio ("Save Filter to Game") to update your game folder.'
            ],
            tr: [
              'PoE 2\'nin ALPER_V3_9_Conquerors.filter 2588. satırda hata vermesine yol açan bozuk karakterler ("MÃ³rrigan\'s Insight" → "Mórrigan\'s Insight" ve "OisÃ­n\'s Oath" → "Oisín\'s Oath") düzeltildi.',
              'Tüm varsayılan filtre baştan sona doğrulandı; Loot Filter ekranından "Filtreyi Oyuna Kaydet" diyerek oyun klasöründeki dosyayı tek tıkla güncelleyebilirsin.'
            ]
          }
        },
        {
          heading: {
            en: 'PoE 2 Class & Ascendancy Character Portraits',
            tr: 'Gerçek PoE 2 Karakter & Ascendancy Görselleri'
          },
          items: {
            en: [
              'Bundled official PoE 2 illustrations for all base classes and ascendancies (Master at Arms, Deadeye, Titan, Stormweaver, Infernalist, Invoker, Amazon, Oracle, etc.).',
              'Replaced plain letter badges with framed character artwork across Build Library rows, the selected Build Overview hero, and the Build Planner header.'
            ],
            tr: [
              'Tüm PoE 2 ana sınıfları ve Ascendancy\'leri (Master at Arms, Deadeye, Titan, Stormweaver, Infernalist, Invoker, Amazon, Oracle vb.) için resmi karakter görselleri uygulamaya gömüldü.',
              'Build Arşivi listesi, seçili build özeti ve Build Planlayıcı üst başlığındaki sade harf kutuları yerine gerçek karakter portreleri getirildi.'
            ]
          }
        },
        {
          heading: {
            en: 'Complete Bilingual Release Timeline',
            tr: 'Tam Sürüm Geçmişi (v0.8.1 → v0.8.5)'
          },
          items: {
            en: [
              'Patch Notes now include the full changelog starting from the very first desktop release (v0.8.1 through v0.8.5).'
            ],
            tr: [
              'İlk yayından (v0.8.1) bugüne kadar çıkarılan tüm güncellemeler ve özellikler bu Yama Notları penceresinde birleştirildi.'
            ]
          }
        }
      ]
    },
    {
      version: '0.8.4',
      date: '2026-12-26',
      title: {
        en: 'Trade Overlay Fix, Trade2 Stat Picker & Clean Price Checker',
        tr: 'Trade Overlay Onarımı, Trade2 Stat Seçici & Fiyat Sorgula Yenilemesi'
      },
      summary: {
        en: 'Fixed Ctrl+D and Build Planner Trade Overlay lookups, upgraded Equipment Editor with a searchable PoE 2 Trade stat picker, and streamlined Price Checker.',
        tr: 'Oyun içi Ctrl+D ve Overlay arama hatası giderildi; Ekipman Düzenleyiciye PoE 2 Trade tarzı stat arama eklendi ve Fiyat Sorgula yenilendi.'
      },
      sections: [
        {
          heading: { en: 'Changes', tr: 'Değişiklikler' },
          items: {
            en: [
              'Fixed "resolveIconsForNames is not defined" breaking both in-game Ctrl+D checks and Build Planner "Search in Overlay".',
              'Added searchable PoE 2 Trade stat filter catalog (Explicit, Implicit, Augment) with inline numeric values and structured modifier rows.',
              'Replaced the oversized empty box in Price Checker with a compact League + Clipboard Check bar and collapsible Manual Paste drawer.'
            ],
            tr: [
              'Oyun içi Ctrl+D ve "Search in Overlay" aramalarını bozan resolveIconsForNames hatası giderildi.',
              'Ekipman Düzenleyiciye PoE 2 Trade stat veritabanından (Explicit, Implicit, Augment) değer girerek stat arama & ekleme eklendi.',
              'Fiyat Sorgula sayfasındaki gereksiz boş metin alanı kaldırılarak kompakt Lig + Panodan Sorgula çubuğuna geçildi.'
            ]
          }
        }
      ]
    },
    {
      version: '0.8.3',
      date: '2026-12-26',
      title: {
        en: 'Right-Click Equipment Editor, Price History & Patch Notes',
        tr: 'Sağ Tık Ekipman Düzenleyici, Fiyat Geçmişi & Yama Notları'
      },
      summary: {
        en: 'Customize and upgrade Build Planner gear via right-click context menu, browse Ctrl+D price lookup history, and view bilingual patch notes.',
        tr: 'Build Planlayıcıda eşyalara sağ tıklayıp değiştirme/stat yükseltme, Ctrl+D fiyat arama geçmişi ve çift dilli yama notları eklendi.'
      },
      sections: [
        {
          heading: { en: 'Changes', tr: 'Değişiklikler' },
          items: {
            en: [
              'Right-click any primary slot, flask, charm, or jewel in Build Planner to Edit/Change base (with "Keep current stats" toggle), upgrade rolls (+10%/+20%/+35%), paste from clipboard, or clear.',
              'Every Ctrl+D in-game check and clipboard lookup saves automatically into Price Checker Search History with price range, icon, and 1-click Build Comparator send.'
            ],
            tr: [
              'Build Planlayıcıdaki tüm slot, flask, charm ve jewellere sağ tık menüsü; gerçek BaseType/Unique seçici, "statları koru" modu ve +%10/+%20/+%35 stat yükseltme eklendi.',
              'Ctrl+D ile oyun içinden bakılan her eşya Fiyat Geçmişine fiyat aralığı ve ikonuyla otomatik kaydedilip tek tıkla Build Karşılaştırıcıya gönderilebilir hale geldi.'
            ]
          }
        }
      ]
    },
    {
      version: '0.8.2',
      date: '2026-12-25',
      title: {
        en: 'PoE 2 Skill & Support Gem Tooltips & Silent Auto-Update',
        tr: 'Skill & Support Gem Kartları & Sessiz Güncelleme'
      },
      summary: {
        en: 'Hovering any Skill, Spirit, or Support gem shows PoE2DB tags, requirements, description, and modifiers; updates now install silently without re-opening Setup.',
        tr: 'Skill/Support gemlerinin üzerine gelince PoE2DB detaylı bilgi kartları açılır; sonraki güncellemeler Setup penceresi açılmadan arka planda kurulur.'
      },
      sections: [
        {
          heading: { en: 'Changes', tr: 'Değişiklikler' },
          items: {
            en: [
              'Floating PoE 2 Gem hover cards with local disk caching, excluding internal PoE2DB debug flags.',
              'Switched autoUpdater.quitAndInstall(true, true) for silent background updates and automatic relaunch.'
            ],
            tr: [
              'Gem ikonları, etiketler, mana/spirit maliyeti, gereksinimler ve statları gösteren yerel önbellekli gem bilgi kartları eklendi.',
              'Otomatik güncelleme kurulumu Setup sihirbazı açmayacak şekilde sessiz arka plan moduna (quitAndInstall(true, true)) geçirildi.'
            ]
          }
        }
      ]
    },
    {
      version: '0.8.1',
      date: '2026-12-25',
      title: {
        en: 'Initial Public Release — Conquerors of Wraeclast Companion',
        tr: 'İlk Masaüstü Sürümü — Conquerors of Wraeclast Companion'
      },
      summary: {
        en: 'First packaged release combining Trade Overlay, Conquerors Loot Filter Studio, Build Library & Planner, Interactive Passive Tree, Upgrade Finder, Map & Waystone Analyzer, and EN/TR support.',
        tr: 'Trade Overlay, Loot Filter Stüdyosu, Build Arşivi/Planlayıcı, İnteraktif Pasif Ağacı, Ekipman Yükseltme Bulucu, Harita & Waystone Analizi ve otomatik Türkçe/İngilizce dil desteği ile ilk yayın.'
      },
      sections: [
        {
          heading: { en: 'Core Modules', tr: 'Temel Modüller' },
          items: {
            en: [
              'In-game Trade Overlay (Ctrl+D) with Official PoE 2 Trade filters, Orb currency icons, and Corrupted toggle.',
              'Build Library & Build Planner supporting Mobalytics, poe2.ninja Meta, pobb.in, PoB2 codes, Multi-Equipment & Weapon Sets I–III, and Interactive Passive & Ascendancy Tree.',
              'Equipment Upgrade Finder (semantic stat aggregation & live Trade search) and Map Intelligence & Waystone Analyzer (tier-verified mod scoring, Tablet layers & dangerous combo warnings).'
            ],
            tr: [
              'Resmi PoE 2 Trade filtreleri, Orb ikonları ve Corrupted desteğiyle oyun içi Ctrl+D Fiyat Overlay.',
              'Mobalytics, poe2.ninja, pobb.in ve PoB2 destekli Build Arşivi, Ekipman Setleri / Weapon Set I–III, İnteraktif Pasif & Ascendancy Ağacı.',
              'Ekipman Yükseltme Bulucu (semantik stat birleştirme & canlı arama) ve Harita / Waystone Analizi (Tablet katmanları, risk/loot puanlaması ve tehlikeli mod uyarıları).'
            ]
          }
        }
      ]
    }
  ];

  function getNotesForVersion(version) {
    const clean = String(version || '').replace(/^v/i, '').trim();
    return RELEASE_NOTES.find(r => r.version === clean) || RELEASE_NOTES[0];
  }

  function localizeNote(note, lang = 'en') {
    const l = lang === 'tr' ? 'tr' : 'en';
    return {
      version: note.version,
      date: note.date,
      title: note.title[l] || note.title.en,
      summary: note.summary[l] || note.summary.en,
      sections: (note.sections || []).map(sec => ({
        heading: sec.heading[l] || sec.heading.en,
        items: sec.items[l] || sec.items.en || []
      }))
    };
  }

  function getAllNotesLocalized(lang = 'en') {
    return RELEASE_NOTES.map(n => localizeNote(n, lang));
  }

  return {
    RELEASE_NOTES,
    getNotesForVersion,
    localizeNote,
    getAllNotesLocalized
  };
});
