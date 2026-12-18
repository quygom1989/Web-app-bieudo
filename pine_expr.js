// Module Bộ phân tích biểu thức Pine Script (Expression Evaluator)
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

