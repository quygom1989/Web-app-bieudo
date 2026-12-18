const ASSETS = {
    'CRYPTO:BTCUSD':  { ticker: 'BTCUSD',  binanceSym: 'BTCUSDT',  category: 'CRYPTO', name: 'Bitcoin / USD',   badge: '₿',  color: '#f7931a', decimals: 2, basePrice: 96450 },
    'CRYPTO:ETHUSD':  { ticker: 'ETHUSD',  binanceSym: 'ETHUSDT',  category: 'CRYPTO', name: 'Ethereum / USD',  badge: 'Ξ',  color: '#627eea', decimals: 2, basePrice: 3420 },
    'CRYPTO:SOLUSD':  { ticker: 'SOLUSD',  binanceSym: 'SOLUSDT',  category: 'CRYPTO', name: 'Solana / USD',    badge: 'S',  color: '#14f195', decimals: 2, basePrice: 224.5 },
    'CRYPTO:BNBUSD':  { ticker: 'BNBUSD',  binanceSym: 'BNBUSDT',  category: 'CRYPTO', name: 'BNB / USD',       badge: 'B',  color: '#f3ba2f', decimals: 2, basePrice: 685.0 },
    'CRYPTO:XRPUSD':  { ticker: 'XRPUSD',  binanceSym: 'XRPUSDT',  category: 'CRYPTO', name: 'Ripple / USD',    badge: 'X',  color: '#38bdf8', decimals: 4, basePrice: 2.45 },
    'CRYPTO:DOGEUSD': { ticker: 'DOGEUSD', binanceSym: 'DOGEUSDT', category: 'CRYPTO', name: 'Dogecoin / USD',  badge: 'Ð',  color: '#eab308', decimals: 5, basePrice: 0.385 },
    'CRYPTO:ADAUSD':  { ticker: 'ADAUSD',  binanceSym: 'ADAUSDT',  category: 'CRYPTO', name: 'Cardano / USD',   badge: '₳',  color: '#3b82f6', decimals: 4, basePrice: 1.05 },
    'CRYPTO:AVAXUSD': { ticker: 'AVAXUSD', binanceSym: 'AVAXUSDT', category: 'CRYPTO', name: 'Avalanche / USD', badge: 'A',  color: '#ef4444', decimals: 2, basePrice: 44.2 },
    'CRYPTO:LINKUSD': { ticker: 'LINKUSD', binanceSym: 'LINKUSDT', category: 'CRYPTO', name: 'Chainlink / USD', badge: 'L',  color: '#2563eb', decimals: 2, basePrice: 23.8 },
    'CRYPTO:TONUSD':  { ticker: 'TONUSD',  binanceSym: 'TONUSDT',  category: 'CRYPTO', name: 'Toncoin / USD',   badge: 'T',  color: '#0ea5e9', decimals: 3, basePrice: 5.85 },
    'CRYPTO:SUIUSD':  { ticker: 'SUIUSD',  binanceSym: 'SUIUSDT',  category: 'CRYPTO', name: 'Sui / USD',       badge: 'U',  color: '#06b6d4', decimals: 4, basePrice: 4.15 },
    'CRYPTO:PEPEUSD': { ticker: 'PEPEUSD', binanceSym: 'PEPEUSDT', category: 'CRYPTO', name: 'Pepe / USD',      badge: 'P',  color: '#22c55e', decimals: 8, basePrice: 0.0000195 },
    'OANDA:XAUUSD':   { ticker: 'XAUUSD',  binanceSym: 'PAXGUSDT', category: 'METALS', name: 'Gold / USD',      badge: 'Au', color: '#eab308', decimals: 2, basePrice: 2710 },
    'FX:EURUSD':      { ticker: 'EURUSD',  binanceSym: 'EURUSDT',  category: 'FOREX',  name: 'Euro / USD',      badge: '€',  color: '#60a5fa', decimals: 4, basePrice: 1.058 }
};

