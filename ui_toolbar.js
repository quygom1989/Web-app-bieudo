// Module Thanh công cụ Vẽ (Hiển thị đầy đủ Fibo, trượt ngang dưới đáy trên điện thoại), Khung thời gian & Tỷ giá
function renderTimeframeDropdownList() {
    const listEl = document.getElementById('timeframeDropdownList');
    if (!listEl) return;
    const favs = state.favoriteTimeframes || ['5m', '15m', '1h', '4h', '1d'];
    listEl.innerHTML = Object.entries(TIMEFRAMES).map(([k, v]) => {
        const isCur = k === state.timeframe;
        const isFav = favs.includes(k);
        return `<div class="flex items-center justify-between px-3 py-1.5 hover:bg-tv-hover ${isCur ? 'bg-tv-active/15 text-tv-active font-bold' : 'text-tv-text'}">
            <button data-pick-tf="${k}" class="flex-1 text-left">${v.label}</button>
            <button data-star-tf="${k}" title="${isFav ? 'Bỏ ghim khỏi thanh trên' : 'Ghim lên thanh trên'}" class="p-0.5 ${isFav ? 'text-amber-400' : 'text-tv-muted hover:text-white'}">
                ${isFav ? '★' : '☆'}
            </button>
        </div>`;
    }).join('');

    listEl.querySelectorAll('button[data-pick-tf]').forEach(btn => {
        btn.onclick = () => {
            document.getElementById('timeframeDropdownMenu').classList.add('hidden');
            loadChartData(state.symbol, btn.dataset.pickTf);
        };
    });
    listEl.querySelectorAll('button[data-star-tf]').forEach(btn => {
        btn.onclick = (e) => {
            e.stopPropagation();
            const tfKey = btn.dataset.starTf;
            const curFavs = [...(state.favoriteTimeframes || ['5m', '15m', '1h', '4h', '1d'])];
            const idx = curFavs.indexOf(tfKey);
            if (idx !== -1) {
                if (curFavs.length > 1) curFavs.splice(idx, 1);
            } else {
                curFavs.push(tfKey);
            }
            const order = Object.keys(TIMEFRAMES);
            state.favoriteTimeframes = curFavs.sort((a, b) => order.indexOf(a) - order.indexOf(b));
            saveWorkspaceState();
            renderUIControls();
            renderTimeframeDropdownList();
        };
    });
}

