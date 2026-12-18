// Module Thư viện Toán học & Chỉ báo Kỹ thuật (TA, MATH_FN, PINE_COLORS)
const TA = {
    ema(src, len) {
        len = Math.max(1, Math.floor(len));
        const out = Array(src.length).fill(null), k = 2 / (len + 1);
        let sum = 0, cnt = 0, ema = null;
        src.forEach((v, i) => {
            if (v == null || isNaN(v)) return;
            if (ema === null) { sum += v; if (++cnt === len) { ema = sum / len; out[i] = ema; } }
            else { ema = v * k + ema * (1 - k); out[i] = ema; }
        });
        return out;
    },
    rma(src, len) {
        len = Math.max(1, Math.floor(len));
        const out = Array(src.length).fill(null), alpha = 1 / len;
        let sum = 0, cnt = 0, rma = null;
        src.forEach((v, i) => {
            if (v == null || isNaN(v)) return;
            if (rma === null) { sum += v; if (++cnt === len) { rma = sum / len; out[i] = rma; } }
            else { rma = alpha * v + (1 - alpha) * rma; out[i] = rma; }
        });
        return out;
    },
    sma(src, len) {
        len = Math.max(1, Math.floor(len));
        return src.map((_, i) => {
            if (i < len - 1) return null;
            const sub = src.slice(i - len + 1, i + 1);
            if (sub.some(v => v == null || isNaN(v))) return null;
            return sub.reduce((a, b) => a + b, 0) / len;
        });
    },
    wma(src, len) {
        len = Math.max(1, Math.floor(len));
        const denom = (len * (len + 1)) / 2;
        return src.map((_, i) => {
            if (i < len - 1) return null;
            let num = 0;
            for (let j = 0; j < len; j++) {
                const v = src[i - j];
                if (v == null || isNaN(v)) return null;
                num += v * (len - j);
            }
            return num / denom;
        });
    },
    vwma(src, len, vol) {
        len = Math.max(1, Math.floor(len));
        if (!Array.isArray(vol)) return TA.sma(src, len);
        return src.map((_, i) => {
            if (i < len - 1) return null;
            let pv = 0, vSum = 0;
            for (let j = 0; j < len; j++) {
                const s = src[i - j], v = vol[i - j];
                if (s == null || v == null || isNaN(s) || isNaN(v)) return null;
                pv += s * v;
                vSum += v;
            }
            return vSum === 0 ? null : pv / vSum;
        });
    },
    stdev(src, len) {
        len = Math.max(1, Math.floor(len));
        return src.map((_, i) => {
            if (i < len - 1) return null;
            const sub = src.slice(i - len + 1, i + 1);
            if (sub.some(v => v == null || isNaN(v))) return null;
            const m = sub.reduce((a, b) => a + b, 0) / len;
            return Math.sqrt(sub.reduce((a, b) => a + (b - m) ** 2, 0) / len);
        });
    },
    highest(src, len) {
        len = Math.max(1, Math.floor(len));
        return src.map((_, i) => {
            if (i < len - 1) return null;
            const sub = src.slice(i - len + 1, i + 1).filter(v => v != null && !isNaN(v));
            return sub.length ? Math.max(...sub) : null;
        });
    },
    lowest(src, len) {
        len = Math.max(1, Math.floor(len));
        return src.map((_, i) => {
            if (i < len - 1) return null;
            const sub = src.slice(i - len + 1, i + 1).filter(v => v != null && !isNaN(v));
            return sub.length ? Math.min(...sub) : null;
        });
    },
    change(src, len = 1) {
        len = Math.max(1, Math.floor(len));
        return src.map((v, i) => (i < len || v == null || src[i - len] == null) ? null : v - src[i - len]);
    },
    rsi(src, len = 14) {
        len = Math.max(1, Math.floor(len));
        const out = Array(src.length).fill(null);
        if (src.length <= len) return out;
        let g = 0, l = 0;
        for (let i = 1; i <= len; i++) { const d = src[i] - src[i - 1]; d >= 0 ? g += d : l -= d; }
        let ag = g / len, al = l / len;
        out[len] = al === 0 ? 100 : (ag === 0 ? 0 : 100 - 100 / (1 + ag / al));
        for (let i = len + 1; i < src.length; i++) {
            const d = src[i] - src[i - 1];
            ag = (ag * (len - 1) + Math.max(0, d)) / len;
            al = (al * (len - 1) + Math.max(0, -d)) / len;
            out[i] = al === 0 ? 100 : (ag === 0 ? 0 : 100 - 100 / (1 + ag / al));
        }
        return out;
    },
    mfi(srcOrLen, maybeLen, vol) {
        // Hỗ trợ cả ta.mfi(hlc3, 14) và ta.mfi(14)
        const src = Array.isArray(srcOrLen) ? srcOrLen : maybeLen;
        const len = Math.max(1, Math.floor(Array.isArray(srcOrLen) ? maybeLen : srcOrLen));
        const n = src.length;
        const out = Array(n).fill(null);
        if (!Array.isArray(vol) || n <= len) return out;

        const posFlow = Array(n).fill(0);
        const negFlow = Array(n).fill(0);
        for (let i = 1; i < n; i++) {
            if (src[i] == null || src[i - 1] == null || vol[i] == null) continue;
            const rawMf = src[i] * vol[i];
            if (src[i] > src[i - 1]) posFlow[i] = rawMf;
            else if (src[i] < src[i - 1]) negFlow[i] = rawMf;
        }
        for (let i = len; i < n; i++) {
            let pSum = 0, nSum = 0;
            for (let j = i - len + 1; j <= i; j++) {
                pSum += posFlow[j];
                nSum += negFlow[j];
            }
            if (nSum === 0 && pSum === 0) out[i] = 50;
            else if (nSum === 0) out[i] = 100;
            else out[i] = 100 - (100 / (1 + pSum / nSum));
        }
        return out;
    },
    pivotlow(src, left, right) {
        left = Math.max(1, Math.floor(left));
        right = Math.max(1, Math.floor(right));
        const n = src.length;
        const out = Array(n).fill(null);
        for (let i = left + right; i < n; i++) {
            const pIdx = i - right;
            const val = src[pIdx];
            if (val == null || isNaN(val)) continue;
            let isLow = true;
            for (let j = pIdx - left; j <= i; j++) {
                if (j === pIdx) continue;
                if (src[j] == null || src[j] <= val) { isLow = false; break; }
            }
            if (isLow) out[i] = val;
        }
        return out;
    },
    pivothigh(src, left, right) {
        left = Math.max(1, Math.floor(left));
        right = Math.max(1, Math.floor(right));
        const n = src.length;
        const out = Array(n).fill(null);
        for (let i = left + right; i < n; i++) {
            const pIdx = i - right;
            const val = src[pIdx];
            if (val == null || isNaN(val)) continue;
            let isHigh = true;
            for (let j = pIdx - left; j <= i; j++) {
                if (j === pIdx) continue;
                if (src[j] == null || src[j] >= val) { isHigh = false; break; }
            }
            if (isHigh) out[i] = val;
        }
        return out;
    },
    barssince(cond) {
        if (!Array.isArray(cond)) return [];
        let last = -1;
        return cond.map((c, i) => {
            if (c) { last = i; return 0; }
            return last === -1 ? null : i - last;
        });
    },
    valuewhen(cond, src, occurrence = 0) {
        const occ = Math.max(0, Math.floor(occurrence));
        const n = Math.max(Array.isArray(cond) ? cond.length : 0, Array.isArray(src) ? src.length : 0);
        const hits = [];
        const out = Array(n).fill(null);
        for (let i = 0; i < n; i++) {
            const c = Array.isArray(cond) ? cond[i] : cond;
            const v = Array.isArray(src) ? src[i] : src;
            if (c) hits.unshift(v);
            if (hits.length > occ) out[i] = hits[occ];
        }
        return out;
    }
};

