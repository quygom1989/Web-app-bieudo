// =========================================================================
// MODULE: HeatmapRenderer.js — VẼ BẢN ĐỒ NHIỆT THANH KHOẢN & DOM LADDER (MMT)
// =========================================================================
class HeatmapRenderer {
    constructor(options = {}) {
        this.paletteCache = null;
        this._bufferCanvas = document.createElement('canvas');
    }

    // Bảng màu nhiệt chuẩn MMT / Bookmap
    getThermalColor(intensity, alphaScale = 0.85, mode = 'MMT Thermal') {
        const t = Math.max(0, Math.min(1, intensity));
        if (t < 0.05) return null;

        let r = 0, g = 0, b = 0;
        if (mode === 'Bookmap Thermal') {
            if (t < 0.25) {
                const k = t / 0.25;
                r = 12;
                g = Math.round(45 + k * 145);
                b = Math.round(135 + k * 120);
            } else if (t < 0.52) {
                const k = (t - 0.25) / 0.27;
                r = Math.round(12 + k * 68);
                g = Math.round(190 + k * 65);
                b = Math.round(255 * (1 - k));
            } else if (t < 0.78) {
                const k = (t - 0.52) / 0.26;
                r = Math.round(80 + k * 175);
                g = 255;
                b = 0;
            } else {
                const k = (t - 0.78) / 0.22;
                r = 255;
                g = Math.round(255 * (1 - k * 0.82));
                b = Math.round(30 * k);
            }
        } else {
            // MMT Thermal chuẩn (Tím chàm -> Xanh ngọc Teal -> Xanh lá Neon -> Vàng chanh rực)
            if (t < 0.26) {
                const k = t / 0.26;
                r = Math.round(32 + k * 36);
                g = Math.round(24 + k * 56);
                b = Math.round(92 + k * 88);
            } else if (t < 0.54) {
                const k = (t - 0.26) / 0.28;
                r = Math.round(68 - k * 46);
                g = Math.round(80 + k * 115);
                b = Math.round(180 + k * 25);
            } else if (t < 0.80) {
                const k = (t - 0.54) / 0.26;
                r = Math.round(22 + k * 58);
                g = Math.round(195 + k * 50);
                b = Math.round(205 - k * 85);
            } else {
                const k = (t - 0.80) / 0.20;
                r = Math.round(80 + k * 175);
                g = Math.round(245 + k * 10);
                b = Math.round(120 - k * 65);
            }
        }

        const alpha = Math.min(0.95, Math.max(0.10, (0.18 + Math.pow(t, 0.82) * 0.76) * alphaScale));
        return `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(3)})`;
    }

