let wsStream = null, editingIndId = null, settingsModalIndId = null;

let activeFibTool = 'fib_retracement';

function renderTimeframeDropdownList() {
    const listEl = document.getElementById('timeframeDropdownList');
    if (!listEl) return;
    const favs = state.favoriteTimeframes || ['5m', '15m', '1h', '4h', '1d'];
    listEl.innerHTML = Object.entries(TIMEFRAMES).map(([k, v]) => {
        const isCur = k === state.timeframe;
        const isFav = favs.includes(k);
        return `<div class="flex items-center justify-between px-3 py-1.5 hover:bg-tv-hover ${isCur ? 'bg-tv-active/15 text-tv-active font-bold' : 'text-tv-text'}">
            <button data-pick-tf="${k}" class="flex-1 text-left">${v.label}</button>
            <button data-star-tf="${k}" title="${isFav ? 'Bỏ ghim khỏi thanh trên' : 'Ghim lên thanh trên'}" class="p-0.5 ${isFav ? 'text-amber-400' : 'text-tv-muted hover:text-white'}">
                ${isFav ? '★' : '☆'}
            </button>
        </div>`;
    }).join('');

    listEl.querySelectorAll('button[data-pick-tf]').forEach(btn => {
        btn.onclick = () => {
            document.getElementById('timeframeDropdownMenu').classList.add('hidden');
            loadChartData(state.symbol, btn.dataset.pickTf);
        };
    });
    listEl.querySelectorAll('button[data-star-tf]').forEach(btn => {
        btn.onclick = (e) => {
            e.stopPropagation();
            const tfKey = btn.dataset.starTf;
            const curFavs = [...(state.favoriteTimeframes || ['5m', '15m', '1h', '4h', '1d'])];
            const idx = curFavs.indexOf(tfKey);
            if (idx !== -1) {
                if (curFavs.length > 1) curFavs.splice(idx, 1);
            } else {
                curFavs.push(tfKey);
            }
            const order = Object.keys(TIMEFRAMES);
            state.favoriteTimeframes = curFavs.sort((a, b) => order.indexOf(a) - order.indexOf(b));
            saveWorkspaceState();
            renderUIControls();
            renderTimeframeDropdownList();
        };
    });
}

function renderUIControls() {
    // 5. Thanh khung thời gian gọn gàng: hiển thị các khung được gắn sao ★ + khung hiện tại + nút xổ xuống
    const tfBox = document.getElementById('timeframeGroup');
    const favs = state.favoriteTimeframes || ['5m', '15m', '1h', '4h', '1d'];
    const order = Object.keys(TIMEFRAMES);
    const visibleTfs = Array.from(new Set([...favs, state.timeframe])).sort((a, b) => order.indexOf(a) - order.indexOf(b));
    tfBox.innerHTML = visibleTfs.map(k => {
        const v = TIMEFRAMES[k];
        if (!v) return '';
        return `<button data-tf="${k}" class="tf-btn px-2 py-1 rounded text-xs ${k === state.timeframe ? 'font-bold bg-tv-active/20 text-tv-active' : 'text-tv-muted hover:text-white'}">${v.label}</button>`;
    }).join('');
    tfBox.querySelectorAll('.tf-btn').forEach(b => b.onclick = () => loadChartData(state.symbol, b.dataset.tf));

    // Thanh công cụ bên trái: Con trỏ, Đường xu hướng, Đường ngang, Đường dọc, Fibonacci (có submenu 3 loại), Hình chữ nhật, Văn bản, Thước đo, Xóa tất cả
    const isFibActive = ['fib_retracement', 'fib_extension', 'fib_channel', 'fib_timezone'].includes(state.activeTool);
    const tools = [
        { ico: 'crosshair', tool: '', title: 'Con trỏ chữ thập (Crosshair)' },
        { ico: 'slash', tool: 'trendline', title: 'Đường xu hướng (Trend Line)' },
        { ico: 'minus', tool: 'hline', title: 'Đường nằm ngang (Horizontal Line)' },
        { ico: 'more-vertical', tool: 'vline', title: 'Đường thẳng đứng (Vertical Line)' },
        { ico: 'git-commit-horizontal', tool: activeFibTool, title: 'Công cụ Fibonacci (Nhấp mũi tên để chọn loại Fib)', hasSub: true, isFib: true },
        { ico: 'square', tool: 'rect', title: 'Hình chữ nhật (Rectangle)' },
        { ico: 'type', tool: 'text', title: 'Văn bản ghi chú (Text)' },
        { ico: 'ruler', tool: 'ruler', title: 'Thước đo khoảng cách giá & % (Hoặc giữ Shift + Kéo chuột)' },
        { ico: 'trash-2', tool: 'clear', title: 'Xóa toàn bộ hình vẽ trên mã này' }
    ];

    const tb = document.getElementById('leftToolbar');
    tb.innerHTML = tools.map(item => {
        const active = item.isFib ? isFibActive : (state.activeTool === item.tool);
        return `<div class="relative flex items-center justify-center w-full">
            <button data-tool="${item.tool}" title="${item.title}" class="w-8 h-8 rounded-lg flex items-center justify-center ${active ? 'bg-tv-active/20 text-tv-active' : 'text-tv-muted hover:bg-tv-hover hover:text-white'}">
                <i data-lucide="${item.ico}" class="w-4 h-4"></i>
            </button>
            ${item.hasSub ? `<button data-sub="fib" title="Chọn loại Fibonacci" class="absolute right-0.5 bottom-0.5 w-3 h-3 rounded bg-tv-bg border border-tv-border flex items-center justify-center text-[8px] text-tv-muted hover:text-white">▸</button>` : ''}
        </div>`;
    }).join('');

    tb.querySelectorAll('button[data-tool]').forEach(b => b.onclick = () => {
        const t = b.dataset.tool;
        if (t === 'clear') {
            state.drawings[state.symbol] = [];
            state.selectedDrawId = null;
            if (typeof updateSelectedDrawingToolbar === 'function') updateSelectedDrawingToolbar();
            persistDrawings();
            return renderChart();
        }
        state.activeTool = (!t || state.activeTool === t) ? null : t;
        const promptPill = document.getElementById('drawPromptPill');
        const promptTxt = document.getElementById('drawPromptText');
        promptPill.classList.toggle('hidden', !state.activeTool);
        if (state.activeTool && promptTxt) {
            const pMap = {
                ruler: 'Kéo từ điểm đầu đến điểm cuối để đo giá & %',
                fib_retracement: 'Kéo từ đỉnh xuống đáy (hoặc đáy lên đỉnh) để vẽ Fib Thoái lui',
                fib_extension: 'Click điểm 1 -> Kéo điểm 2 -> Click điểm 3 để vẽ Fib Mở rộng',
                fib_channel: 'Kéo đường kênh gốc (2 điểm) -> Click điểm 3 mở rộng kênh Fib',
                fib_timezone: 'Kéo 2 điểm để xác định bước thời gian cơ sở (0 → 1) cho Múi thời gian Fib'
            };
            promptTxt.textContent = pMap[state.activeTool] || 'Click điểm đầu tiên trên biểu đồ';
        }
        renderUIControls();
    });

    tb.querySelectorAll('button[data-sub="fib"]').forEach(sb => {
        sb.onclick = (e) => {
            e.stopPropagation();
            const popup = document.getElementById('toolSubmenuPopup');
            const rect = sb.getBoundingClientRect();
            const fibOptions = [
                { id: 'fib_retracement', label: 'Fib Thoái lui (Retracement)', desc: '0 · 0.236 · 0.382 · 0.5 · 0.618 · 1' },
                { id: 'fib_extension', label: 'Fib Mở rộng theo xu hướng (3 điểm)', desc: 'Mục tiêu 0.618 · 1.0 · 1.618 · 2.618' },
                { id: 'fib_channel', label: 'Kênh Fibonacci (Fib Channel)', desc: 'Các đường kênh song song tỷ lệ Fib' },
                { id: 'fib_timezone', label: 'Múi thời gian Fib (Fib Time Zone)', desc: 'Các mốc thời gian dọc 0 · 1 · 2 · 3 · 5 · 8 · 13 · 21 · 34...' }
            ];
            popup.innerHTML = `<div class="px-3 py-1 text-[10px] font-bold uppercase text-tv-muted border-b border-tv-border/60">Công cụ Fibonacci</div>` +
                fibOptions.map(opt => `<button data-fib-pick="${opt.id}" class="w-full text-left px-3 py-2 hover:bg-tv-hover flex flex-col ${activeFibTool === opt.id ? 'bg-tv-active/15' : ''}">
                    <span class="font-semibold ${activeFibTool === opt.id ? 'text-tv-active' : 'text-white'}">${opt.label}</span>
                    <span class="text-[10px] text-tv-muted">${opt.desc}</span>
                </button>`).join('');
            popup.style.left = `${rect.right + 6}px`;
            popup.style.top = `${Math.max(48, rect.top - 10)}px`;
            popup.classList.remove('hidden');

            popup.querySelectorAll('button[data-fib-pick]').forEach(pick => {
                pick.onclick = () => {
                    activeFibTool = pick.dataset.fibPick;
                    state.activeTool = activeFibTool;
                    popup.classList.add('hidden');
                    const promptPill = document.getElementById('drawPromptPill');
                    const promptTxt = document.getElementById('drawPromptText');
                    promptPill.classList.remove('hidden');
                    if (promptTxt) {
                        promptTxt.textContent = activeFibTool === 'fib_retracement'
                            ? 'Kéo từ đỉnh xuống đáy (hoặc đáy lên đỉnh) để vẽ Fib Thoái lui'
                            : (activeFibTool === 'fib_timezone'
                                ? 'Kéo 2 điểm để xác định bước thời gian cơ sở (0 → 1) cho Múi thời gian Fib'
                                : 'Click điểm 1 -> Kéo điểm 2 -> Click điểm 3 để hoàn tất Fib');
                    }
                    renderUIControls();
                };
            });
        };
    });

    window.lucide && lucide.createIcons();
}

