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
    if (state.view.lockRatio && state.view.lockedBaseSpan > 0 && state.view.lockedBaseCW > 0) {
        const lockedSpan = state.view.lockedBaseSpan * (state.view.lockedBaseCW / Math.max(0.35, cw));
        const half = lockedSpan / 2;
        const baseMid = (state.view.lockedMid != null && isFinite(state.view.lockedMid) && state.view.lockedMid > 0) ? state.view.lockedMid : ((hi + lo) / 2);
        const mid = baseMid + (state.view.verticalOffset || 0);
        geom.minP = Math.max(1e-5, mid - half);
        geom.maxP = mid + half;
    } else {
        const mid = (hi + lo) / 2 + (state.view.verticalOffset || 0), half = ((hi - lo) / 2 || 1) * (state.view.verticalZoom || 1);
        geom.minP = Math.max(1e-5, mid - half); geom.maxP = mid + half;
    }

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

    // Vẽ lớp Order Book Heatmap & DOM Ladder dưới lớp nến giá
    if (window.heatmapController) {
        window.heatmapController.renderLayer(ctx, geom);
    }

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

        const activeIdx = (state.view.crossX >= 0 && state.view.crossX <= geom.plotW)
            ? Math.max(0, Math.min(total - 1, xToIdx(state.view.crossX)))
            : (total - 1);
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
    const last = state.candles[total - 1];
    const isUpBar = last.close >= last.open;
    const ly = Math.max(axisTopMargin + 9, Math.min(geom.mainH - 23, Math.round(priceToY(last.close)) + 0.5));
    // Nhãn giá trực tiếp trên trục tọa độ bên phải
    ctx.fillStyle = isUpBar ? '#089981' : '#f23645';
    ctx.fillRect(geom.plotW + 1, ly - 8, geom.axisW - 2, 15);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 10px "JetBrains Mono", monospace';
    ctx.textAlign = 'left';
    ctx.fillText(fmtConvertedPrice(last.close, dec), geom.plotW + 4, ly + 3);

    // Đồng hồ đếm ngược thời gian đóng nến theo từng khung thời gian ngay dưới giá trên trục tọa độ
    const cdText = formatCandleCountdown(last.time, state.timeframe);
    ctx.fillStyle = isUpBar ? '#066c5b' : '#b72330';
    ctx.fillRect(geom.plotW + 1, ly + 7, geom.axisW - 2, 14);
    ctx.fillStyle = '#e5e7eb';
    ctx.font = '600 9.5px "JetBrains Mono", monospace';
    ctx.fillText(cdText, geom.plotW + 4, ly + 17);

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
        if (state.activeTool && sy <= geom.mainH) {
            ctx.strokeStyle = '#2962ff';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.arc(sx, sy, 5.5, 0, Math.PI * 2);
            ctx.stroke();
        }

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
    // Đã lược bỏ hiển thị giá M, C, T, Đ trên biểu đồ theo yêu cầu để giao diện thoáng gọn
}

