// =========================================================================
// MODULE THAO TÁC CẢM ỨNG & TRỤC TỌA ĐỘ XY CHUẨN TRADINGVIEW + MENU THANG GIÁ
// 1. Khi chọn công cụ vẽ: Trục tọa độ XY hiện ngay trên biểu đồ; vuốt ở điểm bất kỳ
//    trên màn hình thì trục tọa độ di chuyển tương ứng từ vị trí ban đầu (Trackpad).
// 2. Gõ ngón tay (chạm nhả): Bắt đầu lệnh vẽ tại tâm tọa độ -> Di chuyển ngón tay
//    để vẽ theo -> Gõ ngón tay lần nữa để kết thúc lệnh vẽ.
// 3. Khi không chọn công cụ vẽ: Đè giữ (~330ms) hiện trục tọa độ XY; vuốt tương đối
//    kiểu Trackpad; gõ 1 lần để tắt trục tọa độ XY.
// 4. Chạm giữ khu vực thanh hiện giá bên phải: Mở menu Lật ngược / Auto / Khóa tỉ lệ.
// =========================================================================
window._lastTouchTs = 0;

const xToFloatIdx = x => (state.candles.length - 1 - state.view.offset) - (geom.plotW - x) / Math.max(MIN_CW, state.view.candleWidth) + 0.5;

const pinchState = {
    active: false,
    startDist: 0,
    startCW: 9,
    anchorFloatIdx: 0,
    startMidX: 0,
    startMidY: 0,
    startVOff: 0,
    startSpan: 0
};

const touchCrosshair = {
    holdTimer: null,
    axisHoldTimer: null,
    longPressActive: false,
    crosshairLocked: false,
    wasLockedAtStart: false,
    anchorCrossX: -1,
    anchorCrossY: -1,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastY: 0,
    startTime: 0,
    moved: false
};

function clearTouchHoldTimer() {
    if (touchCrosshair.holdTimer) {
        clearTimeout(touchCrosshair.holdTimer);
        touchCrosshair.holdTimer = null;
    }
    if (touchCrosshair.axisHoldTimer) {
        clearTimeout(touchCrosshair.axisHoldTimer);
        touchCrosshair.axisHoldTimer = null;
    }
}

function syncCrosshairDrawPromptUI() {
    const placeBtn = document.getElementById('placeCrosshairPointBtn');
    if (!placeBtn) return;
    const showPlace = Boolean(state.activeTool) && touchCrosshair.crosshairLocked && state.view.crossX >= 0 && state.view.crossY >= 0;
    placeBtn.classList.toggle('hidden', !showPlace);
}

function updatePendingDrawWithCrosshair() {
    if (state.view.crossX < 0 || state.view.crossY < 0) return;
    const cx = Math.max(0, Math.min(geom.plotW, state.view.crossX));
    const cy = Math.max(0, Math.min(geom.mainH, state.view.crossY));
    if (state.pendingDraw) {
        if (state.pendingDraw._step === 3) {
            state.pendingDraw.t3 = xToTime(cx);
            state.pendingDraw.p3 = yToPrice(cy);
        } else {
            state.pendingDraw.t2 = xToTime(cx);
            state.pendingDraw.p2 = yToPrice(cy);
        }
    }
    if (state.activeRuler && state.activeRuler._placing) {
        state.activeRuler.t2 = xToTime(cx);
        state.activeRuler.p2 = yToPrice(cy);
    }
}

