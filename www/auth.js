// Module Quản lý Tài khoản Cá nhân & Đồng bộ Cloud / Google Sign-In
const AUTH_SESSION_KEY = 'tv_pro_current_user_v1';
const LOCAL_USERS_DB_KEY = 'tv_pro_local_users_v1';
const CLOUD_CONFIG_KEY = 'tv_pro_cloud_cfg_v1';

const authState = {
    currentUser: JSON.parse(localStorage.getItem(AUTH_SESSION_KEY) || 'null'),
    firebaseApp: null,
    firebaseAuth: null,
    firestoreDb: null,
    cloudReady: false,
    syncTimer: null
};

function getUserStoragePrefix() {
    const uid = authState.currentUser ? authState.currentUser.uid : 'guest';
    return `tv_ws_${uid}_`;
}

function getWorkspaceKeys() {
    const p = getUserStoragePrefix();
    return {
        wsKey: `${p}workspace_v3`,
        drawKey: `${p}drawings_v3`
    };
}

// Khởi tạo Firebase nếu người dùng đã dán cấu hình Firebase Web Config
function initFirebaseIfConfigured() {
    try {
        const rawCfg = localStorage.getItem(CLOUD_CONFIG_KEY);
        if (!rawCfg || !window.firebase) return false;
        const cfg = JSON.parse(rawCfg);
        if (!cfg || !cfg.apiKey || !cfg.projectId) return false;

        if (!firebase.apps.length) {
            authState.firebaseApp = firebase.initializeApp(cfg);
        } else {
            authState.firebaseApp = firebase.app();
        }
        authState.firebaseAuth = firebase.auth();
        authState.firestoreDb = firebase.firestore();
        authState.cloudReady = true;

        authState.firebaseAuth.onAuthStateChanged(async (fbUser) => {
            if (fbUser) {
                const userObj = {
                    uid: fbUser.uid,
                    email: fbUser.email || '',
                    displayName: fbUser.displayName || (fbUser.email ? fbUser.email.split('@')[0] : 'Trader'),
                    photoURL: fbUser.photoURL || '',
                    provider: fbUser.providerData?.[0]?.providerId || 'firebase'
                };
                setActiveUserSession(userObj, false);
                await pullWorkspaceFromCloud(userObj.uid);
            }
        });
        return true;
    } catch (e) {
        console.warn('Firebase init skipped:', e);
        return false;
    }
}

function setActiveUserSession(userObj, reloadWs = true) {
    authState.currentUser = userObj;
    if (userObj) {
        localStorage.setItem(AUTH_SESSION_KEY, JSON.stringify(userObj));
    } else {
        localStorage.removeItem(AUTH_SESSION_KEY);
    }
    renderAuthHeaderUI();
    if (reloadWs && typeof switchUserWorkspace === 'function') {
        switchUserWorkspace();
    }
}

// Đăng nhập nhanh bằng Google (Firebase Popup nếu có config, hoặc tài khoản Google cá nhân trên thiết bị)
async function signInWithGoogleAccount() {
    if (authState.cloudReady && authState.firebaseAuth) {
        try {
            const provider = new firebase.auth.GoogleAuthProvider();
            const res = await authState.firebaseAuth.signInWithPopup(provider);
            const u = res.user;
            setActiveUserSession({
                uid: u.uid,
                email: u.email,
                displayName: u.displayName || u.email.split('@')[0],
                photoURL: u.photoURL || '',
                provider: 'google.com'
            }, true);
            await pullWorkspaceFromCloud(u.uid);
            document.getElementById('authModal').classList.add('hidden');
            showToast(`Đã đăng nhập Google: ${u.displayName || u.email}`);
            return;
        } catch (err) {
            showToast('Lỗi Google Auth: ' + (err.message || 'Không thể mở popup'));
            return;
        }
    }

    // Chế độ gán tài khoản Google trực tiếp (Local Profile tách biệt theo Email Google)
    const emailInput = document.getElementById('googleQuickEmailInput');
    const nameInput = document.getElementById('googleQuickNameInput');
    const email = (emailInput?.value || '').trim().toLowerCase();
    if (!email || !email.includes('@')) {
        showToast('Vui lòng nhập địa chỉ Gmail của bạn để gắn tài khoản');
        emailInput?.focus();
        return;
    }
    const displayName = (nameInput?.value || '').trim() || email.split('@')[0];
    const uid = 'gg_' + btoa(unescape(encodeURIComponent(email))).replace(/[^a-zA-Z0-9]/g, '').slice(0, 20);

    // Lưu vào danh sách tài khoản trên máy để lần sau bấm 1 chạm
    const usersDb = JSON.parse(localStorage.getItem(LOCAL_USERS_DB_KEY) || '{}');
    usersDb[email] = { uid, email, displayName, provider: 'google', updatedAt: Date.now() };
    localStorage.setItem(LOCAL_USERS_DB_KEY, JSON.stringify(usersDb));

    setActiveUserSession({ uid, email, displayName, photoURL: '', provider: 'google' }, true);
    document.getElementById('authModal').classList.add('hidden');
    showToast(`Đã gắn tài khoản: ${email}`);
}

