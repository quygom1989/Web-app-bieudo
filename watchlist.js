// Module Danh sách theo dõi (Watchlist) chuẩn TradingView: Ẩn/Hiện, Kéo giãn độ rộng, Live Ticker, Cờ đánh dấu, Sắp xếp
const FLAG_CYCLE = [null, 'red', 'orange', 'green', 'blue'];
const FLAG_HEX = {
    red: '#f23645',
    orange: '#ff9800',
    green: '#089981',
    blue: '#2962ff'
};

let wlTickerSocket = null;
let wlSyncSeq = 0;
let isResizingWatchlist = false;

function isMobileWatchlistMode() {
    return window.innerWidth < 768;
}

function applyWatchlistLayout() {
    const sidebar = document.getElementById('watchlistSidebar');
    const resizer = document.getElementById('watchlistResizer');
    const backdrop = document.getElementById('watchlistBackdrop');
    const toggleBtn = document.getElementById('toggleWatchlistBtn');
    if (!sidebar || !resizer) return;

    const vis = state.watchlistVisible !== false;
    const isMobile = isMobileWatchlistMode();

    sidebar.classList.toggle('hidden', !vis);
    if (isMobile) {
        resizer.classList.add('hidden');
        if (backdrop) backdrop.classList.toggle('hidden', !vis);
        sidebar.style.width = vis ? 'min(86vw, 310px)' : '';
    } else {
        if (backdrop) backdrop.classList.add('hidden');
        resizer.classList.toggle('hidden', !vis);
        if (vis) {
            const w = Math.min(520, Math.max(200, Number(state.watchlistWidth) || 268));
            sidebar.style.width = `${w}px`;
        }
    }

    if (toggleBtn) {
        toggleBtn.className = vis
            ? 'flex items-center space-x-1.5 px-2.5 py-1.5 rounded-lg bg-tv-active/20 hover:bg-tv-hover border border-tv-active/60 text-tv-active text-xs font-semibold shrink-0 transition-colors'
            : 'flex items-center space-x-1.5 px-2.5 py-1.5 rounded-lg bg-tv-bg hover:bg-tv-hover border border-tv-border text-tv-muted hover:text-white text-xs font-semibold shrink-0 transition-colors';
    }

    if (typeof resizeCanvas === 'function') {
        requestAnimationFrame(() => resizeCanvas());
    }
}

function toggleWatchlistPanel(forceState) {
    state.watchlistVisible = forceState !== undefined ? Boolean(forceState) : !state.watchlistVisible;
    saveWorkspaceState();
    applyWatchlistLayout();
}

function initWatchlistResizer() {
    const resizer = document.getElementById('watchlistResizer');
    const sidebar = document.getElementById('watchlistSidebar');
    if (!resizer || !sidebar) return;

    let startX = 0;
    let startWidth = 268;

    const onMouseMove = (e) => {
        if (!isResizingWatchlist) return;
        const dx = startX - e.clientX;
        const maxW = Math.min(540, Math.floor(window.innerWidth * 0.55));
        const newW = Math.min(maxW, Math.max(200, startWidth + dx));
        state.watchlistWidth = newW;
        sidebar.style.width = `${newW}px`;
        if (typeof resizeCanvas === 'function') resizeCanvas();
    };

    const onMouseUp = () => {
        if (!isResizingWatchlist) return;
        isResizingWatchlist = false;
        document.body.style.cursor = '';
        document.body.style.userSelect = '';
        resizer.classList.remove('bg-tv-active');
        saveWorkspaceState();
        if (typeof resizeCanvas === 'function') resizeCanvas();
    };

    resizer.addEventListener('mousedown', (e) => {
        e.preventDefault();
        isResizingWatchlist = true;
        startX = e.clientX;
        startWidth = sidebar.getBoundingClientRect().width || state.watchlistWidth || 268;
        document.body.style.cursor = 'col-resize';
        document.body.style.userSelect = 'none';
        resizer.classList.add('bg-tv-active');
    });

    // Hỗ trợ kéo trên màn hình cảm ứng
    resizer.addEventListener('touchstart', (e) => {
        if (!e.touches.length) return;
        isResizingWatchlist = true;
        startX = e.touches[0].clientX;
        startWidth = sidebar.getBoundingClientRect().width || state.watchlistWidth || 268;
    }, { passive: true });

    window.addEventListener('touchmove', (e) => {
        if (!isResizingWatchlist || !e.touches.length) return;
        const dx = startX - e.touches[0].clientX;
        const maxW = Math.min(540, Math.floor(window.innerWidth * 0.65));
        const newW = Math.min(maxW, Math.max(200, startWidth + dx));
        state.watchlistWidth = newW;
        sidebar.style.width = `${newW}px`;
        if (typeof resizeCanvas === 'function') resizeCanvas();
    }, { passive: true });

    window.addEventListener('touchend', onMouseUp);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);

    // Nhấp đúp vào thanh kéo để đưa độ rộng về mặc định 268px
    resizer.addEventListener('dblclick', () => {
        state.watchlistWidth = 268;
        sidebar.style.width = '268px';
        saveWorkspaceState();
        if (typeof resizeCanvas === 'function') resizeCanvas();
        showToast('Đã đặt lại độ rộng danh sách theo dõi');
    });
}