function renderUIControls() {
    const tfBox = document.getElementById('timeframeGroup');
    if (tfBox) {
        const favs = state.favoriteTimeframes || ['5m', '15m', '1h', '4h', '1d'];
        const order = Object.keys(TIMEFRAMES);
        const visibleTfs = Array.from(new Set([...favs, state.timeframe])).sort((a, b) => order.indexOf(a) - order.indexOf(b));
        tfBox.innerHTML = visibleTfs.map(k => {
            const v = TIMEFRAMES[k];
            if (!v) return '';
            return `<button data-tf="${k}" class="tf-btn px-2 py-1 rounded text-xs ${k === state.timeframe ? 'font-bold bg-tv-active/20 text-tv-active' : 'text-tv-muted hover:text-white'}">${v.label}</button>`;
        }).join('');
        tfBox.querySelectorAll('.tf-btn').forEach(b => b.onclick = () => loadChartData(state.symbol, b.dataset.tf));
    }

    // Toàn bộ công cụ vẽ & đầy đủ 4 công cụ Fibonacci luôn hiển thị trực tiếp (không ẩn)
    const tools = [
        { ico: 'crosshair',     tool: '',                label: 'Con trỏ',  title: 'Con trỏ chữ thập (Crosshair)' },
        { ico: 'slash',         tool: 'trendline',       label: 'Chéo',     title: 'Đường xu hướng (Trend Line)' },
        { ico: 'minus',         tool: 'hline',           label: 'Ngang',    title: 'Đường nằm ngang (Horizontal Line)' },
        { ico: 'more-vertical', tool: 'vline',           label: 'Dọc',      title: 'Đường thẳng đứng (Vertical Line)' },
        { ico: 'align-justify', tool: 'fib_retracement', label: 'Fib TL',   title: 'Fibonacci Thoái lui (Fib Retracement)' },
        { ico: 'git-fork',      tool: 'fib_extension',   label: 'Fib MR',   title: 'Fibonacci Mở rộng 3 điểm (Fib Extension)' },
        { ico: 'sliders',       tool: 'fib_channel',     label: 'Fib Kênh', title: 'Kênh Fibonacci (Fib Channel)' },
        { ico: 'columns-3',     tool: 'fib_timezone',    label: 'Fib TG',   title: 'Múi thời gian Fibonacci (Fib Time Zone)' },
        { ico: 'square',        tool: 'rect',            label: 'Khung',    title: 'Hình chữ nhật (Rectangle)' },
        { ico: 'type',          tool: 'text',            label: 'Chữ',      title: 'Văn bản ghi chú (Text)' },
        { ico: 'ruler',         tool: 'ruler',           label: 'Thước',    title: 'Thước đo khoảng cách giá & %' },
        { ico: 'trash-2',       tool: 'clear',           label: 'Xóa vẽ',   title: 'Xóa toàn bộ hình vẽ trên mã này' }
    ];

    const tb = document.getElementById('drawingToolbar');
    if (tb) {
        tb.innerHTML = tools.map(item => {
            const active = item.tool ? (state.activeTool === item.tool) : (!state.activeTool);
            return `<button data-tool="${item.tool}" title="${item.title}" class="min-w-[44px] md:min-w-0 md:w-9 h-9 px-1.5 md:px-0 rounded-lg flex flex-col items-center justify-center shrink-0 transition-colors ${active ? 'bg-tv-active/20 text-tv-active font-bold border border-tv-active/40' : 'text-tv-muted hover:bg-tv-hover hover:text-white'}">
                <i data-lucide="${item.ico}" class="w-3.5 h-3.5 shrink-0"></i>
                <span class="text-[8.5px] font-semibold leading-none mt-0.5 whitespace-nowrap">${item.label}</span>
            </button>`;
        }).join('');

        tb.querySelectorAll('button[data-tool]').forEach(b => b.onclick = () => {
            const t = b.dataset.tool;
            if (t === 'clear') {
                state.drawings[state.symbol] = [];
                state.selectedDrawId = null;
                if (typeof updateSelectedDrawingToolbar === 'function') updateSelectedDrawingToolbar();
                persistDrawings();
                return renderChart();
            }
            state.activeTool = (!t || state.activeTool === t) ? null : t;
            state.pendingDraw = null;
            if (state.activeRuler && state.activeRuler._placing) state.activeRuler = null;
            const promptPill = document.getElementById('drawPromptPill');
            const promptTxt = document.getElementById('drawPromptText');
            if (promptPill) promptPill.classList.toggle('hidden', !state.activeTool);
            if (state.activeTool && promptTxt) {
                const pMap = {
                    hline: 'Vuốt chỉnh tọa độ, gõ ngón tay để đặt đường ngang',
                    vline: 'Vuốt chỉnh tọa độ, gõ ngón tay để đặt đường dọc',
                    text: 'Vuốt chỉnh tọa độ, gõ ngón tay để đặt ghi chú',
                    ruler: 'Vuốt chỉnh tọa độ, gõ ngón tay để bắt đầu đo',
                    fib_retracement: 'Vuốt chỉnh tọa độ, gõ ngón tay để bắt đầu vẽ Fib TL',
                    fib_extension: 'Vuốt chỉnh tọa độ, gõ ngón tay để đặt Điểm 1 Fib MR',
                    fib_channel: 'Vuốt chỉnh tọa độ, gõ ngón tay để đặt Điểm 1 Kênh Fib',
                    fib_timezone: 'Vuốt chỉnh tọa độ, gõ ngón tay để bắt đầu Fib TG'
                };
                promptTxt.textContent = pMap[state.activeTool] || 'Vuốt chỉnh tọa độ, gõ ngón tay để bắt đầu vẽ';
            }
            if (state.activeTool) {
                if (typeof activateDrawToolCrosshair === 'function') activateDrawToolCrosshair();
                else if (typeof syncCrosshairDrawPromptUI === 'function') syncCrosshairDrawPromptUI();
            } else {
                if (typeof dismissTouchCrosshair === 'function') dismissTouchCrosshair();
                else if (typeof syncCrosshairDrawPromptUI === 'function') syncCrosshairDrawPromptUI();
                renderChart();
            }
            renderUIControls();
        });
    }

    window.lucide && lucide.createIcons();
}

function exitDrawTool() {
    state.activeTool = null;
    state.pendingDraw = null;
    document.getElementById('drawPromptPill')?.classList.add('hidden');
    document.getElementById('textAnnotationPopup')?.classList.add('hidden');
    if (typeof dismissTouchCrosshair === 'function') dismissTouchCrosshair();
    else if (typeof syncCrosshairDrawPromptUI === 'function') syncCrosshairDrawPromptUI();
    renderUIControls();
    renderChart();
}