// Đăng ký / Đăng nhập bằng Email & Mật khẩu riêng cho từng cá nhân
async function submitEmailAuth(mode) {
    const email = document.getElementById('authEmailInput').value.trim().toLowerCase();
    const pass = document.getElementById('authPasswordInput').value;
    const name = document.getElementById('authNameInput').value.trim();

    if (!email || !email.includes('@')) return showToast('Email không hợp lệ');
    if (!pass || pass.length < 4) return showToast('Mật khẩu tối thiểu 4 ký tự');

    if (authState.cloudReady && authState.firebaseAuth) {
        try {
            let cred;
            if (mode === 'register') {
                cred = await authState.firebaseAuth.createUserWithEmailAndPassword(email, pass);
                if (name) await cred.user.updateProfile({ displayName: name });
            } else {
                cred = await authState.firebaseAuth.signInWithEmailAndPassword(email, pass);
            }
            const u = cred.user;
            setActiveUserSession({
                uid: u.uid,
                email: u.email,
                displayName: name || u.displayName || email.split('@')[0],
                photoURL: u.photoURL || '',
                provider: 'password'
            }, true);
            await pullWorkspaceFromCloud(u.uid);
            document.getElementById('authModal').classList.add('hidden');
            showToast(mode === 'register' ? 'Đăng ký thành công!' : 'Đăng nhập thành công!');
            return;
        } catch (err) {
            return showToast('Lỗi: ' + (err.message || 'Xác thực thất bại'));
        }
    }

    // Xác thực & lưu trữ riêng từng tài khoản ngay trên trình duyệt (Offline/Local Multi-User)
    const usersDb = JSON.parse(localStorage.getItem(LOCAL_USERS_DB_KEY) || '{}');
    const passHash = btoa(unescape(encodeURIComponent(email + ':' + pass)));

    if (mode === 'register') {
        if (usersDb[email] && usersDb[email].passHash) {
            return showToast('Email này đã được đăng ký, hãy chuyển sang Đăng nhập');
        }
        const uid = 'usr_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6);
        const displayName = name || email.split('@')[0];
        usersDb[email] = { uid, email, displayName, passHash, provider: 'local', createdAt: Date.now() };
        localStorage.setItem(LOCAL_USERS_DB_KEY, JSON.stringify(usersDb));
        setActiveUserSession({ uid, email, displayName, provider: 'local' }, true);
        document.getElementById('authModal').classList.add('hidden');
        showToast(`Đã tạo tài khoản riêng cho ${displayName}`);
    } else {
        const record = usersDb[email];
        if (!record) return showToast('Tài khoản chưa tồn tại, vui lòng Đăng ký trước');
        if (record.passHash && record.passHash !== passHash) return showToast('Sai mật khẩu');
        setActiveUserSession({ uid: record.uid, email: record.email, displayName: record.displayName, provider: record.provider || 'local' }, true);
        document.getElementById('authModal').classList.add('hidden');
        showToast(`Chào mừng trở lại, ${record.displayName}!`);
    }
}

async function signOutAccount() {
    if (authState.cloudReady && authState.firebaseAuth) {
        try { await authState.firebaseAuth.signOut(); } catch (_) {}
    }
    setActiveUserSession(null, true);
    document.getElementById('authModal').classList.add('hidden');
    showToast('Đã đăng xuất (Đang dùng chế độ Khách)');
}

// Đồng bộ dữ liệu biểu đồ lên Cloud Firestore (nếu có cấu hình Firebase)
function scheduleCloudSync(payload) {
    if (!authState.cloudReady || !authState.firestoreDb || !authState.currentUser) return;
    clearTimeout(authState.syncTimer);
    authState.syncTimer = setTimeout(async () => {
        try {
            await authState.firestoreDb.collection('tv_workspaces').doc(authState.currentUser.uid).set({
                email: authState.currentUser.email,
                updatedAt: Date.now(),
                workspace: JSON.stringify(payload.workspace),
                drawings: JSON.stringify(payload.drawings)
            }, { merge: true });
        } catch (e) {
            console.warn('Cloud sync error:', e);
        }
    }, 800);
}

async function pullWorkspaceFromCloud(uid) {
    if (!authState.cloudReady || !authState.firestoreDb || !uid) return;
    try {
        const doc = await authState.firestoreDb.collection('tv_workspaces').doc(uid).get();
        if (doc.exists) {
            const data = doc.data();
            const keys = getWorkspaceKeys();
            if (data.workspace) localStorage.setItem(keys.wsKey, data.workspace);
            if (data.drawings) localStorage.setItem(keys.drawKey, data.drawings);
            if (typeof switchUserWorkspace === 'function') switchUserWorkspace();
            showToast('Đã đồng bộ cấu hình từ đám mây');
        }
    } catch (e) {
        console.warn('Pull cloud failed:', e);
    }
}