function exitDrawTool() {
    state.activeTool = null; state.pendingDraw = null;
    document.getElementById('drawPromptPill').classList.add('hidden');
    document.getElementById('textAnnotationPopup').classList.add('hidden');
    renderUIControls(); renderChart();
}

function removeIndicatorById(indId) {
    const target = state.activeIndicators.find(x => x.id === indId);
    if (!target) return;
    state.activeIndicators = state.activeIndicators.filter(x => x.id !== indId);
    if (editingIndId === indId) editingIndId = null;
    if (settingsModalIndId === indId) {
        settingsModalIndId = null;
        document.getElementById('indSettingsModal')?.classList.add('hidden');
    }
    saveWorkspaceState();
    pushUndoSnapshot();
    renderActiveIndicatorsUI();
    if (typeof updateAutoScaleUI === 'function') updateAutoScaleUI();
    renderChart();
    showToast(`Đã xóa chỉ báo: ${target.name}`);
}

function removeAllIndicators() {
    if (!state.activeIndicators.length) return;
    state.activeIndicators = [];
    editingIndId = null;
    settingsModalIndId = null;
    saveWorkspaceState();
    pushUndoSnapshot();
    renderActiveIndicatorsUI();
    if (typeof updateAutoScaleUI === 'function') updateAutoScaleUI();
    renderChart();
    showToast('Đã xóa toàn bộ chỉ báo khỏi biểu đồ');
}

function renderActiveIndicatorsUI() {
    const n = state.activeIndicators.length;
    document.getElementById('activeIndCountBadge').textContent = n;
    document.getElementById('activeIndCountBadge').classList.toggle('hidden', n === 0);

    const tBtn = document.getElementById('toggleOverlayListBtn');
    const shortcutBtn = document.getElementById('quickIndSettingsShortcut');
    const rmAllBtn = document.getElementById('removeAllIndicatorsBtn');
    const list = document.getElementById('activeOverlayList');
    const chev = document.getElementById('overlayChevronIcon');

    tBtn.classList.toggle('hidden', n === 0);
    tBtn.classList.toggle('inline-flex', n > 0);
    shortcutBtn.classList.toggle('hidden', n === 0);
    shortcutBtn.classList.toggle('inline-flex', n > 0);
    if (rmAllBtn) {
        rmAllBtn.classList.toggle('hidden', n === 0);
        rmAllBtn.classList.toggle('inline-flex', n > 0);
    }

    document.getElementById('overlayCountLabel').textContent = n;
    if (chev) chev.setAttribute('data-lucide', state.overlayListCollapsed ? 'chevron-down' : 'chevron-up');

    list.classList.toggle('hidden', n === 0 || state.overlayListCollapsed);
    list.innerHTML = '';

    state.activeIndicators.forEach(ind => {
        const isVis = ind.visible !== false;
        const row = document.createElement('div');
        row.className = 'inline-flex items-center space-x-1.5 bg-tv-panel/95 border border-tv-border rounded-lg px-2 py-0.5 text-[11px] shadow-sm';
        row.innerHTML = `
            <span class="w-2 h-2 rounded-full ${ind.overlay ? 'bg-tv-active' : 'bg-purple-400'}"></span>
            <span class="font-medium ${isVis ? 'text-white' : 'text-tv-muted line-through'} truncate max-w-[140px]">${ind.name}</span>
            <button class="eye text-tv-muted hover:text-white p-0.5" title="Ẩn/Hiện trên biểu đồ"><i data-lucide="${isVis ? 'eye' : 'eye-off'}" class="w-3 h-3"></i></button>
            <button class="cfg text-tv-muted hover:text-amber-400 p-0.5" title="Thiết lập thông số & màu sắc"><i data-lucide="settings" class="w-3 h-3"></i></button>
            <button class="cod text-tv-muted hover:text-emerald-400 p-0.5" title="Xem / Sửa mã code"><i data-lucide="code-2" class="w-3 h-3"></i></button>
            <button class="rm text-tv-muted hover:text-tv-down p-0.5" title="Xóa chỉ báo khỏi biểu đồ"><i data-lucide="trash-2" class="w-3 h-3"></i></button>
        `;
        row.querySelector('.eye').onclick = () => { ind.visible = !isVis; saveWorkspaceState(); pushUndoSnapshot(); renderActiveIndicatorsUI(); renderChart(); };
        row.querySelector('.cfg').onclick = () => openIndicatorSettingsModal(ind.id, 'params');
        row.querySelector('.cod').onclick = () => openIndicatorSettingsModal(ind.id, 'code');
        row.querySelector('.rm').onclick = () => removeIndicatorById(ind.id);
        list.appendChild(row);
    });
    window.lucide && lucide.createIcons();
}

