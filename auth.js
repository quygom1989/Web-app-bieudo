// =========================================================================
// Module Xác thực Tài khoản Google & Đồng bộ Nhanh qua Google Drive (appDataFolder)
// Kiến trúc không cần Server/Firebase: Google Identity Services (GIS) + Drive REST API v3
// - Tốc độ cao: cache fileId, dùng PATCH uploadType=media (1 request duy nhất)
// - Chống ghi đè sai: so sánh timestamp updatedAt + cờ chống vòng lặp isApplyingRemoteSync
// - Hoạt động đa thiết bị (PC/Android), đồng bộ tức thì giữa các tab cùng trình duyệt
// =========================================================================

// Có thể dán cố định Client ID tại đây khi deploy lên HTTPS (GitHub Pages / Vercel / Cloudflare Pages)
const DEFAULT_GOOGLE_CLIENT_ID = '';

const AUTH_SESSION_KEY = 'tv_pro_current_user_v1';
const LOCAL_USERS_DB_KEY = 'tv_pro_local_users_v1';
const GOOGLE_CLIENT_ID_KEY = 'tv_pro_google_client_id_v1';
const GOOGLE_TOKEN_KEY = 'tv_pro_google_token_v1';
const GOOGLE_DRIVE_FILE_CACHE_KEY = 'tv_pro_drive_file_cache_v1';
const CLOUD_SYNC_META_KEY = 'tv_pro_sync_meta_v1';

const GOOGLE_DRIVE_SYNC_FILENAME = 'tv_pro_studio_sync_v1.json';
const GOOGLE_OAUTH_SCOPES = 'openid email profile https://www.googleapis.com/auth/drive.appdata';
const GOOGLE_SYNC_DEBOUNCE_MS = 1000;
const GOOGLE_MIN_PULL_INTERVAL_MS = 5000;
const GOOGLE_TOKEN_SAFETY_MARGIN_MS = 60000;
const DRIVE_KEEPALIVE_MAX_BYTES = 60000;

function readJsonStorage(key, fallback) {
    try {
        const raw = localStorage.getItem(key);
        return raw ? JSON.parse(raw) : fallback;
    } catch (_) {
        return fallback;
    }
}

function writeJsonStorage(key, value) {
    try {
        localStorage.setItem(key, JSON.stringify(value));
    } catch (e) {
        console.warn('localStorage write failed:', key, e);
    }
}

