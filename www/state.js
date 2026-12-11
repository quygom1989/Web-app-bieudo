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

const SCRIPT_TEMPLATES = {
    sonic_r: {
        name: 'Sonic R (EMA 34/89/200/610)',
        code: `//@overlay=true
indicator("Sonic R System", overlay=true)
showDragon = input.bool(true, "Hiện kênh Dragon (EMA 34)")
showEMA89  = input.bool(true, "Hiện đường EMA 89")
showEMA200 = input.bool(true, "Hiện đường EMA 200")
showEMA610 = input.bool(true, "Hiện đường EMA 610")
lenDragon  = input(34, "Chu kỳ Dragon")
lenTrend1  = input(89, "Chu kỳ EMA 89")
lenTrend2  = input(200, "Chu kỳ EMA 200")
lenTrend3  = input(610, "Chu kỳ EMA 610")
plot(showDragon ? ta.ema(high, lenDragon) : na, "Dragon High", "#2962ff", 1.3)
plot(showDragon ? ta.ema(close, lenDragon) : na, "Dragon Mid", "#ff9800", 1.8)
plot(showDragon ? ta.ema(low, lenDragon) : na, "Dragon Low", "#2962ff", 1.3)
plot(showEMA89  ? ta.ema(close, lenTrend1) : na, "EMA 89", "#f23645", 1.8)
plot(showEMA200 ? ta.ema(close, lenTrend2) : na, "EMA 200", "#e040fb", 2.0)
plot(showEMA610 ? ta.ema(close, lenTrend3) : na, "EMA 610", "#ffffff", 2.0)`
    },
    ema_cross: {
        name: 'EMA 20 & EMA 50',
        code: `//@overlay=true
indicator("EMA 20 & 50", overlay=true)
showFast = input.bool(true, "Hiện EMA Nhanh")
showSlow = input.bool(true, "Hiện EMA Chậm")
len1 = input(20, "EMA Nhanh")
len2 = input(50, "EMA Chậm")
plot(showFast ? ta.ema(close, len1) : na, "EMA Nhanh", "#2962ff", 1.8)
plot(showSlow ? ta.ema(close, len2) : na, "EMA Chậm", "#ff9800", 1.8)`
    },
    bb: {
        name: 'Bollinger Bands (20, 2)',
        code: `//@overlay=true
indicator("Bollinger Bands", overlay=true)
showBasis = input.bool(true, "Hiện đường giữa (Basis)")
showBands = input.bool(true, "Hiện biên trên & dưới")
len = input(20, "Chu kỳ BB")
mult = input(2, "Độ lệch chuẩn")
b = ta.sma(close, len)
d = mult * ta.stdev(close, len)
plot(showBasis ? b : na, "Basis", "#ff9800", 1.3)
plot(showBands ? b + d : na, "Upper", "#2962ff", 1.5)
plot(showBands ? b - d : na, "Lower", "#2962ff", 1.5)`
    },
    volume_profile_dgt: {
        name: 'Volume Profile & Indicator by DGT (VP ☼☾)',
        code: `//@version=6
//@vp_dgt=true
indicator("Volume Profile and Indicator by DGT", "VP ☼☾", overlay=true)

vpSH  = input.bool(true, "Hiện Volume Profile (Hồ sơ khối lượng)")
spSH  = input.bool(true, "Hiện Sentiment Profile (Lực Mua / Bán)")
sdSH  = input.bool(true, "Hiện vùng Cung & Cầu (Supply & Demand)")
vgSH  = input.bool(true, "Hiện khoảng trống thanh khoản (Volume Gaps)")
vahS  = input.bool(true, "Hiện đường Value Area High (VAH)")
vlSH  = input.bool(true, "Hiện đường Value Area Low (VAL)")
vaBG  = input.bool(false, "Tô nền vùng Giá trị (Value Area BG)")
vpBG  = input.bool(false, "Tô nền phạm vi tính (Range BG)")
vpLV  = input.bool(true, "Hiện nhãn giá VAH / POC / VAL")
vpST  = input.bool(true, "Hiện bảng thống kê (Profile Stats)")
vhSH  = input.bool(true, "Hiện cột Volume Histogram trên nến")
vmaS  = input.bool(true, "Hiện đường Volume MA")
vwcb  = input.bool(false, "Tô màu nến theo đột biến Volume")

vpLR  = input.string("Fixed Range", "Phạm vi tính Profile", options=["Fixed Range", "Visible Range"])
pcSH  = input.string("Developing POC", "Chế độ Point of Control (POC)", options=["Developing POC", "Last (Line)", "None"])
vpPT  = input.string("Bar Polarity", "Phân loại khối lượng Mua/Bán", options=["Bar Polarity", "Bar Buying/Selling Pressure"])
vpPL  = input.string("Right", "Vị trí đặt Profile", options=["Right", "Left"])
vhPL  = input.string("Top", "Vị trí Volume Histogram", options=["Top", "Bottom"])
lcDB  = input.string("Top Right", "Vị trí bảng thống kê", options=["Top Right", "Middle Right", "Bottom Left"])

vpLN  = input.int(360, "Số nến Fixed Range")
vpNR  = input.int(100, "Số hàng chia mức giá (Rows)")
vpVA  = input.float(68, "Tỷ lệ Value Area (%)")
vpWD  = input.float(31, "Độ rộng Profile (%)")
vpHO  = input.int(13, "Độ lệch ngang (Offset)")
sdTH  = input.int(15, "Ngưỡng Cung/Cầu (%)")
vgNoN = input.int(7, "Độ nhạy Volume Gap (%)")
vmaL  = input.int(21, "Chu kỳ Volume MA")

vpUC  = input.color(#5d606b, "Up Volume (ngoài VA)")
vpDC  = input.color(#d1d4dc, "Down Volume (ngoài VA)")
vaUC  = input.color(#2962ff, "Value Area Up")
vaDC  = input.color(#fbc02d, "Value Area Down")
spUC  = input.color(#26a69a, "Sentiment Bullish")
spDC  = input.color(#ef5350, "Sentiment Bearish")
pocC  = input.color(#f44336, "Màu đường POC")
vahC  = input.color(#2962ff, "Màu đường VAH")
valC  = input.color(#2962ff, "Màu đường VAL")
sdSC  = input.color(#ec1313, "Màu vùng Cung (Supply)")
sdDC  = input.color(#0094ff, "Màu vùng Cầu (Demand)")
vgC   = input.color(#ff9800, "Màu Volume Gap")`
    },
    rsi: {
        name: 'RSI (14) + Vùng Quá Mua/Bán & Phân Kỳ',
        code: `//@overlay=false
//@rsi_pro=true
indicator("RSI (14) Quá Mua/Bán & Phân Kỳ", overlay=false)
showRsi      = input.bool(true, "Hiện đường RSI")
showRsiMa    = input.bool(true, "Hiện đường RSI MA")
showZones    = input.bool(true, "Tô vùng Quá mua (70) & Quá bán (30)")
showDiv      = input.bool(true, "Hiện vùng Phân kỳ (Bullish / Bearish)")
showPriceDiv = input.bool(true, "Nối đường phân kỳ lên biểu đồ giá")
len          = input.int(14, "Chu kỳ RSI")
maLen        = input.int(14, "Chu kỳ RSI MA")
obLevel      = input.int(70, "Ngưỡng Quá mua (Overbought)")
osLevel      = input.int(30, "Ngưỡng Quá bán (Oversold)")
divLeft      = input.int(5, "Độ rộng đỉnh/đáy trái (Pivot Left)")
divRight     = input.int(5, "Độ rộng đỉnh/đáy phải (Pivot Right)")
r = ta.rsi(close, len)
plot(showRsi ? r : na, "RSI", "#26c6da", 1.8)
plot(showRsiMa ? ta.sma(r, maLen) : na, "RSI MA", "#facc15", 1.3)
hline(70, "Quá mua (70)", "#f23645")
hline(50, "Trung tính (50)", "#4b5563")
hline(30, "Quá bán (30)", "#089981")`
    },
    volume: {
        name: 'Volume (Khối lượng Mua / Bán)',
        code: `//@overlay=true
//@volume_overlay=true
indicator("Volume", overlay=true)
showVol   = input.bool(true, "Hiện cột Volume Mua / Bán")
showVolMA = input.bool(false, "Hiện đường Volume MA (20)")
maLen     = input.int(20, "Chu kỳ Volume MA")
volHeight = input.int(22, "Chiều cao vùng Volume (% biểu đồ)")
upColor   = input.color(#089981, "Màu cột Mua (Nến tăng)")
dnColor   = input.color(#f23645, "Màu cột Bán (Nến giảm)")
volColor  = close >= open ? color.new(upColor, 35) : color.new(dnColor, 35)
plot(showVol ? volume : na, "Volume", volColor, 1.5, style=plot.style_columns)
plot(showVolMA ? ta.sma(volume, maLen) : na, "Volume MA", "#2962ff", 1.4)`
    },
    macd: {
        name: 'MACD (12, 26, 9)',
        code: `//@overlay=false
indicator("MACD", overlay=false)
showMacd = input.bool(true, "Hiện đường MACD")
showSig  = input.bool(true, "Hiện đường Signal")
fast = input(12, "EMA Nhanh")
slow = input(26, "EMA Chậm")
sig = input(9, "Tín hiệu")
m = ta.ema(close, fast) - ta.ema(close, slow)
s = ta.ema(m, sig)
plot(showMacd ? m : na, "MACD", "#2962ff", 1.6)
plot(showSig ? s : na, "Signal", "#ff9800", 1.5)
hline(0, "Zero", "#787b86")`
    }
};