// Modal thiết lập: Tắt/mở chức năng trong indi + Thông số đầu vào + Màu sắc & Bật/Tắt từng đường vẽ + Mã code
function openIndicatorSettingsModal(indId, initialTab = 'params') {
    const ind = state.activeIndicators.find(x => x.id === indId);
    if (!ind) return;
    settingsModalIndId = indId;
    document.getElementById('indSettingsTitle').textContent = `Cài đặt: ${ind.name}`;
    document.getElementById('indModalCodeTextarea').value = ind.code;

    const parsed = evaluateIndicatorScript(ind.code, state.candles, ind.params || {}, ind.colors || {}, ind.widths || {}, ind.plotVisible || {});
    const pane = document.getElementById('indSettingsParamsPane');
    let html = `<div class="space-y-3">`;

    // Phần 1: Tắt / Mở các chức năng trong Indi (input.bool)
    if (parsed.boolInputs.length > 0) {
        html += `<div class="font-bold text-white border-b border-tv-border pb-1">1. Tắt / Mở chức năng trong Indi</div>`;
        parsed.boolInputs.forEach(bInp => {
            html += `<label class="flex items-center justify-between gap-2 bg-tv-bg/60 px-2.5 py-2 rounded-lg border border-tv-border/60 cursor-pointer hover:border-tv-active/60">
                <span class="text-white font-medium">${bInp.label}</span>
                <input type="checkbox" data-bool-param="${bInp.name}" ${bInp.value ? 'checked' : ''} class="ind-bool-inp w-4 h-4 accent-[#2962ff] rounded cursor-pointer">
            </label>`;
        });
    }

    // Phần 2: Thông số đầu vào (Inputs)
    if (parsed.inputs.length > 0) {
        html += `<div class="font-bold text-white border-b border-tv-border pb-1 pt-1">2. Thông số đầu vào (Inputs)</div>`;
        parsed.inputs.forEach(inp => {
            html += `<div class="flex items-center justify-between gap-2">
                <label class="text-tv-text">${inp.label} <span class="text-tv-muted font-mono text-[10px]">(${inp.name})</span></label>
                <input type="number" step="any" data-param="${inp.name}" value="${inp.value}" class="ind-param-inp bg-tv-bg border border-tv-border rounded-lg px-2.5 py-1 text-white font-mono w-24 text-right focus:outline-none focus:border-tv-active">
            </div>`;
        });
    }

    // Phần 2a: Tùy chọn chế độ hiển thị (input.string)
    if (parsed.stringInputs && parsed.stringInputs.length > 0) {
        html += `<div class="font-bold text-white border-b border-tv-border pb-1 pt-1">Chế độ & Vị trí hiển thị</div>`;
        parsed.stringInputs.forEach(sInp => {
            const optsHtml = (sInp.options || [sInp.value]).map(opt =>
                `<option value="${opt}" ${opt === sInp.value ? 'selected' : ''} class="bg-tv-panel text-white">${opt}</option>`
            ).join('');
            html += `<div class="flex items-center justify-between gap-2 bg-tv-bg/60 px-2.5 py-1.5 rounded-lg border border-tv-border/60">
                <label class="text-white font-medium">${sInp.label}</label>
                <select data-str-param="${sInp.name}" class="ind-str-inp bg-tv-panel border border-tv-border rounded-lg px-2 py-1 text-white text-xs focus:outline-none focus:border-tv-active">
                    ${optsHtml}
                </select>
            </div>`;
        });
    }

    // Phần 2b: Tùy chỉnh màu sắc Mua / Bán (input.color)
    if (parsed.colorInputs && parsed.colorInputs.length > 0) {
        html += `<div class="font-bold text-white border-b border-tv-border pb-1 pt-1">Màu sắc nến Mua / Bán</div>`;
        parsed.colorInputs.forEach(cInp => {
            html += `<div class="flex items-center justify-between gap-2 bg-tv-bg/60 px-2.5 py-1.5 rounded-lg border border-tv-border/60">
                <label class="text-white font-medium">${cInp.label}</label>
                <input type="color" data-color-param="${cInp.name}" value="${cInp.value}" class="ind-color-param-inp w-8 h-6 rounded cursor-pointer bg-transparent border-0">
            </div>`;
        });
    }

    // Phần 3: Bật/tắt, Màu sắc & Độ dày từng đường vẽ plot()
    if (parsed.plots.length > 0) {
        html += `<div class="font-bold text-white border-b border-tv-border pb-1 pt-1">3. Bật / Tắt & Màu sắc từng đường vẽ</div>`;
        parsed.plots.forEach(pl => {
            const safeHex = (pl.color && pl.color.startsWith('#')) ? pl.color.slice(0, 7) : '#089981';
            const colorControlHtml = pl.hasDynamicColor
                ? `<span class="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">Xanh / Đỏ theo nến</span>`
                : `<input type="color" data-plot-col="${pl.title}" value="${safeHex}" class="ind-col-inp w-7 h-6 rounded cursor-pointer bg-transparent border-0">`;
            html += `<div class="flex items-center justify-between gap-2 bg-tv-bg/60 p-2 rounded-lg border border-tv-border/60">
                <label class="flex items-center space-x-2 cursor-pointer min-w-0">
                    <input type="checkbox" data-plot-vis="${pl.title}" ${pl.enabled ? 'checked' : ''} class="ind-plot-vis w-4 h-4 accent-[#2962ff] rounded cursor-pointer shrink-0">
                    <span class="font-medium text-white truncate max-w-[160px]">${pl.title}</span>
                </label>
                <div class="flex items-center space-x-2 shrink-0">
                    ${colorControlHtml}
                    <input type="number" step="0.2" min="0.5" max="6" data-plot-w="${pl.title}" value="${pl.width}" title="Độ dày nét" class="ind-w-inp bg-tv-panel border border-tv-border rounded px-1.5 py-0.5 text-white font-mono w-14 text-right text-[11px]">
                </div>
            </div>`;
        });
    }
    html += `</div>`;
    pane.innerHTML = html;

    switchSettingsTab(initialTab);
    document.getElementById('indSettingsModal').classList.remove('hidden');
}

function switchSettingsTab(tab) {
    const isParams = tab === 'params';
    document.getElementById('indSettingsParamsPane').classList.toggle('hidden', !isParams);
    document.getElementById('indSettingsCodePane').classList.toggle('hidden', isParams);
    document.getElementById('tabIndParamsBtn').className = isParams ? 'py-2.5 px-3 border-b-2 border-tv-active text-white' : 'py-2.5 px-3 border-b-2 border-transparent text-tv-muted hover:text-white';
    document.getElementById('tabIndCodeBtn').className = !isParams ? 'py-2.5 px-3 border-b-2 border-tv-active text-white' : 'py-2.5 px-3 border-b-2 border-transparent text-tv-muted hover:text-white';
}

