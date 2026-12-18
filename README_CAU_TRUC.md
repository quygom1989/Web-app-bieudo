# TradingView Pro Studio (Modular v28 — Google Drive Sync & Hardened Order Book Heatmap)

## Danh sách 23 file mã nguồn cấu thành ứng dụng (21 module JS + `index.html` + `style.css`)

1. `index.html`: Khung giao diện chính (đồng bộ cache-busting `?v=28`, thay Firebase SDK bằng Google Identity Services, giao diện đăng nhập Google & đồng bộ Drive `appDataFolder`, thanh công cụ vẽ trượt ngang dưới đáy & ngăn kéo Watchlist nổi bên phải trên điện thoại màn hình đứng).
2. `style.css`: Tùy chỉnh thanh cuộn, bố cục thanh công cụ vẽ phía dưới và ngăn kéo Watchlist nổi (Drawer Overlay) trên điện thoại màn hình đứng.
3. `auth.js`: Xác thực Google OAuth2 (GIS) & đồng bộ hai chiều siêu nhanh qua Google Drive REST API v3 (`appDataFolder`), không cần Server/Firebase; hỗ trợ đồng bộ đa tab, tạo link mobile `?google_client_id=...`, gia hạn phiên và hồ sơ Offline.
4. `script_templates.js`: Kho chỉ báo mẫu tích hợp sẵn (Order Book Heatmap [MMT], Sonic R, EMA Cross, Bollinger Bands, Volume Profile DGT, RSI + MFI tích hợp Quá Mua/Bán & Phân Kỳ, Volume Overlay, MACD).
5. `state.js`: Lưu trữ trạng thái biểu đồ, kiểm soát chữ ký thay đổi chống ghi đè timestamp giả (`lastSavedWorkspaceSig`), chuẩn hóa chỉ báo (`normalizeActiveIndicators`), Undo/Redo, chuyển đổi tài khoản an toàn với `{ skipSave }` và đẩy đồng bộ `keepalive` khi ẩn tab/đóng trang.
6. `ta_indicators_lib.js`: Thư viện hàm toán học chỉ báo kỹ thuật (`TA.ema`, `TA.rsi`, `TA.mfi`, `TA.macd`, `TA.atr`...).
7. `pine_expr.js`: Bộ phân tích biểu thức và toán tử Pine Script.
8. `pine_compiler.js`: Bộ biên dịch chỉ báo Pine Script, nhận diện vùng Quá mua/Quá bán & Phân kỳ RSI + MFI, DGT Volume Profile và Order Book Heatmap.
9. `chart_core.js`: Khởi tạo Canvas, hệ tọa độ giá/thời gian, đồng hồ đếm ngược đóng nến và vẽ Volume Profile.
10. `chart_drawings_render.js`: Vẽ các công cụ hình học, thước đo và 4 công cụ Fibonacci.
11. `chart_render.js`: Kết xuất nến, đường chỉ báo, khung phụ (đồng bộ giá trị legend theo con trỏ Crosshair trực tiếp) và trục tọa độ XY.
12. `chart_interact.js`: Xử lý chuột, con lăn zoom, phím tắt, khóa tỷ lệ / lật trục giá và chỉnh sửa đối tượng vẽ.
13. `touch_crosshair.js`: Xử lý cảm ứng điện thoại chuẩn TradingView (trục tọa độ XY Trackpad, gõ đặt điểm vẽ, chạm đúp mở thiết lập đối tượng vẽ, đè giữ thang giá).
14. `watchlist.js`: Bảng danh sách theo dõi mã trực tiếp bên phải (lọc cờ, sắp xếp, Live Ticker WebSocket có chống đua dữ liệu `wlSyncSeq` & tự dọn socket khi danh sách rỗng).
15. `ind_legend_settings.js`: Mũi tên ẩn/hiện danh sách chỉ báo & bảng cài đặt thông số/màu sắc từng chỉ báo (chống lưu `NaN`, đồng bộ tức thì với Heatmap & Auto-Scale).
16. `ind_library_editor.js`: Thư viện chỉ báo và trình soạn thảo Pine Script cá nhân (chống thêm trùng nhiều Heatmap, đồng bộ Undo/Redo).
17. `drawing_settings_ui.js`: Bảng thiết lập kiểu dáng và tọa độ chi tiết cho công cụ vẽ.
18. `ui_toolbar.js`: Thanh công cụ trên, danh sách khung thời gian, đầy đủ 4 công cụ Fibonacci, quy đổi tỷ giá và nút reset toàn diện.
19. `app.js`: Tải dữ liệu nến từ Binance (chống ghi đè bằng `chartLoadSeq`, hỗ trợ `{ skipSave }`), nối toàn bộ sự kiện Google OAuth / Drive Sync / Copy Origin / Link ĐT / Hồ sơ Offline và luồng giá trực tiếp WebSocket.
20. `auto_refresh.js`: Tự động làm tươi và đồng bộ dữ liệu nến (`skipSave: true`), Watchlist, tỷ giá, Heatmap L2, Google Drive (`syncWorkspaceWithGoogle`) và đẩy thay đổi pending khi đưa app về nền.
21. `OrderBookEngine.js`: Bộ lõi kết nối Binance L2 Depth WebSocket (`@depth@100ms`), đồng bộ snapshot REST API (Futures/Spot fallback), gom bước giá chống sai số dấu phẩy động (`_priceBucket`), giới hạn buffer & phát hiện Spoofing.
22. `HeatmapRenderer.js`: Vẽ lớp nhiệt thanh khoản theo thời gian dưới nến (có giới hạn an toàn khi zoom xa), dải thanh khoản mở rộng sang phải, cột DOM Ladder cạnh trục giá, nhãn tường cá voi (Bid/Ask Walls) và bảng thống kê Imbalance HUD.
23. `HeatmapController.js`: Điều phối vòng đời kết nối Heatmap theo mã giao dịch, đồng bộ bật/tắt & thông số (fix lỗi `cutoffPct = 0`), tối ưu DOM button cache và tự phục hồi socket qua `ensureConnected()`.

