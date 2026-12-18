// Module Thiết lập thủ công chức năng hiển thị & tọa độ công cụ vẽ

// ==========================================
// 7. THIẾT LẬP THỦ CÔNG CÁC CHỨC NĂNG HIỂN THỊ CÔNG CỤ VẼ
// ==========================================
let editingDrawingId = null;

function switchDrawSettingsTab(tab) {
    const isStyle = tab === 'style';
    document.getElementById('drawSettingsStylePane')?.classList.toggle('hidden', !isStyle);
    document.getElementById('drawSettingsCoordsPane')?.classList.toggle('hidden', isStyle);
    const bStyle = document.getElementById('tabDrawStyleBtn');
    const bCoords = document.getElementById('tabDrawCoordsBtn');
    if (bStyle) bStyle.className = isStyle ? 'py-2.5 px-3 border-b-2 border-tv-active text-white' : 'py-2.5 px-3 border-b-2 border-transparent text-tv-muted hover:text-white';
    if (bCoords) bCoords.className = !isStyle ? 'py-2.5 px-3 border-b-2 border-tv-active text-white' : 'py-2.5 px-3 border-b-2 border-transparent text-tv-muted hover:text-white';
}

function getDefaultFibLevelsForType(type) {
    if (type === 'fib_timezone') {
        return FIB_TIMEZONE_LEVELS.map(x => ({ lvl: x.lvl, color: x.color, enabled: true }));
    }
    if (type === 'fib_extension') {
        return FIB_EXT_LEVELS.map(x => ({ lvl: x.lvl, color: x.color, enabled: true }));
    }
    if (type === 'fib_channel') {
        return [0, 0.382, 0.5, 0.618, 1, 1.618].map((lvl, idx) => ({
            lvl,
            color: FIB_RETRACE_LEVELS[idx]?.color || '#2962ff',
            enabled: true
        }));
    }
    return FIB_RETRACE_LEVELS.map(x => ({ lvl: x.lvl, color: x.color, enabled: true }));
}

