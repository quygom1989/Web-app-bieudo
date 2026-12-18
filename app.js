// Module Khởi chạy Ứng dụng, Nạp dữ liệu nến & Kết nối WebSocket thời gian thực
let wsStream = null, editingIndId = null, settingsModalIndId = null;
let editingCustomScriptId = null;
let indLibActiveTab = 'all';
let chartLoadSeq = 0;

function aggregateYearlyBars(monthlyBars) {
    const map = new Map();
    monthlyBars.forEach(b => {
        const y = new Date(b.time * 1000).getUTCFullYear();
        const yStart = Math.floor(Date.UTC(y, 0, 1) / 1000);
        if (!map.has(y)) map.set(y, { time: yStart, open: b.open, high: b.high, low: b.low, close: b.close, volume: b.volume });
        else {
            const cur = map.get(y);
            cur.high = Math.max(cur.high, b.high);
            cur.low = Math.min(cur.low, b.low);
            cur.close = b.close;
            cur.volume += b.volume;
        }
    });
    return Array.from(map.values());
}

async function fetchNoCacheWithRetry(url, retries = 3, delayMs = 550) {
    let lastErr = null;
    for (let attempt = 0; attempt < retries; attempt++) {
        try {
            const res = await fetch(url, { cache: 'no-store' });
            if (res.ok) return res;
            lastErr = new Error('HTTP ' + res.status);
        } catch (err) {
            lastErr = err;
        }
        if (attempt < retries - 1) {
            await new Promise(r => setTimeout(r, delayMs * (attempt + 1)));
        }
    }
    throw lastErr || new Error('Fetch failed');
}

