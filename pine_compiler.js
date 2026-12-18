// Module Biên dịch Chỉ báo Pine Script & Volume Profile / RSI Divergence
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
    const isOrderBookHeatmap = /@ob_heatmap_v2\s*=\s*true|@mmt_v3\s*=\s*true|@heatmap_plugin\s*=\s*true/i.test(code) || /Order\s*Book\s*Heatmap|OB\s*Heatmap/i.test(code);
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
                const fTitle = (named.title || pos[3] || '').replace(/^["']|["']$/g, '');
                fills.push({ y1: a.value, y2: b.value, color: fColor, title: fTitle });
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
        const mfiOb = Number(env.mfiObLevel) || 80;
        const mfiOs = Number(env.mfiOsLevel) || 20;
        const showZones = env.showZones !== false;
        const showMfiZones = env.showMfiZones !== false;
        const showDiv = env.showDiv !== false;
        const showPriceDiv = env.showPriceDiv !== false;
        const dLeft = Number(env.divLeft) || 5;
        const dRight = Number(env.divRight) || 5;

        for (let i = hlines.length - 1; i >= 0; i--) {
            const h = hlines[i];
            if (h.title.includes('MFI Quá mua')) {
                if (!showMfiZones) hlines.splice(i, 1);
                else h.value = mfiOb;
            } else if (h.title.includes('MFI Quá bán')) {
                if (!showMfiZones) hlines.splice(i, 1);
                else h.value = mfiOs;
            } else if (h.title.includes('Quá mua')) {
                h.value = ob;
            } else if (h.title.includes('Quá bán')) {
                h.value = os;
            }
        }

        if (!showMfiZones) {
            for (let i = fills.length - 1; i >= 0; i--) {
                if (fills[i].title && fills[i].title.includes('MFI')) fills.splice(i, 1);
            }
        } else {
            fills.forEach(f => {
                if (f.title && f.title.includes('MFI')) {
                    f.y1 = mfiOb;
                    f.y2 = mfiOs;
                }
            });
        }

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

    return { overlay, title, plots, hlines, markers, fills, inputs, boolInputs, colorInputs, stringInputs, isOrderBookHeatmap, isDgtVolumeProfile, vpConfig, isVolumeOverlay, volOverlayMeta, rsiMeta, errors };
}