function readCurrentUserWorkspace() {
    const { wsKey, drawKey } = getWorkspaceKeys();
    // Di chuyển dữ liệu bản cũ sang tài khoản đầu tiên nếu chưa có
    if (!localStorage.getItem(wsKey) && localStorage.getItem('tv_modular_ws_v3')) {
        localStorage.setItem(wsKey, localStorage.getItem('tv_modular_ws_v3'));
    }
    if (!localStorage.getItem(drawKey) && localStorage.getItem('tv_modular_draw_v3')) {
        localStorage.setItem(drawKey, localStorage.getItem('tv_modular_draw_v3'));
    }
    return {
        savedWs: JSON.parse(localStorage.getItem(wsKey) || 'null'),
        savedDrawings: JSON.parse(localStorage.getItem(drawKey) || '{}')
    };
}

const initialUserData = readCurrentUserWorkspace();
const savedWs = initialUserData.savedWs;

const state = {
    symbol: savedWs?.symbol || 'CRYPTO:BTCUSD',
    displayCurrency: savedWs?.displayCurrency || 'USD',
    customCurrencyRates: savedWs?.customCurrencyRates || {},
    timeframe: savedWs?.timeframe || '1h',
    favoriteTimeframes: Array.isArray(savedWs?.favoriteTimeframes) && savedWs.favoriteTimeframes.length ? savedWs.favoriteTimeframes : ['5m', '15m', '1h', '4h', '1d'],
    seriesType: savedWs?.seriesType || 'candle',
    logScale: Boolean(savedWs?.logScale),
    overlayListCollapsed: Boolean(savedWs?.overlayListCollapsed),
    hideAllDrawings: false,
    activeIndicators: Array.isArray(savedWs?.activeIndicators) ? savedWs.activeIndicators.map(ind => {
        const lowerName = (ind.name || '').toLowerCase();
        if (lowerName.includes('volume') && !lowerName.includes('profile') && ind.code && (ind.code.includes('volColor') || /indicator\s*\(\s*["']Volume["']/i.test(ind.code))) {
            const cleanColors = { ...(ind.colors || {}) };
            delete cleanColors.Volume;
            return { ...ind, overlay: true, code: SCRIPT_TEMPLATES.volume.code, colors: cleanColors };
        }
        if (lowerName.includes('rsi') && !lowerName.includes('mfi') && ind.code && !ind.code.includes('@rsi_pro=true')) {
            return { ...ind, name: 'RSI (14) Quá Mua/Bán & Phân Kỳ', code: SCRIPT_TEMPLATES.rsi.code };
        }
        return ind;
    }) : [],
    customScripts: savedWs?.customScripts || [],
    watchlist: Array.isArray(savedWs?.watchlist) && savedWs.watchlist.length ? savedWs.watchlist : [...DEFAULT_WATCHLIST],
    watchlistFlags: savedWs?.watchlistFlags || {},
    watchlistVisible: savedWs?.watchlistVisible !== undefined ? Boolean(savedWs.watchlistVisible) : true,
    watchlistWidth: Math.min(520, Math.max(200, Number(savedWs?.watchlistWidth) || 268)),
    watchlistSort: savedWs?.watchlistSort || 'custom',
    watchlistFilterFlag: savedWs?.watchlistFilterFlag || 'all',
    candles: [],
    tickers: {},
    drawings: initialUserData.savedDrawings || {},
    activeTool: null, pendingDraw: null, selectedDrawId: null, activeRuler: null,
    view: { candleWidth: 9, offset: -10, autoScale: true, verticalOffset: 0, verticalZoom: 1, crossX: -1, crossY: -1, ...savedWs?.view }
};

function saveWorkspaceState() {
    const { wsKey } = getWorkspaceKeys();
    const {
        symbol, displayCurrency, customCurrencyRates, timeframe, favoriteTimeframes, seriesType, logScale, overlayListCollapsed,
        activeIndicators, customScripts, watchlist, watchlistFlags,
        watchlistVisible, watchlistWidth, watchlistSort, watchlistFilterFlag, view
    } = state;
    const payload = {
        symbol, displayCurrency, customCurrencyRates, timeframe, favoriteTimeframes, seriesType, logScale, overlayListCollapsed,
        activeIndicators, customScripts, watchlist, watchlistFlags,
        watchlistVisible, watchlistWidth, watchlistSort, watchlistFilterFlag,
        view: { candleWidth: view.candleWidth, offset: view.offset, autoScale: view.autoScale, verticalOffset: view.verticalOffset, verticalZoom: view.verticalZoom }
    };
    localStorage.setItem(wsKey, JSON.stringify(payload));
    if (typeof scheduleCloudSync === 'function') {
        scheduleCloudSync({ workspace: payload, drawings: state.drawings });
    }
}

function persistDrawings() {
    const { drawKey } = getWorkspaceKeys();
    localStorage.setItem(drawKey, JSON.stringify(state.drawings));
    saveWorkspaceState();
    pushUndoSnapshot();
}

function switchUserWorkspace() {
    const { savedWs: uWs, savedDrawings: uDr } = readCurrentUserWorkspace();
    state.symbol = uWs?.symbol || 'CRYPTO:BTCUSD';
    state.displayCurrency = uWs?.displayCurrency || 'USD';
    state.customCurrencyRates = uWs?.customCurrencyRates || {};
    state.timeframe = uWs?.timeframe || '1h';
    state.favoriteTimeframes = Array.isArray(uWs?.favoriteTimeframes) && uWs.favoriteTimeframes.length ? uWs.favoriteTimeframes : ['5m', '15m', '1h', '4h', '1d'];
    state.seriesType = uWs?.seriesType || 'candle';
    state.logScale = Boolean(uWs?.logScale);
    state.overlayListCollapsed = Boolean(uWs?.overlayListCollapsed);
    state.activeIndicators = Array.isArray(uWs?.activeIndicators) ? uWs.activeIndicators : [];
    state.customScripts = Array.isArray(uWs?.customScripts) ? uWs.customScripts : [];
    state.watchlist = Array.isArray(uWs?.watchlist) && uWs.watchlist.length ? uWs.watchlist : [...DEFAULT_WATCHLIST];
    state.watchlistFlags = uWs?.watchlistFlags || {};
    state.watchlistVisible = uWs?.watchlistVisible !== undefined ? Boolean(uWs.watchlistVisible) : true;
    state.watchlistWidth = Math.min(520, Math.max(200, Number(uWs?.watchlistWidth) || 268));
    state.watchlistSort = uWs?.watchlistSort || 'custom';
    state.watchlistFilterFlag = uWs?.watchlistFilterFlag || 'all';
    state.drawings = uDr || {};
    state.view = {
        candleWidth: 9, offset: -10, autoScale: true, verticalOffset: 0, verticalZoom: 1, crossX: -1, crossY: -1,
        ...(uWs?.view || {})
    };
    if (typeof applyWatchlistLayout === 'function') applyWatchlistLayout();
    if (typeof renderWatchlist === 'function') renderWatchlist();
    if (typeof refreshPersonalScriptsUI === 'function') refreshPersonalScriptsUI();
    if (typeof renderActiveIndicatorsUI === 'function') renderActiveIndicatorsUI();
    if (typeof updateAutoScaleUI === 'function') updateAutoScaleUI();
    if (typeof initHistoryBaseline === 'function') initHistoryBaseline();
    if (typeof loadChartData === 'function') loadChartData(state.symbol, state.timeframe, Boolean(uWs));
}

// Tự động lưu toàn bộ trạng thái người dùng trước khi đóng tab hoặc tắt trình duyệt
window.addEventListener('beforeunload', () => {
    saveWorkspaceState();
    const { drawKey } = getWorkspaceKeys();
    localStorage.setItem(drawKey, JSON.stringify(state.drawings));
});
document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') saveWorkspaceState();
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
        state.activeIndicators = parsed.activeIndicators || [];
        const curList = state.drawings[state.symbol] || [];
        if (state.selectedDrawId && !curList.some(d => d.id === state.selectedDrawId)) {
            state.selectedDrawId = null;
        }
        const { drawKey } = getWorkspaceKeys();
        localStorage.setItem(drawKey, JSON.stringify(state.drawings));
        saveWorkspaceState();
        if (typeof updateSelectedDrawingToolbar === 'function') updateSelectedDrawingToolbar();
        if (typeof renderActiveIndicatorsUI === 'function') renderActiveIndicatorsUI();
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