## Các lỗi đồng bộ & vận hành đã sửa trong v27
- **Chống race condition khi đổi mã/khung nhanh (`app.js`, `watchlist.js`):** Thêm `chartLoadSeq` và `wlSyncSeq` để chặn phản hồi REST/WebSocket cũ ghi đè biểu đồ mới; đóng sạch `wlTickerSocket` khi Watchlist rỗng và gắn `onclose`/`onerror`.
- **Neo đúng giá Heatmap khi chuyển mã (`app.js`, `OrderBookEngine.js`, `HeatmapController.js`):** Chuyển `onSymbolOrTimeframeChanged` xuống sau khi cập nhật `state.candles` và truyền `refPrice` trực tiếp, loại bỏ hiện tượng nháy tường thanh khoản theo giá mã cũ.
- **Sửa lỗi gom nhóm bước giá dấu phẩy động & replay buffer (`OrderBookEngine.js`):** Thêm `_priceBucket()` tránh tách đôi mức giá ở coin mệnh giá nhỏ (DOGE, XRP, PEPE), giới hạn `eventBuffer` tối đa 1500 gói và tránh spam render khi phát lại buffer.
- **Sửa lỗi đọc giá trị `0` và chống trùng Heatmap (`HeatmapController.js`, `ind_library_editor.js`, `ind_legend_settings.js`, `state.js`):** Cho phép chỉnh `cutoffPct = 0`, chống lưu `NaN` từ input trống, chặn thêm nhiều Heatmap trùng lặp (dùng chung `normalizeActiveIndicators()` ở khởi tạo, đổi tài khoản và Undo/Redo).
- **Đồng bộ giao diện khi đổi tài khoản, khởi động & Reset (`state.js`, `app.js`, `ui_toolbar.js`):** Gọi đầy đủ `updateAutoScaleUI()`, `syncCurrencyControlUI()`, `syncSeriesButtonUI()`, `renderUIControls()`, xóa selection vẽ cũ khi đổi user, và reset đầy đủ `logScale`/`displayCurrency`/`seriesType`.
- **Sửa giá trị Crosshair khung phụ & `%` header ngoài Watchlist (`chart_render.js`, `app.js`):** Lấy `activeIdx` từ `state.view.crossX` để chỉ số RSI/MFI/MACD nhảy theo con trỏ; tự fetch 24hr ticker cho mã không nằm trong Watchlist.
- **Cập nhật trạng thái kết nối thật & tự phục hồi Heatmap L2 (`auto_refresh.js`, `HeatmapController.js`):** Không báo `LIVE` giả khi REST lỗi; gọi `heatmapController.ensureConnected()` khi làm tươi/mở lại app/có mạng lại.
- **Chống freeze & bump cache (`HeatmapRenderer.js`, `index.html`):** Guard vòng lặp vẽ backfill ở mức zoom cực đại; cập nhật toàn bộ `?v=26` lên `?v=27`.

