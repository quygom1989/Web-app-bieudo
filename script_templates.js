// Kho mẫu chỉ báo tích hợp sẵn (Pine Script / JS Indicators)
const SCRIPT_TEMPLATES = window.SCRIPT_TEMPLATES = {
    orderbook_heatmap: {
        name: 'Order Book Heatmap & Liquidity Walls [MMT]',
        code: `//@overlay=true
//@ob_heatmap_v2=true
indicator("Order Book Heatmap & Liquidity Walls [MMT]", overlay=true)
showHistory    = input.bool(true, "Hiện lịch sử Heatmap theo thời gian")
showDomLadder  = input.bool(true, "Hiện cột DOM Ladder cạnh trục giá")
showWallLabels = input.bool(true, "Hiện nhãn Tường Cá Voi (Bid/Ask Walls)")
showHud        = input.bool(true, "Hiện bảng thống kê Imbalance HUD")
colorMode      = input.string("MMT Thermal", "Bảng màu nhiệt", options=["MMT Thermal", "Bookmap Thermal", "Emerald / Ruby"])
opacity        = input(78, "Độ đậm lớp nhiệt (%)")
cutoffPct      = input(12, "Lọc nhiễu lệnh nhỏ (%)")
tickMult       = input(2, "Gom nhóm bước giá (Tick Multiplier)")
domWidth       = input(88, "Độ rộng cột DOM Ladder (px)")`
    },
    sonic_r: {
        name: 'Sonic R (EMA 34/89/200/610)',
        code: `//@overlay=true
indicator("Sonic R System", overlay=true)
showDragon = input.bool(true, "Hiện kênh Dragon (EMA 34)")
showEMA89  = input.bool(true, "Hiện đường EMA 89")
showEMA200 = input.bool(true, "Hiện đường EMA 200")
showEMA610 = input.bool(true, "Hiện đường EMA 610")
lenDragon  = input(34, "Chu kỳ Dragon")
lenTrend1  = input(89, "Chu kỳ EMA 89")
lenTrend2  = input(200, "Chu kỳ EMA 200")
lenTrend3  = input(610, "Chu kỳ EMA 610")
plot(showDragon ? ta.ema(high, lenDragon) : na, "Dragon High", "#2962ff", 1.3)
plot(showDragon ? ta.ema(close, lenDragon) : na, "Dragon Mid", "#ff9800", 1.8)
plot(showDragon ? ta.ema(low, lenDragon) : na, "Dragon Low", "#2962ff", 1.3)
plot(showEMA89  ? ta.ema(close, lenTrend1) : na, "EMA 89", "#f23645", 1.8)
plot(showEMA200 ? ta.ema(close, lenTrend2) : na, "EMA 200", "#e040fb", 2.0)
plot(showEMA610 ? ta.ema(close, lenTrend3) : na, "EMA 610", "#ffffff", 2.0)`
    },
    ema_cross: {
        name: 'EMA 20 & EMA 50',
        code: `//@overlay=true
indicator("EMA 20 & 50", overlay=true)
showFast = input.bool(true, "Hiện EMA Nhanh")
showSlow = input.bool(true, "Hiện EMA Chậm")
len1 = input(20, "EMA Nhanh")
len2 = input(50, "EMA Chậm")
plot(showFast ? ta.ema(close, len1) : na, "EMA Nhanh", "#2962ff", 1.8)
plot(showSlow ? ta.ema(close, len2) : na, "EMA Chậm", "#ff9800", 1.8)`
    },
    bb: {
        name: 'Bollinger Bands (20, 2)',
        code: `//@overlay=true
indicator("Bollinger Bands", overlay=true)
showBasis = input.bool(true, "Hiện đường giữa (Basis)")
showBands = input.bool(true, "Hiện biên trên & dưới")
len = input(20, "Chu kỳ BB")
mult = input(2, "Độ lệch chuẩn")
b = ta.sma(close, len)
d = mult * ta.stdev(close, len)
plot(showBasis ? b : na, "Basis", "#ff9800", 1.3)
plot(showBands ? b + d : na, "Upper", "#2962ff", 1.5)
plot(showBands ? b - d : na, "Lower", "#2962ff", 1.5)`
    },
    volume_profile_dgt: {
        name: 'Volume Profile & Indicator by DGT (VP ☼☾)',
        code: `//@version=6
//@vp_dgt=true
indicator("Volume Profile and Indicator by DGT", "VP ☼☾", overlay=true)

vpSH  = input.bool(true, "Hiện Volume Profile (Hồ sơ khối lượng)")
spSH  = input.bool(true, "Hiện Sentiment Profile (Lực Mua / Bán)")
sdSH  = input.bool(true, "Hiện vùng Cung & Cầu (Supply & Demand)")
vgSH  = input.bool(true, "Hiện khoảng trống thanh khoản (Volume Gaps)")
vahS  = input.bool(true, "Hiện đường Value Area High (VAH)")
vlSH  = input.bool(true, "Hiện đường Value Area Low (VAL)")
vaBG  = input.bool(false, "Tô nền vùng Giá trị (Value Area BG)")
vpBG  = input.bool(false, "Tô nền phạm vi tính (Range BG)")
vpLV  = input.bool(true, "Hiện nhãn giá VAH / POC / VAL")
vpST  = input.bool(true, "Hiện bảng thống kê (Profile Stats)")
vhSH  = input.bool(true, "Hiện cột Volume Histogram trên nến")
vmaS  = input.bool(true, "Hiện đường Volume MA")
vwcb  = input.bool(false, "Tô màu nến theo đột biến Volume")

vpLR  = input.string("Fixed Range", "Phạm vi tính Profile", options=["Fixed Range", "Visible Range"])
pcSH  = input.string("Developing POC", "Chế độ Point of Control (POC)", options=["Developing POC", "Last (Line)", "None"])
vpPT  = input.string("Bar Polarity", "Phân loại khối lượng Mua/Bán", options=["Bar Polarity", "Bar Buying/Selling Pressure"])
vpPL  = input.string("Right", "Vị trí đặt Profile", options=["Right", "Left"])
vhPL  = input.string("Top", "Vị trí Volume Histogram", options=["Top", "Bottom"])
lcDB  = input.string("Top Right", "Vị trí bảng thống kê", options=["Top Right", "Middle Right", "Bottom Left"])

vpLN  = input.int(360, "Số nến Fixed Range")
vpNR  = input.int(100, "Số hàng chia mức giá (Rows)")
vpVA  = input.float(68, "Tỷ lệ Value Area (%)")
vpWD  = input.float(31, "Độ rộng Profile (%)")
vpHO  = input.int(13, "Độ lệch ngang (Offset)")
sdTH  = input.int(15, "Ngưỡng Cung/Cầu (%)")
vgNoN = input.int(7, "Độ nhạy Volume Gap (%)")
vmaL  = input.int(21, "Chu kỳ Volume MA")

vpUC  = input.color(#5d606b, "Up Volume (ngoài VA)")
vpDC  = input.color(#d1d4dc, "Down Volume (ngoài VA)")
vaUC  = input.color(#2962ff, "Value Area Up")
vaDC  = input.color(#fbc02d, "Value Area Down")
spUC  = input.color(#26a69a, "Sentiment Bullish")
spDC  = input.color(#ef5350, "Sentiment Bearish")
pocC  = input.color(#f44336, "Màu đường POC")
vahC  = input.color(#2962ff, "Màu đường VAH")
valC  = input.color(#2962ff, "Màu đường VAL")
sdSC  = input.color(#ec1313, "Màu vùng Cung (Supply)")
sdDC  = input.color(#0094ff, "Màu vùng Cầu (Demand)")
vgC   = input.color(#ff9800, "Màu Volume Gap")`
    },
    rsi: {
        name: 'RSI (14) + MFI (14) Quá Mua/Bán & Phân Kỳ',
        code: `//@version=6
//@overlay=false
//@rsi_pro=true
indicator("RSI (14) + MFI (14)", overlay=false)
showRsi      = input.bool(true, "Hiện đường RSI")
showRsiMa    = input.bool(true, "Hiện đường RSI MA")
showMfi      = input.bool(true, "Hiện đường MFI (Money Flow Index)")
showZones    = input.bool(true, "Tô vùng RSI Quá mua (70) & Quá bán (30)")
showMfiZones = input.bool(true, "Hiện vùng & ngưỡng MFI (80 / 20)")
showDiv      = input.bool(true, "Hiện vùng Phân kỳ (Bullish / Bearish)")
showPriceDiv = input.bool(true, "Nối đường phân kỳ lên biểu đồ giá")
len          = input.int(14, "Chu kỳ RSI")
maLen        = input.int(14, "Chu kỳ RSI MA")
mfiLen       = input.int(14, "Chu kỳ MFI")
obLevel      = input.int(70, "Ngưỡng RSI Quá mua (70)")
osLevel      = input.int(30, "Ngưỡng RSI Quá bán (30)")
mfiObLevel   = input.int(80, "Ngưỡng MFI Quá mua (80)")
mfiOsLevel   = input.int(20, "Ngưỡng MFI Quá bán (20)")
divLeft      = input.int(5, "Độ rộng đỉnh/đáy trái (Pivot Left)")
divRight     = input.int(5, "Độ rộng đỉnh/đáy phải (Pivot Right)")
r = ta.rsi(close, len)
mf = ta.mfi(hlc3, mfiLen)
plot(showRsi ? r : na, "RSI", "#26c6da", 1.8)
plot(showRsiMa ? ta.sma(r, maLen) : na, "RSI MA", "#facc15", 1.3)
plot(showMfi ? mf : na, "MFI", "#7E57C2", 1.7)
mfiOb = hline(80, "MFI Quá mua (80)", "#787B86")
hline(70, "RSI Quá mua (70)", "#f23645")
hline(50, "Trung tính (50)", "#787B86")
hline(30, "RSI Quá bán (30)", "#089981")
mfiOs = hline(20, "MFI Quá bán (20)", "#787B86")
fill(mfiOb, mfiOs, color=color.rgb(126, 87, 194, 90), title="MFI Background")`
    },
    volume: {
        name: 'Volume (Khối lượng Mua / Bán)',
        code: `//@overlay=true
//@volume_overlay=true
indicator("Volume", overlay=true)
showVol   = input.bool(true, "Hiện cột Volume Mua / Bán")
showVolMA = input.bool(false, "Hiện đường Volume MA (20)")
maLen     = input.int(20, "Chu kỳ Volume MA")
volHeight = input.int(22, "Chiều cao vùng Volume (% biểu đồ)")
upColor   = input.color(#089981, "Màu cột Mua (Nến tăng)")
dnColor   = input.color(#f23645, "Màu cột Bán (Nến giảm)")
volColor  = close >= open ? color.new(upColor, 35) : color.new(dnColor, 35)
plot(showVol ? volume : na, "Volume", volColor, 1.5, style=plot.style_columns)
plot(showVolMA ? ta.sma(volume, maLen) : na, "Volume MA", "#2962ff", 1.4)`
    },
    macd: {
        name: 'MACD (12, 26, 9)',
        code: `//@overlay=false
indicator("MACD", overlay=false)
showMacd = input.bool(true, "Hiện đường MACD")
showSig  = input.bool(true, "Hiện đường Signal")
fast = input(12, "EMA Nhanh")
slow = input(26, "EMA Chậm")
sig = input(9, "Tín hiệu")
m = ta.ema(close, fast) - ta.ema(close, slow)
s = ta.ema(m, sig)
plot(showMacd ? m : na, "MACD", "#2962ff", 1.6)
plot(showSig ? s : na, "Signal", "#ff9800", 1.5)
hline(0, "Zero", "#787b86")`
    }
};

