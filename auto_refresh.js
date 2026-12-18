// =========================================================================
// MODULE TỰ ĐỘNG LÀM TƯƠI & ĐỒNG BỘ BIỂU ĐỒ KHI MỞ LẠI ỨNG DỤNG (DESKTOP & MOBILE)
// Hỗ trợ: Mở lại sau khi tắt tab/app, mở khóa màn hình điện thoại, chuyển ứng dụng
// nền (background/foreground), khôi phục bfcache, Android WebView/APK & mất mạng
// =========================================================================
window.lastChartWsTickAt = 0;
window.lastWlWsTickAt = 0;
window.lastFxFetchAt = 0;

const appLifecycle = {
    hiddenAt: 0,
    lastResumeSyncAt: 0,
    isSyncing: false,
    watchdogTimer: null,
    MIN_RESUME_COOLDOWN_MS: 1000,
    STALE_STREAM_MS: 15000,
    NOTIFY_AWAY_THRESHOLD_MS: 8000
};

function setFeedSyncStatus(status, customTitle) {
    const dot = document.getElementById('feedDot');
    const btn = document.getElementById('manualRefreshBtn');
    const ico = document.getElementById('manualRefreshIcon');
    if (dot) {
        if (status === 'syncing') {
            dot.className = 'w-2 h-2 rounded-full bg-amber-400 animate-ping';
            dot.title = customTitle || 'Đang đồng bộ dữ liệu mới nhất...';
        } else if (status === 'offline') {
            dot.className = 'w-2 h-2 rounded-full bg-tv-down';
            dot.title = customTitle || 'Mất kết nối — Đang thử kết nối lại...';
        } else {
            dot.className = 'w-2 h-2 rounded-full bg-tv-up live-dot';
            dot.title = customTitle || 'Kết nối thời gian thực (LIVE)';
        }
    }
    if (ico) {
        ico.classList.toggle('animate-spin', status === 'syncing');
    }
    if (btn && customTitle) {
        btn.title = customTitle;
    }
}

async function performFullLiveRefresh(opts = {}) {
    const {
        reason = 'manual',
        awayMs = 0,
        showNotification = false,
        forceSnapToLive = false
    } = opts;

    if (appLifecycle.isSyncing) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        setFeedSyncStatus('offline', 'Không có kết nối Internet');
        return;
    }

    appLifecycle.isSyncing = true;
    appLifecycle.lastResumeSyncAt = Date.now();
    setFeedSyncStatus('syncing', 'Đang cập nhật dữ liệu nến & giá hiện tại...');

    try {
        // 1. Cập nhật kích thước khung vẽ nếu màn hình xoay hoặc thanh địa chỉ mobile thay đổi
        if (typeof resizeCanvas === 'function') {
            resizeCanvas();
        }

        // 2. Xác định xem người dùng có đang theo dõi sát nến hiện tại hay không
        const wasWatchingLiveEdge = forceSnapToLive || (state.view && state.view.offset <= 2);

        // 3. Tải lại toàn bộ dữ liệu nến mới nhất từ REST API + kết nối lại WebSocket biểu đồ
        let chartLoadResult = { restOk: false, stale: false };
        if (typeof loadChartData === 'function') {
            chartLoadResult = (await loadChartData(state.symbol, state.timeframe, true, {
                silentRefresh: true,
                snapToLive: wasWatchingLiveEdge,
                skipSave: true
            })) || { restOk: false, stale: false };
        }

        // 4. Cập nhật lại toàn bộ bảng danh sách theo dõi (Watchlist) & WebSocket ticker
        if (typeof syncWatchlistFeed === 'function') {
            await syncWatchlistFeed();
        }

        // 4b. Tự phục hồi kết nối Order Book Heatmap L2 nếu đang bật
        if (window.heatmapController && typeof window.heatmapController.ensureConnected === 'function') {
            window.heatmapController.ensureConnected(reason === 'manual_click' || reason === 'online' || awayMs >= 10000);
        }

        // 5. Cập nhật tỷ giá quy đổi tiền tệ nếu đã quá 10 phút
        if (typeof fetchLiveFxRates === 'function' && (Date.now() - (window.lastFxFetchAt || 0) > 600000)) {
            fetchLiveFxRates();
        }

        // 6. Đồng bộ Cloud qua Google Drive (appDataFolder) nếu đang đăng nhập Google và token còn hạn
        if (typeof syncWorkspaceWithGoogle === 'function' && typeof isGoogleUser === 'function' && isGoogleUser() && typeof isGoogleTokenValid === 'function' && isGoogleTokenValid()) {
            syncWorkspaceWithGoogle({ silent: true, forceDirection: 'auto', reason: 'refresh' });
        }

        const wsOpen = typeof wsStream !== 'undefined' && wsStream && wsStream.readyState === WebSocket.OPEN;
        const wsConnecting = typeof wsStream !== 'undefined' && wsStream && wsStream.readyState === WebSocket.CONNECTING;
        if (chartLoadResult.restOk || wsOpen) {
            setFeedSyncStatus('live', 'Đã cập nhật dữ liệu mới nhất');
            if (showNotification && typeof showToast === 'function') {
                showToast('Đã tự động làm tươi biểu đồ theo thời gian hiện tại');
            }
        } else if (wsConnecting) {
            setFeedSyncStatus('syncing', 'Đang kết nối lại luồng giá...');
        } else {
            setFeedSyncStatus('offline', 'Không thể cập nhật — Sẽ tự thử lại');
        }
    } catch (_) {
        setFeedSyncStatus('offline', 'Lỗi cập nhật — Sẽ tự thử lại');
    } finally {
        appLifecycle.isSyncing = false;
    }
}