function placePointAtCrosshair() {
    if (!state.activeTool || state.view.crossX < 0 || state.view.crossY < 0) return;
    const cx = Math.max(0, Math.min(geom.plotW, state.view.crossX));
    const cy = Math.max(0, Math.min(geom.mainH, state.view.crossY));
    const t = xToTime(cx);
    const pr = yToPrice(cy);
    const promptEl = document.getElementById('drawPromptText');

    if (state.activeTool === 'hline' || state.activeTool === 'vline') {
        const newId = 'd_' + Date.now();
        (state.drawings[state.symbol] ||= []).push({
            id: newId,
            type: state.activeTool,
            p1: pr,
            t1: t,
            color: '#38bdf8',
            lineStyle: 'solid',
            lineWidth: 1.6
        });
        state.selectedDrawId = newId;
        persistDrawings();
        exitDrawTool();
        updateSelectedDrawingToolbar();
        showToast(state.activeTool === 'hline' ? 'Đã đặt đường ngang tại tọa độ' : 'Đã đặt đường dọc tại tọa độ');
        return;
    }

    if (state.activeTool === 'text') {
        window._txtPt = { t1: t, p1: pr };
        const pop = document.getElementById('textAnnotationPopup');
        pop.style.left = Math.min(geom.plotW - 220, Math.max(10, cx)) + 'px';
        pop.style.top = Math.max(10, Math.min(geom.mainH - 50, cy)) + 'px';
        pop.classList.remove('hidden');
        document.getElementById('textAnnotationInput').focus();
        return;
    }

    if (state.activeTool === 'ruler') {
        if (!state.activeRuler || !state.activeRuler._placing) {
            state.activeRuler = { t1: t, p1: pr, t2: t, p2: pr, _placing: true };
            if (promptEl) promptEl.textContent = 'Vuốt ngón tay để đo theo, gõ ngón tay để kết thúc';
            renderChart();
        } else {
            state.activeRuler.t2 = t;
            state.activeRuler.p2 = pr;
            delete state.activeRuler._placing;
            state.activeTool = null;
            document.getElementById('drawPromptPill')?.classList.add('hidden');
            dismissTouchCrosshair();
            if (typeof renderUIControls === 'function') renderUIControls();
            renderChart();
        }
        return;
    }

    if (['fib_extension', 'fib_channel'].includes(state.activeTool)) {
        if (!state.pendingDraw) {
            state.pendingDraw = {
                id: 'd_' + Date.now(), type: state.activeTool, color: '#2962ff',
                lineStyle: 'solid', lineWidth: 1.6, t1: t, p1: pr, t2: t, p2: pr, _step: 2
            };
            if (promptEl) promptEl.textContent = 'Vuốt ngón tay để vẽ theo, gõ ngón tay chốt Điểm 2';
            renderChart();
        } else if (state.pendingDraw._step === 2) {
            state.pendingDraw.t2 = t;
            state.pendingDraw.p2 = pr;
            state.pendingDraw.t3 = t;
            state.pendingDraw.p3 = pr;
            state.pendingDraw._step = 3;
            if (promptEl) promptEl.textContent = 'Vuốt ngón tay mở rộng Điểm 3, gõ ngón tay để kết thúc';
            renderChart();
        } else {
            state.pendingDraw.t3 = t;
            state.pendingDraw.p3 = pr;
            delete state.pendingDraw._step;
            (state.drawings[state.symbol] ||= []).push({ ...state.pendingDraw });
            state.selectedDrawId = state.pendingDraw.id;
            persistDrawings();
            exitDrawTool();
            updateSelectedDrawingToolbar();
        }
        return;
    }

    // Các công cụ 2 điểm: trendline, rect, fib_retracement, fib_timezone
    if (!state.pendingDraw) {
        state.pendingDraw = {
            id: 'd_' + Date.now(), type: state.activeTool, color: '#2962ff',
            lineStyle: 'solid', lineWidth: 1.6, t1: t, p1: pr, t2: t, p2: pr, _step: 2
        };
        if (promptEl) promptEl.textContent = 'Vuốt ngón tay để vẽ theo, gõ ngón tay để kết thúc';
        renderChart();
    } else {
        state.pendingDraw.t2 = t;
        state.pendingDraw.p2 = pr;
        delete state.pendingDraw._step;
        (state.drawings[state.symbol] ||= []).push({ ...state.pendingDraw });
        state.selectedDrawId = state.pendingDraw.id;
        persistDrawings();
        exitDrawTool();
        updateSelectedDrawingToolbar();
    }
}

function dismissTouchCrosshair() {
    clearTouchHoldTimer();
    touchCrosshair.longPressActive = false;
    touchCrosshair.crosshairLocked = false;
    touchCrosshair.wasLockedAtStart = false;
    touchCrosshair.anchorCrossX = -1;
    touchCrosshair.anchorCrossY = -1;
    state.view.crossX = -1;
    state.view.crossY = -1;
    syncCrosshairDrawPromptUI();
}

