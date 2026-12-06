/**
 * מקבל הערות מכפתור "הערה" באפליקציה ורושם אותן בגיליון "הערות".
 * התקנה: ראו feedback/README.md.
 */
const SPREADSHEET_ID = '1KOimtGbKyXAvgs5G2h0XYPHPe6wwx7uMBvHlC75UgQI';
const SHEET = 'הערות';
const COLS = [
  ['id', 'מזהה'],
  ['createdAt', 'זמן'],
  ['name', 'שם'],
  ['text', 'הערה'],
  ['view', 'לשונית'],
  ['target', 'הצביע על'],
  ['nodeLabel', 'רכיב בלוח'],
  ['panelName', 'לוח'],
  ['issues', 'בדיקות באותו רגע'],
  ['xPct', 'X%'],
  ['yPct', 'Y%'],
  ['appVersion', 'גרסה'],
  ['viewport', 'מסך'],
  ['userAgent', 'דפדפן'],
  ['nodeId', 'nodeId'],
  ['panelJson', 'צילום הלוח (JSON)'],
  ['status', 'טיפול'],
];

function sheet_() {
  const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
  let sh = ss.getSheetByName(SHEET);
  if (!sh) {
    sh = ss.insertSheet(SHEET, 0);
    sh.appendRow(COLS.map((c) => c[1]));
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, COLS.length).setFontWeight('bold');
    sh.setRightToLeft(true);
  }
  return sh;
}

function doPost(e) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const d = JSON.parse(e.postData.contents);
    if (!d.id || !d.text) return out_({ ok: false, error: 'missing' });
    const sh = sheet_();
    // שליחה חוזרת של אותה הערה (אחרי ניתוק) — לא לרשום פעמיים
    const dup = sh.getRange('A:A').createTextFinder(String(d.id)).matchEntireCell(true).findNext();
    if (dup) return out_({ ok: true, dup: true });
    sh.appendRow(COLS.map((c) => (c[0] === 'status' ? 'חדש' : clip_(d[c[0]]))));
    return out_({ ok: true });
  } finally {
    lock.releaseLock();
  }
}

function doGet() {
  return out_({ ok: true, service: 'panel-designer feedback' });
}

function clip_(v) {
  if (v === undefined || v === null) return '';
  const s = String(v);
  // מניעת פירוש כנוסחה
  const safe = /^[=+\-@]/.test(s) ? "'" + s : s;
  return safe.length > 49000 ? safe.slice(0, 49000) : safe;
}

function out_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