function escapeHtml(str) {
    return String(str == null ? '' : str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

function isFileProtocol() {
    return typeof window !== 'undefined' && window.location && window.location.protocol === 'file:';
}

function getSafePhotoUrl(url) {
    if (!url || typeof url !== 'string') return '';
    return url.startsWith('https://') ? url : '';
}

function makeLegacyEmailUid(email) {
    const clean = String(email || '').trim().toLowerCase();
    let binary = '';
    if (typeof TextEncoder !== 'undefined') {
        const bytes = new TextEncoder().encode(clean);
        for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
    } else {
        binary = encodeURIComponent(clean).replace(/%([0-9A-F]{2})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
    }
    return 'gg_' + btoa(binary).replace(/[^a-zA-Z0-9]/g, '').slice(0, 20);
}

function formatSyncTime(ts) {
    if (!ts) return '';
    try {
        const d = new Date(ts);
        return d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
    } catch (_) {
        return '';
    }
}

function getSavedDeviceLabel() {
    try {
        const ua = navigator.userAgent || '';
        if (/Android/i.test(ua)) return 'Android';
        if (/iPhone|iPad|iPod/i.test(ua)) return 'iOS';
        if (/Windows/i.test(ua)) return 'Windows';
        if (/Mac/i.test(ua)) return 'macOS';
        if (/Linux/i.test(ua)) return 'Linux';
    } catch (_) {}
    return 'Web';
}

const savedTokenSeed = readJsonStorage(GOOGLE_TOKEN_KEY, null);
const authState = {
    currentUser: readJsonStorage(AUTH_SESSION_KEY, null),
    clientId: (localStorage.getItem(GOOGLE_CLIENT_ID_KEY) || DEFAULT_GOOGLE_CLIENT_ID || '').trim(),
    tokenClient: null,
    tokenClientIdUsed: '',
    accessToken: savedTokenSeed?.accessToken || '',
    tokenExpiresAt: Number(savedTokenSeed?.expiresAt || 0),
    tokenSub: savedTokenSeed?.sub || '',
    syncTimer: null,
    syncInFlight: null,
    pendingPayload: null,
    queuedFollowUpPush: false,
    localEditSeq: 0,
    lastPullAt: 0,
    lastSyncAt: 0,
    syncStatus: 'local', // local | syncing | synced | dirty | auth_expired | offline | error
    lastSyncError: '',
    isApplyingRemoteSync: false,
    gsiLoadPromise: null,
    storageListenerBound: false
};

function getUserStoragePrefix(uidOverride) {
    const uid = uidOverride || (authState.currentUser ? authState.currentUser.uid : 'guest');
    return `tv_ws_${uid}_`;
}

function getWorkspaceKeys(uidOverride) {
    const p = getUserStoragePrefix(uidOverride);
    return {
        wsKey: `${p}workspace_v3`,
        drawKey: `${p}drawings_v3`
    };
}

function getSyncMetaMap() {
    return readJsonStorage(CLOUD_SYNC_META_KEY, {});
}

function getSyncMeta(uid) {
    if (!uid) return { lastSyncAt: 0, lastCloudUpdatedAt: 0, dirtyLocal: false };
    const m = getSyncMetaMap()[uid];
    return {
        lastSyncAt: Number(m?.lastSyncAt || 0),
        lastCloudUpdatedAt: Number(m?.lastCloudUpdatedAt || 0),
        dirtyLocal: Boolean(m?.dirtyLocal)
    };
}

function setSyncMeta(uid, patch) {
    if (!uid) return;
    const all = getSyncMetaMap();
    const cur = all[uid] || { lastSyncAt: 0, lastCloudUpdatedAt: 0, dirtyLocal: false };
    all[uid] = { ...cur, ...patch };
    writeJsonStorage(CLOUD_SYNC_META_KEY, all);
}

function getDriveFileCacheMap() {
    return readJsonStorage(GOOGLE_DRIVE_FILE_CACHE_KEY, {});
}

function getCachedDriveFileId(uid) {
    if (!uid) return '';
    return getDriveFileCacheMap()[uid] || '';
}

function setCachedDriveFileId(uid, fileId) {
    if (!uid) return;
    const map = getDriveFileCacheMap();
    if (fileId) map[uid] = fileId;
    else delete map[uid];
    writeJsonStorage(GOOGLE_DRIVE_FILE_CACHE_KEY, map);
}

function getGoogleClientId() {
    return (authState.clientId || localStorage.getItem(GOOGLE_CLIENT_ID_KEY) || DEFAULT_GOOGLE_CLIENT_ID || '').trim();
}

function setGoogleClientId(rawId) {
    const clean = String(rawId || '').trim();
    authState.clientId = clean;
    try {
        if (clean) localStorage.setItem(GOOGLE_CLIENT_ID_KEY, clean);
        else localStorage.removeItem(GOOGLE_CLIENT_ID_KEY);
    } catch (e) {
        console.warn('localStorage write failed:', GOOGLE_CLIENT_ID_KEY, e);
    }
    // Buộc tạo lại TokenClient nếu Client ID thay đổi
    authState.tokenClient = null;
    authState.tokenClientIdUsed = '';
    renderAuthHeaderUI();
    renderAuthModalDynamicUI();
}

function isGoogleUser(user = authState.currentUser) {
    return Boolean(user && user.provider === 'google_drive');
}

function isGoogleTokenValid() {
    if (!authState.accessToken || !authState.tokenExpiresAt) return false;
    if (Date.now() >= authState.tokenExpiresAt - GOOGLE_TOKEN_SAFETY_MARGIN_MS) return false;
    if (authState.currentUser?.sub && authState.tokenSub && authState.tokenSub !== authState.currentUser.sub) {
        return false;
    }
    return true;
}

function saveTokenSession(accessToken, expiresInSec, sub = '', persist = true) {
    const ttlMs = Math.max(60, Number(expiresInSec || 3599)) * 1000;
    authState.accessToken = accessToken;
    authState.tokenExpiresAt = Date.now() + ttlMs;
    authState.tokenSub = String(sub || '');
    if (persist) {
        writeJsonStorage(GOOGLE_TOKEN_KEY, {
            accessToken: authState.accessToken,
            expiresAt: authState.tokenExpiresAt,
            sub: authState.tokenSub
        });
    }
}

function clearTokenSession() {
    authState.accessToken = '';
    authState.tokenExpiresAt = 0;
    authState.tokenSub = '';
    try {
        localStorage.removeItem(GOOGLE_TOKEN_KEY);
    } catch (_) {}
}

function resolveRestoredSyncStatus(user = authState.currentUser) {
    if (!isGoogleUser(user)) return 'local';
    if (!isGoogleTokenValid()) return 'auth_expired';
    const meta = getSyncMeta(user.uid);
    if (meta.dirtyLocal) return 'dirty';
    return (authState.lastSyncAt || meta.lastSyncAt) ? 'synced' : 'local';
}

function setSyncStatus(status, errMsg = '') {
    authState.syncStatus = status;
    authState.lastSyncError = errMsg || '';
    if (status === 'synced') {
        authState.lastSyncAt = Date.now();
        if (authState.currentUser?.uid) {
            setSyncMeta(authState.currentUser.uid, { lastSyncAt: authState.lastSyncAt });
        }
    }
    renderAuthHeaderUI();
    renderAuthModalDynamicUI();
}

// Hỗ trợ nạp nhanh Google Client ID từ URL (?google_client_id=...) để mở trên điện thoại chỉ cần 1 link
function absorbClientIdFromUrl() {
    try {
        const params = new URLSearchParams(window.location.search);
        const cid = params.get('google_client_id');
        if (cid && cid.includes('.apps.googleusercontent.com')) {
            setGoogleClientId(cid);
            params.delete('google_client_id');
            const qs = params.toString();
            const newUrl = window.location.pathname + (qs ? '?' + qs : '') + window.location.hash;
            window.history.replaceState({}, '', newUrl);
            setTimeout(() => {
                if (typeof showToast === 'function') showToast('Đã lưu Google Client ID từ liên kết');
            }, 300);
        }
    } catch (_) {}
}

// Đảm bảo thư viện Google Identity Services (GIS) đã sẵn sàng
function ensureGsiLoaded(timeoutMs = 8000) {
    if (window.google && window.google.accounts && window.google.accounts.oauth2) {
        return Promise.resolve(true);
    }
    if (authState.gsiLoadPromise) return authState.gsiLoadPromise;

    authState.gsiLoadPromise = new Promise((resolve, reject) => {
        const start = Date.now();
        let existing = document.querySelector('script[src*="accounts.google.com/gsi/client"]');
        if (!existing) {
            existing = document.createElement('script');
            existing.src = 'https://accounts.google.com/gsi/client';
            existing.async = true;
            existing.defer = true;
            document.head.appendChild(existing);
        }
        const timer = setInterval(() => {
            if (window.google && window.google.accounts && window.google.accounts.oauth2) {
                clearInterval(timer);
                authState.gsiLoadPromise = null;
                resolve(true);
            } else if (Date.now() - start > timeoutMs) {
                clearInterval(timer);
                authState.gsiLoadPromise = null;
                reject(new Error('Không tải được Google Identity Services (kiểm tra mạng hoặc trình chặn quảng cáo)'));
            }
        }, 80);
    });
    return authState.gsiLoadPromise;
}

// Gọi Google API có kèm xử lý lỗi 401 rõ ràng
async function googleApiFetch(url, options = {}) {
    if (!authState.accessToken) {
        const err = new Error('NO_TOKEN');
        err.code = 'AUTH_EXPIRED';
        throw err;
    }
    const { skipAuthReset = false, ...fetchOptions } = options;
    const headers = new Headers(fetchOptions.headers || {});
    headers.set('Authorization', 'Bearer ' + authState.accessToken);
    const res = await fetch(url, { ...fetchOptions, headers, cache: 'no-store' });
    if (res.status === 401) {
        if (!skipAuthReset) {
            clearTokenSession();
            setSyncStatus('auth_expired', 'Phiên Google hết hạn — bấm gia hạn để đồng bộ lại');
        }
        const err = new Error('Phiên Google đã hết hạn');
        err.code = 'AUTH_EXPIRED';
        throw err;
    }
    return res;
}

// Tìm file đồng bộ trong thư mục ẩn riêng tư appDataFolder trên Google Drive
async function findSyncFileInDrive(uid) {
    const q = encodeURIComponent(`name = '${GOOGLE_DRIVE_SYNC_FILENAME}' and trashed = false`);
    const url = `https://www.googleapis.com/drive/v3/files?spaces=appDataFolder&q=${q}&fields=files(id,name,modifiedTime)&orderBy=modifiedTime%20desc&pageSize=5`;
    const res = await googleApiFetch(url);
    if (!res.ok) {
        const text = await res.text().catch(() => '');
        throw new Error(`Drive search HTTP ${res.status}: ${text.slice(0, 120)}`);
    }
    const data = await res.json();
    const files = Array.isArray(data?.files) ? data.files : [];
    const newest = files[0] || null;
    setCachedDriveFileId(uid, newest?.id || '');
    return newest;
}

async function downloadSyncFileFromDrive(uid) {
    let fileId = getCachedDriveFileId(uid);
    let retriedSearch = false;

    while (true) {
        if (!fileId) {
            const meta = await findSyncFileInDrive(uid);
            if (!meta?.id) return { exists: false, fileId: '', data: null };
            fileId = meta.id;
            retriedSearch = true;
        }
        const url = `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`;
        const res = await googleApiFetch(url);
        if (res.status === 404 && !retriedSearch) {
            setCachedDriveFileId(uid, '');
            fileId = '';
            retriedSearch = true;
            continue;
        }
        if (res.status === 404) {
            setCachedDriveFileId(uid, '');
            return { exists: false, fileId: '', data: null };
        }
        if (!res.ok) {
            const text = await res.text().catch(() => '');
            throw new Error(`Drive download HTTP ${res.status}: ${text.slice(0, 120)}`);
        }
        const data = await res.json().catch(() => null);
        return { exists: Boolean(data && typeof data === 'object'), fileId, data };
    }
}

// Tải lên Drive: ưu tiên PATCH uploadType=media (1 request siêu nhanh), chỉ multipart khi tạo mới lần đầu
async function uploadSyncFileToDrive(uid, envelope, opts = {}) {
    const jsonStr = JSON.stringify(envelope);
    const byteLen = (typeof TextEncoder !== 'undefined') ? new TextEncoder().encode(jsonStr).length : jsonStr.length;
    const useKeepalive = Boolean(opts.keepalive && byteLen <= DRIVE_KEEPALIVE_MAX_BYTES);

    let fileId = getCachedDriveFileId(uid);
    if (fileId) {
        const patchUrl = `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(fileId)}?uploadType=media&fields=id,modifiedTime`;
        const res = await googleApiFetch(patchUrl, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json; charset=UTF-8' },
            body: jsonStr,
            keepalive: useKeepalive
        });
        if (res.ok) {
            const saved = await res.json().catch(() => ({ id: fileId }));
            setCachedDriveFileId(uid, saved.id || fileId);
            return saved.id || fileId;
        }
        if (res.status === 404) {
            // File đã bị xóa bên ngoài → dọn cache và tạo lại
            setCachedDriveFileId(uid, '');
            fileId = '';
        } else {
            const text = await res.text().catch(() => '');
            throw new Error(`Drive PATCH HTTP ${res.status}: ${text.slice(0, 120)}`);
        }
    }

    // Tạo mới file trong appDataFolder bằng multipart/related
    const boundary = '-------tv_pro_sync_' + Date.now().toString(36);
    const metadata = {
        name: GOOGLE_DRIVE_SYNC_FILENAME,
        mimeType: 'application/json',
        parents: ['appDataFolder']
    };
    const multipartBody =
        `--${boundary}\r\n` +
        `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
        `${JSON.stringify(metadata)}\r\n` +
        `--${boundary}\r\n` +
        `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
        `${jsonStr}\r\n` +
        `--${boundary}--`;

    const mpBytes = (typeof TextEncoder !== 'undefined') ? new TextEncoder().encode(multipartBody).length : multipartBody.length;
    const createUrl = 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,modifiedTime';
    const res = await googleApiFetch(createUrl, {
        method: 'POST',
        headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
        body: multipartBody,
        keepalive: Boolean(opts.keepalive && mpBytes <= DRIVE_KEEPALIVE_MAX_BYTES)
    });
    if (!res.ok) {
        const text = await res.text().catch(() => '');
        throw new Error(`Drive CREATE HTTP ${res.status}: ${text.slice(0, 120)}`);
    }
    const created = await res.json();
    setCachedDriveFileId(uid, created.id || '');
    return created.id || '';
}

function buildLocalSyncEnvelope(overridePayload = null, updatedAtOverride = null) {
    const keys = getWorkspaceKeys();
    const ws = overridePayload?.workspace || readJsonStorage(keys.wsKey, null);
    const dr = overridePayload?.drawings || readJsonStorage(keys.drawKey, {});
    const updatedAt = Number(updatedAtOverride || overridePayload?.updatedAt || ws?.lastSavedAt || Date.now());
    const cleanWs = ws ? { ...ws, lastSavedAt: updatedAt } : null;
    return {
        app: 'TradingView_Pro_Studio',
        schemaVersion: 1,
        updatedAt,
        device: getSavedDeviceLabel(),
        user: authState.currentUser ? {
            uid: authState.currentUser.uid,
            email: authState.currentUser.email,
            displayName: authState.currentUser.displayName
        } : null,
        workspace: cleanWs,
        drawings: dr && typeof dr === 'object' ? dr : {}
    };
}

function readSnapshotForUser(uid) {
    const keys = getWorkspaceKeys(uid);
    const ws = readJsonStorage(keys.wsKey, null);
    const dr = readJsonStorage(keys.drawKey, null);
    if (!ws && (!dr || !Object.keys(dr).length)) return null;
    return { workspace: ws, drawings: dr || {} };
}

function applyRemoteWorkspacePayload(envelope) {
    if (!envelope || typeof envelope !== 'object') return false;
    const keys = getWorkspaceKeys();
    const remoteUpdatedAt = Number(envelope.updatedAt || envelope.workspace?.lastSavedAt || Date.now());
    const wsObj = envelope.workspace ? { ...envelope.workspace, lastSavedAt: remoteUpdatedAt } : null;
    const drObj = (envelope.drawings && typeof envelope.drawings === 'object') ? envelope.drawings : {};

    authState.isApplyingRemoteSync = true;
    try {
        if (wsObj) writeJsonStorage(keys.wsKey, wsObj);
        writeJsonStorage(keys.drawKey, drObj);
        if (typeof state !== 'undefined') state.lastSavedAt = remoteUpdatedAt;
        if (authState.currentUser?.uid) {
            setSyncMeta(authState.currentUser.uid, {
                lastSyncAt: Date.now(),
                lastCloudUpdatedAt: remoteUpdatedAt,
                dirtyLocal: false
            });
        }
        if (typeof switchUserWorkspace === 'function') {
            switchUserWorkspace({ skipSave: true });
        }
        return true;
    } finally {
        authState.isApplyingRemoteSync = false;
    }
}

function setActiveUserSession(userObj, reloadWs = true) {
    const prevUid = authState.currentUser?.uid || '';
    const nextUid = userObj?.uid || '';
    if (prevUid !== nextUid) {
        clearTimeout(authState.syncTimer);
        authState.syncTimer = null;
        authState.pendingPayload = null;
        authState.queuedFollowUpPush = false;
    }
    authState.currentUser = userObj;
    if (userObj) {
        writeJsonStorage(AUTH_SESSION_KEY, userObj);
        const meta = getSyncMeta(userObj.uid);
        authState.lastSyncAt = meta.lastSyncAt || 0;
        if (isGoogleUser(userObj)) {
            if (!isGoogleTokenValid()) authState.syncStatus = 'auth_expired';
            else if (meta.dirtyLocal) authState.syncStatus = 'dirty';
            else authState.syncStatus = meta.lastSyncAt ? 'synced' : 'local';
        } else {
            authState.syncStatus = 'local';
        }
    } else {
        try {
            localStorage.removeItem(AUTH_SESSION_KEY);
        } catch (_) {}
        authState.lastSyncAt = 0;
        authState.syncStatus = 'local';
    }
    authState.lastSyncError = '';
    renderAuthHeaderUI();
    renderAuthModalDynamicUI();
    if (reloadWs && typeof switchUserWorkspace === 'function') {
        switchUserWorkspace({ skipSave: true });
    }
}

// Lưu tài khoản vào danh sách nhanh trên máy (cho phép chuyển nhanh)
function upsertLocalAccountRecord(record) {
    const db = readJsonStorage(LOCAL_USERS_DB_KEY, {});
    const key = (record.email || record.uid).toLowerCase();
    db[key] = { ...db[key], ...record, updatedAt: Date.now() };
    writeJsonStorage(LOCAL_USERS_DB_KEY, db);
}

// Đăng nhập / Gia hạn bằng Google OAuth2 (GIS) + đồng bộ Drive appDataFolder
async function signInWithGoogleAccount(opts = {}) {
    if (isFileProtocol()) {
        if (typeof showToast === 'function') {
            showToast('Google OAuth không chạy trên file:// — hãy mở bằng http://localhost hoặc HTTPS');
        }
        const cfgBox = document.getElementById('googleClientIdDetails');
        if (cfgBox) cfgBox.open = true;
        return;
    }

    const clientId = getGoogleClientId();
    if (!clientId || !clientId.includes('.apps.googleusercontent.com')) {
        const cfgBox = document.getElementById('googleClientIdDetails');
        if (cfgBox) cfgBox.open = true;
        document.getElementById('googleClientIdInput')?.focus();
        if (typeof showToast === 'function') {
            showToast('Vui lòng dán Google OAuth Client ID trước khi đăng nhập');
        }
        return;
    }

    try {
        setSyncStatus('syncing', 'Đang kết nối Google...');
        await ensureGsiLoaded();
    } catch (err) {
        setSyncStatus('error', err.message || 'Không tải được Google SDK');
        if (typeof showToast === 'function') showToast(err.message || 'Lỗi tải Google SDK');
        return;
    }

    const btn = document.getElementById('googleSignInBtn');
    if (btn) btn.disabled = true;

    // Tạo lại TokenClient nếu Client ID mới hoặc chưa khởi tạo
    if (!authState.tokenClient || authState.tokenClientIdUsed !== clientId) {
        authState.tokenClientIdUsed = clientId;
        authState.tokenClient = window.google.accounts.oauth2.initTokenClient({
            client_id: clientId,
            scope: GOOGLE_OAUTH_SCOPES,
            callback: async (tokenResp) => {
                if (btn) btn.disabled = false;
                if (!tokenResp || tokenResp.error) {
                    const msg = tokenResp?.error_description || tokenResp?.error || 'Người dùng đã hủy đăng nhập';
                    setSyncStatus(resolveRestoredSyncStatus(), msg);
                    if (typeof showToast === 'function') showToast('Google Auth: ' + msg);
                    return;
                }
                await handleGoogleOAuthTokenReceived(tokenResp);
            },
            error_callback: (err) => {
                if (btn) btn.disabled = false;
                const msg = err?.type === 'popup_closed'
                    ? 'Cửa sổ đăng nhập Google đã bị đóng'
                    : (err?.message || 'Trình duyệt chặn popup Google');
                setSyncStatus(resolveRestoredSyncStatus(), msg);
                if (typeof showToast === 'function') showToast(msg);
            }
        });
    }

    const existingEmail = isGoogleUser() ? authState.currentUser?.email : '';
    const promptMode = (opts.prompt !== undefined)
        ? opts.prompt
        : (opts.forceChooser ? 'select_account' : (existingEmail ? '' : 'select_account'));

    const reqCfg = { prompt: promptMode };
    if (existingEmail && promptMode !== 'select_account') {
        reqCfg.login_hint = existingEmail;
    }

    try {
        authState.tokenClient.requestAccessToken(reqCfg);
    } catch (err) {
        if (btn) btn.disabled = false;
        setSyncStatus('error', err.message || 'Không mở được đăng nhập Google');
        if (typeof showToast === 'function') showToast('Lỗi Google Auth: ' + (err.message || 'Không thể mở cửa sổ'));
    }
}

async function handleGoogleOAuthTokenReceived(tokenResp) {
    const prevTokenState = {
        accessToken: authState.accessToken,
        tokenExpiresAt: authState.tokenExpiresAt,
        tokenSub: authState.tokenSub
    };
    let switchedAccount = false;
    try {
        // Kiểm tra quyền truy cập Drive appDataFolder có được cấp không
        const grantedScope = String(tokenResp.scope || '');
        if (grantedScope && !grantedScope.includes('drive.appdata')) {
            const msg = 'Bạn chưa cấp quyền Google Drive ẩn (appDataFolder) — hãy đăng nhập lại và tích chọn quyền Drive!';
            setSyncStatus(resolveRestoredSyncStatus(), msg);
            if (typeof showToast === 'function') showToast(msg);
            return;
        }

        // Lưu tạm token trong bộ nhớ (không ghi localStorage, không kế thừa tokenSub cũ) để gọi userinfo
        saveTokenSession(tokenResp.access_token, tokenResp.expires_in, '', false);

        const infoRes = await googleApiFetch('https://www.googleapis.com/oauth2/v3/userinfo', { skipAuthReset: true });
        if (!infoRes.ok) {
            throw new Error(`Không lấy được thông tin Google (HTTP ${infoRes.status})`);
        }
        const profile = await infoRes.json();
        const sub = String(profile.sub || '');
        const email = String(profile.email || '').trim().toLowerCase();
        if (!sub || !email) throw new Error('Thiếu thông tin định danh tài khoản Google');

        // Ghi chính thức token session kèm sub đúng của tài khoản vừa đăng nhập
        saveTokenSession(tokenResp.access_token, tokenResp.expires_in, sub, true);

        const uid = 'gg_' + sub.replace(/[^a-zA-Z0-9_-]/g, '');
        const displayName = String(profile.name || email.split('@')[0]).trim();
        const photoURL = getSafePhotoUrl(profile.picture || '');

        // Chuẩn bị dữ liệu dự phòng để di chuyển nếu tài khoản Google này chưa có dữ liệu trên Drive lẫn máy
        // Không kế thừa dữ liệu từ một tài khoản Google khác để tránh rò rỉ chéo tài khoản
        const prevUser = authState.currentUser;
        const alreadyHasLocal = Boolean(readSnapshotForUser(uid));
        let fallbackLocalSnapshot = null;
        if (!alreadyHasLocal) {
            const legacyEmailUid = makeLegacyEmailUid(email);
            const prevLocalSnapshot = (prevUser && prevUser.provider !== 'google_drive')
                ? readSnapshotForUser(prevUser.uid)
                : null;
            fallbackLocalSnapshot =
                readSnapshotForUser(legacyEmailUid) ||
                prevLocalSnapshot ||
                readSnapshotForUser('guest');
        }

        const userObj = { uid, sub, email, displayName, photoURL, provider: 'google_drive' };
        upsertLocalAccountRecord({ uid, sub, email, displayName, photoURL, provider: 'google_drive' });

        // Luôn nạp lại workspace của tài khoản đích để tránh giữ/ghi nhầm trạng thái RAM của tài khoản cũ
        switchedAccount = true;
        setActiveUserSession(userObj, true);
        renderSavedAccountsList();

        // Đồng bộ ngay với Google Drive (nếu Drive đã có file thì tải về; nếu chưa có thì đẩy dữ liệu máy lên)
        const result = await syncWorkspaceWithGoogle({
            silent: false,
            forceDirection: 'auto',
            reason: 'login',
            fallbackLocalSnapshot
        });

        if (result?.ok) {
            document.getElementById('authModal')?.classList.add('hidden');
            if (result.action === 'pulled') {
                showToast(`Đã đăng nhập ${displayName} & tải cấu hình mới từ Google Drive`);
            } else if (result.action === 'pushed') {
                showToast(`Đã đăng nhập ${displayName} & đồng bộ lên Google Drive`);
            } else if (result.action === 'in_sync') {
                showToast(`Đã đăng nhập ${displayName} (Dữ liệu đã khớp mới nhất)`);
            }
        } else {
            showToast(`Đã đăng nhập ${displayName}, nhưng chưa đồng bộ được Drive — hãy kiểm tra trạng thái và thử lại`);
        }
    } catch (err) {
        if (!switchedAccount) {
            authState.accessToken = prevTokenState.accessToken;
            authState.tokenExpiresAt = prevTokenState.tokenExpiresAt;
            authState.tokenSub = prevTokenState.tokenSub;
        }
        console.error('Google OAuth post-login error:', err);
        setSyncStatus('error', err.message || 'Lỗi xác thực Google');
        if (typeof showToast === 'function') showToast('Lỗi đăng nhập Google: ' + (err.message || 'Thất bại'));
    }
}

// Lên lịch tự động đẩy dữ liệu lên Google Drive (debounce 1s)
function scheduleCloudSync(payload) {
    if (authState.isApplyingRemoteSync) return;
    if (!isGoogleUser()) return;

    const uid = authState.currentUser.uid;
    authState.localEditSeq++;
    setSyncMeta(uid, { dirtyLocal: true });
    authState.pendingPayload = payload || buildLocalSyncEnvelope();

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        setSyncStatus('offline', 'Ngoại tuyến — sẽ tự đồng bộ khi có mạng');
        return;
    }

    if (!isGoogleTokenValid()) {
        setSyncStatus('auth_expired', 'Có thay đổi chưa đẩy — bấm gia hạn Google để đồng bộ');
        return;
    }

    clearTimeout(authState.syncTimer);
    setSyncStatus('dirty', 'Đang chờ lưu lên Google Drive...');
    authState.syncTimer = setTimeout(() => {
        flushPendingCloudSync({ keepalive: false });
    }, GOOGLE_SYNC_DEBOUNCE_MS);
}

// Đẩy ngay bản đang chờ (dùng khi hết debounce hoặc trước khi ẩn tab / tắt trình duyệt)
async function flushPendingCloudSync(opts = {}) {
    clearTimeout(authState.syncTimer);
    authState.syncTimer = null;

    if (!isGoogleUser() || authState.isApplyingRemoteSync) return false;
    const uid = authState.currentUser.uid;
    const meta = getSyncMeta(uid);
    if (!authState.pendingPayload && !meta.dirtyLocal) return false;

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        setSyncStatus('offline', 'Chưa có mạng — giữ thay đổi trên máy');
        return false;
    }
    if (!isGoogleTokenValid()) {
        setSyncStatus('auth_expired', 'Phiên Google hết hạn — thay đổi đang lưu tạm trên máy');
        return false;
    }

    if (authState.syncInFlight) {
        authState.queuedFollowUpPush = true;
        return false;
    }

    const editSeqAtStart = authState.localEditSeq;
    const envelope = buildLocalSyncEnvelope(authState.pendingPayload, authState.pendingPayload?.updatedAt || Date.now());
    authState.pendingPayload = null;

    setSyncStatus('syncing', 'Đang tải thay đổi lên Google Drive...');
    const p = (async () => {
        try {
            await uploadSyncFileToDrive(uid, envelope, { keepalive: opts.keepalive });
            const hasNewerLocalEdit = authState.localEditSeq !== editSeqAtStart;
            setSyncMeta(uid, {
                lastSyncAt: Date.now(),
                lastCloudUpdatedAt: envelope.updatedAt,
                dirtyLocal: hasNewerLocalEdit
            });
            if (hasNewerLocalEdit) {
                authState.queuedFollowUpPush = true;
            } else {
                setSyncStatus('synced', '');
            }
            return true;
        } catch (err) {
            if (err.code === 'AUTH_EXPIRED') {
                setSyncMeta(uid, { dirtyLocal: true });
                return false;
            }
            console.warn('Google Drive push failed:', err);
            setSyncMeta(uid, { dirtyLocal: true });
            setSyncStatus('error', err.message || 'Lỗi tải lên Google Drive');
            return false;
        } finally {
            authState.syncInFlight = null;
            if (authState.queuedFollowUpPush) {
                authState.queuedFollowUpPush = false;
                flushPendingCloudSync({ keepalive: false });
            }
        }
    })();

    authState.syncInFlight = p;
    return p;
}