document.getElementById('tabIndParamsBtn').onclick = () => switchSettingsTab('params');
document.getElementById('tabIndCodeBtn').onclick = () => switchSettingsTab('code');
document.getElementById('closeIndSettingsModal').onclick = () => document.getElementById('indSettingsModal').classList.add('hidden');
document.getElementById('cancelIndSettingsBtn').onclick = () => document.getElementById('indSettingsModal').classList.add('hidden');

document.getElementById('applyIndSettingsBtn').onclick = () => {
    const ind = state.activeIndicators.find(x => x.id === settingsModalIndId);
    if (!ind) return;
    ind.code = document.getElementById('indModalCodeTextarea').value;
    ind.params = ind.params || {};
    ind.colors = ind.colors || {};
    ind.widths = ind.widths || {};
    ind.plotVisible = ind.plotVisible || {};

    document.querySelectorAll('.ind-bool-inp').forEach(el => { ind.params[el.dataset.boolParam] = el.checked; });
    document.querySelectorAll('.ind-str-inp').forEach(el => { ind.params[el.dataset.strParam] = el.value; });
    document.querySelectorAll('.ind-color-param-inp').forEach(el => { ind.params[el.dataset.colorParam] = el.value; });
    document.querySelectorAll('.ind-param-inp').forEach(el => { ind.params[el.dataset.param] = parseFloat(el.value); });
    document.querySelectorAll('.ind-plot-vis').forEach(el => { ind.plotVisible[el.dataset.plotVis] = el.checked; });
    document.querySelectorAll('.ind-col-inp').forEach(el => { ind.colors[el.dataset.plotCol] = el.value; });
    document.querySelectorAll('.ind-w-inp').forEach(el => { ind.widths[el.dataset.plotW] = parseFloat(el.value) || 1.6; });

    const recheck = evaluateIndicatorScript(ind.code, state.candles, ind.params, ind.colors, ind.widths, ind.plotVisible);
    if (recheck.title) ind.name = recheck.title;
    ind.overlay = recheck.overlay;

    saveWorkspaceState();
    pushUndoSnapshot();
    renderActiveIndicatorsUI();
    renderChart();
    document.getElementById('indSettingsModal').classList.add('hidden');
    showToast('Đã cập nhật thiết lập chỉ báo');
};

document.getElementById('openInMainEditorBtn').onclick = () => {
    const ind = state.activeIndicators.find(x => x.id === settingsModalIndId);
    if (!ind) return;
    document.getElementById('indSettingsModal').classList.add('hidden');
    editingIndId = ind.id;
    editingCustomScriptId = null;
    document.getElementById('editorScriptName').value = ind.name;
    document.getElementById('pineCodeTextarea').value = ind.code;
    document.getElementById('pineEditorPanel').classList.remove('hidden');
    resizeCanvas();
};
document.getElementById('deleteIndFromSettingsBtn').onclick = () => {
    if (settingsModalIndId) removeIndicatorById(settingsModalIndId);
};

function addIndicator(name, code) {
    const p = evaluateIndicatorScript(code, state.candles);
    if (!p.isDgtVolumeProfile && p.plots.length === 0 && p.hlines.length === 0) {
        const errDetail = p.errors.length ? p.errors[0] : 'Không tìm thấy lệnh plot() hoặc hline() hợp lệ.';
        showToast('Lỗi biên dịch: ' + errDetail);
        return false;
    }
    state.activeIndicators.push({
        id: 'ind_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5),
        name: p.title || name,
        code,
        overlay: p.overlay,
        visible: true,
        paneHeight: 95,
        vOffset: 0,
        vZoom: 1,
        params: {},
        colors: {},
        widths: {},
        plotVisible: {}
    });
    saveWorkspaceState();
    pushUndoSnapshot();
    renderActiveIndicatorsUI();
    renderChart();
    showToast('Đã thêm ' + (p.title || name));
    return true;
}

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

async function loadChartData(sym, tf, keepView = false) {
    state.symbol = sym; state.timeframe = tf; saveWorkspaceState();
    const a = ASSETS[sym], t = TIMEFRAMES[tf];
    document.getElementById('symbolCodeText').textContent = sym;
    document.getElementById('symbolBadge').textContent = a.badge;
    document.getElementById('legendHeader').textContent = `${sym} · ${t.label}`;
    renderUIControls();

    let pr = a.basePrice * 0.92, now = Math.floor(Date.now() / 1000 / t.seconds) * t.seconds;
    const barCount = tf === '1Y' ? 15 : 800;
    state.candles = Array.from({ length: barCount }, (_, i) => {
        const o = pr, c = i === barCount - 1 ? a.basePrice : o * (1 + (Math.random() - 0.48) * (tf === '1Y' ? 0.35 : 0.012)); pr = c;
        return { time: now - (barCount - 1 - i) * t.seconds, open: o, high: Math.max(o, c) * 1.01, low: Math.min(o, c) * 0.99, close: c, volume: 100 };
    });
    if (!keepView) { state.view.offset = -6; resetAllVerticalScales(); }
    if (typeof syncCurrencyControlUI === 'function') syncCurrencyControlUI();
    renderChart();

    try {
        const res = await fetch(`https://api.binance.com/api/v3/klines?symbol=${a.binanceSym}&interval=${t.binance}&limit=1000`);
        if (res.ok) {
            const raw = await res.json();
            const parsed = raw.map(r => ({ time: Math.floor(r[0] / 1000), open: +r[1], high: +r[2], low: +r[3], close: +r[4], volume: +r[5] }));
            state.candles = tf === '1Y' ? aggregateYearlyBars(parsed) : parsed;
            renderChart();
        }
    } catch (_) {}

    if (wsStream) try { wsStream.close(); } catch (_) {}
    try {
        wsStream = new WebSocket(`wss://stream.binance.com:9443/ws/${a.binanceSym.toLowerCase()}@kline_${t.binance}`);
        wsStream.onmessage = ev => {
            const k = JSON.parse(ev.data).k; if (!k) return;
            const c = +k.c, h = +k.h, l = +k.l, o = +k.o, v = +k.v;
            const last = state.candles[state.candles.length - 1];
            if (tf === '1Y' && last) {
                last.high = Math.max(last.high, h); last.low = Math.min(last.low, l); last.close = c;
            } else {
                const bar = { time: Math.floor(k.t / 1000), open: o, high: h, low: l, close: c, volume: v };
                last && last.time === bar.time ? Object.assign(last, bar) : state.candles.push(bar);
            }
            document.getElementById('headerPrice').textContent = fmtConvertedPrice(c, a.decimals);
            renderChart();
        };
    } catch (_) {}
}

let editingCustomScriptId = null;
let indLibActiveTab = 'all';

function getAccountDisplayOwner() {
    if (typeof authState !== 'undefined' && authState.currentUser) {
        return authState.currentUser.displayName || authState.currentUser.email;
    }
    return 'Khách (Thiết bị này)';
}

