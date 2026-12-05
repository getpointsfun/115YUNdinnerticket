/**
 * 活動報到系統(Google 試算表 + Apps Script)
 *
 * 分頁:
 *   名單  — 貴賓/民眾基本資料(代號、姓名、單位、類別、桌次、報到禮)
 *   回函  — Google 表單回覆(代號、是否出席、出席人數、各人葷素)
 *   票券  — 由「回函」自動產生,每人一列(vip001、vip001-1 ...),含報到/領禮狀態與 QR
 *   設定  — 報到網址、工作人員密碼
 *   紀錄  — 每次報到/領禮/撤銷的流水帳
 */

var SHEET = { GUESTS: '名單', PUBLIC: '民眾', RSVP: '回函', TICKETS: '票券', SETTINGS: '設定', LOG: '紀錄', MAIL: '寄信紀錄', LAYOUT: '桌位圖版面', TABLES: '桌位', SEATREC: '排位紀錄' };
var MAX_PARTY = 4; // 本人 + 最多 3 位攜伴
var COLS = 15;
var DECLINED_FLAG = '回函不出席';
var GUEST_FLAG = '現場來賓';
var TICKET_HEADERS = ['票號', '代號', '姓名', '單位', '類別', '葷素', '桌次', '報到禮',
  '報到時間', '報到處', '領禮時間', '領禮處', 'QR網址', 'QR圖', '標記'];

/* ───────────── 試算表選單 ───────────── */

function onOpen() {
  const ui = SpreadsheetApp.getUi();
  ui.createMenu('📋 報到系統')
    .addItem('▶ 產生 / 更新票券', 'menuGenerate')
    .addItem('✉ 只寄民眾電子憑證', 'menuMailPublic')
    .addItem('✉ 補寄電子憑證(貴賓+民眾)', 'menuMailSend')
    .addItem('🔑 查看報到網址與密碼', 'menuInfo')
    .addSeparator()
    .addSubMenu(ui.createMenu('⚙ 進階設定(只做一次)')
      .addItem('建立分頁(第一次使用)', 'setup')
      .addItem('儲存報到網址(部署後)', 'menuSaveUrl')
      .addItem('為名單產生兩種 QR(回函 / 報到)', 'menuFillQr')
      .addItem('檢查回函連線', 'menuCheckRsvp')
      .addSeparator()
      .addItem('開啟「自動寄電子憑證」(貴賓+民眾)', 'menuMailOn')
      .addItem('關閉自動寄信', 'menuMailOff')
      .addItem('寄一封測試信給我自己', 'menuMailTest')
      .addSeparator()
      .addItem('建立 / 更新「桌位」分頁(112 桌場配圖桌號)', 'menuTables')
      .addSeparator()
      .addItem('建立 / 重排桌位圖(圓桌)', 'menuLayout')
      .addItem('建立帳篷版桌位圖(7 頂帳篷、56 張長桌)', 'menuLayoutTents'))
    .addToUi();
}

function menuGenerate() {
  var msg = generateTickets_();
  SpreadsheetApp.getUi().alert(msg);
}

function menuSaveUrl() {
  var url = ScriptApp.getService().getUrl();
  var ui = SpreadsheetApp.getUi();
  if (!url) { ui.alert('還沒有部署網頁應用程式。請先照教學「部署」,再回來按這個選單。'); return; }
  ss_().getSheetByName(SHEET.SETTINGS).getRange('B2').setValue(url);
  ui.alert('已儲存報到網址:\n' + url +
    (/\/exec$/.test(url) ? '' : '\n\n⚠ 網址結尾不是 /exec,請改貼「部署」後給你的網頁應用程式網址到「設定」分頁 B2。'));
}

/** 為「名單」每位貴賓產生:回函連結、回函 QR、報到 QR(報到 QR 不需等回函) */
function menuFillQr() {
  var ui = SpreadsheetApp.getUi();
  var sh = ss_().getSheetByName(SHEET.GUESTS);
  var last = sh.getLastRow();
  if (last < 2) { ui.alert('「名單」分頁還沒有資料。'); return; }
  sh.getRange(1, 8, 1, 5).setValues([['回函連結', '回函QR圖片網址', '報到QR圖片網址(純代號)', '回函QR圖', '報到QR圖']])
    .setFontWeight('bold').setBackground('#e8eaed');
  var codes = sh.getRange(2, 1, last - 1, 1).getValues();
  var S4 = "'" + SHEET.SETTINGS + "'!$B$4";
  var Q = 'https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=';
  var rows = [];
  codes.forEach(function (c, i) {
    var r = i + 2;
    if (String(c[0]).trim() === '') { rows.push(['', '', '', '', '']); return; }
    rows.push([
      '=IF(' + S4 + '="","",SUBSTITUTE(' + S4 + ',"{CODE}",$A' + r + '))',
      '=IF($H' + r + '="","","' + Q + '"&ENCODEURL($H' + r + '))',
      '=IF($A' + r + '="","","' + Q + '"&ENCODEURL(UPPER($A' + r + ')))', // 報到 QR:內容就是代號本身,一律大寫(系統不分大小寫)
      '=IF($I' + r + '="","",IMAGE($I' + r + '))',
      '=IF($J' + r + '="","",IMAGE($J' + r + '))'
    ]);
  });
  sh.getRange(2, 8, rows.length, 5).setValues(rows);
  ui.alert('已為 ' + codes.filter(function (c) { return String(c[0]).trim(); }).length + ' 位貴賓產生 QR。\n' +
    (getSetting_('回函表單預填網址') ? '' : '\n⚠ 「設定」分頁的「回函表單預填網址」還是空的,回函連結/回函 QR 會是空白。'));
}

/** 檢查有沒有連到回函,並顯示讀到的回函概況。只讀取,不會產生任何票券。 */
function menuCheckRsvp() {
  var ui = SpreadsheetApp.getUi();
  var src = getSetting_('回函來源試算表');
  try {
    var guests = readGuests_();
    var rs = readRsvps_(guests);
    var keys = Object.keys(rs.map), yes = 0, people = 0, no = 0;
    keys.forEach(function (k) { var r = rs.map[k]; if (r.n > 0) { yes++; people += r.n; } else no++; });
    var total = 0, pub = 0;
    Object.keys(guests.byCode).forEach(function (k) { if (guests.byCode[k].kind === '民眾') pub++; else total++; });
    ui.alert('✅ 回函連線正常\n' +
      '回函來源:' + (src ? '另一份試算表(設定 B5)' : '本試算表的「回函」分頁') + '\n\n' +
      '名單(貴賓):' + total + ' 位\n' +
      '民眾(已啟用的 QR):' + pub + ' 位\n' +
      '已回函(對得上名單):' + keys.length + ' 位\n' +
      '　出席 ' + yes + ' 位,預計共 ' + people + ' 人\n' +
      '　不克出席 ' + no + ' 位\n' +
      '尚未回函:' + (total - keys.length) + ' 位' +
      (keys.length === 0 && !rs.unmatched.length ? '\n\n(目前回函裡還沒有資料,或還沒有人填寫。)' : '') +
      (rs.unmatched.length ? '\n\n⚠ 回函裡有 ' + rs.unmatched.length + ' 個姓名在名單找不到:\n' + rs.unmatched.slice(0, 20).join('、') : ''));
  } catch (e) {
    ui.alert('❌ 讀不到回函資料\n\n' + (e && e.message ? e.message : e) +
      '\n\n請檢查:\n1.「設定」分頁 B5 的回函試算表網址是否正確\n2. 你的 Google 帳號是否能開啟那份試算表\n3. 那份試算表的表頭是否有「姓名」「攜伴人數」');
  }
}

function menuInfo() {
  var base = getSetting_('報到網址');
  var k = boardKey_();
  SpreadsheetApp.getUi().alert(
    '【報到處(工讀生用)】\n' + base + '\n密碼:' + getSetting_('工作人員密碼') +
    '\n\n【大螢幕歡迎看板】\n' + base + '?page=board&k=' + k +
    '\n\n【貴賓查詢頁 / 電子報到憑證】\n' + base + '?page=me');
}

/* ───────────── 初始化 ───────────── */

function setup() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  PropertiesService.getScriptProperties().setProperty('SSID', ss.getId());
  ensureSheet_(ss, SHEET.GUESTS, ['代號', '姓名', '單位', '類別', '桌次', '報到禮', '備註']);
  ensureSheet_(ss, SHEET.PUBLIC, ['代號', '姓名', '單位', '類別', '桌次', '報到禮', '備註', '狀態', '信箱']);
  ensureSheet_(ss, SHEET.RSVP, ['時間戳記', '代號', '是否出席', '出席人數', '本人葷素', '攜伴1葷素', '攜伴2葷素', '攜伴3葷素']);
  var t = ensureSheet_(ss, SHEET.TICKETS, TICKET_HEADERS);
  t.getRange('I:I').setNumberFormat('MM/dd HH:mm:ss');
  t.getRange('K:K').setNumberFormat('MM/dd HH:mm:ss');
  var s = ensureSheet_(ss, SHEET.SETTINGS, ['項目', '值']);
  if (s.getLastRow() < 3) {
    s.getRange(2, 1, 2, 2).setValues([['報到網址', ''], ['工作人員密碼', String(Math.floor(100000 + Math.random() * 900000))]]);
  }
  ensureSheet_(ss, SHEET.LOG, ['時間', '報到處', '動作', '票號', '結果']);
  ensureSheet_(ss, SHEET.MAIL, ['時間', '代號', '姓名', '信箱', '結果']);
  ['回函表單預填網址', '回函來源試算表', '民眾來源試算表', '民眾報到禮', '寄送電子憑證', '寄件人名稱', '寄件信箱', '信件聯絡資訊', '憑證圖片資料夾', '每桌座位數', '備用代號', '備用貴賓報到禮', '回函自動加入名單', '回函自動建票'].forEach(function (nm) {
    var v = s.getRange(1, 1, s.getLastRow(), 1).getValues().map(function (r) { return String(r[0]).trim(); });
    if (v.indexOf(nm) < 0) s.getRange(s.getLastRow() + 1, 1, 1, 2).setValues([[nm, '']]);
  });
  SpreadsheetApp.getUi().alert('分頁已準備好。請在「設定」分頁查看工作人員密碼(可自行修改)。');
}

function ensureSheet_(ss, name, headers) {
  var sh = ss.getSheetByName(name) || ss.insertSheet(name);
  if (sh.getLastRow() === 0) {
    sh.getRange(1, 1, 1, headers.length).setValues([headers]).setFontWeight('bold').setBackground('#e8eaed');
    sh.setFrozenRows(1);
  }
  return sh;
}

/* ───────────── 共用小工具 ───────────── */

/* 同一次執行內只開一次試算表、只讀一次「設定」(原本每個函式都重開,一次更新要開十幾次,是拖慢的主因) */
var SS_MEMO_ = null, SET_MEMO_ = null;
function ss_() {
  if (SS_MEMO_) return SS_MEMO_;
  var id = PropertiesService.getScriptProperties().getProperty('SSID');
  SS_MEMO_ = id ? SpreadsheetApp.openById(id) : SpreadsheetApp.getActiveSpreadsheet();
  return SS_MEMO_;
}
/** 防公式注入:以 = + - @ 開頭的字串寫進試算表會被當公式執行(可用 IMPORT 系列或 IMAGE 函式把資料送到外部),前面補一個單引號當純文字 */
function safe_(v) { var t = String(v == null ? '' : v); return /^[=+\-@\t\r]/.test(t) ? "'" + t : t; }
function norm_(s) { return String(s == null ? '' : s).trim().toLowerCase(); }

function getSetting_(name) {
  if (SET_MEMO_ === null) {
    var cc = null, hit = null;
    try { cc = CacheService.getScriptCache(); hit = cc.get('setmemo'); } catch (e) {}
    if (hit) { try { SET_MEMO_ = JSON.parse(hit); } catch (e) { SET_MEMO_ = null; } }
    if (SET_MEMO_ === null) {
      var sh = ss_().getSheetByName(SHEET.SETTINGS);
      SET_MEMO_ = (!sh || sh.getLastRow() < 1) ? [] : sh.getRange(1, 1, sh.getLastRow(), 2).getValues();
      try { if (cc) cc.put('setmemo', JSON.stringify(SET_MEMO_), 30); } catch (e) {}   // 設定 30 秒內共用,每次呼叫不必再開試算表
    }
  }
  var v = SET_MEMO_;
  for (var i = 0; i < v.length; i++) if (String(v[i][0]).trim() === name) return String(v[i][1]).trim();
  return '';
}

function withLock_(fn) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try { return fn(); } finally { lock.releaseLock(); }
}

function fmtT_(v, tz) {
  if (v instanceof Date) return Utilities.formatDate(v, tz, 'HH:mm:ss');
  return v == null ? '' : String(v);
}