async function loadChartData(sym, tf, keepView = false, opts = {}) {
    const safeSym = ASSETS[sym] ? sym : 'CRYPTO:BTCUSD';
    const safeTf = TIMEFRAMES[tf] ? tf : '1h';
    sym = safeSym;
    tf = safeTf;
    const reqId = ++chartLoadSeq;
    const { silentRefresh = false, snapToLive = false, skipSave = false } = opts;
    const symChanged = state.symbol !== sym;
    const isSameChart = (state.symbol === sym && state.timeframe === tf && Array.isArray(state.candles) && state.candles.length > 0);
    if (symChanged) {
        state.view.lockRatio = false;
        state.view.lockedBaseSpan = 0;
        state.view.lockedBaseCW = 0;
        state.view.lockedMid = 0;
    }
    state.symbol = sym;
    state.timeframe = tf;
    if (!skipSave) saveWorkspaceState();
    const a = ASSETS[sym], t = TIMEFRAMES[tf];
    const symTextEl = document.getElementById('symbolCodeText');
    if (symTextEl) symTextEl.textContent = sym;
    const badgeEl = document.getElementById('symbolBadge');
    if (badgeEl) {
        badgeEl.textContent = a.badge;
        badgeEl.style.color = a.color || '#f7931a';
    }
    const legHdr = document.getElementById('legendHeader');
    if (legHdr) legHdr.textContent = `${sym} · ${t.label}`;
    renderUIControls();

    // Chỉ tạo dữ liệu tạm ban đầu khi chuyển mã/khung mới và chưa có nến thật trên màn hình
    if (!silentRefresh || !isSameChart) {
        const refPrice = state.tickers[sym]?.price || a.basePrice;
        let pr = refPrice * 0.92, now = Math.floor(Date.now() / 1000 / t.seconds) * t.seconds;
        const barCount = tf === '1Y' ? 15 : 800;
        state.candles = Array.from({ length: barCount }, (_, i) => {
            const o = pr, c = i === barCount - 1 ? refPrice : o * (1 + (Math.random() - 0.48) * (tf === '1Y' ? 0.35 : 0.012));
            pr = c;
            return { time: now - (barCount - 1 - i) * t.seconds, open: o, high: Math.max(o, c) * 1.01, low: Math.min(o, c) * 0.99, close: c, volume: 100 };
        });
        if (!keepView) {
            state.view.offset = -6;
            resetAllVerticalScales();
        }
        if (typeof syncCurrencyControlUI === 'function') syncCurrencyControlUI();
        if (typeof updateWatchlistDetailCard === 'function') updateWatchlistDetailCard();
        renderChart();
    }

    // Đồng bộ Heatmap SAU khi state.candles đã cập nhật sang mã mới để tránh neo tường thanh khoản theo giá mã cũ
    if (window.heatmapController) {
        const refP = state.tickers[sym]?.price || state.candles[state.candles.length - 1]?.close || a.basePrice;
        window.heatmapController.onSymbolOrTimeframeChanged(sym, refP);
    }

    if (typeof setFeedSyncStatus === 'function') setFeedSyncStatus('syncing');

    let restOk = false;
    try {
        const res = await fetchNoCacheWithRetry(`https://api.binance.com/api/v3/klines?symbol=${a.binanceSym}&interval=${t.binance}&limit=1000`, 3, 550);
        if (reqId !== chartLoadSeq) return { restOk: false, stale: true };
        const raw = await res.json();
        const parsed = Array.isArray(raw) ? raw.map(r => ({ time: Math.floor(r[0] / 1000), open: +r[1], high: +r[2], low: +r[3], close: +r[4], volume: +r[5] })) : [];
        if (parsed.length) {
            restOk = true;
            state.candles = tf === '1Y' ? aggregateYearlyBars(parsed) : parsed;
            const latestBar = state.candles[state.candles.length - 1];
            if (latestBar) {
                const hdrP = document.getElementById('headerPrice');
                if (hdrP) hdrP.textContent = fmtConvertedPrice(latestBar.close, a.decimals);
                if (window.heatmapController) window.heatmapController.onLiveCandleTick(latestBar.close);
            }
            if (snapToLive || !keepView) {
                state.view.offset = -6;
                if (state.view.autoScale !== false && typeof resetAllVerticalScales === 'function') {
                    resetAllVerticalScales();
                }
            }
            if (typeof syncCurrencyControlUI === 'function') syncCurrencyControlUI();
            if (typeof updateWatchlistDetailCard === 'function') updateWatchlistDetailCard();
            renderChart();
        }
    } catch (_) {
        if (reqId !== chartLoadSeq) return { restOk: false, stale: true };
        if (typeof setFeedSyncStatus === 'function') setFeedSyncStatus('offline');
    }

    // Nếu mã đang xem không nằm trong Watchlist, tải thêm ticker 24h để đồng bộ headerChange & thẻ chi tiết
    if (!state.watchlist.includes(sym) || !state.tickers[sym]) {
        fetchNoCacheWithRetry(`https://api.binance.com/api/v3/ticker/24hr?symbol=${a.binanceSym}`, 2, 400)
            .then(r => r.json())
            .then(info => {
                if (reqId !== chartLoadSeq || !info || !info.lastPrice) return;
                state.tickers[sym] = {
                    price: parseFloat(info.lastPrice),
                    change: parseFloat(info.priceChange),
                    changePct: parseFloat(info.priceChangePercent),
                    high: parseFloat(info.highPrice),
                    low: parseFloat(info.lowPrice)
                };
                if (typeof updateWatchlistDetailCard === 'function') updateWatchlistDetailCard();
            })
            .catch(() => {});
    }

    if (reqId !== chartLoadSeq) return { restOk, stale: true };

    if (wsStream) {
        try { wsStream.onclose = null; wsStream.onerror = null; wsStream.close(); } catch (_) {}
        wsStream = null;
    }
    try {
        const socket = new WebSocket(`wss://stream.binance.com:9443/ws/${a.binanceSym.toLowerCase()}@kline_${t.binance}`);
        wsStream = socket;
        socket.onopen = () => {
            if (wsStream !== socket || reqId !== chartLoadSeq) return;
            window.lastChartWsTickAt = Date.now();
            if (typeof setFeedSyncStatus === 'function') setFeedSyncStatus('live');
        };
        socket.onmessage = ev => {
            if (wsStream !== socket || reqId !== chartLoadSeq) return;
            window.lastChartWsTickAt = Date.now();
            let k = null;
            try { k = JSON.parse(ev.data).k; } catch (_) { return; }
            if (!k) return;
            const c = +k.c, h = +k.h, l = +k.l, o = +k.o, v = +k.v;
            if (window.heatmapController) window.heatmapController.onLiveCandleTick(c);
            const last = state.candles[state.candles.length - 1];
            if (tf === '1Y' && last) {
                last.high = Math.max(last.high, h);
                last.low = Math.min(last.low, l);
                last.close = c;
            } else {
                const bar = { time: Math.floor(k.t / 1000), open: o, high: h, low: l, close: c, volume: v };
                last && last.time === bar.time ? Object.assign(last, bar) : state.candles.push(bar);
            }
            const hdrP = document.getElementById('headerPrice');
            if (hdrP) hdrP.textContent = fmtConvertedPrice(c, a.decimals);
            if (!state.watchlist.includes(sym) && state.tickers[sym]) {
                state.tickers[sym].price = c;
                const priceEl = document.getElementById('wlDetailPrice');
                if (priceEl) priceEl.textContent = fmtPrice(c, a.decimals);
            }
            renderChart();
        };
        socket.onclose = () => {
            if (wsStream !== socket || reqId !== chartLoadSeq) return;
            if (typeof setFeedSyncStatus === 'function') setFeedSyncStatus('offline', 'Luồng giá ngắt kết nối — Đang tự phục hồi...');
        };
        socket.onerror = () => {
            if (wsStream !== socket || reqId !== chartLoadSeq) return;
            if (typeof setFeedSyncStatus === 'function') setFeedSyncStatus('offline');
        };
    } catch (_) {
        if (typeof setFeedSyncStatus === 'function') setFeedSyncStatus('offline');
    }
    return { restOk, stale: false };
}

