const MIN_CW = 0.35, MAX_CW = 65;
let drag = {
    active: false, mode: 'panMain', subId: null,
    sx: 0, sy: 0, sOff: 0, sCW: 9, sVOff: 0, sVZoom: 1, sSpan: 0, sPaneH: 95,
    pinch: 0, pCW: 9, pAnchorIdx: 0, pMidX: 0,
    editDrawId: null, editHandle: null, origDraw: null
};

const DRAW_TYPE_NAMES = {
    trendline: 'Đường xu hướng',
    hline: 'Đường nằm ngang',
    vline: 'Đường thẳng đứng',
    rect: 'Hình chữ nhật',
    text: 'Văn bản ghi chú',
    fib_retracement: 'Fib Thoái lui',
    fib_extension: 'Fib Mở rộng (3 điểm)',
    fib_channel: 'Kênh Fibonacci',
    fib_timezone: 'Múi thời gian Fib (Fib Time Zone)'
};

function detectPane(y) {
    if (y > geom.plotH) return { type: 'time', pane: null };
    for (const sp of geom.subPanes) if (y >= sp.top && y <= sp.top + sp.height) return { type: 'sub', pane: sp };
    return { type: 'main', pane: null };
}

function isSystemAutoScaleActive() {
    return Boolean(state.view.autoScale)
        && !state.view.lockRatio
        && Math.abs(state.view.verticalOffset || 0) < 1e-6
        && Math.abs((state.view.verticalZoom || 1) - 1) < 1e-3;
}

function updateAutoScaleUI() {
    const custom = !isSystemAutoScaleActive() || state.activeIndicators.some(i => !i.overlay && (Math.abs(i.vOffset || 0) > 1e-5 || Math.abs((i.vZoom || 1) - 1) > 1e-3));
    document.getElementById('autoScaleBtn')?.classList.toggle('hidden', !custom);

    const logBtn = document.getElementById('logScaleBtn');
    if (logBtn) {
        logBtn.classList.toggle('bg-tv-active', Boolean(state.logScale));
        logBtn.classList.toggle('text-white', Boolean(state.logScale));
        logBtn.classList.toggle('border-tv-active', Boolean(state.logScale));
        logBtn.classList.toggle('bg-tv-panel/90', !state.logScale);
        logBtn.classList.toggle('text-tv-muted', !state.logScale);
        logBtn.classList.toggle('border-tv-border', !state.logScale);
    }

    const invBadge = document.getElementById('invertScaleBadge');
    if (invBadge) invBadge.classList.toggle('hidden', !state.invertScale);

    const lockBadge = document.getElementById('lockRatioBadge');
    if (lockBadge) lockBadge.classList.toggle('hidden', !state.view.lockRatio);
}

function syncPriceAxisMenuUI() {
    const invCheck = document.getElementById('menuInvertScaleCheck');
    const autoCheck = document.getElementById('menuAutoScaleCheck');
    const lockCheck = document.getElementById('menuLockRatioCheck');

    if (invCheck) {
        invCheck.textContent = state.invertScale ? 'BẬT' : 'TẮT';
        invCheck.className = state.invertScale
            ? 'px-1.5 py-0.5 rounded bg-tv-active text-white font-bold text-[10px]'
            : 'px-1.5 py-0.5 rounded bg-tv-bg text-tv-muted font-mono text-[10px]';
    }
    if (autoCheck) {
        const isAuto = isSystemAutoScaleActive();
        autoCheck.textContent = isAuto ? '✓' : '';
        autoCheck.className = isAuto
            ? 'w-5 h-5 rounded flex items-center justify-center bg-emerald-500/20 text-emerald-400 font-bold text-xs'
            : 'w-5 h-5 rounded flex items-center justify-center text-tv-muted text-xs';
    }
    if (lockCheck) {
        lockCheck.textContent = state.view.lockRatio ? 'KHÓA' : 'TỰ DO';
        lockCheck.className = state.view.lockRatio
            ? 'px-1.5 py-0.5 rounded bg-amber-500/25 border border-amber-500/50 text-amber-300 font-bold text-[10px]'
            : 'px-1.5 py-0.5 rounded bg-tv-bg text-tv-muted font-mono text-[10px]';
    }
}

