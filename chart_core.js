const canvas = document.getElementById('priceCanvas'), ctx = canvas.getContext('2d');
const geom = { w: 0, h: 0, plotW: 0, plotH: 0, mainH: 0, axisW: 76, timeH: 24, minP: 0, maxP: 1, subPanes: [] };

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
    let norm;
    if (state.logScale) {
        const minL = Math.log(Math.max(1e-5, geom.minP)), maxL = Math.log(Math.max(2e-5, geom.maxP));
        norm = maxL === minL ? 0.5 : (Math.log(Math.max(1e-5, p)) - minL) / (maxL - minL);
    } else {
        norm = geom.maxP === geom.minP ? 0.5 : (p - geom.minP) / (geom.maxP - geom.minP);
    }
    return 14 + (state.invertScale ? norm : (1 - norm)) * h;
}
function yToPrice(y) {
    const h = Math.max(20, geom.mainH - 26);
    const rawRatio = (y - 14) / h;
    const ratio = state.invertScale ? rawRatio : (1 - rawRatio);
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

function formatCandleCountdown(lastBarTime, tfKey) {
    const nowSec = Math.floor(Date.now() / 1000);
    const tf = TIMEFRAMES[tfKey] || TIMEFRAMES['1h'];
    let closeSec;
    if (tfKey === '1M') {
        const d = new Date(nowSec * 1000);
        closeSec = Math.floor(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1) / 1000);
    } else if (tfKey === '1Y') {
        const d = new Date(nowSec * 1000);
        closeSec = Math.floor(Date.UTC(d.getUTCFullYear() + 1, 0, 1) / 1000);
    } else {
        const base = lastBarTime || (Math.floor(nowSec / tf.seconds) * tf.seconds);
        closeSec = base + tf.seconds;
        if (closeSec <= nowSec) {
            closeSec = (Math.floor(nowSec / tf.seconds) + 1) * tf.seconds;
        }
    }
    const rem = Math.max(0, closeSec - nowSec);
    const days = Math.floor(rem / 86400);
    const hrs = Math.floor((rem % 86400) / 3600);
    const mins = Math.floor((rem % 3600) / 60);
    const secs = rem % 60;
    const pad = n => String(n).padStart(2, '0');
    if (days > 0) return `${days}d ${pad(hrs)}h`;
    if (hrs > 0) return `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
    return `${pad(mins)}:${pad(secs)}`;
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

function hexWithAlpha(hex, alpha = 0.16) {
    const a = Number.isFinite(Number(alpha)) ? Math.max(0, Math.min(1, Number(alpha))) : 0.16;
    if (!hex || typeof hex !== 'string') return `rgba(41,98,255,${a})`;
    const s = hex.trim();
    if (!s.startsWith('#')) return s || `rgba(41,98,255,${a})`;
    const raw = s.slice(1);
    let h = '';
    if (raw.length === 3) {
        h = raw[0] + raw[0] + raw[1] + raw[1] + raw[2] + raw[2];
    } else if (raw.length >= 6) {
        h = raw.slice(0, 6);
    } else {
        return `rgba(41,98,255,${a})`;
    }
    const r = parseInt(h.slice(0, 2), 16);
    const g = parseInt(h.slice(2, 4), 16);
    const b = parseInt(h.slice(4, 6), 16);
    if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return `rgba(41,98,255,${a})`;
    return `rgba(${r},${g},${b},${a})`;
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
        const yHst = priceToY(pHST), yLst = priceToY(pLST); ctx.fillRect(xStart, Math.min(yHst, yLst), xEnd - xStart, Math.abs(yLst - yHst));
    }
    if (cfg.vaBG) {
        ctx.fillStyle = 'rgba(41, 98, 255, 0.11)';
        const yVah = priceToY(vaH), yVal = priceToY(vaL); ctx.fillRect(xStart, Math.min(yVah, yVal), xEnd - xStart, Math.abs(yVal - yVah));
    }

    // 2. Vùng Cung & Cầu (Supply & Demand Zones) + Volume Gaps
    const noN = Math.max(1, Math.floor(rows * cfg.vgNoN));
    for (let r = 0; r < rows; r++) {
        const yA = priceToY(pLST + (r + 0.9) * step);
        const yB = priceToY(pLST + (r + 0.1) * step);
        const yTop = Math.min(yA, yB);
        const rowH = Math.max(1, Math.abs(yB - yA));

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