function activateDrawToolCrosshair() {
    clearTouchHoldTimer();
    touchCrosshair.longPressActive = false;
    touchCrosshair.crosshairLocked = true;
    touchCrosshair.wasLockedAtStart = false;
    touchCrosshair.moved = false;
    drag.active = false;

    const maxX = Math.max(20, geom.plotW || (window.innerWidth - 76));
    const maxY = Math.max(20, geom.mainH || (window.innerHeight - 120));
    const defaultX = Math.round(maxX * 0.5);
    const defaultY = Math.round(maxY * 0.5);

    const cx = (state.view.crossX >= 0 && state.view.crossX <= maxX)
        ? state.view.crossX
        : defaultX;
    const cy = (state.view.crossY >= 0 && state.view.crossY <= maxY)
        ? state.view.crossY
        : defaultY;

    state.view.crossX = cx;
    state.view.crossY = cy;
    touchCrosshair.anchorCrossX = cx;
    touchCrosshair.anchorCrossY = cy;
    syncCrosshairDrawPromptUI();
    renderChart();
}

function activateTouchCrosshairAt(x, y) {
    touchCrosshair.longPressActive = true;
    touchCrosshair.crosshairLocked = true;
    // Hủy mọi thao tác kéo nến / vẽ nhầm khi bật trục tọa độ XY
    if (drag.mode === 'draw') state.pendingDraw = null;
    if (drag.mode === 'ruler') state.activeRuler = null;
    drag.active = false;

    const cx = Math.max(0, Math.min(geom.plotW, x));
    const cy = Math.max(0, Math.min(geom.plotH, y));
    state.view.crossX = cx;
    state.view.crossY = cy;
    touchCrosshair.anchorCrossX = cx;
    touchCrosshair.anchorCrossY = cy;
    // Đặt lại mốc ngón tay tại thời điểm kích hoạt để nếu tiếp tục kéo sẽ dịch chuyển mượt mà
    touchCrosshair.startX = touchCrosshair.lastX;
    touchCrosshair.startY = touchCrosshair.lastY;

    updatePendingDrawWithCrosshair();
    syncCrosshairDrawPromptUI();
    if (navigator.vibrate) {
        try { navigator.vibrate(25); } catch (_) {}
    }
    renderChart();
}

function beginTwoFingerPinch(t0, t1, rect) {
    clearTouchHoldTimer();
    touchCrosshair.longPressActive = false;
    touchCrosshair.wasLockedAtStart = false;
    drag.active = false;
    if (drag.mode === 'draw') state.pendingDraw = null;

    const dx = t0.clientX - t1.clientX;
    const dy = t0.clientY - t1.clientY;
    pinchState.active = true;
    pinchState.startDist = Math.max(28, Math.hypot(dx, dy));
    pinchState.startCW = state.view.candleWidth;
    pinchState.startMidX = ((t0.clientX + t1.clientX) / 2) - rect.left;
    pinchState.startMidY = ((t0.clientY + t1.clientY) / 2) - rect.top;
    pinchState.anchorFloatIdx = xToFloatIdx(pinchState.startMidX);
    pinchState.startVOff = state.view.verticalOffset || 0;
    pinchState.startSpan = geom.maxP - geom.minP;
}