function openPriceAxisContextMenu(clientX, clientY) {
    const menu = document.getElementById('priceAxisContextMenu');
    if (!menu) return;
    syncPriceAxisMenuUI();
    menu.classList.remove('hidden');
    const menuW = menu.offsetWidth || 256;
    const menuH = menu.offsetHeight || 190;
    const rightOffset = Math.max(8, (geom.axisW || 76) + 8);
    const leftPos = Math.max(8, Math.min(window.innerWidth - menuW - rightOffset, clientX - menuW - 12));
    const topPos = Math.max(50, Math.min(window.innerHeight - menuH - 16, clientY - menuH / 2));
    menu.style.left = `${leftPos}px`;
    menu.style.top = `${topPos}px`;
}

function closePriceAxisContextMenu() {
    document.getElementById('priceAxisContextMenu')?.classList.add('hidden');
}

function toggleInvertScale() {
    state.invertScale = !state.invertScale;
    updateAutoScaleUI();
    syncPriceAxisMenuUI();
    saveWorkspaceState();
    renderChart();
    showToast(state.invertScale ? 'Đã bật lật ngược biểu đồ' : 'Đã tắt lật ngược biểu đồ');
}

function toggleLockRatioScale() {
    if (!state.view.lockRatio) {
        const span = Math.max(1e-6, geom.maxP - geom.minP);
        const mid = (geom.maxP + geom.minP) / 2;
        state.view.lockRatio = true;
        state.view.autoScale = false;
        state.view.lockedBaseSpan = span;
        state.view.lockedBaseCW = Math.max(MIN_CW, state.view.candleWidth || 9);
        state.view.lockedMid = mid;
        state.view.verticalOffset = 0;
        showToast('Đã khóa tỉ lệ co giãn ngang dọc tiêu chuẩn');
    } else {
        state.view.lockRatio = false;
        state.view.lockedBaseSpan = 0;
        state.view.lockedBaseCW = 0;
        state.view.lockedMid = 0;
        showToast('Đã mở khóa co giãn tự do');
    }
    updateAutoScaleUI();
    syncPriceAxisMenuUI();
    saveWorkspaceState();
    renderChart();
}

function resetAllVerticalScales(msg) {
    state.view.autoScale = true;
    state.view.verticalOffset = 0;
    state.view.verticalZoom = 1;
    state.view.lockRatio = false;
    state.view.lockedBaseSpan = 0;
    state.view.lockedBaseCW = 0;
    state.view.lockedMid = 0;
    state.activeIndicators.forEach(i => { i.vOffset = 0; i.vZoom = 1; });
    updateAutoScaleUI();
    syncPriceAxisMenuUI();
    saveWorkspaceState();
    renderChart();
    if (msg) showToast(msg);
}

function clampHorizontalOffset() {
    const n = state.candles.length;
    if (!n) return;
    const minOff = -(geom.plotW / Math.max(MIN_CW, state.view.candleWidth)) + 3;
    const maxOff = n - 3;
    state.view.offset = Math.max(minOff, Math.min(maxOff, state.view.offset));
}