function getWatchlistDisplayKeys() {
    let keys = (state.watchlist || []).filter(k => ASSETS[k]);

    // Lọc theo cờ màu nếu đang bật
    if (state.watchlistFilterFlag && state.watchlistFilterFlag !== 'all') {
        keys = keys.filter(k => state.watchlistFlags[k] === state.watchlistFilterFlag);
    }

    // Sắp xếp theo cột
    const sortMode = state.watchlistSort || 'custom';
    if (sortMode !== 'custom') {
        const [field, dir] = sortMode.split(':');
        const mult = dir === 'asc' ? 1 : -1;
        keys = [...keys].sort((a, b) => {
            if (field === 'symbol') {
                return ASSETS[a].ticker.localeCompare(ASSETS[b].ticker) * mult;
            }
            const ta = state.tickers[a] || { price: ASSETS[a].basePrice, changePct: 0 };
            const tb = state.tickers[b] || { price: ASSETS[b].basePrice, changePct: 0 };
            if (field === 'price') return (ta.price - tb.price) * mult;
            if (field === 'changePct') return (ta.changePct - tb.changePct) * mult;
            return 0;
        });
    }
    return keys;
}

function updateWatchlistDetailCard() {
    const sym = state.symbol;
    const asset = ASSETS[sym];
    if (!asset) return;
    const tk = state.tickers[sym] || {
        price: asset.basePrice,
        change: 0,
        changePct: 0,
        high: asset.basePrice * 1.015,
        low: asset.basePrice * 0.985
    };
    const isUp = tk.changePct >= 0;

    const badgeEl = document.getElementById('wlDetailBadge');
    if (badgeEl) {
        badgeEl.textContent = asset.badge;
        badgeEl.style.color = asset.color;
    }
    const tickerEl = document.getElementById('wlDetailTicker');
    if (tickerEl) tickerEl.textContent = asset.ticker;
    const nameEl = document.getElementById('wlDetailName');
    if (nameEl) nameEl.textContent = asset.name;
    const catEl = document.getElementById('wlDetailCategory');
    if (catEl) catEl.textContent = asset.category || 'MARKET';
    const priceEl = document.getElementById('wlDetailPrice');
    if (priceEl) {
        priceEl.textContent = fmtPrice(tk.price, asset.decimals);
        priceEl.className = `text-sm font-extrabold ${isUp ? 'text-tv-up' : 'text-tv-down'}`;
    }
    const chgEl = document.getElementById('wlDetailChange');
    if (chgEl) {
        const sign = isUp ? '+' : '';
        chgEl.textContent = `${sign}${fmtPrice(tk.change, asset.decimals)} (${sign}${tk.changePct.toFixed(2)}%)`;
        chgEl.className = `text-[11px] font-semibold ${isUp ? 'text-tv-up' : 'text-tv-down'}`;
    }
    const hiEl = document.getElementById('wlDetailHigh');
    if (hiEl) hiEl.textContent = fmtPrice(tk.high, asset.decimals);
    const loEl = document.getElementById('wlDetailLow');
    if (loEl) loEl.textContent = fmtPrice(tk.low, asset.decimals);

    // Đồng bộ luôn chỉ số % trên thanh Header chính
    const hdrChg = document.getElementById('headerChange');
    if (hdrChg) {
        const sign = isUp ? '+' : '';
        hdrChg.textContent = `${sign}${tk.changePct.toFixed(2)}%`;
        hdrChg.className = `text-[11px] font-semibold ${isUp ? 'text-tv-up' : 'text-tv-down'}`;
    }
}

