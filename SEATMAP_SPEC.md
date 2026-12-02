# 場配圖 × 活動報到系統:連動規格(seatmap v1)

給「活動報到系統」那邊使用。目的:報到系統一打開,就能看到「西螺森活武樹園區」場配圖,圖上標示每張桌子的桌號;掃到人時,能亮出他所在的那一桌。

## 檔案(都在 repo 根目錄,分支 `claude/zen-newton-lyf915`)

| 檔案 | 用途 |
|---|---|
| `seatmap.json` | **資料**。所有桌子的桌號、座標、座位數,以及帳篷、攤位、取餐區等位置。桌號會隨活動籌備更新。 |
| `seatmap-embed.js` | **元件**。純 JavaScript,無任何套件。把 `seatmap.json` 畫成場配圖,支援縮放、拖曳、亮出指定桌。 |
| `seatmap-demo.html` | 最小範例(輸入桌號 → 亮出那一桌)。 |
| `venue-map.html` | 規劃用的完整地圖頁(桌號在這裡填;報到系統不需要它)。 |

資料網址(raw,公開 repo):
`https://raw.githubusercontent.com/getpointsfun/115YUNdinnerticket/claude/zen-newton-lyf915/seatmap.json`

元件網址(jsDelivr,可直接 `<script src>`;GitHub raw 的 JS 會被瀏覽器擋,不要用 raw 載入 JS):
`https://cdn.jsdelivr.net/gh/getpointsfun/115YUNdinnerticket@claude/zen-newton-lyf915/seatmap-embed.js`

> 快取:raw 約 5 分鐘、jsDelivr 分支網址最久 12 小時。活動前請改用「提交代碼(commit SHA)」固定版本,例如 `…/115YUNdinnerticket@<sha>/seatmap-embed.js`,並在凍結程式時一併固定。

## 資料格式 `seatmap.json`

```json
{
  "schema": "seatmap/1",
  "event": "風沙退場・雲林好食宴", "venue": "西螺森活武樹園區", "date": "2026-12-05",
  "updated": "2026-12-02T07:14:55.416Z",
  "canvas": { "viewBox": [0, 0, 2000, 888] },
  "totals": { "tables": 116, "seats": 560, "numbered": 116, "placedTables": 96, "unplacedTables": 20 },
  "tables": [
    {"id": "S1-1", "number": "A1-1", "kind": "beach", "area": "沙灘桌", "group": "第 1 排第 1 桌", "seats": 4, "x": 848, "y": 945, "rot": 0, "w": 0, "h": 0},
    {"id": "T2-5", "number": "B2-05", "kind": "tent", "area": "星芒帳 2", "group": "第 5 桌", "seats": 6, "x": 1082.4, "y": 1041, "rot": 90, "w": 13.3, "h": 4.4},
    {"id": "X1", "number": "C01", "kind": "beach", "area": "其他沙灘桌", "group": "C01(位置待確認)", "seats": 4, "x": null, "y": null, "rot": 0, "w": 0, "h": 0}
  ],
  "tents":     [ { "id": "T1", "name": "星芒帳 1", "type": "D", "x": 901, "y": 1051, "rot": 23, "tables": 8, "seatsPerTable": 6 } ],
  "stalls":    [ { "no": "01", "name": "互動式體驗活動", "x": 903.95, "y": 1511 } ],
  "food":      [ { "name": "葷食取餐區 1", "kind": "葷", "x": 832, "y": 917 } ],
  "admin":     [ { "name": "貴賓報到處", "key": "D", "x": 830, "y": 1321 } ],
  "landmarks": [ { "key": "stage", "name": "舞台", "x": 945, "y": 878 } ],
  "zones": [ { "key": "beach1", "name": "沙灘桌區 1", "x": 1603, "y": 320, "r": 50 } ]   // 沙灘桌圓形區(3 個),A 區 48 桌分三區:第 1–4、5–8、9–12 桌
}
```

