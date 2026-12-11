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

function resolvePineColor(raw, fallback = '#2962ff', env = null) {
    if (!raw) return fallback;
    const clean = String(raw).replace(/^["']|["']$/g, '').trim();
    if (env && typeof env[clean] === 'string') return resolvePineColor(env[clean], fallback, null);
    if (PINE_COLORS[clean]) return PINE_COLORS[clean];
    const newMatch = clean.match(/color\.new\s*\(\s*([^,]+)\s*,\s*(\d+)/i);
    if (newMatch) {
        const base = resolvePineColor(newMatch[1], fallback, env);
        const transp = Math.min(100, Math.max(0, parseInt(newMatch[2], 10)));
        if (transp >= 100) return 'transparent';
        if (base.startsWith('#') && base.length === 7) {
            const alpha = Math.round((1 - transp / 100) * 255).toString(16).padStart(2, '0');
            return base + alpha;
        }
        return base;
    }
    const rgbMatch = clean.match(/color\.rgb\s*\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)(?:\s*,\s*(\d+))?\s*\)/i);
    if (rgbMatch) {
        const r = rgbMatch[1], g = rgbMatch[2], b = rgbMatch[3];
        const transp = rgbMatch[4] !== undefined ? parseInt(rgbMatch[4], 10) : 0;
        const a = Math.max(0, Math.min(1, 1 - transp / 100));
        return `rgba(${r},${g},${b},${a.toFixed(2)})`;
    }
    if (clean.startsWith('#')) return clean;
    return fallback;
}

function seriesOp(a, b, op) {
    const isA = Array.isArray(a), isB = Array.isArray(b), n = isA ? a.length : b.length;
    return Array.from({ length: n }, (_, i) => {
        const va = isA ? a[i] : a, vb = isB ? b[i] : b;
        if (op === 'and') return Boolean(va) && Boolean(vb);
        if (op === 'or') return Boolean(va) || Boolean(vb);
        if (va == null || vb == null) return null;
        if (op === '+') return va + vb;
        if (op === '-') return va - vb;
        if (op === '*') return va * vb;
        if (op === '/') return vb === 0 ? null : va / vb;
        if (op === '>') return va > vb;
        if (op === '<') return va < vb;
        if (op === '>=') return va >= vb;
        if (op === '<=') return va <= vb;
        if (op === '==') return va === vb;
        if (op === '!=') return va !== vb;
        return null;
    });
}

function splitArgs(str) {
    const parts = []; let d = 0, cur = '', q = '';
    for (const ch of str) {
        if (q) { cur += ch; if (ch === q) q = ''; }
        else if (ch === '"' || ch === "'") { q = ch; cur += ch; }
        else if (ch === '(') { d++; cur += ch; }
        else if (ch === ')') { d--; cur += ch; }
        else if (ch === ',' && d === 0) { parts.push(cur.trim()); cur = ''; }
        else cur += ch;
    }
    if (cur.trim()) parts.push(cur.trim());
    return parts;
}

function splitTernary(expr) {
    let d = 0, qIdx = -1, cIdx = -1;
    for (let i = 0; i < expr.length; i++) {
        if (expr[i] === '(') d++;
        else if (expr[i] === ')') d--;
        else if (d === 0 && expr[i] === '?' && qIdx === -1) qIdx = i;
        else if (d === 0 && expr[i] === ':' && qIdx !== -1) { cIdx = i; break; }
    }
    if (qIdx !== -1 && cIdx !== -1) {
        return { cond: expr.slice(0, qIdx).trim(), tExpr: expr.slice(qIdx + 1, cIdx).trim(), fExpr: expr.slice(cIdx + 1).trim() };
    }
    return null;
}

function applySeriesShift(series, offset) {
    if (!Array.isArray(series) || !offset) return series;
    const n = series.length;
    const out = Array(n).fill(null);
    for (let i = 0; i < n; i++) {
        const target = i + offset;
        if (target >= 0 && target < n) out[target] = series[i];
    }
    return out;
}

function evalPineExpr(expr, env) {
    expr = expr.trim();
    if (!expr) return null;
    if (expr === 'na' || expr === 'null') return Array(env.close.length).fill(null);
    if (expr === 'true') return true;
    if (expr === 'false') return false;
    if (!isNaN(Number(expr))) return Number(expr);
    if (env[expr] !== undefined) return env[expr];

    // Biểu thức màu sắc Pine Script: #hex, color.green, color.new(...), color.rgb(...)
    if (/^(?:#[0-9a-fA-F]{3,8}|color\.(?:new|rgb|[a-zA-Z_]+))/.test(expr)) {
        return resolvePineColor(expr, '#2962ff', env);
    }

    // Chỉ số lùi [n] như rsi[5] hoặc close[1]
    const histMatch = expr.match(/^([a-zA-Z_]\w*)\[([a-zA-Z0-9_]+)\]$/);
    if (histMatch && Array.isArray(env[histMatch[1]])) {
        const arr = env[histMatch[1]];
        const shift = isNaN(Number(histMatch[2])) ? Number(env[histMatch[2]] || 0) : parseInt(histMatch[2], 10);
        return arr.map((_, i) => i >= shift ? arr[i - shift] : null);
    }

    // Toán tử logic một ngôi: not x
    const notMatch = expr.match(/^not\s+(.+)$/i);
    if (notMatch) {
        const v = evalPineExpr(notMatch[1], env);
        return Array.isArray(v) ? v.map(x => !x) : !v;
    }

    // na(x)
    const naMatch = expr.match(/^na\s*\((.+)\)$/i);
    if (naMatch) {
        const v = evalPineExpr(naMatch[1], env);
        return Array.isArray(v) ? v.map(x => x == null || isNaN(x)) : (v == null || isNaN(v));
    }

    const tern = splitTernary(expr);
    if (tern) {
        const cVal = evalPineExpr(tern.cond, env);
        const tVal = evalPineExpr(tern.tExpr, env);
        const fVal = evalPineExpr(tern.fExpr, env);
        if (Array.isArray(cVal)) {
            return cVal.map((c, i) => c ? (Array.isArray(tVal) ? tVal[i] : tVal) : (Array.isArray(fVal) ? fVal[i] : fVal));
        }
        return Boolean(cVal) ? tVal : fVal;
    }

    // math.max / math.min / math.abs
    const mathM = expr.match(/^math\.(\w+)\s*\((.+)\)$/);
    if (mathM && MATH_FN[mathM[1]]) {
        const args = splitArgs(mathM[2]).map(a => evalPineExpr(a, env));
        return MATH_FN[mathM[1]](...args);
    }

    // ta.* hoặc hàm TA v4
    const fn = expr.match(/^(?:ta\.)?(\w+)\s*\((.+)\)$/);
    if (fn && TA[fn[1]]) {
        const args = splitArgs(fn[2]).map(a => {
            const kv = a.match(/^[a-zA-Z_]\w*\s*=\s*(.+)$/);
            return evalPineExpr(kv ? kv[1] : a, env);
        });
        if (fn[1] === 'mfi') {
            if (args.length === 1) return TA.mfi(env.hlc3, args[0], env.volume);
            return TA.mfi(args[0], args[1], env.volume);
        }
        if (fn[1] === 'vwma') {
            return TA.vwma(args[0], args[1], env.volume);
        }
        return TA[fn[1]](...args);
    }

    // Toán tử logic 'or', 'and'
    for (const lop of [' or ', ' and ']) {
        let d = 0;
        for (let i = expr.length - lop.length; i >= 1; i--) {
            if (expr[i] === ')') d++;
            else if (expr[i] === '(') d--;
            else if (d === 0 && expr.slice(i, i + lop.length) === lop) {
                const L = evalPineExpr(expr.slice(0, i), env);
                const R = evalPineExpr(expr.slice(i + lop.length), env);
                const op = lop.trim();
                if (Array.isArray(L) || Array.isArray(R)) return seriesOp(L, R, op);
                return op === 'and' ? Boolean(L) && Boolean(R) : Boolean(L) || Boolean(R);
            }
        }
    }

    // Toán tử số học và so sánh
    for (const op of ['>=', '<=', '==', '!=', '>', '<', '+', '-', '*', '/']) {
        let d = 0;
        for (let i = expr.length - op.length; i >= 1; i--) {
            if (expr[i] === ')') d++;
            else if (expr[i] === '(') d--;
            else if (d === 0 && expr.slice(i, i + op.length) === op) {
                const L = evalPineExpr(expr.slice(0, i), env);
                const R = evalPineExpr(expr.slice(i + op.length), env);
                if (L == null || R == null) return null;
                if (Array.isArray(L) || Array.isArray(R)) return seriesOp(L, R, op);
                if (op === '+') return L + R;
                if (op === '-') return L - R;
                if (op === '*') return L * R;
                if (op === '/') return R === 0 ? null : L / R;
                if (op === '>') return L > R;
                if (op === '<') return L < R;
                if (op === '>=') return L >= R;
                if (op === '<=') return L <= R;
                if (op === '==') return L === R;
                if (op === '!=') return L !== R;
            }
        }
    }

    // Dấu trừ đơn ngôi đầu biểu thức: -math.min(...)
    if (expr.startsWith('-')) {
        const inner = evalPineExpr(expr.slice(1), env);
        if (typeof inner === 'number') return -inner;
        if (Array.isArray(inner)) return inner.map(v => v == null ? null : -v);
    }

    return (expr.startsWith('(') && expr.endsWith(')')) ? evalPineExpr(expr.slice(1, -1), env) : null;
}

function parseNamedOrPositionalArgs(args) {
    const pos = [], named = {};
    args.forEach(arg => {
        const m = arg.match(/^([a-zA-Z_]\w*)\s*=\s*(.+)$/);
        if (m) named[m[1].toLowerCase()] = m[2].trim();
        else pos.push(arg.trim());
    });
    return { pos, named };
}

function computeRsiDivergenceZones(bars, rsiArr, left = 5, right = 5, minRange = 5, maxRange = 60) {
    const n = bars.length;
    const zones = [];
    const lowPivots = [];
    const highPivots = [];

    for (let i = left + right; i < n; i++) {
        const pIdx = i - right;
        const rVal = rsiArr[pIdx];
        if (rVal == null || isNaN(rVal)) continue;

        let isLow = true, isHigh = true;
        for (let j = pIdx - left; j <= i; j++) {
            if (j === pIdx) continue;
            if (rsiArr[j] == null || rsiArr[j] <= rVal) isLow = false;
            if (rsiArr[j] == null || rsiArr[j] >= rVal) isHigh = false;
        }

        if (isLow) {
            if (lowPivots.length > 0) {
                const prev = lowPivots[lowPivots.length - 1];
                const dist = pIdx - prev.idx;
                // Phân kỳ tăng (Regular Bullish): Giá tạo đáy thấp hơn, RSI tạo đáy cao hơn
                if (dist >= minRange && dist <= maxRange && bars[pIdx].low < prev.price && rVal > prev.rsi) {
                    zones.push({
                        type: 'bull',
                        label: 'Phân kỳ Tăng',
                        idx1: prev.idx,
                        idx2: pIdx,
                        rsi1: prev.rsi,
                        rsi2: rVal,
                        price1: prev.price,
                        price2: bars[pIdx].low
                    });
                }
            }
            lowPivots.push({ idx: pIdx, rsi: rVal, price: bars[pIdx].low });
        }

        if (isHigh) {
            if (highPivots.length > 0) {
                const prev = highPivots[highPivots.length - 1];
                const dist = pIdx - prev.idx;
                // Phân kỳ giảm (Regular Bearish): Giá tạo đỉnh cao hơn, RSI tạo đỉnh thấp hơn
                if (dist >= minRange && dist <= maxRange && bars[pIdx].high > prev.price && rVal < prev.rsi) {
                    zones.push({
                        type: 'bear',
                        label: 'Phân kỳ Giảm',
                        idx1: prev.idx,
                        idx2: pIdx,
                        rsi1: prev.rsi,
                        rsi2: rVal,
                        price1: prev.price,
                        price2: bars[pIdx].high
                    });
                }
            }
            highPivots.push({ idx: pIdx, rsi: rVal, price: bars[pIdx].high });
        }
    }
    return zones;
}

function evaluateIndicatorScript(code, bars, paramOverrides = {}, colorOverrides = {}, widthOverrides = {}, plotVisibleOverrides = {}) {
    const env = {
        open: bars.map(b => b.open),
        high: bars.map(b => b.high),
        low: bars.map(b => b.low),
        close: bars.map(b => b.close),
        volume: bars.map(b => b.volume),
        hl2: bars.map(b => (b.high + b.low) / 2),
        hlc3: bars.map(b => (b.high + b.low + b.close) / 3),
        ohlc4: bars.map(b => (b.open + b.high + b.low + b.close) / 4)
    };
    const plots = [], hlines = [], markers = [], fills = [], inputs = [], boolInputs = [], colorInputs = [], stringInputs = [], errors = [];
    const isDgtVolumeProfile = /Volume Profile and Indicator by DGT|@vp_dgt\s*=\s*true|VP ☼☾/i.test(code);
    const isVolumeOverlay = /@volume_overlay\s*=\s*true/i.test(code) || (/indicator\s*\(\s*["']Volume["']/i.test(code) && !/overlay\s*=\s*false/i.test(code));
    const hlineMap = {};
    let overlay = isVolumeOverlay ? true : !/overlay\s*=\s*false/i.test(code), title = '';
    const isProRsi = /@rsi_pro\s*=\s*true/i.test(code) || (/ta\.rsi\s*\(/i.test(code) && !overlay);

    const lines = code.split(/\r?\n/);
    lines.forEach((raw, idx) => {
        const line = raw.replace(/\/\/.*$/, '').trim();
        if (!line) return;

        // Hỗ trợ indicator() (v5/v6) và study() (v2/v4)
        const im = line.match(/^(?:indicator|study)\s*\((.+)\)$/i);
        if (im) {
            const { pos, named } = parseNamedOrPositionalArgs(splitArgs(im[1]));
            const rawTitle = named.shorttitle || named.title || pos[0] || '';
            title = rawTitle.replace(/^["']|["']$/g, '');
            if (named.overlay !== undefined) {
                overlay = named.overlay.toLowerCase() === 'true';
            }
            return;
        }

        // Hỗ trợ hline(...) hoặc varH = hline(...)
        const hm = line.match(/^(?:([a-zA-Z_]\w*)\s*=\s*)?hline\s*\((.+)\)$/i);
        if (hm) {
            const varName = hm[1];
            const { pos, named } = parseNamedOrPositionalArgs(splitArgs(hm[2]));
            const val = parseFloat(named.price || pos[0]);
            if (!isNaN(val)) {
                const hTitle = (named.title || pos[1] || '').replace(/^["']|["']$/g, '');
                const hColor = resolvePineColor(named.color || pos[2], '#787b86');
                const hObj = { value: val, title: hTitle, color: hColor };
                hlines.push(hObj);
                if (varName) hlineMap[varName] = hObj;
            }
            return;
        }

        // Hỗ trợ fill(h1, h2, color=...) giữa 2 đường hline
        const fm = line.match(/^fill\s*\((.+)\)$/i);
        if (fm) {
            const { pos, named } = parseNamedOrPositionalArgs(splitArgs(fm[1]));
            const a = hlineMap[pos[0]], b = hlineMap[pos[1]];
            if (a && b) {
                const fColor = resolvePineColor(named.color || pos[2], 'rgba(126, 87, 194, 0.12)');
                fills.push({ y1: a.value, y2: b.value, color: fColor });
            }
            return;
        }

        // Hỗ trợ plot(...) hoặc p = plot(...)
        const pm = line.match(/^(?:([a-zA-Z_]\w*)\s*=\s*)?plot\s*\((.+)\)$/i);
        if (pm) {
            const { pos, named } = parseNamedOrPositionalArgs(splitArgs(pm[2]));
            if (named.display === 'display.none') return;
            const seriesExpr = named.series || pos[0];
            let series = evalPineExpr(seriesExpr, env);
            const pTitle = (named.title || pos[1] || `Plot ${plots.length + 1}`).replace(/^["']|["']$/g, '');
            const rawColorArg = named.color || pos[2];
            let rawColor = resolvePineColor(rawColorArg, '#2962ff', env);
            let colorSeries = null;
            if (rawColorArg && Array.isArray(env[rawColorArg.trim()])) {
                colorSeries = env[rawColorArg.trim()];
                rawColor = colorSeries.find(c => typeof c === 'string' && c.startsWith('#'))?.slice(0, 7) || '#089981';
            } else if (rawColorArg && rawColorArg.includes('?')) {
                const ternC = splitTernary(rawColorArg);
                if (ternC) {
                    const cArr = evalPineExpr(ternC.cond, env);
                    const tCol = resolvePineColor(ternC.tExpr, '#089981', env);
                    const fCol = resolvePineColor(ternC.fExpr, '#f23645', env);
                    if (Array.isArray(cArr)) {
                        colorSeries = cArr.map(v => v ? tCol : fCol);
                        rawColor = tCol.startsWith('#') ? tCol.slice(0, 7) : tCol;
                    }
                }
            }
            const rawWidth = parseFloat(named.linewidth || pos[3]) || 1.6;
            const styleStr = (named.style || '').toLowerCase();
            const isColumns = styleStr.includes('columns') || styleStr.includes('histogram');
            const offset = named.offset ? parseInt(evalPineExpr(named.offset, env), 10) || 0 : 0;
            const isPlotEnabled = plotVisibleOverrides[pTitle] !== false;

            if (Array.isArray(series)) {
                if (offset !== 0) series = applySeriesShift(series, offset);
                if (colorSeries && offset !== 0) colorSeries = applySeriesShift(colorSeries, offset);
                plots.push({
                    title: pTitle,
                    series,
                    colorSeries: colorOverrides[pTitle] ? null : colorSeries,
                    hasDynamicColor: Boolean(colorSeries),
                    isColumns,
                    enabled: isPlotEnabled,
                    color: colorOverrides[pTitle] || rawColor,
                    width: widthOverrides[pTitle] || rawWidth
                });
            } else {
                errors.push(`Dòng ${idx + 1}: Không tính được dữ liệu vẽ cho "${seriesExpr}"`);
            }
            return;
        }

        // Hỗ trợ plotshape(...) cho nhãn Bull / Bear phân kỳ
        const psm = line.match(/^plotshape\s*\((.+)\)$/i);
        if (psm) {
            const { pos, named } = parseNamedOrPositionalArgs(splitArgs(psm[1]));
            const seriesExpr = named.series || pos[0];
            let series = evalPineExpr(seriesExpr, env);
            const offset = named.offset ? parseInt(evalPineExpr(named.offset, env), 10) || 0 : 0;
            const text = (named.text || '').replace(/^["']|["']$/g, '').trim();
            const color = resolvePineColor(named.color, '#089981');
            const isDown = (named.style || '').includes('labeldown') || (named.style || '').includes('triangledown');
            if (Array.isArray(series)) {
                if (offset !== 0) series = applySeriesShift(series, offset);
                markers.push({ series, text, color, isDown });
            }
            return;
        }

        // Hỗ trợ input.color(#089981, "Tên")
        const colInpMatch = line.match(/^([a-zA-Z_]\w*)\s*=\s*input\.color\s*\((.+)\)$/i);
        if (colInpMatch) {
            const varName = colInpMatch[1];
            const { pos, named } = parseNamedOrPositionalArgs(splitArgs(colInpMatch[2]));
            const defCol = resolvePineColor(named.defval || pos[0], '#089981', env);
            const hex6 = defCol.startsWith('#') ? defCol.slice(0, 7) : '#089981';
            const label = (named.title || pos[1] || varName).replace(/^["']|["']$/g, '');
            const val = (paramOverrides[varName] && typeof paramOverrides[varName] === 'string') ? paramOverrides[varName] : hex6;
            colorInputs.push({ name: varName, label, value: val, defaultValue: hex6 });
            env[varName] = val;
            return;
        }

        // Hỗ trợ input.string("Fixed Range", "Tên", options=[...])
        const strInpMatch = line.match(/^([a-zA-Z_]\w*)\s*=\s*input\.string\s*\((.+)\)$/i);
        if (strInpMatch) {
            const varName = strInpMatch[1];
            const { pos, named } = parseNamedOrPositionalArgs(splitArgs(strInpMatch[2]));
            const defVal = (named.defval || pos[0] || '').replace(/^["']|["']$/g, '');
            const label = (named.title || pos[1] || varName).replace(/^["']|["']$/g, '');
            let options = [defVal];
            if (named.options) {
                const optRaw = named.options.replace(/^\[|\]$/g, '');
                options = splitArgs(optRaw).map(o => o.replace(/^["']|["']$/g, '').trim()).filter(Boolean);
            }
            const val = paramOverrides[varName] !== undefined ? String(paramOverrides[varName]) : defVal;
            stringInputs.push({ name: varName, label, value: val, defaultValue: defVal, options });
            env[varName] = val;
            return;
        }

        // Hỗ trợ input.bool(true/false, "Tên")
        const boolMatch = line.match(/^([a-zA-Z_]\w*)\s*=\s*input\.bool\s*\((.+)\)$/i);
        if (boolMatch) {
            const varName = boolMatch[1];
            const { pos, named } = parseNamedOrPositionalArgs(splitArgs(boolMatch[2]));
            const defVal = (named.defval || pos[0] || 'true').toLowerCase() === 'true';
            const label = (named.title || pos[1] || varName).replace(/^["']|["']$/g, '');
            const val = paramOverrides[varName] !== undefined ? Boolean(paramOverrides[varName]) : defVal;
            boolInputs.push({ name: varName, label, value: val, defaultValue: defVal });
            env[varName] = val;
            return;
        }

        // Hỗ trợ input / input.int / input.float
        const inpMatch = line.match(/^([a-zA-Z_]\w*)\s*=\s*input(?:\.int|\.float)?\s*\((.+)\)$/i);
        if (inpMatch) {
            const varName = inpMatch[1];
            const { pos, named } = parseNamedOrPositionalArgs(splitArgs(inpMatch[2]));
            const rawDef = named.defval || pos[0];
            if (rawDef === 'true' || rawDef === 'false') {
                const defVal = rawDef === 'true';
                const label = (named.title || pos[1] || varName).replace(/^["']|["']$/g, '');
                const val = paramOverrides[varName] !== undefined ? Boolean(paramOverrides[varName]) : defVal;
                boolInputs.push({ name: varName, label, value: val, defaultValue: defVal });
                env[varName] = val;
            } else {
                const defVal = parseFloat(rawDef);
                if (!isNaN(defVal)) {
                    const label = (named.title || pos[1] || varName).replace(/^["']|["']$/g, '');
                    const val = paramOverrides[varName] !== undefined ? parseFloat(paramOverrides[varName]) : defVal;
                    inputs.push({ name: varName, label, value: val, defaultValue: defVal });
                    env[varName] = val;
                }
            }
            return;
        }

        // Bỏ qua các lệnh alertcondition hoặc input.source
        if (/^(?:alertcondition|input\.source)\s*\(/i.test(line)) return;
        const srcMatch = line.match(/^([a-zA-Z_]\w*)\s*=\s*input\.source\s*\((.+)\)$/i);
        if (srcMatch) {
            const { pos, named } = parseNamedOrPositionalArgs(splitArgs(srcMatch[2]));
            env[srcMatch[1]] = evalPineExpr(named.defval || pos[0] || 'close', env);
            return;
        }

        // Hỗ trợ gán biến thông thường (kể cả var x = ...)
        const am = line.match(/^(?:var\s+)?([a-zA-Z_]\w*)\s*=\s*(.+)$/);
        if (am) {
            const val = evalPineExpr(am[2], env);
            if (val === null) {
                errors.push(`Dòng ${idx + 1}: Không hiểu biểu thức "${am[2]}"`);
            } else {
                env[am[1]] = val;
            }
        }
    });

    let vpConfig = null;
    if (isDgtVolumeProfile) {
        overlay = true;
        if (!title) title = 'Volume Profile & Indicator by DGT';
        const normPct = (v, defPct) => {
            const num = Number(v);
            if (!isFinite(num) || num <= 0) return defPct;
            return num <= 1 ? num : num / 100;
        };
        vpConfig = {
            vpSH: env.vpSH !== false,
            spSH: env.spSH !== false,
            sdSH: env.sdSH !== false,
            vgSH: env.vgSH !== false,
            vahS: env.vahS !== false,
            vlSH: env.vlSH !== false,
            vaBG: Boolean(env.vaBG),
            vpBG: Boolean(env.vpBG),
            vpLV: env.vpLV !== false,
            vpST: env.vpST !== false,
            vhSH: env.vhSH !== false,
            vmaS: env.vmaS !== false,
            vwcb: Boolean(env.vwcb),
            vpLR: env.vpLR || 'Fixed Range',
            pcSH: env.pcSH || 'Developing POC',
            vpPT: env.vpPT || 'Bar Polarity',
            vpPL: env.vpPL || 'Right',
            vhPL: env.vhPL || 'Top',
            lcDB: env.lcDB || 'Top Right',
            vpLN: Number(env.vpLN) || 360,
            vpNR: Math.min(150, Math.max(10, Number(env.vpNR) || 100)),
            vpVA: normPct(env.vpVA, 0.68),
            vpWD: normPct(env.vpWD, 0.31),
            vpHO: Number(env.vpHO) || 13,
            sdTH: normPct(env.sdTH, 0.15),
            vgNoN: normPct(env.vgNoN, 0.07),
            vmaL: Number(env.vmaL) || 21,
            vpUC: env.vpUC || '#5d606b',
            vpDC: env.vpDC || '#d1d4dc',
            vaUC: env.vaUC || '#2962ff',
            vaDC: env.vaDC || '#fbc02d',
            spUC: env.spUC || '#26a69a',
            spDC: env.spDC || '#ef5350',
            pocC: env.pocC || '#f44336',
            vahC: env.vahC || '#2962ff',
            valC: env.valC || '#2962ff',
            sdSC: env.sdSC || '#ec1313',
            sdDC: env.sdDC || '#0094ff',
            vgC:  env.vgC  || '#ff9800'
        };
    }

    let rsiMeta = null;
    if (isProRsi && plots.length > 0) {
        const rsiPlot = plots[0];
        const ob = Number(env.obLevel) || 70;
        const os = Number(env.osLevel) || 30;
        const showZones = env.showZones !== false;
        const showDiv = env.showDiv !== false;
        const showPriceDiv = env.showPriceDiv !== false;
        const dLeft = Number(env.divLeft) || 5;
        const dRight = Number(env.divRight) || 5;

        hlines.forEach(h => {
            if (h.title.includes('Quá mua')) h.value = ob;
            if (h.title.includes('Quá bán')) h.value = os;
        });

        rsiMeta = {
            ob,
            os,
            showZones,
            showDiv,
            showPriceDiv,
            rsiSeries: rsiPlot.series,
            divergenceZones: showDiv ? computeRsiDivergenceZones(bars, rsiPlot.series, dLeft, dRight, 5, 60) : []
        };
    }

    const volOverlayMeta = isVolumeOverlay ? {
        heightPct: Math.min(50, Math.max(8, Number(env.volHeight) || 22)),
        upColor: env.upColor || '#089981',
        dnColor: env.dnColor || '#f23645'
    } : null;

    return { overlay, title, plots, hlines, markers, fills, inputs, boolInputs, colorInputs, stringInputs, isDgtVolumeProfile, vpConfig, isVolumeOverlay, volOverlayMeta, rsiMeta, errors };
}