// Đồng bộ hai chiều thông minh theo dấu thời gian (updatedAt)
async function syncWorkspaceWithGoogle(opts = {}) {
    const {
        silent = true,
        forceDirection = 'auto', // 'auto' | 'push' | 'pull'
        reason = 'manual',
        fallbackLocalSnapshot = null
    } = opts;

    if (!isGoogleUser()) {
        if (!silent) signInWithGoogleAccount();
        return { ok: false, action: 'not_google' };
    }

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
        setSyncStatus('offline', 'Không có kết nối mạng');
        if (!silent && typeof showToast === 'function') showToast('Không có mạng Internet');
        return { ok: false, action: 'offline' };
    }

    if (!isGoogleTokenValid()) {
        setSyncStatus('auth_expired', 'Phiên Google hết hạn — bấm gia hạn để đồng bộ');
        if (!silent) signInWithGoogleAccount({ prompt: '' });
        return { ok: false, action: 'auth_expired' };
    }

    const uid = authState.currentUser.uid;
    const meta = getSyncMeta(uid);

    // Giảm tải gọi GET Drive lặp lại nếu vừa mới kiểm tra xong
    if (
        forceDirection === 'auto' &&
        silent &&
        !meta.dirtyLocal &&
        reason !== 'login' &&
        reason !== 'manual' &&
        (Date.now() - authState.lastPullAt < GOOGLE_MIN_PULL_INTERVAL_MS)
    ) {
        return { ok: true, action: 'throttled' };
    }

    while (authState.syncInFlight) {
        try { await authState.syncInFlight; } catch (_) {}
    }

    // Hủy timer debounce vì sắp đồng bộ ngay
    clearTimeout(authState.syncTimer);
    authState.syncTimer = null;

    const editSeqAtStart = authState.localEditSeq;
    const latestMeta = getSyncMeta(uid);
    setSyncStatus('syncing', 'Đang đồng bộ với Google Drive...');
    authState.lastPullAt = Date.now();

    const p = (async () => {
        try {
            if (forceDirection === 'push') {
                const nowTs = Date.now();
                const keys = getWorkspaceKeys(uid);
                // Chụp chắc chắn trạng thái hiện tại trong RAM xuống localStorage trước khi đẩy lên Drive
                if (typeof saveWorkspaceState === 'function') {
                    saveWorkspaceState({ force: true, skipCloudSync: true });
                }
                if (typeof state !== 'undefined') {
                    const drObj = (state.drawings && typeof state.drawings === 'object') ? state.drawings : {};
                    const drStr = JSON.stringify(drObj);
                    writeJsonStorage(keys.drawKey, drObj);
                    if (typeof lastSavedDrawingsStr !== 'undefined') lastSavedDrawingsStr = drStr;
                    state.lastSavedAt = nowTs;
                }
                const env = buildLocalSyncEnvelope(null, nowTs);
                if (env.workspace) writeJsonStorage(keys.wsKey, env.workspace);
                await uploadSyncFileToDrive(uid, env);
                const hasNewerLocalEdit = authState.localEditSeq !== editSeqAtStart;
                setSyncMeta(uid, { lastSyncAt: Date.now(), lastCloudUpdatedAt: nowTs, dirtyLocal: hasNewerLocalEdit });
                if (hasNewerLocalEdit) {
                    authState.queuedFollowUpPush = true;
                } else {
                    authState.pendingPayload = null;
                    setSyncStatus('synced', '');
                }
                if (!silent && typeof showToast === 'function') showToast('Đã đẩy cấu hình hiện tại lên Google Drive');
                return { ok: true, action: 'pushed' };
            }

            const remoteRes = await downloadSyncFileFromDrive(uid);
            const remote = remoteRes.exists ? remoteRes.data : null;
            const remoteUpdatedAt = Number(remote?.updatedAt || remote?.workspace?.lastSavedAt || 0);

            if (forceDirection === 'pull') {
                if (!remote) {
                    setSyncStatus(latestMeta.dirtyLocal || authState.localEditSeq !== editSeqAtStart ? 'dirty' : 'synced', 'Chưa có bản sao lưu trên Google Drive');
                    if (!silent && typeof showToast === 'function') showToast('Chưa có dữ liệu lưu trên Google Drive');
                    return { ok: true, action: 'empty_cloud' };
                }
                authState.queuedFollowUpPush = false;
                authState.pendingPayload = null;
                applyRemoteWorkspacePayload(remote);
                setSyncStatus('synced', '');
                if (!silent && typeof showToast === 'function') showToast('Đã tải cấu hình mới nhất từ Google Drive');
                return { ok: true, action: 'pulled' };
            }

            // Chế độ 'auto' thông minh
            const keys = getWorkspaceKeys(uid);
            const localWs = readJsonStorage(keys.wsKey, null);
            const localUpdatedAt = Number(localWs?.lastSavedAt || 0);

            // Trường hợp 1: Đăng nhập lần đầu trên máy chưa có dữ liệu tài khoản này
            if (!localWs && fallbackLocalSnapshot && !remote) {
                const nowTs = Date.now();
                const migratedWs = fallbackLocalSnapshot.workspace
                    ? { ...fallbackLocalSnapshot.workspace, lastSavedAt: nowTs }
                    : null;
                const migratedDr = fallbackLocalSnapshot.drawings || {};
                authState.isApplyingRemoteSync = true;
                try {
                    if (migratedWs) writeJsonStorage(keys.wsKey, migratedWs);
                    writeJsonStorage(keys.drawKey, migratedDr);
                    if (typeof switchUserWorkspace === 'function') switchUserWorkspace({ skipSave: true });
                } finally {
                    authState.isApplyingRemoteSync = false;
                }
                const env = buildLocalSyncEnvelope({ workspace: migratedWs, drawings: migratedDr }, nowTs);
                await uploadSyncFileToDrive(uid, env);
                const hasNewerLocalEdit = authState.localEditSeq !== editSeqAtStart;
                setSyncMeta(uid, { lastSyncAt: Date.now(), lastCloudUpdatedAt: nowTs, dirtyLocal: hasNewerLocalEdit });
                if (hasNewerLocalEdit) {
                    authState.queuedFollowUpPush = true;
                } else {
                    authState.pendingPayload = null;
                    setSyncStatus('synced', '');
                }
                return { ok: true, action: 'pushed' };
            }

            // Trường hợp 2: Chưa có file trên Drive -> đẩy dữ liệu máy hiện tại lên
            if (!remote) {
                const env = buildLocalSyncEnvelope(null, localUpdatedAt || Date.now());
                if (env.workspace) writeJsonStorage(keys.wsKey, env.workspace);
                await uploadSyncFileToDrive(uid, env);
                const hasNewerLocalEdit = authState.localEditSeq !== editSeqAtStart;
                setSyncMeta(uid, { lastSyncAt: Date.now(), lastCloudUpdatedAt: env.updatedAt, dirtyLocal: hasNewerLocalEdit });
                if (hasNewerLocalEdit) {
                    authState.queuedFollowUpPush = true;
                } else {
                    authState.pendingPayload = null;
                    setSyncStatus('synced', '');
                }
                if (!hasNewerLocalEdit && typeof switchUserWorkspace === 'function' && reason === 'login') {
                    switchUserWorkspace({ skipSave: true });
                }
                return { ok: true, action: 'pushed' };
            }

            // Trường hợp 3: Đã có file trên Drive -> so sánh dấu thời gian
            const localHasNewerEdits = localWs && ((latestMeta.dirtyLocal && localUpdatedAt >= remoteUpdatedAt) || (localUpdatedAt > remoteUpdatedAt + 500));
            const cloudIsNewer = !localWs || (remoteUpdatedAt > localUpdatedAt + 500);

            if (localHasNewerEdits) {
                const env = buildLocalSyncEnvelope(null, localUpdatedAt || Date.now());
                await uploadSyncFileToDrive(uid, env);
                const hasNewerLocalEdit = authState.localEditSeq !== editSeqAtStart;
                setSyncMeta(uid, { lastSyncAt: Date.now(), lastCloudUpdatedAt: env.updatedAt, dirtyLocal: hasNewerLocalEdit });
                if (hasNewerLocalEdit) {
                    authState.queuedFollowUpPush = true;
                } else {
                    authState.pendingPayload = null;
                    setSyncStatus('synced', '');
                }
                if (!silent && typeof showToast === 'function') showToast('Đã đồng bộ thay đổi mới nhất lên Google Drive');
                return { ok: true, action: 'pushed' };
            }

            if (cloudIsNewer) {
                // Nếu người dùng vừa chỉnh sửa trong lúc đang tải về thì không ghi đè mất thao tác mới
                if (authState.localEditSeq !== editSeqAtStart) {
                    authState.queuedFollowUpPush = true;
                    return { ok: true, action: 'deferred_local_edit' };
                }
                applyRemoteWorkspacePayload(remote);
                authState.pendingPayload = null;
                setSyncStatus('synced', '');
                if (!silent && typeof showToast === 'function') showToast('Đã tải cấu hình mới hơn từ Google Drive');
                return { ok: true, action: 'pulled' };
            }

            // Trường hợp 4: Hai bên đã khớp
            const hasNewerLocalEdit = authState.localEditSeq !== editSeqAtStart;
            setSyncMeta(uid, { lastSyncAt: Date.now(), lastCloudUpdatedAt: remoteUpdatedAt, dirtyLocal: hasNewerLocalEdit });
            if (hasNewerLocalEdit) {
                authState.queuedFollowUpPush = true;
            } else {
                authState.pendingPayload = null;
                setSyncStatus('synced', '');
            }
            if (!hasNewerLocalEdit && reason === 'login' && typeof switchUserWorkspace === 'function') {
                switchUserWorkspace({ skipSave: true });
            }
            if (!silent && typeof showToast === 'function') showToast('Biểu đồ đã đồng bộ mới nhất với Google Drive');
            return { ok: true, action: 'in_sync' };
        } catch (err) {
            if (err.code === 'AUTH_EXPIRED') {
                return { ok: false, action: 'auth_expired' };
            }
            console.warn('Google Drive sync error:', err);
            setSyncStatus('error', err.message || 'Lỗi đồng bộ Google Drive');
            if (!silent && typeof showToast === 'function') {
                showToast('Lỗi đồng bộ Drive: ' + (err.message || 'Thử lại sau'));
            }
            return { ok: false, action: 'error', error: err.message };
        } finally {
            authState.syncInFlight = null;
            if (authState.queuedFollowUpPush) {
                authState.queuedFollowUpPush = false;
                flushPendingCloudSync({ keepalive: false });
            }
        }
    })();

    authState.syncInFlight = p;
    return p;
}