const MATH_FN = {
    max(a, b) {
        const isA = Array.isArray(a), isB = Array.isArray(b), n = isA ? a.length : (isB ? b.length : 0);
        if (!n) return Math.max(a, b);
        return Array.from({ length: n }, (_, i) => {
            const va = isA ? a[i] : a, vb = isB ? b[i] : b;
            return (va == null || vb == null) ? null : Math.max(va, vb);
        });
    },
    min(a, b) {
        const isA = Array.isArray(a), isB = Array.isArray(b), n = isA ? a.length : (isB ? b.length : 0);
        if (!n) return Math.min(a, b);
        return Array.from({ length: n }, (_, i) => {
            const va = isA ? a[i] : a, vb = isB ? b[i] : b;
            return (va == null || vb == null) ? null : Math.min(va, vb);
        });
    },
    abs(a) {
        return Array.isArray(a) ? a.map(v => v == null ? null : Math.abs(v)) : Math.abs(a);
    }
};

const PINE_COLORS = {
    'color.red': '#f23645',
    'color.green': '#089981',
    'color.blue': '#2962ff',
    'color.orange': '#ff9800',
    'color.yellow': '#facc15',
    'color.white': '#ffffff',
    'color.purple': '#7e57c2',
    'color.aqua': '#26c6da',
    'color.gray': '#787b86',
    'color.silver': '#d1d4dc',
    'color.lime': '#00e676',
    'color.fuchsia': '#e040fb'
};