const CURRENCIES = {
    USD: { code: 'USD', label: 'USD ($)', rate: 1, symbol: '$', decimalsOffset: 0 },
    VND: { code: 'VND', label: 'VND (₫)', rate: 25450, symbol: '₫', decimalsOffset: -2 },
    EUR: { code: 'EUR', label: 'EUR (€)', rate: 0.92, symbol: '€', decimalsOffset: 0 },
    JPY: { code: 'JPY', label: 'JPY (¥)', rate: 151.5, symbol: '¥', decimalsOffset: -2 },
    KRW: { code: 'KRW', label: 'KRW (₩)', rate: 1385, symbol: '₩', decimalsOffset: -2 },
    CNY: { code: 'CNY', label: 'CNY (¥)', rate: 7.24, symbol: '¥', decimalsOffset: 0 },
    GBP: { code: 'GBP', label: 'GBP (£)', rate: 0.79, symbol: '£', decimalsOffset: 0 },
    AUD: { code: 'AUD', label: 'AUD (A$)', rate: 1.54, symbol: 'A$', decimalsOffset: 0 },
    SGD: { code: 'SGD', label: 'SGD (S$)', rate: 1.34, symbol: 'S$', decimalsOffset: 0 }
};

function getActiveCurrency() {
    const code = (typeof state !== 'undefined' && state.displayCurrency && CURRENCIES[state.displayCurrency]) ? state.displayCurrency : 'USD';
    const base = CURRENCIES[code];
    const customRate = (typeof state !== 'undefined' && state.customCurrencyRates && state.customCurrencyRates[code]) ? Number(state.customCurrencyRates[code]) : null;
    return customRate && customRate > 0 ? { ...base, rate: customRate } : base;
}

function convertDisplayPrice(usdPrice) {
    if (usdPrice == null || isNaN(usdPrice)) return usdPrice;
    const cur = getActiveCurrency();
    return usdPrice * cur.rate;
}

function fmtConvertedPrice(usdPrice, baseDec = 2) {
    if (usdPrice == null || isNaN(usdPrice)) return '--';
    const cur = getActiveCurrency();
    const val = usdPrice * cur.rate;
    let dec = baseDec;
    if (cur.code === 'VND' || cur.code === 'KRW') {
        dec = val >= 100 ? 0 : (val >= 1 ? 2 : 4);
    } else if (cur.code === 'JPY') {
        dec = val >= 100 ? 1 : (val >= 1 ? 2 : 4);
    }
    return Number(val).toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec });
}

window.ASSETS = ASSETS;
window.CURRENCIES = CURRENCIES;
const DEFAULT_WATCHLIST = ['CRYPTO:BTCUSD', 'CRYPTO:ETHUSD', 'CRYPTO:SOLUSD', 'OANDA:XAUUSD', 'CRYPTO:BNBUSD', 'CRYPTO:XRPUSD'];

const TIMEFRAMES = {
    '1m':  { label: '1m',  seconds: 60,       binance: '1m' },
    '5m':  { label: '5m',  seconds: 300,      binance: '5m' },
    '15m': { label: '15m', seconds: 900,      binance: '15m' },
    '30m': { label: '30m', seconds: 1800,     binance: '30m' },
    '1h':  { label: '1H',  seconds: 3600,     binance: '1h' },
    '4h':  { label: '4H',  seconds: 14400,    binance: '4h' },
    '1d':  { label: '1D',  seconds: 86400,    binance: '1d' },
    '1w':  { label: '1W',  seconds: 604800,   binance: '1w' },
    '1M':  { label: '1M',  seconds: 2592000,  binance: '1M' },
    '1Y':  { label: '1Y',  seconds: 31536000, binance: '1M' }
};