function refreshPersonalScriptsUI() {
    const owner = getAccountDisplayOwner();
    const edBadge = document.getElementById('editorOwnerBadge');
    if (edBadge) edBadge.textContent = `Kho riêng: ${owner}`;
    const libBadge = document.getElementById('libAccountOwnerBadge');
    if (libBadge) libBadge.textContent = owner;
    const cntBadge = document.getElementById('personalIndCountBadge');
    if (cntBadge) cntBadge.textContent = (state.customScripts || []).length;

    // Cập nhật danh sách chọn nhanh trong Pine Editor (gồm Indi riêng của tài khoản + Mẫu hệ thống)
    const sel = document.getElementById('editorTemplateSelect');
    if (!sel) return;
    const prevVal = sel.value;
    let optsHtml = '';
    if (state.customScripts && state.customScripts.length > 0) {
        optsHtml += `<optgroup label="★ Indi riêng của ${owner}">`;
        state.customScripts.forEach((s, i) => {
            const sid = s.id || `cs_${i}`;
            optsHtml += `<option value="custom:${sid}">★ ${s.name}</option>`;
        });
        optsHtml += `</optgroup>`;
    }
    optsHtml += `<optgroup label="Mẫu hệ thống">`;
    Object.entries(SCRIPT_TEMPLATES).forEach(([k, tpl]) => {
        optsHtml += `<option value="tpl:${k}">${tpl.name}</option>`;
    });
    optsHtml += `</optgroup>`;
    sel.innerHTML = optsHtml;
    if (prevVal && [...sel.options].some(o => o.value === prevVal)) {
        sel.value = prevVal;
    }
}

function renderIndicatorsLibraryModal() {
    refreshPersonalScriptsUI();
    const box = document.getElementById('indicatorLibraryList');
    const q = (document.getElementById('indSearchInput')?.value || '').trim().toLowerCase();

    document.getElementById('tabLibAllBtn').className = indLibActiveTab === 'all'
        ? 'pb-2 border-b-2 border-tv-active text-white'
        : 'pb-2 border-b-2 border-transparent text-tv-muted hover:text-white';
    document.getElementById('tabLibPersonalBtn').className = indLibActiveTab === 'personal'
        ? 'pb-2 border-b-2 border-tv-active text-white'
        : 'pb-2 border-b-2 border-transparent text-tv-muted hover:text-white';

    const personalItems = (state.customScripts || []).map((s, idx) => ({
        id: s.id || `cs_${idx}`,
        idx,
        name: s.name,
        code: s.code,
        isPersonal: true,
        updatedAt: s.updatedAt || null
    }));

    const builtinItems = Object.entries(SCRIPT_TEMPLATES).map(([k, tpl]) => ({
        id: k,
        name: tpl.name,
        code: tpl.code,
        isPersonal: false
    }));

    let items = indLibActiveTab === 'personal' ? personalItems : [...personalItems, ...builtinItems];
    if (q) {
        items = items.filter(it => it.name.toLowerCase().includes(q) || it.code.toLowerCase().includes(q));
    }

    if (!items.length) {
        box.innerHTML = `<div class="p-6 text-center text-xs text-tv-muted space-y-2">
            <div>${indLibActiveTab === 'personal' ? 'Tài khoản này chưa lưu chỉ báo tự code nào.' : 'Không tìm thấy chỉ báo phù hợp.'}</div>
            <button id="emptyCreateCustomIndBtn" class="px-3 py-1.5 rounded-lg bg-emerald-600/20 border border-emerald-500/40 text-emerald-300 hover:bg-emerald-600 hover:text-white font-semibold">+ Mở trình viết code chỉ báo riêng</button>
        </div>`;
        const btn = document.getElementById('emptyCreateCustomIndBtn');
        if (btn) btn.onclick = () => {
            document.getElementById('indicatorsModal').classList.add('hidden');
            document.getElementById('newCustomScriptBtn').click();
        };
        return;
    }

    box.innerHTML = items.map((it, rowIdx) => `
        <div class="flex justify-between items-center gap-2 p-2.5 rounded-xl bg-tv-bg border ${it.isPersonal ? 'border-emerald-500/40' : 'border-tv-border/60'}">
            <div class="min-w-0">
                <div class="flex items-center space-x-1.5">
                    ${it.isPersonal ? '<span class="px-1.5 py-0.2 rounded bg-emerald-500/20 text-emerald-300 text-[10px] font-bold shrink-0">Cá nhân</span>' : '<span class="px-1.5 py-0.2 rounded bg-tv-panel text-tv-muted text-[10px] shrink-0">Hệ thống</span>'}
                    <span class="text-xs font-bold text-white truncate">${it.name}</span>
                </div>
            </div>
            <div class="flex items-center space-x-1.5 shrink-0">
                ${it.isPersonal ? `
                    <button data-edit-cs="${it.idx}" title="Mở code để sửa" class="px-2 py-1 rounded bg-tv-panel hover:bg-tv-hover border border-tv-border text-emerald-300 text-[11px]">Sửa code</button>
                    <button data-del-cs="${it.idx}" title="Xóa khỏi kho cá nhân" class="p-1 rounded bg-tv-panel hover:bg-tv-down/20 border border-tv-border text-tv-muted hover:text-tv-down"><i data-lucide="trash-2" class="w-3.5 h-3.5"></i></button>
                ` : ''}
                <button data-add-item="${rowIdx}" class="px-2.5 py-1 rounded bg-tv-active hover:bg-blue-600 text-white text-xs font-semibold">Thêm vào chart</button>
            </div>
        </div>
    `).join('');

    box.querySelectorAll('button[data-add-item]').forEach(b => {
        b.onclick = () => {
            const it = items[+b.dataset.addItem];
            if (addIndicator(it.name, it.code)) {
                document.getElementById('indicatorsModal').classList.add('hidden');
            }
        };
    });

    box.querySelectorAll('button[data-edit-cs]').forEach(b => {
        b.onclick = () => {
            const idx = +b.dataset.editCs;
            const cs = state.customScripts[idx];
            if (!cs) return;
            editingIndId = null;
            editingCustomScriptId = cs.id || `cs_${idx}`;
            document.getElementById('editorScriptName').value = cs.name;
            document.getElementById('pineCodeTextarea').value = cs.code;
            document.getElementById('indicatorsModal').classList.add('hidden');
            document.getElementById('pineEditorPanel').classList.remove('hidden');
            resizeCanvas();
        };
    });

    box.querySelectorAll('button[data-del-cs]').forEach(b => {
        b.onclick = () => {
            const idx = +b.dataset.delCs;
            const removed = state.customScripts[idx];
            state.customScripts.splice(idx, 1);
            saveWorkspaceState();
            renderIndicatorsLibraryModal();
            showToast(`Đã xóa "${removed?.name || 'Indi'}" khỏi kho cá nhân`);
        };
    });

    window.lucide && lucide.createIcons();
}