function renderSavedAccountsList() {
    const box = document.getElementById('savedAccountsList');
    if (!box) return;
    const usersDb = JSON.parse(localStorage.getItem(LOCAL_USERS_DB_KEY) || '{}');
    const entries = Object.values(usersDb);
    if (!entries.length) {
        box.innerHTML = `<div class="text-[11px] text-tv-muted italic">Chưa có tài khoản nào được lưu trên máy này.</div>`;
        return;
    }
    box.innerHTML = entries.map(u => {
        const isCurrent = authState.currentUser && authState.currentUser.email === u.email;
        return `<div class="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-tv-bg border ${isCurrent ? 'border-tv-active' : 'border-tv-border/60'}">
            <div class="min-w-0">
                <div class="text-xs font-bold text-white truncate">${u.displayName} ${isCurrent ? '<span class="text-[10px] text-emerald-400">(Đang dùng)</span>' : ''}</div>
                <div class="text-[10px] text-tv-muted truncate">${u.email}</div>
            </div>
            <button data-quick-email="${u.email}" class="px-2 py-1 rounded bg-tv-panel hover:bg-tv-active text-white text-[11px] font-semibold shrink-0">Chọn</button>
        </div>`;
    }).join('');

    box.querySelectorAll('button[data-quick-email]').forEach(btn => {
        btn.onclick = () => {
            const u = usersDb[btn.dataset.quickEmail];
            if (!u) return;
            setActiveUserSession({ uid: u.uid, email: u.email, displayName: u.displayName, provider: u.provider || 'local' }, true);
            document.getElementById('authModal').classList.add('hidden');
            showToast(`Đã chuyển sang tài khoản: ${u.displayName}`);
        };
    });
}

function renderAuthHeaderUI() {
    const btn = document.getElementById('accountBtn');
    const avatar = document.getElementById('accountAvatar');
    const label = document.getElementById('accountNameLabel');
    const statusBanner = document.getElementById('authCurrentBanner');
    const signOutBtn = document.getElementById('authSignOutBtn');
    if (!btn) return;

    const u = authState.currentUser;
    if (u) {
        const initial = (u.displayName || u.email || 'U').charAt(0).toUpperCase();
        avatar.textContent = initial;
        avatar.className = 'w-5 h-5 rounded-full bg-emerald-500/25 text-emerald-400 font-bold text-[11px] flex items-center justify-center shrink-0';
        label.textContent = u.displayName || u.email.split('@')[0];
        btn.classList.add('border-emerald-500/50');
        if (statusBanner) {
            statusBanner.classList.remove('hidden');
            document.getElementById('authBannerName').textContent = u.displayName;
            document.getElementById('authBannerEmail').textContent = u.email + (authState.cloudReady ? ' · Đồng bộ Cloud' : ' · Lưu riêng trên thiết bị');
        }
        if (signOutBtn) signOutBtn.classList.remove('hidden');
    } else {
        avatar.textContent = '?';
        avatar.className = 'w-5 h-5 rounded-full bg-tv-active/20 text-tv-active font-bold text-[11px] flex items-center justify-center shrink-0';
        label.textContent = 'Đăng nhập';
        btn.classList.remove('border-emerald-500/50');
        if (statusBanner) statusBanner.classList.add('hidden');
        if (signOutBtn) signOutBtn.classList.add('hidden');
    }
}

// Xuất / Nhập file cấu hình JSON để mang sang máy khác bất kỳ
function exportUserProfileBackup() {
    const keys = getWorkspaceKeys();
    const data = {
        exportedAt: new Date().toISOString(),
        user: authState.currentUser || { uid: 'guest', displayName: 'Guest' },
        workspace: JSON.parse(localStorage.getItem(keys.wsKey) || 'null'),
        drawings: JSON.parse(localStorage.getItem(keys.drawKey) || '{}')
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    const slug = (authState.currentUser?.displayName || 'guest').replace(/[^a-zA-Z0-9_-]/g, '_');
    a.download = `tv_studio_profile_${slug}.json`;
    a.click();
    showToast('Đã xuất file cấu hình cá nhân (.json)');
}

function importUserProfileBackup(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
        try {
            const parsed = JSON.parse(reader.result);
            const keys = getWorkspaceKeys();
            if (parsed.workspace) localStorage.setItem(keys.wsKey, JSON.stringify(parsed.workspace));
            if (parsed.drawings) localStorage.setItem(keys.drawKey, JSON.stringify(parsed.drawings));
            if (typeof switchUserWorkspace === 'function') switchUserWorkspace();
            showToast('Đã khôi phục toàn bộ thiết lập từ file!');
        } catch (_) {
            showToast('File sao lưu không hợp lệ');
        }
    };
    reader.readAsText(file);
}