function normalizeActiveIndicators(list) {
    if (!Array.isArray(list)) return [];
    let seenHeatmap = false;
    const out = [];
    for (const rawInd of list) {
        if (!rawInd || typeof rawInd !== 'object') continue;
        let ind = { ...rawInd };
        const lowerName = (ind.name || '').toLowerCase();
        if (lowerName.includes('volume') && !lowerName.includes('profile') && ind.code && (ind.code.includes('volColor') || /indicator\s*\(\s*["']Volume["']/i.test(ind.code))) {
            const cleanColors = { ...(ind.colors || {}) };
            delete cleanColors.Volume;
            ind = { ...ind, overlay: true, code: SCRIPT_TEMPLATES.volume.code, colors: cleanColors };
        } else if (lowerName.includes('rsi') && !lowerName.includes('mfi') && ind.code && !ind.code.includes('ta.mfi')) {
            ind = { ...ind, name: SCRIPT_TEMPLATES.rsi.name, code: SCRIPT_TEMPLATES.rsi.code };
        } else if ((lowerName.includes('heatmap') || /@heatmap_plugin|@ob_heatmap_v2|@mmt_v3/i.test(ind.code || '')) && typeof SCRIPT_TEMPLATES !== 'undefined' && SCRIPT_TEMPLATES.orderbook_heatmap) {
            if (seenHeatmap) continue;
            seenHeatmap = true;
            ind = { ...ind, overlay: true, name: SCRIPT_TEMPLATES.orderbook_heatmap.name, code: SCRIPT_TEMPLATES.orderbook_heatmap.code };
        }
        out.push(ind);
    }
    return out;
}

function readCurrentUserWorkspace() {
    const { wsKey, drawKey } = getWorkspaceKeys();
    // Di chuyển dữ liệu bản cũ sang tài khoản cục bộ/Khách (tránh nạp đè vào tài khoản Google Drive mới)
    if (typeof isGoogleUser !== 'function' || !isGoogleUser()) {
        try {
            if (!localStorage.getItem(wsKey) && localStorage.getItem('tv_modular_ws_v3')) {
                localStorage.setItem(wsKey, localStorage.getItem('tv_modular_ws_v3'));
            }
            if (!localStorage.getItem(drawKey) && localStorage.getItem('tv_modular_draw_v3')) {
                localStorage.setItem(drawKey, localStorage.getItem('tv_modular_draw_v3'));
            }
        } catch (e) {
            console.warn('localStorage migration failed:', e);
        }
    }
    let parsedWs = null;
    let parsedDraw = {};
    try {
        parsedWs = JSON.parse(localStorage.getItem(wsKey) || 'null');
    } catch (_) {
        parsedWs = null;
    }
    try {
        const d = JSON.parse(localStorage.getItem(drawKey) || '{}');
        parsedDraw = (d && typeof d === 'object') ? d : {};
    } catch (_) {
        parsedDraw = {};
    }
    return {
        savedWs: parsedWs,
        savedDrawings: parsedDraw
    };
}

const initialUserData = readCurrentUserWorkspace();
const savedWs = initialUserData.savedWs;

const state = window.state = {
    symbol: savedWs?.symbol || 'CRYPTO:BTCUSD',
    displayCurrency: savedWs?.displayCurrency || 'USD',
    customCurrencyRates: savedWs?.customCurrencyRates || {},
    timeframe: savedWs?.timeframe || '1h',
    favoriteTimeframes: Array.isArray(savedWs?.favoriteTimeframes) && savedWs.favoriteTimeframes.length ? savedWs.favoriteTimeframes : ['5m', '15m', '1h', '4h', '1d'],
    seriesType: savedWs?.seriesType || 'candle',
    logScale: Boolean(savedWs?.logScale),
    invertScale: Boolean(savedWs?.invertScale),
    overlayListCollapsed: Boolean(savedWs?.overlayListCollapsed),
    hideAllDrawings: false,
    activeIndicators: normalizeActiveIndicators(savedWs?.activeIndicators),
    customScripts: savedWs?.customScripts || [],
    watchlist: Array.isArray(savedWs?.watchlist) && savedWs.watchlist.length ? savedWs.watchlist : [...DEFAULT_WATCHLIST],
    watchlistFlags: savedWs?.watchlistFlags || {},
    watchlistVisible: savedWs?.watchlistVisible !== undefined ? Boolean(savedWs.watchlistVisible) : (window.innerWidth >= 768),
    watchlistWidth: Math.min(520, Math.max(200, Number(savedWs?.watchlistWidth) || 268)),
    watchlistSort: savedWs?.watchlistSort || 'custom',
    watchlistFilterFlag: savedWs?.watchlistFilterFlag || 'all',
    candles: [],
    tickers: {},
    drawings: initialUserData.savedDrawings || {},
    lastSavedAt: Number(savedWs?.lastSavedAt || 0),
    activeTool: null, pendingDraw: null, selectedDrawId: null, activeRuler: null,
    view: { candleWidth: 9, offset: -10, autoScale: true, verticalOffset: 0, verticalZoom: 1, lockRatio: false, lockedBaseSpan: 0, lockedBaseCW: 9, lockedMid: 0, ...savedWs?.view, crossX: -1, crossY: -1 }
};

function buildWorkspaceContentPayload() {
    const {
        symbol, displayCurrency, customCurrencyRates, timeframe, favoriteTimeframes, seriesType, logScale, invertScale, overlayListCollapsed,
        activeIndicators, customScripts, watchlist, watchlistFlags,
        watchlistVisible, watchlistWidth, watchlistSort, watchlistFilterFlag, view
    } = state;
    return {
        symbol, displayCurrency, customCurrencyRates, timeframe, favoriteTimeframes, seriesType, logScale, invertScale, overlayListCollapsed,
        activeIndicators, customScripts, watchlist, watchlistFlags,
        watchlistVisible, watchlistWidth, watchlistSort, watchlistFilterFlag,
        wasAtLiveEdge: (view.offset == null || view.offset <= 2),
        view: { candleWidth: view.candleWidth, offset: view.offset, autoScale: view.autoScale, verticalOffset: view.verticalOffset, verticalZoom: view.verticalZoom, lockRatio: Boolean(view.lockRatio), lockedBaseSpan: view.lockedBaseSpan || 0, lockedBaseCW: view.lockedBaseCW || 9, lockedMid: view.lockedMid || 0 }
    };
}

let lastSavedWorkspaceSig = savedWs
    ? JSON.stringify(buildWorkspaceContentPayload()) + '\n' + JSON.stringify(state.drawings || {})
    : '';
let lastSavedDrawingsStr = JSON.stringify(state.drawings || {});

function saveWorkspaceState(opts = {}) {
    if (typeof authState !== 'undefined' && authState.isApplyingRemoteSync) return false;
    const { force = false, skipCloudSync = false } = opts || {};
    const { wsKey } = getWorkspaceKeys();
    const contentPayload = buildWorkspaceContentPayload();
    const drawingsStr = JSON.stringify(state.drawings || {});
    const sig = JSON.stringify(contentPayload) + '\n' + drawingsStr;

    if (!force && lastSavedWorkspaceSig && sig === lastSavedWorkspaceSig) {
        return false;
    }

    const nowTs = Date.now();
    const payload = {
        ...contentPayload,
        lastSavedAt: nowTs
    };
    state.lastSavedAt = nowTs;
    try {
        localStorage.setItem(wsKey, JSON.stringify(payload));
        lastSavedWorkspaceSig = sig;
    } catch (e) {
        console.warn('localStorage write failed:', wsKey, e);
    }
    if (!skipCloudSync && typeof scheduleCloudSync === 'function') {
        scheduleCloudSync({ workspace: payload, drawings: state.drawings || {}, updatedAt: nowTs });
    }
    return true;
}

function persistDrawings() {
    if (typeof authState !== 'undefined' && authState.isApplyingRemoteSync) return;
    const { drawKey } = getWorkspaceKeys();
    const drawingsStr = JSON.stringify(state.drawings || {});
    try {
        localStorage.setItem(drawKey, drawingsStr);
        lastSavedDrawingsStr = drawingsStr;
    } catch (e) {
        console.warn('localStorage write failed:', drawKey, e);
    }
    saveWorkspaceState();
    pushUndoSnapshot();
}

function switchUserWorkspace(opts = {}) {
    const skipSave = Boolean(opts && opts.skipSave);
    const { savedWs: uWs, savedDrawings: uDr } = readCurrentUserWorkspace();
    state.symbol = (uWs?.symbol && ASSETS[uWs.symbol]) ? uWs.symbol : 'CRYPTO:BTCUSD';
    state.displayCurrency = (uWs?.displayCurrency && CURRENCIES[uWs.displayCurrency]) ? uWs.displayCurrency : 'USD';
    state.customCurrencyRates = uWs?.customCurrencyRates || {};
    state.timeframe = (uWs?.timeframe && TIMEFRAMES[uWs.timeframe]) ? uWs.timeframe : '1h';
    state.favoriteTimeframes = Array.isArray(uWs?.favoriteTimeframes) && uWs.favoriteTimeframes.length ? uWs.favoriteTimeframes : ['5m', '15m', '1h', '4h', '1d'];
    state.seriesType = uWs?.seriesType || 'candle';
    state.logScale = Boolean(uWs?.logScale);
    state.invertScale = Boolean(uWs?.invertScale);
    state.overlayListCollapsed = Boolean(uWs?.overlayListCollapsed);
    state.activeIndicators = normalizeActiveIndicators(uWs?.activeIndicators);
    state.customScripts = Array.isArray(uWs?.customScripts) ? uWs.customScripts : [];
    state.watchlist = Array.isArray(uWs?.watchlist) && uWs.watchlist.length ? uWs.watchlist : [...DEFAULT_WATCHLIST];
    state.watchlistFlags = uWs?.watchlistFlags || {};
    state.watchlistVisible = uWs?.watchlistVisible !== undefined ? Boolean(uWs.watchlistVisible) : (window.innerWidth >= 768);
    state.watchlistWidth = Math.min(520, Math.max(200, Number(uWs?.watchlistWidth) || 268));
    state.watchlistSort = uWs?.watchlistSort || 'custom';
    state.watchlistFilterFlag = uWs?.watchlistFilterFlag || 'all';
    state.drawings = uDr || {};
    state.selectedDrawId = null;
    state.pendingDraw = null;
    state.activeRuler = null;
    if (typeof editingIndId !== 'undefined') editingIndId = null;
    if (typeof settingsModalIndId !== 'undefined') settingsModalIndId = null;
    document.getElementById('indSettingsModal')?.classList.add('hidden');
    state.lastSavedAt = Number(uWs?.lastSavedAt || 0);
    state.view = {
        candleWidth: 9, offset: -10, autoScale: true, verticalOffset: 0, verticalZoom: 1,
        lockRatio: false, lockedBaseSpan: 0, lockedBaseCW: 9, lockedMid: 0,
        ...(uWs?.view || {}),
        crossX: -1, crossY: -1
    };
    lastSavedDrawingsStr = JSON.stringify(state.drawings || {});
    lastSavedWorkspaceSig = uWs
        ? JSON.stringify(buildWorkspaceContentPayload()) + '\n' + lastSavedDrawingsStr
        : '';
    if (typeof updateSelectedDrawingToolbar === 'function') updateSelectedDrawingToolbar();
    if (typeof applyWatchlistLayout === 'function') applyWatchlistLayout();
    if (typeof renderWatchlist === 'function') renderWatchlist();
    if (typeof syncWatchlistFeed === 'function') syncWatchlistFeed();
    if (typeof refreshPersonalScriptsUI === 'function') refreshPersonalScriptsUI();
    if (typeof renderActiveIndicatorsUI === 'function') renderActiveIndicatorsUI();
    if (typeof syncCurrencyControlUI === 'function') syncCurrencyControlUI();
    if (typeof syncSeriesButtonUI === 'function') syncSeriesButtonUI();
    if (typeof renderUIControls === 'function') renderUIControls();
    if (typeof updateAutoScaleUI === 'function') updateAutoScaleUI();
    if (typeof initHistoryBaseline === 'function') initHistoryBaseline();
    if (typeof loadChartData === 'function') {
        loadChartData(state.symbol, state.timeframe, Boolean(uWs), { skipSave });
    } else if (window.heatmapController) {
        window.heatmapController.onSymbolOrTimeframeChanged(state.symbol, ASSETS[state.symbol]?.basePrice);
    }
}

// Tự động lưu toàn bộ trạng thái người dùng trước khi đóng tab, tắt app hoặc chuyển nền (PC & Mobile)
function flushUserStateToStorage() {
    if (typeof authState !== 'undefined' && authState.isApplyingRemoteSync) return;
    const { drawKey } = getWorkspaceKeys();
    const drawingsStr = JSON.stringify(state.drawings || {});
    if (drawingsStr !== lastSavedDrawingsStr) {
        try {
            localStorage.setItem(drawKey, drawingsStr);
            lastSavedDrawingsStr = drawingsStr;
        } catch (e) {
            console.warn('localStorage write failed:', drawKey, e);
        }
    }
    saveWorkspaceState();
    if (typeof flushPendingCloudSync === 'function') {
        flushPendingCloudSync({ keepalive: true });
    }
}
window.addEventListener('beforeunload', flushUserStateToStorage);
window.addEventListener('pagehide', flushUserStateToStorage);
document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flushUserStateToStorage();
});
function fmtPrice(p, dec = 2) { return (p == null || isNaN(p)) ? '--' : Number(p).toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec }); }
function showToast(msg) {
    const el = document.createElement('div');
    el.className = 'bg-tv-panel border border-tv-border text-white text-xs px-3 py-1.5 rounded-xl shadow-xl';
    el.textContent = msg;
    document.getElementById('toastArea').appendChild(el);
    setTimeout(() => el.remove(), 2000);
}
// ==========================================
// LỊCH SỬ HOÀN TÁC (UNDO / REDO) CHUẨN TRADINGVIEW
// ==========================================
const historyStack = {
    undo: [],
    redo: [],
    maxSteps: 60,
    lastSnapshotStr: ''
};