document.getElementById('toggleOverlayListBtn').onclick = () => {
    state.overlayListCollapsed = !state.overlayListCollapsed;
    saveWorkspaceState();
    renderActiveIndicatorsUI();
};
document.getElementById('removeAllIndicatorsBtn').onclick = () => removeAllIndicators();
document.getElementById('quickIndSettingsShortcut').onclick = () => {
    if (state.activeIndicators.length > 0) {
        openIndicatorSettingsModal(state.activeIndicators[state.activeIndicators.length - 1].id, 'params');
    }
};
document.getElementById('toggleEditorBtn').onclick = () => {
    refreshPersonalScriptsUI();
    document.getElementById('pineEditorPanel').classList.toggle('hidden');
    resizeCanvas();
};
document.getElementById('closeEditorBtn').onclick = () => { document.getElementById('pineEditorPanel').classList.add('hidden'); resizeCanvas(); };

document.getElementById('newCustomScriptBtn').onclick = () => {
    editingIndId = null;
    editingCustomScriptId = null;
    document.getElementById('editorScriptName').value = 'Indi Riêng Của Tôi';
    document.getElementById('pineCodeTextarea').value = `//@version=6
indicator("Indi Riêng Của Tôi", overlay=true)
len = input.int(21, "Chu kỳ EMA")
emaLine = ta.ema(close, len)
plot(emaLine, "EMA Riêng", "#00e676", 2)`;
    showToast('Đã tạo khung code chỉ báo mới');
};

document.getElementById('editorTemplateSelect').onchange = e => {
    const val = e.target.value;
    editingIndId = null;
    if (val.startsWith('custom:')) {
        const sid = val.slice(7);
        const idx = (state.customScripts || []).findIndex((s, i) => (s.id || `cs_${i}`) === sid);
        const cs = state.customScripts[idx];
        if (cs) {
            editingCustomScriptId = sid;
            document.getElementById('editorScriptName').value = cs.name;
            document.getElementById('pineCodeTextarea').value = cs.code;
        }
    } else if (val.startsWith('tpl:')) {
        const tpl = SCRIPT_TEMPLATES[val.slice(4)];
        editingCustomScriptId = null;
        if (tpl) {
            document.getElementById('editorScriptName').value = tpl.name;
            document.getElementById('pineCodeTextarea').value = tpl.code;
        }
    }
};

document.getElementById('addScriptToChartBtn').onclick = () => {
    const name = document.getElementById('editorScriptName').value.trim() || 'Custom Indicator';
    const code = document.getElementById('pineCodeTextarea').value;
    const p = evaluateIndicatorScript(code, state.candles);
    if (!p.isDgtVolumeProfile && p.plots.length === 0 && p.hlines.length === 0) {
        const errDetail = p.errors.length ? p.errors[0] : 'Không tìm thấy lệnh plot() hoặc hline() hợp lệ.';
        showToast('Lỗi biên dịch: ' + errDetail);
        return;
    }
    if (editingIndId) {
        const ind = state.activeIndicators.find(x => x.id === editingIndId);
        if (ind) {
            ind.name = p.title || name;
            ind.code = code;
            ind.overlay = p.overlay;
            saveWorkspaceState();
            renderActiveIndicatorsUI();
            showToast('Đã cập nhật ' + ind.name);
            return renderChart();
        }
    }
    addIndicator(name, code);
};

document.getElementById('saveScriptToLibBtn').onclick = () => {
    const rawName = document.getElementById('editorScriptName').value.trim();
    const code = document.getElementById('pineCodeTextarea').value;
    const parsed = evaluateIndicatorScript(code, state.candles);
    if (!parsed.isDgtVolumeProfile && parsed.plots.length === 0 && parsed.hlines.length === 0) {
        const errDetail = parsed.errors.length ? parsed.errors[0] : 'Code chưa có lệnh plot() hoặc hline() hợp lệ.';
        showToast('Không thể lưu - Lỗi code: ' + errDetail);
        return;
    }
    const finalName = rawName || parsed.title || 'Indi Cá Nhân';
    state.customScripts = state.customScripts || [];

    if (editingCustomScriptId) {
        const idx = state.customScripts.findIndex((s, i) => (s.id || `cs_${i}`) === editingCustomScriptId);
        if (idx !== -1) {
            state.customScripts[idx] = { ...state.customScripts[idx], name: finalName, code, updatedAt: Date.now() };
            saveWorkspaceState();
            refreshPersonalScriptsUI();
            showToast(`Đã cập nhật "${finalName}" vào kho riêng của ${getAccountDisplayOwner()}`);
            return;
        }
    }

    const existingIdx = state.customScripts.findIndex(s => s.name.toLowerCase() === finalName.toLowerCase());
    if (existingIdx !== -1) {
        state.customScripts[existingIdx] = { ...state.customScripts[existingIdx], name: finalName, code, updatedAt: Date.now() };
        editingCustomScriptId = state.customScripts[existingIdx].id || `cs_${existingIdx}`;
    } else {
        const newId = 'cs_' + Date.now() + '_' + Math.random().toString(36).slice(2, 5);
        state.customScripts.push({ id: newId, name: finalName, code, updatedAt: Date.now() });
        editingCustomScriptId = newId;
    }
    saveWorkspaceState();
    refreshPersonalScriptsUI();
    showToast(`Đã lưu "${finalName}" vào kho riêng của ${getAccountDisplayOwner()}`);
};

document.getElementById('indicatorsBtn').onclick = () => {
    indLibActiveTab = 'all';
    if (document.getElementById('indSearchInput')) document.getElementById('indSearchInput').value = '';
    renderIndicatorsLibraryModal();
    document.getElementById('indicatorsModal').classList.remove('hidden');
};
document.getElementById('tabLibAllBtn').onclick = () => { indLibActiveTab = 'all'; renderIndicatorsLibraryModal(); };
document.getElementById('tabLibPersonalBtn').onclick = () => { indLibActiveTab = 'personal'; renderIndicatorsLibraryModal(); };
document.getElementById('indSearchInput').oninput = () => renderIndicatorsLibraryModal();
document.getElementById('openEditorFromLibBtn').onclick = () => {
    document.getElementById('indicatorsModal').classList.add('hidden');
    refreshPersonalScriptsUI();
    document.getElementById('pineEditorPanel').classList.remove('hidden');
    resizeCanvas();
};
document.getElementById('closeIndicatorsModal').onclick = () => document.getElementById('indicatorsModal').classList.add('hidden');
function renderSymbolSearchModalList(query = '') {
    const res = document.getElementById('symbolSearchResults');
    const q = query.trim().toLowerCase();
    const entries = Object.entries(ASSETS).filter(([k, a]) =>
        !q || k.toLowerCase().includes(q) || a.ticker.toLowerCase().includes(q) || a.name.toLowerCase().includes(q) || (a.category || '').toLowerCase().includes(q)
    );
    if (!entries.length) {
        res.innerHTML = `<div class="p-4 text-center text-xs text-tv-muted">Không tìm thấy mã phù hợp.</div>`;
        return;
    }
    res.innerHTML = entries.map(([k, a]) => {
        const inWl = (state.watchlist || []).includes(k);
        return `<div class="flex items-center justify-between px-3 py-2 hover:bg-tv-hover rounded-lg text-xs gap-2">
            <button data-open-sym="${k}" class="flex-1 flex items-center justify-between text-left min-w-0">
                <div class="flex items-center space-x-2 min-w-0">
                    <span class="w-5 h-5 rounded-full bg-tv-bg border border-tv-border text-[10px] font-bold flex items-center justify-center shrink-0" style="color:${a.color}">${a.badge}</span>
                    <div class="min-w-0">
                        <div class="font-bold text-white truncate">${a.ticker} <span class="text-[10px] font-normal text-tv-muted">· ${k}</span></div>
                        <div class="text-[10px] text-tv-muted truncate">${a.name}</div>
                    </div>
                </div>
                <span class="text-[10px] px-1.5 py-0.5 rounded bg-tv-bg text-tv-muted font-mono shrink-0 ml-2">${a.category || ''}</span>
            </button>
            <button data-star-sym="${k}" title="${inWl ? 'Bỏ khỏi danh sách theo dõi' : 'Thêm vào danh sách theo dõi'}" class="px-2 py-1 rounded-lg border text-[11px] font-semibold shrink-0 ${inWl ? 'bg-amber-500/20 border-amber-500/50 text-amber-300' : 'bg-tv-bg border-tv-border text-tv-muted hover:text-white'}">
                ${inWl ? '★ Đã theo dõi' : '☆ Theo dõi'}
            </button>
        </div>`;
    }).join('');

    res.querySelectorAll('button[data-open-sym]').forEach(b => {
        b.onclick = () => {
            document.getElementById('symbolModal').classList.add('hidden');
            loadChartData(b.dataset.openSym, state.timeframe);
            if (typeof renderWatchlist === 'function') renderWatchlist();
        };
    });
    res.querySelectorAll('button[data-star-sym]').forEach(b => {
        b.onclick = (e) => {
            e.stopPropagation();
            if (typeof toggleWatchlistSymbol === 'function') toggleWatchlistSymbol(b.dataset.starSym);
            renderSymbolSearchModalList(document.getElementById('symbolSearchInput')?.value || '');
        };
    });
}

