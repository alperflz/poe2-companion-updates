(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.PoeEconomyCharts = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function esc(s) {
    return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function renderSparklineSvg(values = [], width = 76, height = 22) {
    const clean = (values || []).map(Number).filter(Number.isFinite);
    if (clean.length < 2) return '<span class="eco-spark-empty">—</span>';
    const min = Math.min(...clean);
    const max = Math.max(...clean);
    const span = max - min || 1;
    const pts = clean.map((v, i) => {
      const x = (i / (clean.length - 1)) * (width - 4) + 2;
      const y = height - 3 - ((v - min) / span) * (height - 6);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    }).join(' ');
    const last = clean[clean.length - 1];
    const first = clean[0];
    const color = last > first ? '#5fbf6e' : (last < first ? '#ff7a6b' : '#aaa093');
    return `<svg class="eco-spark" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" aria-hidden="true"><polyline fill="none" stroke="${color}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" points="${pts}" /></svg>`;
  }

  /**
   * Renders interactive Price Line + Verified Min/Max Band + Synchronized Volume Bar Chart.
   * Never manufactures fake candlesticks; formats UTC timestamps in user's local timezone.
   */
  function renderMarketHistoryChart(container, points = [], opts = {}) {
    if (!container) return;
    const unit = opts.quoteCurrency === 'divine' ? 'Div' : (opts.quoteCurrency === 'chaos' ? 'Chaos' : 'Ex');
    const divEx = Number(opts.ratios?.divineExalted) || 340;
    const chEx = Number(opts.ratios?.chaosExalted) || 14;
    const isTr = opts.lang === 'tr';

    const series = (points || []).map(p => {
      const ex = Number(p.priceExalted);
      const val = opts.quoteCurrency === 'divine'
        ? (Number.isFinite(p.priceDivine) ? p.priceDivine : (ex / divEx))
        : (opts.quoteCurrency === 'chaos' ? (ex / chEx) : ex);
      const minV = Number.isFinite(p.minRatioExalted) ? (opts.quoteCurrency === 'divine' ? p.minRatioExalted / divEx : (opts.quoteCurrency === 'chaos' ? p.minRatioExalted / chEx : p.minRatioExalted)) : null;
      const maxV = Number.isFinite(p.maxRatioExalted) ? (opts.quoteCurrency === 'divine' ? p.maxRatioExalted / divEx : (opts.quoteCurrency === 'chaos' ? p.maxRatioExalted / chEx : p.maxRatioExalted)) : null;
      const vol = opts.quoteCurrency === 'divine' ? (Number(p.volumePrimaryDivine) || (Number(p.volumeExalted) / divEx)) : Number(p.volumeExalted || 0);
      return { ...p, val, minV, maxV, vol: Number.isFinite(vol) ? vol : 0 };
    }).filter(p => Number.isFinite(p.tsMs) && Number.isFinite(p.val) && p.val > 0).sort((a, b) => a.tsMs - b.tsMs);

    if (series.length < 1) {
      container.innerHTML = `<div class="empty">${isTr ? 'Seçili zaman aralığında geçmiş piyasa verisi yok.' : 'No historical observations in selected window.'}</div>`;
      return;
    }

    const W = 740;
    const H = 260;
    const padL = 56, padR = 16, padT = 16, priceH = 148, volTop = 180, volH = 54;
    const plotW = W - padL - padR;

    const vals = series.flatMap(s => [s.val, s.minV, s.maxV].filter(Number.isFinite));
    let yMin = Math.min(...vals);
    let yMax = Math.max(...vals);
    if (yMax - yMin < yMin * 0.04) { yMin *= 0.96; yMax *= 1.04; }
    const ySpan = yMax - yMin || 1;
    const vMax = Math.max(1, ...series.map(s => s.vol));

    const xFor = i => series.length === 1 ? (padL + plotW / 2) : (padL + (i / (series.length - 1)) * plotW);
    const yFor = v => padT + priceH - ((v - yMin) / ySpan) * priceH;

    const fmtN = v => {
      if (!Number.isFinite(v)) return '—';
      if (v >= 100) return Math.round(v).toString();
      if (v >= 1) return v.toFixed(2);
      return v.toPrecision(3);
    };

    const gridLines = [0, 0.25, 0.5, 0.75, 1].map(f => {
      const y = padT + f * priceH;
      const val = yMax - f * ySpan;
      return `<line x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}" stroke="rgba(201,154,69,0.12)" stroke-width="1"/>` +
             `<text x="${padL - 6}" y="${(y + 3).toFixed(1)}" fill="#8a6a35" font-size="10" text-anchor="end">${fmtN(val)}</text>`;
    }).join('');

    const linePts = series.map((s, i) => `${xFor(i).toFixed(1)},${yFor(s.val).toFixed(1)}`).join(' ');
    const areaPts = `${xFor(0).toFixed(1)},${padT + priceH} ${linePts} ${xFor(series.length - 1).toFixed(1)},${padT + priceH}`;

    // Optional verified High/Low ratio band from GGG hourly markets
    let bandPoly = '';
    const bandPts = series.filter(s => Number.isFinite(s.minV) && Number.isFinite(s.maxV));
    if (bandPts.length >= 2) {
      const top = series.map((s, i) => Number.isFinite(s.maxV) ? `${xFor(i).toFixed(1)},${yFor(s.maxV).toFixed(1)}` : null).filter(Boolean);
      const bot = [...series].map((s, i) => Number.isFinite(s.minV) ? `${xFor(i).toFixed(1)},${yFor(s.minV).toFixed(1)}` : null).filter(Boolean).reverse();
      if (top.length >= 2 && bot.length >= 2) {
        bandPoly = `<polygon points="${top.concat(bot).join(' ')}" fill="rgba(201,154,69,0.14)" stroke="none"/>`;
      }
    }

    const barW = Math.max(3, Math.min(18, (plotW / Math.max(1, series.length)) * 0.68));
    const volBars = series.map((s, i) => {
      const h = (s.vol / vMax) * volH;
      const x = xFor(i) - barW / 2;
      const y = volTop + volH - h;
      return `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" fill="rgba(201,154,69,0.45)" />`;
    }).join('');

    const lastPt = series[series.length - 1];
    const lastX = xFor(series.length - 1);
    const lastY = yFor(lastPt.val);

    container.innerHTML = `
      <div class="eco-chart-wrap">
        <svg class="eco-chart-svg" viewBox="0 0 ${W} ${H}" width="100%" preserveAspectRatio="xMidYMid meet">
          <defs>
            <linearGradient id="ecoPriceArea" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="rgba(201,154,69,0.28)" />
              <stop offset="100%" stop-color="rgba(201,154,69,0.0)" />
            </linearGradient>
          </defs>
          ${gridLines}
          ${bandPoly}
          <polygon points="${areaPts}" fill="url(#ecoPriceArea)" />
          <polyline fill="none" stroke="#c99a45" stroke-width="2" stroke-linejoin="round" points="${linePts}" />
          <circle cx="${lastX.toFixed(1)}" cy="${lastY.toFixed(1)}" r="3.5" fill="#f0d28a" stroke="#070707" stroke-width="1.5" />
          <line x1="${padL}" y1="${volTop + volH}" x2="${W - padR}" y2="${volTop + volH}" stroke="rgba(201,154,69,0.2)" stroke-width="1"/>
          <text x="${padL - 6}" y="${volTop + 10}" fill="#8a6a35" font-size="9.5" text-anchor="end">VOL</text>
          ${volBars}
          <text x="${padL}" y="${H - 4}" fill="#776d61" font-size="10">${esc(new Date(series[0].tsMs).toLocaleDateString())}</text>
          <text x="${W - padR}" y="${H - 4}" fill="#776d61" font-size="10" text-anchor="end">${esc(new Date(lastPt.tsMs).toLocaleString())}</text>
          <line class="eco-xhair" id="eco-xhair" x1="0" y1="${padT}" x2="0" y2="${volTop + volH}" stroke="rgba(240,210,138,0.45)" stroke-dasharray="3 3" visibility="hidden" />
        </svg>
        <div class="eco-chart-tooltip" id="eco-chart-tooltip" hidden></div>
      </div>
    `;

    const svg = container.querySelector('svg');
    const xhair = container.querySelector('#eco-xhair');
    const tip = container.querySelector('#eco-chart-tooltip');
    svg.addEventListener('mousemove', ev => {
      const rect = svg.getBoundingClientRect();
      const relX = ((ev.clientX - rect.left) / rect.width) * W;
      let bestIdx = 0;
      let bestD = Infinity;
      for (let i = 0; i < series.length; i++) {
        const d = Math.abs(xFor(i) - relX);
        if (d < bestD) { bestD = d; bestIdx = i; }
      }
      const pt = series[bestIdx];
      const cx = xFor(bestIdx);
      xhair.setAttribute('x1', cx.toFixed(1));
      xhair.setAttribute('x2', cx.toFixed(1));
      xhair.setAttribute('visibility', 'visible');
      const localDate = new Date(pt.tsMs).toLocaleString();
      const prov = pt.provider === 'ggg_currency_exchange'
        ? (isTr ? 'GGG Resmi Borsa (Saatlik)' : 'GGG Official Exchange (Hourly)')
        : 'poe.ninja (Daily Overview)';
      const dirTxt = pt.rateKind === 'derived_cross'
        ? (isTr ? 'Dolaylı Çapraz Kur' : 'Derived Cross Rate')
        : (isTr ? 'Doğrudan Piyasa Kuru' : 'Direct Market Rate');
      tip.hidden = false;
      tip.innerHTML = `
        <strong>${esc(localDate)}</strong>
        <div>${isTr ? 'Fiyat:' : 'Price:'} <b>${fmtN(pt.val)} ${unit}</b></div>
        ${Number.isFinite(pt.minV) && Number.isFinite(pt.maxV) ? `<div>${isTr ? 'Min / Maks Oran:' : 'Min / Max Ratio:'} ${fmtN(pt.minV)} – ${fmtN(pt.maxV)} ${unit}</div>` : ''}
        <div>${isTr ? 'Hacim:' : 'Volume:'} ${Math.round(pt.vol).toLocaleString('en-US')} ${unit}</div>
        <small>${esc(prov)} · ${esc(dirTxt)}</small>
      `;
    });
    svg.addEventListener('mouseleave', () => {
      xhair.setAttribute('visibility', 'hidden');
      tip.hidden = true;
    });
  }

  /**
   * Renders multi-item Comparison Chart (Absolute Quote Price vs Normalized % Performance).
   * Prevents unreadable mixed-scale flattening by warning in Absolute mode when scale ratio > 20x.
   */
  function renderComparisonChart(container, itemSeriesList = [], opts = {}) {
    if (!container) return;
    const isTr = opts.lang === 'tr';
    const mode = opts.mode === 'percent' ? 'percent' : 'absolute';
    const colors = ['#f0d28a', '#5fbf6e', '#8888ff', '#ff7a6b'];
    const prepared = (itemSeriesList || []).filter(s => s.points?.length).map((s, idx) => {
      const pts = [...s.points].sort((a, b) => a.tsMs - b.tsMs);
      const baseVal = pts[0]?.val || 1;
      return {
        name: s.name,
        color: colors[idx % colors.length],
        pts: pts.map(p => ({
          tsMs: p.tsMs,
          val: mode === 'percent' ? ((p.val - baseVal) / baseVal) * 100 : p.val
        }))
      };
    });

    if (!prepared.length) {
      container.innerHTML = `<div class="empty">${isTr ? 'Karşılaştırmak için en az 1 eşya seçin.' : 'Select items to plot historical comparison.'}</div>`;
      return;
    }

    const allVals = prepared.flatMap(p => p.pts.map(x => x.val)).filter(Number.isFinite);
    const allTs = prepared.flatMap(p => p.pts.map(x => x.tsMs));
    const minT = Math.min(...allTs), maxT = Math.max(...allTs);
    const tSpan = maxT - minT || 1;
    const minV = Math.min(...allVals), maxV = Math.max(...allVals);
    const vSpan = maxV - minV || 1;

    const scaleWarning = mode === 'absolute' && minV > 0 && (maxV / minV > 20)
      ? `<div class="hint" style="margin-bottom:6px;color:#ffa63d">${isTr ? 'Farklı fiyat ölçekleri nedeniyle mutlak grafik sıkışabilir; net karşılaştırma için "% Performans" modunu kullanın.' : 'Wide price scale difference; switch to "% Performance" for proportional comparison.'}</div>`
      : '';

    const W = 700, H = 210, padL = 52, padR = 16, padT = 14, padB = 24;
    const xT = ts => padL + ((ts - minT) / tSpan) * (W - padL - padR);
    const yV = v => padT + (H - padT - padB) - ((v - minV) / vSpan) * (H - padT - padB);

    const linesSvg = prepared.map(s => {
      const pts = s.pts.map(p => `${xT(p.tsMs).toFixed(1)},${yV(p.val).toFixed(1)}`).join(' ');
      return `<polyline fill="none" stroke="${s.color}" stroke-width="2" points="${pts}" />`;
    }).join('');

    const legend = prepared.map(s => `<span class="eco-cmp-leg" style="border-left:3px solid ${s.color}">${esc(s.name)}</span>`).join('');

    container.innerHTML = `
      ${scaleWarning}
      <div class="eco-cmp-legend">${legend}</div>
      <svg class="eco-chart-svg" viewBox="0 0 ${W} ${H}" width="100%">
        <line x1="${padL}" y1="${padT}" x2="${padL}" y2="${H - padB}" stroke="rgba(201,154,69,0.22)" />
        <line x1="${padL}" y1="${H - padB}" x2="${W - padR}" y2="${H - padB}" stroke="rgba(201,154,69,0.22)" />
        <text x="${padL - 5}" y="${padT + 8}" fill="#8a6a35" font-size="10" text-anchor="end">${mode === 'percent' ? `${maxV.toFixed(1)}%` : Math.round(maxV)}</text>
        <text x="${padL - 5}" y="${H - padB}" fill="#8a6a35" font-size="10" text-anchor="end">${mode === 'percent' ? `${minV.toFixed(1)}%` : Math.round(minV)}</text>
        ${linesSvg}
      </svg>
    `;
  }

  return {
    renderSparklineSvg,
    renderMarketHistoryChart,
    renderComparisonChart
  };
});