function createWorkspaceSnapshot() {
    return JSON.stringify({
        drawings: state.drawings || {},
        activeIndicators: state.activeIndicators || []
    });
}

function initHistoryBaseline() {
    historyStack.undo = [];
    historyStack.redo = [];
    historyStack.lastSnapshotStr = createWorkspaceSnapshot();
    updateUndoRedoButtonsUI();
}

function pushUndoSnapshot() {
    const currentStr = createWorkspaceSnapshot();
    if (!historyStack.lastSnapshotStr) {
        historyStack.lastSnapshotStr = currentStr;
        updateUndoRedoButtonsUI();
        return;
    }
    if (currentStr === historyStack.lastSnapshotStr) return;
    historyStack.undo.push(historyStack.lastSnapshotStr);
    if (historyStack.undo.length > historyStack.maxSteps) {
        historyStack.undo.shift();
    }
    historyStack.redo = [];
    historyStack.lastSnapshotStr = currentStr;
    updateUndoRedoButtonsUI();
}

function updateUndoRedoButtonsUI() {
    const uBtn = document.getElementById('undoActionBtn');
    const rBtn = document.getElementById('redoActionBtn');
    if (uBtn) uBtn.disabled = historyStack.undo.length === 0;
    if (rBtn) rBtn.disabled = historyStack.redo.length === 0;
}