function distToSegment(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1, dy = y2 - y1;
    const lenSq = dx * dx + dy * dy;
    if (lenSq === 0) return Math.hypot(px - x1, py - y1);
    const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / lenSq));
    return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function hitTestDrawings(x, y) {
    if (state.hideAllDrawings) return null;
    const list = state.drawings[state.symbol] || [];
    const TOL = 10;
    if (state.selectedDrawId) {
        const sel = list.find(d => d.id === state.selectedDrawId);
        if (sel) {
            if (sel.t1 !== undefined && sel.p1 !== undefined && sel.type !== 'hline' && sel.type !== 'vline') {
                if (Math.hypot(x - timeToX(sel.t1), y - priceToY(sel.p1)) <= TOL + 2) return { draw: sel, handle: 'p1' };
            }
            if (sel.t2 !== undefined && sel.p2 !== undefined) {
                if (Math.hypot(x - timeToX(sel.t2), y - priceToY(sel.p2)) <= TOL + 2) return { draw: sel, handle: 'p2' };
            }
            if (sel.t3 !== undefined && sel.p3 !== undefined) {
                if (Math.hypot(x - timeToX(sel.t3), y - priceToY(sel.p3)) <= TOL + 2) return { draw: sel, handle: 'p3' };
            }
        }
    }

    for (let i = list.length - 1; i >= 0; i--) {
        const d = list[i];
        if (d.visible === false) continue;
        if (d.type === 'hline') {
            if (Math.abs(y - priceToY(d.p1)) <= TOL) return { draw: d, handle: 'body' };
        } else if (d.type === 'vline') {
            if (Math.abs(x - timeToX(d.t1)) <= TOL) return { draw: d, handle: 'body' };
        } else if (d.type === 'text') {
            const tx = timeToX(d.t1), ty = priceToY(d.p1);
            if (x >= tx - 8 && x <= tx + 110 && y >= ty - 18 && y <= ty + 8) return { draw: d, handle: 'body' };
        } else if (d.t2 !== undefined) {
            const x1 = timeToX(d.t1), y1 = priceToY(d.p1), x2 = timeToX(d.t2), y2 = priceToY(d.p2);
            if (Math.hypot(x - x1, y - y1) <= TOL) return { draw: d, handle: 'p1' };
            if (Math.hypot(x - x2, y - y2) <= TOL) return { draw: d, handle: 'p2' };
            if (d.t3 !== undefined && Math.hypot(x - timeToX(d.t3), y - priceToY(d.p3)) <= TOL) return { draw: d, handle: 'p3' };

            if (d.type === 'rect') {
                const rx = Math.min(x1, x2), ry = Math.min(y1, y2), rw = Math.abs(x2 - x1), rh = Math.abs(y2 - y1);
                if (x >= rx - TOL && x <= rx + rw + TOL && y >= ry - TOL && y <= ry + rh + TOL) return { draw: d, handle: 'body' };
            } else if (d.type === 'fib_retracement') {
                const lx = Math.min(x1, x2), rx = Math.max(x1, x2, Math.min(x1, x2) + 70);
                const diffP = d.p1 - d.p2;
                const hitLvl = FIB_RETRACE_LEVELS.some(it => {
                    const ly = priceToY(d.p2 + diffP * it.lvl);
                    return x >= lx - TOL && x <= rx + TOL && Math.abs(y - ly) <= TOL;
                });
                if (hitLvl || distToSegment(x, y, x1, y1, x2, y2) <= TOL) return { draw: d, handle: 'body' };
            } else if (d.type === 'fib_timezone') {
                const dtUnit = d.t2 - d.t1;
                const levels = (Array.isArray(d.customFibLevels) && d.customFibLevels.length)
                    ? d.customFibLevels.filter(l => l.enabled !== false)
                    : FIB_TIMEZONE_LEVELS;
                const hitTz = levels.some(it => Math.abs(x - timeToX(d.t1 + dtUnit * it.lvl)) <= TOL);
                if (hitTz || distToSegment(x, y, x1, y1, x2, y2) <= TOL) return { draw: d, handle: 'body' };
            } else if (d.type === 'fib_extension' || d.type === 'fib_channel') {
                const x3 = d.t3 !== undefined ? timeToX(d.t3) : x2;
                const y3 = d.p3 !== undefined ? priceToY(d.p3) : y2;
                if (distToSegment(x, y, x1, y1, x2, y2) <= TOL || distToSegment(x, y, x2, y2, x3, y3) <= TOL) return { draw: d, handle: 'body' };
            } else {
                if (distToSegment(x, y, x1, y1, x2, y2) <= TOL) return { draw: d, handle: 'body' };
            }
        }
    }
    return null;
}