function renderSymbolSearchModalList(query = '') {
    const res = document.getElementById('symbolSearchResults');
    if (!res) return;
    const q = query.trim().toLowerCase();
    const entries = Object.entries(ASSETS).filter(([k, a]) =>
        !q || k.toLowerCase().includes(q) || a.ticker.toLowerCase().includes(q) || a.name.toLowerCase().includes(q) || (a.category || '').toLowerCase().includes(q)
    );
    if (!entries.length) {
        res.innerHTML = `<div class="p-4 text-center text-xs text-tv-muted">Không tìm thấy mã phù hợp.</div>`;
        return;
    }
    res.innerHTML = entries.map(([k, a]) => {
        const inWl = (state.watchlist || []).includes(k);
        return `<div class="flex items-center justify-between px-3 py-2 hover:bg-tv-hover rounded-lg text-xs gap-2">
            <button data-open-sym="${k}" class="flex-1 flex items-center justify-between text-left min-w-0">
                <div class="flex items-center space-x-2 min-w-0">
                    <span class="w-5 h-5 rounded-full bg-tv-bg border border-tv-border text-[10px] font-bold flex items-center justify-center shrink-0" style="color:${a.color}">${a.badge}</span>
                    <div class="min-w-0">
                        <div class="font-bold text-white truncate">${a.ticker} <span class="text-[10px] font-normal text-tv-muted">· ${k}</span></div>
                        <div class="text-[10px] text-tv-muted truncate">${a.name}</div>
                    </div>
                </div>
                <span class="text-[10px] px-1.5 py-0.5 rounded bg-tv-bg text-tv-muted font-mono shrink-0 ml-2">${a.category || ''}</span>
            </button>
            <button data-star-sym="${k}" title="${inWl ? 'Bỏ khỏi danh sách theo dõi' : 'Thêm vào danh sách theo dõi'}" class="px-2 py-1 rounded-lg border text-[11px] font-semibold shrink-0 ${inWl ? 'bg-amber-500/20 border-amber-500/50 text-amber-300' : 'bg-tv-bg border-tv-border text-tv-muted hover:text-white'}">
                ${inWl ? '★ Đã theo dõi' : '☆ Theo dõi'}
            </button>
        </div>`;
    }).join('');

    res.querySelectorAll('button[data-open-sym]').forEach(b => {
        b.onclick = () => {
            document.getElementById('symbolModal').classList.add('hidden');
            loadChartData(b.dataset.openSym, state.timeframe);
            if (typeof renderWatchlist === 'function') renderWatchlist();
        };
    });
    res.querySelectorAll('button[data-star-sym]').forEach(b => {
        b.onclick = (e) => {
            e.stopPropagation();
            if (typeof toggleWatchlistSymbol === 'function') toggleWatchlistSymbol(b.dataset.starSym);
            renderSymbolSearchModalList(document.getElementById('symbolSearchInput')?.value || '');
        };
    });
}

function openSymbolModal(focusSearch = true) {
    const inp = document.getElementById('symbolSearchInput');
    if (inp) inp.value = '';
    renderSymbolSearchModalList('');
    document.getElementById('symbolModal')?.classList.remove('hidden');
    if (focusSearch && inp) setTimeout(() => inp.focus(), 30);
}

function syncCurrencyControlUI() {
    const sel = document.getElementById('currencySelect');
    const rateBtn = document.getElementById('editCurrencyRateBtn');
    if (!sel) return;
    const code = (state.displayCurrency && CURRENCIES[state.displayCurrency]) ? state.displayCurrency : 'USD';
    sel.value = code;
    const cur = getActiveCurrency();
    if (rateBtn) {
        if (code === 'USD') {
            rateBtn.classList.add('hidden');
        } else {
            rateBtn.classList.remove('hidden');
            const fmtR = cur.rate >= 100 ? Math.round(cur.rate).toLocaleString('en-US') : cur.rate.toFixed(2);
            rateBtn.textContent = `1$=${fmtR}`;
        }
    }
    const lastBar = state.candles[state.candles.length - 1];
    const dec = ASSETS[state.symbol]?.decimals ?? 2;
    if (lastBar) {
        const hdrP = document.getElementById('headerPrice');
        if (hdrP) hdrP.textContent = fmtConvertedPrice(lastBar.close, dec);
    }
}

