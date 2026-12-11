const canvas = document.getElementById('priceCanvas'), ctx = canvas.getContext('2d');
const geom = { w: 0, h: 0, plotW: 0, plotH: 0, mainH: 0, axisW: 72, timeH: 24, minP: 0, maxP: 1, subPanes: [] };

const FIB_RETRACE_LEVELS = [
    { lvl: 0,     color: '#787b86', bg: 'rgba(120,123,134,0.08)' },
    { lvl: 0.236, color: '#f23645', bg: 'rgba(242,54,69,0.08)' },
    { lvl: 0.382, color: '#ff9800', bg: 'rgba(255,152,0,0.08)' },
    { lvl: 0.5,   color: '#089981', bg: 'rgba(8,153,129,0.09)' },
    { lvl: 0.618, color: '#26c6da', bg: 'rgba(38,198,218,0.10)' },
    { lvl: 0.786, color: '#2962ff', bg: 'rgba(41,98,255,0.08)' },
    { lvl: 1,     color: '#787b86', bg: 'rgba(120,123,134,0.06)' },
    { lvl: 1.618, color: '#e040fb', bg: 'rgba(224,64,251,0.06)' }
];

const FIB_EXT_LEVELS = [
    { lvl: 0,     color: '#787b86' },
    { lvl: 0.382, color: '#ff9800' },
    { lvl: 0.5,   color: '#089981' },
    { lvl: 0.618, color: '#26c6da' },
    { lvl: 1,     color: '#2962ff' },
    { lvl: 1.618, color: '#e040fb' },
    { lvl: 2.618, color: '#f23645' }
];

const FIB_TIMEZONE_LEVELS = [
    { lvl: 0,  color: '#787b86' },
    { lvl: 1,  color: '#787b86' },
    { lvl: 2,  color: '#f23645' },
    { lvl: 3,  color: '#ff9800' },
    { lvl: 5,  color: '#089981' },
    { lvl: 8,  color: '#26c6da' },
    { lvl: 13, color: '#2962ff' },
    { lvl: 21, color: '#e040fb' },
    { lvl: 34, color: '#facc15' },
    { lvl: 55, color: '#00e676' },
    { lvl: 89, color: '#38bdf8' }
];

function resizeCanvas() {
    const r = document.getElementById('chartContainer').getBoundingClientRect();
    if (!r.width || !r.height) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    geom.w = Math.floor(r.width); geom.h = Math.floor(r.height);
    canvas.width = geom.w * dpr; canvas.height = geom.h * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    renderChart();
}
window.addEventListener('resize', resizeCanvas);

const idxToX = idx => geom.plotW - ((state.candles.length - 1 - state.view.offset) - idx + 0.5) * state.view.candleWidth;
const xToIdx = x => Math.round((state.candles.length - 1 - state.view.offset) - (geom.plotW - x) / state.view.candleWidth + 0.5);
const subValToY = (sp, v) => sp.top + 10 + (1 - (sp.maxV === sp.minV ? 0.5 : (v - sp.minV) / (sp.maxV - sp.minV))) * Math.max(16, sp.height - 20);
const yToSubVal = (sp, y) => sp.minV + (1 - (y - (sp.top + 10)) / Math.max(16, sp.height - 20)) * (sp.maxV - sp.minV);

function priceToY(p) {
    const h = Math.max(20, geom.mainH - 26);
    if (state.logScale) {
        const minL = Math.log(Math.max(1e-5, geom.minP)), maxL = Math.log(Math.max(2e-5, geom.maxP));
        return 14 + (1 - (maxL === minL ? 0.5 : (Math.log(Math.max(1e-5, p)) - minL) / (maxL - minL))) * h;
    }
    return 14 + (1 - (geom.maxP === geom.minP ? 0.5 : (p - geom.minP) / (geom.maxP - geom.minP))) * h;
}
function yToPrice(y) {
    const ratio = 1 - ((y - 14) / Math.max(20, geom.mainH - 26));
    if (state.logScale) {
        const minL = Math.log(Math.max(1e-5, geom.minP)), maxL = Math.log(Math.max(2e-5, geom.maxP));
        return Math.exp(minL + ratio * (maxL - minL));
    }
    return geom.minP + ratio * (geom.maxP - geom.minP);
}
function xToTime(x) {
    const n = state.candles.length, tf = TIMEFRAMES[state.timeframe].seconds, i = xToIdx(x);
    if (!n) return Math.floor(Date.now() / 1000);
    if (i >= 0 && i < n) return state.candles[i].time;
    return i < 0 ? state.candles[0].time + i * tf : state.candles[n - 1].time + (i - n + 1) * tf;
}
function timeToX(t) {
    const n = state.candles.length, tf = TIMEFRAMES[state.timeframe].seconds;
    if (!n) return 0;
    if (t <= state.candles[0].time) return idxToX((t - state.candles[0].time) / tf);
    if (t >= state.candles[n - 1].time) return idxToX(n - 1 + (t - state.candles[n - 1].time) / tf);
    let lo = 0, hi = n - 1;
    while (lo < hi) { const m = (lo + hi) >> 1; state.candles[m].time < t ? lo = m + 1 : hi = m; }
    return idxToX(lo);
}

function formatCompactVal(v) {
    if (v == null || isNaN(v)) return '--';
    const abs = Math.abs(v);
    if (abs >= 1e9) return (v / 1e9).toFixed(2) + 'B';
    if (abs >= 1e6) return (v / 1e6).toFixed(2) + 'M';
    if (abs >= 1e4) return (v / 1e3).toFixed(1) + 'K';
    return v.toFixed(1);
}