function openDrawingSettingsModal(drawId) {
    const list = state.drawings[state.symbol] || [];
    const d = list.find(item => item.id === drawId);
    if (!d) return;
    editingDrawingId = drawId;

    const titleEl = document.getElementById('drawSettingsTitle');
    if (titleEl) titleEl.textContent = `Thiết lập: ${DRAW_TYPE_NAMES[d.type] || 'Công cụ vẽ'}`;

    const isFib = ['fib_retracement', 'fib_extension', 'fib_channel', 'fib_timezone'].includes(d.type);
    const isRect = d.type === 'rect';
    const isTrend = d.type === 'trendline';
    const isHline = d.type === 'hline';
    const isVline = d.type === 'vline';
    const isText = d.type === 'text';

    // --- TAB 1: HIỂN THỊ & KIỂU DÁNG ---
    let styleHtml = `
        <div class="space-y-3">
            <div class="font-bold text-white border-b border-tv-border pb-1">1. Đường nét & Màu sắc</div>
            <div class="grid grid-cols-3 gap-2">
                <label class="flex flex-col space-y-1 bg-tv-bg/60 p-2 rounded-lg border border-tv-border/60">
                    <span class="text-[10px] text-tv-muted">Màu chính</span>
                    <input type="color" id="dsColor" value="${d.color || '#2962ff'}" class="w-full h-6 rounded cursor-pointer bg-transparent border-0">
                </label>
                <label class="flex flex-col space-y-1 bg-tv-bg/60 p-2 rounded-lg border border-tv-border/60">
                    <span class="text-[10px] text-tv-muted">Độ dày (px)</span>
                    <input type="number" id="dsWidth" step="0.2" min="0.5" max="8" value="${d.lineWidth || 1.6}" class="bg-tv-panel border border-tv-border rounded px-2 py-1 text-white font-mono">
                </label>
                <label class="flex flex-col space-y-1 bg-tv-bg/60 p-2 rounded-lg border border-tv-border/60">
                    <span class="text-[10px] text-tv-muted">Kiểu nét</span>
                    <select id="dsLineStyle" class="bg-tv-panel border border-tv-border rounded px-1.5 py-1 text-white">
                        <option value="solid" ${(d.lineStyle || 'solid') === 'solid' ? 'selected' : ''}>Nét liền</option>
                        <option value="dashed" ${d.lineStyle === 'dashed' ? 'selected' : ''}>Nét đứt</option>
                        <option value="dotted" ${d.lineStyle === 'dotted' ? 'selected' : ''}>Nét chấm</option>
                    </select>
                </label>
            </div>

            <div class="font-bold text-white border-b border-tv-border pb-1 pt-1">2. Tùy chọn hiển thị chức năng</div>
            <div class="space-y-1.5">
                <label class="flex items-center justify-between bg-tv-bg/60 px-2.5 py-1.5 rounded-lg border border-tv-border/60 cursor-pointer">
                    <span class="text-white">Hiển thị công cụ trên biểu đồ</span>
                    <input type="checkbox" id="dsVisible" ${d.visible !== false ? 'checked' : ''} class="w-4 h-4 accent-[#2962ff]">
                </label>
    `;

    if (isTrend || isRect || isFib) {
        styleHtml += `
                <label class="flex items-center justify-between bg-tv-bg/60 px-2.5 py-1.5 rounded-lg border border-tv-border/60 cursor-pointer">
                    <span class="text-white">Kéo dài sang trái (Extend Left)</span>
                    <input type="checkbox" id="dsExtendLeft" ${d.extendLeft ? 'checked' : ''} class="w-4 h-4 accent-[#2962ff]">
                </label>
                <label class="flex items-center justify-between bg-tv-bg/60 px-2.5 py-1.5 rounded-lg border border-tv-border/60 cursor-pointer">
                    <span class="text-white">Kéo dài sang phải (Extend Right)</span>
                    <input type="checkbox" id="dsExtendRight" ${d.extendRight ? 'checked' : ''} class="w-4 h-4 accent-[#2962ff]">
                </label>
        `;
    }

    if (isTrend) {
        styleHtml += `
                <label class="flex items-center justify-between bg-tv-bg/60 px-2.5 py-1.5 rounded-lg border border-tv-border/60 cursor-pointer">
                    <span class="text-white">Hiện thông số chênh lệch giá, % & số nến</span>
                    <input type="checkbox" id="dsShowStats" ${d.showStats ? 'checked' : ''} class="w-4 h-4 accent-[#2962ff]">
                </label>
                <label class="flex items-center justify-between bg-tv-bg/60 px-2.5 py-1.5 rounded-lg border border-tv-border/60 cursor-pointer">
                    <span class="text-white">Hiện nhãn giá 2 đầu điểm neo</span>
                    <input type="checkbox" id="dsShowPriceLabel" ${d.showPriceLabel ? 'checked' : ''} class="w-4 h-4 accent-[#2962ff]">
                </label>
        `;
    }

    if (isHline) {
        styleHtml += `
                <label class="flex items-center justify-between bg-tv-bg/60 px-2.5 py-1.5 rounded-lg border border-tv-border/60 cursor-pointer">
                    <span class="text-white">Hiện nhãn giá trên đường ngang</span>
                    <input type="checkbox" id="dsShowPriceLabel" ${d.showPriceLabel !== false ? 'checked' : ''} class="w-4 h-4 accent-[#2962ff]">
                </label>
        `;
    }

    if (isVline) {
        styleHtml += `
                <label class="flex items-center justify-between bg-tv-bg/60 px-2.5 py-1.5 rounded-lg border border-tv-border/60 cursor-pointer">
                    <span class="text-white">Hiện nhãn ngày giờ trên đường dọc</span>
                    <input type="checkbox" id="dsShowTimeLabel" ${d.showTimeLabel ? 'checked' : ''} class="w-4 h-4 accent-[#2962ff]">
                </label>
        `;
    }

    if (isRect) {
        styleHtml += `
                <label class="flex items-center justify-between bg-tv-bg/60 px-2.5 py-1.5 rounded-lg border border-tv-border/60 cursor-pointer">
                    <span class="text-white">Tô màu nền bên trong vùng</span>
                    <input type="checkbox" id="dsFillBg" ${d.fillBg !== false ? 'checked' : ''} class="w-4 h-4 accent-[#2962ff]">
                </label>
                <label class="flex items-center justify-between bg-tv-bg/60 px-2.5 py-1.5 rounded-lg border border-tv-border/60 cursor-pointer">
                    <span class="text-white">Hiện đường trung bình giữa (50%)</span>
                    <input type="checkbox" id="dsShowMidline" ${d.showMidline ? 'checked' : ''} class="w-4 h-4 accent-[#2962ff]">
                </label>
                <label class="flex items-center justify-between bg-tv-bg/60 px-2.5 py-1.5 rounded-lg border border-tv-border/60 cursor-pointer">
                    <span class="text-white">Hiện giá biên trên & dưới</span>
                    <input type="checkbox" id="dsShowPriceLabel" ${d.showPriceLabel ? 'checked' : ''} class="w-4 h-4 accent-[#2962ff]">
                </label>
                <div class="flex items-center justify-between bg-tv-bg/60 px-2.5 py-1.5 rounded-lg border border-tv-border/60">
                    <span class="text-white">Độ đậm nền (0 - 1)</span>
                    <input type="number" id="dsFillOpacity" step="0.05" min="0" max="1" value="${d.fillOpacity !== undefined ? d.fillOpacity : 0.16}" class="bg-tv-panel border border-tv-border rounded px-2 py-0.5 text-white font-mono w-20 text-right">
                </div>
        `;
    }

    if (isFib) {
        styleHtml += `
                <label class="flex items-center justify-between bg-tv-bg/60 px-2.5 py-1.5 rounded-lg border border-tv-border/60 cursor-pointer">
                    <span class="text-white">Hiện đường chéo xu hướng nối điểm</span>
                    <input type="checkbox" id="dsShowTrendline" ${d.showTrendline !== false ? 'checked' : ''} class="w-4 h-4 accent-[#2962ff]">
                </label>
                <label class="flex items-center justify-between bg-tv-bg/60 px-2.5 py-1.5 rounded-lg border border-tv-border/60 cursor-pointer">
                    <span class="text-white">Hiện nhãn tỷ lệ Fib</span>
                    <input type="checkbox" id="dsShowLabels" ${d.showLabels !== false ? 'checked' : ''} class="w-4 h-4 accent-[#2962ff]">
                </label>
                <label class="flex items-center justify-between bg-tv-bg/60 px-2.5 py-1.5 rounded-lg border border-tv-border/60 cursor-pointer">
                    <span class="text-white">Hiện giá trị mức giá bên cạnh</span>
                    <input type="checkbox" id="dsShowPrices" ${d.showPrices !== false ? 'checked' : ''} class="w-4 h-4 accent-[#2962ff]">
                </label>
                <label class="flex items-center justify-between bg-tv-bg/60 px-2.5 py-1.5 rounded-lg border border-tv-border/60 cursor-pointer">
                    <span class="text-white">Hiển thị dạng phần trăm (%)</span>
                    <input type="checkbox" id="dsFibPercentMode" ${d.fibPercentMode ? 'checked' : ''} class="w-4 h-4 accent-[#2962ff]">
                </label>
                <label class="flex items-center justify-between bg-tv-bg/60 px-2.5 py-1.5 rounded-lg border border-tv-border/60 cursor-pointer">
                    <span class="text-white">Canh nhãn nằm bên phải</span>
                    <input type="checkbox" id="dsLabelRight" ${d.labelRight ? 'checked' : ''} class="w-4 h-4 accent-[#2962ff]">
                </label>
                ${d.type === 'fib_retracement' ? `
                <label class="flex items-center justify-between bg-tv-bg/60 px-2.5 py-1.5 rounded-lg border border-tv-border/60 cursor-pointer">
                    <span class="text-white">Đảo ngược chiều Fibonacci (Reverse)</span>
                    <input type="checkbox" id="dsReverseFib" ${d.reverseFib ? 'checked' : ''} class="w-4 h-4 accent-[#2962ff]">
                </label>
                <label class="flex items-center justify-between bg-tv-bg/60 px-2.5 py-1.5 rounded-lg border border-tv-border/60 cursor-pointer">
                    <span class="text-white">Tô màu nền giữa các vùng Fib</span>
                    <input type="checkbox" id="dsFillBg" ${d.fillBg !== false ? 'checked' : ''} class="w-4 h-4 accent-[#2962ff]">
                </label>` : ''}
                ${d.type === 'fib_timezone' ? `
                <label class="flex items-center justify-between bg-tv-bg/60 px-2.5 py-1.5 rounded-lg border border-tv-border/60 cursor-pointer">
                    <span class="text-white">Tô màu nền xen kẽ giữa các múi thời gian</span>
                    <input type="checkbox" id="dsFillBg" ${d.fillBg ? 'checked' : ''} class="w-4 h-4 accent-[#2962ff]">
                </label>
                <label class="flex items-center justify-between bg-tv-bg/60 px-2.5 py-1.5 rounded-lg border border-tv-border/60 cursor-pointer">
                    <span class="text-white">Đặt nhãn số Fib ở cạnh dưới biểu đồ</span>
                    <input type="checkbox" id="dsLabelBottom" ${d.labelBottom ? 'checked' : ''} class="w-4 h-4 accent-[#2962ff]">
                </label>` : ''}
        `;
    }

    if (isText) {
        styleHtml += `
                <label class="flex items-center justify-between bg-tv-bg/60 px-2.5 py-1.5 rounded-lg border border-tv-border/60 cursor-pointer">
                    <span class="text-white">Hiện khung nền sau chữ</span>
                    <input type="checkbox" id="dsShowBackground" ${d.showBackground ? 'checked' : ''} class="w-4 h-4 accent-[#2962ff]">
                </label>
        `;
    }

    if (!isFib) {
        styleHtml += `
            <div class="font-bold text-white border-b border-tv-border pb-1 pt-1">3. Văn bản nhãn đính kèm</div>
            <div class="flex items-center gap-2">
                <input type="text" id="dsText" value="${(d.text || '').replace(/"/g, '&quot;')}" placeholder="Nhập chữ hiển thị trên công cụ..." class="flex-1 bg-tv-bg border border-tv-border rounded-lg px-2.5 py-1.5 text-white focus:outline-none focus:border-tv-active">
                <input type="number" id="dsFontSize" min="9" max="28" value="${d.fontSize || (isText ? 12 : 11)}" title="Cỡ chữ (px)" class="w-16 bg-tv-bg border border-tv-border rounded-lg px-2 py-1.5 text-white font-mono text-right">
            </div>
        `;
    }
    styleHtml += `</div></div>`;
    document.getElementById('drawSettingsStylePane').innerHTML = styleHtml;

    // --- TAB 2: TỌA ĐỘ GIÁ THỦ CÔNG & CÁC MỨC FIBONACCI ---
    let coordsHtml = `<div class="space-y-3">
        <div class="font-bold text-white border-b border-tv-border pb-1">Nhập tọa độ giá thủ công (USD gốc)</div>
        <div class="space-y-2">
            ${d.p1 !== undefined ? `<div class="flex items-center justify-between bg-tv-bg/60 px-2.5 py-2 rounded-lg border border-tv-border/60">
                <span class="text-tv-text">Giá điểm 1 (P1)</span>
                <input type="number" step="any" id="dsCoordP1" value="${d.p1}" class="bg-tv-panel border border-tv-border rounded px-2.5 py-1 text-white font-mono w-36 text-right">
            </div>` : ''}
            ${d.p2 !== undefined ? `<div class="flex items-center justify-between bg-tv-bg/60 px-2.5 py-2 rounded-lg border border-tv-border/60">
                <span class="text-tv-text">Giá điểm 2 (P2)</span>
                <input type="number" step="any" id="dsCoordP2" value="${d.p2}" class="bg-tv-panel border border-tv-border rounded px-2.5 py-1 text-white font-mono w-36 text-right">
            </div>` : ''}
            ${d.p3 !== undefined ? `<div class="flex items-center justify-between bg-tv-bg/60 px-2.5 py-2 rounded-lg border border-tv-border/60">
                <span class="text-tv-text">Giá điểm 3 (P3)</span>
                <input type="number" step="any" id="dsCoordP3" value="${d.p3}" class="bg-tv-panel border border-tv-border rounded px-2.5 py-1 text-white font-mono w-36 text-right">
            </div>` : ''}
        </div>
    `;

    if (isFib) {
        const curLevels = (Array.isArray(d.customFibLevels) && d.customFibLevels.length)
            ? d.customFibLevels
            : getDefaultFibLevelsForType(d.type);
        coordsHtml += `
            <div class="font-bold text-white border-b border-tv-border pb-1 pt-2">Tùy chỉnh từng mức Fibonacci (Bật/Tắt, Tỷ lệ, Màu)</div>
            <div class="grid grid-cols-2 gap-1.5 max-h-56 overflow-y-auto thin-scrollbar pr-1">
                ${curLevels.map((lv, idx) => `
                    <div class="flex items-center justify-between gap-1.5 bg-tv-bg/60 px-2 py-1.5 rounded-lg border border-tv-border/60">
                        <input type="checkbox" data-fib-idx="${idx}" class="ds-fib-en w-3.5 h-3.5 accent-[#2962ff]" ${lv.enabled !== false ? 'checked' : ''}>
                        <input type="number" step="0.001" data-fib-idx="${idx}" value="${lv.lvl}" class="ds-fib-val bg-tv-panel border border-tv-border rounded px-1.5 py-0.5 text-white font-mono w-16 text-right text-[11px]">
                        <input type="color" data-fib-idx="${idx}" value="${lv.color || '#2962ff'}" class="ds-fib-col w-6 h-5 rounded cursor-pointer bg-transparent border-0">
                    </div>
                `).join('')}
            </div>
        `;
    }
    coordsHtml += `</div>`;
    document.getElementById('drawSettingsCoordsPane').innerHTML = coordsHtml;

    switchDrawSettingsTab('style');
    document.getElementById('drawingSettingsModal').classList.remove('hidden');
    window.lucide && lucide.createIcons();
}