function syncSeriesButtonUI() {
    const lbl = document.getElementById('seriesLabel');
    const ico = document.getElementById('seriesIcon');
    const isCandle = state.seriesType === 'candle';
    if (lbl) lbl.textContent = isCandle ? 'Nến' : 'Đường';
    if (ico) ico.setAttribute('data-lucide', isCandle ? 'candlestick-chart' : 'trending-up');
    window.lucide && lucide.createIcons();
}

document.getElementById('symbolSelectBtn')?.addEventListener('click', () => openSymbolModal(true));
document.getElementById('symbolSearchInput')?.addEventListener('input', e => renderSymbolSearchModalList(e.target.value));
document.getElementById('closeSymbolModal')?.addEventListener('click', () => document.getElementById('symbolModal').classList.add('hidden'));
document.getElementById('logScaleBtn')?.addEventListener('click', () => { state.logScale = !state.logScale; updateAutoScaleUI(); saveWorkspaceState(); renderChart(); });
document.getElementById('autoScaleBtn')?.addEventListener('click', () => resetAllVerticalScales('Đã bật tầm nhìn Auto theo hệ thống'));
document.getElementById('resetAllStateBtn')?.addEventListener('click', () => {
    const { wsKey } = getWorkspaceKeys();
    localStorage.removeItem(wsKey);
    state.activeIndicators = [];
    state.invertScale = false;
    state.logScale = false;
    state.displayCurrency = 'USD';
    state.customCurrencyRates = {};
    state.seriesType = 'candle';
    state.overlayListCollapsed = false;
    if (typeof editingIndId !== 'undefined') editingIndId = null;
    if (typeof settingsModalIndId !== 'undefined') settingsModalIndId = null;
    document.getElementById('indSettingsModal')?.classList.add('hidden');
    saveWorkspaceState();
    renderActiveIndicatorsUI();
    if (window.heatmapController) window.heatmapController.syncWithActiveIndicators();
    if (typeof syncCurrencyControlUI === 'function') syncCurrencyControlUI();
    if (typeof syncSeriesButtonUI === 'function') syncSeriesButtonUI();
    if (typeof renderUIControls === 'function') renderUIControls();
    if (typeof initHistoryBaseline === 'function') initHistoryBaseline();
    resetAllVerticalScales('Đã reset mặc định cho tài khoản hiện tại');
});
document.getElementById('cancelDrawBtn')?.addEventListener('click', exitDrawTool);
document.getElementById('cancelTextAnnotationBtn')?.addEventListener('click', exitDrawTool);
document.getElementById('confirmTextAnnotationBtn')?.addEventListener('click', () => {
    const txt = document.getElementById('textAnnotationInput').value.trim();
    if (txt && window._txtPt) {
        (state.drawings[state.symbol] ||= []).push({ id: 'd_' + Date.now(), type: 'text', ...window._txtPt, text: txt });
        persistDrawings();
    }
    exitDrawTool();
});

document.getElementById('timeframeDropdownBtn')?.addEventListener('click', e => {
    e.stopPropagation();
    const menu = document.getElementById('timeframeDropdownMenu');
    const btnRect = e.currentTarget.getBoundingClientRect();
    renderTimeframeDropdownList();
    menu.style.left = `${Math.min(window.innerWidth - 216, Math.max(8, btnRect.left - 110))}px`;
    menu.style.top = `${btnRect.bottom + 4}px`;
    menu.classList.toggle('hidden');
});

document.addEventListener('click', e => {
    const tfMenu = document.getElementById('timeframeDropdownMenu');
    if (tfMenu && !tfMenu.contains(e.target) && !e.target.closest('#timeframeDropdownBtn')) {
        tfMenu.classList.add('hidden');
    }
});

document.querySelectorAll('#selectedDrawingToolbar button[data-dcol]').forEach(btn => {
    btn.onclick = () => {
        const list = state.drawings[state.symbol] || [];
        const sel = list.find(d => d.id === state.selectedDrawId);
        if (!sel) return;
        sel.color = btn.dataset.dcol;
        persistDrawings();
        renderChart();
    };
});

document.getElementById('selDrawStyleCycleBtn')?.addEventListener('click', () => {
    const list = state.drawings[state.symbol] || [];
    const sel = list.find(d => d.id === state.selectedDrawId);
    if (!sel) return;
    const styles = ['solid', 'dashed', 'dotted'];
    sel.lineStyle = styles[(styles.indexOf(sel.lineStyle || 'solid') + 1) % styles.length];
    persistDrawings();
    updateSelectedDrawingToolbar();
    renderChart();
});