function updateSelectedDrawingToolbar() {
    const bar = document.getElementById('selectedDrawingToolbar');
    if (!bar) return;
    const list = state.drawings[state.symbol] || [];
    const sel = list.find(d => d.id === state.selectedDrawId);
    if (!sel || state.hideAllDrawings) {
        bar.classList.add('hidden');
        return;
    }
    document.getElementById('selDrawTypeLabel').textContent = DRAW_TYPE_NAMES[sel.type] || 'Công cụ vẽ';
    const stMap = { solid: 'Nét liền', dashed: 'Nét đứt', dotted: 'Nét chấm' };
    document.getElementById('selDrawStyleCycleBtn').textContent = stMap[sel.lineStyle || 'solid'];
    document.getElementById('selDrawWidthCycleBtn').textContent = `${sel.lineWidth || 1.6}px`;

    const subTotalH = Math.max(0, (geom.plotH || 0) - (geom.mainH || 0));
    bar.style.left = '10px';
    bar.style.bottom = `${(geom.timeH || 24) + subTotalH + 8}px`;
    bar.classList.remove('hidden');
}

function selectDrawing(id) {
    state.selectedDrawId = id;
    updateSelectedDrawingToolbar();
    renderChart();
}

function deleteSelectedDrawing() {
    if (!state.selectedDrawId) return false;
    const list = state.drawings[state.symbol] || [];
    const idx = list.findIndex(d => d.id === state.selectedDrawId);
    if (idx === -1) return false;
    list.splice(idx, 1);
    state.selectedDrawId = null;
    updateSelectedDrawingToolbar();
    persistDrawings();
    renderChart();
    showToast('Đã xóa đối tượng vẽ');
    return true;
}

function onDown(x, y, e = null) {
    for (const sp of geom.subPanes) {
        const r = sp.closeRect;
        if (r && x >= r.x - 2 && x <= r.x + r.w + 2 && y >= r.y - 2 && y <= r.y + r.h + 2) {
            if (typeof removeIndicatorById === 'function') removeIndicatorById(sp.id);
            return;
        }
    }

    drag.active = true; drag.sx = x; drag.sy = y; drag.sOff = state.view.offset; drag.sCW = state.view.candleWidth;

    for (const sp of geom.subPanes) {
        if (Math.abs(y - sp.top) <= 6 && x <= geom.plotW) { drag.mode = 'resizeSub'; drag.subId = sp.id; drag.sPaneH = sp.indObj.paneHeight || sp.height; return; }
    }
    const p = detectPane(y);
    if (p.type === 'time' && x <= geom.plotW) {
        drag.mode = 'timeAxisZoom';
        drag.pAnchorIdx = xToIdx(geom.plotW * 0.5);
        return;
    }
    if (p.type === 'sub') {
        drag.subId = p.pane.id; drag.sVOff = p.pane.indObj.vOffset || 0; drag.sVZoom = p.pane.indObj.vZoom || 1; drag.sSpan = p.pane.maxV - p.pane.minV;
        drag.mode = x > geom.plotW ? 'axisSub' : 'panSub'; return;
    }
    if (x > geom.plotW && p.type === 'main') { drag.mode = 'axisMain'; drag.sVZoom = state.view.verticalZoom; return; }

    if ((state.activeTool === 'ruler' || (e && e.shiftKey && !state.activeTool)) && x <= geom.plotW && y <= geom.mainH) {
        const t = xToTime(x), pr = yToPrice(y);
        state.activeRuler = { t1: t, p1: pr, t2: t, p2: pr };
        drag.mode = 'ruler';
        return;
    }

    if (state.pendingDraw && state.pendingDraw._step === 3 && x <= geom.plotW && y <= geom.mainH) {
        state.pendingDraw.t3 = xToTime(x);
        state.pendingDraw.p3 = yToPrice(y);
        delete state.pendingDraw._step;
        (state.drawings[state.symbol] ||= []).push({ ...state.pendingDraw });
        state.selectedDrawId = state.pendingDraw.id;
        persistDrawings();
        exitDrawTool();
        updateSelectedDrawingToolbar();
        return;
    }

    if (state.activeTool && !['hline', 'vline', 'text'].includes(state.activeTool) && x <= geom.plotW && y <= geom.mainH) {
        const t = xToTime(x), pr = yToPrice(y);
        state.pendingDraw = { id: 'd_' + Date.now(), type: state.activeTool, color: '#2962ff', lineStyle: 'solid', lineWidth: 1.6, t1: t, p1: pr, t2: t, p2: pr };
        drag.mode = 'draw';
        return;
    }

    if (!state.activeTool && x <= geom.plotW && y <= geom.mainH) {
        const hit = hitTestDrawings(x, y);
        if (hit) {
            state.selectedDrawId = hit.draw.id;
            drag.mode = 'editDraw';
            drag.editDrawId = hit.draw.id;
            drag.editHandle = hit.handle;
            drag.origDraw = JSON.parse(JSON.stringify(hit.draw));
            updateSelectedDrawingToolbar();
            renderChart();
            return;
        } else if (state.selectedDrawId) {
            state.selectedDrawId = null;
            updateSelectedDrawingToolbar();
        }
    }

    if (state.activeRuler && state.activeTool !== 'ruler') {
        state.activeRuler = null;
    }

    drag.mode = 'panMain'; drag.sVOff = state.view.verticalOffset; drag.sSpan = geom.maxP - geom.minP;
}