function openSymbolModal(focusSearch = true) {
    const inp = document.getElementById('symbolSearchInput');
    if (inp) inp.value = '';
    renderSymbolSearchModalList('');
    document.getElementById('symbolModal').classList.remove('hidden');
    if (focusSearch && inp) setTimeout(() => inp.focus(), 30);
}

document.getElementById('symbolSelectBtn').onclick = () => openSymbolModal(true);
document.getElementById('symbolSearchInput').oninput = e => renderSymbolSearchModalList(e.target.value);
document.getElementById('closeSymbolModal').onclick = () => document.getElementById('symbolModal').classList.add('hidden');
document.getElementById('logScaleBtn').onclick = () => { state.logScale = !state.logScale; saveWorkspaceState(); renderChart(); };
document.getElementById('autoScaleBtn').onclick = () => resetAllVerticalScales('Auto Scale');
document.getElementById('resetAllStateBtn').onclick = () => { const { wsKey } = getWorkspaceKeys(); localStorage.removeItem(wsKey); state.activeIndicators = []; saveWorkspaceState(); renderActiveIndicatorsUI(); resetAllVerticalScales('Đã reset mặc định cho tài khoản hiện tại'); };
// Watchlist toggle handled by watchlist.js
document.getElementById('cancelDrawBtn').onclick = exitDrawTool;
document.getElementById('cancelTextAnnotationBtn').onclick = exitDrawTool;
document.getElementById('confirmTextAnnotationBtn').onclick = () => {
    const txt = document.getElementById('textAnnotationInput').value.trim();
    if (txt && window._txtPt) { (state.drawings[state.symbol] ||= []).push({ id: 'd_' + Date.now(), type: 'text', ...window._txtPt, text: txt }); persistDrawings(); }
    exitDrawTool();
};

document.getElementById('pineCodeTextarea').value = SCRIPT_TEMPLATES.sonic_r.code;
document.getElementById('editorScriptName').value = SCRIPT_TEMPLATES.sonic_r.name;
if (typeof initWatchlistControls === 'function') initWatchlistControls();
refreshPersonalScriptsUI();
renderActiveIndicatorsUI();
resizeCanvas();
loadChartData(state.symbol, state.timeframe, Boolean(savedWs));

// --- SỰ KIỆN TÀI KHOẢN CÁ NHÂN & ĐỒNG BỘ ---
let authFormMode = 'login';
document.getElementById('accountBtn').onclick = () => {
    renderSavedAccountsList();
    renderAuthHeaderUI();
    const savedCfg = localStorage.getItem(CLOUD_CONFIG_KEY);
    if (savedCfg) document.getElementById('firebaseConfigInput').value = savedCfg;
    document.getElementById('authModal').classList.remove('hidden');
};
document.getElementById('closeAuthModal').onclick = () => document.getElementById('authModal').classList.add('hidden');
document.getElementById('googleSignInBtn').onclick = () => signInWithGoogleAccount();
document.getElementById('authSignOutBtn').onclick = () => signOutAccount();

document.getElementById('tabAuthLoginBtn').onclick = () => {
    authFormMode = 'login';
    document.getElementById('authNameInput').classList.add('hidden');
    document.getElementById('tabAuthLoginBtn').className = 'text-tv-active border-b-2 border-tv-active pb-1';
    document.getElementById('tabAuthRegisterBtn').className = 'text-tv-muted hover:text-white pb-1';
    document.getElementById('authSubmitBtn').textContent = 'Đăng nhập vào không gian riêng';
};
document.getElementById('tabAuthRegisterBtn').onclick = () => {
    authFormMode = 'register';
    document.getElementById('authNameInput').classList.remove('hidden');
    document.getElementById('tabAuthRegisterBtn').className = 'text-tv-active border-b-2 border-tv-active pb-1';
    document.getElementById('tabAuthLoginBtn').className = 'text-tv-muted hover:text-white pb-1';
    document.getElementById('authSubmitBtn').textContent = 'Đăng ký & Tạo không gian riêng';
};
document.getElementById('authSubmitBtn').onclick = () => submitEmailAuth(authFormMode);
document.getElementById('exportProfileBtn').onclick = () => exportUserProfileBackup();
document.getElementById('importProfileInput').onchange = e => {
    importUserProfileBackup(e.target.files?.[0]);
    e.target.value = '';
};
document.getElementById('saveFirebaseConfigBtn').onclick = () => {
    const raw = document.getElementById('firebaseConfigInput').value.trim();
    if (!raw) {
        localStorage.removeItem(CLOUD_CONFIG_KEY);
        return showToast('Đã xóa cấu hình Firebase');
    }
    try {
        JSON.parse(raw);
        localStorage.setItem(CLOUD_CONFIG_KEY, raw);
        if (initFirebaseIfConfigured()) showToast('Đã kết nối Firebase Cloud thành công!');
        else showToast('Cấu hình Firebase chưa đủ trường apiKey/projectId');
    } catch (_) {
        showToast('JSON cấu hình Firebase không hợp lệ');
    }
};

initFirebaseIfConfigured();
renderAuthHeaderUI();
refreshPersonalScriptsUI();


