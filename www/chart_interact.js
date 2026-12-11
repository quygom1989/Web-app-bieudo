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

function updateAutoScaleUI() {
    const custom = !state.view.autoScale || Math.abs(state.view.verticalOffset) > 1e-6 || Math.abs(state.view.verticalZoom - 1) > 1e-3 || state.activeIndicators.some(i => !i.overlay && (Math.abs(i.vOffset || 0) > 1e-5 || Math.abs((i.vZoom || 1) - 1) > 1e-3));
    document.getElementById('autoScaleBtn').classList.toggle('hidden', !custom);
}

function resetAllVerticalScales(msg) {
    state.view.autoScale = true; state.view.verticalOffset = 0; state.view.verticalZoom = 1;
    state.activeIndicators.forEach(i => { i.vOffset = 0; i.vZoom = 1; });
    updateAutoScaleUI(); saveWorkspaceState(); renderChart();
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
    const TOL = 8;
    // Ưu tiên kiểm tra nút neo (anchor) của hình đang chọn trước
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

    const rect = canvas.getBoundingClientRect();
    let anchorX = rect.left + geom.plotW * 0.5 - 150;
    let anchorY = rect.top + 48;
    if (sel.t1 !== undefined && sel.p1 !== undefined) {
        const sx = rect.left + (sel.type === 'hline' ? geom.plotW * 0.45 : timeToX(sel.t1));
        const sy = rect.top + (sel.type === 'vline' ? 56 : priceToY(sel.p1)) - 44;
        anchorX = Math.max(rect.left + 8, Math.min(rect.left + geom.plotW - 330, sx - 120));
        anchorY = Math.max(rect.top + 44, Math.min(rect.top + geom.mainH - 42, sy));
    }
    bar.style.left = `${Math.round(anchorX)}px`;
    bar.style.top = `${Math.round(anchorY)}px`;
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
    // Kiểm tra bấm nút [✕] xóa chỉ báo ngay trên tiêu đề khung phụ dưới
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

    // 4. CÔNG CỤ THƯỚC ĐO (Ruler) hoặc giữ Shift + kéo chuột trên biểu đồ chính
    if ((state.activeTool === 'ruler' || (e && e.shiftKey && !state.activeTool)) && x <= geom.plotW && y <= geom.mainH) {
        const t = xToTime(x), pr = yToPrice(y);
        state.activeRuler = { t1: t, p1: pr, t2: t, p2: pr };
        drag.mode = 'ruler';
        return;
    }

    // Nếu đang ở bước chọn điểm thứ 3 cho Fib Mở rộng / Kênh Fib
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

    // Nếu đang chọn công cụ vẽ mới
    if (state.activeTool && !['hline', 'vline', 'text'].includes(state.activeTool) && x <= geom.plotW && y <= geom.mainH) {
        const t = xToTime(x), pr = yToPrice(y);
        state.pendingDraw = { id: 'd_' + Date.now(), type: state.activeTool, color: '#2962ff', lineStyle: 'solid', lineWidth: 1.6, t1: t, p1: pr, t2: t, p2: pr };
        drag.mode = 'draw';
        return;
    }

    // 2. KIỂM TRA CHỌN & KÉO CHỈNH SỬA CÔNG CỤ ĐÃ VẼ BẰNG CHUỘT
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

    // Xóa thước đo cũ khi click chuột bình thường
    if (state.activeRuler && state.activeTool !== 'ruler') {
        state.activeRuler = null;
    }

    drag.mode = 'panMain'; drag.sVOff = state.view.verticalOffset; drag.sSpan = geom.maxP - geom.minP;
}