function onMove(x, y, isTouch = false) {
    if (!isTouch) {
        if (typeof touchCrosshair !== 'undefined' && touchCrosshair.crosshairLocked && !state.activeTool) return;
        state.view.crossX = x;
        state.view.crossY = y;
        if (typeof touchCrosshair !== 'undefined' && state.activeTool) {
            touchCrosshair.anchorCrossX = x;
            touchCrosshair.anchorCrossY = y;
        }
    }

    if (!drag.active) {
        if (state.pendingDraw) {
            if (state.pendingDraw._step === 3) {
                state.pendingDraw.t3 = xToTime(x);
                state.pendingDraw.p3 = yToPrice(y);
            } else {
                state.pendingDraw.t2 = xToTime(x);
                state.pendingDraw.p2 = yToPrice(y);
            }
        }
        let overSubClose = geom.subPanes.some(sp => sp.closeRect && x >= sp.closeRect.x - 2 && x <= sp.closeRect.x + sp.closeRect.w + 2 && y >= sp.closeRect.y - 2 && y <= sp.closeRect.y + sp.closeRect.h + 2);
        let overSplit = geom.subPanes.some(sp => Math.abs(y - sp.top) <= 6 && x <= geom.plotW);
        let hitDraw = (!state.activeTool && x <= geom.plotW && y <= geom.mainH) ? hitTestDrawings(x, y) : null;

        if (overSubClose || (hitDraw && hitDraw.handle !== 'body')) canvas.style.cursor = 'pointer';
        else if (hitDraw && hitDraw.handle === 'body') canvas.style.cursor = 'move';
        else if (y > geom.plotH && x <= geom.plotW) canvas.style.cursor = 'ew-resize';
        else if (overSplit || x > geom.plotW) canvas.style.cursor = 'ns-resize';
        else canvas.style.cursor = 'crosshair';
        return renderChart();
    }

    const dx = x - drag.sx, dy = y - drag.sy;
    const invDir = state.invertScale ? -1 : 1;

    if (drag.mode === 'timeAxisZoom') {
        const factor = Math.exp(dx / 130);
        state.view.candleWidth = Math.max(MIN_CW, Math.min(MAX_CW, drag.sCW * factor));
        clampHorizontalOffset();
        renderChart();
    } else if (drag.mode === 'resizeSub') {
        const ind = state.activeIndicators.find(i => i.id === drag.subId);
        if (ind) { ind.paneHeight = Math.max(55, Math.min(260, drag.sPaneH - dy)); renderChart(); }
    } else if (drag.mode === 'axisSub') {
        const ind = state.activeIndicators.find(i => i.id === drag.subId);
        if (ind) { ind.vZoom = Math.max(0.15, Math.min(8, drag.sVZoom * Math.exp(dy / 110))); updateAutoScaleUI(); renderChart(); }
    } else if (drag.mode === 'panSub') {
        state.view.offset = drag.sOff + dx / Math.max(0.5, state.view.candleWidth);
        clampHorizontalOffset();
        const ind = state.activeIndicators.find(i => i.id === drag.subId), sp = geom.subPanes.find(s => s.id === drag.subId);
        if (ind && sp) { ind.vOffset = drag.sVOff + (dy / Math.max(16, sp.height - 20)) * drag.sSpan; updateAutoScaleUI(); }
        renderChart();
    } else if (drag.mode === 'axisMain') {
        if (state.view.lockRatio) {
            // Khi khóa tỉ lệ ngang dọc tiêu chuẩn: kéo thước giá sẽ co giãn đồng thời cả 2 trục theo tỉ lệ cố định
            state.view.candleWidth = Math.max(MIN_CW, Math.min(MAX_CW, drag.sCW * Math.exp(-dy / 140)));
            clampHorizontalOffset();
            updateAutoScaleUI();
            renderChart();
        } else {
            state.view.autoScale = false;
            state.view.verticalZoom = Math.max(0.1, Math.min(10, drag.sVZoom * Math.exp(dy / 140)));
            updateAutoScaleUI();
            renderChart();
        }
    } else if (drag.mode === 'ruler' && state.activeRuler) {
        state.activeRuler.t2 = xToTime(x);
        state.activeRuler.p2 = yToPrice(y);
        renderChart();
    } else if (drag.mode === 'draw' && state.pendingDraw) {
        state.pendingDraw.t2 = xToTime(x);
        state.pendingDraw.p2 = yToPrice(y);
        renderChart();
    } else if (drag.mode === 'editDraw') {
        const d = (state.drawings[state.symbol] || []).find(item => item.id === drag.editDrawId);
        const orig = drag.origDraw;
        if (d && orig) {
            if (drag.editHandle === 'p1') {
                d.t1 = xToTime(x); d.p1 = yToPrice(y);
            } else if (drag.editHandle === 'p2') {
                d.t2 = xToTime(x); d.p2 = yToPrice(y);
            } else if (drag.editHandle === 'p3') {
                d.t3 = xToTime(x); d.p3 = yToPrice(y);
            } else {
                const dt = xToTime(x) - xToTime(drag.sx);
                const dp = yToPrice(y) - yToPrice(drag.sy);
                if (orig.t1 !== undefined) d.t1 = orig.t1 + dt;
                if (orig.p1 !== undefined) d.p1 = orig.p1 + dp;
                if (orig.t2 !== undefined) d.t2 = orig.t2 + dt;
                if (orig.p2 !== undefined) d.p2 = orig.p2 + dp;
                if (orig.t3 !== undefined) d.t3 = orig.t3 + dt;
                if (orig.p3 !== undefined) d.p3 = orig.p3 + dp;
            }
            updateSelectedDrawingToolbar();
            renderChart();
        }
    } else {
        state.view.offset = drag.sOff + dx / Math.max(0.5, state.view.candleWidth);
        clampHorizontalOffset();
        if (Math.abs(dy) > 1) {
            if (!state.view.lockRatio) state.view.autoScale = false;
            state.view.verticalOffset = drag.sVOff + invDir * (dy / Math.max(20, geom.mainH - 26)) * drag.sSpan;
            updateAutoScaleUI();
        }
        updateSelectedDrawingToolbar();
        renderChart();
    }
}

