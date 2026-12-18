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

// Dùng chung hàm hexWithAlpha() đã định nghĩa trong chart_core.js

function drawShape(d) {
    if (d.visible === false) return;
    const isSel = d.id === state.selectedDrawId;
    const showHandles = isSel || Boolean(state.pendingDraw && d.id === state.pendingDraw.id);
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
            if (showHandles) { drawAnchorHandle(x1, y1); drawAnchorHandle(x2, y2); drawAnchorHandle(x1, y2); drawAnchorHandle(x2, y1); }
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
            if (showHandles) { drawAnchorHandle(x1, y1); drawAnchorHandle(x2, y2); }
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
            if (showHandles) { drawAnchorHandle(x1, y1); drawAnchorHandle(x2, y2); drawAnchorHandle(x3, y3); }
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
            if (showHandles) { drawAnchorHandle(x1, y1); drawAnchorHandle(x2, y2); drawAnchorHandle(x3, y3); }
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
            if (showHandles) { drawAnchorHandle(x1, y1); drawAnchorHandle(x2, y2); }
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
            if (showHandles) { drawAnchorHandle(x1, y1); drawAnchorHandle(x2, y2); }
        }
    }
    ctx.restore();
}
