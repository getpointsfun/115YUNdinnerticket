# index.html 修改(桌次統一:第 4、5 項)

只改 `index.html` 一個檔案,共 8 處。Code.gs 不用改(`snapshot_()` 已經會回傳 `tables`)。
每一處都是「找到這段 → 換成那段」,其餘程式不動。

## 1. CSS:在 `.chip.gift { ... }` 那一行後面加一行
```css
  .chip.bad { background:var(--warnbg); color:var(--warn); }
```

## 2. 全域變數:找到
```js
  var L = { items: [], seats: 10 }, selTable = '', selTent = '', SPARE = null, declAck = {}, curGate = false;
```
換成
```js
  var L = { items: [], seats: 10 }, selTable = '', selTent = '', SPARE = null, declAck = {}, curGate = false, TB = [], TBMAP = {};
```

## 3. 本機暫存:`saveLocal` 找到
```js
store.set('spare', JSON.stringify(SPARE)); }
```
換成
```js
store.set('spare', JSON.stringify(SPARE)); store.set('tables', JSON.stringify(TB)); }
```
`restoreLocal` 找到
```js
      SPARE = JSON.parse(store.get('spare') || 'null');
```
換成
```js
      SPARE = JSON.parse(store.get('spare') || 'null');
      setTables(JSON.parse(store.get('tables') || '[]'));
```

## 4. 同步:`mergeSnapshot` 找到
```js
  function mergeSnapshot(arr, layout, spare) {
    if (layout && layout.items) L = layout;
    if (spare !== undefined) SPARE = spare;
```
換成
```js
  function mergeSnapshot(arr, layout, spare, tables) {
    if (layout && layout.items) L = layout;
    if (spare !== undefined) SPARE = spare;
    if (tables) setTables(tables);
```
`pullSnapshot` 裡找到
```js
mergeSnapshot(r.tickets, r.layout, r.spare);
```
換成
```js
mergeSnapshot(r.tickets, r.layout, r.spare, r.tables);
```

## 5. 新增三個函式:放在 `/* ───── 本機搜尋(瞬間完成) ───── */` 這行的正上方
```js
  /* ───── 桌位(場配圖桌號):桌次對照與每桌人數 ───── */
  function tkey(v) { return String(v == null ? '' : v).trim().toUpperCase(); }
  function setTables(a) {
    TB = Array.isArray(a) ? a : []; TBMAP = {};
    TB.forEach(function (t) { TBMAP[t.k] = t; });
  }
  /* 「桌位」分頁沒資料時(TB 空)不做對照,避免全部誤報 */
  function tableOk(v) { return !TB.length || !!TBMAP[tkey(v)]; }
  function tableChip(v) {
    if (!String(v == null ? '' : v).trim()) return '<span class="chip">桌次 未排</span>';
    return tableOk(v) ? '<span class="chip">桌次 ' + esc(v) + '</span>'
      : '<span class="chip bad">桌次 ' + esc(v) + '(桌次未對應場配圖)</span>';
  }
  /* 每桌已安排人數 / 座位數;超過座位數標紅 */
  function dashSeats(d) {
    if (!TB.length) return '';
    var cnt = {}, unk = {};
    d.l.forEach(function (t) {
      if (t.type === '民眾' && !t.inAt && norm(t.code) === norm(t.party)) return;   // 還沒到的民眾持證人不算
      var raw = String(t.table || '').trim(); if (!raw) return;
      var k = tkey(raw);
      if (TBMAP[k]) cnt[k] = (cnt[k] || 0) + 1; else unk[raw] = (unk[raw] || 0) + 1;
    });
    var used = TB.filter(function (t) { return cnt[t.k]; }), over = used.filter(function (t) { return cnt[t.k] > t.seats; });
    var asg = 0, cap = 0; TB.forEach(function (t) { asg += cnt[t.k] || 0; cap += t.seats; });
    var h = '<h4>每桌安排人數 / 座位數</h4><div class="chipsd"><span class="cd">已安排 <b>' + asg + '</b> / 座位 <b>' + cap + '</b></span>' +
      '<span class="cd"' + (over.length ? ' style="color:var(--bad);font-weight:700"' : '') + '>超過座位 <b>' + over.length + '</b> 桌</span></div>';
    over.forEach(function (t) {
      h += '<div class="dr" style="color:var(--bad)"><span>⚠ ' + esc(t.k) + ' <span class="sm">' + esc(t.zone) + '</span></span><b>' + cnt[t.k] + ' / ' + t.seats + '(超過 ' + (cnt[t.k] - t.seats) + ')</b></div>';
    });
    Object.keys(unk).forEach(function (k) {
      h += '<div class="dr" style="color:var(--warn)"><span>⚠ ' + esc(k) + ' <span class="sm">桌次未對應場配圖</span></span><b>' + unk[k] + ' 人</b></div>';
    });
    if (used.length) h += '<details style="margin-top:8px"><summary class="sm">全部有安排的桌(' + used.length + ' 桌)</summary><div class="chipsd" style="margin-top:6px">' +
      used.map(function (t) { return '<span class="cd"' + (cnt[t.k] > t.seats ? ' style="color:var(--bad);font-weight:700"' : '') + '>' + esc(t.k) + ' <b>' + cnt[t.k] + '/' + t.seats + '</b></span>'; }).join('') + '</div></details>';
    return h;
  }
```

## 6. 報到畫面:`showParty` 裡找到
```js
<span class="chip">桌次 ' + esc(p.table || '未排') + '</span>
```
換成
```js
' + tableChip(p.table) + '
```
(前後的引號會自然接起來:`'<div class="chips">' + tableChip(p.table) + '<span class="chip gift">...`)

## 7. 概況:`renderDash` 裡找到
```js
body + dashDesks(s) + dashDiets(s) + dashRecent(d)
```
換成
```js
body + dashDesks(s) + dashSeats(d) + dashDiets(s) + dashRecent(d)
```

## 行為說明
- 桌次不在「桌位」分頁:報到畫面只多一個黃色標籤「桌次未對應場配圖」,**不擋報到、不報錯**。
- 比對忽略大小寫與前後空白(`a1-1` = `A1-1`)。
- 「桌位」分頁讀不到或是空的:不做任何對照(不會全部誤報)。
- 人數以「票券」每張票一人計,與概況其他統計同口徑(回函不出席且沒到、還沒到的民眾持證人不計)。