function renderWatchlist() {
    const container = document.getElementById('watchlistItems');
    if (!container) return;

    const totalCount = (state.watchlist || []).filter(k => ASSETS[k]).length;
    const countBadge = document.getElementById('watchlistCountBadge');
    if (countBadge) countBadge.textContent = totalCount;

    // Cập nhật trạng thái nút lọc cờ
    document.querySelectorAll('#watchlistFlagFilters button[data-flag]').forEach(btn => {
        const active = (state.watchlistFilterFlag || 'all') === btn.dataset.flag;
        btn.classList.toggle('ring-1', active);
        btn.classList.toggle('ring-tv-active', active);
        if (btn.dataset.flag === 'all') {
            btn.className = active
                ? 'px-1.5 py-0.5 rounded bg-tv-active/20 text-tv-active font-bold'
                : 'px-1.5 py-0.5 rounded text-tv-muted hover:text-white';
        }
    });

    // Cập nhật mũi tên sắp xếp trên header cột
    ['symbol', 'price', 'changePct'].forEach(col => {
        const ind = document.getElementById(`sortInd_${col}`);
        if (!ind) return;
        const [f, d] = (state.watchlistSort || 'custom').split(':');
        ind.textContent = f === col ? (d === 'asc' ? '▲' : '▼') : '';
    });

    const keys = getWatchlistDisplayKeys();
    if (!keys.length) {
        container.innerHTML = `<div class="p-4 text-center text-[11px] text-tv-muted space-y-2">
            <div>Không có mã nào khớp bộ lọc.</div>
            <button id="emptyAddWlBtn" class="px-2.5 py-1 rounded bg-tv-active/20 text-tv-active font-semibold hover:bg-tv-active hover:text-white">+ Thêm mã mới</button>
        </div>`;
        const b = document.getElementById('emptyAddWlBtn');
        if (b) b.onclick = () => openSymbolModal(true);
        updateWatchlistDetailCard();
        return;
    }

    container.innerHTML = keys.map(k => {
        const a = ASSETS[k];
        const tk = state.tickers[k] || { price: a.basePrice, change: 0, changePct: 0 };
        const isSelected = state.symbol === k;
        const isUp = tk.changePct >= 0;
        const flag = state.watchlistFlags[k] || null;
        const flagCol = flag ? FLAG_HEX[flag] : 'transparent';
        const sign = isUp ? '+' : '';

        return `<div data-wl-sym="${k}" class="group relative grid grid-cols-12 items-center px-2.5 py-2 text-xs cursor-pointer transition-colors ${isSelected ? 'bg-tv-active/15 border-l-2 border-l-tv-active' : 'hover:bg-tv-hover/80'}">
            <div class="col-span-5 flex items-center space-x-1.5 min-w-0 pr-1">
                <button data-flag-sym="${k}" title="Đổi màu cờ đánh dấu" class="w-3 h-3 rounded-sm border ${flag ? 'border-transparent' : 'border-tv-border group-hover:border-tv-muted'} shrink-0 flex items-center justify-center" style="background:${flagCol}">
                </button>
                <span class="w-4 h-4 rounded-full text-[9px] font-bold flex items-center justify-center shrink-0 bg-tv-bg border border-tv-border/70" style="color:${a.color}">${a.badge}</span>
                <div class="min-w-0">
                    <div class="font-bold text-white truncate leading-tight">${a.ticker}</div>
                    <div class="text-[9px] text-tv-muted truncate leading-tight">${a.category || ''}</div>
                </div>
            </div>
            <div class="col-span-4 text-right font-mono text-[11px] font-semibold text-white tabular-nums truncate">
                ${fmtPrice(tk.price, a.decimals)}
            </div>
            <div class="col-span-3 text-right font-mono text-[11px] font-bold tabular-nums ${isUp ? 'text-tv-up' : 'text-tv-down'}">
                ${sign}${tk.changePct.toFixed(2)}%
            </div>
            <button data-rm-wl="${k}" title="Xóa khỏi danh sách theo dõi" class="hidden group-hover:flex items-center justify-center absolute right-1 top-1/2 -translate-y-1/2 w-5 h-5 rounded bg-tv-panel border border-tv-border text-tv-muted hover:text-tv-down shadow">
                <i data-lucide="x" class="w-3 h-3"></i>
            </button>
        </div>`;
    }).join('');

    // Gắn sự kiện click từng dòng, đổi cờ, xóa mã
    container.querySelectorAll('div[data-wl-sym]').forEach(row => {
        row.onclick = (e) => {
            if (e.target.closest('button[data-flag-sym]') || e.target.closest('button[data-rm-wl]')) return;
            const sym = row.dataset.wlSym;
            loadChartData(sym, state.timeframe);
            renderWatchlist();
            if (isMobileWatchlistMode()) {
                toggleWatchlistPanel(false);
            }
        };
    });

    container.querySelectorAll('button[data-flag-sym]').forEach(btn => {
        btn.onclick = (e) => {
            e.stopPropagation();
            const sym = btn.dataset.flagSym;
            const cur = state.watchlistFlags[sym] || null;
            const next = FLAG_CYCLE[(FLAG_CYCLE.indexOf(cur) + 1) % FLAG_CYCLE.length];
            if (next) state.watchlistFlags[sym] = next;
            else delete state.watchlistFlags[sym];
            saveWorkspaceState();
            renderWatchlist();
        };
    });

    container.querySelectorAll('button[data-rm-wl]').forEach(btn => {
        btn.onclick = (e) => {
            e.stopPropagation();
            const sym = btn.dataset.rmWl;
            state.watchlist = state.watchlist.filter(x => x !== sym);
            saveWorkspaceState();
            renderWatchlist();
            syncWatchlistFeed();
            showToast(`Đã xóa ${ASSETS[sym]?.ticker || sym} khỏi danh sách`);
        };
    });

    window.lucide && lucide.createIcons();
    updateWatchlistDetailCard();
}

