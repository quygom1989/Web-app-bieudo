// Module Thư viện Chỉ báo & Trình soạn thảo Pine Script Cá nhân
function addIndicator(name, code) {
    const p = evaluateIndicatorScript(code, state.candles);
    if (!p.isDgtVolumeProfile && !p.isOrderBookHeatmap && p.plots.length === 0 && p.hlines.length === 0) {
        const errDetail = p.errors.length ? p.errors[0] : 'Không tìm thấy lệnh plot() hoặc hline() hợp lệ.';
        showToast('Lỗi biên dịch: ' + errDetail);
        return false;
    }
    if (p.isOrderBookHeatmap && window.heatmapController) {
        const existingHm = state.activeIndicators.find(ind => window.heatmapController.isHeatmapIndicatorObj(ind));
        if (existingHm) {
            existingHm.visible = true;
            saveWorkspaceState();
            pushUndoSnapshot();
            renderActiveIndicatorsUI();
            window.heatmapController.syncWithActiveIndicators();
            renderChart();
            showToast('Order Book Heatmap đã có trên biểu đồ — đã bật hiển thị');
            return true;
        }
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
    if (window.heatmapController) window.heatmapController.syncWithActiveIndicators();
    if (typeof updateAutoScaleUI === 'function') updateAutoScaleUI();
    renderChart();
    showToast('Đã thêm ' + (p.title || name));
    return true;

}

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
    if (!p.isDgtVolumeProfile && !p.isOrderBookHeatmap && p.plots.length === 0 && p.hlines.length === 0) {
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
            pushUndoSnapshot();
            renderActiveIndicatorsUI();
            if (window.heatmapController) window.heatmapController.syncWithActiveIndicators();
            if (typeof updateAutoScaleUI === 'function') updateAutoScaleUI();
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
    if (!parsed.isDgtVolumeProfile && !parsed.isOrderBookHeatmap && parsed.plots.length === 0 && parsed.hlines.length === 0) {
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