function onUp(x, y) {
    if (!drag.active) return;
    if (drag.mode === 'ruler') {
        drag.active = false;
        if (state.activeTool === 'ruler') {
            state.activeTool = null;
            document.getElementById('drawPromptPill').classList.add('hidden');
            if (typeof renderUIControls === 'function') renderUIControls();
        }
        renderChart();
        return;
    }
    if (drag.mode === 'draw' && state.pendingDraw) {
        if (['fib_extension', 'fib_channel'].includes(state.pendingDraw.type)) {
            state.pendingDraw._step = 3;
            state.pendingDraw.t3 = xToTime(x);
            state.pendingDraw.p3 = yToPrice(y);
            const promptEl = document.getElementById('drawPromptText');
            if (promptEl) promptEl.textContent = 'Click điểm thứ 3 để hoàn tất kênh / mức mở rộng';
            drag.active = false;
            renderChart();
            return;
        }
        (state.drawings[state.symbol] ||= []).push({ ...state.pendingDraw });
        state.selectedDrawId = state.pendingDraw.id;
        persistDrawings(); exitDrawTool(); updateSelectedDrawingToolbar();
    } else if (drag.mode === 'editDraw') {
        persistDrawings();
        updateSelectedDrawingToolbar();
    } else if (Math.hypot(x - drag.sx, y - drag.sy) < 5 && x <= geom.plotW && y <= geom.mainH) {
        if (state.activeTool === 'hline' || state.activeTool === 'vline') {
            const newId = 'd_' + Date.now();
            (state.drawings[state.symbol] ||= []).push({ id: newId, type: state.activeTool, p1: yToPrice(y), t1: xToTime(x), color: '#38bdf8', lineStyle: 'solid', lineWidth: 1.6 });
            state.selectedDrawId = newId;
            persistDrawings(); exitDrawTool(); updateSelectedDrawingToolbar();
        } else if (state.activeTool === 'text') {
            window._txtPt = { t1: xToTime(x), p1: yToPrice(y) };
            const pop = document.getElementById('textAnnotationPopup');
            pop.style.left = Math.min(geom.plotW - 220, Math.max(10, x)) + 'px'; pop.style.top = Math.max(10, y) + 'px';
            pop.classList.remove('hidden'); document.getElementById('textAnnotationInput').focus();
        }
    }
    saveWorkspaceState(); drag.active = false; renderChart();
}