document.getElementById('selDrawWidthCycleBtn')?.addEventListener('click', () => {
    const list = state.drawings[state.symbol] || [];
    const sel = list.find(d => d.id === state.selectedDrawId);
    if (!sel) return;
    const widths = [1, 1.6, 2.5, 4];
    sel.lineWidth = widths[(widths.indexOf(sel.lineWidth || 1.6) + 1) % widths.length];
    persistDrawings();
    updateSelectedDrawingToolbar();
    renderChart();
});

document.getElementById('selDrawCloneBtn')?.addEventListener('click', () => {
    const list = state.drawings[state.symbol] || [];
    const sel = list.find(d => d.id === state.selectedDrawId);
    if (!sel) return;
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
});

document.getElementById('selDrawDeleteBtn')?.addEventListener('click', () => deleteSelectedDrawing());
document.getElementById('selDrawCloseBarBtn')?.addEventListener('click', () => {
    state.selectedDrawId = null;
    updateSelectedDrawingToolbar();
    renderChart();
});

document.getElementById('currencySelect')?.addEventListener('change', e => {
    state.displayCurrency = e.target.value || 'USD';
    saveWorkspaceState();
    syncCurrencyControlUI();
    renderChart();
    const cur = getActiveCurrency();
    showToast(`Đã chuyển thước giá sang ${cur.label}${cur.code !== 'USD' ? ` (1 USD = ${cur.rate} ${cur.code})` : ''}`);
});

document.getElementById('editCurrencyRateBtn')?.addEventListener('click', () => {
    const cur = getActiveCurrency();
    if (cur.code === 'USD') return;
    const raw = prompt(`Nhập tỷ giá quy đổi thủ công cho 1 USD sang ${cur.code}:`, String(cur.rate));
    if (raw === null) return;
    const val = parseFloat(raw.replace(/,/g, ''));
    if (!isNaN(val) && val > 0) {
        state.customCurrencyRates = state.customCurrencyRates || {};
        state.customCurrencyRates[cur.code] = val;
        saveWorkspaceState();
        syncCurrencyControlUI();
        renderChart();
        showToast(`Đã cập nhật tỷ giá: 1 USD = ${val.toLocaleString('en-US')} ${cur.code}`);
    } else {
        showToast('Tỷ giá không hợp lệ');
    }
});

document.getElementById('seriesCycleBtn')?.addEventListener('click', () => {
    state.seriesType = state.seriesType === 'candle' ? 'line' : 'candle';
    saveWorkspaceState();
    syncSeriesButtonUI();
    renderChart();
    showToast(state.seriesType === 'candle' ? 'Biểu đồ Nến Nhật' : 'Biểu đồ Đường (Line)');
});


document.getElementById('placeCrosshairPointBtn')?.addEventListener('click', e => {
    e.stopPropagation();
    if (typeof placePointAtCrosshair === 'function') placePointAtCrosshair();
});

document.getElementById('invertScaleBadge')?.addEventListener('click', () => {
    if (typeof toggleInvertScale === 'function') toggleInvertScale();
});

document.getElementById('lockRatioBadge')?.addEventListener('click', () => {
    if (typeof toggleLockRatioScale === 'function') toggleLockRatioScale();
});

document.getElementById('closePriceAxisMenuBtn')?.addEventListener('click', () => {
    if (typeof closePriceAxisContextMenu === 'function') closePriceAxisContextMenu();
});

document.getElementById('menuInvertScaleBtn')?.addEventListener('click', () => {
    if (typeof toggleInvertScale === 'function') toggleInvertScale();
    if (typeof closePriceAxisContextMenu === 'function') closePriceAxisContextMenu();
});

document.getElementById('menuAutoScaleBtn')?.addEventListener('click', () => {
    if (typeof resetAllVerticalScales === 'function') resetAllVerticalScales('Đã bật tầm nhìn Auto theo hệ thống');
    if (typeof closePriceAxisContextMenu === 'function') closePriceAxisContextMenu();
});

document.getElementById('menuLockRatioBtn')?.addEventListener('click', () => {
    if (typeof toggleLockRatioScale === 'function') toggleLockRatioScale();
    if (typeof closePriceAxisContextMenu === 'function') closePriceAxisContextMenu();
});

document.addEventListener('mousedown', e => {
    const axisMenu = document.getElementById('priceAxisContextMenu');
    if (axisMenu && !axisMenu.classList.contains('hidden') && !axisMenu.contains(e.target)) {
        axisMenu.classList.add('hidden');
    }
});
