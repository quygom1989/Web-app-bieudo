// =========================================================================
// MODULE: OrderBookEngine.js — BỘ LÕI XỬ LÝ SỔ LỆNH REALTIME & LỊCH SỬ HEATMAP
// =========================================================================
class OrderBookEngine {
    constructor(options = {}) {
        this.maxSnapshots = options.maxSnapshots || 220;
        this.snapshots = [];
        this.bids = new Map();
        this.asks = new Map();
        this.lastUpdateId = 0;
        this.ws = null;
        this.symbol = '';
        this.rawSymbol = '';
        this.connected = false;
        this.isFallback = true;
        this.isSyncing = false;
        this.feedSource = 'SIM';
        this.eventBuffer = [];
        this.onUpdate = options.onUpdate || null;
        this.snapshotIntervalMs = options.snapshotIntervalMs || 650;
        this.tickMultiplier = options.tickMultiplier || 2;
        this._lastSnapAt = 0;
        this._reconnectTimer = null;
        this._destroyed = false;
        this._connectAttempt = 0;
        this.stats = {
            maxBidVol: 0, maxBidPrice: 0,
            maxAskVol: 0, maxAskPrice: 0,
            totalBidVol: 0, totalAskVol: 0,
            imbalanceRatio: 0.5,
            spoofCount: 0
        };
    }

    resolveBinanceSymbol(symbol) {
        const raw = String(symbol || (window.state || (typeof state !== 'undefined' ? state : null))?.symbol || 'CRYPTO:BTCUSD').trim();
        if (typeof ASSETS !== 'undefined' && ASSETS[raw] && ASSETS[raw].binanceSym) {
            return ASSETS[raw].binanceSym.toUpperCase();
        }
        let clean = raw.replace(/^.*:/, '').toUpperCase().replace(/[^A-Z0-9]/g, '');
        if (clean.endsWith('USD') && !clean.endsWith('USDT') && !clean.endsWith('USDC') && !clean.endsWith('BUSD')) {
            clean = clean.slice(0, -3) + 'USDT';
        }
        return clean || 'BTCUSDT';
    }

    getTickSize(price) {
        if (!price || !isFinite(price) || price <= 0) return 0.1;
        const rawStep = price * 0.00014;
        const magnitude = Math.pow(10, Math.floor(Math.log10(rawStep)));
        const norm = rawStep / magnitude;
        let mult = 1;
        if (norm >= 7.5) mult = 10;
        else if (norm >= 3.5) mult = 5;
        else if (norm >= 1.5) mult = 2;
        return Number((mult * magnitude).toPrecision(6));
    }

    _priceBucket(price, step) {
        if (!step || step <= 0) return price;
        return Number((Math.floor(price / step + 1e-9) * step).toPrecision(9));
    }

    isLiveSocketOpen() {
        return Boolean(this.ws && this.ws.readyState === WebSocket.OPEN);
    }

    connect(symbol, refPrice = undefined) {
        const rawInput = symbol || (window.state || (typeof state !== 'undefined' ? state : null))?.symbol || 'CRYPTO:BTCUSD';
        const cleanSym = this.resolveBinanceSymbol(rawInput);

        // Nếu đang kết nối đúng mã này thì không reset lại dữ liệu
        if (this.symbol === cleanSym && this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
            return;
        }

        const isNewSymbol = this.symbol !== cleanSym;
        this._cleanupSocketOnly();
        this._destroyed = false;
        this._connectAttempt++;
        const attemptId = this._connectAttempt;

        if (isNewSymbol) {
            this.symbol = cleanSym;
            this.rawSymbol = rawInput;
            this.bids.clear();
            this.asks.clear();
            this.snapshots = [];
            this.lastUpdateId = 0;
            this.isFallback = true;
            this.feedSource = 'SIM';
            // Tạo dữ liệu thanh khoản neo theo giá nến/giá tham chiếu của đúng mã mới (0ms)
            this._seedFallbackOrderBook(refPrice, true);
        }

        this.eventBuffer = [];
        this.isSyncing = true;
        this._openStreamAndSync(cleanSym, attemptId, true);
    }