function toggleWatchlistSymbol(sym) {
    if (!ASSETS[sym]) return;
    const exists = state.watchlist.includes(sym);
    if (exists) {
        state.watchlist = state.watchlist.filter(x => x !== sym);
        showToast(`Đã bỏ theo dõi ${ASSETS[sym].ticker}`);
    } else {
        state.watchlist.push(sym);
        showToast(`Đã thêm ${ASSETS[sym].ticker} vào danh sách theo dõi`);
    }
    saveWorkspaceState();
    renderWatchlist();
    syncWatchlistFeed();
}

// Kết nối dữ liệu giá & % thay đổi 24h thời gian thực cho toàn bộ danh sách theo dõi
async function syncWatchlistFeed() {
    const seq = ++wlSyncSeq;
    const keys = (state.watchlist || []).filter(k => ASSETS[k]);
    if (!keys.length) {
        if (wlTickerSocket) {
            try { wlTickerSocket.onclose = null; wlTickerSocket.onerror = null; wlTickerSocket.close(); } catch (_) {}
            wlTickerSocket = null;
        }
        return;
    }

    // 1. Lấy snapshot 24hr ticker qua Binance REST API (không dùng cache cũ)
    try {
        const syms = [...new Set(keys.map(k => ASSETS[k].binanceSym))];
        const url = `https://api.binance.com/api/v3/ticker/24hr?symbols=${encodeURIComponent(JSON.stringify(syms))}`;
        const res = typeof fetchNoCacheWithRetry === 'function'
            ? await fetchNoCacheWithRetry(url, 3, 500)
            : await fetch(url, { cache: 'no-store' });
        if (seq !== wlSyncSeq) return;
        if (res && res.ok) {
            const arr = await res.json();
            if (seq !== wlSyncSeq) return;
            const byBin = {};
            if (Array.isArray(arr)) arr.forEach(item => { byBin[item.symbol] = item; });
            keys.forEach(k => {
                const info = byBin[ASSETS[k].binanceSym];
                if (info) {
                    state.tickers[k] = {
                        price: parseFloat(info.lastPrice),
                        change: parseFloat(info.priceChange),
                        changePct: parseFloat(info.priceChangePercent),
                        high: parseFloat(info.highPrice),
                        low: parseFloat(info.lowPrice)
                    };
                }
            });
            renderWatchlist();
        }
    } catch (_) {}

    if (seq !== wlSyncSeq) return;

    // 2. Mở WebSocket combined ticker stream cho tất cả các mã đang theo dõi
    if (wlTickerSocket) {
        try { wlTickerSocket.onclose = null; wlTickerSocket.onerror = null; wlTickerSocket.close(); } catch (_) {}
        wlTickerSocket = null;
    }
    try {
        const streams = [...new Set(keys.map(k => `${ASSETS[k].binanceSym.toLowerCase()}@ticker`))].join('/');
        const sock = new WebSocket(`wss://stream.binance.com:9443/stream?streams=${streams}`);
        wlTickerSocket = sock;
        sock.onopen = () => {
            if (wlTickerSocket === sock && seq === wlSyncSeq) window.lastWlWsTickAt = Date.now();
        };
        sock.onmessage = (ev) => {
            if (wlTickerSocket !== sock || seq !== wlSyncSeq) return;
            window.lastWlWsTickAt = Date.now();
            let d = null;
            try { d = JSON.parse(ev.data)?.data; } catch (_) { return; }
            if (!d || !d.s) return;
            const matchedKeys = Object.keys(ASSETS).filter(k => ASSETS[k].binanceSym === d.s);
            if (!matchedKeys.length) return;
            matchedKeys.forEach(k => {
                state.tickers[k] = {
                    price: parseFloat(d.c),
                    change: parseFloat(d.p),
                    changePct: parseFloat(d.P),
                    high: parseFloat(d.h),
                    low: parseFloat(d.l)
                };
            });
            renderWatchlist();
        };
        sock.onclose = () => {
            if (wlTickerSocket === sock) wlTickerSocket = null;
        };
        sock.onerror = () => {
            if (wlTickerSocket === sock) wlTickerSocket = null;
        };
    } catch (_) {}
}

