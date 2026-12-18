// =========================================================================
// MODULE: HeatmapController.js — ĐIỀU PHỐI HEATMAP, UI & ĐỒNG BỘ INDICATORS
// =========================================================================
class HeatmapController {
    constructor() {
        this.engine = new OrderBookEngine({
            maxSnapshots: 220,
            snapshotIntervalMs: 650,
            onUpdate: () => this.requestRender()
        });
        this.renderer = new HeatmapRenderer();
        this.config = {
            enabled: false,
            opacity: 78,
            cutoffPct: 12,
            tickMult: 2,
            showDomLadder: true,
            showWallLabels: true,
            showHistory: true,
            showHud: true,
            domWidth: 88,
            colorMode: 'MMT Thermal'
        };
        this._rafPending = false;
        this._lastResolvedSym = '';
        this._lastBtnActive = null;
    }

    _numOr(val, fallback, min, max) {
        if (val === undefined || val === null || val === '') return fallback;
        const n = Number(val);
        if (!Number.isFinite(n)) return fallback;
        return Math.max(min, Math.min(max, n));
    }

    _setToolbarBtnActive(btn, active) {
        if (!btn || this._lastBtnActive === active) return;
        this._lastBtnActive = active;
        if (active) {
            btn.classList.remove('text-tv-muted', 'border-tv-border');
            btn.classList.add('text-amber-400', 'bg-amber-500/15', 'border-amber-500/40');
        } else {
            btn.classList.remove('text-amber-400', 'bg-amber-500/15', 'border-amber-500/40');
            btn.classList.add('text-tv-muted', 'border-tv-border');
        }
    }

    _getAppState() {
        return window.state || (typeof state !== 'undefined' ? state : null);
    }

    _getScriptTemplates() {
        return window.SCRIPT_TEMPLATES || (typeof SCRIPT_TEMPLATES !== 'undefined' ? SCRIPT_TEMPLATES : null);
    }

    isHeatmapIndicatorObj(ind) {
        if (!ind) return false;
        const code = String(ind.code || '');
        const name = String(ind.name || '');
        return /@ob_heatmap_v2\s*=\s*true|@mmt_v3\s*=\s*true|@heatmap_plugin\s*=\s*true/i.test(code)
            || /Order\s*Book\s*Heatmap|OB\s*Heatmap/i.test(code)
            || /Order\s*Book\s*Heatmap|OB\s*Heatmap/i.test(name);
    }

    requestRender() {
        if (!this.config.enabled || this._rafPending) return;
        if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
        this._rafPending = true;
        requestAnimationFrame(() => {
            this._rafPending = false;
            if (typeof renderChart === 'function') {
                renderChart();
            }
        });
    }

    // Đồng bộ trạng thái bật/tắt & tham số từ state.activeIndicators (Pine Editor / Legend / Cài đặt)
    syncWithActiveIndicators() {
        const activeList = this._getAppState()?.activeIndicators || [];
        const heatmapInd = activeList.find(ind => this.isHeatmapIndicatorObj(ind));

        const btn = document.getElementById('btnOrderBookHeatmap');
        if (!heatmapInd) {
            if (this.config.enabled || this._lastResolvedSym) {
                this.config.enabled = false;
                this.engine.disconnect();
                this._lastResolvedSym = '';
            }
            this._setToolbarBtnActive(btn, false);
            return;
        }

        const isVisible = heatmapInd.visible !== false;
        const p = heatmapInd.params || {};

        this.config.enabled = isVisible;
        this.config.opacity = this._numOr(p.opacity, 78, 5, 100);
        this.config.cutoffPct = this._numOr(p.cutoffPct, 12, 0, 100);
        this.config.tickMult = this._numOr(p.tickMult, 2, 1, 50);
        this.engine.tickMultiplier = this.config.tickMult;
        this.config.domWidth = this._numOr(p.domWidth, 88, 60, 160);
        this.config.showDomLadder = p.showDomLadder !== undefined ? Boolean(p.showDomLadder) : true;
        this.config.showWallLabels = p.showWallLabels !== undefined ? Boolean(p.showWallLabels) : true;
        this.config.showHistory = p.showHistory !== undefined ? Boolean(p.showHistory) : true;
        this.config.showHud = p.showHud !== undefined ? Boolean(p.showHud) : true;
        this.config.colorMode = p.colorMode !== undefined ? String(p.colorMode) : 'MMT Thermal';

        this._setToolbarBtnActive(btn, isVisible);

        const curRawSym = this._getAppState()?.symbol || 'CRYPTO:BTCUSD';
        const resolvedSym = this.engine.resolveBinanceSymbol(curRawSym);

        if (isVisible) {
            // Chỉ kết nối khi đổi mã hoặc chưa khởi tạo engine (không reset liên tục mỗi frame!)
            if (this._lastResolvedSym !== resolvedSym || !this.engine.symbol) {
                this._lastResolvedSym = resolvedSym;
                this.engine.connect(curRawSym);
            }
        } else {
            if (this._lastResolvedSym) {
                this.engine.disconnect();
                this._lastResolvedSym = '';
            }
        }
    }

