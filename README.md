<p align="center">
  <img src="assets/brand/ashmark-logo.png" alt="PoE2 Ashmark" width="280" />
</p>

<h1 align="center">PoE2 Ashmark</h1>

<p align="center">
  <a href="https://github.com/alperflz/poe2-companion-updates/releases/latest">Download for Windows</a> ·
  <a href="#english">English</a> ·
  <a href="#türkçe">Türkçe</a>
</p>

---

## English

**PoE2 Ashmark** is an open-source Windows desktop utility built with Electron for **Path of Exile 2 (Conquerors of Wraeclast)**. Check live Trade prices in-game with `Ctrl+D`, inspect prefix/suffix tiers (`P1–P10` / `S1–S10`), sync & diff linked builds, search context-aware gear upgrades, customize visual loot filters, simulate crafting routes, analyze endgame Waystones (`Tier S+–C`), and plan passive & Atlas trees in one unified workspace.

### Modules

- **Home Hub:** Unified dashboard with your active build card, current league & loot filter strip, recent price check history, and one-click module launcher.
- **Price Checker & Trade Overlay (`Ctrl+D`):** Captures hovered items in-game, maps stats cleanly (including Diamond option modifiers & Local/Global disambiguation), shows square Prefix/Suffix tier badges (`P1–P10`, `S1–S10`, `I`, `R`, `F`, `D`, `C`, `B`), weapon DPS & Socket filters (`Sockets ≥`), roll tolerance presets (`-10%` / `-20%`), lowest/median price breakdown, and live Trade listings.
- **Build Library, Link Sync & Build Planner:** Imports builds from `pobb.in`, **Mobalytics** (including multi-stage Leveling / Early / Endgame variants), `poe.ninja`, PoB2 codes, and `.build` files. Features **"Update from Link"** sync & full gear/gem/passive **Diff Changelog**, paperdoll hover tier cards, weapon sets (`I / II / III`), PoE2DB gem tooltips, all 319 Rune/Soul Core/Idol effects, and full stat aggregation.
- **Passive & Ascendancy Tree:** Interactive Pan/Zoom graph with node search, weapon-set allocation tracking, undo/redo, and build comparison.
- **Equipment Upgrade Finder:** Separates current equipped snapshots, target build slots, exact BaseType filtering, semantic stat aggregation, and trade compatibility.
- **Crafting Laboratory:** Item structure analyzer separating runes/implicits/fractured/desecrated/prefix/suffix mods, Omen/Essence/Orb simulator, crafting routes, and live currency cost estimates.
- **Map & Waystone Analyzer + Atlas Studio:** Deterministic Waystone evaluation calibrated for PoE 2 Endgame (8–10 Mod corrupted maps, high Rarity, Overrun Abyssal), `S+/S/A/B/C` market/farm tier badges, `poe2way`-style Stash Regex copy, Atlas "Before Entering Map" readiness card, and multi-tree Atlas passive & Tablet planning.
- **Loot Filter Studio:** Visual rule editor over the Conquerors base filter, currency & BaseType overrides, drop simulator, conflict detection, and direct export to your PoE 2 filter folder.
- **Economy & Currency Market:** Live GGG Currency Exchange tracking, Div/Chaos/Ex rates, Forgemarks/Verisium/Hides metadata, trend sparklines, and price alerts.

### Quick Install (Windows x64)