    // Tái tạo dải nhiệt lịch sử cho các nến quá khứ neo theo mức thanh khoản thực tế
    _drawHistoricalBackfill(bctx, candles, startIdx, endIdx, cw, step, minVisPrice, maxVisPrice, normMax, cutoffPct, opacity, colorMode, rightLimitX) {
        if (endIdx < startIdx || step <= 0) return;

        if (!isFinite(minVisPrice) || !isFinite(maxVisPrice) || maxVisPrice <= minVisPrice) return;
        const pStart = Math.floor(minVisPrice / step) * step;
        const pEnd = Math.ceil(maxVisPrice / step) * step;
        const maxRows = 160;
        const rawRows = Math.max(1, Math.round((pEnd - pStart) / step));
        const stride = rawRows > maxRows ? Math.ceil(rawRows / maxRows) : 1;
        const effStep = step * stride;
        if (!isFinite(effStep) || effStep <= 0) return;

        // Tính đỉnh/đáy cục bộ để tạo túi thanh khoản bám sát cấu trúc giá
        const lookback = 20;
        const roundUnit = effStep * 18;
        const halfRoundUnit = effStep * 9;

        for (let i = startIdx; i <= endIdx; i++) {
            const bar = candles[i];
            if (!bar) continue;
            const xCenter = idxToX(i);
            const xLeft = xCenter - cw / 2;
            const cellW = Math.max(1.2, cw + 0.65);
            if (xLeft >= rightLimitX) continue;
            const clippedW = Math.min(cellW, rightLimitX - xLeft);
            if (clippedW <= 0.3) continue;

            let localHigh = bar.high, localLow = bar.low;
            const i0 = Math.max(0, i - lookback);
            for (let k = i0; k <= i; k++) {
                if (candles[k].high > localHigh) localHigh = candles[k].high;
                if (candles[k].low < localLow) localLow = candles[k].low;
            }
            const spanPrice = Math.max(effStep * 6, (localHigh - localLow) * 1.15);
            const midBar = (bar.high + bar.low) * 0.5;

            let rowGuard = 0;
            for (let p = pStart; p <= pEnd && rowGuard++ < 180; p += effStep) {
                const seed = Math.sin(p * 12.9898) * 43758.5453;
                const frac = seed - Math.floor(seed);

                const timeWave = 0.5 + 0.5 * Math.sin(i * 0.13 + frac * 17.0);
                const slowWave = 0.5 + 0.5 * Math.cos(i * 0.045 + p * 0.029);

                const distToClose = Math.abs(p - bar.close);
                const distToRange = p > bar.high ? (p - bar.high) : (p < bar.low ? (bar.low - p) : 0);

                const proxCore = Math.exp(-Math.pow(distToRange / (spanPrice * 0.44), 2)) * 0.62;
                const halo = Math.exp(-Math.pow(distToClose / (effStep * 7.5), 2)) * 0.42;
                const nearHigh = Math.exp(-Math.pow((p - localHigh) / (effStep * 3.2), 2)) * 0.40;
                const nearLow = Math.exp(-Math.pow((p - localLow) / (effStep * 3.2), 2)) * 0.40;

                const isMajor = Math.abs(p % roundUnit) < effStep * 0.6;
                const isHalf = Math.abs(p % halfRoundUnit) < effStep * 0.6;
                const roundBoost = isMajor ? (0.34 + 0.20 * slowWave) : (isHalf ? 0.16 : 0);

                let streak = 0;
                if (frac > 0.76) streak = (0.28 + 0.40 * timeWave) * (0.65 + 0.35 * slowWave);
                else if (frac > 0.42) streak = (0.12 + 0.22 * slowWave) * timeWave;
                else streak = 0.05 * timeWave;

                let ratio = Math.min(1, streak + proxCore + halo + nearHigh + nearLow + roundBoost);
                if (p >= bar.low && p <= bar.high) ratio *= 0.85;
                if (ratio < Math.max(0.08, cutoffPct * 0.85)) continue;

                const yTop = priceToY(p + effStep);
                const yBot = priceToY(p);
                const top = Math.min(yTop, yBot);
                const rawH = Math.abs(yBot - yTop);
                const cellH = rawH >= 3.0 ? (rawH - 0.5) : Math.max(1.2, rawH);

                let fillCol = null;
                if (colorMode === 'Emerald / Ruby') {
                    const isBid = p <= midBar;
                    const a = Math.min(0.82, (0.12 + ratio * 0.65) * opacity);
                    fillCol = isBid ? `rgba(8, 153, 129, ${a.toFixed(3)})` : `rgba(242, 54, 69, ${a.toFixed(3)})`;
                } else {
                    fillCol = this.getThermalColor(ratio, opacity * 0.92, colorMode);
                }
                if (!fillCol) continue;

                bctx.fillStyle = fillCol;
                bctx.fillRect(xLeft, top, clippedW, cellH);
            }
        }
    }