function initWatchlistControls() {
    const toggleBtn = document.getElementById('toggleWatchlistBtn');
    const closeBtn = document.getElementById('closeWatchlistSidebarBtn');
    const addBtn = document.getElementById('addWatchlistSymbolBtn');

    const backdrop = document.getElementById('watchlistBackdrop');
    if (toggleBtn) toggleBtn.onclick = () => toggleWatchlistPanel();
    if (closeBtn) closeBtn.onclick = () => toggleWatchlistPanel(false);
    if (backdrop) backdrop.onclick = () => toggleWatchlistPanel(false);
    if (addBtn) addBtn.onclick = () => openSymbolModal(true);
    window.addEventListener('resize', () => applyWatchlistLayout());

    // Bộ lọc cờ
    document.querySelectorAll('#watchlistFlagFilters button[data-flag]').forEach(btn => {
        btn.onclick = () => {
            state.watchlistFilterFlag = btn.dataset.flag;
            saveWorkspaceState();
            renderWatchlist();
        };
    });

    // Sắp xếp theo cột
    document.querySelectorAll('#watchlistSidebar button[data-sort]').forEach(btn => {
        btn.onclick = () => {
            const col = btn.dataset.sort;
            const [curCol, curDir] = (state.watchlistSort || 'custom').split(':');
            if (curCol !== col) state.watchlistSort = `${col}:desc`;
            else if (curDir === 'desc') state.watchlistSort = `${col}:asc`;
            else state.watchlistSort = 'custom';
            saveWorkspaceState();
            renderWatchlist();
        };
    });

    initWatchlistResizer();
    applyWatchlistLayout();
    renderWatchlist();
    syncWatchlistFeed();
}