1. Download **`PoE2-Ashmark-Setup-0.9.0.exe`** (or latest) from [Releases](https://github.com/alperflz/poe2-companion-updates/releases/latest).
2. Run the installer on **Windows x64** (preserves existing `%APPDATA%\poe2-companion` user data when upgrading from earlier `0.8.x` versions). Built-in updates install silently in-place from GitHub Releases.
3. Set Path of Exile 2 text language to **English** and display mode to **Windowed Fullscreen** for in-game `Ctrl+D` overlay capture (or copy with `Ctrl+C` and use **Check Clipboard**).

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
npm run dist:release
```

### License & Acknowledgements

- Application code is licensed under the [MIT License](LICENSE).
- Built with Electron, Node.js, and bundled open game reference data/filter presets (preserving upstream NeverSink MIT license notices where applicable).

---

## Türkçe

**PoE2 Ashmark** (eski adıyla *PoE2 Companion*), **Path of Exile 2 (Conquerors of Wraeclast)** için Electron ile geliştirilmiş açık kaynaklı bir Windows masaüstü yardımcısıdır. Oyun içi canlı Trade fiyat kontrolü (`Ctrl+D`), kare affix tier rozetleri (`P1–P10` / `S1–S10`), linkten build güncelleme ve değişiklik raporu (Diff), akıllı ekipman yükseltme arama, görsel loot filter düzenleyici, crafting simülatörü, endgame Waystone analizi ve pasif/Atlas ağaç planlamasını tek uygulamada sunar.

### Modüller

- **Ana Sayfa (Home Hub):** Aktif build kartı, lig ve filtre durumu, son fiyat sorguları geçmişi ve tüm modüllere tek tıkla erişim paneli.
- **Price Checker & Trade Overlay (`Ctrl+D`):** Oyun içinde imlecin altındaki eşyayı yakalar; statları kare Prefix/Suffix tier rozetleriyle (`P1–P10`, `S1–S10`, `I`, `R`, `F`, `D`, `C`, `B`), silah DPS/rünsel soket (`Rün Slotu ≥`) filtreleriyle, Diamond option stat eşleşmesiyle, en düşük/medyan fiyat ayrımıyla ve canlı Trade ilanlarıyla gösterir.
- **Build Arşivi, Linkten Güncelleme & Planlayıcı:** `pobb.in`, **Mobalytics** (Leveling / Early / Endgame tüm aşamalar dahil), `poe.ninja`, PoB2 kodu ve `.build` dosyalarını içe aktarır. **Linkten Güncelle** (ve isteğe bağlı otomatik `pobb.in` kontrolü) ile eşya, rün/stat, gem ve pasif düğüm farklarını **Değişiklik Raporu** olarak listeler; 319 Rün/Soul Core/Idol etkisi, skill gem açıklamaları ve hover tier kartları sunar.
- **Pasif & Ascendancy Ağacı:** Yakınlaştırma/kaydırma, düğüm arama, Weapon Set (`I / II / III`) takibi ve build karşılaştırma.
- **Ekipman Yükseltme Bulucu:** Mevcut eşya, hedef eşya ve aday ilanları birbirinden ayırarak uyumluluk ve semantik stat karşılaştırması yapar.
- **Crafting Lab:** Rün/Implicit/Fractured/Desecrated/Prefix/Suffix ayrımı, Omen/Essence/Orb simülasyonu ve canlı kur bazlı maliyet analizi.
- **Harita & Waystone Analizi / Atlas Stüdyosu:** 8–10 Mod corrupted, yüksek Rarity ve Overrun Abyssal haritalar için optimize edilmiş değerlendirme, `Tier S+/S/A/B/C` derecelendirme, `poe2way` tarzı Stash Regex kopyalama, **"Haritaya Girmeden Önce"** uyumluluk kartı ve Atlas + Tablet planlaması.
- **Loot Filter Studio:** Kod yazmadan görsel kural düzenleme, eşya/currency katman yönetimi, drop simülatörü ve `.filter` dışa aktarma.
- **Ekonomi & Piyasa:** Resmî GGG Currency Exchange verileriyle canlı Div/Chaos/Ex kurları, Forgemark/Verisium takibi ve fiyat alarmları.

### Hızlı Kurulum (Windows x64)

1. [Releases](https://github.com/alperflz/poe2-companion-updates/releases/latest) sayfasından **`PoE2-Ashmark-Setup-0.9.0.exe`** (veya en son sürüm) kurulumunu indirip çalıştırın. (`0.8.x` sürümlerinden geçişte `%APPDATA%\poe2-companion` altındaki kayıtlı build ve ayarlarınız korunur.)
2. Uygulama içi **Güncelle** ekranı yeni sürümleri doğrudan GitHub Releases üzerinden indirir ve Setup sihirbazı açmadan sessizce uygular.
3. Oyun içi `Ctrl+D` yakalama için PoE 2 oyun dilini **English**, görüntü modunu **Windowed Fullscreen** yapın (alternatif olarak oyunda `Ctrl+C` ile kopyalayıp **Panodan Kontrol Et** butonunu kullanabilirsiniz).

### Kaynaktan Çalıştırma ve Derleme

```powershell
git clone https://github.com/alperflz/poe2-companion-updates.git
cd poe2-companion-updates
npm install
npm start
```

Testleri çalıştırmak ve Windows kurulumunu derlemek için:

```powershell
node --test test/*.test.js
npm run dist:win
npm run dist:release
```

### Lisans

- Uygulama kaynak kodu [MIT License](LICENSE) ile lisanslanmıştır.