// Cập nhật tỷ giá thực tế từ API miễn phí
async function fetchLiveFxRates() {
    try {
        const res = await fetch('https://open.er-api.com/v6/latest/USD', { cache: 'no-store' });
        if (!res.ok) return;
        const data = await res.json();
        if (data && data.rates) {
            Object.keys(CURRENCIES).forEach(code => {
                if (code !== 'USD' && data.rates[code]) {
                    CURRENCIES[code].rate = Number(data.rates[code]);
                }
            });
            window.lastFxFetchAt = Date.now();
            syncCurrencyControlUI();
            if (state.candles.length) renderChart();
        }
    } catch (_) {}
}
window.fetchLiveFxRates = fetchLiveFxRates;
fetchLiveFxRates();

// Tiện ích sao chép nhanh (Origin / Link mobile)
async function copyTextWithFallback(text, okMsg) {
    try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
            await navigator.clipboard.writeText(text);
        } else {
            const ta = document.createElement('textarea');
            ta.value = text;
            ta.style.position = 'fixed';
            ta.style.opacity = '0';
            document.body.appendChild(ta);
            ta.select();
            document.execCommand('copy');
            ta.remove();
        }
        showToast(okMsg || 'Đã sao chép!');
    } catch (_) {
        showToast('Không thể tự sao chép — vui lòng chọn và copy thủ công');
    }
}

// Sự kiện Tài khoản Google & Đồng bộ Google Drive (appDataFolder)
document.getElementById('accountBtn')?.addEventListener('click', () => {
    renderSavedAccountsList();
    renderAuthHeaderUI();
    renderAuthModalDynamicUI();
    const cidInput = document.getElementById('googleClientIdInput');
    if (cidInput) cidInput.value = getGoogleClientId();
    document.getElementById('authModal')?.classList.remove('hidden');
});
document.getElementById('closeAuthModal')?.addEventListener('click', () => document.getElementById('authModal')?.classList.add('hidden'));
document.getElementById('authModal')?.addEventListener('click', (e) => {
    if (e.target && e.target.id === 'authModal') {
        document.getElementById('authModal')?.classList.add('hidden');
    }
});
document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
        document.getElementById('authModal')?.classList.add('hidden');
    }
});

document.getElementById('googleSignInBtn')?.addEventListener('click', () => {
    signInWithGoogleAccount({ forceChooser: isGoogleUser() });
});
document.getElementById('googleReconnectBtn')?.addEventListener('click', () => {
    signInWithGoogleAccount({ prompt: '' });
});
document.getElementById('googleSyncNowBtn')?.addEventListener('click', () => {
    syncWorkspaceWithGoogle({ silent: false, forceDirection: 'auto', reason: 'manual' });
});
document.getElementById('googlePushNowBtn')?.addEventListener('click', () => {
    forcePushToGoogleDrive();
});
document.getElementById('googlePullNowBtn')?.addEventListener('click', () => {
    forcePullFromGoogleDrive();
});
document.getElementById('authSignOutBtn')?.addEventListener('click', () => signOutAccount());