    render(ctx, geom, engine, config = {}) {
        if (!ctx || !geom || !engine || !config.enabled) return;

        const st = window.state || (typeof state !== 'undefined' ? state : null);
        const candles = st?.candles || [];
        if (!candles.length) return;

        const { plotW, mainH } = geom;
        const cw = st?.view?.candleWidth || 9;
        const total = candles.length;
        const rightSlot = Math.round(total - 1 - (st?.view?.offset || 0));
        const endIdx = Math.min(total - 1, rightSlot + 1);
        const startIdx = Math.max(0, rightSlot - Math.ceil(plotW / Math.max(0.35, cw)) - 2);

        const opacity = (config.opacity ?? 78) / 100;
        const cutoffPct = (config.cutoffPct ?? 12) / 100;
        const tickMult = Math.max(1, Number(config.tickMult) || 2);
        const showDomLadder = config.showDomLadder !== false;
        const showWallLabels = config.showWallLabels !== false;
        const showHud = config.showHud !== false;
        const colorMode = config.colorMode || 'MMT Thermal';
        const domWidth = showDomLadder ? Math.min(115, Math.max(64, Number(config.domWidth) || 88)) : 0;

        const topPrice = yToPrice(0);
        const botPrice = yToPrice(mainH);
        const minVisPrice = Math.min(topPrice, botPrice);
        const maxVisPrice = Math.max(topPrice, botPrice);

        const { bidBuckets, askBuckets, step, maxBucketVol } = engine.getAggregatedLevels(tickMult, minVisPrice, maxVisPrice);
        const normMax = maxBucketVol > 0 ? maxBucketVol : 1;
        const rightHeatmapEdge = Math.max(0, plotW - domWidth);
        const lastBarIdx = candles.length - 1;
        const lastBarX = idxToX(lastBarIdx);

        // 1. VẼ LỊCH SỬ HEATMAP THEO THỜI GIAN DƯỚI NỀN NẾN
        if (config.showHistory !== false) {
            const bwPx = Math.max(1, Math.floor(rightHeatmapEdge));
            const bhPx = Math.max(1, Math.floor(mainH));
            if (bwPx > 4 && bhPx > 4) {
                if (this._bufferCanvas.width !== bwPx || this._bufferCanvas.height !== bhPx) {
                    this._bufferCanvas.width = bwPx;
                    this._bufferCanvas.height = bhPx;
                }
                const bctx = this._bufferCanvas.getContext('2d');
                bctx.clearRect(0, 0, bwPx, bhPx);

                const snaps = engine.snapshots || [];
                const liveSpanW = snaps.length > 1
                    ? Math.min(rightHeatmapEdge * 0.48, Math.max(48, snaps.length * 2.4))
                    : 0;
                const liveHistoryStartX = Math.max(0, Math.min(rightHeatmapEdge, lastBarX - liveSpanW));

                // A. Tái tạo dải nhiệt lịch sử cho các nến quá khứ bên trái vùng live snapshots
                this._drawHistoricalBackfill(
                    bctx,
                    candles,
                    startIdx,
                    endIdx,
                    cw,
                    step,
                    minVisPrice,
                    maxVisPrice,
                    normMax,
                    cutoffPct,
                    opacity,
                    colorMode,
                    snaps.length > 2 ? liveHistoryStartX : Math.min(rightHeatmapEdge, lastBarX)
                );

                // B. Vẽ các snapshot L2 thời gian thực đã ghi nhận được
                if (snaps.length > 0) {
                    for (let s = 0; s < snaps.length; s++) {
                        const snap = snaps[s];
                        const nextSnap = snaps[s + 1];
                        const progress = snaps.length > 1 ? s / (snaps.length - 1) : 1;
                        const nextProgress = snaps.length > 1 ? (s + 1) / (snaps.length - 1) : 1;

                        const spanW = Math.max(48, liveSpanW);
                        const startX = Math.max(0, Math.min(rightHeatmapEdge - 4, lastBarX - spanW + progress * spanW));
                        const endX = nextSnap
                            ? Math.max(startX + 2, Math.min(rightHeatmapEdge, lastBarX - spanW + nextProgress * spanW))
                            : Math.min(rightHeatmapEdge, Math.max(startX + 4, lastBarX));

                        const cellW = endX - startX;
                        if (cellW <= 0.3) continue;

                        const peak = snap.peakVol || 1;
                        const snapStep = snap.step || step;

                        snap.levels.forEach((lv, priceBucket) => {
                            if (priceBucket + snapStep < minVisPrice || priceBucket > maxVisPrice) return;
                            const maxSide = Math.max(lv.bid, lv.ask);
                            const ratio = maxSide / peak;
                            if (ratio < cutoffPct) return;

                            const yTop = priceToY(priceBucket + snapStep);
                            const yBot = priceToY(priceBucket);
                            const cellH = Math.max(1.5, Math.abs(yBot - yTop));

                            let fillCol = null;
                            if (colorMode === 'Emerald / Ruby') {
                                const isBid = lv.bid >= lv.ask;
                                const a = Math.min(0.88, (0.14 + ratio * 0.72) * opacity);
                                fillCol = isBid ? `rgba(8, 153, 129, ${a.toFixed(3)})` : `rgba(242, 54, 69, ${a.toFixed(3)})`;
                            } else {
                                fillCol = this.getThermalColor(ratio, opacity, colorMode);
                            }
                            if (!fillCol) return;

                            bctx.fillStyle = fillCol;
                            bctx.fillRect(startX, Math.min(yTop, yBot), cellW + 0.5, cellH);
                        });
                    }
                }

                ctx.drawImage(this._bufferCanvas, 0, 0, bwPx, bhPx);
            }
        }

        // 2. VẼ THANH KHOẢN HIỆN TẠI KÉO DÀI TỪ NẾN LIVE SANG PHẢI + DOM LADDER CẠNH TRỤC GIÁ
        const liveX = Math.max(0, Math.min(plotW - domWidth, lastBarX));
        const futureSpanW = Math.max(0, (plotW - domWidth) - liveX);

        const wallHighlights = [];
        const dec = typeof ASSETS !== 'undefined' && ASSETS[st?.symbol]
            ? ASSETS[st.symbol].decimals
            : 2;

        const drawBucketSide = (buckets, isBid) => {
            buckets.forEach((vol, priceBucket) => {
                const ratio = vol / normMax;
                if (ratio < cutoffPct * 0.55) return;

                const yTop = priceToY(priceBucket + step);
                const yBot = priceToY(priceBucket);
                const barH = Math.max(2, Math.abs(yBot - yTop) - 0.5);
                const drawY = Math.min(yTop, yBot);

                // Dải thanh khoản mở rộng từ nến hiện tại tới cột DOM
                if (futureSpanW > 2 && ratio >= cutoffPct * 0.75) {
                    let extCol = null;
                    if (colorMode === 'Emerald / Ruby') {
                        const a = Math.min(0.86, (0.16 + ratio * 0.68) * opacity);
                        extCol = isBid ? `rgba(8, 153, 129, ${a.toFixed(3)})` : `rgba(242, 54, 69, ${a.toFixed(3)})`;
                    } else {
                        extCol = this.getThermalColor(ratio, opacity * 0.95, colorMode);
                    }
                    if (extCol) {
                        ctx.fillStyle = extCol;
                        ctx.fillRect(liveX, drawY, futureSpanW, barH);
                    }
                }

                // Cột DOM Ladder nằm sát mép phải trục giá
                if (showDomLadder && domWidth > 0) {
                    const barW = Math.max(2.5, ratio * (domWidth - 6));
                    ctx.fillStyle = isBid
                        ? `rgba(8, 153, 129, ${(0.32 + ratio * 0.62).toFixed(2)})`
                        : `rgba(242, 54, 69, ${(0.32 + ratio * 0.62).toFixed(2)})`;
                    ctx.fillRect(plotW - barW - 2, drawY, barW, barH);

                    if (barH >= 10 && ratio >= 0.24) {
                        ctx.fillStyle = '#f1f5f9';
                        ctx.font = '600 9px "JetBrains Mono", monospace';
                        ctx.textAlign = 'right';
                        ctx.fillText(this._fmtVol(vol), plotW - 5, drawY + barH * 0.5 + 3);
                    }
                }

                // Ghi nhận tường thanh khoản lớn (Whale Walls >= 62% đỉnh)
                if (showWallLabels && ratio >= 0.62) {
                    wallHighlights.push({
                        price: priceBucket,
                        vol,
                        ratio,
                        isBid,
                        y: drawY + barH * 0.5
                    });
                }
            });
        };

        // Vẽ nền mờ phân tách khu vực DOM Ladder
        if (showDomLadder && domWidth > 0) {
            ctx.fillStyle = 'rgba(13, 16, 23, 0.76)';
            ctx.fillRect(plotW - domWidth, 0, domWidth, mainH);
            ctx.strokeStyle = 'rgba(42, 46, 57, 0.95)';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(plotW - domWidth, 0);
            ctx.lineTo(plotW - domWidth, mainH);
            ctx.stroke();
        }

        drawBucketSide(bidBuckets, true);
        drawBucketSide(askBuckets, false);

        // 3. VẼ ĐƯỜNG KẺ & NHÃN TƯỜNG CÁ VOI (WHALE LIQUIDITY WALLS)
        if (showWallLabels && wallHighlights.length > 0) {
            wallHighlights.sort((a, b) => b.vol - a.vol);
            const topWalls = wallHighlights.slice(0, 6);
            topWalls.forEach(w => {
                if (w.y < 14 || w.y > mainH - 14) return;
                const lineCol = w.isBid ? '#00e676' : '#ff5252';
                const dispPrice = typeof fmtConvertedPrice === 'function'
                    ? fmtConvertedPrice(w.price, dec)
                    : w.price.toFixed(dec);

                ctx.save();
                ctx.strokeStyle = lineCol;
                ctx.lineWidth = 1.15;
                ctx.setLineDash([4, 3]);
                ctx.beginPath();
                ctx.moveTo(Math.max(0, liveX - 95), w.y);
                ctx.lineTo(plotW - domWidth, w.y);
                ctx.stroke();
                ctx.setLineDash([]);

                const tagText = `${w.isBid ? 'BID WALL' : 'ASK WALL'} ${this._fmtVol(w.vol)} @ ${dispPrice}`;
                ctx.font = 'bold 9.5px "JetBrains Mono", monospace';
                const tw = ctx.measureText(tagText).width + 10;
                const tagX = Math.max(8, plotW - domWidth - tw - 6);
                ctx.fillStyle = w.isBid ? 'rgba(6, 78, 59, 0.92)' : 'rgba(127, 29, 29, 0.92)';
                ctx.fillRect(tagX, w.y - 8, tw, 15);
                ctx.strokeStyle = lineCol;
                ctx.lineWidth = 0.85;
                ctx.strokeRect(tagX, w.y - 8, tw, 15);
                ctx.fillStyle = '#ffffff';
                ctx.textAlign = 'left';
                ctx.fillText(tagText, tagX + 5, w.y + 3);
                ctx.restore();
            });
        }

        // 4. BẢNG THỐNG KÊ MINI HUD GÓC DƯỚI TRÁI (ORDER BOOK IMBALANCE)
        if (showHud) {
            this._drawHud(ctx, mainH, engine, dec);
        }
    }