    _openStreamAndSync(cleanSym, attemptId, useFutures = true) {
        if (this._destroyed || this._connectAttempt !== attemptId) return;

        const symLower = cleanSym.toLowerCase();
        const streamUrl = useFutures
            ? `wss://fstream.binance.com/ws/${symLower}@depth@100ms`
            : `wss://stream.binance.com:9443/ws/${symLower}@depth@100ms`;

        try {
            const ws = new WebSocket(streamUrl);
            this.ws = ws;

            ws.onopen = () => {
                if (this.ws !== ws || this._destroyed || this._connectAttempt !== attemptId) return;
                this.connected = true;
                this.feedSource = useFutures ? 'FUTURES' : 'SPOT';
                this._fetchDepthSnapshot(cleanSym, attemptId, useFutures);
            };

            ws.onmessage = (ev) => {
                if (this.ws !== ws || this._destroyed || this._connectAttempt !== attemptId) return;
                try {
                    const data = JSON.parse(ev.data);
                    if (this.isSyncing) {
                        if (this.eventBuffer.length < 1500) this.eventBuffer.push(data);
                        return;
                    }
                    this._applyDepthEvent(data);
                } catch (_) {}
            };

            ws.onerror = () => {
                if (this.ws === ws) {
                    this.connected = false;
                }
            };

            ws.onclose = () => {
                if (this.ws !== ws) return;
                this.connected = false;
                if (this._destroyed || this._connectAttempt !== attemptId) return;

                // Nếu Futures không hỗ trợ cặp này (vd PAXGUSDT/EURUSDT), tự động chuyển sang Spot
                if (useFutures && this.isFallback) {
                    this._openStreamAndSync(cleanSym, attemptId, false);
                    return;
                }

                clearTimeout(this._reconnectTimer);
                this._reconnectTimer = setTimeout(() => {
                    if (!this._destroyed && this._connectAttempt === attemptId && this.symbol === cleanSym) {
                        this.isSyncing = true;
                        this.eventBuffer = [];
                        this._openStreamAndSync(cleanSym, attemptId, useFutures);
                    }
                }, 3500);
            };
        } catch (err) {
            this.connected = false;
            if (this.bids.size === 0 && this.asks.size === 0) {
                this._seedFallbackOrderBook();
            }
        }
    }

    _cleanupSocketOnly() {
        clearTimeout(this._reconnectTimer);
        if (this.ws) {
            try {
                this.ws.onopen = null;
                this.ws.onmessage = null;
                this.ws.onerror = null;
                this.ws.onclose = null;
                if (this.ws.readyState <= WebSocket.OPEN) this.ws.close();
            } catch (_) {}
            this.ws = null;
        }
        this.connected = false;
        this.isSyncing = false;
    }

    disconnect() {
        this._destroyed = true;
        this._lastSnapAt = 0;
        this._cleanupSocketOnly();
    }

    async _fetchDepthSnapshot(sym, attemptId, useFutures = true) {
        const restUrl = useFutures
            ? `https://fapi.binance.com/fapi/v1/depth?symbol=${sym}&limit=1000`
            : `https://api.binance.com/api/v3/depth?symbol=${sym}&limit=1000`;

        try {
            const res = await fetch(restUrl, { cache: 'no-store' });
            if (!res.ok) throw new Error('HTTP ' + res.status);
            const snap = await res.json();
            if (this.symbol !== sym || this._destroyed || this._connectAttempt !== attemptId) return;

            this.bids.clear();
            this.asks.clear();
            this.lastUpdateId = snap.lastUpdateId || 0;

            (snap.bids || []).forEach(([pStr, qStr]) => {
                const p = parseFloat(pStr), q = parseFloat(qStr);
                if (q > 0) this.bids.set(p, q);
            });
            (snap.asks || []).forEach(([pStr, qStr]) => {
                const p = parseFloat(pStr), q = parseFloat(qStr);
                if (q > 0) this.asks.set(p, q);
            });

            // Phát lại buffer diff events khớp chuẩn Binance local order book (không spam render giữa chừng)
            for (const ev of this.eventBuffer) {
                if (!ev || !ev.u || ev.u <= this.lastUpdateId) continue;
                this._applyDepthEvent(ev, false, true);
            }
            this.eventBuffer = [];
            this.isSyncing = false;
            this.isFallback = false;
            this.feedSource = useFutures ? 'FUTURES' : 'SPOT';
            this._recomputeStats();
            this.recordSnapshot(true);
            if (this.onUpdate) this.onUpdate(this);
        } catch (err) {
            if (this._destroyed || this._connectAttempt !== attemptId) return;
            // Thử fallback sang Spot nếu Futures REST trả lỗi
            if (useFutures) {
                this._cleanupSocketOnly();
                this.isSyncing = true;
                this.eventBuffer = [];
                this._openStreamAndSync(sym, attemptId, false);
                return;
            }
            this.isSyncing = false;
            if (this.bids.size === 0 && this.asks.size === 0) {
                this._seedFallbackOrderBook();
            }
        }
    }