document.getElementById('selDrawSettingsBtn')?.addEventListener('click', () => {
    if (state.selectedDrawId) openDrawingSettingsModal(state.selectedDrawId);
});
document.getElementById('tabDrawStyleBtn')?.addEventListener('click', () => switchDrawSettingsTab('style'));
document.getElementById('tabDrawCoordsBtn')?.addEventListener('click', () => switchDrawSettingsTab('coords'));
document.getElementById('closeDrawSettingsModal')?.addEventListener('click', () => document.getElementById('drawingSettingsModal').classList.add('hidden'));
document.getElementById('cancelDrawSettingsBtn')?.addEventListener('click', () => document.getElementById('drawingSettingsModal').classList.add('hidden'));

document.getElementById('resetDrawSettingsBtn')?.addEventListener('click', () => {
    const list = state.drawings[state.symbol] || [];
    const d = list.find(item => item.id === editingDrawingId);
    if (!d) return;
    d.color = d.type === 'hline' || d.type === 'vline' ? '#38bdf8' : '#2962ff';
    d.lineWidth = 1.6;
    d.lineStyle = 'solid';
    d.visible = true;
    d.extendLeft = false;
    d.extendRight = false;
    d.showStats = false;
    d.showPriceLabel = d.type === 'hline';
    d.showTimeLabel = false;
    d.fillBg = true;
    d.fillOpacity = 0.16;
    d.showMidline = false;
    d.showTrendline = true;
    d.showLabels = true;
    d.showPrices = true;
    d.fibPercentMode = false;
    d.labelRight = false;
    d.labelBottom = false;
    d.reverseFib = false;
    d.showBackground = false;
    d.text = '';
    d.fontSize = d.type === 'text' ? 12 : 11;
    delete d.customFibLevels;
    persistDrawings();
    updateSelectedDrawingToolbar();
    renderChart();
    openDrawingSettingsModal(d.id);
    showToast('Đã đặt lại cài đặt mặc định cho công cụ');
});

