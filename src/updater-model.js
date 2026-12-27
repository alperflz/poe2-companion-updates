(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.PoeUpdaterModel = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function formatBytes(bytes) {
    const n = Number(bytes || 0);
    if (!Number.isFinite(n) || n <= 0) return '';
    if (n >= 1024 * 1024 * 1024) return `${(n / (1024 * 1024 * 1024)).toFixed(2)} GB`;
    if (n >= 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1)} MB`;
    if (n >= 1024) return `${Math.round(n / 1024)} KB`;
    return `${Math.round(n)} B`;
  }

  function buildUpdaterView(state = {}, lang = 'en') {
    const isTr = lang === 'tr';
    const status = String(state?.status || 'idle');
    const curVer = String(state?.version || '0.0.0').replace(/^v/i, '');
    const latestVer = String(state?.latestVersion || '').replace(/^v/i, '');
    const pct = Math.max(0, Math.min(100, Math.round(Number(state?.progress || 0))));
    const transferredStr = formatBytes(state?.transferred);
    const totalStr = formatBytes(state?.total);
    const speedStr = state?.bytesPerSecond > 0 ? `${formatBytes(state.bytesPerSecond)}/s` : '';
    const bytesSummary = [
      transferredStr && totalStr ? `${transferredStr} / ${totalStr}` : transferredStr || totalStr,
      speedStr
    ].filter(Boolean).join(' · ');

    const stepStates = { check: 'pending', download: 'pending', install: 'pending' };
    if (status === 'checking') {
      stepStates.check = 'active';
    } else if (status === 'available') {
      stepStates.check = 'done';
      stepStates.download = 'active';
    } else if (status === 'downloading') {
      stepStates.check = 'done';
      stepStates.download = 'active';
    } else if (status === 'downloaded') {
      stepStates.check = 'done';
      stepStates.download = 'done';
      stepStates.install = 'active';
    } else if (status === 'installing') {
      stepStates.check = 'done';
      stepStates.download = 'done';
      stepStates.install = 'done';
    } else if (status === 'up-to-date' || status === 'no-release') {
      stepStates.check = 'done';
    } else if (status === 'error') {
      stepStates.check = 'error';
    }

    const pillMap = {
      idle: { en: 'Idle', tr: 'Hazır', cls: 'is-muted' },
      checking: { en: 'Checking', tr: 'Kontrol Ediliyor', cls: 'is-gold' },
      available: { en: 'Update Available', tr: 'Yeni Sürüm Var', cls: 'is-gold' },
      downloading: { en: `Downloading ${pct}%`, tr: `İndiriliyor %${pct}`, cls: 'is-gold' },
      downloaded: { en: 'Ready to Apply', tr: 'Kuruluma Hazır', cls: 'is-green' },
      installing: { en: 'Applying Silently', tr: 'Sessiz Kurulum…', cls: 'is-green' },
      'up-to-date': { en: 'Up to Date', tr: 'Güncel', cls: 'is-green' },
      'no-release': { en: 'Latest Build', tr: 'Güncel Sürüm', cls: 'is-muted' },
      'dev-mode': { en: 'Dev Workspace', tr: 'Geliştirme Modu', cls: 'is-muted' },
      error: { en: 'Connection Error', tr: 'Bağlantı Hatası', cls: 'is-red' }
    };
    const pill = pillMap[status] || pillMap.idle;

    let heroTitle = '';
    let heroDesc = '';
    if (status === 'checking') {
      heroTitle = isTr ? 'Güncellemeler kontrol ediliyor…' : 'Checking for updates…';
      heroDesc = isTr
        ? 'GitHub Releases üzerinden yeni PoE 2 Companion sürümü sorgulanıyor.'
        : 'Checking GitHub Releases for a newer PoE 2 Companion release.';
    } else if (status === 'available') {
      heroTitle = isTr
        ? `PoE 2 Companion v${latestVer || '?'} hazır!`
        : `PoE 2 Companion v${latestVer || '?'} is available!`;
      heroDesc = isTr
        ? 'Güncelleme indirildiğinde Setup sihirbazı açılmadan doğrudan uygulama içinden uygulanacaktır.'
        : 'Once downloaded, the update applies directly in-place with no Setup wizard.';
    } else if (status === 'downloading') {
      heroTitle = isTr
        ? `v${latestVer || ''} indiriliyor… (%${pct})`
        : `Downloading v${latestVer || ''}… (${pct}%)`;
      heroDesc = isTr
        ? 'İndirme devam ederken pencereyi küçültüp uygulamayı kullanmaya devam edebilirsin.'
        : 'You can minimize this window and keep using the app while downloading.';
    } else if (status === 'downloaded') {
      heroTitle = isTr
        ? `v${latestVer || ''} kuruluma hazır`
        : `v${latestVer || ''} is ready to apply`;
      heroDesc = isTr
        ? 'Tek tıkla sessiz güncelleme başlatılır; uygulama kapanıp yeni sürümle otomatik yeniden açılır.'
        : 'Click Update & Restart for an unattended in-place update without any Setup wizard.';
    } else if (status === 'installing') {
      heroTitle = isTr ? 'Güncelleme sessizce uygulanıyor…' : 'Applying update silently…';
      heroDesc = isTr
        ? 'Uygulama kısa süre içinde kapanıp yeni sürümle otomatik yeniden başlayacak.'
        : 'The app will restart automatically into the new version in a moment.';
    } else if (status === 'up-to-date') {
      heroTitle = isTr ? `En güncel sürümü kullanıyorsun (v${curVer})` : `You are on the latest version (v${curVer})`;
      heroDesc = isTr ? 'Yeni bir sürüm yayınlandığında otomatik olarak bildirilecek.' : 'You will be notified automatically when a new release is published.';
    } else if (status === 'no-release') {
      heroTitle = isTr ? `Henüz yeni bir sürüm yayınlanmadı (v${curVer})` : `No newer release published yet (v${curVer})`;
      heroDesc = isTr ? 'Şu anda elindeki sürüm mevcut yayınlanan son sürümdür.' : 'Your installed build matches the latest published release.';
    } else if (status === 'dev-mode') {
      heroTitle = isTr ? `Geliştirme çalışma alanı (v${curVer})` : `Development workspace (v${curVer})`;
      heroDesc = isTr ? 'Otomatik güncelleme yalnızca paketlenmiş Windows uygulamasında çalışır.' : 'Auto-updater runs only inside the packaged Windows build.';
    } else if (status === 'error') {
      heroTitle = isTr ? 'Güncelleme kontrolü başarısız oldu' : 'Update check could not complete';
      heroDesc = state?.errorDetail
        ? `${isTr ? 'Hata' : 'Details'}: ${state.errorDetail}`
        : (isTr ? 'İnternet bağlantını kontrol edip tekrar deneyebilir veya GitHub Releases sayfasını açabilirsin.' : 'Check your connection and retry, or download manually from GitHub Releases.');
    } else {
      heroTitle = isTr ? `PoE 2 Companion v${curVer}` : `PoE 2 Companion v${curVer}`;
      heroDesc = isTr ? 'Yeni sürüm kontrolü başlatmak için "Tekrar Kontrol Et" butonunu kullan.' : 'Click Check Again to query GitHub Releases.';
    }

    return {
      status,
      curVer: `v${curVer}`,
      targetVer: latestVer && latestVer !== curVer ? `v${latestVer}` : (status === 'up-to-date' || status === 'no-release' ? `v${curVer}` : '—'),
      pillText: isTr ? pill.tr : pill.en,
      pillClass: pill.cls,
      stepStates,
      pct,
      bytesSummary,
      showProgress: ['downloading', 'downloaded', 'installing'].includes(status),
      heroTitle,
      heroDesc,
      notes: Array.isArray(state?.releaseNotes) ? state.releaseNotes : [],
      canCheck: !['checking', 'downloading', 'installing'].includes(status),
      canDownload: Boolean(state?.canDownload) && status === 'available',
      canInstall: Boolean(state?.canInstall) && status === 'downloaded',
      showGithubFallback: status === 'error',
      labels: {
        eyebrow: isTr ? 'UYGULAMA GÜNCELLEMESİ · CONQUERORS' : 'APPLICATION UPDATE · CONQUERORS',
        title: isTr ? 'PoE 2 Companion Güncelleme Merkezi' : 'PoE 2 Companion Updater',
        current: isTr ? 'MEVCUT' : 'CURRENT',
        target: isTr ? 'HEDEF' : 'TARGET',
        step1: isTr ? 'Kontrol' : 'Check',
        step2: isTr ? 'İndirme' : 'Download',
        step3: isTr ? 'Sessiz Kurulum' : 'Silent Apply',
        notesHead: isTr ? 'Bu Sürümdeki Yenilikler' : 'Release Highlights',
        silentHint: isTr
          ? 'Setup sihirbazı açılmadan doğrudan uygulama içi güncelleme'
          : 'In-place silent update · no Setup wizard',
        later: status === 'downloading' ? (isTr ? 'Arka Plana Al' : 'Run in Background') : (isTr ? 'Daha Sonra' : 'Minimize'),
        checkAgain: isTr ? 'Tekrar Kontrol Et' : 'Check Again',
        download: isTr ? 'Güncellemeyi İndir' : 'Download Update',
        install: isTr ? 'Güncelle ve Yeniden Başlat' : 'Update & Restart',
        github: isTr ? 'GitHub Releases ↗' : 'GitHub Releases ↗',
        details: isTr ? 'Detaylar' : 'Details'
      }
    };
  }

  return { formatBytes, buildUpdaterView };
});