function forcePushToGoogleDrive() {
    return syncWorkspaceWithGoogle({ silent: false, forceDirection: 'push', reason: 'manual_push' });
}

function forcePullFromGoogleDrive() {
    return syncWorkspaceWithGoogle({ silent: false, forceDirection: 'pull', reason: 'manual_pull' });
}

// Giữ alias tương thích ngược nếu module khác gọi pullWorkspaceFromCloud
function pullWorkspaceFromCloud() {
    return syncWorkspaceWithGoogle({ silent: true, forceDirection: 'auto', reason: 'compat' });
}

// Chế độ phụ: Tạo/chuyển nhanh profile offline trên thiết bị (dùng khi chạy file:// hoặc chưa cấu hình Client ID)
function signInOfflineGoogleProfile() {
    const emailInput = document.getElementById('offlineEmailInput');
    const nameInput = document.getElementById('offlineNameInput');
    const email = (emailInput?.value || '').trim().toLowerCase();
    if (!email || !email.includes('@')) {
        if (typeof showToast === 'function') showToast('Vui lòng nhập email hợp lệ cho hồ sơ trên máy');
        emailInput?.focus();
        return;
    }
    const displayName = (nameInput?.value || '').trim() || email.split('@')[0];
    const uid = makeLegacyEmailUid(email);
    const userObj = { uid, email, displayName, photoURL: '', provider: 'local' };
    upsertLocalAccountRecord(userObj);
    setActiveUserSession(userObj, true);
    renderSavedAccountsList();
    document.getElementById('authModal')?.classList.add('hidden');
    if (typeof showToast === 'function') showToast(`Đã mở hồ sơ lưu trên máy: ${displayName}`);
}