    _applyDepthEvent(ev, skipSequenceCheck = false, isReplay = false) {
        if (!ev || !ev.u) return;
        if (!skipSequenceCheck && ev.u <= this.lastUpdateId) return;
        this.lastUpdateId = ev.u;

        if (Array.isArray(ev.b)) {
            for (let i = 0; i < ev.b.length; i++) {
                const p = parseFloat(ev.b[i][0]);
                const q = parseFloat(ev.b[i][1]);
                if (q === 0) this.bids.delete(p);
                else this.bids.set(p, q);
            }
        }
        if (Array.isArray(ev.a)) {
            for (let i = 0; i < ev.a.length; i++) {
                const p = parseFloat(ev.a[i][0]);
                const q = parseFloat(ev.a[i][1]);
                if (q === 0) this.asks.delete(p);
                else this.asks.set(p, q);
            }
        }

        // Giới hạn bộ nhớ tối đa 1500 mức giá mỗi bên để luôn mượt 60fps
        if (this.bids.size > 1500) {
            const sortedBids = Array.from(this.bids.keys()).sort((a, b) => b - a);
            for (let i = 1500; i < sortedBids.length; i++) this.bids.delete(sortedBids[i]);
        }
        if (this.asks.size > 1500) {
            const sortedAsks = Array.from(this.asks.keys()).sort((a, b) => a - b);
            for (let i = 1500; i < sortedAsks.length; i++) this.asks.delete(sortedAsks[i]);
        }

        if (isReplay) return;
        const now = Date.now();
        if (now - this._lastSnapAt >= this.snapshotIntervalMs) {
            this._recomputeStats();
            this.recordSnapshot(false);
            if (this.onUpdate) this.onUpdate(this);
        }
    }

    // Đồng bộ nhanh từ giá nến hiện tại nếu mất mạng / offline hoặc đang dùng dữ liệu mô phỏng
    updateFromLastPrice(price) {
        if (!price || price <= 0) return;
        if (this.bids.size === 0 && this.asks.size === 0) {
            this._seedFallbackOrderBook(price, false);
            return;
        }
        if (this.isFallback) {
            const curMid = (this.stats.maxBidPrice + this.stats.maxAskPrice) * 0.5 || price;
            const step = this.getTickSize(price);
            if (Math.abs(price - curMid) > step * 12) {
                this._seedFallbackOrderBook(price, true);
                return;
            }
        }
        const now = Date.now();
        if (now - this._lastSnapAt >= this.snapshotIntervalMs) {
            this._recomputeStats();
            this.recordSnapshot(false);
        }
    }

    _seedFallbackOrderBook(refPrice, silent = false) {
        const candles = (window.state || (typeof state !== 'undefined' ? state : null))?.candles || [];
        const lastC = candles[candles.length - 1];
        const mid = refPrice || (lastC ? lastC.close : 95000);
        const step = this.getTickSize(mid);

        this.bids.clear();
        this.asks.clear();
        for (let i = 1; i <= 160; i++) {
            const bp = Number((mid - i * step).toPrecision(8));
            const ap = Number((mid + i * step).toPrecision(8));
            const wallBoostB = (i === 16 || i === 38 || i === 74 || i === 115) ? 5.6 : (i % 11 === 0 ? 2.5 : 1.0);
            const wallBoostA = (i === 14 || i === 35 || i === 68 || i === 108) ? 6.0 : (i % 13 === 0 ? 2.6 : 1.0);
            const bVol = Number(((1.6 + Math.sin(i * 0.42) * 0.85 + (i % 5) * 0.45) * wallBoostB).toFixed(4));
            const aVol = Number(((1.5 + Math.cos(i * 0.37) * 0.85 + (i % 6) * 0.42) * wallBoostA).toFixed(4));
            if (bp > 0) this.bids.set(bp, bVol);
            if (ap > 0) this.asks.set(ap, aVol);
        }
        this.isFallback = true;
        this._recomputeStats();
        this.recordSnapshot(true);
        if (!silent && this.onUpdate) this.onUpdate(this);
    }