canvas.addEventListener('touchstart', e => {
    window._lastTouchTs = Date.now();
    if (e.cancelable) e.preventDefault();
    if (typeof closePriceAxisContextMenu === 'function') closePriceAxisContextMenu();
    const r = canvas.getBoundingClientRect();

    if (e.touches.length >= 2) {
        beginTwoFingerPinch(e.touches[0], e.touches[1], r);
        return;
    }

    if (e.touches.length === 1 && !pinchState.active) {
        const x = e.touches[0].clientX - r.left;
        const y = e.touches[0].clientY - r.top;

        clearTouchHoldTimer();
        touchCrosshair.longPressActive = false;
        touchCrosshair.wasLockedAtStart = touchCrosshair.crosshairLocked;
        touchCrosshair.startX = x;
        touchCrosshair.startY = y;
        touchCrosshair.lastX = x;
        touchCrosshair.lastY = y;
        touchCrosshair.startTime = Date.now();
        touchCrosshair.moved = false;

        // 1. Khi trục tọa độ XY đang hiện (do chọn công cụ vẽ hoặc đè giữ trước đó):
        //    - Chạm ngón tay ở điểm bất kỳ: trục tọa độ giữ nguyên vị trí hiện tại (không nhảy tới ngón tay)
        //    - Vuốt ngón tay: trục tọa độ di chuyển tương ứng theo độ dời (dx, dy) từ vị trí ban đầu
        //    - Gõ ngón tay (chạm nhả không vuốt):
        //        + Nếu đang chọn công cụ vẽ: bắt đầu vẽ (gõ lần 1) hoặc kết thúc vẽ (gõ lần 2/3)
        //        + Nếu không chọn công cụ vẽ: tắt trục tọa độ XY
        if (touchCrosshair.crosshairLocked) {
            drag.active = false;
            const maxY = state.activeTool ? geom.mainH : geom.plotH;
            const curX = (state.view.crossX >= 0 && state.view.crossX <= geom.plotW)
                ? state.view.crossX
                : Math.max(0, Math.min(geom.plotW, x));
            const curY = (state.view.crossY >= 0 && state.view.crossY <= maxY)
                ? state.view.crossY
                : Math.max(0, Math.min(maxY, y));
            state.view.crossX = curX;
            state.view.crossY = curY;
            touchCrosshair.anchorCrossX = curX;
            touchCrosshair.anchorCrossY = curY;

            // Cho phép đè giữ thanh giá bên phải để mở menu thang giá khi không vẽ
            if (!state.activeTool && x > geom.plotW && y <= geom.plotH) {
                touchCrosshair.axisHoldTimer = setTimeout(() => {
                    if (!touchCrosshair.moved && !pinchState.active) {
                        if (navigator.vibrate) {
                            try { navigator.vibrate(25); } catch (_) {}
                        }
                        if (typeof openPriceAxisContextMenu === 'function') {
                            openPriceAxisContextMenu(e.touches[0].clientX, e.touches[0].clientY);
                        }
                    }
                }, 360);
            }
            syncCrosshairDrawPromptUI();
            renderChart();
            return;
        }

        // 2. Chưa bật trục tọa độ XY & đè giữ vào khu vực thanh hiện giá bên phải -> Mở menu tùy chọn thang giá
        if (x > geom.plotW && y <= geom.plotH) {
            onDown(x, y);
            touchCrosshair.axisHoldTimer = setTimeout(() => {
                if (!touchCrosshair.moved && !pinchState.active) {
                    drag.active = false;
                    if (navigator.vibrate) {
                        try { navigator.vibrate(25); } catch (_) {}
                    }
                    if (typeof openPriceAxisContextMenu === 'function') {
                        openPriceAxisContextMenu(e.touches[0].clientX, e.touches[0].clientY);
                    }
                }
            }, 360);
            return;
        }

        // 3. Chưa bật trục tọa độ XY: chạm thông thường để kéo biểu đồ / chỉnh sửa, hoặc đè giữ ~330ms để bật trục XY
        state.view.crossX = -1;
        state.view.crossY = -1;
        onDown(x, y);

        if (x <= geom.plotW && y <= geom.plotH) {
            touchCrosshair.holdTimer = setTimeout(() => {
                if (!touchCrosshair.moved && !pinchState.active) {
                    activateTouchCrosshairAt(touchCrosshair.startX, touchCrosshair.startY);
                }
            }, 330);
        }
    }
}, { passive: false });