// --- SỰ KIỆN MENU KHUNG THỜI GIAN XỔ XUỐNG, VOLUME NHANH & THANH CHỈNH SỬA HÌNH VẼ ---
document.getElementById('timeframeDropdownBtn')?.addEventListener('click', e => {
    e.stopPropagation();
    const menu = document.getElementById('timeframeDropdownMenu');
    const btnRect = e.currentTarget.getBoundingClientRect();
    renderTimeframeDropdownList();
    menu.style.left = `${Math.max(8, btnRect.left - 110)}px`;
    menu.style.top = `${btnRect.bottom + 4}px`;
    menu.classList.toggle('hidden');
});

document.addEventListener('click', e => {
    const tfMenu = document.getElementById('timeframeDropdownMenu');
    if (tfMenu && !tfMenu.contains(e.target) && !e.target.closest('#timeframeDropdownBtn')) {
        tfMenu.classList.add('hidden');
    }
    const subPop = document.getElementById('toolSubmenuPopup');
    if (subPop && !subPop.contains(e.target)) {
        subPop.classList.add('hidden');
    }
});

document.querySelectorAll('#selectedDrawingToolbar button[data-dcol]').forEach(btn => {
    btn.onclick = () => {
        const list = state.drawings[state.symbol] || [];
        const sel = list.find(d => d.id === state.selectedDrawId);
        if (!sel) return;
        sel.color = btn.dataset.dcol;
        persistDrawings();
        renderChart();
    };
});

document.getElementById('selDrawStyleCycleBtn')?.addEventListener('click', () => {
    const list = state.drawings[state.symbol] || [];
    const sel = list.find(d => d.id === state.selectedDrawId);
    if (!sel) return;
    const styles = ['solid', 'dashed', 'dotted'];
    sel.lineStyle = styles[(styles.indexOf(sel.lineStyle || 'solid') + 1) % styles.length];
    persistDrawings();
    updateSelectedDrawingToolbar();
    renderChart();
});

document.getElementById('selDrawWidthCycleBtn')?.addEventListener('click', () => {
    const list = state.drawings[state.symbol] || [];
    const sel = list.find(d => d.id === state.selectedDrawId);
    if (!sel) return;
    const widths = [1, 1.6, 2.5, 4];
    sel.lineWidth = widths[(widths.indexOf(sel.lineWidth || 1.6) + 1) % widths.length];
    persistDrawings();
    updateSelectedDrawingToolbar();
    renderChart();
});

document.getElementById('selDrawCloneBtn')?.addEventListener('click', () => {
    const list = state.drawings[state.symbol] || [];
    const sel = list.find(d => d.id === state.selectedDrawId);
    if (!sel) return;
    const tfSec = TIMEFRAMES[state.timeframe].seconds * 2;
    const stepP = (geom.maxP - geom.minP) * 0.02;
    const copy = JSON.parse(JSON.stringify(sel));
    copy.id = 'd_' + Date.now();
    if (copy.t1 !== undefined) copy.t1 += tfSec;
    if (copy.t2 !== undefined) copy.t2 += tfSec;
    if (copy.t3 !== undefined) copy.t3 += tfSec;
    if (copy.p1 !== undefined) copy.p1 -= stepP;
    if (copy.p2 !== undefined) copy.p2 -= stepP;
    if (copy.p3 !== undefined) copy.p3 -= stepP;
    list.push(copy);
    state.selectedDrawId = copy.id;
    persistDrawings();
    updateSelectedDrawingToolbar();
    renderChart();
    showToast('Đã nhân bản hình vẽ');
});

document.getElementById('selDrawDeleteBtn')?.addEventListener('click', () => {
    deleteSelectedDrawing();
});


// ==========================================
// 6. QUY ĐỔI TỶ GIÁ NGAY GÓC PHẢI THƯỚC GIÁ
// ==========================================
function syncCurrencyControlUI() {
    const sel = document.getElementById('currencySelect');
    const rateBtn = document.getElementById('editCurrencyRateBtn');
    if (!sel) return;
    const code = (state.displayCurrency && CURRENCIES[state.displayCurrency]) ? state.displayCurrency : 'USD';
    sel.value = code;
    const cur = getActiveCurrency();
    if (rateBtn) {
        if (code === 'USD') {
            rateBtn.classList.add('hidden');
        } else {
            rateBtn.classList.remove('hidden');
            const fmtR = cur.rate >= 100 ? Math.round(cur.rate).toLocaleString('en-US') : cur.rate.toFixed(2);
            rateBtn.textContent = `1$=${fmtR}`;
        }
    }
    const lastBar = state.candles[state.candles.length - 1];
    const dec = ASSETS[state.symbol]?.decimals ?? 2;
    if (lastBar) {
        const hdrP = document.getElementById('headerPrice');
        if (hdrP) hdrP.textContent = fmtConvertedPrice(lastBar.close, dec);
    }
}

document.getElementById('currencySelect')?.addEventListener('change', e => {
    state.displayCurrency = e.target.value || 'USD';
    saveWorkspaceState();
    syncCurrencyControlUI();
    renderChart();
    const cur = getActiveCurrency();
    showToast(`Đã chuyển thước giá sang ${cur.label}${cur.code !== 'USD' ? ` (1 USD = ${cur.rate} ${cur.code})` : ''}`);
});

document.getElementById('editCurrencyRateBtn')?.addEventListener('click', () => {
    const cur = getActiveCurrency();
    if (cur.code === 'USD') return;
    const raw = prompt(`Nhập tỷ giá quy đổi thủ công cho 1 USD sang ${cur.code}:`, String(cur.rate));
    if (raw === null) return;
    const val = parseFloat(raw.replace(/,/g, ''));
    if (!isNaN(val) && val > 0) {
        state.customCurrencyRates = state.customCurrencyRates || {};
        state.customCurrencyRates[cur.code] = val;
        saveWorkspaceState();
        syncCurrencyControlUI();
        renderChart();
        showToast(`Đã cập nhật tỷ giá: 1 USD = ${val.toLocaleString('en-US')} ${cur.code}`);
    } else {
        showToast('Tỷ giá không hợp lệ');
    }
});

// Tự động cập nhật tỷ giá thực tế từ API miễn phí nếu kết nối được (không chặn offline)
(async function fetchLiveFxRates() {
    try {
        const res = await fetch('https://open.er-api.com/v6/latest/USD');
        if (!res.ok) return;
        const data = await res.json();
        if (data && data.rates) {
            Object.keys(CURRENCIES).forEach(code => {
                if (code !== 'USD' && data.rates[code]) {
                    CURRENCIES[code].rate = Number(data.rates[code]);
                }
            });
            syncCurrencyControlUI();
            if (state.candles.length) renderChart();
        }
    } catch (_) {}
})();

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
    d.reverseFib = false;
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
    document.getElementById('drawingSettingsModal').classList.add('hidden');
    showToast('Đã áp dụng thiết lập công cụ vẽ');
});

syncCurrencyControlUI();

// ==========================================
// 8. KẾT NỐI NÚT HOÀN TÁC (UNDO) & LÀM LẠI (REDO)
// ==========================================
document.getElementById('undoActionBtn')?.addEventListener('click', () => performUndo());
document.getElementById('redoActionBtn')?.addEventListener('click', () => performRedo());
initHistoryBaseline();