async function signOutAccount() {
    clearTimeout(authState.syncTimer);
    authState.syncTimer = null;

    // Thu hồi token an toàn nếu đang dùng Google OAuth
    const tok = authState.accessToken;
    clearTokenSession();
    authState.pendingPayload = null;
    if (tok && window.google?.accounts?.oauth2?.revoke) {
        try {
            window.google.accounts.oauth2.revoke(tok, () => {});
        } catch (_) {}
    }

    setActiveUserSession(null, true);
    document.getElementById('authModal')?.classList.add('hidden');
    if (typeof showToast === 'function') showToast('Đã đăng xuất (Đang dùng chế độ Khách)');
}

// Đồng bộ tức thì giữa nhiều tab trên cùng trình duyệt (0ms)
function bindCrossTabSync() {
    if (authState.storageListenerBound) return;
    authState.storageListenerBound = true;

    window.addEventListener('storage', (e) => {
        if (!e.key) return;
        if (e.key === AUTH_SESSION_KEY) {
            clearTimeout(authState.syncTimer);
            authState.syncTimer = null;
            authState.pendingPayload = null;
            authState.queuedFollowUpPush = false;
            authState.currentUser = readJsonStorage(AUTH_SESSION_KEY, null);
            if (authState.currentUser?.uid) {
                const meta = getSyncMeta(authState.currentUser.uid);
                authState.lastSyncAt = meta.lastSyncAt || 0;
                authState.syncStatus = resolveRestoredSyncStatus(authState.currentUser);
            } else {
                authState.lastSyncAt = 0;
                authState.syncStatus = 'local';
            }
            authState.lastSyncError = '';
            renderAuthHeaderUI();
            renderAuthModalDynamicUI();
            authState.isApplyingRemoteSync = true;
            try {
                if (typeof switchUserWorkspace === 'function') switchUserWorkspace({ skipSave: true });
            } finally {
                authState.isApplyingRemoteSync = false;
            }
            return;
        }
        if (e.key === GOOGLE_TOKEN_KEY) {
            const t = readJsonStorage(GOOGLE_TOKEN_KEY, null);
            authState.accessToken = t?.accessToken || '';
            authState.tokenExpiresAt = Number(t?.expiresAt || 0);
            authState.tokenSub = t?.sub || '';
            renderAuthHeaderUI();
            renderAuthModalDynamicUI();
            return;
        }
        const keys = getWorkspaceKeys();
        if (e.key === keys.wsKey || e.key === keys.drawKey) {
            authState.isApplyingRemoteSync = true;
            try {
                if (typeof switchUserWorkspace === 'function') switchUserWorkspace({ skipSave: true });
            } finally {
                authState.isApplyingRemoteSync = false;
            }
        }
    });
}