document.querySelector('#googleClientIdDetails > summary')?.addEventListener('click', () => {
    const det = document.getElementById('googleClientIdDetails');
    if (det) det.dataset.userToggled = '1';
});
document.getElementById('saveGoogleClientIdBtn')?.addEventListener('click', () => {
    const raw = (document.getElementById('googleClientIdInput')?.value || '').trim();
    if (!raw) {
        setGoogleClientId('');
        return showToast('Đã xóa Google Client ID');
    }
    if (!raw.includes('.apps.googleusercontent.com')) {
        return showToast('Client ID phải kết thúc bằng .apps.googleusercontent.com');
    }
    setGoogleClientId(raw);
    showToast('Đã lưu Google Client ID! Bấm Đăng nhập để kết nối Google Drive.');
});
document.getElementById('clearGoogleClientIdBtn')?.addEventListener('click', () => {
    const cidInput = document.getElementById('googleClientIdInput');
    if (cidInput) cidInput.value = '';
    setGoogleClientId('');
    showToast('Đã xóa Google Client ID');
});
document.getElementById('copyOriginBtn')?.addEventListener('click', () => {
    if (isFileProtocol()) {
        return showToast('Bạn đang mở bằng file:// — cần chạy http://localhost hoặc HTTPS trước');
    }
    copyTextWithFallback(window.location.origin, 'Đã sao chép Origin: ' + window.location.origin);
});
document.getElementById('copyMobileLinkBtn')?.addEventListener('click', () => {
    if (isFileProtocol()) {
        return showToast('Hãy deploy lên HTTPS (GitHub Pages / Vercel / Cloudflare Pages) trước khi tạo link điện thoại');
    }
    const cid = getGoogleClientId();
    if (!cid || !cid.includes('.apps.googleusercontent.com')) {
        return showToast('Hãy lưu Google Client ID trước khi tạo link mở nhanh');
    }
    const shareUrl = `${window.location.origin}${window.location.pathname}?google_client_id=${encodeURIComponent(cid)}`;
    copyTextWithFallback(shareUrl, 'Đã sao chép link kèm Client ID cho điện thoại!');
});

document.getElementById('offlineProfileBtn')?.addEventListener('click', () => signInOfflineGoogleProfile());
document.getElementById('exportProfileBtn')?.addEventListener('click', () => exportUserProfileBackup());
document.getElementById('importProfileInput')?.addEventListener('change', e => {
    importUserProfileBackup(e.target.files?.[0]);
    e.target.value = '';
});

// Khởi tạo toàn bộ hệ thống
document.getElementById('pineCodeTextarea').value = SCRIPT_TEMPLATES.sonic_r.code;
document.getElementById('editorScriptName').value = SCRIPT_TEMPLATES.sonic_r.name;
if (typeof initWatchlistControls === 'function') initWatchlistControls();
initGoogleAuth();
refreshPersonalScriptsUI();
renderActiveIndicatorsUI();
if (window.heatmapController) window.heatmapController.syncWithActiveIndicators();
syncCurrencyControlUI();
syncSeriesButtonUI();
if (typeof updateAutoScaleUI === 'function') updateAutoScaleUI();
document.getElementById('undoActionBtn')?.addEventListener('click', () => performUndo());
document.getElementById('redoActionBtn')?.addEventListener('click', () => performRedo());
initHistoryBaseline();
resizeCanvas();
window.addEventListener('orientationchange', () => setTimeout(resizeCanvas, 120));
const shouldSnapLiveOnStart = !savedWs || savedWs.wasAtLiveEdge !== false || ((savedWs.view?.offset ?? -6) <= 2);
loadChartData(state.symbol, state.timeframe, Boolean(savedWs), { snapToLive: shouldSnapLiveOnStart, skipSave: true });
if (typeof initAutoRefreshLifecycle === 'function') initAutoRefreshLifecycle();

// Cập nhật đồng hồ đếm ngược thời gian đóng nến mỗi giây
setInterval(() => {
    if (state.candles && state.candles.length && document.visibilityState !== 'hidden') {
        renderChart();
    }
}, 1000);