function extractCode_(q) {
  q = String(q == null ? '' : q).trim();
  var m = q.match(/[?&]t=([^&\s#]+)/);
  if (m) { try { return decodeURIComponent(m[1]); } catch (e) { return m[1]; } }
  return q;
}

/* ───────────── 由回函產生票券 ───────────── */

var NAME_VARIANTS = { '鍾': '鐘', '臺': '台', '啓': '啟', '勲': '勳', '裏': '裡', '峯': '峰', '爲': '為', '衞': '衛', '羣': '群', '舘': '館', '塩': '鹽', '堃': '坤', '甯': '寧', '玗': '于' };
/** 姓名比對用:全形/半形、空白、大小寫、常見異體字(鍾=鐘、臺=台、啓=啟…)都視為相同 */
function nameKey_(s) {
  var t = String(s == null ? '' : s).normalize('NFKC').replace(/[\s　]/g, '').toLowerCase();
  return t.replace(/[鍾臺啓勲裏峯爲衞羣舘塩堃甯玗]/g, function (c) { return NAME_VARIANTS[c]; });
}

function readGuests_() {
  var out = { byCode: {}, byName: {} };
  var sh = ss_().getSheetByName(SHEET.GUESTS);
  if (sh && sh.getLastRow() >= 2) {
    sh.getRange(2, 1, sh.getLastRow() - 1, 5).getValues().forEach(function (r) {
      var c = String(r[0]).trim();
      if (!c) return;
      var g = { code: c, name: String(r[1]).trim(), org: String(r[2]).trim(), type: String(r[3]).trim(), table: String(r[4]).trim(), kind: '貴賓' };
      out.byCode[norm_(c)] = g;
      var nk = nameKey_(g.name);
      if (nk) (out.byName[nk] = out.byName[nk] || []).push(g);   // 只有「名單」的人,才會拿來比對回函姓名
    });
  }
  // 民眾:每列一個預先產生的 QR。民眾不需回函,一個 QR 一位持證人,可再帶 1 位同行者(MAX_PUBLIC_COMPANIONS)。
  // 規則:名冊裡有代號(有 QR)就啟用,出示 QR 就放行,姓名可以空白。
  publicRows_().forEach(function (r) {
    if (!r.code || out.byCode[norm_(r.code)]) return;
    out.byCode[norm_(r.code)] = { code: r.code, name: r.name, org: r.org, type: r.type || '民眾', table: r.table, kind: '民眾', gift: r.gift || pubGiftByKind_(r.status + ' ' + r.note), diet: r.diet, email: r.email, ext: r.ext };
  });
  return out;
}

/** 民眾資料來源:「設定」的「民眾來源試算表」(網址或代號)裡的「民眾」分頁;沒填就用本試算表的「民眾」分頁 */
function publicSource_() {
  var src = String(getSetting_('民眾來源試算表') || '').trim();
  if (!src) return { sh: ss_().getSheetByName(SHEET.PUBLIC), ext: false };
  var m = src.match(/\/d\/([a-zA-Z0-9_-]+)/), book;
  try { book = SpreadsheetApp.openById(m ? m[1] : src); }
  catch (e) { throw new Error('讀不到「民眾來源試算表」:請確認「設定」的網址正確,而且目前登入的 Google 帳號能開啟那份試算表。(' + (e && e.message || e) + ')'); }
  return { sh: book.getSheetByName(SHEET.PUBLIC) || book.getSheets()[0], ext: true };
}

/** 讀民眾名冊。依表頭找欄位(代號、姓名、單位、類別、桌次、報到禮、備註、Email/信箱),欄位順序不同也沒關係 */
function publicRows_() {
  var src = publicSource_(), sh = src.sh, out = [];
  if (!sh || sh.getLastRow() < 2) return out;
  var nc = Math.max(sh.getLastColumn ? sh.getLastColumn() : 9, 9);
  var head = sh.getRange(1, 1, 1, nc).getValues()[0].map(function (h) { return String(h).trim().toLowerCase(); });
  var col = function (names) { for (var i = 0; i < names.length; i++) { var k = head.indexOf(names[i]); if (k >= 0) return k; } return -1; };
  var cCode = col(['代號', '票號']), cName = col(['姓名']), cOrg = col(['單位']), cType = col(['類別']), cTable = col(['桌次']),
      cGift = col(['報到禮']), cDiet = col(['葷素']), cNote = col(['備註', '備注']), cStat = col(['狀況']), cMail = col(['email', 'e-mail', '信箱', '電子郵件']);
  if (cCode < 0) cCode = 0;
  var at = function (r, c) { return c >= 0 && c < r.length ? String(r[c]).trim() : ''; };
  sh.getRange(2, 1, sh.getLastRow() - 1, nc).getValues().forEach(function (r) {
    out.push({ code: at(r, cCode), name: at(r, cName), org: at(r, cOrg), type: at(r, cType), table: at(r, cTable), gift: at(r, cGift), diet: at(r, cDiet), note: at(r, cNote), status: at(r, cStat), email: at(r, cMail), ext: src.ext });
  });
  return out;
}
/** 民眾的報到禮:該列「報到禮」欄 > 設定「民眾報到禮」 > A禮 */
/** 民眾沒填「報到禮」欄時,依「狀況/備注」決定:集滿2點以上、後援會 = B禮(無行李箱);其餘(集滿6點、合作商家)= 設定的民眾報到禮,預設 A禮(行李箱) */
function pubGiftByKind_(s) {
  var k = pubKind_(s);
  return (k === 'two' || k === 'fan') ? 'B禮' : '';
}
function pubGift_(g) { return (g && g.gift) || getSetting_('民眾報到禮') || 'A禮'; }

/** 回函資料來源:預設是本試算表的「回函」分頁;若「設定」填了「回函來源試算表」,則直接讀那份(表單回覆)的第一個分頁 */
function rsvpSheet_() {
  var src = getSetting_('回函來源試算表');
  if (!src) return ss_().getSheetByName(SHEET.RSVP);
  var m = src.match(/\/d\/([a-zA-Z0-9_-]+)/);
  return SpreadsheetApp.openById(m ? m[1] : src).getSheets()[0];
}

/**
 * 讀回函。支援兩種表單:
 *  (A) 有「代號」欄:用代號對應名單
 *  (B) 沒有代號:用「姓名」(必要時加「服務單位」)對應名單
 * 人數欄:「攜伴人數」(不含本人,會自動 +1) 或「出席人數」(含本人)
 * 葷素欄:「本人…」「攜伴1…」「攜伴2…」「攜伴3…」(有幾個讀幾個)
 */
function readRsvps_(guests) {
  var sh = rsvpSheet_();
  var out = { map: {}, unmatched: [], unmatchedInfo: [], mismatch: [] };
  if (!sh || sh.getLastRow() < 2) return out;
  var vals = sh.getDataRange().getValues();
  var head = vals[0].map(String);
  var col = function (pred) { for (var i = 0; i < head.length; i++) if (pred(head[i])) return i; return -1; };
  var has = function (k) { return function (h) { return h.indexOf(k) >= 0; }; };
  var cCode = col(has('代號')), cName = col(has('姓名')), cOrg = col(has('單位')), cAtt = col(has('是否出席')), cTitle = col(has('職稱'));
  var cComp = col(function (h) { return h.indexOf('攜伴') >= 0 && h.indexOf('人數') >= 0; });
  var cTotal = col(function (h) { return h.indexOf('人數') >= 0 && h.indexOf('攜伴') < 0; });
  var cMails = [];   // 可能有多個信箱欄(表單內建「電子郵件地址」、自訂「聯絡信箱」):每筆取第一個有效的
  head.forEach(function (h, i) { if (h.indexOf('電子郵件') >= 0 || h.indexOf('信箱') >= 0 || /e-?mail/i.test(h)) cMails.push(i); });
  var pickMail = function (row) {
    var first = '';
    for (var k = 0; k < cMails.length; k++) {
      var v = String(row[cMails[k]]).trim();
      if (v && !first) first = v;
      if (validEmail_(v)) return v;
    }
    return first;
  };
  var cNote = col(function (h) { return h === '備註' || h.indexOf('過敏') >= 0 || h.indexOf('禁忌') >= 0; });
  // 表單改過題目時,回函表會留下舊欄位(整欄空白)。每個位置收集「所有」符合的欄,每筆取第一個有填的。
  var allCols = function (k) { var a = []; head.forEach(function (h, i) { if (h.indexOf(k) >= 0) a.push(i); }); return a; };
  var cDiet = [allCols('本人'), allCols('攜伴1'), allCols('攜伴2'), allCols('攜伴3')];
  var dietOf = function (row, cols) {
    for (var q = 0; q < cols.length; q++) { var v = String(row[cols[q]]).trim(); if (v && v !== '無') return v; }
    return '';
  };
  if ((cCode < 0 && cName < 0) || (cComp < 0 && cTotal < 0)) {
    throw new Error('回函的表頭需要有「姓名」(或「代號」),以及「攜伴人數」(或「出席人數」)。目前表頭:' + head.join('、'));
  }
  var DECLINE = /(否|不出席|不克|無法|婉拒|不參加)/;
  for (var i = 1; i < vals.length; i++) {
    var row = vals[i], g = null, label = '';
    var declined = cAtt >= 0 && DECLINE.test(String(row[cAtt]));
    if (cCode >= 0 && String(row[cCode]).trim()) {
      label = String(row[cCode]).trim();
      g = guests.byCode[norm_(label)] || null;
    }
    if (!g && cName >= 0 && String(row[cName]).trim()) {
      label = String(row[cName]).trim();
      var cands = guests.byName[nameKey_(label)] || [];
      if (cands.length > 1 && cOrg >= 0) {
        var org = nameKey_(row[cOrg]);
        var narrowed = cands.filter(function (c) {
          var o = nameKey_(c.org);
          return org && o && (o.indexOf(org) >= 0 || org.indexOf(o) >= 0);
        });
        if (narrowed.length) cands = narrowed;
      }
      if (cands.length === 1) g = cands[0];
      else if (cands.length > 1) { out.unmatched.push(label + '(名單有多位同名,請手動處理)'); continue; }
    }
    if (!g) {
      if (label && !declined) {
        out.unmatched.push(label);
        out.unmatchedInfo.push({ name: cName >= 0 ? String(row[cName]).trim() : label, org: cOrg >= 0 ? String(row[cOrg]).trim() : '', title: cTitle >= 0 ? String(row[cTitle]).trim() : '' });
      }
      continue;
    }
    var n;
    if (cComp >= 0) { var m = String(row[cComp]).match(/\d+/); n = 1 + (m ? parseInt(m[0], 10) : 0); }
    else { var t = String(row[cTotal]).match(/\d+/); n = t ? parseInt(t[0], 10) : 1; }
    if (declined) n = 0;
    n = Math.max(0, Math.min(n, MAX_PARTY));
    out.map[norm_(g.code)] = { // 同一人回函多次,以最後一筆為準
      code: g.code, n: n, name: g.name,
      note: cNote >= 0 && !/^(無|沒有|没有|none|n\/a|-)?$/i.test(String(row[cNote]).trim()) ? String(row[cNote]).trim().replace(/\s+/g, ' ').slice(0, 40) : '',
      email: pickMail(row),
      diets: cDiet.map(function (cols) { return dietOf(row, cols); })   // 方格題選「無」= 沒有這位
    };
    if (n > 0 && cDiet[1].length) {   // 攜伴人數 與 方格題填的攜伴數對不上 → 提醒人工確認
      var filled = out.map[norm_(g.code)].diets.slice(1).filter(function (d) { return d; }).length;
      if (filled !== n - 1) out.mismatch.push(g.name + ':攜伴人數填 ' + (n - 1) + ' 位,但飲食習慣只選了 ' + filled + ' 位攜伴');
    }
  }
  return out;
}

var companionGiftCache_ = null;
/** 同行者的報到禮:讀「設定」分頁的「攜伴報到禮」,沒填就是 B禮 */
function companionGift_() {
  if (companionGiftCache_ === null) companionGiftCache_ = getSetting_('攜伴報到禮') || 'B禮';
  return companionGiftCache_;
}

var MAX_PUBLIC_COMPANIONS = 1;   // 民眾每個 QR 最多帶 1 位同行者(領 B禮);貴賓不受此限

function ticketRow_(code, party, idx, r, diet, flag, g) {
  var G = "'" + SHEET.GUESTS + "'!$A:$G", P = "'" + SHEET.PUBLIC + "'!$A:$G";
  var look = function (c, suffix) {   // 先找「名單」,找不到再找「民眾」
    return 'IFERROR(VLOOKUP($B' + r + ',' + G + ',' + c + ',FALSE)&"' + suffix + '",IFERROR(VLOOKUP($B' + r + ',' + P + ',' + c + ',FALSE)&"' + suffix + '",""))';
  };
  var lk = function (c) { return '=' + look(c, ''); };
  var name = idx === 0 ? lk(2) : '=' + look(2, ' 的攜伴' + idx);
  var qrUrl = '=IF($A' + r + '="","","https://api.qrserver.com/v1/create-qr-code/?size=300x300&data="&ENCODEURL(UPPER($A' + r + ')))';
  var qrImg = '=IF($M' + r + '="","",IMAGE($M' + r + '))';
  if (g && g.ext) return [code, party, idx === 0 ? g.name : (g.name ? g.name + ' 的攜伴' + idx : ''), g.org, g.type || '民眾', diet, g.table, idx === 0 ? pubGift_(g) : companionGift_(), '', '', '', '', qrUrl, qrImg, flag || ''];   // 另一份試算表的民眾:資料直接寫進票券(跨試算表無法用 VLOOKUP);持證人 A禮、同行者 B禮
  return [code, party, name, lk(3), lk(4), diet, lk(5), idx === 0 ? lk(6) : companionGift_(), '', '', '', '', qrUrl, qrImg, flag || ''];
}

/**
 * 「只要在回函裡就可以出席」:回函填出席、但名單找不到的人,自動加進「名單」(備用代號 VIP232… 依序),之後照一般貴賓產生票券與憑證。
 * 「設定」:回函自動加入名單=否 可關閉;回函自動加入上限(預設 30)防止亂填。回傳新增清單 [{code,name,org}]。
 */
function autoAddFromRsvp_(rs, guests) {
  var out = { added: [], skipped: [] };
  if (getSetting_('回函自動加入名單') === '否' || !rs.unmatchedInfo || !rs.unmatchedInfo.length) return out;
  var cap = parseInt(getSetting_('回函自動加入上限'), 10) || 30, sh = ss_().getSheetByName(SHEET.GUESTS);
  var used = {}; Object.keys(guests.byCode).forEach(function (k) { used[k] = true; });
  var tk = ss_().getSheetByName(SHEET.TICKETS);
  if (tk && tk.getLastRow() > 1) tk.getRange(2, 1, tk.getLastRow() - 1, 1).getValues().forEach(function (r) { if (r[0] !== '') used[norm_(r[0])] = true; });
  var sp = spareRange_() || { prefix: 'VIP', from: 232, to: 250, width: 3 }, n = sp.from, seen = {}, rows = [];
  var gift = getSetting_('備用貴賓報到禮') || 'A禮';
  rs.unmatchedInfo.forEach(function (u) {
    var key = nameKey_(u.name); if (!key || seen[key]) return; seen[key] = true;
    if (out.added.length >= cap) { out.skipped.push(u.name); return; }
    var code; do { code = spareCode_(sp, n++); } while (used[norm_(code)]);
    used[norm_(code)] = true;
    var org = [u.org, u.title].filter(function (x) { return x; }).join('・');
    rows.push([code, u.name, org, '來賓', '', gift, '回函自動加入(名單原本沒有)']);
    out.added.push({ code: code, name: u.name, org: org, beyond: n - 1 > sp.to });
  });
  if (rows.length) { sh.getRange(sh.getLastRow() + 1, 1, rows.length, 7).setValues(rows); SpreadsheetApp.flush(); }
  return out;
}

function generateTickets_() {
  return withLock_(function () {
    var ss = ss_();
    var guests = readGuests_();
    var rs = readRsvps_(guests);
    var auto = autoAddFromRsvp_(rs, guests);
    if (auto.added.length) { guests = readGuests_(); rs = readRsvps_(guests); }
    var rsvps = rs.map;
    var sh = ss.getSheetByName(SHEET.TICKETS);
    var existing = {};
    var last = Math.max(sh.getLastRow(), 1);
    if (last > 1) sh.getRange(2, 1, last - 1, 1).getValues().forEach(function (r, i) {
      if (r[0] !== '') existing[norm_(r[0])] = i + 2;
    });
    var rows = [], added = 0, updated = 0, warns = [], declined = 0;
    Object.keys(rsvps).forEach(function (k) {
      var r = rsvps[k];
      var party = r.code;
      for (var i = 0; i < r.n; i++) {
        var code = i === 0 ? party : party + '-' + i;
        var diet = r.diets[i] || '';
        if (i === 0 && r.note) diet = (diet ? diet + ' ' : '') + '(備註:' + r.note + ')';   // 過敏原/禁忌等備註掛在本人的葷素後面,報到畫面看得到
        var row = existing[norm_(code)];
        if (row) {
          if (diet) sh.getRange(row, 6).setValue(diet);
          if (i === 0 && row > 0 && String(sh.getRange(row, 15).getValue()) === DECLINED_FLAG) sh.getRange(row, 15).setValue('');   // 改回出席:拿掉「不出席」標記
          updated++;
        } else {
          rows.push(ticketRow_(code, party, i, last + 1 + rows.length, diet));
          existing[norm_(code)] = -1;
          added++;
        }
      }
      // 回函「不出席」:仍建立(或標記)一張本人票,現場掃到會提醒確認,不把人擋在門外
      if (r.n === 0) {
        var prow = existing[norm_(party)];
        if (!prow) { rows.push(ticketRow_(party, party, 0, last + 1 + rows.length, '', DECLINED_FLAG)); existing[norm_(party)] = -1; added++; declined++; }
        else if (prow > 0 && !String(sh.getRange(prow, 9).getValue()) && !String(sh.getRange(prow, 15).getValue())) { sh.getRange(prow, 15).setValue(DECLINED_FLAG); declined++; }
        else declined++;
      }
      // 人數減少時提醒,不自動刪除
      var p = norm_(party);
      Object.keys(existing).forEach(function (ek) {
        var idx = ek === p ? 0 : (ek.indexOf(p + '-') === 0 ? parseInt(ek.slice(p.length + 1), 10) : -1);
        if (idx >= Math.max(r.n, 1) && existing[ek] > 0) warns.push('票 ' + ek + ' 超出回函人數(' + r.n + '人),請確認是否要手動刪除該列');
      });
    });
    // 名單上還沒回函的貴賓:先建立本人一張票,手持報到 QR 到場也能報到
    var noRsvp = 0, pubAdded = 0;
    Object.keys(guests.byCode).forEach(function (k) {
      if (rsvps[k] || existing[k]) return;
      var g = guests.byCode[k], gc = g.code;
      rows.push(ticketRow_(gc, gc, 0, last + 1 + rows.length, '', '', g));
      existing[k] = -1; added++;
      if (g.kind === '民眾') pubAdded++; else noRsvp++;
    });
    var pubSync = 0;   // 來源試算表的民眾姓名/類別/桌次後來有改:同步到既有票券
    if (last > 1 && Object.keys(guests.byCode).some(function (k) { return guests.byCode[k].ext; })) {
      sh.getRange(2, 1, last - 1, 8).getValues().forEach(function (v, i) {
        var g = guests.byCode[norm_(v[0])];
        if (!g || !g.ext || norm_(v[1]) !== norm_(v[0])) return;
        var gf = pubGift_(g);   // 報到禮跟著「狀況」走(集滿2點以上、後援會 = B禮 無行李箱)
        if (String(v[7]) !== gf) { sh.getRange(i + 2, 8).setValue(gf); pubSync++; }
        if (String(v[2]) !== g.name || String(v[3]) !== g.org || String(v[4]) !== (g.type || '民眾')) { sh.getRange(i + 2, 3, 1, 3).setValues([[g.name, g.org, g.type || '民眾']]); pubSync++; }
        if (String(v[6]) !== g.table) { sh.getRange(i + 2, 7).setValue(g.table); pubSync++; }
      });
    }
    if (rows.length) sh.getRange(last + 1, 1, rows.length, COLS).setValues(rows);
    SpreadsheetApp.flush();
    rs.unmatched.slice().reverse().forEach(function (nm) {
      warns.unshift('回函中的「' + nm + '」在名單找不到對應的人,請確認姓名是否一致(需手動處理,否則不會產生票券)');
    });
    // 攜伴人數與飲食表對不上:一律以現場實際帶幾位為準(現場按「臨時多一位同行者」),不再提醒
    if (noRsvp) warns.push('有 ' + noRsvp + ' 位貴賓尚未回函,已先各建立「本人」一張票(葷素顯示未填)');
    return '新增票券 ' + added + ' 張,既有票券 ' + updated + ' 張(已更新葷素)。' +
      (auto.added.length ? '\n\n🆕 回函有填、但名單原本沒有,已自動加進「名單」並建立票券(共 ' + auto.added.length + ' 位):\n' + auto.added.map(function (a) { return '・' + a.code + ' ' + a.name + (a.org ? '(' + a.org + ')' : '') + (a.beyond ? ' ⚠ 超出備用代號範圍,沒有現成的憑證卡' : ''); }).join('\n') : '') +
      (auto.skipped.length ? '\n⚠ 超過自動加入上限,以下未加入:' + auto.skipped.join('、') : '') +
      (declined ? '\n其中 ' + declined + ' 位回函「不出席」:仍有票券並已標記,現場掃到會先提醒確認,不算進預計人數。' : '') +
      (pubAdded ? '\n其中民眾 ' + pubAdded + ' 位(民眾名冊裡的 QR,出示就能報到)。' : '') +
      (pubSync ? '\n民眾資料有更新,已同步 ' + pubSync + ' 格。' : '') +
      (warns.length ? '\n\n⚠ 注意(共 ' + warns.length + ' 項):\n' + warns.slice(0, 20).join('\n') : '');
  });
}

/* ───────────── 網頁 ───────────── */
/*
 * 速度設計:報到網頁一次載入整份名單(snapshot),掃描/搜尋都在手機本機完成;
 * 報到、領禮、撤銷在手機上先生效,再排隊送到這裡寫入試算表。
 * 這裡的工作:提供快照、依序寫入(加鎖)、擋掉重複與重送。
 */

/**
 * 同一個網址,依 ?page= 顯示不同畫面:
 *   (無)          報到處(工讀生用,要密碼)
 *   ?page=board   大螢幕歡迎看板(要看板金鑰 &k=…)
 *   ?page=me      貴賓查詢頁 / 電子報到憑證(輸入代號與姓名)
 */
function doGet(e) {
  var page = (e && e.parameter && e.parameter.page) || '';
  var file = page === 'board' ? 'board' : (page === 'me' ? 'guest' : (page === 'seat' ? 'seat' : (page === 'seatm' ? 'seatm' : 'index')));
  var title = { board: '貴賓報到看板', guest: '貴賓報到憑證', seat: '座位排位', seatm: '座位排位(手機)', index: '活動報到系統' }[file];
  var out;
  try { out = HtmlService.createHtmlOutputFromFile(file); }          // 檔名 board / guest / index
  catch (err) { out = HtmlService.createHtmlOutputFromFile(file.charAt(0).toUpperCase() + file.slice(1)); }  // 容許首字大寫 Board / Guest
  return out.setTitle(title)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/** 網頁唯一入口:所有操作都要帶工作人員密碼 */
/* ───────────── 快照快取(多台同時輪詢時,10 秒內共用同一份,不必每台各讀一次試算表) ─────────────
 * 報到/撤銷/加人/排位一寫入就清掉快取;試算表被人工直接修改最多 10 秒後也會更新。
 * 前端帶上次的 ver:內容沒變就只回 {same:true}(幾十 bytes),不再傳整份名單。 */
function snapInvalidate_() { try { CacheService.getScriptCache().remove('snapok'); } catch (e) {} }
function snapshotCached_(arg) {
  var cache = null, i;
  try { cache = CacheService.getScriptCache(); } catch (e) {}
  if (cache) {
    try {
      var meta = cache.get('snapok');
      if (meta) {
        var m = JSON.parse(meta);
        if (arg && arg.ver && arg.ver === m.ver) return { ok: true, same: true, ver: m.ver };
        var keys = []; for (i = 0; i < m.n; i++) keys.push('snapd' + i);
        var got = cache.getAll(keys), s = '';
        for (i = 0; i < m.n; i++) { if (got['snapd' + i] == null) { s = ''; break; } s += got['snapd' + i]; }
        if (s) { var o = JSON.parse(s); o.ver = m.ver; o.at = new Date().getTime(); return o; }
      }
    } catch (e) {}
  }
  var snap = snapshot_();
  try {
    var at = snap.at; delete snap.at;
    var str = JSON.stringify(snap);
    var ver = Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, str, Utilities.Charset.UTF_8).map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join('');
    snap.at = at; snap.ver = ver;
    if (cache) {
      var put = {}, n = 0, SZ = 20000;
      for (i = 0; i < str.length; i += SZ) { put['snapd' + n] = str.substr(i, SZ); n++; }
      cache.putAll(put, 10);
      cache.put('snapok', JSON.stringify({ ver: ver, n: n }), 10);
    }
    if (arg && arg.ver && arg.ver === ver) return { ok: true, same: true, ver: ver };
  } catch (e) {}
  return snap;
}

function api(pin, action, arg) {
  var expected = getSetting_('工作人員密碼');
  if (!expected) return { ok: false, auth: false, error: '尚未設定工作人員密碼(見「設定」分頁)' };
  if (String(pin == null ? '' : pin).trim() !== expected) return { ok: false, auth: false, error: '密碼錯誤' };
  arg = arg || {};
  switch (action) {
    case 'ping': return { ok: true };
    case 'snapshot': return snapshotCached_(arg);
    case 'roster': return roster_();
    case 'process': { var r_ = withLock_(function () { return process_(arg); }); snapInvalidate_(); return r_; }
    case 'undo': { var r_ = withLock_(function () { return undo_(arg); }); snapInvalidate_(); return r_; }
    case 'addMember': { var r_ = withLock_(function () { return addMember_(arg); }); snapInvalidate_(); return r_; }
    case 'addGuest': { var r_ = withLock_(function () { return addGuest_(arg); }); snapInvalidate_(); return r_; }
    case 'setDiet': { var r_ = withLock_(function () { return setDiet_(arg); }); snapInvalidate_(); return r_; }
    default: return { ok: false, error: '未知操作' };
  }
}

/* ───────────── 公開頁面(不使用工作人員密碼,只回傳必要欄位) ───────────── */

function boardKey_() {
  var k = getSetting_('大螢幕看板金鑰');
  if (k) return k;
  k = '';
  var chars = 'abcdefghjkmnpqrstuvwxyz23456789';
  for (var i = 0; i < 10; i++) k += chars.charAt(Math.floor(Math.random() * chars.length));
  var sh = ss_().getSheetByName(SHEET.SETTINGS);
  sh.getRange(sh.getLastRow() + 1, 1, 1, 2).setValues([['大螢幕看板金鑰', k]]);
  SET_MEMO_ = null; try { CacheService.getScriptCache().remove('setmemo'); } catch (e) {}
  return k;
}

/** 大螢幕看板:要帶看板金鑰。只回傳:人數統計、最近報到的幾組(姓名、單位、桌次、人數) */
function boardData(key) {
  var expected = getSetting_('大螢幕看板金鑰');
  if (!expected || String(key == null ? '' : key) !== expected) return { ok: false, error: '看板金鑰不正確,請用「報到系統」選單⑤ 取得的看板網址。' };
  var list = readTickets_().list;
  var showNames = getSetting_('看板顯示姓名') !== '否';
  var primary = {}, parties = {}, inCount = 0, giftCount = 0;
  list.forEach(function (t) {
    var k = norm_(t.party);
    if (suffix_(t) === 0) primary[k] = t;
    if (t.inAt) {
      inCount++;
      var p = parties[k] = parties[k] || { key: k, party: t.party, n: 0, at: '' };
      p.n++;
      if (t.inAt > p.at) p.at = t.inAt;
    }
    if (t.giftAt) giftCount++;
  });
  var recent = Object.keys(parties).map(function (k) { return parties[k]; })
    .sort(function (a, b) { return a.at < b.at ? 1 : a.at > b.at ? -1 : 0; })
    .slice(0, 12)
    .map(function (p) {
      var h = primary[p.key] || {};
      return {
        id: p.party + '@' + p.at,
        name: showNames ? (h.name || p.party) : '貴賓',
        org: showNames ? (h.org || '') : '',
        table: h.table || '', n: p.n, at: p.at
      };
    });
  var expected = list.filter(function (t) { return t.inAt || (t.flag !== DECLINED_FLAG && !(t.type === '民眾' && norm_(t.code) === norm_(t.party))); }).length;   // 預計人數:不含不出席、不含還沒到的民眾持證人(QR 發出去但不一定來);民眾同行者新增後就計入
  return { ok: true, total: expected, in: inCount, gift: giftCount, recent: recent,
    now: Utilities.formatDate(new Date(), ss_().getSpreadsheetTimeZone(), 'HH:mm:ss') };
}

/**
 * 貴賓查詢頁 / 電子報到憑證。必須同時輸入「代號」與「姓名」且相符,才回傳該組資料;
 * 只回傳這一組(本人與同行者)的姓名、桌次、報到狀態。錯誤時不透露是代號還是姓名錯。
 */
function guestLookup(code, name) {
  var key = norm_(extractCode_(code)), nk = nameKey_(name);
  if (!key || !nk) return { ok: false, error: '請輸入代號與姓名' };
  var list = readTickets_().list;
  var me = list.filter(function (t) { return norm_(t.code) === key && suffix_(t) === 0; })[0];
  if (!me || nameKey_(me.name) !== nk) {
    Utilities.sleep(600); // 稍微拖慢,避免被人一個個猜代號
    return { ok: false, error: '查無資料,請確認「代號」與「姓名」是否與邀請卡相同。' };
  }
  var members = list.filter(function (t) { return norm_(t.party) === norm_(me.party); })
    .sort(function (a, b) { return suffix_(a) - suffix_(b); })
    .map(function (t) { return { code: t.code, name: t.name, diet: t.diet, gift: t.gift, inAt: t.inAt, giftAt: t.giftAt }; });
  return { ok: true, party: { code: me.party, name: me.name, org: me.org, table: me.table, gift: me.gift, members: members } };
}

function readTickets_() {
  var ss = ss_();
  var sh = ss.getSheetByName(SHEET.TICKETS);
  var tz = ss.getSpreadsheetTimeZone();
  var n = Math.max(sh.getLastRow() - 1, 0);
  var vals = n ? sh.getRange(2, 1, n, 15).getValues() : [];
  var list = [];
  vals.forEach(function (r, i) {
    if (String(r[0]).trim() === '') return;
    list.push({
      row: i + 2, code: String(r[0]).trim(), party: String(r[1]).trim(),
      name: String(r[2]), org: String(r[3]), type: String(r[4]), diet: String(r[5]),
      table: String(r[6]), gift: String(r[7]),
      inAt: fmtT_(r[8], tz), inDesk: String(r[9]), giftAt: fmtT_(r[10], tz), giftDesk: String(r[11]),
      flag: String(r[14] || '')
    });
  });
  return { sh: sh, list: list };
}

/* ───────────── 排位紀錄 → 票券(自動) ─────────────
 * 排位頁(座位排位)把「桌號/桌位ID/席次/姓名/單位」寫進「排位紀錄」分頁,每席固定一列。
 * 這裡每次更新快照時檢查:有姓名、但還沒有票券的席位,就自動建一張票券(代號 S001、S002…,寫回「排位紀錄」F 欄)。
 * 之後改姓名/單位/桌號會同步到票券;姓名被清空且尚未報到 → 標記「回函不出席」(現場掃到會提醒),重新填入就取消標記。
 * 已報到的人若席位被改成別人,會替新的人另建一張票,不改動已報到那張的姓名。 */
function seatRecState_(vals, byCode) {
  var todo = false;
  vals.forEach(function (r) {
    var name = String(r[3]).trim(), org = String(r[4]).trim(), table = String(r[0]).trim(), code = String(r[5]).trim();
    var t = code ? byCode[norm_(code)] : null;
    if (!t) { if (name) todo = true; return; }
    if (name) {
      if (String(t.name).trim() !== name || String(t.org).trim() !== org || String(t.table).trim() !== table || t.flag === DECLINED_FLAG) todo = true;
    } else if (!t.inAt && t.flag !== DECLINED_FLAG) todo = true;
  });
  return todo;
}
function syncSeatRecords_() {
  var ss = ss_(), rec = ss.getSheetByName(SHEET.SEATREC);
  if (!rec || rec.getLastRow() < 2) return 0;
  var n = rec.getLastRow() - 1;
  var peek = rec.getRange(2, 1, n, 6).getValues();
  var d0 = readTickets_(), by0 = {};
  d0.list.forEach(function (t) { by0[norm_(t.code)] = t; });
  if (!seatRecState_(peek, by0)) return 0;
  return withLock_(function () {
    var vals = rec.getRange(2, 1, n, 6).getValues();
    var d = readTickets_(), byCode = {}, used = {};
    d.list.forEach(function (t) { byCode[norm_(t.code)] = t; used[norm_(t.code)] = true; });
    var gs = readGuests_(); Object.keys(gs.byCode).forEach(function (k) { used[k] = true; });
    var seq = 1, nextCode = function () { var c; do { c = 'S' + (seq < 10 ? '00' : seq < 100 ? '0' : '') + seq; seq++; } while (used[norm_(c)]); used[norm_(c)] = true; return c; };
    var gift = getSetting_('備用貴賓報到禮') || 'A禮', last = Math.max(d.sh.getLastRow(), 1), rows = [], changed = 0;
    var codes = vals.map(function (r) { return [String(r[5]).trim()]; });
    vals.forEach(function (r, i) {
      var name = String(r[3]).trim(), org = String(r[4]).trim(), table = String(r[0]).trim(), code = codes[i][0];
      var t = code ? byCode[norm_(code)] : null;
      if (t && name && t.inAt && String(t.name).trim() !== name) { t = null; code = ''; }   // 已報到的席位換了人:另建新票
      if (!t) {
        if (!name) { codes[i][0] = code; return; }
        code = nextCode(); codes[i][0] = code;
        rows.push(ticketRow_(code, code, 0, last + 1 + rows.length, '', '', { ext: true, name: safe_(name), org: safe_(org), type: '來賓', table: safe_(table), gift: gift }));
        changed++; return;
      }
      if (name) {
        if (String(t.name).trim() !== name || String(t.org).trim() !== org) { d.sh.getRange(t.row, 3, 1, 2).setValues([[safe_(name), safe_(org)]]); changed++; }
        if (String(t.table).trim() !== table) { d.sh.getRange(t.row, 7).setNumberFormat('@').setValue(table); changed++; }
        if (t.flag === DECLINED_FLAG) { d.sh.getRange(t.row, 15).setValue(''); changed++; }
      } else if (!t.inAt && t.flag !== DECLINED_FLAG) { d.sh.getRange(t.row, 15).setValue(DECLINED_FLAG); changed++; }
    });
    if (rows.length) {
      d.sh.getRange(last + 1, 7, rows.length, 1).setNumberFormat('@');
      d.sh.getRange(last + 1, 1, rows.length, COLS).setValues(rows);
    }
    rec.getRange(1, 6).setValue('代號');
    rec.getRange(2, 6, n, 1).setNumberFormat('@').setValues(codes);
    SpreadsheetApp.flush();
    return changed;
  });
}

function snapshot_() {
  try { syncSeatRecords_(); } catch (e) {}
  var list = readTickets_().list.map(function (t) { delete t.row; return t; });
  var layout = { items: [], seats: 10 };
  try { layout = readLayout_(); } catch (e) {}
  var tables = [];
  try { tables = readTables_(); } catch (e) {}
  return { ok: true, tickets: list, layout: layout, tables: tables, spare: spareRange_(), at: new Date().getTime() };
}

/* ───────────── 桌位(場配圖桌號,桌次的唯一來源) ─────────────
 * 沙灘桌(舞台前)A01~A44:依主辦配置圖 44 桌(01–05 桌每桌 3 席,其餘 4 席);星芒帳 B1-01~B7-xx:星芒1–3 各 8 桌、星芒4–7 各 6 桌,每桌 6 席;
 * 其他沙灘桌 C01–C20(每桌 4 席)。共 112 桌 539 席。 */
function tableKey_(v) { return String(v == null ? '' : v).trim().toUpperCase(); }

function tableRows_() {
  var rows = [['桌次', '區域', '座位數', '位置說明']], r, c, t, i;
  var A = [["A01", 3, "貴賓"], ["A02", 3, "貴賓"], ["A03", 3, "貴賓"], ["A04", 3, "貴賓"], ["A05", 3, "貴賓"], ["A06", 4, "農水署雲林管理處"], ["A07", 4, "農水署雲林管理處"], ["A08", 4, "農水署雲林管理處"], ["A09", 4, "媒體"], ["A10", 4, "議員"], ["A11", 4, "議員"], ["A12", 4, "議員"], ["A13", 4, "議員"], ["A14", 4, "議員"], ["A15", 4, "局處"], ["A16", 4, "貴賓"], ["A17", 4, "局保留"], ["A18", 4, "媒體"], ["A19", 4, "媒體"], ["A20", 4, "局處"], ["A21", 4, "局處"], ["A22", 4, "基金會"], ["A23", 4, "台塑"], ["A24", 4, "局處長保留"], ["A25", 4, "局處長保留"], ["A26", 4, "局保留"], ["A27", 4, "局保留"], ["A28", 4, "媒體"], ["A29", 4, "媒體"], ["A30", 4, "四河分署"], ["A31", 4, "四河分署"], ["A32", 4, "四河分署"], ["A33", 4, "四河分署"], ["A34", 4, "四河分署"], ["A35", 4, "代表"], ["A36", 4, "代表"], ["A37", 4, "代表"], ["A38", 4, "代表"], ["A39", 4, "保留(村里長)"], ["A40", 4, "保留(村里長)"], ["A41", 4, "保留(村里長)"], ["A42", 4, "保留(村里長)"], ["A43", 4, "保留(村里長)"], ["A44", 4, "保留(村里長)"]];
  for (i = 0; i < A.length; i++) rows.push([A[i][0], '舞台前桌', A[i][1], A[i][2]]);
  var dbl = ['中軸橫桌 1', '中軸橫桌 2', '中軸橫桌 3', '中軸橫桌 4', '四角直桌:左上', '四角直桌:左下', '四角直桌:右上', '四角直桌:右下'];
  var sgl = ['上方直桌', '下方直桌', '左上橫桌', '左下橫桌', '右上橫桌', '右下橫桌'];
  for (t = 1; t <= 7; t++) {
    var d = t <= 3 ? dbl : sgl;
    for (i = 0; i < d.length; i++) rows.push(['B' + t + '-' + (i < 9 ? '0' : '') + (i + 1), '星芒帳 ' + t + (t <= 3 ? '(雙峰)' : '(單峰)'), 6, (t <= 2 ? '保留貴賓席・' : '') + '第 ' + (i + 1) + ' 桌:' + d[i]]);
  }
  for (i = 1; i <= 20; i++) rows.push(['C' + (i < 10 ? '0' : '') + i, '其他-沙灘桌', 4, '']);
  return rows;
}

/** 讀「桌位」分頁:[{k:桌次(大寫), zone, seats}]。分頁不存在或沒資料 → 空陣列(前端就不做對照) */
function readTables_() {
  var sh = ss_().getSheetByName(SHEET.TABLES), out = [];
  if (!sh || sh.getLastRow() < 2) return out;
  var vals = sh.getRange(1, 1, sh.getLastRow(), 3).getValues(), seen = {};
  vals.slice(1).forEach(function (r) {
    var k = tableKey_(r[0]);
    if (!k || seen[k]) return;
    seen[k] = true;
    out.push({ k: k, zone: String(r[1]).trim(), seats: parseInt(r[2], 10) || 0 });
  });
  return out;
}

/** 選單:建立 / 更新「桌位」分頁(112 列)+ 名單「桌次」欄的下拉驗證,桌次一律純文字 */
function menuTables() {
  var ui = SpreadsheetApp.getUi(), ss = ss_(), sh = ss.getSheetByName(SHEET.TABLES);
  if (sh && sh.getLastRow() >= 2) {
    var yn = ui.alert('「桌位」分頁已經有資料,要重新寫入標準的 112 桌嗎?(桌次、區域、座位數、位置說明會被覆蓋)', ui.ButtonSet.YES_NO);
    if (yn !== ui.Button.YES) return;
  }
  var rows = tableRows_();
  if (!sh) sh = ss.insertSheet(SHEET.TABLES);
  sh.clear();
  sh.getRange(1, 1, rows.length, 1).setNumberFormat('@');
  sh.getRange(1, 1, rows.length, 4).setValues(rows);
  sh.getRange(1, 1, 1, 4).setFontWeight('bold').setBackground('#e8eaed');
  sh.setFrozenRows(1);
  var g = ss.getSheetByName(SHEET.GUESTS);
  if (g) {
    var rule = SpreadsheetApp.newDataValidation().requireValueInRange(sh.getRange(2, 1, rows.length - 1, 1), true).setAllowInvalid(false)
      .setHelpText('請從「桌位」分頁選桌次(A01…、B1-01…、C01…)').build();
    g.getRange(2, 5, Math.max(g.getMaxRows() - 1, 1), 1).setNumberFormat('@').setDataValidation(rule);
  }
  ui.alert('已建立「桌位」分頁(' + (rows.length - 1) + ' 桌),並在「名單」的桌次欄加上下拉選單。\n\n注意:「民眾」另一份試算表的桌次不能加下拉,請照「桌位」分頁的桌次填;對不上時報到畫面會顯示「桌次未對應場配圖」。');
}

/**
 * 場地桌位圖的版面:讀「桌位圖版面」分頁(依表頭名稱找欄,順序不拘)。
 *   桌號 | 區域 | 欄 | 列 | 座位數 | 桌型 | 旋轉 | 寬 | 高 | 說明
 * 桌型:
 *   (空白)或 圓桌 → 圓桌,座位繞一圈;欄、列是方格座標(從 1 開始)
 *   長桌          → 長方形桌,座位在長邊兩側;欄、列是「所屬帳篷中心」的偏移(圖上像素),旋轉單位是度
 *   帳篷          → 一個區域(桌號寫帳篷名稱,例 A);欄、列是在全場圖的位置,寬、高是大小
 *   標示          → 舞台、入口等方塊;說明寫「民眾」代表這是民眾自由入座區,圖上顯示民眾到場人數
 * 長桌的「區域」要和帳篷的桌號一樣,點帳篷就會放大看那頂帳篷的所有桌子。
 * 座位數沒填就用「設定」分頁的「每桌座位數」(預設 10);長桌通常填 6(每側 3 人)。
 * 舊格式(桌號 | 欄 | 列 | 座位數 | 寬 | 高 | 說明,桌號 # 開頭是標示方塊)仍可讀。
 */
function readLayout_() {
  var seats = parseInt(getSetting_('每桌座位數'), 10) || 10, items = [];
  var sh = ss_().getSheetByName(SHEET.LAYOUT);
  if (sh && sh.getLastRow() >= 2) {
    var vals = sh.getRange(1, 1, sh.getLastRow(), Math.max(sh.getLastColumn ? sh.getLastColumn() : 10, 7)).getValues();
    var head = vals[0].map(function (h) { return String(h).trim(); });
    var ci = function (n, def) { var i = head.indexOf(n); return i >= 0 ? i : def; };
    var legacy = head.indexOf('區域') < 0 && head.indexOf('桌型') < 0;
    var C = legacy ? { k: 0, z: -1, x: 1, y: 2, s: 3, t: -1, r: -1, w: 4, h: 5, n: 6 }
      : { k: ci('桌號', 0), z: ci('區域', -1), x: ci('欄', -1), y: ci('列', -1), s: ci('座位數', -1), t: ci('桌型', -1), r: ci('旋轉', -1), w: ci('寬', -1), h: ci('高', -1), n: ci('說明', -1) };
    var g = function (r, i) { return i >= 0 ? r[i] : ''; };
    var num = function (v, d) { var f = parseFloat(v); return isNaN(f) ? d : f; };
    vals.slice(1).forEach(function (r) {
      var k = String(g(r, C.k)).trim(), x = num(g(r, C.x), NaN), y = num(g(r, C.y), NaN);
      if (!k || isNaN(x) || isNaN(y)) return;
      var type = String(g(r, C.t)).trim(), special = false;
      if (legacy && k.charAt(0) === '#') { special = true; k = k.slice(1); type = '標示'; }
      if (type === '標示') special = true;
      items.push({ k: k, zone: String(g(r, C.z)).trim(), x: x, y: y, special: special, kind: type === '帳篷' ? 'tent' : (type === '長桌' ? 'long' : (special ? 'mark' : 'round')),
        seats: parseInt(g(r, C.s), 10) || 0, w: num(g(r, C.w), 1), h: num(g(r, C.h), 1), rot: num(g(r, C.r), 0), note: String(g(r, C.n) || '').trim() });
    });
  }
  return { items: items, seats: seats };
}

/** 帳篷版桌位圖的資料(7 頂帳篷:A~G,每頂 8 張 180x60 公分長桌,每張 6 人)。座標是依場地圖量出來的圖上像素。 */
function tentLayoutRows_() {
  var rows = [['桌號', '區域', '欄', '列', '座位數', '桌型', '旋轉', '寬', '高', '說明']];
  // 單峰大號:中間 4 張接成一條(直放),四周各 2 張(橫放)。雙峰天幕:4 條各 2 張,順時針約 20 度。
  var tents = [['A', 450, 700, 's'], ['B', 525, 455, 'd'], ['C', 715, 835, 'd'], ['D', 720, 590, 's'], ['E', 890, 665, 's'], ['F', 985, 870, 's'], ['G', 1115, 715, 'd']];
  var single = [[0, -47, 90], [0, -16, 90], [0, 16, 90], [0, 47, 90], [-38, -22, 0], [-38, 18, 0], [38, -22, 0], [38, 18, 0]];
  var bars = [[-27, -42], [-41, -1], [47, 0], [33, 32]], ux = 13.6, uy = 4.9;
  tents.forEach(function (t) {
    rows.push([t[0], '', t[1], t[2], '', '帳篷', 0, t[3] === 's' ? 160 : 200, t[3] === 's' ? 190 : 170, t[3] === 's' ? '單峰大號' : '雙峰天幕']);
    var offs = t[3] === 's' ? single : [].concat.apply([], bars.map(function (b) { return [[b[0] - ux, b[1] - uy, 20], [b[0] + ux, b[1] + uy, 20]]; }));
    offs.forEach(function (o, i) { rows.push([t[0] + (i + 1), t[0], o[0], o[1], 6, '長桌', o[2], '', '', '']); });
  });
  rows.push(['舞台', '', 650, 990, '', '標示', 0, 170, 70, '']);
  rows.push(['貴賓報到區', '', 1320, 700, '', '標示', 0, 80, 190, '']);
  rows.push(['休閒用餐區(民眾自由入座)', '', 880, 410, '', '標示', 0, 520, 80, '民眾']);
  return rows;
}

function menuLayoutTents() {
  var ui = SpreadsheetApp.getUi(), ss = ss_(), sh = ss.getSheetByName(SHEET.LAYOUT);
  if (sh && sh.getLastRow() >= 2) {
    var yn = ui.alert('「桌位圖版面」分頁已經有資料,要整個換成帳篷版嗎?(你改過的內容會被覆蓋)', ui.ButtonSet.YES_NO);
    if (yn !== ui.Button.YES) return;
  }
  var rows = tentLayoutRows_();
  if (!sh) sh = ss.insertSheet(SHEET.LAYOUT);
  sh.clear();
  sh.getRange(1, 1, rows.length, rows[0].length).setValues(rows);
  sh.getRange(1, 1, 1, rows[0].length).setFontWeight('bold').setBackground('#e8eaed');
  sh.setFrozenRows(1);
  ui.alert('已建立帳篷版「桌位圖版面」分頁:7 頂帳篷(A~G),每頂 8 張長桌(例 A1~A8),每張 6 人,共 56 桌 336 個座位。\n\n「名單」的桌次欄請填桌號,例如 A1、B3。報到網頁的「概況 → 桌位圖」約 8 秒後更新。');
}

/** 選單:依「名單」「民眾」目前有的桌次,產生「桌位」分頁的起始版面(整齊的格子 + 舞台),再自己改欄、列對照場地圖 */
function menuLayout() {
  var ui = SpreadsheetApp.getUi(), ss = ss_();
  var sh = ss.getSheetByName(SHEET.LAYOUT);
  if (sh && sh.getLastRow() >= 2) {
    var yn = ui.alert('「桌位圖版面」分頁已經有資料,要整個重排嗎?(你改過的欄、列會被覆蓋)', ui.ButtonSet.YES_NO);
    if (yn !== ui.Button.YES) return;
  }
  var gs = readGuests_(), seen = {};
  Object.keys(gs.byCode).forEach(function (k) { var t = String(gs.byCode[k].table || '').trim(); if (t) seen[t] = true; });
  var tabs = Object.keys(seen).sort(function (a, b) {
    var na = parseFloat(a), nb = parseFloat(b);
    return (!isNaN(na) && !isNaN(nb)) ? na - nb : (a < b ? -1 : a > b ? 1 : 0);
  });
  if (!tabs.length) { ui.alert('「名單」和「民眾」都還沒有排桌次,先排好桌次再按這個選單。'); return; }
  var cols = Math.max(3, Math.ceil(Math.sqrt(tabs.length * 1.3)));
  var rows = [['桌號', '欄', '列', '座位數', '寬', '高', '說明'], ['#舞台', 1, 1, '', cols, 1, '']];
  tabs.forEach(function (t, i) { rows.push([t, (i % cols) + 1, Math.floor(i / cols) + 2, '', '', '', '']); });
  if (!sh) sh = ss.insertSheet(SHEET.LAYOUT);
  sh.clear();
  sh.getRange(1, 1, rows.length, 7).setValues(rows);
  sh.getRange(1, 1, 1, 7).setFontWeight('bold').setBackground('#e8eaed');
  sh.setFrozenRows(1);
  ui.alert('已建立「桌位圖版面」分頁(' + tabs.length + ' 桌,先排成 ' + cols + ' 欄的格子)。\n\n對照場地圖修改「欄」「列」就能移動桌子(從 1 開始,欄往右、列往下);\n桌號以 # 開頭的是標示方塊(舞台、入口…),「寬」「高」是佔幾格。\n報到網頁的「概況 → 桌位圖」約 8 秒後會更新。');
}

/**
 * 名冊:名單上每一位貴賓 + 回函狀態(yes 出席 / no 不克出席 / none 沒有回函)。
 * 「到了沒有」由報到網頁用手機上的報到資料即時計算,所以這裡不重複回傳。
 */
function roster_() {
  var guests = readGuests_();
  var rs = { map: {}, unmatched: [] }, rsvpError = '';
  try { rs = readRsvps_(guests); } catch (e) { rsvpError = String(e && e.message || e); }
  var rows = Object.keys(guests.byCode).map(function (k) {
    var g = guests.byCode[k], r = rs.map[k];
    return { code: g.code, name: g.name, org: g.org, type: g.type, table: g.table,
      rsvp: g.kind === '民眾' ? 'yes' : (r ? (r.n > 0 ? 'yes' : 'no') : 'none') };
  });
  return { ok: true, rows: rows, unmatched: rs.unmatched, rsvpError: rsvpError };
}

function suffix_(t) { var m = t.code.match(/-(\d+)$/); return m ? parseInt(m[1], 10) : 0; }

function seen_(opId) {
  if (!opId) return false;
  var c = CacheService.getScriptCache();
  if (c.get('op:' + opId)) return true;
  return false;
}
function markSeen_(opId) {
  if (opId) CacheService.getScriptCache().put('op:' + opId, '1', 21600);
}

function writeLogs_(logs) {
  if (!logs.length) return;
  var sh = ss_().getSheetByName(SHEET.LOG);
  var r = sh.getLastRow() + 1;
  sh.getRange(r, 1, logs.length, 5).setValues(logs);
  sh.getRange(r, 1, logs.length, 1).setNumberFormat('yyyy/MM/dd HH:mm:ss');
}

/** 現場先到先坐:「設定」分頁 自動入座 = 是 時,報到的人若這組還沒有桌次,就依「桌位」順序排進第一張放得下整組的桌。
 *  略過區域(預設:舞台前桌、星芒帳 1、星芒帳 2,這些是主辦預先安排好的):設定「自動入座略過區域」,用逗號分隔。
 *  寫入位置與排位頁相同:貴賓寫「名單」桌次欄(票券公式自動跟著變)、民眾寫票券並同步民眾來源試算表。任何錯誤都不影響報到。 */
function autoSeatOn_() { return /^(是|on|yes|true|1)$/i.test(String(getSetting_('自動入座') || '').trim()); }
function autoSeat_(d, t) {
  var skip = String(getSetting_('自動入座略過區域') || '舞台前桌,星芒帳 1,星芒帳 2').split(/[,,、]/).map(function (s) { return s.trim(); }).filter(String);
  var members = d.list.filter(function (x) { return x.party === t.party && !String(x.table).trim(); });
  if (!members.length) return null;
  var used = {};
  d.list.forEach(function (x) { var k = tableKey_(x.table); if (k) used[k] = (used[k] || 0) + 1; });
  var pick = '', tb = readTables_(), i;
  for (i = 0; i < tb.length; i++) {
    var z = tb[i].zone;
    if (skip.some(function (s) { return z.indexOf(s) === 0; })) continue;
    if (tb[i].seats - (used[tb[i].k] || 0) >= members.length) { pick = tb[i].k; break; }
  }
  if (!pick) return null;
  var formulaParty = false, codes = [];
  members.forEach(function (x) {
    var cell = d.sh.getRange(x.row, 7);
    if (cell.getFormula()) formulaParty = true; else cell.setNumberFormat('@').setValue(pick);
    x.table = pick; codes.push(x.code);
  });
  if (formulaParty) {
    var gs = ss_().getSheetByName(SHEET.GUESTS);
    if (gs && gs.getLastRow() >= 2) {
      var ids = gs.getRange(2, 1, gs.getLastRow() - 1, 1).getValues();
      for (i = 0; i < ids.length; i++) if (norm_(ids[i][0]) === norm_(t.party)) { gs.getRange(i + 2, 5).setNumberFormat('@').setValue(pick); break; }
    }
  }
  if (typeof smPublic_ === 'function') {
    try {
      var P = smPublic_();
      if (P && P.cTable >= 0) {
        var rec = P.rows.filter(function (r) { return norm_(r.code) === norm_(t.party); })[0];
        if (rec) P.sh.getRange(rec.row, P.cTable + 1).setNumberFormat('@').setValue(pick);
      }
    } catch (e) {}
  }
  return { table: pick, codes: codes };
}

function process_(arg) {
  if (seen_(arg.opId)) return { ok: true, replay: true, results: [] };
  var d = readTickets_();
  var desk = String(arg.desk || '?');
  var mode = arg.mode === 'in' ? 'in' : 'both';
  var now = new Date();
  var results = [], logs = [];
  var autoOn = autoSeatOn_();
  (arg.codes || []).forEach(function (code) {
    var key = norm_(code);
    var t = d.list.filter(function (x) { return norm_(x.code) === key; })[0];
    if (!t) { results.push({ code: code, status: 'notfound' }); return; }
    var needIn = !t.inAt, needGift = mode === 'both' && !t.giftAt;
    if (needIn && needGift) d.sh.getRange(t.row, 9, 1, 4).setValues([[now, desk, now, desk]]);
    else if (needIn) d.sh.getRange(t.row, 9, 1, 2).setValues([[now, desk]]);
    else if (needGift) d.sh.getRange(t.row, 11, 1, 2).setValues([[now, desk]]);
    if (needIn || needGift) {
      var did = (needIn ? ['報到'] : []).concat(needGift ? ['領禮'] : []);
      var seat = null;
      if (needIn && autoOn && !String(t.table).trim()) { try { seat = autoSeat_(d, t); } catch (e) { seat = null; } }
      results.push({ code: t.code, status: 'ok', did: did, seat: seat });
      logs.push([now, desk, did.join('+'), t.code, '成功']);
      if (seat) logs.push([now, desk, '自動入座', t.code, '第 ' + seat.table + ' 桌']);
    } else {
      results.push({ code: t.code, status: 'dup', inAt: t.inAt, inDesk: t.inDesk, giftAt: t.giftAt, giftDesk: t.giftDesk });
      logs.push([now, desk, mode === 'in' ? '報到' : '報到+領禮', t.code, '重複(原 ' + t.inAt + ' 第' + t.inDesk + '處)']);
    }
  });
  writeLogs_(logs);
  markSeen_(arg.opId);
  return { ok: true, results: results };
}

function undo_(arg) {
  if (seen_(arg.opId)) return { ok: true, replay: true };
  var d = readTickets_();
  var key = norm_(arg.code);
  var t = d.list.filter(function (x) { return norm_(x.code) === key; })[0];
  if (!t) return { ok: false, error: '找不到票 ' + arg.code };
  var desk = String(arg.desk || '?');
  if (arg.what === 'gift') {
    d.sh.getRange(t.row, 11, 1, 2).clearContent();
    writeLogs_([[new Date(), desk, '撤銷領禮', t.code, '成功']]);
  } else {
    d.sh.getRange(t.row, 9, 1, 4).clearContent();
    writeLogs_([[new Date(), desk, '撤銷報到', t.code, '成功']]);
  }
  markSeen_(arg.opId);
  return { ok: true };
}

/** 補填或修改某位的葷素(報到時現場詢問) */
function setDiet_(arg) {
  if (seen_(arg.opId)) return { ok: true, replay: true };
  var d = readTickets_();
  var key = norm_(arg.code);
  var t = d.list.filter(function (x) { return norm_(x.code) === key; })[0];
  if (!t) return { ok: false, error: '找不到 ' + arg.code };
  var diet = safe_(String(arg.diet == null ? '' : arg.diet).slice(0, 60));
  d.sh.getRange(t.row, 6).setValue(diet);
  writeLogs_([[new Date(), String(arg.desk || '?'), '修改葷素', t.code, diet || '(清空)']]);
  markSeen_(arg.opId);
  return { ok: true };
}

/** 備用代號範圍:「設定」的「備用代號」,例 VIP232-VIP250(預設)。回 {prefix, from, to, width} */
function spareRange_() {
  var v = getSetting_('備用代號') || 'VIP232-VIP250';
  var m = String(v).trim().match(/^([A-Za-z]*)(\d+)\s*[-~–]\s*[A-Za-z]*(\d+)$/);
  if (!m) return null;
  return { prefix: m[1].toUpperCase(), from: parseInt(m[2], 10), to: parseInt(m[3], 10), width: m[2].length };
}
function spareCode_(sp, n) { var d = String(n); while (d.length < sp.width) d = '0' + d; return sp.prefix + d; }
function inSpare_(code) {
  var sp = spareRange_(); if (!sp) return false;
  var m = String(code).trim().toUpperCase().match(/^([A-Z]*)(\d+)$/);
  return !!m && m[1] === sp.prefix && m[2].length === sp.width && +m[2] >= sp.from && +m[2] <= sp.to;
}

/**
 * 現場新增來賓(不在名單的人,例如備用憑證、臨時加入):
 *   arg: { code?(備用代號,沒帶就自動取下一個沒用過的), name?, org?, type?, diet?, desk, opId }
 * 建立一張本人票(標記「現場來賓」),並立刻報到+領禮。姓名可空白。
 */
function addGuest_(arg) {
  if (seen_(arg.opId)) return { ok: true, replay: true };
  var d = readTickets_(), guests = readGuests_(), used = {};
  d.list.forEach(function (t) { used[norm_(t.code)] = true; });
  Object.keys(guests.byCode).forEach(function (k) { used[k] = true; });
  var code = String(arg.code || '').trim().toUpperCase();
  if (code) {
    if (!inSpare_(code)) return { ok: false, error: code + ' 不在備用代號範圍內,無法現場新增' };
    if (used[norm_(code)]) return { ok: false, error: code + ' 已經有人使用' };
  } else {
    var sp = spareRange_();
    if (sp) for (var n = sp.from; n <= sp.to; n++) { var c = spareCode_(sp, n); if (!used[norm_(c)]) { code = c; break; } }
    if (!code) { var w = 1; while (used['w' + (w < 10 ? '00' : w < 100 ? '0' : '') + w]) w++; code = 'W' + (w < 10 ? '00' : w < 100 ? '0' : '') + w; }
  }
  var name = safe_(String(arg.name || '').trim().slice(0, 40)) || ('來賓 ' + code);
  var org = safe_(String(arg.org || '').trim().slice(0, 60)), type = String(arg.type || '').trim().slice(0, 20) || '來賓';
  var gift = getSetting_('備用貴賓報到禮') || 'A禮', desk = String(arg.desk || '?'), now = new Date();
  var r = d.sh.getLastRow() + 1;
  d.sh.getRange(r, 1, 1, COLS).setValues([[code, code, name, org, type, safe_(String(arg.diet || '').slice(0, 60)), '', gift, now, desk, now, desk, '', '', GUEST_FLAG]]);
  SpreadsheetApp.flush();
  writeLogs_([[now, desk, '現場新增來賓+報到+領禮', code, '成功(' + name + ')']]);
  markSeen_(arg.opId);
  return { ok: true, code: code };
}

function addMember_(arg) {
  var d = readTickets_();
  var key = norm_(arg.party);
  var mine = d.list.filter(function (t) { return norm_(t.party) === key; });
  if (!mine.length) return { ok: false, error: '找不到此組' };
  var pg = readGuests_().byCode[key];
  if (pg && pg.kind === '民眾' && /^B|無行李箱|沒有行李箱/i.test(String(pg.gift || ''))) return { ok: false, error: '這張民眾券(集滿2點以上/粉絲)不開放帶同行者' };   // 民眾 A禮(集滿6點、合作商家)才可帶 1 位
  if (pg && pg.kind === '民眾' && mine.length - 1 >= MAX_PUBLIC_COMPANIONS) return { ok: false, error: '民眾每個 QR 最多帶 ' + MAX_PUBLIC_COMPANIONS + ' 位同行者,已經滿了' };
  var max = 0;
  mine.forEach(function (t) { max = Math.max(max, suffix_(t)); });
  var idx = max + 1;
  var party = mine[0].party;
  var r = d.sh.getLastRow() + 1;
  d.sh.getRange(r, 1, 1, COLS).setValues([ticketRow_(party + '-' + idx, party, idx, r, safe_(String(arg.diet == null ? '' : arg.diet).slice(0, 60)), '', pg)]);
  SpreadsheetApp.flush();
  writeLogs_([[new Date(), String(arg.desk || '?'), '現場加人', party + '-' + idx, '成功']]);
  return { ok: true, code: party + '-' + idx };
}

/* ───────────── 回函後自動寄電子憑證 ─────────────
 * 流程:貴賓送出回函 → 觸發器 onRsvpSubmit → 比對名單找到代號 → 寄信(含 QR 與查詢頁連結)
 * 「寄信紀錄」分頁記下每封信;同一個代號+信箱只寄一次(重複填回函不會重複寄)。
 * 姓名對不上名單的人不會寄,會列在「待處理」。 */

var MAIL_FROM_DEFAULT = '雲林好食宴報到小組';
var MAIL_EVENT = { title: '風沙退場・雲林好食宴', when: '115 年 12 月 5 日(星期六)17:00', where: '西螺森活武樹園區', map: 'https://maps.app.goo.gl/LzQt9wswkRRsnFRU9' };

function validEmail_(s) { return /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(String(s || '').trim()); }
function escHtml_(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
}

function mailSheet_() {
  var ss = ss_();
  return ss.getSheetByName(SHEET.MAIL) || ensureSheet_(ss, SHEET.MAIL, ['時間', '代號', '姓名', '信箱', '結果']);
}

/** 已寄出的 代號|信箱 */
function mailSent_() {
  var sh = mailSheet_(), out = {};
  if (sh.getLastRow() < 2) return out;
  sh.getRange(2, 1, sh.getLastRow() - 1, 5).getValues().forEach(function (r) {
    if (String(r[4]).indexOf('已寄出') === 0) out[norm_(r[1]) + '|' + norm_(r[3])] = true;
  });
  return out;
}

/** 目前還沒寄的人:{ todo:[...], skipped:[{name,why}] } */
function mailPending_() {
  var guests = readGuests_(), rs = readRsvps_(guests), sent = mailSent_();
  var todo = [], skipped = [];
  Object.keys(rs.map).forEach(function (k) {
    var r = rs.map[k];
    if (!(r.n > 0)) return;                                   // 不出席的不寄
    if (!validEmail_(r.email)) { skipped.push({ name: r.name || r.code, why: '沒有有效的信箱' }); return; }
    if (sent[norm_(r.code) + '|' + norm_(r.email)]) return;
    todo.push(r);
  });
  rs.unmatched.forEach(function (nm) { skipped.push({ name: nm, why: '姓名對不上名單,請手動處理' }); });
  return { todo: todo, skipped: skipped };
}

function mailQrBlob_(code) {
  try {
    var res = UrlFetchApp.fetch('https://api.qrserver.com/v1/create-qr-code/?size=400x400&margin=12&data=' + encodeURIComponent(String(code).toUpperCase()),
      { muteHttpExceptions: true });
    if (res.getResponseCode() === 200) return res.getBlob().setName('qr.png');
  } catch (e) {}
  return null;
}

/** 民眾信的種類:看「民眾」分頁的「狀況」+「備註/備注」欄(含關鍵字即可:集滿6點、集滿2點以上、合作商家、後援會)。沒有關鍵字 = 原本的通用民眾信 */
function pubKind_(note) {
  var s = String(note || '');
  if (/後援會/.test(s)) return 'fan';
  if (/商家|合作/.test(s)) return 'biz';
  if (/兩點|二點|2 ?點/.test(s)) return 'two';   // 「集滿2點以上」要先判斷,才不會被當成六點
  if (/六點|6 ?點/.test(s)) return 'six';
  return '';
}
var PUB_KINDS = {
  six: { tag: '集滿六點', subject: '入席憑證(集滿六點)',
    intro: '恭喜您完成六點集點,榮獲「' + MAIL_EVENT.title + '」的入席資格。',
    people: '持證人 1 位,可攜 1 位同行者',
    scan: '活動當天請於報到處出示此 QR Code(手機畫面或列印皆可),掃描後即可入席並領取報到禮。',
    rule: '本憑證限持證人使用,同行者須與持證人一同報到,請勿轉傳。',
    tail: '如有問題,請回覆本信。' },
  two: { tag: '集兩點以上', subject: '入席憑證(集點活動)',
    intro: '感謝您參與雲林好食宴集點活動,已累積 2 點或以上。您取得「' + MAIL_EVENT.title + '」的入席資格。',
    people: '持證人 1 位,不可攜伴',
    scan: '活動當天請出示此 QR Code,掃描後即可入席。',
    rule: '本憑證限持證人使用,請勿轉傳。',
    tail: '如有問題,請回覆本信。' },
  biz: { tag: '合作商家', subject: '合作夥伴入席憑證',
    intro: '感謝您對「' + MAIL_EVENT.title + '」的支持與合作。誠摯邀請您蒞臨活動。',
    intro2: function (org) { return '感謝 ' + org + ' 對「' + MAIL_EVENT.title + '」的支持與合作。誠摯邀請您蒞臨活動。'; },
    people: '2 位(含您本人)',
    scan: '活動當天請於報到處出示此 QR Code,掃描後即可入席並領取報到禮。',
    rule: '同行人員共用同一張憑證,請勿轉傳。',
    tail: '如需更改出席人數,請於 12 月 4 日(五)前回覆本信或來電聯絡。' },
  fan: { tag: '阿鈞後援會', subject: '入席憑證(阿鈞後援會)',
    intro: '感謝您支持阿鈞,誠摯邀請您蒞臨「' + MAIL_EVENT.title + '」。',
    people: '持證人 1 位,不可攜伴',
    scan: '活動當天請出示此 QR Code,掃描後即可入席。',
    rule: '本憑證限持證人使用,請勿轉傳。',
    tail: '如有問題,請回覆本信。' }
};

function mailContent_(name, code, n, base, contact, hasCard, pub, kind, org) {
  contact = String(contact || '').trim();
  var C = String(code).toUpperCase();
  var link = (base ? base + (base.indexOf('?') < 0 ? '?' : '&') + 'page=me&c=' + encodeURIComponent(C) : '');
  var people = pub ? '民眾持證人 1 位(可攜 1 位同行者,須一同報到)' : (n > 1 ? '共 ' + n + ' 位(含您本人)' : '您本人 1 位');
  var who = pub ? '您好' : '貴賓 您好', kindName = pub ? '民眾' : '貴賓';
  var intro = pub ? '恭喜您完成消費集點,取得「' + MAIL_EVENT.title + '」的入席資格。' : '感謝您回覆出席「' + MAIL_EVENT.title + '」。';
  var rule = pub ? '本憑證限持證人使用,可攜 1 位同行者(須與持證人一同報到),請勿轉傳。' : '同行貴賓共用同一張憑證,請勿轉傳。';
  var K = pub && kind ? PUB_KINDS[kind] : null;
  var scan = '活動當天請於報到處出示此 QR Code(手機畫面或列印皆可),掃描後即可入席並領取報到禮。', tail = null, peopleLabel = '出席';
  org = String(org || '').trim();
  if (K) {
    intro = (kind === 'biz' && org) ? K.intro2(org) : K.intro; people = K.people; rule = K.rule; scan = K.scan; tail = K.tail; peopleLabel = '入席人數';
  }
  name = String(name || '').trim();
  var subject = '【' + MAIL_EVENT.title + '】' + (pub ? (K ? (kind === 'biz' && org ? org + ' ' : (name ? name + ' 的' : '')) + K.subject : (name ? name + ' 的民眾電子報到憑證' : '民眾電子報到憑證')) : name + ' 貴賓的電子報到憑證');
  var hello = name ? name + ' ' + who : who;
  var text = hello + ':\n\n' + intro + '\n' +
    '時間:' + MAIL_EVENT.when + '\n地點:' + MAIL_EVENT.where + '\n地圖:' + MAIL_EVENT.map + (pub ? '\n' + peopleLabel + ':' + people : '') + '\n\n' +
    '您的報到代號:' + C + '\n' + (K ? scan : '活動當天請於報到處出示此信中的 QR Code(手機畫面或列印皆可),掃描後即可入席並領取報到禮。') + rule + '\n' +
    (link ? '\n若信中圖片未顯示,請開啟:' + link + '(需輸入姓名)\n' : '') +
    (pub ? '\n' + (tail || '如有問題,請回覆本信。') : '\n如需更改出席人數或葷素,請於 12 月 4 日(五)前回覆本信或來電聯絡。') + (contact ? '\n\n' + contact : '');
  var html = '<div style="font-family:-apple-system,\'Noto Sans TC\',\'Microsoft JhengHei\',sans-serif;max-width:480px;margin:auto;color:#222;line-height:1.7">' +
    '<h2 style="margin:0 0 4px;color:#7a3e9d">' + escHtml_(MAIL_EVENT.title) + '</h2>' +
    '<div style="color:#666;margin-bottom:14px">' + kindName + '電子報到憑證</div>' +
    '<p>' + escHtml_(hello) + ':<br>' + escHtml_(intro) + '以下是您的報到憑證,活動當天請出示。</p>' +
    (hasCard
      ? '<div style="text-align:center"><img src="cid:card" alt="報到憑證" width="360" style="display:block;margin:0 auto;max-width:100%;height:auto;border-radius:8px;box-shadow:0 1px 6px rgba(0,0,0,.25)">' +
        '<div style="color:#666;margin-top:8px">代號 ' + escHtml_(C) + (pub ? '・' + escHtml_(people) : '') + '</div></div>'
      : '<div style="border:1px solid #ddd;border-radius:12px;padding:16px;text-align:center">' +
        '<img src="cid:qr" alt="報到 QR Code" width="240" height="240" style="display:block;margin:0 auto 8px">' +
        '<div style="font-size:26px;font-weight:800;letter-spacing:3px">' + escHtml_(C) + '</div>' +
        (pub ? '<div style="color:#666;margin-top:4px">' + escHtml_(people) + '</div>' : '') + '</div>') +
    '<p style="margin-top:14px"><b>時間</b>:' + escHtml_(MAIL_EVENT.when) + '<br><b>地點</b>:' + escHtml_(MAIL_EVENT.where) + '(<a href="' + MAIL_EVENT.map + '">開啟地圖</a>)</p>' +
    '<p>' + escHtml_(K ? scan : '請於報到處出示此 QR Code(手機畫面或列印皆可),掃描後即可入席並領取報到禮。') + '<b>' + escHtml_(rule) + '</b></p>' +
    (link ? '<p style="font-size:13px;color:#666">圖片沒有顯示?<a href="' + escHtml_(link) + '">開啟我的電子憑證</a>(需輸入姓名)</p>' : '') +
    '<p style="font-size:13px;color:#666">' + (pub ? (tail || '如有問題,請回覆本信。') : '如需更改出席人數或葷素,請於 12 月 4 日(五)前回覆本信或來電聯絡。') + '</p>' +
    (contact ? '<p style="font-size:13px;color:#666;border-top:1px solid #eee;padding-top:10px">' + escHtml_(contact).replace(/\n/g, '<br>') + '</p>' : '') + '</div>';
  return { subject: subject, text: text, html: html };
}

/** 「設定」有填「寄件信箱」時,必須是目前執行的帳號本人,否則不寄(避免從錯的信箱寄出) */
function mailFromProblem_() {
  var want = norm_(getSetting_('寄件信箱'));
  if (!want) return '';
  var me = norm_(Session.getEffectiveUser().getEmail() || Session.getActiveUser().getEmail());
  if (me && me !== want) return '信件會從「' + me + '」寄出,但「設定」的寄件信箱是「' + want + '」。請改用 ' + want + ' 登入後再操作這個選單(開啟試算表的那個 Google 帳號就是寄件人)。';
  return '';
}

/** 「設定」的「憑證圖片資料夾」(Drive 資料夾網址或代號)裡,檔名 VIP001.jpg 這類的貴賓憑證圖。找不到就回 null(改用純 QR) */
function mailCardBlob_(code) {
  var v = getSetting_('憑證圖片資料夾');
  if (!v) return null;
  try {
    var m = v.match(/folders\/([a-zA-Z0-9_-]+)/) || v.match(/[?&]id=([a-zA-Z0-9_-]+)/);
    var folder = DriveApp.getFolderById(m ? m[1] : v);
    var C = String(code).toUpperCase(), exts = ['.jpg', '.jpeg', '.png'];
    for (var i = 0; i < exts.length; i++) {
      var it = folder.getFilesByName(C + exts[i]);
      if (it.hasNext()) return it.next().getBlob();
    }
  } catch (e) {}
  return null;
}

function mailSendOne_(to, name, code, n, pub, kind, org) {
  var bad = mailFromProblem_();
  if (bad) throw new Error(bad);
  var card = mailCardBlob_(code);
  // 聯絡資訊:民眾的信不放;貴賓的信只放電話等,含 Email 的那幾行不放
  var contact = pub ? '' : String(getSetting_('信件聯絡資訊') || '').split(/\r?\n/).filter(function (ln) { return !/[^\s@]+@[^\s@]+/.test(ln); }).join('\n');
  var c = mailContent_(name, code, n, getSetting_('報到網址'), contact, !!card, !!pub, kind, org);
  var opt = { name: getSetting_('寄件人名稱') || MAIL_FROM_DEFAULT, htmlBody: c.html };
  var want = getSetting_('寄件信箱');
  if (validEmail_(want)) opt.replyTo = want;   // 貴賓按「回覆」會回到這個信箱
  var qr = null;
  if (card) {
    opt.inlineImages = { card: card.copyBlob().setName(String(code).toUpperCase() + '-card') };
    opt.attachments = [card.copyBlob().setName('報到憑證-' + String(code).toUpperCase() + (/png/i.test(card.getContentType()) ? '.png' : '.jpg'))];   // 附一份原圖,方便存檔或列印
  } else {
    qr = mailQrBlob_(code);
    if (qr) opt.inlineImages = { qr: qr };
  }
  MailApp.sendEmail(to, c.subject, c.text, opt);
  return !!(card || qr);
}

/** 寄出所有「還沒寄」的人。回傳文字摘要。 */
function sendPendingMail_() {
  return withLock_(function () {
    var p = mailPending_(), sh = mailSheet_(), ok = 0, fail = 0, stop = '';
    var now = new Date();
    for (var i = 0; i < p.todo.length; i++) {
      var r = p.todo[i];
      if (MailApp.getRemainingDailyQuota() < 1) { stop = '今天的寄信額度用完了,剩下的 ' + (p.todo.length - i) + ' 人明天再按「補寄電子憑證」。'; break; }
      var res;
      try { var withQr = mailSendOne_(r.email, r.name || r.code, r.code, r.n); res = '已寄出' + (withQr ? '' : '(QR 圖未能嵌入,信中有連結)'); ok++; }
      catch (e) { res = '失敗:' + String(e && e.message || e).slice(0, 80); fail++; }
      sh.appendRow([now, r.code, r.name || '', r.email, res]);
    }
    return '已寄出 ' + ok + ' 封' + (fail ? ',失敗 ' + fail + ' 封(見「寄信紀錄」)' : '') + '。' +
      (stop ? '\n' + stop : '') +
      (p.skipped.length ? '\n\n未寄出(共 ' + p.skipped.length + ' 人):\n' + p.skipped.slice(0, 15).map(function (x) { return '・' + x.name + ':' + x.why; }).join('\n') : '');
  });
}

/** 表單送出時由觸發器呼叫 */
function onRsvpSubmit() {
  try {
    if (getSetting_('回函自動建票') !== '否') generateTickets_();      // 新回函:自動建票(含自動加入名單),不用再按選單 ④
  } catch (e) { try { mailSheet_().appendRow([new Date(), '', '', '', '建票失敗:' + String(e && e.message || e).slice(0, 120)]); } catch (e2) {} }
  if (getSetting_('寄送電子憑證') === '否') return;
  mailEveryone_();
}

/** 貴賓、民眾用同一套機制:還沒寄的都寄(各自出錯不影響另一邊)。回傳摘要文字 */
function mailEveryone_() {
  var out = [];
  [['貴賓', sendPendingMail_], ['民眾', sendPublicMail_]].forEach(function (x) {
    try { out.push('【' + x[0] + '】' + x[1]()); }
    catch (e) {
      var m = String(e && e.message || e).slice(0, 120);
      out.push('【' + x[0] + '】失敗:' + m);
      try { mailSheet_().appendRow([new Date(), '', '', '', x[0] + '失敗:' + m]); } catch (e2) {}
    }
  });
  return out.join('\n\n');
}

/** 每 10 分鐘由時間觸發器呼叫:民眾名冊在另一份試算表,填了信箱不會觸發事件,所以定時檢查有沒有新的沒寄的 */
function autoMailTick() {
  if (getSetting_('寄送電子憑證') === '否' || mailFromProblem_()) return;
  mailEveryone_();
}

function setSetting_(name, value) {
  SET_MEMO_ = null; try { CacheService.getScriptCache().remove('setmemo'); } catch (e) {}
  var sh = ss_().getSheetByName(SHEET.SETTINGS), v = sh.getRange(1, 1, sh.getLastRow(), 1).getValues();
  for (var i = 0; i < v.length; i++) if (String(v[i][0]).trim() === name) { sh.getRange(i + 1, 2).setValue(value); return; }
  sh.getRange(sh.getLastRow() + 1, 1, 1, 2).setValues([[name, value]]);
}

function mailTriggers_() {
  return ScriptApp.getProjectTriggers().filter(function (t) { var h = t.getHandlerFunction(); return h === 'onRsvpSubmit' || h === 'autoMailTick'; });
}

function menuMailOn() {
  var ui = SpreadsheetApp.getUi();
  if (!getSetting_('報到網址')) { ui.alert('請先完成「② 儲存報到網址」,信裡的連結才會正確。'); return; }
  var bad = mailFromProblem_();
  if (bad) { ui.alert('⚠ ' + bad); return; }
  var p = mailPending_(), pp = publicMailPending_();
  var yn = ui.alert('開啟後,貴賓和民眾都會自動寄電子憑證:\n' +
    '・貴賓:每送出一份回函,立刻寄出。\n' +
    '・民眾:每 10 分鐘檢查一次,「民眾」名冊有信箱、還沒寄的就自動寄(建票券也會一起做)。\n\n' +
    '目前已在排隊、開啟後 10 分鐘內會寄出的:貴賓 ' + p.todo.length + ' 人、民眾 ' + pp.todo.length + ' 人。' +
    (pp.dup ? '\n⚠ 民眾有 ' + pp.dup + ' 筆信箱重複(同一信箱拿到多個代號)。' : '') +
    '\n\n要現在開啟嗎?(建議先用「寄一封測試信給我自己」確認信的樣子)', ui.ButtonSet.YES_NO);
  if (yn !== ui.Button.YES) return;
  mailTriggers_().forEach(function (t) { ScriptApp.deleteTrigger(t); });
  var src = getSetting_('回函來源試算表'), m = src.match(/\/d\/([a-zA-Z0-9_-]+)/);
  var id = m ? m[1] : (src || ss_().getId());
  ScriptApp.newTrigger('onRsvpSubmit').forSpreadsheet(id).onFormSubmit().create();
  ScriptApp.newTrigger('autoMailTick').timeBased().everyMinutes(10).create();
  setSetting_('寄送電子憑證', '是');
  ui.alert('✅ 已開啟。貴賓、民眾都會自動寄電子憑證。\n要馬上寄出排隊中的人,可以按選單「✉ 補寄電子憑證」。');
}

function menuMailOff() {
  mailTriggers_().forEach(function (t) { ScriptApp.deleteTrigger(t); });
  setSetting_('寄送電子憑證', '否');
  SpreadsheetApp.getUi().alert('已關閉自動寄信。已經寄出的不受影響;要手動補寄仍可按「補寄電子憑證」。');
}

function menuMailSend() {
  var ui = SpreadsheetApp.getUi();
  var p = mailPending_(), pp = publicMailPending_(), sk = p.skipped.concat(pp.skipped);
  if (!p.todo.length && !pp.todo.length) {
    ui.alert('沒有需要補寄的人。' + (sk.length ? '\n\n未寄出(共 ' + sk.length + ' 人):\n' + sk.slice(0, 15).map(function (x) { return '・' + x.name + ':' + x.why; }).join('\n') : ''));
    return;
  }
  var bad = mailFromProblem_();
  if (bad) { ui.alert('⚠ ' + bad); return; }
  var q = MailApp.getRemainingDailyQuota();
  var yn = ui.alert('將寄出電子憑證:貴賓 ' + p.todo.length + ' 封、民眾 ' + pp.todo.length + ' 封(今天剩餘寄信額度 ' + q + ' 封)。' +
    (pp.dup ? '\n⚠ 民眾有 ' + pp.dup + ' 筆信箱重複(同一信箱拿到多個代號)。' : '') + '\n確定要寄嗎?', ui.ButtonSet.YES_NO);
  if (yn !== ui.Button.YES) return;
  ui.alert(mailEveryone_());
}

/** 寄一封範例信給目前登入的人(用名單第一位當範例姓名),不寫入寄信紀錄 */
function menuMailTest() {
  var ui = SpreadsheetApp.getUi();
  var me = Session.getActiveUser().getEmail() || Session.getEffectiveUser().getEmail();
  if (!validEmail_(me)) { ui.alert('讀不到你的信箱,無法寄測試信。'); return; }
  var bad = mailFromProblem_();
  if (bad) { ui.alert('⚠ ' + bad); return; }
  var gs = readGuests_(), codes = Object.keys(gs.byCode).filter(function (k) { return gs.byCode[k].kind === '貴賓'; });
  var g = gs.byCode[codes[0]] || { name: '王大明', code: 'VIP001' };
  var okAll = mailSendOne_(me, g.name, g.code, 2), list = ['・貴賓版(範例:' + g.name + '、' + String(g.code).toUpperCase() + '、含本人共 2 位)'];
  var rows = [];
  try { rows = publicRows_().filter(function (r) { return r.code; }); } catch (e) {}
  // 民眾四種信:各挑一位真實的人當範例(依「狀況/備注」分類);該類沒有人就用假資料,確保四種都看得到
  var demo = { six: '集滿6點', two: '集滿2點以上', biz: '合作商家', fan: '後援會' };
  ['six', 'two', 'biz', 'fan'].forEach(function (k) {
    var r = rows.filter(function (x) { return pubKind_(x.status + ' ' + x.note) === k && x.name; })[0];
    var name = r ? r.name : '王小明', code = r ? r.code : 'P000', org = r ? r.org : (k === 'biz' ? '範例商家' : '');
    if (!mailSendOne_(me, name, code, 1, true, k, org)) okAll = false;
    list.push('・民眾版「' + demo[k] + '」(範例:' + name + '、' + String(code).toUpperCase() + (r ? '' : ',找不到這類的人,用假資料') + ')');
  });
  ui.alert('已寄 ' + list.length + ' 封測試信到 ' + me + ':\n' + list.join('\n') + '\n信都只寄給你自己,不會寫入寄信紀錄。' + (okAll ? '' : '\n⚠ QR 圖未能嵌入,請確認網路。'));
}

/* ───────────── 民眾:半自動寄憑證 ─────────────
 * 流程:把合格民眾的姓名、Email 填進民眾名冊(依表頭找「姓名」「Email/信箱」欄)→ 自動(每 10 分鐘)或按「補寄電子憑證」→ 自動建立票券並寄出憑證。
 * 同一個「代號+信箱」只寄一次;已寄過的不會重寄。民眾可攜 1 位同行者。 */

function publicMailPending_() {
  var sent = mailSent_(), todo = [], skipped = [], seenMail = {}, dup = 0;
  publicRows_().forEach(function (r) {
    var code = r.code, name = r.name, email = r.email;
    if (!code) return;
    if (!validEmail_(email)) { if (name || email) skipped.push({ name: name || code, why: '沒有有效的信箱' }); return; }   // 姓名、信箱都空白 = 沒要寄,不列入
    if (sent[norm_(code) + '|' + norm_(email)]) return;
    if (seenMail[norm_(email)]) dup++;
    seenMail[norm_(email)] = true;
    todo.push({ code: code, name: name, email: email, kind: pubKind_(r.status + ' ' + r.note), org: r.org });
  });
  return { todo: todo, skipped: skipped, dup: dup };
}

/** 替「民眾」分頁已啟用、但還沒有票券的人建立票券(不碰貴賓的票) */
function ensurePublicTickets_(codes) {
  var d = readTickets_(), have = {}, gs = readGuests_().byCode;
  d.list.forEach(function (t) {
    have[norm_(t.code)] = true;
    var g = gs[norm_(t.code)];   // 票券已存在但葷素還空白,而「民眾」分頁有填:補上(不會蓋掉已有的葷素)
    if (g && g.kind === '民眾' && g.diet && !String(t.diet || '').trim() && norm_(t.code) === norm_(t.party)) d.sh.getRange(t.row, 6).setValue(String(g.diet).slice(0, 60));
  });
  var last = d.sh.getLastRow(), rows = [];
  codes.forEach(function (c) { if (!have[norm_(c)]) { var g = gs[norm_(c)]; rows.push(ticketRow_(c, c, 0, last + 1 + rows.length, g && g.diet ? String(g.diet).slice(0, 60) : '', '', g)); have[norm_(c)] = true; } });
  if (rows.length) { d.sh.getRange(last + 1, 1, rows.length, COLS).setValues(rows); SpreadsheetApp.flush(); }
  return rows.length;
}

function sendPublicMail_() {
  return withLock_(function () {
    var p = publicMailPending_(), sh = mailSheet_(), ok = 0, fail = 0, stop = '', now = new Date();
    var made = ensurePublicTickets_(p.todo.map(function (r) { return r.code; }));
    for (var i = 0; i < p.todo.length; i++) {
      var r = p.todo[i], res;
      if (MailApp.getRemainingDailyQuota() < 1) { stop = '今天的寄信額度用完了,剩下的 ' + (p.todo.length - i) + ' 人明天再按「補寄電子憑證」。'; break; }
      try { var withImg = mailSendOne_(r.email, r.name, r.code, 1, true, r.kind, r.org); res = '已寄出' + (withImg ? '' : '(圖片未能嵌入,信中有連結)'); ok++; }
      catch (e) { res = '失敗:' + String(e && e.message || e).slice(0, 80); fail++; }
      sh.appendRow([now, r.code, r.name, r.email, res]);
    }
    return '已寄出 ' + ok + ' 封' + (fail ? ',失敗 ' + fail + ' 封(見「寄信紀錄」)' : '') + (made ? ';新建票券 ' + made + ' 張' : '') + '。' +
      (stop ? '\n' + stop : '') +
      (p.skipped.length ? '\n\n未寄出(共 ' + p.skipped.length + ' 人):\n' + p.skipped.slice(0, 15).map(function (x) { return '・' + x.name + ':' + x.why; }).join('\n') : '');
  });
}

function menuMailPublic() {
  var ui = SpreadsheetApp.getUi();
  var bad = mailFromProblem_();
  if (bad) { ui.alert('⚠ ' + bad); return; }
  var p = publicMailPending_();
  if (!p.todo.length) {
    ui.alert('沒有需要寄的民眾。\n\n請確認民眾名冊:要寄的人要有「Email(信箱)」。' +
      (p.skipped.length ? '\n\n未寄出(共 ' + p.skipped.length + ' 人):\n' + p.skipped.slice(0, 15).map(function (x) { return '・' + x.name + ':' + x.why; }).join('\n') : ''));
    return;
  }
  var yn = ui.alert('將替 ' + p.todo.length + ' 位民眾建立票券並寄出報到憑證(今天剩餘寄信額度 ' + MailApp.getRemainingDailyQuota() + ' 封)。' +
    (p.dup ? '\n⚠ 其中有 ' + p.dup + ' 筆信箱重複(同一個信箱拿到多個代號),請確認是不是同一人領了兩份。' : '') +
    (p.skipped.length ? '\n另有 ' + p.skipped.length + ' 人沒有有效信箱,這次不會寄。' : '') + '\n\n確定要寄嗎?', ui.ButtonSet.YES_NO);
  if (yn !== ui.Button.YES) return;
  ui.alert(sendPublicMail_());
}