function applyWorkspaceSnapshot(snapStr) {
    try {
        const parsed = JSON.parse(snapStr);
        state.drawings = parsed.drawings || {};
        state.activeIndicators = normalizeActiveIndicators(parsed.activeIndicators || []);
        const curList = state.drawings[state.symbol] || [];
        if (state.selectedDrawId && !curList.some(d => d.id === state.selectedDrawId)) {
            state.selectedDrawId = null;
        }
        if (typeof editingIndId !== 'undefined' && editingIndId && !state.activeIndicators.some(i => i.id === editingIndId)) {
            editingIndId = null;
        }
        if (typeof settingsModalIndId !== 'undefined' && settingsModalIndId && !state.activeIndicators.some(i => i.id === settingsModalIndId)) {
            settingsModalIndId = null;
            document.getElementById('indSettingsModal')?.classList.add('hidden');
        }
        const { drawKey } = getWorkspaceKeys();
        const drawingsStr = JSON.stringify(state.drawings || {});
        try {
            localStorage.setItem(drawKey, drawingsStr);
            lastSavedDrawingsStr = drawingsStr;
        } catch (e) {
            console.warn('localStorage write failed:', drawKey, e);
        }
        saveWorkspaceState();
        if (typeof updateSelectedDrawingToolbar === 'function') updateSelectedDrawingToolbar();
        if (typeof renderActiveIndicatorsUI === 'function') renderActiveIndicatorsUI();
        if (window.heatmapController) window.heatmapController.syncWithActiveIndicators();
        if (typeof updateAutoScaleUI === 'function') updateAutoScaleUI();
        if (typeof renderChart === 'function') renderChart();
    } catch (e) {
        console.warn('Snapshot restore failed:', e);
    }
}

function performUndo() {
    if (!historyStack.undo.length) return;
    const currentStr = createWorkspaceSnapshot();
    historyStack.redo.push(currentStr);
    const prevStr = historyStack.undo.pop();
    historyStack.lastSnapshotStr = prevStr;
    applyWorkspaceSnapshot(prevStr);
    updateUndoRedoButtonsUI();
    showToast('Đã hoàn tác (Undo)');
}

function performRedo() {
    if (!historyStack.redo.length) return;
    const currentStr = createWorkspaceSnapshot();
    historyStack.undo.push(currentStr);
    const nextStr = historyStack.redo.pop();
    historyStack.lastSnapshotStr = nextStr;
    applyWorkspaceSnapshot(nextStr);
    updateUndoRedoButtonsUI();
    showToast('Đã làm lại (Redo)');
}