canvas.addEventListener('touchmove', e => {
    window._lastTouchTs = Date.now();
    if (e.cancelable) e.preventDefault();
    const r = canvas.getBoundingClientRect();

    if (e.touches.length >= 2) {
        if (!pinchState.active) {
            beginTwoFingerPinch(e.touches[0], e.touches[1], r);
            return;
        }
        const t0 = e.touches[0], t1 = e.touches[1];
        const curDist = Math.max(20, Math.hypot(t0.clientX - t1.clientX, t0.clientY - t1.clientY));
        const midX = ((t0.clientX + t1.clientX) / 2) - r.left;
        const midY = ((t0.clientY + t1.clientY) / 2) - r.top;

        const rawRatio = curDist / pinchState.startDist;
        const dampedRatio = Math.pow(rawRatio, 0.72);
        const newCW = Math.max(MIN_CW, Math.min(MAX_CW, pinchState.startCW * dampedRatio));
        state.view.candleWidth = newCW;

        const n = state.candles.length;
        if (n > 0) {
            state.view.offset = (n - 1) - pinchState.anchorFloatIdx + 0.5 - (geom.plotW - midX) / newCW;
        }
        clampHorizontalOffset();

        const dyMid = midY - pinchState.startMidY;
        const invDir = state.invertScale ? -1 : 1;
        if (Math.abs(dyMid) > 18) {
            if (!state.view.lockRatio) state.view.autoScale = false;
            state.view.verticalOffset = pinchState.startVOff + invDir * (dyMid / Math.max(20, geom.mainH - 26)) * pinchState.startSpan;
            updateAutoScaleUI();
        }
        renderChart();
        return;
    }

    if (e.touches.length === 1 && !pinchState.active) {
        const x = e.touches[0].clientX - r.left;
        const y = e.touches[0].clientY - r.top;
        touchCrosshair.lastX = x;
        touchCrosshair.lastY = y;
        const dx = x - touchCrosshair.startX;
        const dy = y - touchCrosshair.startY;
        const moveDist = Math.hypot(dx, dy);

        // Ngưỡng phân biệt gõ (tap) và vuốt (swipe): 8px khi trục tọa độ đang bật, 12px khi chờ đè giữ
        const moveThreshold = (touchCrosshair.longPressActive || touchCrosshair.wasLockedAtStart) ? 8 : 12;
        if (moveDist > moveThreshold) {
            touchCrosshair.moved = true;
            clearTouchHoldTimer();
        }

        // Chế độ trục tọa độ XY đang bật:
        // Vuốt ngón tay ở điểm bất kỳ -> trục tọa độ di chuyển tương ứng từ vị trí ban đầu,
        // đồng thời nếu đã bắt đầu lệnh vẽ thì nét vẽ sẽ di chuyển vẽ theo trục tọa độ!
        if (touchCrosshair.longPressActive || touchCrosshair.wasLockedAtStart) {
            const baseX = touchCrosshair.anchorCrossX >= 0 ? touchCrosshair.anchorCrossX : state.view.crossX;
            const baseY = touchCrosshair.anchorCrossY >= 0 ? touchCrosshair.anchorCrossY : state.view.crossY;
            const maxY = state.activeTool ? geom.mainH : geom.plotH;
            state.view.crossX = Math.max(0, Math.min(geom.plotW, baseX + dx));
            state.view.crossY = Math.max(0, Math.min(maxY, baseY + dy));
            updatePendingDrawWithCrosshair();
            syncCrosshairDrawPromptUI();
            renderChart();
            return;
        }

        // Khi chỉnh sửa điểm neo đối tượng vẽ bằng ngón tay, hiển thị kèm đường gióng tọa độ
        if (drag.active && (drag.mode === 'draw' || drag.mode === 'ruler' || (drag.mode === 'editDraw' && drag.editHandle !== 'body'))) {
            state.view.crossX = Math.max(0, Math.min(geom.plotW, x));
            state.view.crossY = Math.max(0, Math.min(geom.plotH, y));
        }

        onMove(x, y, true);
    }
}, { passive: false });

