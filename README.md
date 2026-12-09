# 媽媽看診：劉開璽醫師

## 部署（GitHub Pages + Cloudflare Workers）
1. 登入 https://dash.cloudflare.com/ ，進入 Workers & Pages → Create application → Create Worker / Hello World → Deploy。
2. 打開 Worker 的 Edit code，將 `worker.js` 的全部內容貼入並 Deploy。開啟該 Worker 的 workers.dev 網址，成功時會看到 JSON（status=ok 或 not_listed）；如果是 error，代表目前無法確認醫院資料，請勿將它當作沒有門診。
3. 編輯 `index.html` 內 `const API_URL = '';`，在引號內貼上 Worker 完整 HTTPS 網址，例如 `https://mom-clinic.你的子網域.workers.dev/api/clinic`（示例，請換成實際網址）。
4. 把修改好的 index.html 上傳至公開 GitHub Repository 根目錄。Settings → Pages → Deploy from a branch → main / (root) → Save。
5. 由 GitHub Pages 開啟網站，與醫院官方頁面比對醫師、診間、午別、號碼及資料時間。成功後再將網站加入媽媽手機主畫面。

## 行為及限制
- 依原始 HTML 的 GridView1 表格、Date1 時間和醫師／科別篩選，沒有硬編碼叫號或診間。只公開指定醫師的門診資料。
- 每3分鐘自動更新（網頁在前景時）；可手動更新，Worker 對成功資料短暫快取60秒，以降低對醫院負擔。
- 失敗、格式變更、來源時間超過10分鐘或時間異常時，不顯示舊號碼；不把「未列出」解讀成確定休診。
- 未設定 API 時，頁面保留醫院官網入口。不需要病人姓名、病歷號或掛號號碼。
- 已使用使用者儲存的 HTML 做解析測試；本環境無法連線醫院網域，也未部署 Cloudflare 或 GitHub Pages。實際連線須部署後驗證。醫院可能限制自動擷取，使用前請確認其網站規範；若不允許請停止使用自動擷取功能。
