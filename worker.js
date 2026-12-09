const SOURCE = 'https://clinicno.ngh.com.tw/ClinicWeb/ClinicProgress.aspx';
const DOCTOR = '劉開璽';
const DEPARTMENT = '心臟血管科';
const clean = s => s.replace(/<[^>]*>/g, '').replace(/&nbsp;|&#160;|&#xA0;/gi, ' ').replace(/&#(x[\da-f]+|\d+);/gi, (_, v) => String.fromCodePoint(v[0].toLowerCase()==='x'?parseInt(v.slice(1),16):Number(v))).replace(/&amp;/g,'&').replace(/\s+/g,' ').trim();
export function parseClinic(html) {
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
const headers = {'Content-Type':'application/json; charset=utf-8','Access-Control-Allow-Origin':'*','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
const json = (data,status=200)=>new Response(JSON.stringify(data),{status,headers});
export default {async fetch(request,env,ctx){
  const url = new URL(request.url);
  if(url.pathname!=='/' && url.pathname!=='/api/clinic') return json({status:'error',message:'Not found'},404);
  if(request.method!=='GET') return json({status:'error',message:'Method not allowed'},405);
  try {
    const cache = globalThis.caches?.default;
    const key = new Request(url.origin+'/api/clinic');
    const cached = cache && await cache.match(key);
    if(cached) return new Response(cached.body,{headers});
    const res = await fetch(SOURCE,{headers:{'Accept':'text/html','Accept-Language':'zh-TW','Cache-Control':'no-cache'},redirect:'follow',signal:AbortSignal.timeout(12000),cf:{cacheTtl:0}});
    if(!res.ok) throw new Error('醫院回應 HTTP '+res.status);
    const data = parseClinic(await res.text());
    const age = Date.now()-Date.parse(data.sourceTime.replace(' ','T')+'+08:00');
    if(age>10*60*1000 || age< -2*60*1000) throw new Error('醫院資料時間過舊或異常');
    data.fetchedAt = new Date().toISOString();
    if(cache && ctx?.waitUntil) ctx.waitUntil(cache.put(key,new Response(JSON.stringify(data),{headers:{...headers,'Cache-Control':'public, max-age=60'}})).catch(()=>{}));
    return json(data);
  } catch(e) {return json({status:'error',message:'暫時無法取得最新叫號，請查看醫院官網。',detail:e.message},502);}
}};