document.getElementById('applyDrawSettingsBtn')?.addEventListener('click', () => {
    const list = state.drawings[state.symbol] || [];
    const d = list.find(item => item.id === editingDrawingId);
    if (!d) return;

    const getVal = id => document.getElementById(id)?.value;
    const getChk = id => document.getElementById(id)?.checked;

    if (getVal('dsColor')) d.color = getVal('dsColor');
    if (getVal('dsWidth')) d.lineWidth = Math.max(0.5, Math.min(8, parseFloat(getVal('dsWidth')) || 1.6));
    if (getVal('dsLineStyle')) d.lineStyle = getVal('dsLineStyle');
    if (document.getElementById('dsVisible')) d.visible = getChk('dsVisible');
    if (document.getElementById('dsExtendLeft')) d.extendLeft = getChk('dsExtendLeft');
    if (document.getElementById('dsExtendRight')) d.extendRight = getChk('dsExtendRight');
    if (document.getElementById('dsShowStats')) d.showStats = getChk('dsShowStats');
    if (document.getElementById('dsShowPriceLabel')) d.showPriceLabel = getChk('dsShowPriceLabel');
    if (document.getElementById('dsShowTimeLabel')) d.showTimeLabel = getChk('dsShowTimeLabel');
    if (document.getElementById('dsFillBg')) d.fillBg = getChk('dsFillBg');
    if (document.getElementById('dsShowMidline')) d.showMidline = getChk('dsShowMidline');
    if (document.getElementById('dsFillOpacity')) d.fillOpacity = Math.max(0, Math.min(1, parseFloat(getVal('dsFillOpacity')) || 0.16));
    if (document.getElementById('dsShowTrendline')) d.showTrendline = getChk('dsShowTrendline');
    if (document.getElementById('dsShowLabels')) d.showLabels = getChk('dsShowLabels');
    if (document.getElementById('dsShowPrices')) d.showPrices = getChk('dsShowPrices');
    if (document.getElementById('dsFibPercentMode')) d.fibPercentMode = getChk('dsFibPercentMode');
    if (document.getElementById('dsLabelRight')) d.labelRight = getChk('dsLabelRight');
    if (document.getElementById('dsLabelBottom')) d.labelBottom = getChk('dsLabelBottom');
    if (document.getElementById('dsReverseFib')) d.reverseFib = getChk('dsReverseFib');
    if (document.getElementById('dsShowBackground')) d.showBackground = getChk('dsShowBackground');
    if (document.getElementById('dsText')) d.text = getVal('dsText').trim();
    if (document.getElementById('dsFontSize')) d.fontSize = Math.max(8, Math.min(32, parseInt(getVal('dsFontSize'), 10) || 11));

    const p1 = parseFloat(getVal('dsCoordP1'));
    if (!isNaN(p1)) d.p1 = p1;
    const p2 = parseFloat(getVal('dsCoordP2'));
    if (!isNaN(p2)) d.p2 = p2;
    const p3 = parseFloat(getVal('dsCoordP3'));
    if (!isNaN(p3)) d.p3 = p3;

    const fibEnEls = document.querySelectorAll('.ds-fib-en');
    if (fibEnEls.length) {
        const valEls = document.querySelectorAll('.ds-fib-val');
        const colEls = document.querySelectorAll('.ds-fib-col');
        const nextLevels = [];
        fibEnEls.forEach((chk, i) => {
            const lvlNum = parseFloat(valEls[i]?.value);
            if (!isNaN(lvlNum)) {
                nextLevels.push({
                    lvl: lvlNum,
                    color: colEls[i]?.value || '#2962ff',
                    enabled: chk.checked
                });
            }
        });
        if (nextLevels.length) d.customFibLevels = nextLevels;
    }

    persistDrawings();
    updateSelectedDrawingToolbar();
    renderChart();
    document.getElementById('drawingSettingsModal')?.classList.add('hidden');
    showToast('Đã cập nhật thiết lập công cụ vẽ');
});