function initGoogleAuth() {
    absorbClientIdFromUrl();
    bindCrossTabSync();
    renderAuthHeaderUI();
    renderAuthModalDynamicUI();

    // Nếu đang đăng nhập Google và token còn hạn thì tự đồng bộ nền ngay khi mở app
    if (isGoogleUser() && isGoogleTokenValid()) {
        syncWorkspaceWithGoogle({ silent: true, forceDirection: 'auto', reason: 'startup' });
    } else if (isGoogleUser() && !isGoogleTokenValid()) {
        setSyncStatus('auth_expired', 'Phiên Google đã hết hạn — bấm gia hạn để tiếp tục đồng bộ');
    }
    return true;
}

function renderSavedAccountsList() {
    const box = document.getElementById('savedAccountsList');
    if (!box) return;
    const usersDb = readJsonStorage(LOCAL_USERS_DB_KEY, {});
    const entries = Object.values(usersDb).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    if (!entries.length) {
        box.innerHTML = `<div class="text-[11px] text-tv-muted italic">Chưa có tài khoản nào được lưu trên máy này.</div>`;
        return;
    }

    box.innerHTML = entries.map(u => {
        const isCurrent = authState.currentUser && authState.currentUser.uid === u.uid;
        const badge = u.provider === 'google_drive'
            ? '<span class="text-[9px] px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">Drive</span>'
            : '<span class="text-[9px] px-1.5 py-0.5 rounded bg-tv-panel text-tv-muted border border-tv-border">Máy</span>';
        return `<div class="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-tv-bg border ${isCurrent ? 'border-emerald-500/60' : 'border-tv-border/60'}">
            <div class="min-w-0">
                <div class="text-xs font-bold text-white flex items-center gap-1.5 truncate">
                    <span class="truncate">${escapeHtml(u.displayName)}</span>
                    ${badge}
                    ${isCurrent ? '<span class="text-[10px] text-emerald-400 shrink-0">(Đang dùng)</span>' : ''}
                </div>
                <div class="text-[10px] text-tv-muted truncate">${escapeHtml(u.email)}</div>
            </div>
            <button data-quick-uid="${escapeHtml(u.uid)}" class="px-2 py-1 rounded bg-tv-panel hover:bg-tv-active text-white text-[11px] font-semibold shrink-0">${u.provider === 'google_drive' ? 'Dùng' : 'Chọn'}</button>
        </div>`;
    }).join('');

    box.querySelectorAll('button[data-quick-uid]').forEach(btn => {
        btn.onclick = () => {
            const target = entries.find(x => x.uid === btn.dataset.quickUid);
            if (!target) return;
            setActiveUserSession({
                uid: target.uid,
                sub: target.sub || '',
                email: target.email,
                displayName: target.displayName,
                photoURL: getSafePhotoUrl(target.photoURL),
                provider: target.provider || 'local'
            }, true);
            if (target.provider === 'google_drive') {
                if (isGoogleTokenValid()) {
                    syncWorkspaceWithGoogle({ silent: false, forceDirection: 'auto', reason: 'switch' });
                } else {
                    signInWithGoogleAccount({ prompt: '' });
                }
            }
            document.getElementById('authModal')?.classList.add('hidden');
            if (typeof showToast === 'function') showToast(`Đã chuyển sang: ${target.displayName}`);
        };
    });
}