    toggleHeatmapIndicator() {
        const st = this._getAppState();
        if (!st) return;
        const activeList = st.activeIndicators || [];
        const existing = activeList.find(ind => this.isHeatmapIndicatorObj(ind));

        if (existing) {
            existing.visible = existing.visible === false ? true : false;
            if (typeof saveWorkspaceState === 'function') saveWorkspaceState();
            if (typeof pushUndoSnapshot === 'function') pushUndoSnapshot();
            if (typeof renderActiveIndicatorsUI === 'function') renderActiveIndicatorsUI();
            this.syncWithActiveIndicators();
            if (typeof renderChart === 'function') renderChart();
            if (typeof showToast === 'function') {
                showToast(existing.visible ? 'Đã bật Order Book Heatmap & DOM' : 'Đã ẩn Order Book Heatmap');
            }
            return;
        }

        const tpl = this._getScriptTemplates()?.orderbook_heatmap;
        if (tpl && typeof addIndicator === 'function') {
            addIndicator(tpl.name, tpl.code);
            this.syncWithActiveIndicators();
        } else {
            this.config.enabled = !this.config.enabled;
            if (this.config.enabled) {
                const curRawSym = st.symbol || 'CRYPTO:BTCUSD';
                this._lastResolvedSym = this.engine.resolveBinanceSymbol(curRawSym);
                this.engine.connect(curRawSym);
            } else {
                this.engine.disconnect();
                this._lastResolvedSym = '';
            }
            if (typeof renderChart === 'function') renderChart();
        }
    }

    onSymbolOrTimeframeChanged(symbol, refPrice = undefined) {
        this.syncWithActiveIndicators();
        if (!this.config.enabled) return;
        const rawSym = symbol || this._getAppState()?.symbol || 'CRYPTO:BTCUSD';
        const resolvedSym = this.engine.resolveBinanceSymbol(rawSym);
        this._lastResolvedSym = resolvedSym;
        this.engine.connect(rawSym, refPrice);
    }

    ensureConnected(forceReconnect = false) {
        this.syncWithActiveIndicators();
        if (!this.config.enabled) return;
        const eng = this.engine;
        const rawSym = this._getAppState()?.symbol || 'CRYPTO:BTCUSD';
        const isDead = !eng.isLiveSocketOpen() || eng.isFallback;
        if (forceReconnect || isDead) {
            if (forceReconnect) eng.disconnect();
            this._lastResolvedSym = eng.resolveBinanceSymbol(rawSym);
            eng.connect(rawSym);
        }
    }

    onLiveCandleTick(price) {
        if (!this.config.enabled) return;
        this.engine.updateFromLastPrice(price);
    }

    renderLayer(ctx, geom) {
        this.syncWithActiveIndicators();
        if (!this.config.enabled) return;
        this.renderer.render(ctx, geom, this.engine, this.config);
    }

    injectToolbarButton() {
        if (document.getElementById('btnOrderBookHeatmap')) return;
        const btnInd = document.getElementById('indicatorsBtn');
        if (!btnInd || !btnInd.parentElement) return;

        const btn = document.createElement('button');
        btn.id = 'btnOrderBookHeatmap';
        btn.type = 'button';
        btn.title = 'Order Book Heatmap & Liquidity Walls (MMT L2)';
        btn.className = 'flex items-center space-x-1 px-2 py-1 rounded-lg bg-tv-bg text-xs font-medium text-tv-muted hover:text-white hover:bg-tv-hover border border-tv-border transition shrink-0';
        btn.innerHTML = `
            <svg class="w-3.5 h-3.5 text-amber-400 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <rect x="3" y="4" width="18" height="3" rx="1"></rect>
                <rect x="3" y="10.5" width="13" height="3" rx="1"></rect>
                <rect x="3" y="17" width="16" height="3" rx="1"></rect>
            </svg>
            <span>Heatmap</span>
        `;
        btn.addEventListener('click', () => this.toggleHeatmapIndicator());
        this._lastBtnActive = null;
        btnInd.parentElement.insertBefore(btn, btnInd.nextSibling);
    }
}

window.heatmapController = new HeatmapController();

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => {
        window.heatmapController.injectToolbarButton();
        window.heatmapController.syncWithActiveIndicators();
    });
} else {
    window.heatmapController.injectToolbarButton();
    window.heatmapController.syncWithActiveIndicators();
}

// Tự động nối lại luồng L2 Depth khi quay lại app từ nền hoặc có mạng trở lại
document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && window.heatmapController) {
        window.heatmapController.ensureConnected(false);
    }
});
window.addEventListener('online', () => {
    if (window.heatmapController) {
        window.heatmapController.ensureConnected(true);
    }
});