function formatTimeLabel(sec, tfKey) {
    const d = new Date(sec * 1000);
    if (tfKey === '1Y') return `${d.getUTCFullYear()}`;
    if (tfKey === '1M') return `T${d.getUTCMonth() + 1}/${String(d.getUTCFullYear()).slice(-2)}`;
    if (tfKey === '1w' || tfKey === '1d') return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`;
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

function formatCrosshairTimeLabel(sec) {
    const d = new Date(sec * 1000);
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const yy = String(d.getFullYear()).slice(-2);
    const hh = String(d.getHours()).padStart(2, '0');
    const mi = String(d.getMinutes()).padStart(2, '0');
    return `${dd}/${mm}/${yy} ${hh}:${mi}`;
}

function drawLine(arr, s, e, col, w = 1.5, mapY = priceToY) {
    ctx.save(); ctx.beginPath(); let ok = false;
    for (let i = s; i <= e; i++) {
        if (arr[i] == null || isNaN(arr[i])) continue;
        const x = idxToX(i), y = mapY(arr[i]);
        !ok ? (ctx.moveTo(x, y), ok = true) : ctx.lineTo(x, y);
    }
    ctx.strokeStyle = col; ctx.lineWidth = w; ctx.stroke(); ctx.restore();
}

function drawColumns(arr, colorArr, s, e, fallbackCol, baseY, mapY) {
    const bw = Math.max(1, state.view.candleWidth * 0.78);
    ctx.save();
    for (let i = s; i <= e; i++) {
        const v = arr[i];
        if (v == null || isNaN(v)) continue;
        const x = idxToX(i);
        const y = mapY(v);
        ctx.fillStyle = (colorArr && colorArr[i]) ? colorArr[i] : fallbackCol;
        const top = Math.min(y, baseY);
        const h = Math.max(1, Math.abs(baseY - y));
        ctx.fillRect(x - bw / 2, top, bw, h);
    }
    ctx.restore();
}

function hexWithAlpha(hex, alpha) {
    if (!hex || !hex.startsWith('#')) return hex || `rgba(41,98,255,${alpha})`;
    const h = hex.slice(1, 7);
    const r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
    return `rgba(${r},${g},${b},${alpha})`;
}

function renderDgtVolumeProfile(cfg, startIdx, endIdx) {
    const total = state.candles.length;
    if (!total) return;

    const firstBar = cfg.vpLR === 'Visible Range'
        ? Math.max(0, startIdx)
        : Math.max(0, total - Math.min(total, cfg.vpLN));
    const lastBar = total - 1;
    const lookbackCount = Math.max(1, lastBar - firstBar + 1);

    let pHST = -Infinity, pLST = Infinity;
    for (let i = firstBar; i <= lastBar; i++) {
        pHST = Math.max(pHST, state.candles[i].high);
        pLST = Math.min(pLST, state.candles[i].low);
    }
    if (!isFinite(pHST) || pHST <= pLST) return;

    const rows = cfg.vpNR;
    const step = (pHST - pLST) / rows;
    const vt = Array(rows).fill(0);
    const vb = Array(rows).fill(0);
    const devPocPoints = [];

    for (let i = firstBar; i <= lastBar; i++) {
        const c = state.candles[i];
        const range = Math.max(c.high - c.low, 1e-8);
        const isBull = cfg.vpPT === 'Bar Polarity'
            ? (c.close > c.open)
            : ((c.close - c.low) > (c.high - c.close));

        const sRow = Math.max(0, Math.floor((c.low - pLST) / step));
        const eRow = Math.min(rows - 1, Math.floor((c.high - pLST) / step));
        for (let r = sRow; r <= eRow; r++) {
            const rLow = pLST + r * step;
            const rHigh = rLow + step;
            const overlap = Math.max(0, Math.min(c.high, rHigh) - Math.max(c.low, rLow));
            const share = (overlap / range) * (c.volume || 0);
            vt[r] += share;
            if (isBull) vb[r] += share;
        }

        if (cfg.pcSH === 'Developing POC') {
            let maxIdx = 0;
            for (let r = 1; r < rows; r++) if (vt[r] > vt[maxIdx]) maxIdx = r;
            devPocPoints.push({ idx: i, price: pLST + (maxIdx + 0.5) * step });
        }
    }

    let pcL = 0;
    for (let r = 1; r < rows; r++) if (vt[r] > vt[pcL]) pcL = r;
    const maxVol = Math.max(...vt, 1e-8);
    const totalVol = vt.reduce((a, b) => a + b, 0);
    const targetVA = totalVol * cfg.vpVA;

    let va = vt[pcL], laP = pcL, lbP = pcL;
    while (va < targetVA && (lbP > 0 || laP < rows - 1)) {
        const upV = laP < rows - 1 ? vt[laP + 1] : -1;
        const dnV = lbP > 0 ? vt[lbP - 1] : -1;
        if (upV >= dnV) { va += upV; laP++; }
        else { va += dnV; lbP--; }
    }

    const vaH = pLST + (laP + 1) * step;
    const poc = pLST + (pcL + 0.5) * step;
    const vaL = pLST + lbP * step;

    const xStart = idxToX(firstBar);
    const xEnd = idxToX(lastBar);
    const pLN = Math.min(lookbackCount, 360);
    const profMaxW = Math.max(36, pLN * state.view.candleWidth * cfg.vpWD);
    const isRight = cfg.vpPL === 'Right';
    const baseRightX = xEnd + cfg.vpHO * state.view.candleWidth + profMaxW;

    // 1. Nền phạm vi tính & Value Area Background
    if (cfg.vpBG) {
        ctx.fillStyle = 'rgba(41, 98, 255, 0.05)';
        ctx.fillRect(xStart, priceToY(pHST), xEnd - xStart, priceToY(pLST) - priceToY(pHST));
    }
    if (cfg.vaBG) {
        ctx.fillStyle = 'rgba(41, 98, 255, 0.11)';
        ctx.fillRect(xStart, priceToY(vaH), xEnd - xStart, priceToY(vaL) - priceToY(vaH));
    }

    // 2. Vùng Cung & Cầu (Supply & Demand Zones) + Volume Gaps
    const noN = Math.max(1, Math.floor(rows * cfg.vgNoN));
    for (let r = 0; r < rows; r++) {
        const yTop = priceToY(pLST + (r + 0.9) * step);
        const yBot = priceToY(pLST + (r + 0.1) * step);
        const rowH = Math.max(1, yBot - yTop);

        if (cfg.sdSH && vt[r] / maxVol < cfg.sdTH) {
            ctx.fillStyle = r > pcL ? hexWithAlpha(cfg.sdSC, 0.16) : hexWithAlpha(cfg.sdDC, 0.16);
            ctx.fillRect(xStart, yTop, xEnd - xStart, rowH);
        }

        if (cfg.vgSH && r >= noN && r < rows - noN) {
            let isGap = true;
            for (let k = r - noN; k <= r + noN; k++) {
                if (k !== r && vt[r] >= vt[k]) { isGap = false; break; }
            }
            if (isGap) {
                ctx.fillStyle = hexWithAlpha(cfg.vgC, 0.22);
                ctx.fillRect(xStart, yTop, Math.max(xEnd - xStart, isRight ? baseRightX - xStart : profMaxW), rowH);
            }
        }

        // 3. Cột Volume Profile (Up / Down & Value Area Up / Down)
        if (cfg.vpSH && vt[r] > 0) {
            const inVA = r >= lbP && r <= laP;
            const upW = (vb[r] / maxVol) * profMaxW;
            const dnW = ((vt[r] - vb[r]) / maxVol) * profMaxW;
            if (isRight) {
                ctx.fillStyle = hexWithAlpha(inVA ? cfg.vaUC : cfg.vpUC, 0.72);
                ctx.fillRect(baseRightX - upW, yTop, upW, rowH);
                ctx.fillStyle = hexWithAlpha(inVA ? cfg.vaDC : cfg.vpDC, 0.72);
                ctx.fillRect(baseRightX - upW - dnW, yTop, dnW, rowH);
            } else {
                ctx.fillStyle = hexWithAlpha(inVA ? cfg.vaUC : cfg.vpUC, 0.72);
                ctx.fillRect(xStart, yTop, upW, rowH);
                ctx.fillStyle = hexWithAlpha(inVA ? cfg.vaDC : cfg.vpDC, 0.72);
                ctx.fillRect(xStart + upW, yTop, dnW, rowH);
            }
        }

        // 4. Sentiment Profile (Lực Mua / Bán ròng)
        if (cfg.spSH && vt[r] > 0) {
            const delta = 2 * vb[r] - vt[r];
            const sentW = (Math.abs(delta) / maxVol) * profMaxW * 0.85;
            ctx.fillStyle = hexWithAlpha(delta >= 0 ? cfg.spUC : cfg.spDC, 0.75);
            if (isRight) {
                const sx = cfg.vpSH ? baseRightX + 2 : (xEnd + cfg.vpHO * state.view.candleWidth);
                ctx.fillRect(sx, yTop, sentW, rowH);
            } else {
                ctx.fillRect(xStart, yTop, sentW, rowH);
            }
        }
    }

    // 5. Đường VAH, VAL và POC (Developing POC hoặc Last Line)
    const rightEdgeX = isRight ? baseRightX : xEnd;
    if (cfg.vahS) {
        const y = Math.round(priceToY(vaH)) + 0.5;
        ctx.strokeStyle = cfg.vahC; ctx.lineWidth = 1.3;
        ctx.beginPath(); ctx.moveTo(xStart, y); ctx.lineTo(rightEdgeX, y); ctx.stroke();
    }
    if (cfg.vlSH) {
        const y = Math.round(priceToY(vaL)) + 0.5;
        ctx.strokeStyle = cfg.valC; ctx.lineWidth = 1.3;
        ctx.beginPath(); ctx.moveTo(xStart, y); ctx.lineTo(rightEdgeX, y); ctx.stroke();
    }
    if (cfg.pcSH === 'Last (Line)') {
        const y = Math.round(priceToY(poc)) + 0.5;
        ctx.strokeStyle = cfg.pocC; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(xStart, y); ctx.lineTo(rightEdgeX, y); ctx.stroke();
    } else if (cfg.pcSH === 'Developing POC' && devPocPoints.length > 1) {
        ctx.strokeStyle = cfg.pocC; ctx.lineWidth = 1.8;
        ctx.beginPath();
        devPocPoints.forEach((pt, idx) => {
            const px = idxToX(pt.idx), py = priceToY(pt.price);
            if (idx === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
        });
        ctx.stroke();
    }

    // 6. Nhãn giá VAH / POC / VAL
    if (cfg.vpLV) {
        const dec = ASSETS[state.symbol]?.decimals ?? 2;
        const tags = [
            { price: vaH, label: 'VAH ' + fmtConvertedPrice(vaH, dec), col: cfg.vahC },
            { price: poc, label: 'POC ' + fmtConvertedPrice(poc, dec), col: cfg.pocC },
            { price: vaL, label: 'VAL ' + fmtConvertedPrice(vaL, dec), col: cfg.valC }
        ];
        ctx.font = 'bold 9px "JetBrains Mono", monospace';
        ctx.textAlign = 'left';
        tags.forEach(t => {
            const ty = priceToY(t.price);
            const tw = ctx.measureText(t.label).width + 8;
            ctx.fillStyle = hexWithAlpha(t.col, 0.22);
            ctx.fillRect(rightEdgeX + 4, ty - 7, tw, 14);
            ctx.fillStyle = t.col;
            ctx.fillText(t.label, rightEdgeX + 8, ty + 3);
        });
    }

    // 7. Volume Histogram + Volume MA trên biểu đồ giá
    if (cfg.vhSH) {
        let maxBarVol = 1;
        for (let i = firstBar; i <= lastBar; i++) maxBarVol = Math.max(maxBarVol, state.candles[i].volume || 0);
        const histMaxH = geom.mainH * 0.16;
        const isTop = cfg.vhPL === 'Top';
        const vmaPts = [];
        for (let i = firstBar; i <= lastBar; i++) {
            const c = state.candles[i];
            const bx = idxToX(i);
            const bh = ((c.volume || 0) / maxBarVol) * histMaxH;
            ctx.fillStyle = c.close >= c.open ? 'rgba(38,166,154,0.38)' : 'rgba(239,83,80,0.38)';
            if (isTop) ctx.fillRect(bx - 1.5, 2, 3, bh);
            else ctx.fillRect(bx - 1.5, geom.mainH - bh - 2, 3, bh);

            if (cfg.vmaS && i - firstBar + 1 >= cfg.vmaL) {
                let sum = 0;
                for (let k = i - cfg.vmaL + 1; k <= i; k++) sum += (state.candles[k].volume || 0);
                const maH = ((sum / cfg.vmaL) / maxBarVol) * histMaxH;
                vmaPts.push({ x: bx, y: isTop ? 2 + maH : geom.mainH - maH - 2 });
            }
        }
        if (cfg.vmaS && vmaPts.length > 1) {
            ctx.strokeStyle = '#2962ff'; ctx.lineWidth = 1.2;
            ctx.beginPath();
            vmaPts.forEach((p, idx) => idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y));
            ctx.stroke();
        }
    }

    // 8. Bảng thống kê Profile Stats
    if (cfg.vpST) {
        const dec = ASSETS[state.symbol]?.decimals ?? 2;
        const rowsData = [
            ['Profile High', fmtConvertedPrice(pHST, dec)],
            ['Value Area High', fmtConvertedPrice(vaH, dec)],
            ['Point of Control', fmtConvertedPrice(poc, dec)],
            ['Value Area Low', fmtConvertedPrice(vaL, dec)],
            ['Profile Low', fmtConvertedPrice(pLST, dec)],
            ['Total Volume', formatCompactVal(totalVol)],
            ['Bars', String(lookbackCount)]
        ];
        const boxW = 166, rowH = 15, boxH = rowsData.length * rowH + 8;
        const bx = cfg.lcDB === 'Bottom Left' ? 10 : (geom.plotW - boxW - 10);
        const by = cfg.lcDB === 'Middle Right' ? (geom.mainH - boxH) / 2 : (cfg.lcDB === 'Bottom Left' ? geom.mainH - boxH - 12 : 42);
        ctx.fillStyle = 'rgba(19, 23, 34, 0.84)';
        ctx.fillRect(bx, by, boxW, boxH);
        ctx.strokeStyle = '#2a2e39'; ctx.lineWidth = 1;
        ctx.strokeRect(bx + 0.5, by + 0.5, boxW - 1, boxH - 1);
        ctx.font = '10px "JetBrains Mono", monospace';
        rowsData.forEach((r, idx) => {
            const ry = by + 14 + idx * rowH;
            ctx.fillStyle = '#9ca3af'; ctx.textAlign = 'left'; ctx.fillText(r[0], bx + 7, ry);
            ctx.fillStyle = '#f3f4f6'; ctx.textAlign = 'right'; ctx.fillText(r[1], bx + boxW - 7, ry);
        });
    }
}

function renderChart() {
    if (!geom.w || !geom.h) return resizeCanvas();
    if (!state.candles.length) return;
    const dec = ASSETS[state.symbol].decimals, total = state.candles.length, cw = state.view.candleWidth;
    const compiled = state.activeIndicators.filter(i => i.visible !== false).map(ind => ({
        ind,
        res: evaluateIndicatorScript(ind.code, state.candles, ind.params || {}, ind.colors || {}, ind.widths || {}, ind.plotVisible || {})
    }));
    const overlays = compiled.filter(x => x.res.overlay), subs = compiled.filter(x => !x.res.overlay);

    geom.plotW = geom.w - geom.axisW; geom.plotH = geom.h - geom.timeH;
    const rawSubH = subs.reduce((a, b) => a + (b.ind.paneHeight || 95), 0);
    const scaleF = rawSubH > geom.plotH * 0.55 ? (geom.plotH * 0.55) / rawSubH : 1;
    let topY = geom.plotH - Math.floor(rawSubH * scaleF);
    geom.mainH = Math.max(110, topY);
    geom.subPanes = subs.map(x => {
        const h = Math.max(52, Math.floor((x.ind.paneHeight || 95) * scaleF)), sp = { id: x.ind.id, indObj: x.ind, res: x.res, top: topY, height: h, minV: 0, maxV: 100 };
        topY += h; return sp;
    });

    const scaleBar = document.getElementById('scaleControlsBar');
    if (scaleBar) scaleBar.style.bottom = `${geom.timeH + (geom.plotH - geom.mainH) + 8}px`;

    ctx.fillStyle = '#131722'; ctx.fillRect(0, 0, geom.w, geom.h);
    const rightSlot = Math.round(total - 1 - state.view.offset), endIdx = Math.min(total - 1, rightSlot + 1), startIdx = Math.max(0, rightSlot - Math.ceil(geom.plotW / cw) - 2);

    let lo = Infinity, hi = -Infinity;
    for (let i = startIdx; i <= endIdx; i++) { lo = Math.min(lo, state.candles[i].low); hi = Math.max(hi, state.candles[i].high); }
    overlays.forEach(({ res }) => {
        if (res.isVolumeOverlay) return;
        res.plots.filter(p => p.enabled).forEach(p => { for (let i = startIdx; i <= endIdx; i++) if (p.series[i] != null) { lo = Math.min(lo, p.series[i]); hi = Math.max(hi, p.series[i]); } });
    });
    if (!isFinite(lo)) { lo = state.candles[total - 1].low; hi = state.candles[total - 1].high; }
    const mid = (hi + lo) / 2 + (state.view.verticalOffset || 0), half = ((hi - lo) / 2 || 1) * (state.view.verticalZoom || 1);
    geom.minP = Math.max(1e-5, mid - half); geom.maxP = mid + half;

    // Grid & Right Price Axis (có quy đổi tỷ giá nếu người dùng chọn đơn vị khác USD)
    const curInfo = getActiveCurrency();
    const axisTopMargin = curInfo.code !== 'USD' ? 40 : 26;
    ctx.font = '10px "JetBrains Mono", monospace'; ctx.textAlign = 'left';
    for (let r = 0; r <= 6; r++) {
        const p = geom.minP + ((geom.maxP - geom.minP) * r) / 6, y = Math.round(priceToY(p)) + 0.5;
        if (y < 10 || y > geom.mainH - 8) continue;
        ctx.strokeStyle = 'rgba(42,46,57,0.55)'; ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(geom.plotW, y); ctx.stroke();
        if (y >= axisTopMargin) {
            ctx.fillStyle = '#787b86';
            ctx.fillText(fmtConvertedPrice(p, dec), geom.plotW + 5, y + 3);
        }
    }

    // Time Grid & Bottom Time Axis
    const stepBars = Math.max(1, Math.ceil(74 / Math.max(0.35, cw)));
    const firstSlot = Math.floor((rightSlot - Math.ceil(geom.plotW / Math.max(0.35, cw))) / stepBars) * stepBars;
    ctx.textAlign = 'center';
    for (let slot = firstSlot; slot <= rightSlot + 1; slot += stepBars) {
        const x = Math.round(idxToX(slot)) + 0.5;
        if (x < 24 || x > geom.plotW - 24) continue;
        ctx.strokeStyle = 'rgba(42,46,57,0.45)'; ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, geom.plotH); ctx.stroke();
        const sec = slot >= 0 && slot < total ? state.candles[slot].time : state.candles[total - 1].time + (slot - (total - 1)) * TIMEFRAMES[state.timeframe].seconds;
        ctx.fillStyle = '#787b86'; ctx.fillText(formatTimeLabel(sec, state.timeframe), x, geom.plotH + 15);
    }

    // Main Clip: Candles + Overlays + Drawings + Ruler
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, geom.plotW, geom.mainH); ctx.clip();

    // Vẽ Volume Overlay nằm chung dưới đáy biểu đồ giá (không ảnh hưởng trục giá)
    overlays.forEach(({ res }) => {
        if (!res.isVolumeOverlay) return;
        const heightPct = res.volOverlayMeta?.heightPct || 22;
        const maxVolH = geom.mainH * (heightPct / 100);
        let maxVol = 0;
        res.plots.filter(p => p.enabled).forEach(p => {
            for (let i = startIdx; i <= endIdx; i++) {
                if (p.series[i] != null && p.series[i] > maxVol) maxVol = p.series[i];
            }
        });
        if (maxVol <= 0) return;

        // Vẽ các cột Volume trước
        res.plots.filter(p => p.enabled && p.isColumns).forEach(p => {
            const bw = Math.max(1.2, cw * 0.72);
            for (let i = startIdx; i <= endIdx; i++) {
                const v = p.series[i];
                if (v == null || v <= 0) continue;
                const x = idxToX(i);
                const bh = Math.max(1, (v / maxVol) * maxVolH);
                let col = (p.colorSeries && p.colorSeries[i]) ? p.colorSeries[i] : p.color;
                // Đảm bảo độ trong suốt dịu mắt khi nằm chung trên nến giá
                if (typeof col === 'string' && col.startsWith('#') && col.length === 7) {
                    col = col + '59'; // ~35% opacity
                }
                ctx.fillStyle = col;
                ctx.fillRect(x - bw / 2, geom.mainH - bh, bw, bh);
            }
        });

        // Vẽ đường Volume MA (nếu bật)
        res.plots.filter(p => p.enabled && !p.isColumns).forEach(p => {
            ctx.save();
            ctx.strokeStyle = p.color || '#2962ff';
            ctx.lineWidth = p.width || 1.4;
            ctx.beginPath();
            let started = false;
            for (let i = startIdx; i <= endIdx; i++) {
                const v = p.series[i];
                if (v == null) { started = false; continue; }
                const x = idxToX(i);
                const y = geom.mainH - (v / maxVol) * maxVolH;
                if (!started) { ctx.moveTo(x, y); started = true; }
                else ctx.lineTo(x, y);
            }
            ctx.stroke();
            ctx.restore();
        });
    });

    if (state.seriesType === 'candle') {
        const bw = Math.max(0.8, cw * 0.72);
        for (let i = startIdx; i <= endIdx; i++) {
            const c = state.candles[i], x = idxToX(i), col = c.close >= c.open ? '#089981' : '#f23645';
            ctx.strokeStyle = col; ctx.beginPath(); ctx.moveTo(Math.round(x) + 0.5, priceToY(c.high)); ctx.lineTo(Math.round(x) + 0.5, priceToY(c.low)); ctx.stroke();
            if (cw >= 1.2) {
                ctx.fillStyle = col;
                ctx.fillRect(x - bw / 2, Math.min(priceToY(c.open), priceToY(c.close)), bw, Math.max(1.2, Math.abs(priceToY(c.close) - priceToY(c.open))));
            }
        }
    } else {
        drawLine(state.candles.map(c => c.close), startIdx, endIdx, '#2962ff', 2);
    }
    overlays.forEach(({ res }) => {
        if (res.isVolumeOverlay) return;
        if (res.isDgtVolumeProfile && res.vpConfig) {
            renderDgtVolumeProfile(res.vpConfig, startIdx, endIdx);
        }
        res.plots.filter(p => p.enabled).forEach(p => drawLine(p.series, startIdx, endIdx, p.color, p.width));
    });
    // Nếu có chỉ báo RSI bật nối đường phân kỳ lên biểu đồ giá
    subs.forEach(({ res }) => {
        if (res.rsiMeta && res.rsiMeta.showDiv && res.rsiMeta.showPriceDiv && Array.isArray(res.rsiMeta.divergenceZones)) {
            res.rsiMeta.divergenceZones.forEach(dz => {
                if (dz.idx2 < startIdx || dz.idx1 > endIdx) return;
                const x1 = idxToX(dz.idx1), x2 = idxToX(dz.idx2);
                const y1 = priceToY(dz.price1), y2 = priceToY(dz.price2);
                const isBull = dz.type === 'bull';
                const col = isBull ? '#089981' : '#f23645';
                ctx.save();
                ctx.strokeStyle = col;
                ctx.lineWidth = 1.8;
                ctx.setLineDash([4, 3]);
                ctx.beginPath();
                ctx.moveTo(x1, y1);
                ctx.lineTo(x2, y2);
                ctx.stroke();
                ctx.setLineDash([]);
                const badge = isBull ? 'Bull' : 'Bear';
                ctx.font = 'bold 9px Inter, sans-serif';
                const bw = ctx.measureText(badge).width + 8;
                const by = isBull ? y2 + 4 : y2 - 17;
                ctx.fillStyle = col;
                ctx.fillRect(x2 - bw / 2, by, bw, 13);
                ctx.fillStyle = '#ffffff';
                ctx.textAlign = 'center';
                ctx.fillText(badge, x2, by + 10);
                ctx.restore();
            });
        }
    });
    if (!state.hideAllDrawings) [...(state.drawings[state.symbol] || []), ...(state.pendingDraw ? [state.pendingDraw] : [])].forEach(d => drawShape(d));
    if (state.activeRuler) drawRulerMeasure(state.activeRuler);
    ctx.restore();

    // Sub-Panes
    geom.subPanes.forEach(sp => {
        let sMin = Infinity, sMax = -Infinity;
        let hasColumns = false;
        sp.res.plots.filter(p => p.enabled).forEach(p => {
            if (p.isColumns) hasColumns = true;
            for (let i = startIdx; i <= endIdx; i++) if (p.series[i] != null) { sMin = Math.min(sMin, p.series[i]); sMax = Math.max(sMax, p.series[i]); }
        });
        sp.res.hlines.forEach(h => { sMin = Math.min(sMin, h.value); sMax = Math.max(sMax, h.value); });
        if (!isFinite(sMin)) { sMin = 0; sMax = 100; }
        if (hasColumns && sMin > 0) sMin = 0;
        const sm = (sMax + sMin) / 2 + (sp.indObj.vOffset || 0), sh = ((sMax - sMin) / 2 || 1) * (sp.indObj.vZoom || 1);
        sp.minV = hasColumns ? Math.max(0, sm - sh) : (sm - sh);
        sp.maxV = sm + sh;

        ctx.save(); ctx.beginPath(); ctx.rect(0, sp.top, geom.plotW, sp.height); ctx.clip();
        (sp.res.fills || []).forEach(f => {
            const y1 = subValToY(sp, f.y1), y2 = subValToY(sp, f.y2);
            ctx.fillStyle = f.color || 'rgba(126,87,194,0.12)';
            ctx.fillRect(0, Math.min(y1, y2), geom.plotW, Math.abs(y2 - y1));
        });

        // Vẽ vùng Quá mua (>= 70) / Quá bán (<= 30) & Vùng Phân kỳ cho RSI
        if (sp.res.rsiMeta) {
            const rm = sp.res.rsiMeta;
            if (rm.showZones) {
                const yTop = subValToY(sp, sp.maxV);
                const yOb  = subValToY(sp, rm.ob);
                const yOs  = subValToY(sp, rm.os);
                const yBot = subValToY(sp, sp.minV);

                // Nền vùng Quá mua & Quá bán
                ctx.fillStyle = 'rgba(242, 54, 69, 0.11)';
                ctx.fillRect(0, yTop, geom.plotW, Math.max(0, yOb - yTop));
                ctx.fillStyle = 'rgba(8, 153, 129, 0.11)';
                ctx.fillRect(0, yOs, geom.plotW, Math.max(0, yBot - yOs));

                // Tô đậm phần đường RSI vượt vùng Quá mua / Quá bán
                for (let i = Math.max(1, startIdx); i <= endIdx; i++) {
                    const v0 = rm.rsiSeries[i - 1], v1 = rm.rsiSeries[i];
                    if (v0 == null || v1 == null) continue;
                    const x0 = idxToX(i - 1), x1 = idxToX(i);
                    if (v0 > rm.ob || v1 > rm.ob) {
                        ctx.fillStyle = 'rgba(242, 54, 69, 0.32)';
                        ctx.beginPath();
                        ctx.moveTo(x0, yOb);
                        ctx.lineTo(x0, subValToY(sp, Math.max(rm.ob, v0)));
                        ctx.lineTo(x1, subValToY(sp, Math.max(rm.ob, v1)));
                        ctx.lineTo(x1, yOb);
                        ctx.closePath();
                        ctx.fill();
                    }
                    if (v0 < rm.os || v1 < rm.os) {
                        ctx.fillStyle = 'rgba(8, 153, 129, 0.32)';
                        ctx.beginPath();
                        ctx.moveTo(x0, yOs);
                        ctx.lineTo(x0, subValToY(sp, Math.min(rm.os, v0)));
                        ctx.lineTo(x1, subValToY(sp, Math.min(rm.os, v1)));
                        ctx.lineTo(x1, yOs);
                        ctx.closePath();
                        ctx.fill();
                    }
                }

                // Nhãn chữ QUÁ MUA / QUÁ BÁN bên góc phải vùng
                ctx.font = 'bold 8.5px Inter, sans-serif';
                ctx.textAlign = 'right';
                ctx.fillStyle = 'rgba(242, 54, 69, 0.88)';
                ctx.fillText(`QUÁ MUA (${rm.ob})`, geom.plotW - 8, yOb - 3);
                ctx.fillStyle = 'rgba(8, 153, 129, 0.88)';
                ctx.fillText(`QUÁ BÁN (${rm.os})`, geom.plotW - 8, yOs + 10);
            }

            // Vẽ Vùng Phân Kỳ (Nền dọc + Đường nối chéo + Nhãn Bull/Bear)
            if (rm.showDiv && Array.isArray(rm.divergenceZones)) {
                rm.divergenceZones.forEach(dz => {
                    if (dz.idx2 < startIdx || dz.idx1 > endIdx) return;
                    const x1 = idxToX(dz.idx1), x2 = idxToX(dz.idx2);
                    const y1 = subValToY(sp, dz.rsi1), y2 = subValToY(sp, dz.rsi2);
                    const isBull = dz.type === 'bull';
                    const mainCol = isBull ? '#089981' : '#f23645';

                    // Tô nền vùng phân kỳ từ đáy/đỉnh 1 sang đáy/đỉnh 2
                    ctx.fillStyle = isBull ? 'rgba(8, 153, 129, 0.15)' : 'rgba(242, 54, 69, 0.15)';
                    ctx.fillRect(x1, sp.top, Math.max(2, x2 - x1), sp.height);

                    // Đường nối chéo phân kỳ trên RSI
                    ctx.strokeStyle = mainCol;
                    ctx.lineWidth = 2;
                    ctx.beginPath();
                    ctx.moveTo(x1, y1);
                    ctx.lineTo(x2, y2);
                    ctx.stroke();

                    // Nhãn phân kỳ tại điểm xác nhận
                    const badge = isBull ? 'Bull (PK Tăng)' : 'Bear (PK Giảm)';
                    ctx.font = 'bold 9px Inter, sans-serif';
                    const bw = ctx.measureText(badge).width + 8;
                    const by = isBull ? Math.min(sp.top + sp.height - 15, y2 + 4) : Math.max(sp.top + 16, y2 - 16);
                    ctx.fillStyle = mainCol;
                    ctx.fillRect(x2 - bw / 2, by, bw, 13);
                    ctx.fillStyle = '#ffffff';
                    ctx.textAlign = 'center';
                    ctx.fillText(badge, x2, by + 10);
                });
            }
        }
        sp.res.hlines.forEach(h => { const y = Math.round(subValToY(sp, h.value)) + 0.5; ctx.strokeStyle = h.color; ctx.setLineDash([3, 3]); ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(geom.plotW, y); ctx.stroke(); ctx.setLineDash([]); });
        sp.res.plots.filter(p => p.enabled).forEach(p => {
            if (p.isColumns) {
                const baseY = subValToY(sp, Math.max(0, sp.minV));
                drawColumns(p.series, p.colorSeries, startIdx, endIdx, p.color, baseY, v => subValToY(sp, v));
            } else {
                drawLine(p.series, startIdx, endIdx, p.color, p.width, v => subValToY(sp, v));
            }
        });
        (sp.res.markers || []).forEach(m => {
            for (let i = startIdx; i <= endIdx; i++) {
                const v = m.series[i];
                if (v == null || isNaN(v)) continue;
                const x = idxToX(i), y = subValToY(sp, v);
                ctx.fillStyle = m.color || '#089981';
                const lbl = m.text || (m.isDown ? 'Bear' : 'Bull');
                ctx.font = 'bold 9px Inter, sans-serif';
                const tw = ctx.measureText(lbl).width + 8;
                const by = m.isDown ? y - 16 : y + 4;
                ctx.fillRect(x - tw / 2, by, tw, 13);
                ctx.fillStyle = '#ffffff';
                ctx.textAlign = 'center';
                ctx.fillText(lbl, x, by + 10);
            }
        });

        const activeIdx = (state.crosshair && state.crosshair.idx != null && state.candles[state.crosshair.idx])
            ? state.crosshair.idx
            : (state.candles.length - 1);
        const valItems = sp.res.plots.filter(p => p.enabled).map(p => {
            const v = p.series[activeIdx];
            if (v == null || isNaN(v)) return null;
            const col = (p.colorSeries && p.colorSeries[activeIdx])
                ? (p.colorSeries[activeIdx].startsWith('#') ? p.colorSeries[activeIdx].slice(0, 7) : p.colorSeries[activeIdx])
                : p.color;
            const fmtV = Math.abs(v) >= 1e6 ? (v / 1e6).toFixed(2) + 'M' : (Math.abs(v) >= 1e3 ? (v / 1e3).toFixed(2) + 'K' : v.toFixed(2));
            return { text: fmtV, color: col };
        }).filter(Boolean);

        const titleText = sp.indObj.name;
        ctx.font = 'bold 10px "JetBrains Mono", monospace';
        const titleW = ctx.measureText(titleText).width;
        let valsW = 0;
        valItems.forEach(it => { valsW += ctx.measureText(' ' + it.text).width + 4; });

        ctx.fillStyle = 'rgba(19, 23, 34, 0.85)';
        ctx.fillRect(4, sp.top + 2, titleW + valsW + 32, 15);
        ctx.fillStyle = '#d1d4dc';
        ctx.textAlign = 'left';
        ctx.fillText(titleText, 8, sp.top + 13);

        let curX = 8 + titleW + 6;
        valItems.forEach(it => {
            ctx.fillStyle = it.color || '#d1d4dc';
            ctx.fillText(it.text, curX, sp.top + 13);
            curX += ctx.measureText(it.text).width + 6;
        });

        // Nút [✕] xóa nhanh chỉ báo khung phụ trực tiếp trên biểu đồ
        const closeBox = { x: curX + 2, y: sp.top + 3, w: 14, h: 13 };
        sp.closeRect = closeBox;
        ctx.fillStyle = 'rgba(242, 54, 69, 0.18)';
        ctx.fillRect(closeBox.x, closeBox.y, closeBox.w, closeBox.h);
        ctx.strokeStyle = 'rgba(242, 54, 69, 0.55)';
        ctx.lineWidth = 1;
        ctx.strokeRect(closeBox.x + 0.5, closeBox.y + 0.5, closeBox.w - 1, closeBox.h - 1);
        ctx.fillStyle = '#f23645';
        ctx.font = 'bold 9px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('✕', closeBox.x + closeBox.w / 2, closeBox.y + 10);
        ctx.restore();

        ctx.strokeStyle = '#2a2e39'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(0, sp.top); ctx.lineTo(geom.w, sp.top); ctx.stroke();
        ctx.fillStyle = '#787b86'; ctx.font = '9px "JetBrains Mono", monospace'; ctx.textAlign = 'left';
        [0.25, 0.75].forEach(r => { const v = sp.minV + (sp.maxV - sp.minV) * r; ctx.fillText(formatCompactVal(v), geom.plotW + 6, subValToY(sp, v) + 3); });
    });

    // Borders & Live Price Tag
    ctx.strokeStyle = '#2a2e39'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(geom.plotW + 0.5, 0); ctx.lineTo(geom.plotW + 0.5, geom.h); ctx.moveTo(0, geom.plotH + 0.5); ctx.lineTo(geom.w, geom.plotH + 0.5); ctx.stroke();
    const last = state.candles[total - 1], ly = Math.max(axisTopMargin + 6, Math.min(geom.mainH - 14, Math.round(priceToY(last.close)) + 0.5));
    ctx.fillStyle = last.close >= last.open ? '#089981' : '#f23645'; ctx.fillRect(geom.plotW + 1, ly - 8, geom.axisW - 2, 16);
    ctx.fillStyle = '#fff'; ctx.font = 'bold 10px "JetBrains Mono", monospace'; ctx.textAlign = 'left'; ctx.fillText(fmtConvertedPrice(last.close, dec), geom.plotW + 4, ly + 3);

    // 1. CROSSHAIR + NHÃN GIÁ & THỜI GIAN TRÊN TRỤC TỌA ĐỘ GIỐNG TRADINGVIEW
    let hiIdx = total - 1;
    if (state.view.crossX >= 0 && state.view.crossX <= geom.plotW && state.view.crossY >= 0 && state.view.crossY <= geom.plotH) {
        const rawSlot = xToIdx(state.view.crossX);
        hiIdx = Math.max(0, Math.min(total - 1, rawSlot));
        const sx = Math.round(idxToX(rawSlot)) + 0.5, sy = Math.round(state.view.crossY) + 0.5;
        ctx.save();
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = 'rgba(209,212,220,0.5)';
        ctx.beginPath();
        ctx.moveTo(sx, 0); ctx.lineTo(sx, geom.plotH);
        ctx.moveTo(0, sy); ctx.lineTo(geom.plotW, sy);
        ctx.stroke();
        ctx.setLineDash([]);

        // Nhãn giá / giá trị trên trục tung bên phải
        if (sy <= geom.mainH) {
            const hoverPrice = yToPrice(sy);
            const tagY = Math.max(axisTopMargin + 6, Math.min(geom.mainH - 9, sy));
            ctx.fillStyle = '#363a45';
            ctx.fillRect(geom.plotW + 1, tagY - 9, geom.axisW - 2, 18);
            ctx.strokeStyle = '#787b86';
            ctx.lineWidth = 1;
            ctx.strokeRect(geom.plotW + 1.5, tagY - 8.5, geom.axisW - 3, 17);
            ctx.fillStyle = '#ffffff';
            ctx.font = 'bold 10px "JetBrains Mono", monospace';
            ctx.textAlign = 'left';
            ctx.fillText(fmtConvertedPrice(hoverPrice, dec), geom.plotW + 4, tagY + 3.5);
        } else {
            const hoverSub = geom.subPanes.find(sp => sy >= sp.top && sy <= sp.top + sp.height);
            if (hoverSub) {
                const hoverSubVal = yToSubVal(hoverSub, sy);
                const tagY = Math.max(hoverSub.top + 9, Math.min(hoverSub.top + hoverSub.height - 9, sy));
                ctx.fillStyle = '#363a45';
                ctx.fillRect(geom.plotW + 1, tagY - 9, geom.axisW - 2, 18);
                ctx.fillStyle = '#ffffff';
                ctx.font = 'bold 10px "JetBrains Mono", monospace';
                ctx.textAlign = 'left';
                ctx.fillText(formatCompactVal(hoverSubVal), geom.plotW + 5, tagY + 3.5);
            }
        }

        // Nhãn thời gian trên trục hoành bên dưới
        const hoverSec = xToTime(state.view.crossX);
        const timeStr = formatCrosshairTimeLabel(hoverSec);
        ctx.font = 'bold 10px "JetBrains Mono", monospace';
        const tw = ctx.measureText(timeStr).width + 12;
        const tx = Math.max(tw / 2 + 2, Math.min(geom.plotW - tw / 2 - 2, sx));
        ctx.fillStyle = '#363a45';
        ctx.fillRect(tx - tw / 2, geom.plotH + 1, tw, geom.timeH - 2);
        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'center';
        ctx.fillText(timeStr, tx, geom.plotH + 15);
        ctx.restore();
    }
    const hb = state.candles[hiIdx];
    if (hb) {
        const cls = hb.close >= hb.open ? 'text-tv-up' : 'text-tv-down';
        ['legOpen', 'legHigh', 'legLow', 'legClose'].forEach((id, k) => { const el = document.getElementById(id); el.className = cls; el.textContent = fmtConvertedPrice([hb.open, hb.high, hb.low, hb.close][k], dec); });
    }
}

function drawAnchorHandle(x, y) {
    ctx.save();
    ctx.fillStyle = '#131722';
    ctx.strokeStyle = '#2962ff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
}

function applyStrokeStyle(d) {
    if (d.lineStyle === 'dashed') ctx.setLineDash([6, 4]);
    else if (d.lineStyle === 'dotted') ctx.setLineDash([2, 3]);
    else ctx.setLineDash([]);
    ctx.lineWidth = d.lineWidth || 1.6;
}

function drawRulerMeasure(r) {
    const x1 = timeToX(r.t1), y1 = priceToY(r.p1);
    const x2 = timeToX(r.t2), y2 = priceToY(r.p2);
    const isUp = r.p2 >= r.p1;
    const baseCol = isUp ? '#2962ff' : '#f23645';
    const fillCol = isUp ? 'rgba(41, 98, 255, 0.16)' : 'rgba(242, 54, 69, 0.16)';
    const dec = ASSETS[state.symbol].decimals;

    ctx.save();
    const rx = Math.min(x1, x2), ry = Math.min(y1, y2);
    const rw = Math.abs(x2 - x1), rh = Math.abs(y2 - y1);
    ctx.fillStyle = fillCol;
    ctx.fillRect(rx, ry, rw, rh);
    ctx.strokeStyle = baseCol;
    ctx.lineWidth = 1.2;
    ctx.strokeRect(rx, ry, rw, rh);

    const midX = (x1 + x2) / 2, midY = (y1 + y2) / 2;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(x1, midY); ctx.lineTo(x2, midY);
    ctx.moveTo(midX, y1); ctx.lineTo(midX, y2);
    ctx.stroke();
    ctx.setLineDash([]);

    const diffP = r.p2 - r.p1;
    const pct = r.p1 !== 0 ? (diffP / r.p1) * 100 : 0;
    const barsDiff = Math.abs(xToIdx(x2) - xToIdx(x1));
    const secDiff = Math.abs(r.t2 - r.t1);
    const hrs = Math.floor(secDiff / 3600);
    const days = Math.floor(hrs / 24);
    const durStr = days > 0 ? `${days}d ${hrs % 24}h` : `${hrs}h ${Math.floor((secDiff % 3600) / 60)}m`;

    const line1 = `${diffP >= 0 ? '+' : ''}${fmtConvertedPrice(diffP, dec)} (${pct >= 0 ? '+' : ''}${pct.toFixed(2)}%)`;
    const line2 = `${barsDiff} thanh · ${durStr}`;
    ctx.font = 'bold 11px "JetBrains Mono", monospace';
    const bw = Math.max(ctx.measureText(line1).width, ctx.measureText(line2).width) + 18;
    const bh = 38;
    const bx = Math.max(6, Math.min(geom.plotW - bw - 6, midX - bw / 2));
    const by = isUp ? Math.max(6, ry - bh - 6) : Math.min(geom.mainH - bh - 6, ry + rh + 6);

    ctx.fillStyle = baseCol;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(bx, by, bw, bh, 6);
    else ctx.rect(bx, by, bw, bh);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.fillText(line1, bx + bw / 2, by + 15);
    ctx.font = '10px "JetBrains Mono", monospace';
    ctx.fillText(line2, bx + bw / 2, by + 30);
    ctx.restore();
}

function hexWithAlpha(hex, alpha = 0.16) {
    if (!hex || !hex.startsWith('#')) return `rgba(41, 98, 255, ${alpha})`;
    const clean = hex.length === 4
        ? '#' + hex[1] + hex[1] + hex[2] + hex[2] + hex[3] + hex[3]
        : hex.slice(0, 7);
    const a = Math.round(Math.max(0, Math.min(1, alpha)) * 255).toString(16).padStart(2, '0');
    return clean + a;
}

function drawShape(d) {
    if (d.visible === false) return;
    const isSel = d.id === state.selectedDrawId;
    const col = d.color || '#2962ff';
    const dec = ASSETS[state.symbol].decimals;
    ctx.save();
    ctx.strokeStyle = col;
    applyStrokeStyle(d);

    if (d.type === 'hline') {
        const y = Math.round(priceToY(d.p1)) + 0.5;
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(geom.plotW, y); ctx.stroke();
        if (d.text) {
            ctx.fillStyle = col;
            ctx.font = `bold ${d.fontSize || 11}px Inter, sans-serif`;
            ctx.textAlign = 'left';
            ctx.fillText(d.text, 8, y - 5);
        }
        if (d.showPriceLabel !== false) {
            const pStr = fmtConvertedPrice(d.p1, dec);
            ctx.font = 'bold 10px "JetBrains Mono", monospace';
            const tw = ctx.measureText(pStr).width + 8;
            ctx.fillStyle = col;
            ctx.fillRect(geom.plotW - tw - 2, y - 15, tw, 14);
            ctx.fillStyle = '#ffffff';
            ctx.textAlign = 'center';
            ctx.fillText(pStr, geom.plotW - tw / 2 - 2, y - 5);
        }
        if (isSel) { drawAnchorHandle(geom.plotW * 0.25, y); drawAnchorHandle(geom.plotW * 0.75, y); }
    } else if (d.type === 'vline') {
        const x = Math.round(timeToX(d.t1)) + 0.5;
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, geom.mainH); ctx.stroke();
        if (d.text) {
            ctx.fillStyle = col;
            ctx.font = `bold ${d.fontSize || 11}px Inter, sans-serif`;
            ctx.textAlign = 'left';
            ctx.fillText(d.text, x + 5, 22);
        }
        if (d.showTimeLabel) {
            const tStr = formatCrosshairTimeLabel(d.t1);
            ctx.font = 'bold 9px "JetBrains Mono", monospace';
            const tw = ctx.measureText(tStr).width + 8;
            ctx.fillStyle = col;
            ctx.fillRect(x - tw / 2, geom.mainH - 16, tw, 15);
            ctx.fillStyle = '#ffffff';
            ctx.textAlign = 'center';
            ctx.fillText(tStr, x, geom.mainH - 5);
        }
        if (isSel) { drawAnchorHandle(x, geom.mainH * 0.3); drawAnchorHandle(x, geom.mainH * 0.7); }
    } else if (d.type === 'text') {
        const x = timeToX(d.t1), y = priceToY(d.p1);
        const fSize = d.fontSize || 12;
        const txt = d.text || 'Ghi chú';
        ctx.font = `bold ${fSize}px Inter, sans-serif`;
        const w = ctx.measureText(txt).width;
        if (d.showBackground) {
            ctx.fillStyle = hexWithAlpha(d.bgColor || '#1e222d', d.fillOpacity !== undefined ? d.fillOpacity : 0.85);
            ctx.fillRect(x - 6, y - fSize - 3, w + 12, fSize + 9);
            if (d.showBorder !== false) {
                ctx.strokeStyle = col;
                ctx.strokeRect(x - 6, y - fSize - 3, w + 12, fSize + 9);
            }
        }
        ctx.fillStyle = col;
        ctx.textAlign = 'left';
        ctx.fillText(txt, x, y);
        if (isSel) {
            ctx.setLineDash([3, 3]);
            ctx.strokeStyle = '#facc15';
            ctx.strokeRect(x - 6, y - fSize - 3, w + 12, fSize + 9);
            drawAnchorHandle(x - 6, y - fSize / 2);
        }
    } else if (d.t2 !== undefined) {
        const x1 = timeToX(d.t1), y1 = priceToY(d.p1), x2 = timeToX(d.t2), y2 = priceToY(d.p2);
        if (d.type === 'rect') {
            let rx = Math.min(x1, x2), ry = Math.min(y1, y2), rw = Math.abs(x2 - x1), rh = Math.abs(y2 - y1);
            if (d.extendLeft) { rw += rx; rx = 0; }
            if (d.extendRight) { rw = geom.plotW - rx; }
            if (d.fillBg !== false) {
                ctx.fillStyle = hexWithAlpha(d.fillColor || col, d.fillOpacity !== undefined ? d.fillOpacity : 0.16);
                ctx.fillRect(rx, ry, rw, rh);
            }
            ctx.strokeRect(rx, ry, rw, rh);
            if (d.showMidline) {
                ctx.save(); ctx.setLineDash([4, 4]);
                const my = ry + rh / 2;
                ctx.beginPath(); ctx.moveTo(rx, my); ctx.lineTo(rx + rw, my); ctx.stroke();
                ctx.restore();
            }
            if (d.text) {
                ctx.fillStyle = col;
                ctx.font = `bold ${d.fontSize || 11}px Inter, sans-serif`;
                ctx.textAlign = 'center';
                ctx.fillText(d.text, rx + rw / 2, ry + rh / 2 + 4);
            }
            if (d.showPriceLabel) {
                ctx.fillStyle = col;
                ctx.font = 'bold 9px "JetBrains Mono", monospace';
                ctx.textAlign = 'right';
                ctx.fillText(fmtConvertedPrice(Math.max(d.p1, d.p2), dec), rx + rw - 4, ry - 3);
                ctx.fillText(fmtConvertedPrice(Math.min(d.p1, d.p2), dec), rx + rw - 4, ry + rh + 11);
            }
            if (isSel) { drawAnchorHandle(x1, y1); drawAnchorHandle(x2, y2); drawAnchorHandle(x1, y2); drawAnchorHandle(x2, y1); }
        } else if (d.type === 'fib_retracement') {
            const baseLeft = Math.min(x1, x2), baseRight = Math.max(x1, x2);
            const leftX = d.extendLeft ? 0 : baseLeft;
            const rightX = d.extendRight ? geom.plotW : Math.max(baseLeft + 70, baseRight);
            const spanW = Math.max(20, rightX - leftX);
            const pStart = d.reverseFib ? d.p2 : d.p1;
            const pEnd = d.reverseFib ? d.p1 : d.p2;
            const diffP = pStart - pEnd;

            if (d.showTrendline !== false) {
                ctx.save(); ctx.setLineDash([4, 4]); ctx.strokeStyle = '#787b86'; ctx.lineWidth = 1;
                ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); ctx.restore();
            }

            const levels = (Array.isArray(d.customFibLevels) && d.customFibLevels.length)
                ? d.customFibLevels.filter(l => l.enabled !== false)
                : FIB_RETRACE_LEVELS;

            levels.forEach((item, idx) => {
                const lvlPrice = pEnd + diffP * item.lvl;
                const ly = Math.round(priceToY(lvlPrice)) + 0.5;
                if (d.fillBg !== false && idx < levels.length - 1) {
                    const nextPrice = pEnd + diffP * levels[idx + 1].lvl;
                    const ny = priceToY(nextPrice);
                    ctx.fillStyle = item.bg || hexWithAlpha(item.color, d.fillOpacity !== undefined ? d.fillOpacity : 0.08);
                    ctx.fillRect(leftX, Math.min(ly, ny), spanW, Math.abs(ny - ly));
                }
                ctx.strokeStyle = item.color;
                ctx.lineWidth = d.lineWidth || ((item.lvl === 0.5 || item.lvl === 0.618 || item.lvl === 0 || item.lvl === 1) ? 1.5 : 1.1);
                ctx.beginPath(); ctx.moveTo(leftX, ly); ctx.lineTo(leftX + spanW, ly); ctx.stroke();

                if (d.showLabels !== false) {
                    const lvlTxt = d.fibPercentMode ? `${(item.lvl * 100).toFixed(1)}%` : `${item.lvl}`;
                    const prTxt = d.showPrices !== false ? ` (${fmtConvertedPrice(lvlPrice, dec)})` : '';
                    ctx.fillStyle = item.color;
                    ctx.font = 'bold 10px "JetBrains Mono", monospace';
                    ctx.textAlign = d.labelRight ? 'right' : 'left';
                    const lx = d.labelRight ? (leftX + spanW - 4) : (leftX + 4);
                    ctx.fillText(`${lvlTxt}${prTxt}`, lx, ly - 3);
                }
            });
            if (isSel) { drawAnchorHandle(x1, y1); drawAnchorHandle(x2, y2); }
        } else if (d.type === 'fib_extension') {
            const t3 = d.t3 !== undefined ? d.t3 : d.t2;
            const p3 = d.p3 !== undefined ? d.p3 : d.p2;
            const x3 = timeToX(t3), y3 = priceToY(p3);
            const moveP = d.p2 - d.p1;
            const leftX = d.extendLeft ? 0 : x3;
            const rightX = d.extendRight ? geom.plotW : (x3 + Math.max(110, Math.abs(x3 - x1)));
            const spanW = Math.max(20, rightX - leftX);

            if (d.showTrendline !== false) {
                ctx.save(); ctx.setLineDash([4, 4]); ctx.strokeStyle = '#787b86'; ctx.lineWidth = 1;
                ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineTo(x3, y3); ctx.stroke(); ctx.restore();
            }

            const levels = (Array.isArray(d.customFibLevels) && d.customFibLevels.length)
                ? d.customFibLevels.filter(l => l.enabled !== false)
                : FIB_EXT_LEVELS;

            levels.forEach(item => {
                const lvlPrice = p3 + moveP * item.lvl;
                const ly = Math.round(priceToY(lvlPrice)) + 0.5;
                ctx.strokeStyle = item.color;
                ctx.lineWidth = d.lineWidth || ((item.lvl === 0.618 || item.lvl === 1 || item.lvl === 1.618) ? 1.5 : 1.1);
                ctx.beginPath(); ctx.moveTo(leftX, ly); ctx.lineTo(leftX + spanW, ly); ctx.stroke();
                if (d.showLabels !== false) {
                    const lvlTxt = d.fibPercentMode ? `${(item.lvl * 100).toFixed(1)}%` : `${item.lvl}`;
                    const prTxt = d.showPrices !== false ? ` (${fmtConvertedPrice(lvlPrice, dec)})` : '';
                    ctx.fillStyle = item.color;
                    ctx.font = 'bold 10px "JetBrains Mono", monospace';
                    ctx.textAlign = d.labelRight ? 'right' : 'left';
                    const lx = d.labelRight ? (leftX + spanW - 4) : (leftX + 4);
                    ctx.fillText(`${lvlTxt}${prTxt}`, lx, ly - 3);
                }
            });
            if (isSel) { drawAnchorHandle(x1, y1); drawAnchorHandle(x2, y2); drawAnchorHandle(x3, y3); }
        } else if (d.type === 'fib_channel') {
            const t3 = d.t3 !== undefined ? d.t3 : d.t2;
            const p3 = d.p3 !== undefined ? d.p3 : d.p2;
            const x3 = timeToX(t3), y3 = priceToY(p3);
            const offX = x3 - x1, offY = y3 - y1;
            const levels = (Array.isArray(d.customFibLevels) && d.customFibLevels.length)
                ? d.customFibLevels.filter(l => l.enabled !== false)
                : [0, 0.382, 0.5, 0.618, 1, 1.618].map((lvl, idx) => ({ lvl, color: FIB_RETRACE_LEVELS[idx]?.color || col }));

            levels.forEach(item => {
                ctx.strokeStyle = item.color;
                ctx.lineWidth = d.lineWidth || ((item.lvl === 0 || item.lvl === 0.618 || item.lvl === 1) ? 1.5 : 1.1);
                let sx1 = x1 + offX * item.lvl, sy1 = y1 + offY * item.lvl;
                let sx2 = x2 + offX * item.lvl, sy2 = y2 + offY * item.lvl;
                if ((d.extendLeft || d.extendRight) && Math.abs(sx2 - sx1) > 0.5) {
                    const slope = (sy2 - sy1) / (sx2 - sx1);
                    if (d.extendLeft) { sy1 = sy1 - sx1 * slope; sx1 = 0; }
                    if (d.extendRight) { sy2 = sy2 + (geom.plotW - sx2) * slope; sx2 = geom.plotW; }
                }
                ctx.beginPath(); ctx.moveTo(sx1, sy1); ctx.lineTo(sx2, sy2); ctx.stroke();
                if (d.showLabels) {
                    ctx.fillStyle = item.color;
                    ctx.font = 'bold 9px "JetBrains Mono", monospace';
                    ctx.fillText(`${item.lvl}`, sx1 + 4, sy1 - 3);
                }
            });
            if (isSel) { drawAnchorHandle(x1, y1); drawAnchorHandle(x2, y2); drawAnchorHandle(x3, y3); }
        } else if (d.type === 'fib_timezone') {
            // Múi thời gian Fibonacci (Fib Time Zone): các đường thẳng đứng theo dãy Fibonacci 0, 1, 2, 3, 5, 8, 13, 21, 34, 55, 89...
            const dtUnit = d.t2 - d.t1;
            const levels = (Array.isArray(d.customFibLevels) && d.customFibLevels.length)
                ? d.customFibLevels.filter(l => l.enabled !== false)
                : FIB_TIMEZONE_LEVELS;

            if (d.showTrendline !== false) {
                ctx.save(); ctx.setLineDash([4, 4]); ctx.strokeStyle = '#787b86'; ctx.lineWidth = 1;
                ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke(); ctx.restore();
            }

            levels.forEach((item, idx) => {
                const tzTime = d.t1 + dtUnit * item.lvl;
                const vx = Math.round(timeToX(tzTime)) + 0.5;
                if (vx < -20 || vx > geom.plotW + 20) return;

                if (d.fillBg && idx < levels.length - 1) {
                    const nextTime = d.t1 + dtUnit * levels[idx + 1].lvl;
                    const nx = timeToX(nextTime);
                    ctx.fillStyle = hexWithAlpha(item.color, d.fillOpacity !== undefined ? d.fillOpacity : 0.06);
                    ctx.fillRect(Math.min(vx, nx), 0, Math.abs(nx - vx), geom.mainH);
                }

                ctx.strokeStyle = item.color || col;
                ctx.lineWidth = d.lineWidth || ((item.lvl === 0 || item.lvl === 1 || item.lvl === 8 || item.lvl === 13 || item.lvl === 21) ? 1.5 : 1.1);
                ctx.beginPath();
                ctx.moveTo(vx, 0);
                ctx.lineTo(vx, geom.mainH);
                ctx.stroke();

                if (d.showLabels !== false) {
                    const lbl = `${item.lvl}`;
                    ctx.fillStyle = item.color || col;
                    ctx.font = 'bold 10px "JetBrains Mono", monospace';
                    ctx.textAlign = 'left';
                    const ly = d.labelBottom ? (geom.mainH - 6) : 14;
                    ctx.fillText(lbl, vx + 3, ly);
                }
            });
            if (isSel) { drawAnchorHandle(x1, y1); drawAnchorHandle(x2, y2); }
        } else {
            // trendline / ray (hỗ trợ kéo dài trái/phải, hiện % thay đổi, số thanh, nhãn giá, chữ chú thích)
            let dx1 = x1, dy1 = y1, dx2 = x2, dy2 = y2;
            if ((d.extendLeft || d.extendRight) && Math.abs(x2 - x1) > 0.5) {
                const slope = (y2 - y1) / (x2 - x1);
                if (d.extendLeft) { dy1 = y1 - x1 * slope; dx1 = 0; }
                if (d.extendRight) { dy2 = y2 + (geom.plotW - x2) * slope; dx2 = geom.plotW; }
            }
            ctx.beginPath(); ctx.moveTo(dx1, dy1); ctx.lineTo(dx2, dy2); ctx.stroke();

            if (d.text) {
                ctx.fillStyle = col;
                ctx.font = `bold ${d.fontSize || 11}px Inter, sans-serif`;
                ctx.textAlign = 'center';
                ctx.fillText(d.text, (x1 + x2) / 2, (y1 + y2) / 2 - 6);
            }
            if (d.showStats) {
                const diffP = d.p2 - d.p1;
                const pct = d.p1 ? (diffP / d.p1) * 100 : 0;
                const bars = Math.abs(xToIdx(x2) - xToIdx(x1));
                const statTxt = `${diffP >= 0 ? '+' : ''}${fmtConvertedPrice(diffP, dec)} (${pct >= 0 ? '+' : ''}${pct.toFixed(2)}%) · ${bars} nến`;
                ctx.font = 'bold 10px "JetBrains Mono", monospace';
                const tw = ctx.measureText(statTxt).width + 10;
                const bx = Math.min(geom.plotW - tw - 4, Math.max(4, x2 + 6));
                const by = Math.min(geom.mainH - 18, Math.max(4, y2 - 8));
                ctx.fillStyle = 'rgba(19,23,34,0.9)';
                ctx.fillRect(bx, by, tw, 16);
                ctx.strokeStyle = col;
                ctx.strokeRect(bx, by, tw, 16);
                ctx.fillStyle = '#ffffff';
                ctx.textAlign = 'left';
                ctx.fillText(statTxt, bx + 5, by + 11);
            }
            if (d.showPriceLabel) {
                ctx.fillStyle = col;
                ctx.font = 'bold 9px "JetBrains Mono", monospace';
                ctx.textAlign = 'left';
                ctx.fillText(fmtConvertedPrice(d.p1, dec), x1 + 4, y1 - 4);
                ctx.fillText(fmtConvertedPrice(d.p2, dec), x2 + 4, y2 - 4);
            }
            if (isSel) { drawAnchorHandle(x1, y1); drawAnchorHandle(x2, y2); }
        }
    }
    ctx.restore();
}