## Các nâng cấp & bản vá đã áp dụng trong v28
- **Chuyển hoàn toàn sang Google Identity Services + Drive `appDataFolder` (`auth.js`, `index.html`, `app.js`):** Loại bỏ hoàn toàn Firebase Compat SDK và luồng đăng nhập email/mật khẩu cục bộ cũ; đăng nhập trực tiếp bằng Google OAuth2 và lưu file `tv_pro_studio_sync_v1.json` vào thư mục ẩn riêng tư `appDataFolder` (cache `fileId`, cập nhật bằng `PATCH uploadType=media` 1 request duy nhất).
- **Đồng bộ hai chiều chuẩn xác & chống ghi đè sai (`state.js`, `app.js`, `auto_refresh.js`):** Bổ sung `{ skipSave }` cho `switchUserWorkspace()` và `loadChartData()` (tránh ghi đè timestamp mới khi tải bản từ Drive hoặc khởi động/làm tươi nền); theo dõi chữ ký `lastSavedWorkspaceSig` để không đẩy giả khi chỉ xem hoặc khóa màn hình; đẩy ngay bản chờ bằng `flushPendingCloudSync({ keepalive: true })` khi ẩn tab/đóng trang.
- **Giao diện đồng bộ & tiện ích di động (`index.html`, `app.js`):** Bổ sung chấm trạng thái đồng bộ `#accountSyncDot`, thanh thao tác `Đồng bộ ngay / Đẩy lên / Tải về / Gia hạn phiên`, cảnh báo khi mở qua `file://`, nút sao chép nhanh Origin và nút `Link ĐT` gắn sẵn `?google_client_id=...`, giữ chế độ hồ sơ Offline và sao lưu/khôi phục `.json`.
- **Sửa điều phối Heatmap khi chuyển tài khoản (`state.js`) & bảo mật avatar (`auth.js`):** Sửa nhánh `else if (window.heatmapController)` tránh gọi trùng khi `loadChartData` chạy; đổi `onerror` ảnh đại diện sang dùng `data-initial` an toàn; cập nhật toàn bộ cache-busting `?v=27` lên `?v=28`.
- **Bản vá hậu kiểm tra v28 (`auth.js`, `state.js`, `chart_core.js`, `chart_drawings_render.js`, `HeatmapController.js`):** Khắc phục import JSON thiếu `workspace` làm ghi đè rỗng lên Drive; chặn rò rỉ dữ liệu chéo giữa 2 tài khoản Google (và bỏ qua di chuyển key cũ `tv_modular_*_v3` cho tài khoản Drive); kiểm tra quyền `drive.appdata` & chỉ đóng modal khi đồng bộ thành công kèm nạp lại workspace; giữ đúng trạng thái token khi hủy popup; tránh lưu tạm `tokenSub` cũ (thêm `skipAuthReset` & `persist=false`); dọn hàng đợi debounce khi đổi UID (`setActiveUserSession`); chống race condition bằng vòng lặp `while` + `localEditSeq` + xả `queuedFollowUpPush` ở `finally`; nút `Đẩy lên` chụp chắc chắn RAM xuống `localStorage`; gộp hàm `hexWithAlpha()` dùng chung hỗ trợ hex 3/6/8 ký tự & màu phi-hex; sửa xung đột viền `border-tv-border` trên `#accountBtn`; bọc `try/catch` cho toàn bộ thao tác `localStorage.setItem`/`removeItem`; đồng bộ đa tab `AUTH_SESSION_KEY` kèm `isApplyingRemoteSync` & metadata; thay `unescape()` bằng `TextEncoder`; bỏ fallback `#btnOpenIndicators` cũ.