    _recomputeStats() {
        let maxBidVol = 0, maxBidPrice = 0, totalBidVol = 0;
        let maxAskVol = 0, maxAskPrice = 0, totalAskVol = 0;

        this.bids.forEach((v, p) => {
            totalBidVol += v;
            if (v > maxBidVol) { maxBidVol = v; maxBidPrice = p; }
        });
        this.asks.forEach((v, p) => {
            totalAskVol += v;
            if (v > maxAskVol) { maxAskVol = v; maxAskPrice = p; }
        });

        const sum = totalBidVol + totalAskVol;
        this.stats = {
            maxBidVol,
            maxBidPrice,
            maxAskVol,
            maxAskPrice,
            totalBidVol,
            totalAskVol,
            imbalanceRatio: sum > 0 ? totalBidVol / sum : 0.5,
            spoofCount: this.stats.spoofCount || 0
        };
    }

    // Gom nhóm sổ lệnh theo bước giá (Tick Aggregation)
    getAggregatedLevels(tickMultiplier = 1, minPrice = 0, maxPrice = Infinity) {
        const candles = (window.state || (typeof state !== 'undefined' ? state : null))?.candles || [];
        const lastC = candles[candles.length - 1];
        const refPrice = lastC ? lastC.close : (this.stats.maxBidPrice || this.stats.maxAskPrice || 100);
        const baseTick = this.getTickSize(refPrice);
        const step = baseTick * Math.max(1, tickMultiplier);

        const bidBuckets = new Map();
        const askBuckets = new Map();
        let maxBucketVol = 0;

        this.bids.forEach((vol, price) => {
            if (price + step < minPrice || price > maxPrice) return;
            const bucket = this._priceBucket(price, step);
            const nextVal = (bidBuckets.get(bucket) || 0) + vol;
            bidBuckets.set(bucket, nextVal);
            if (nextVal > maxBucketVol) maxBucketVol = nextVal;
        });

        this.asks.forEach((vol, price) => {
            if (price + step < minPrice || price > maxPrice) return;
            const bucket = this._priceBucket(price, step);
            const nextVal = (askBuckets.get(bucket) || 0) + vol;
            askBuckets.set(bucket, nextVal);
            if (nextVal > maxBucketVol) maxBucketVol = nextVal;
        });

        return { bidBuckets, askBuckets, step, maxBucketVol };
    }

    recordSnapshot(force = false) {
        const now = Date.now();
        if (!force && now - this._lastSnapAt < this.snapshotIntervalMs) return;
        this._lastSnapAt = now;

        const candles = (window.state || (typeof state !== 'undefined' ? state : null))?.candles || [];
        const barIdx = Math.max(0, candles.length - 1);
        const lastC = candles[barIdx];
        const refPrice = lastC ? lastC.close : 100;
        const step = this.getTickSize(refPrice) * Math.max(1, Number(this.tickMultiplier) || 2);

        const levels = new Map();
        let peakVol = 0;

        this.bids.forEach((vol, price) => {
            const bucket = this._priceBucket(price, step);
            const cur = levels.get(bucket) || { bid: 0, ask: 0 };
            cur.bid += vol;
            levels.set(bucket, cur);
            if (cur.bid > peakVol) peakVol = cur.bid;
        });

        this.asks.forEach((vol, price) => {
            const bucket = this._priceBucket(price, step);
            const cur = levels.get(bucket) || { bid: 0, ask: 0 };
            cur.ask += vol;
            levels.set(bucket, cur);
            if (cur.ask > peakVol) peakVol = cur.ask;
        });

        // Phát hiện Spoofing / Rút tường lớn đột ngột so với snapshot liền trước
        if (this.snapshots.length > 0) {
            const prev = this.snapshots[this.snapshots.length - 1];
            let spoofs = 0;
            prev.levels.forEach((pObj, bucket) => {
                const curObj = levels.get(bucket);
                const prevMax = Math.max(pObj.bid, pObj.ask);
                const curMax = curObj ? Math.max(curObj.bid, curObj.ask) : 0;
                if (prev.peakVol > 0 && prevMax >= prev.peakVol * 0.65 && curMax <= prevMax * 0.25) {
                    spoofs++;
                }
            });
            this.stats.spoofCount = spoofs;
        }

        this.snapshots.push({
            ts: now,
            barIdx,
            step,
            peakVol,
            levels
        });

        if (this.snapshots.length > this.maxSnapshots) {
            this.snapshots.shift();
        }
    }
}

window.OrderBookEngine = OrderBookEngine;