function handleAppBackgrounded() {
    if (!appLifecycle.hiddenAt) {
        appLifecycle.hiddenAt = Date.now();
    }
    if (typeof saveWorkspaceState === 'function') {
        saveWorkspaceState();
    }
    if (typeof flushPendingCloudSync === 'function') {
        flushPendingCloudSync({ keepalive: true });
    }
}

function handleAppResume(reason) {
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;

    const now = Date.now();
    if (now - appLifecycle.lastResumeSyncAt < appLifecycle.MIN_RESUME_COOLDOWN_MS) {
        return;
    }

    const awayMs = appLifecycle.hiddenAt ? (now - appLifecycle.hiddenAt) : 0;
    appLifecycle.hiddenAt = 0;

    const chartWsDead = (typeof wsStream === 'undefined') || !wsStream || wsStream.readyState !== WebSocket.OPEN;
    const hasWl = Array.isArray(state?.watchlist) && state.watchlist.length > 0;
    const wlWsDead = hasWl && (typeof wlTickerSocket !== 'undefined') && (!wlTickerSocket || wlTickerSocket.readyState !== WebSocket.OPEN);
    const streamStale = (now - (window.lastChartWsTickAt || 0)) >= 4000;
    const wasAway = awayMs >= 1200 || reason === 'bfcache_restore' || reason === 'online' || reason === 'resume';

    if (wasAway || chartWsDead || wlWsDead || streamStale) {
        performFullLiveRefresh({
            reason,
            awayMs,
            showNotification: awayMs >= appLifecycle.NOTIFY_AWAY_THRESHOLD_MS
        });
    } else if (typeof renderChart === 'function') {
        renderChart();
    }
}

function initAutoRefreshLifecycle() {
    // 1. Chuyển tab / Tạm đóng trình duyệt / Khóa màn hình điện thoại
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') {
            handleAppBackgrounded();
        } else if (document.visibilityState === 'visible') {
            handleAppResume('visibilitychange');
        }
    });

    // 2. Mở lại trang từ bộ nhớ đệm (bfcache) trên Safari iOS / Chrome Android / Desktop
    window.addEventListener('pageshow', (e) => {
        handleAppResume(e.persisted ? 'bfcache_restore' : 'pageshow');
    });

    // 3. Lưu mốc thời gian ngay trước khi tạm đóng / đóng băng ứng dụng
    window.addEventListener('pagehide', handleAppBackgrounded);
    document.addEventListener('freeze', handleAppBackgrounded);

    // 4. Quay lại cửa sổ ứng dụng trên máy tính hoặc WebView trên điện thoại
    window.addEventListener('focus', () => {
        handleAppResume('focus');
    });

    // 5. Sự kiện Cordova / Capacitor / Android APK WebView khi mở lại từ nền
    document.addEventListener('resume', () => {
        handleAppResume('resume');
    });

    // 6. Khi thiết bị có mạng trở lại (chuyển Wi-Fi / 4G / tắt chế độ máy bay)
    window.addEventListener('online', () => {
        handleAppResume('online');
    });
    window.addEventListener('offline', () => {
        setFeedSyncStatus('offline', 'Thiết bị đang ngoại tuyến (Offline)');
    });

    // 7. Nút làm tươi thủ công trên thanh công cụ trên cùng
    document.getElementById('manualRefreshBtn')?.addEventListener('click', () => {
        performFullLiveRefresh({
            reason: 'manual_click',
            showNotification: true,
            forceSnapToLive: true
        });
    });

    // 8. Bộ giám sát kết nối WebSocket (Watchdog mỗi 5 giây khi ứng dụng đang mở)
    if (appLifecycle.watchdogTimer) clearInterval(appLifecycle.watchdogTimer);
    appLifecycle.watchdogTimer = setInterval(() => {
        if (document.visibilityState === 'hidden') return;
        if (typeof navigator !== 'undefined' && navigator.onLine === false) {
            setFeedSyncStatus('offline', 'Không có kết nối mạng');
            return;
        }
        const now = Date.now();
        const chartWsClosed = (typeof wsStream === 'undefined') || !wsStream || wsStream.readyState !== WebSocket.OPEN;
        const chartWsStalled = window.lastChartWsTickAt > 0 && (now - window.lastChartWsTickAt > appLifecycle.STALE_STREAM_MS);

        if (chartWsClosed || chartWsStalled) {
            performFullLiveRefresh({
                reason: 'watchdog_reconnect',
                showNotification: false
            });
        }
    }, 5000);
}