- **`id`(桌位 ID)是固定代號,不會改**:舞台前沙灘桌 `S{排}-{第幾桌}`(由前到後、由左到右),星芒帳 `T{帳篷編號}-{第幾桌}`,其他-沙灘桌 `X{序號}`。程式請用 `id` 當主鍵。
- **位置未定的桌子**(`C01`–`C20`,`unplaced: true`):已計入規劃座位,但位置之後才決定,所以 `x`、`y` 為 `null`,地圖上不畫,仍可用桌號查詢與報到。位置決定後,這些桌的座標會補上,桌號與桌位 ID 不變。
- `totals` 另有 `placedTables`(已有位置,96)與 `unplacedTables`(位置未定,20)。
- **`number`(桌號)是現場桌牌上的號碼**,由主辦填寫,可能是 `A01`、`1`、`貴賓01` 任何文字;未填時為空字串。**每一桌的桌號必須唯一。**
- 座標 `x,y` 是桌子中心,單位為主辦場配圖的像素;`rot` 為旋轉角(度)。星芒帳以 7.4 px = 1 公尺繪製。
- `seats`:沙灘桌 4 席,星芒帳每桌 6 席(目前合計 96 桌 480 席)。
- **目前桌號(依主辦 Excel)**:舞台前沙灘桌 `A{排}-{桌}`,即 `A1-1`–`A4-12`(48 桌);星芒帳 `B{帳}-{桌}`,即 `B1-01`–`B7-06`(星芒1–3 雙峰各 8 桌、星芒4–7 單峰各 6 桌,共 48 桌);其他-沙灘桌 `C01`–`C20`(20 桌,位置之後決定,暫不畫在地圖)。共 116 桌 560 席。

## 與報到系統「桌次」的對應

報到系統「名單」分頁的 **桌次** 欄 = 本資料的 **`number`**。對應規則:

1. 桌次完全等於某張桌子的 `number` → 對得上(忽略大小寫與前後空白)。
2. 找不到對應的 `number` → 報到系統應顯示「桌次未對應場配圖」,不要當成錯誤中斷。
3. 同一桌號的人數若超過該桌 `seats`,建議在看板提示。

## 用法(嵌入元件)

```html
<div id="map" style="height:70vh"></div>
<script src="https://cdn.jsdelivr.net/gh/getpointsfun/115YUNdinnerticket@claude/zen-newton-lyf915/seatmap-embed.js"></script>
<script>
SeatMap.load("https://raw.githubusercontent.com/getpointsfun/115YUNdinnerticket/claude/zen-newton-lyf915/seatmap.json")
  .then(function (data) {
    var m = SeatMap.mount(document.getElementById("map"), data, { interactive: true });
    m.highlight("A12");                       // 以桌號亮出(也可傳 id,如 "B1-3")
    m.onTableClick(function (t) { /* t.id, t.number, t.seats, t.area */ });
  });
</script>
```

`SeatMap.mount` 回傳的物件:`highlight(key[, {add, zoom, width}])`、`clearHighlight()`、`table(key)`(用桌號或 id 找桌)、`zoomTo(x,y,w)`、`fit()`、`setNumbers({id: 桌號})`、`onTableClick(fn)`。縮放到約 300% 以上才會在桌子上顯示桌號。

### 若報到系統是 Apps Script 網頁

`HtmlService` 頁面能否直接 `fetch` raw 網址,視部署設定而定。較穩妥的做法是在 `Code.gs` 用 `UrlFetchApp.fetch(rawUrl)` 讀取後用 `CacheService` 快取 5 分鐘,再把 JSON 傳給頁面(需要 `script.external_request` 授權範圍,部署新版本後要重新授權)。元件 `seatmap-embed.js` 若無法外部載入,可把檔案內容整份貼進 `index`/`board` 的 `<script>` 內。

## 桌號更新流程

1. 主辦在 `venue-map.html` 右側「桌號(空格填)」填好(或貼上試算表整欄、自動編號)。
2. 按「複製 seatmap.json」,貼給負責維護的人(或交付 `桌位編號表.xlsx`)。
3. 維護者更新 repo 根目錄的 `seatmap.json` 並推上去。
4. 報到系統下次載入即讀到新桌號。**活動前一週凍結**:固定 commit SHA,避免臨時變動。

## 注意

- 地圖是示意比例(依主辦場配圖),桌子位置是相對位置,不是測量結果。
- 帳篷、桌數可能再調整;調整後 `tents`、`tables` 會一併更新,**桌位 ID 的規則不變**,但帳篷增減會讓 `T{n}-{k}` 的對象改變,更新桌號時請整份重新確認。