function getSyncBadgeMeta() {
    if (!isGoogleUser()) {
        return { dotClass: 'bg-tv-muted/60', shortText: 'Chỉ lưu trên máy', textClass: 'text-tv-muted' };
    }
    const timeStr = authState.lastSyncAt ? formatSyncTime(authState.lastSyncAt) : '';
    switch (authState.syncStatus) {
        case 'syncing':
            return { dotClass: 'bg-tv-active animate-ping', shortText: 'Đang đồng bộ Google Drive...', textClass: 'text-blue-300' };
        case 'synced':
            return { dotClass: 'bg-emerald-400', shortText: timeStr ? `Đã đồng bộ Drive · ${timeStr}` : 'Đã đồng bộ Google Drive', textClass: 'text-emerald-300' };
        case 'dirty':
            return { dotClass: 'bg-amber-400', shortText: 'Có thay đổi chờ đồng bộ...', textClass: 'text-amber-300' };
        case 'auth_expired':
            return { dotClass: 'bg-amber-400', shortText: 'Phiên Google hết hạn — bấm gia hạn', textClass: 'text-amber-300' };
        case 'offline':
            return { dotClass: 'bg-amber-500', shortText: 'Đang offline — lưu tạm trên máy', textClass: 'text-amber-300' };
        case 'error':
            return { dotClass: 'bg-tv-down', shortText: authState.lastSyncError || 'Lỗi đồng bộ Google Drive', textClass: 'text-tv-down' };
        default:
            return { dotClass: 'bg-emerald-400/70', shortText: timeStr ? `Đã kết nối · ${timeStr}` : 'Đã kết nối Google Drive', textClass: 'text-emerald-300' };
    }
}

function renderAuthHeaderUI() {
    const btn = document.getElementById('accountBtn');
    const avatar = document.getElementById('accountAvatar');
    const label = document.getElementById('accountNameLabel');
    const syncDot = document.getElementById('accountSyncDot');
    if (!btn || !avatar || !label) return;

    const u = authState.currentUser;
    const badge = getSyncBadgeMeta();

    if (u) {
        const initial = (u.displayName || u.email || 'U').charAt(0).toUpperCase();
        const photo = getSafePhotoUrl(u.photoURL);
        if (photo) {
            avatar.className = 'w-5 h-5 rounded-full overflow-hidden shrink-0 bg-emerald-500/20 flex items-center justify-center';
            avatar.innerHTML = `<img src="${escapeHtml(photo)}" data-initial="${escapeHtml(initial)}" alt="" class="w-full h-full object-cover" referrerpolicy="no-referrer" onerror="const p=this.parentElement;if(p){p.textContent=this.dataset.initial||'U';p.className='w-5 h-5 rounded-full bg-emerald-500/25 text-emerald-400 font-bold text-[11px] flex items-center justify-center shrink-0';}">`;
        } else {
            avatar.textContent = initial;
            avatar.className = 'w-5 h-5 rounded-full bg-emerald-500/25 text-emerald-400 font-bold text-[11px] flex items-center justify-center shrink-0';
        }
        label.textContent = u.displayName || u.email.split('@')[0];
        const hasGreenBorder = isGoogleUser() && authState.syncStatus !== 'auth_expired' && authState.syncStatus !== 'error';
        const hasAmberBorder = isGoogleUser() && authState.syncStatus === 'auth_expired';
        const hasRedBorder = isGoogleUser() && authState.syncStatus === 'error';
        btn.classList.toggle('border-emerald-500/50', hasGreenBorder);
        btn.classList.toggle('border-amber-500/50', hasAmberBorder);
        btn.classList.toggle('border-tv-down/60', hasRedBorder);
        btn.classList.toggle('border-tv-border', !(hasGreenBorder || hasAmberBorder || hasRedBorder));
        btn.title = `${u.displayName} (${u.email}) — ${badge.shortText}`;
        if (syncDot) {
            syncDot.className = `w-2 h-2 rounded-full shrink-0 ${badge.dotClass}`;
            syncDot.classList.remove('hidden');
        }
    } else {
        avatar.textContent = '?';
        avatar.className = 'w-5 h-5 rounded-full bg-tv-active/20 text-tv-active font-bold text-[11px] flex items-center justify-center shrink-0';
        label.textContent = 'Google';
        btn.classList.remove('border-emerald-500/50', 'border-amber-500/50', 'border-tv-down/60');
        btn.classList.add('border-tv-border');
        btn.title = 'Đăng nhập & Đồng bộ qua tài khoản Google';
        if (syncDot) syncDot.classList.add('hidden');
    }
}