canvas.addEventListener('touchend', e => {
    window._lastTouchTs = Date.now();
    const r = canvas.getBoundingClientRect();
    clearTouchHoldTimer();

    if (pinchState.active) {
        if (e.touches.length === 1) {
            pinchState.active = false;
            touchCrosshair.wasLockedAtStart = false;
            const rem = e.touches[0];
            drag.active = true;
            drag.mode = 'panMain';
            drag.sx = rem.clientX - r.left;
            drag.sy = rem.clientY - r.top;
            drag.sOff = state.view.offset;
            drag.sVOff = state.view.verticalOffset || 0;
            drag.sSpan = geom.maxP - geom.minP;
        } else if (e.touches.length === 0) {
            pinchState.active = false;
            touchCrosshair.wasLockedAtStart = false;
            drag.active = false;
            saveWorkspaceState();
        }
        return;
    }

    if (e.touches.length === 0) {
        const endX = e.changedTouches[0] ? (e.changedTouches[0].clientX - r.left) : touchCrosshair.lastX;
        const endY = e.changedTouches[0] ? (e.changedTouches[0].clientY - r.top) : touchCrosshair.lastY;
        const elapsed = Date.now() - touchCrosshair.startTime;

        // 1. Vừa hoàn thành đè giữ để bật trục tọa độ: buông ngón tay ra trục tọa độ VẪN CÒN NGUYÊN
        if (touchCrosshair.longPressActive) {
            touchCrosshair.longPressActive = false;
            touchCrosshair.crosshairLocked = true;
            touchCrosshair.wasLockedAtStart = false;
            touchCrosshair.anchorCrossX = state.view.crossX;
            touchCrosshair.anchorCrossY = state.view.crossY;
            drag.active = false;
            syncCrosshairDrawPromptUI();
            renderChart();
            return;
        }

        // 2. Trục tọa độ đã bật từ trước (do chọn công cụ vẽ hoặc đè giữ):
        // - Nếu gõ ngón tay (chạm nhả không vuốt, thời gian ngắn < 650ms):
        //     + Khi đang chọn công cụ vẽ: bắt đầu lệnh vẽ (gõ 1) hoặc kết thúc lệnh vẽ (gõ 2/3)
        //     + Khi không chọn công cụ vẽ: tắt trục tọa độ XY
        // - Nếu đã vuốt di chuyển trục tọa độ sang điểm mới: giữ nguyên tọa độ mới để tiếp tục căn chỉnh hoặc gõ
        if (touchCrosshair.wasLockedAtStart) {
            touchCrosshair.wasLockedAtStart = false;
            if (!touchCrosshair.moved && elapsed < 650) {
                if (state.activeTool) {
                    drag.active = false;
                    placePointAtCrosshair();
                    renderChart();
                } else {
                    dismissTouchCrosshair();
                    drag.active = false;
                    renderChart();
                }
            } else {
                touchCrosshair.crosshairLocked = true;
                touchCrosshair.anchorCrossX = state.view.crossX;
                touchCrosshair.anchorCrossY = state.view.crossY;
                drag.active = false;
                syncCrosshairDrawPromptUI();
                renderChart();
            }
            return;
        }

        const isQuickTap = !touchCrosshair.moved && elapsed < 350 && !state.activeTool && endX <= geom.plotW && endY <= geom.mainH;
        onUp(endX, endY);
        if (isQuickTap) {
            const hit = hitTestDrawings(endX, endY);
            const nowTap = Date.now();
            if (hit && window._lastDrawTapId === hit.draw.id && (nowTap - (window._lastDrawTapTs || 0)) < 380) {
                window._lastDrawTapId = null;
                if (typeof openDrawingSettingsModal === 'function') {
                    openDrawingSettingsModal(hit.draw.id);
                }
            } else {
                window._lastDrawTapId = hit ? hit.draw.id : null;
                window._lastDrawTapTs = nowTap;
            }
        }
        if (!touchCrosshair.crosshairLocked) {
            state.view.crossX = -1;
            state.view.crossY = -1;
            renderChart();
        }
    }
});

canvas.addEventListener('touchcancel', () => {
    window._lastTouchTs = Date.now();
    clearTouchHoldTimer();
    touchCrosshair.longPressActive = false;
    touchCrosshair.wasLockedAtStart = false;
    if (touchCrosshair.crosshairLocked) {
        touchCrosshair.anchorCrossX = state.view.crossX;
        touchCrosshair.anchorCrossY = state.view.crossY;
    }
    pinchState.active = false;
    drag.active = false;
});

// Hỗ trợ đè giữ cả trên ô chọn tiền tệ góc trên thanh hiện giá để mở menu thang giá
(() => {
    const curBox = document.getElementById('currencyAxisControl');
    if (!curBox) return;
    let curHoldTimer = null;
    curBox.addEventListener('touchstart', e => {
        if (e.touches.length !== 1) return;
        const t = e.touches[0];
        curHoldTimer = setTimeout(() => {
            if (navigator.vibrate) {
                try { navigator.vibrate(25); } catch (_) {}
            }
            if (typeof openPriceAxisContextMenu === 'function') {
                openPriceAxisContextMenu(t.clientX, t.clientY);
            }
        }, 380);
    }, { passive: true });
    ['touchend', 'touchmove', 'touchcancel'].forEach(evName => {
        curBox.addEventListener(evName, () => {
            if (curHoldTimer) {
                clearTimeout(curHoldTimer);
                curHoldTimer = null;
            }
        }, { passive: true });
    });
    curBox.addEventListener('contextmenu', e => {
        e.preventDefault();
        if (typeof openPriceAxisContextMenu === 'function') {
            openPriceAxisContextMenu(e.clientX, e.clientY);
        }
    });
})();
