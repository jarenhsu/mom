const SOURCE = 'https://clinicno.ngh.com.tw/ClinicWeb/ClinicProgress.aspx';
const DOCTOR = '劉開璽';
const DEPARTMENT = '心臟血管科';
const clean = s => s.replace(/<[^>]*>/g, '').replace(/&nbsp;|&#160;|&#xA0;/gi, ' ').replace(/&#(x[\da-f]+|\d+);/gi, (_, v) => String.fromCodePoint(v[0].toLowerCase()==='x'?parseInt(v.slice(1),16):Number(v))).replace(/&amp;/g,'&').replace(/\s+/g,' ').trim();
function parseClinic(html) {
  const time = html.match(/<span\b[^>]*\bid\s*=\s*["']Date1["'][^>]*>([\s\S]*?)<\/span>/i);
  const table = html.match(/<table\b[^>]*\bid\s*=\s*["']GridView1["'][^>]*>([\s\S]*?)<\/table>/i);
  if (!time || !table) throw new Error('無法辨識醫院資料格式');
  const sourceTime = clean(time[1]);
  if (!/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(sourceTime)) throw new Error('無法辨識醫院資料時間');
  const stamp = Date.parse(sourceTime.replace(' ','T')+'+08:00');
  if (!Number.isFinite(stamp)) throw new Error('醫院時間無效');
  const rows = [...table[1].matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].map(r => [...r[1].matchAll(/<(th|td)\b[^>]*>([\s\S]*?)<\/\1>/gi)].map(c=>clean(c[2])));
  const expected = ['診間','午別','看診科別','醫師','現場號碼','藥局叫號'];
  if (!rows.length || expected.some((h,i)=>rows[0][i]!==h)) throw new Error('醫院表格欄位已變更');
  if (rows.slice(1).some(r=>r.length!==6)) throw new Error('醫院資料列格式異常');
  const clinics = rows.slice(1).filter(r=>r[3]===DOCTOR && r[2].startsWith(DEPARTMENT)).map(r=>({room:r[0],session:r[1],department:r[2],doctor:r[3],number:r[4]||null}));
  return {status:clinics.length?'ok':'not_listed',sourceTime,clinics};
}

// 只讀公開叫號，不接受外部指定網址，不讀取個人 Google 資料。
function getClinic_() {
  const cache = CacheService.getScriptCache();
  const key = 'clinic-v1';
  const hit = cache.get(key);
  if (hit) return JSON.parse(hit);
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return {status:'error',message:'查詢忙碌，請稍後再試。'};
  try {
    const again = cache.get(key);
    if (again) return JSON.parse(again);
    let data;
    try {
      const response = UrlFetchApp.fetch(SOURCE, {method:'get',followRedirects:true,muteHttpExceptions:true,validateHttpsCertificates:true,headers:{'Accept':'text/html','Accept-Language':'zh-TW','Cache-Control':'no-cache'}});
      if(response.getResponseCode() !== 200) throw new Error('醫院 HTTP '+response.getResponseCode());
      data = parseClinic(response.getContentText('UTF-8'));
      const age = Date.now()-Date.parse(data.sourceTime.replace(' ','T')+'+08:00');
      if (!Number.isFinite(age)||age>600000||age< -120000) throw new Error('醫院資料時間過舊或異常');
      data.fetchedAt = new Date().toISOString();
    } catch(e) {
      console.error(String(e));
      data = {status:'error',message:'暫時無法取得最新叫號，請查看醫院官網。',detail:String(e.message||e).slice(0,200)};
    }
    cache.put(key,JSON.stringify(data),data.status==='error'?30:90);
    return data;
  } finally { lock.releaseLock(); }
}

// 直接開啟 /exec 回傳 JSON；GitHub Pages 用受限的 JSONP callback 避免跨網域限制。
function doGet(e) {
  const callback = e && e.parameter && e.parameter.callback;
  if (callback && !/^momClinic_[a-zA-Z0-9_]{1,64}$/.test(callback)) {
    return ContentService.createTextOutput(JSON.stringify({status:'error',message:'Invalid callback'})).setMimeType(ContentService.MimeType.JSON);
  }
  let data;
  try { data=getClinic_(); } catch(err) { data={status:'error',message:'資料服務暫時無法使用'}; }
  const json=JSON.stringify(data).replace(/</g,'\\u003c').replace(/\u2028/g,'\\u2028').replace(/\u2029/g,'\\u2029');
  if(callback) return ContentService.createTextOutput(callback+'('+json+');').setMimeType(ContentService.MimeType.JAVASCRIPT);
  return ContentService.createTextOutput(json).setMimeType(ContentService.MimeType.JSON);
}

// 可在 Apps Script 編輯器選擇 testConnection 執行，查看執行記錄。
function testConnection() { console.log(JSON.stringify(getClinic_())); }