function renderAuthModalDynamicUI() {
    const statusBanner = document.getElementById('authCurrentBanner');
    const signOutBtn = document.getElementById('authSignOutBtn');
    const syncBar = document.getElementById('googleSyncActionsBar');
    const reconnectBtn = document.getElementById('googleReconnectBtn');
    const syncStatusText = document.getElementById('googleSyncStatusText');
    const syncStatusDot = document.getElementById('googleSyncStatusDot');
    const fileWarn = document.getElementById('fileProtocolWarning');
    const clientDetails = document.getElementById('googleClientIdDetails');
    const clientStatusPill = document.getElementById('googleClientIdStatusPill');
    const primaryBtnText = document.getElementById('googleSignInBtnText');
    const originText = document.getElementById('currentOriginText');

    const cid = getGoogleClientId();
    const hasCid = Boolean(cid && cid.includes('.apps.googleusercontent.com'));

    if (originText) {
        originText.textContent = isFileProtocol() ? 'file:// (Không hỗ trợ OAuth)' : window.location.origin;
    }
    if (fileWarn) {
        fileWarn.classList.toggle('hidden', !isFileProtocol());
    }
    if (clientStatusPill) {
        clientStatusPill.textContent = hasCid ? 'Đã cấu hình' : 'Chưa dán';
        clientStatusPill.className = hasCid
            ? 'text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 font-semibold'
            : 'text-[10px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30 font-semibold';
    }
    if (clientDetails && !hasCid && !isFileProtocol() && !clientDetails.dataset.userToggled) {
        clientDetails.open = true;
    }

    const u = authState.currentUser;
    const badge = getSyncBadgeMeta();

    if (u && statusBanner) {
        statusBanner.classList.remove('hidden');
        document.getElementById('authBannerName').textContent = u.displayName || u.email;
        document.getElementById('authBannerEmail').textContent = u.email;
        const bAv = document.getElementById('authBannerAvatar');
        if (bAv) {
            const init = (u.displayName || u.email || 'U').charAt(0).toUpperCase();
            const photo = getSafePhotoUrl(u.photoURL);
            if (photo) {
                bAv.innerHTML = `<img src="${escapeHtml(photo)}" data-initial="${escapeHtml(init)}" alt="" class="w-full h-full object-cover" referrerpolicy="no-referrer" onerror="const p=this.parentElement;if(p){p.textContent=this.dataset.initial||'U';}">`;
            } else {
                bAv.textContent = init;
            }
        }
        if (syncStatusText) {
            syncStatusText.textContent = badge.shortText;
            syncStatusText.className = `text-[11px] font-medium truncate ${badge.textClass}`;
        }
        if (syncStatusDot) {
            syncStatusDot.className = `w-2 h-2 rounded-full shrink-0 ${badge.dotClass}`;
        }
        if (signOutBtn) signOutBtn.classList.remove('hidden');
        if (syncBar) syncBar.classList.toggle('hidden', !isGoogleUser(u));
        if (reconnectBtn) reconnectBtn.classList.toggle('hidden', !(isGoogleUser(u) && !isGoogleTokenValid()));
    } else {
        statusBanner?.classList.add('hidden');
        signOutBtn?.classList.add('hidden');
        syncBar?.classList.add('hidden');
        reconnectBtn?.classList.add('hidden');
    }

    if (primaryBtnText) {
        if (isGoogleUser(u)) {
            primaryBtnText.textContent = 'Đổi tài khoản Google khác';
        } else {
            primaryBtnText.textContent = 'Đăng nhập & Đồng bộ với Google';
        }
    }
}

// Xuất / Nhập file cấu hình JSON để sao lưu thủ công bất kỳ lúc nào
function exportUserProfileBackup() {
    const keys = getWorkspaceKeys();
    const data = {
        exportedAt: new Date().toISOString(),
        user: authState.currentUser || { uid: 'guest', displayName: 'Guest' },
        workspace: readJsonStorage(keys.wsKey, null),
        drawings: readJsonStorage(keys.drawKey, {})
    };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const objUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = objUrl;
    const slug = (authState.currentUser?.displayName || 'guest').replace(/[^a-zA-Z0-9_-]/g, '_');
    a.download = `tv_studio_profile_${slug}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(objUrl), 2000);
    if (typeof showToast === 'function') showToast('Đã xuất file cấu hình cá nhân (.json)');
}

function importUserProfileBackup(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
        try {
            const parsed = JSON.parse(reader.result);
            const hasWs = Boolean(parsed && typeof parsed === 'object' && parsed.workspace && typeof parsed.workspace === 'object' && !Array.isArray(parsed.workspace));
            const hasDr = Boolean(parsed && typeof parsed === 'object' && parsed.drawings && typeof parsed.drawings === 'object' && !Array.isArray(parsed.drawings));
            if (!hasWs && !hasDr) {
                throw new Error('empty');
            }
            const keys = getWorkspaceKeys();
            const nowTs = Date.now();
            if (hasWs) {
                writeJsonStorage(keys.wsKey, { ...parsed.workspace, lastSavedAt: nowTs });
            }
            if (hasDr) {
                writeJsonStorage(keys.drawKey, parsed.drawings);
            }
            if (typeof switchUserWorkspace === 'function') switchUserWorkspace({ skipSave: true });
            if (isGoogleUser()) {
                const existingWs = hasWs ? { ...parsed.workspace, lastSavedAt: nowTs } : readJsonStorage(keys.wsKey, null);
                const mergedWs = (existingWs && typeof existingWs === 'object')
                    ? { ...existingWs, lastSavedAt: nowTs }
                    : (typeof buildWorkspaceContentPayload === 'function' ? { ...buildWorkspaceContentPayload(), lastSavedAt: nowTs } : null);
                if (mergedWs) writeJsonStorage(keys.wsKey, mergedWs);
                const mergedDr = hasDr ? parsed.drawings : readJsonStorage(keys.drawKey, {});
                if (typeof state !== 'undefined') state.lastSavedAt = nowTs;
                scheduleCloudSync({
                    workspace: mergedWs,
                    drawings: (mergedDr && typeof mergedDr === 'object') ? mergedDr : {},
                    updatedAt: nowTs
                });
            }
            if (typeof showToast === 'function') showToast('Đã khôi phục toàn bộ thiết lập từ file!');
        } catch (_) {
            if (typeof showToast === 'function') showToast('File sao lưu không hợp lệ');
        }
    };
    reader.readAsText(file);
}