function onMove(x, y) {
    state.view.crossX = x; state.view.crossY = y;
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
        state.view.autoScale = false;
        state.view.verticalZoom = Math.max(0.1, Math.min(10, drag.sVZoom * Math.exp(dy / 140)));
        updateAutoScaleUI(); renderChart();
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
                // Di chuyển tịnh tiến toàn bộ hình vẽ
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
        if (Math.abs(dy) > 1) { state.view.autoScale = false; state.view.verticalOffset = drag.sVOff + (dy / Math.max(20, geom.mainH - 26)) * drag.sSpan; updateAutoScaleUI(); }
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
            // Chuyển sang bước đặt điểm thứ 3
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

canvas.addEventListener('mousedown', e => { const r = canvas.getBoundingClientRect(); onDown(e.clientX - r.left, e.clientY - r.top, e); });
window.addEventListener('mousemove', e => { const r = canvas.getBoundingClientRect(); onMove(e.clientX - r.left, e.clientY - r.top); });
window.addEventListener('mouseup', e => { if (!drag.active) return; const r = canvas.getBoundingClientRect(); onUp(e.clientX - r.left, e.clientY - r.top); });

canvas.addEventListener('dblclick', e => {
    const r = canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
    // Nhấp đúp vào bất kỳ công cụ vẽ nào để mở bảng Thiết lập thủ công (giống TradingView)
    const hit = hitTestDrawings(x, y);
    if (hit) {
        state.selectedDrawId = hit.draw.id;
        updateSelectedDrawingToolbar();
        if (typeof openDrawingSettingsModal === 'function') {
            openDrawingSettingsModal(hit.draw.id);
        }
        return;
    }
    if (y > geom.plotH && x <= geom.plotW) {
        state.view.candleWidth = 9; state.view.offset = -6; saveWorkspaceState(); renderChart(); showToast('Đã đặt lại độ giãn ngang mặc định');
    } else if (x > geom.plotW) {
        const p = detectPane(y);
        if (p.type === 'sub' && p.pane) { p.pane.indObj.vOffset = 0; p.pane.indObj.vZoom = 1; updateAutoScaleUI(); saveWorkspaceState(); renderChart(); showToast('Đã căn tự động khung phụ'); }
        else resetAllVerticalScales('Đã bật Auto Scale trục giá');
    }
});

canvas.addEventListener('wheel', e => {
    e.preventDefault();
    const r = canvas.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top;
    if (e.ctrlKey || e.metaKey) {
        const p = detectPane(my), f = e.deltaY < 0 ? 0.86 : 1.16;
        if (p.type === 'sub' && p.pane) p.pane.indObj.vZoom = Math.max(0.15, Math.min(8, (p.pane.indObj.vZoom || 1) * f));
        else { state.view.autoScale = false; state.view.verticalZoom = Math.max(0.1, Math.min(10, state.view.verticalZoom * f)); }
        updateAutoScaleUI(); saveWorkspaceState(); updateSelectedDrawingToolbar(); return renderChart();
    }
    const bi = xToIdx(mx);
    state.view.candleWidth = Math.max(MIN_CW, Math.min(MAX_CW, state.view.candleWidth * (e.deltaY < 0 ? 1.18 : 0.84)));
    state.view.offset += (idxToX(bi) - mx) / state.view.candleWidth;
    clampHorizontalOffset();
    saveWorkspaceState(); updateSelectedDrawingToolbar(); renderChart();
}, { passive: false });

// Phím tắt TradingView cho công cụ vẽ (Delete/Backspace xóa, Mũi tên di chuyển, Ctrl+D nhân bản, Esc thoát)
window.addEventListener('keydown', e => {
    const tag = (e.target && e.target.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

    if (e.key === 'Escape') {
        if (state.activeRuler) { state.activeRuler = null; renderChart(); }
        if (state.activeTool || state.pendingDraw) exitDrawTool();
        if (state.selectedDrawId) { state.selectedDrawId = null; updateSelectedDrawingToolbar(); renderChart(); }
        document.getElementById('timeframeDropdownMenu')?.classList.add('hidden');
        document.getElementById('toolSubmenuPopup')?.classList.add('hidden');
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
        if (e.key === 'ArrowLeft') {
            if (sel.t1 !== undefined) sel.t1 -= dt;
            if (sel.t2 !== undefined) sel.t2 -= dt;
            if (sel.t3 !== undefined) sel.t3 -= dt;
        } else if (e.key === 'ArrowRight') {
            if (sel.t1 !== undefined) sel.t1 += dt;
            if (sel.t2 !== undefined) sel.t2 += dt;
            if (sel.t3 !== undefined) sel.t3 += dt;
        } else if (e.key === 'ArrowUp') {
            if (sel.p1 !== undefined) sel.p1 += dp;
            if (sel.p2 !== undefined) sel.p2 += dp;
            if (sel.p3 !== undefined) sel.p3 += dp;
        } else if (e.key === 'ArrowDown') {
            if (sel.p1 !== undefined) sel.p1 -= dp;
            if (sel.p2 !== undefined) sel.p2 -= dp;
            if (sel.p3 !== undefined) sel.p3 -= dp;
        }
        persistDrawings();
        updateSelectedDrawingToolbar();
        renderChart();
    }
});

// Touch 1 ngón + Pinch 2 ngón
canvas.addEventListener('touchstart', e => {
    const r = canvas.getBoundingClientRect();
    if (e.touches.length === 2) {
        drag.active = false;
        drag.pinch = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
        drag.pCW = state.view.candleWidth;
        drag.pMidX = ((e.touches[0].clientX + e.touches[1].clientX) / 2) - r.left;
        drag.pAnchorIdx = xToIdx(drag.pMidX);
    } else if (e.touches.length === 1) {
        onDown(e.touches[0].clientX - r.left, e.touches[0].clientY - r.top);
    }
}, { passive: true });
canvas.addEventListener('touchmove', e => {
    const r = canvas.getBoundingClientRect();
    if (e.touches.length === 2 && drag.pinch > 0) {
        const d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
        const midX = ((e.touches[0].clientX + e.touches[1].clientX) / 2) - r.left;
        state.view.candleWidth = Math.max(MIN_CW, Math.min(MAX_CW, drag.pCW * (d / drag.pinch)));
        state.view.offset += (idxToX(drag.pAnchorIdx) - midX) / state.view.candleWidth;
        clampHorizontalOffset();
        renderChart();
    } else if (e.touches.length === 1) {
        onMove(e.touches[0].clientX - r.left, e.touches[0].clientY - r.top);
    }
}, { passive: true });
canvas.addEventListener('touchend', e => {
    if (e.changedTouches.length === 1 && drag.pinch === 0) {
        const r = canvas.getBoundingClientRect();
        onUp(e.changedTouches[0].clientX - r.left, e.changedTouches[0].clientY - r.top);
    }
    if (e.touches.length === 0) { drag.pinch = 0; saveWorkspaceState(); }
});