canvas.addEventListener('mousedown', e => {
    if (e.button === 2) return;
    if (window._lastTouchTs && Date.now() - window._lastTouchTs < 700) return;
    if (typeof touchCrosshair !== 'undefined' && touchCrosshair.crosshairLocked && typeof dismissTouchCrosshair === 'function') {
        dismissTouchCrosshair();
    }
    closePriceAxisContextMenu();
    const r = canvas.getBoundingClientRect();
    onDown(e.clientX - r.left, e.clientY - r.top, e);
});
window.addEventListener('mousemove', e => { if (window._lastTouchTs && Date.now() - window._lastTouchTs < 700) return; const r = canvas.getBoundingClientRect(); onMove(e.clientX - r.left, e.clientY - r.top, false); });
window.addEventListener('mouseup', e => { if (!drag.active) return; const r = canvas.getBoundingClientRect(); onUp(e.clientX - r.left, e.clientY - r.top); });

canvas.addEventListener('contextmenu', e => {
    const r = canvas.getBoundingClientRect();
    const x = e.clientX - r.left;
    const y = e.clientY - r.top;
    if (x > geom.plotW && y <= geom.plotH) {
        e.preventDefault();
        openPriceAxisContextMenu(e.clientX, e.clientY);
    }
});

canvas.addEventListener('dblclick', e => {
    const r = canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    const hit = hitTestDrawings(x, y);
    if (hit) {
        state.selectedDrawId = hit.draw.id;
        updateSelectedDrawingToolbar();
        if (typeof openDrawingSettingsModal === 'function') openDrawingSettingsModal(hit.draw.id);
        return;
    }
    if (y > geom.plotH && x <= geom.plotW) {
        state.view.candleWidth = 9; state.view.offset = -6; saveWorkspaceState(); renderChart(); showToast('Đã đặt lại độ giãn ngang mặc định');
    } else if (x > geom.plotW) {
        const p = detectPane(y);
        if (p.type === 'sub' && p.pane) { p.pane.indObj.vOffset = 0; p.pane.indObj.vZoom = 1; updateAutoScaleUI(); saveWorkspaceState(); renderChart(); showToast('Đã căn tự động khung phụ'); }
        else resetAllVerticalScales('Đã bật tầm nhìn Auto theo hệ thống');
    }
});

canvas.addEventListener('wheel', e => {
    e.preventDefault();
    const r = canvas.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top;
    if (e.ctrlKey || e.metaKey) {
        const p = detectPane(my), f = e.deltaY < 0 ? 0.86 : 1.16;
        if (p.type === 'sub' && p.pane) {
            p.pane.indObj.vZoom = Math.max(0.15, Math.min(8, (p.pane.indObj.vZoom || 1) * f));
        } else if (state.view.lockRatio) {
            state.view.candleWidth = Math.max(MIN_CW, Math.min(MAX_CW, state.view.candleWidth / f));
            clampHorizontalOffset();
        } else {
            state.view.autoScale = false;
            state.view.verticalZoom = Math.max(0.1, Math.min(10, state.view.verticalZoom * f));
        }
        updateAutoScaleUI(); saveWorkspaceState(); updateSelectedDrawingToolbar(); return renderChart();
    }
    const bi = xToIdx(mx);
    state.view.candleWidth = Math.max(MIN_CW, Math.min(MAX_CW, state.view.candleWidth * (e.deltaY < 0 ? 1.18 : 0.84)));
    state.view.offset += (idxToX(bi) - mx) / state.view.candleWidth;
    clampHorizontalOffset();
    saveWorkspaceState(); updateSelectedDrawingToolbar(); renderChart();
}, { passive: false });