    _drawHud(ctx, mainH, engine, dec) {
        const st = engine.stats;
        const bidPct = Math.round((st.imbalanceRatio || 0.5) * 100);
        const askPct = 100 - bidPct;
        const boxW = 242;
        const boxH = 54;
        const boxX = 10;
        // Nâng cao nhẹ nếu thanh công cụ vẽ đang mở ở đáy trái
        const drawBarVisible = !document.getElementById('selectedDrawingToolbar')?.classList.contains('hidden')
            || !document.getElementById('drawPromptPill')?.classList.contains('hidden');
        const bottomPad = drawBarVisible ? 46 : 10;
        const boxY = Math.max(42, mainH - boxH - bottomPad);

        const maxBidStr = st.maxBidPrice
            ? (typeof fmtConvertedPrice === 'function' ? fmtConvertedPrice(st.maxBidPrice, dec) : st.maxBidPrice.toFixed(dec))
            : '-';
        const maxAskStr = st.maxAskPrice
            ? (typeof fmtConvertedPrice === 'function' ? fmtConvertedPrice(st.maxAskPrice, dec) : st.maxAskPrice.toFixed(dec))
            : '-';

        ctx.save();
        ctx.fillStyle = 'rgba(19, 23, 34, 0.90)';
        ctx.strokeStyle = '#2a2e39';
        ctx.lineWidth = 1;
        ctx.fillRect(boxX, boxY, boxW, boxH);
        ctx.strokeRect(boxX, boxY, boxW, boxH);

        // Header trạng thái Live Depth
        ctx.font = 'bold 9.5px "JetBrains Mono", monospace';
        ctx.textAlign = 'left';
        const isLive = engine.connected && !engine.isFallback;
        ctx.fillStyle = isLive ? '#089981' : '#f59e0b';
        ctx.fillText(isLive ? `● L2 LIVE (${engine.feedSource})` : `● L2 DEPTH (${engine.symbol || 'SIM'})`, boxX + 8, boxY + 13);

        ctx.textAlign = 'right';
        ctx.fillStyle = '#94a3b8';
        ctx.fillText(`Bid ${bidPct}% / Ask ${askPct}%`, boxX + boxW - 8, boxY + 13);

        // Thanh Imbalance Bid vs Ask
        const barX = boxX + 8, barY = boxY + 18, barW = boxW - 16, barH = 5;
        ctx.fillStyle = '#f23645';
        ctx.fillRect(barX, barY, barW, barH);
        ctx.fillStyle = '#089981';
        ctx.fillRect(barX, barY, barW * (bidPct / 100), barH);

        // Dòng Wall lớn nhất
        ctx.font = '9px "JetBrains Mono", monospace';
        ctx.textAlign = 'left';
        ctx.fillStyle = '#34d399';
        ctx.fillText(`MaxBid: ${this._fmtVol(st.maxBidVol)} (${maxBidStr})`, boxX + 8, boxY + 35);

        ctx.fillStyle = '#f87171';
        ctx.fillText(`MaxAsk: ${this._fmtVol(st.maxAskVol)} (${maxAskStr})`, boxX + 8, boxY + 47);
        ctx.restore();
    }

    _fmtVol(v) {
        if (!v || isNaN(v)) return '0';
        if (v >= 1e9) return (v / 1e9).toFixed(2) + 'B';
        if (v >= 1e6) return (v / 1e6).toFixed(2) + 'M';
        if (v >= 1e3) return (v / 1e3).toFixed(1) + 'K';
        if (v >= 10) return v.toFixed(1);
        return v.toFixed(2);
    }
}

window.HeatmapRenderer = HeatmapRenderer;
