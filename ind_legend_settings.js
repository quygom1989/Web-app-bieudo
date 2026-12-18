// Module Danh sách Chỉ báo trên biểu đồ (Mũi tên ẩn/hiện gọn nhẹ) & Modal Thiết lập Chỉ báo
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
    if (window.heatmapController) window.heatmapController.syncWithActiveIndicators();
    if (typeof updateAutoScaleUI === 'function') updateAutoScaleUI();
    renderChart();
    showToast(`Đã xóa chỉ báo: ${target.name}`);
}

function renderActiveIndicatorsUI() {
    const n = state.activeIndicators.length;
    const countBadge = document.getElementById('activeIndCountBadge');
    if (countBadge) {
        countBadge.textContent = n;
        countBadge.classList.toggle('hidden', n === 0);
    }

    const tBtn = document.getElementById('toggleOverlayListBtn');
    const list = document.getElementById('activeOverlayList');
    const chev = document.getElementById('overlayChevronIcon');

    if (tBtn) {
        tBtn.classList.toggle('hidden', n === 0);
        tBtn.classList.toggle('inline-flex', n > 0);
    }

    const ovLabel = document.getElementById('overlayCountLabel');
    if (ovLabel) ovLabel.textContent = n;
    if (chev) chev.setAttribute('data-lucide', state.overlayListCollapsed ? 'chevron-down' : 'chevron-up');

    if (list) {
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
            row.querySelector('.eye').onclick = () => {
                ind.visible = !isVis;
                saveWorkspaceState();
                pushUndoSnapshot();
                renderActiveIndicatorsUI();
                if (window.heatmapController) window.heatmapController.syncWithActiveIndicators();
                renderChart();
            };
            row.querySelector('.cfg').onclick = () => openIndicatorSettingsModal(ind.id, 'params');
            row.querySelector('.cod').onclick = () => openIndicatorSettingsModal(ind.id, 'code');
            row.querySelector('.rm').onclick = () => removeIndicatorById(ind.id);
            list.appendChild(row);
        });
    }
    window.lucide && lucide.createIcons();
}

