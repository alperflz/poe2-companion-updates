# PoE2 Companion

[Download for Windows](https://github.com/alperflz/poe2-companion-updates/releases/latest) · [English](#english) · [Türkçe](#türkçe)

---

## English

**PoE2 Companion** is an open-source Windows desktop utility built with Electron for **Path of Exile 2 (Conquerors of Wraeclast)**. Check live Trade prices in-game, inspect prefix/suffix tiers (`P1–P10` / `S1–S10`), search targeted gear upgrades, customize visual loot filters, simulate crafting routes, analyze Waystones, and plan passive/Atlas trees in one app.

### Modules

- **Price Checker & Trade Overlay (`Ctrl+D`):** Captures the hovered item in-game, displays modifier groups with square Prefix/Suffix tier badges (`P1–P10`, `S1–S10`, `I`, `R`, `F`, `D`, `C`, `B`), combat DPS/defence summaries, rune socket filters (`Sockets ≥`), roll tolerance presets (`-10%` / `-20%`), live Trade listings, and one-click links to the official PoE 2 Trade site.
- **Build Library & Build Planner:** Imports builds from PoB2 share codes, `.build` files, `pobb.in`, `poe.ninja`, and **Mobalytics** (including multi-stage progression variants). Features paperdoll gear inspection with hover tier cards, weapon set support (`I / II / III`), gem tooltips, and full stat aggregation.
- **Passive & Ascendancy Tree:** Interactive Pan/Zoom graph with node search, weapon-set allocation tracking, undo/redo, and build comparison.
- **Equipment Upgrade Finder:** Context-aware upgrade search separating current equipment, target build slots, exact BaseType scope, semantic stat aggregation, and trade compatibility.
- **Crafting Laboratory:** Item structure analyzer separating runes/implicits/fractured/desecrated/prefix/suffix mods, Omen/Essence/Orb simulator, crafting routes, and live currency cost estimates.
- **Loot Filter Studio:** Visual rule editor over the base Conquerors `.filter`, currency & BaseType overrides, drop simulator, conflict detection, and direct export to your PoE 2 filter folder.
- **Map Analyzer & Atlas Studio:** Deterministic Waystone modifier evaluation (reward, difficulty, synergy, character compatibility) plus multi-tree Atlas passive & tablet planning.
- **Economy & Currency Market:** Live GGG Currency Exchange tracking, Div/Chaos/Ex rates, trend sparklines, and watchlists across active leagues.

### Quick Install (Windows x64)

1. Download **`PoE2-Companion-Setup-*.exe`** from [Releases](https://github.com/alperflz/poe2-companion-updates/releases/latest).
2. Run the installer on **Windows x64**. Auto-updates are served directly from GitHub Releases.
3. Set Path of Exile 2 text language to **English** and display mode to **Windowed Fullscreen** for in-game `Ctrl+D` overlay capture (or copy with `Ctrl+C` and use **Load clipboard**).

### Run & Build from Source

```powershell
git clone https://github.com/alperflz/poe2-companion-updates.git
cd poe2-companion-updates
npm install
npm start
```

Run tests and build Windows packages:

```powershell
node --test test/*.test.js
npm run dist:win
```

### License & Acknowledgements

- Application code is licensed under the [MIT License](LICENSE).
- Built with Electron, Node.js, and bundled open game reference data/filter presets (preserving upstream NeverSink MIT license notices where applicable).

---

## Türkçe

**PoE2 Companion**, **Path of Exile 2 (Conquerors of Wraeclast)** için Electron ile geliştirilmiş açık kaynaklı bir Windows masaüstü yardımcısıdır. Oyun içi canlı Trade fiyat kontrolü, affix tier rozetleri (`P1–P10` / `S1–S10`), akıllı yükseltme arama, görsel loot filter düzenleyici, crafting simülatörü, Waystone analizi ve pasif/Atlas ağaç planlamasını tek uygulamada sunar.

### Modüller

- **Price Checker & Trade Overlay (`Ctrl+D`):** Oyun içinde imlecin altındaki eşyayı yakalar; statları kare Prefix/Suffix tier rozetleriyle (`P1–P10`, `S1–S10`, `I`, `R`, `F`, `D`, `C`, `B`), DPS/savunma özetlerini, rün slotu filtresini (`Rün Slotu ≥`), esneme kısayollarını (`-10%` / `-20%`) ve canlı Trade ilanlarını gösterir.
- **Build Arşivi & Build Planlayıcı:** PoB2 kodu, `.build` dosyası, `pobb.in`, `poe.ninja` ve çok aşamalı **Mobalytics** build'lerini (Leveling / Early / Endgame varyantları) içe aktarır. Ekipman üzerine gelince tier rozetli detaylı eşya kartı, skill/support gem açıklamaları ve tam stat özeti sunar.
- **Pasif & Ascendancy Ağacı:** Yakınlaştırma/kaydırma, düğüm arama, Weapon Set (`I / II / III`) takibi ve build karşılaştırma.
- **Ekipman Yükseltme Bulucu (Upgrade Finder):** Mevcut eşya, hedef eşya ve aday ilanları birbirinden ayırarak uyumluluk ve semantik stat karşılaştırması yapar.
- **Crafting Lab:** Rün/Implicit/Fractured/Desecrated/Prefix/Suffix ayrımı, Omen/Essence/Orb simülasyonu ve canlı kur bazlı maliyet analizi.
- **Loot Filter Studio:** Kod yazmadan görsel kural düzenleme, eşya/currency katman yönetimi, drop simülatörü ve `.filter` dışa aktarma.
- **Harita & Waystone Analizi / Atlas Stüdyosu:** Tehlikeli modifier sinerjileri, ödül/zorluk analizi, Atlas pasif ağaçları ve Tablet planlama.
- **Ekonomi & Piyasa:** Resmî GGG Currency Exchange verileriyle canlı kurlar, hacim ve fiyat takibi.

### Hızlı Kurulum (Windows x64)

1. [Releases](https://github.com/alperflz/poe2-companion-updates/releases/latest) sayfasından **`PoE2-Companion-Setup-*.exe`** kurulumunu indirip çalıştırın.
2. Oyun içi `Ctrl+D` yakalama için PoE 2 oyun dilini **English**, görüntü modunu **Windowed Fullscreen** yapın (alternatif olarak oyunda `Ctrl+C` ile kopyalayıp **Panodan Yükle** butonunu kullanabilirsiniz).

### Kaynaktan Çalıştırma ve Derleme

```powershell
git clone https://github.com/alperflz/poe2-companion-updates.git
cd poe2-companion-updates
npm install
npm start
```

Testleri çalıştırmak ve Windows derlemesi almak için:

```powershell
node --test test/*.test.js
npm run dist:win
```