window.addEventListener('keydown', e => {
    const tag = (e.target && e.target.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    if (e.key === 'Escape') {
        closePriceAxisContextMenu();
        if (state.activeRuler) { state.activeRuler = null; renderChart(); }
        if (state.activeTool || state.pendingDraw) exitDrawTool();
        if (state.selectedDrawId) { state.selectedDrawId = null; updateSelectedDrawingToolbar(); renderChart(); }
        document.getElementById('timeframeDropdownMenu')?.classList.add('hidden');
        return;
    }

    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !e.shiftKey) {
        e.preventDefault();
        if (typeof performUndo === 'function') performUndo();
        return;
    }

    if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey))) {
        e.preventDefault();
        if (typeof performRedo === 'function') performRedo();
        return;
    }

    if ((e.key === 'Delete' || e.key === 'Backspace') && state.selectedDrawId) {
        e.preventDefault();
        deleteSelectedDrawing();
        return;
    }

    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd' && state.selectedDrawId) {
        e.preventDefault();
        const list = state.drawings[state.symbol] || [];
        const sel = list.find(d => d.id === state.selectedDrawId);
        if (sel) {
            const tfSec = TIMEFRAMES[state.timeframe].seconds * 2;
            const stepP = (geom.maxP - geom.minP) * 0.02;
            const copy = JSON.parse(JSON.stringify(sel));
            copy.id = 'd_' + Date.now();
            if (copy.t1 !== undefined) copy.t1 += tfSec;
            if (copy.t2 !== undefined) copy.t2 += tfSec;
            if (copy.t3 !== undefined) copy.t3 += tfSec;
            if (copy.p1 !== undefined) copy.p1 -= stepP;
            if (copy.p2 !== undefined) copy.p2 -= stepP;
            if (copy.p3 !== undefined) copy.p3 -= stepP;
            list.push(copy);
            state.selectedDrawId = copy.id;
            persistDrawings();
            updateSelectedDrawingToolbar();
            renderChart();
            showToast('Đã nhân bản hình vẽ');
        }
        return;
    }

    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key) && state.selectedDrawId) {
        const list = state.drawings[state.symbol] || [];
        const sel = list.find(d => d.id === state.selectedDrawId);
        if (!sel) return;
        e.preventDefault();
        const mult = e.shiftKey ? 5 : 1;
        const dt = TIMEFRAMES[state.timeframe].seconds * mult;
        const dp = ((geom.maxP - geom.minP) * 0.005) * mult;
        const invDir = state.invertScale ? -1 : 1;
        if (e.key === 'ArrowLeft') {
            if (sel.t1 !== undefined) sel.t1 -= dt;
            if (sel.t2 !== undefined) sel.t2 -= dt;
            if (sel.t3 !== undefined) sel.t3 -= dt;
        } else if (e.key === 'ArrowRight') {
            if (sel.t1 !== undefined) sel.t1 += dt;
            if (sel.t2 !== undefined) sel.t2 += dt;
            if (sel.t3 !== undefined) sel.t3 += dt;
        } else if (e.key === 'ArrowUp') {
            if (sel.p1 !== undefined) sel.p1 += invDir * dp;
            if (sel.p2 !== undefined) sel.p2 += invDir * dp;
            if (sel.p3 !== undefined) sel.p3 += invDir * dp;
        } else if (e.key === 'ArrowDown') {
            if (sel.p1 !== undefined) sel.p1 -= invDir * dp;
            if (sel.p2 !== undefined) sel.p2 -= invDir * dp;
            if (sel.p3 !== undefined) sel.p3 -= invDir * dp;
        }
        persistDrawings();
        updateSelectedDrawingToolbar();
        renderChart();
    }
});