function openIndicatorSettingsModal(indId, initialTab = 'params') {
    const ind = state.activeIndicators.find(x => x.id === indId);
    if (!ind) return;
    settingsModalIndId = indId;
    document.getElementById('indSettingsTitle').textContent = `Cài đặt: ${ind.name}`;
    document.getElementById('indModalCodeTextarea').value = ind.code;

    const parsed = evaluateIndicatorScript(ind.code, state.candles, ind.params || {}, ind.colors || {}, ind.widths || {}, ind.plotVisible || {});
    const pane = document.getElementById('indSettingsParamsPane');
    let html = `<div class="space-y-3">`;

    if (parsed.boolInputs.length > 0) {
        html += `<div class="font-bold text-white border-b border-tv-border pb-1">1. Tắt / Mở chức năng trong Indi</div>`;
        parsed.boolInputs.forEach(bInp => {
            html += `<label class="flex items-center justify-between gap-2 bg-tv-bg/60 px-2.5 py-2 rounded-lg border border-tv-border/60 cursor-pointer hover:border-tv-active/60">
                <span class="text-white font-medium">${bInp.label}</span>
                <input type="checkbox" data-bool-param="${bInp.name}" ${bInp.value ? 'checked' : ''} class="ind-bool-inp w-4 h-4 accent-[#2962ff] rounded cursor-pointer">
            </label>`;
        });
    }

    if (parsed.inputs.length > 0) {
        html += `<div class="font-bold text-white border-b border-tv-border pb-1 pt-1">2. Thông số đầu vào (Inputs)</div>`;
        parsed.inputs.forEach(inp => {
            html += `<div class="flex items-center justify-between gap-2">
                <label class="text-tv-text">${inp.label} <span class="text-tv-muted font-mono text-[10px]">(${inp.name})</span></label>
                <input type="number" step="any" data-param="${inp.name}" value="${inp.value}" class="ind-param-inp bg-tv-bg border border-tv-border rounded-lg px-2.5 py-1 text-white font-mono w-24 text-right focus:outline-none focus:border-tv-active">
            </div>`;
        });
    }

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

    if (parsed.colorInputs && parsed.colorInputs.length > 0) {
        html += `<div class="font-bold text-white border-b border-tv-border pb-1 pt-1">Màu sắc nến Mua / Bán</div>`;
        parsed.colorInputs.forEach(cInp => {
            html += `<div class="flex items-center justify-between gap-2 bg-tv-bg/60 px-2.5 py-1.5 rounded-lg border border-tv-border/60">
                <label class="text-white font-medium">${cInp.label}</label>
                <input type="color" data-color-param="${cInp.name}" value="${cInp.value}" class="ind-color-param-inp w-8 h-6 rounded cursor-pointer bg-transparent border-0">
            </div>`;
        });
    }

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

document.getElementById('tabIndParamsBtn')?.addEventListener('click', () => switchSettingsTab('params'));
document.getElementById('tabIndCodeBtn')?.addEventListener('click', () => switchSettingsTab('code'));
document.getElementById('closeIndSettingsModal')?.addEventListener('click', () => document.getElementById('indSettingsModal').classList.add('hidden'));
document.getElementById('cancelIndSettingsBtn')?.addEventListener('click', () => document.getElementById('indSettingsModal').classList.add('hidden'));

document.getElementById('applyIndSettingsBtn')?.addEventListener('click', () => {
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
    document.querySelectorAll('.ind-param-inp').forEach(el => {
        const rawVal = el.value.trim();
        const numVal = parseFloat(rawVal);
        if (rawVal !== '' && Number.isFinite(numVal)) {
            ind.params[el.dataset.param] = numVal;
        }
    });
    document.querySelectorAll('.ind-plot-vis').forEach(el => { ind.plotVisible[el.dataset.plotVis] = el.checked; });
    document.querySelectorAll('.ind-col-inp').forEach(el => { ind.colors[el.dataset.plotCol] = el.value; });
    document.querySelectorAll('.ind-w-inp').forEach(el => {
        const w = parseFloat(el.value);
        ind.widths[el.dataset.plotW] = Number.isFinite(w) ? Math.max(0.5, Math.min(6, w)) : 1.6;
    });

    const recheck = evaluateIndicatorScript(ind.code, state.candles, ind.params, ind.colors, ind.widths, ind.plotVisible);
    if (recheck.title) ind.name = recheck.title;
    ind.overlay = recheck.overlay;

    saveWorkspaceState();
    pushUndoSnapshot();
    renderActiveIndicatorsUI();
    if (window.heatmapController) window.heatmapController.syncWithActiveIndicators();
    if (typeof updateAutoScaleUI === 'function') updateAutoScaleUI();
    renderChart();
    document.getElementById('indSettingsModal').classList.add('hidden');
    showToast('Đã cập nhật thiết lập chỉ báo');
});

document.getElementById('openInMainEditorBtn')?.addEventListener('click', () => {
    const ind = state.activeIndicators.find(x => x.id === settingsModalIndId);
    if (!ind) return;
    document.getElementById('indSettingsModal').classList.add('hidden');
    editingIndId = ind.id;
    editingCustomScriptId = null;
    document.getElementById('editorScriptName').value = ind.name;
    document.getElementById('pineCodeTextarea').value = ind.code;
    document.getElementById('pineEditorPanel').classList.remove('hidden');
    resizeCanvas();
});

document.getElementById('deleteIndFromSettingsBtn')?.addEventListener('click', () => {
    if (settingsModalIndId) removeIndicatorById(settingsModalIndId);
});

document.getElementById('toggleOverlayListBtn')?.addEventListener('click', () => {
    state.overlayListCollapsed = !state.overlayListCollapsed;
    saveWorkspaceState();
    renderActiveIndicatorsUI();
});
