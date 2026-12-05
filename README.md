# 🎄 沙沙的聖誕樹

仿 Deco My Tree 的「封存祝福」聖誕樹：種一棵樹、分享連結，朋友掛上吊飾留言，**12/25 才能開箱**。

網站：https://sasa-studio.github.io/xmas-tree/ （2026-12-05 從個人帳號搬到 sasa-studio 組織，舊網址會自動轉過來）

- 前端：GitHub Pages（`docs/`，純 HTML/JS，沒有建置步驟）
- 後端：Google Apps Script + Google Sheets（`gas/`）
- 主題：經典聖誕、沙沙與朋友們（沙沙 16 款貼圖＋米米、呱滴、曬曬、呼嚕、嘎嘎、石石）
- 9 種樹 × 9 種背景 × 5 種雪量，2D／3D 可切換（3D 用 Three.js，已放在 `docs/vendor/`）
- 背景音樂：5 首公有領域的傳統聖誕歌，由瀏覽器用 Web Audio 即時合成八音盒音色，沒有任何錄音檔
- AI：OpenAI 相容 API（主要 CWA LiteLLM，備援可用 Google AI Studio 的 Gemma）

`config.js` 的 `API_URL` 留空時是**示範模式**，資料只存在瀏覽器，可以直接預覽完整流程（頁面上方可以勾選「假裝已經到聖誕節」測試開箱）。

---

## 部署步驟

### 1. 建立 Google Sheet 與 Apps Script

1. 新增一份 Google 試算表，名稱隨意。
2. 選「擴充功能 → Apps Script」（一定要從試算表開，指令碼才會綁定這份表）。
3. 把 `gas/` 裡的 `Code.gs`、`Llm.gs`、`Ai.gs`、`Moderation.gs`、`Alert.gs`、`Mail.gs` 各自建成同名檔案貼上。
4. 「專案設定」勾選「在編輯器中顯示 appsscript.json」，用 `gas/appsscript.json` 覆蓋。
5. 在編輯器選 `setup` 函式並執行一次，依提示授權。這一步會建好工作表、預設屬性和每 5 分鐘一次的審核排程。

### 2. 設定指令碼屬性（專案設定 → 指令碼屬性）

| 屬性 | 說明 |
|---|---|
| `LLM_API_KEY` | **主要 LLM 的 key，只放在這裡，絕不進前端或 git** |
| `LLM_BASE_URL` | 預設 `https://nidwedemon.cwa.gov.tw/litellm/v1` |
| `LLM_MODEL` | 預設 `cwa_local-gemma-4-26b` |
| `LLM_VERIFY_TLS` | 內部 CA 憑證時設為 `false` |
| `LLM2_BASE_URL` / `LLM2_API_KEY` / `LLM2_MODEL` | 選填的第二個供應商。Google AI Studio：`https://generativelanguage.googleapis.com/v1beta/openai`，模型 ID 到 AI Studio 查 |
| `LLM_ORDER` | 選填，優先順序。預設 `p1,p2`（先 CWA）；填 `p2,p1` = 先用 p2 的免費額度，用完或暫停才換 CWA |
| `LLM2_FEATURES` | 選填，第二個供應商只處理哪些功能，例如 `invite,design`。免費額度的內容可能被 Google 拿去訓練，建議不要讓它處理含祝福內容的 `moderation`、`teaser`、`recap` |
| `LLM_DAY_CAP` / `LLM2_DAY_CAP` | 每個供應商自己的每日上限（選填）。建議設成比免費額度低一點，到了就自動換下一個，不用等對方回 429 |
| `AI_ENABLED` | 設好 key 並執行 `testLlm` 成功後，改成 `true` |
| `LLM_PER_MIN` / `LLM_PER_DAY` | 全域 AI 限速，預設每分鐘 6 次、每天 300 次 |
| `TURNSTILE_SECRET` | Cloudflare Turnstile secret（強烈建議） |
| `ALERT_EMAIL` | 異常通知收件人，沒填就寄給部署者 |
| `AUTO_LOCKDOWN` | `true` = 異常量太大時自動進入維護模式（預設 `false`） |
| `MAINTENANCE` | 緊急開關：`true` = 停止所有寫入，只開放讀取 |
| `SITE_URL` | 前端網址（結尾要有 `/`），開箱提醒信裡的連結會用到 |
| `MAIL_ENABLED` | `true` = 每小時寄一次開箱提醒信給建樹時留 email 的人（預設不寄） |
| `MAIL_PER_RUN` | 每次最多寄幾封，預設 80（免費 Gmail 每天約 100 封） |
| `TEST_MODE` | `true` = 新建的樹 5 分鐘後就解鎖，方便測試；**上線前改回 `false`** |

接著在編輯器執行 `testLlm`（測連線）和 `testAlert`（測通知信）。

> ⚠️ Apps Script 是從 Google 的伺服器連出去。如果 LLM 主機只有內網連得到，`testLlm` 會失敗，這時請改用備援供應商。

### 3. 部署 Web App

「部署 → 新增部署作業 → 網頁應用程式」：執行身分選「我」，存取權選「所有人」。複製 `…/exec` 網址。

> 之後改了程式碼要用「管理部署作業 → 編輯 → 新版本」，網址才不會變。

### 4. 前端

1. 編輯 `docs/js/config.js`：填 `API_URL`，以及 Turnstile 的 `TURNSTILE_SITEKEY`（公開的那組）。
2. 推到 GitHub，在 repo 的「Settings → Pages」選 `main` 分支的 `/docs` 資料夾。

### 5. Cloudflare Turnstile（建議）

Cloudflare 後台 → Turnstile → 新增網站，網域填 `<帳號>.github.io`。site key 填前端、secret 填 Apps Script。

---

## AI 功能與用量

| 功能 | 誰觸發 | 怎麼省 |
|---|---|---|
| A1 惡意留言預審 | 背景排程 | 先用字詞清單機械判斷：短又乾淨的直接放行、明顯惡意的直接標記，只有模稜兩可的才送 AI。每次 10 則合併成 1 個請求 |
| C1 封存期氛圍預告 | 樹主人 | ≥5 則才開放，6 小時冷卻，且要多 3 則新留言才重算 |
| C2 開箱年度回顧 | 樹主人 | 每棵樹只產生一次並快取；**被標記的留言不納入** |
| C4 邀請文案 | 樹主人 | 每棵樹最多 3 次，失敗時改用內建文案 |
| AI 幫我設計 | 訪客 | 輸入時先用關鍵字免費對應；按按鈕才問 AI，每人每天 3 次、全站每天 150 次 |

機械化（不用 AI）的部分：B1 祝福範本（關係 × 語氣，按「給我一句」）、B2 吊飾由使用者自選。

### LLM 使用規範對照

所有呼叫都經過 `gas/Llm.gs` 的 `llmChat_()`：

- 只打 `POST /chat/completions`；Header 只有 `Authorization`，Content-Type 固定 `application/json`；UTF-8；key 不出現在網址
- 單次請求上限 12 KB；使用者內容的 `< > & \ ../` 會先轉成全形
- 不只看狀態碼，也檢查 Content-Type 與「Request Rejected」來判斷是否被 WAF 擋下
- 被擋或連續失敗就**熔斷 30 分鐘、不重試**，有備援就切換到備援，並寄信通知（附 Support ID）
- 全域同時只有 1 個請求、兩次請求至少間隔 2.5 秒，另有每分鐘與每天上限
- 每次呼叫都記錄在 `ai_log` 工作表

---

## 安全與防灌爆

| 威脅 | 防護 |
|---|---|
| 偷看封存內容 | 解鎖判斷在後端執行，解鎖前 API 不回傳訊息內容；管理碼與寄件人 token 只存 SHA-256 雜湊（加 salt） |
| 機器人灌留言 | Turnstile；同一寄件人在同一棵樹最多 5 顆；每棵樹每天最多 300 顆；全站每分鐘 40 次寫入；每小時最多建 60 棵樹 |
| 試算表公式注入 | 開頭是 `= + - @` 的字串，寫入前一律加上 `'` |
| XSS | 前端所有使用者內容都經過跳脫才放進畫面 |
| 濫用 AI | 訪客只能用「AI 幫我設計」，而且有三層額度；其他 AI 功能只有持管理碼的人能用 |
| 管理連結外流 | `#k=` 放在網址的 hash（不會送到伺服器），讀取後立刻從網址列移除；頁面設定 `no-referrer` |
| 被攻擊時 | 自動寄信通知；`MAINTENANCE=true` 一鍵停止寫入；可選的 `AUTO_LOCKDOWN` 自動封鎖 |

最壞的情況是 Apps Script 每日配額被耗盡，服務暫停到隔天；資料本身不會外洩。

---

## 角色素材

`docs/assets/chars/` 裡是從 LINE 貼圖上架包和角色總表切出來的去背圖（WebP，每張約 15 KB）。想加聖誕服裝版本，照 `ASSET_PROMPTS.md` 請 Gemini 產圖即可。

`docs/assets/bg/` 是背景插畫，都是半寫實的數位繪畫、正方形、畫面下方 40% 留空給樹站。新增背景時，前端 `art.js` 的 `BG_KEYS`、`BACKGROUNDS`、`LABELS`，和後端 `Code.gs` 的 `BG_KEYS` 要一起加，後端記得重新部署。

要替換某顆吊飾的圖，在 `docs/js/config.js` 的 `ASSET_OVERRIDES` 對應檔名。

`gas/Ai.gs` 最上方的 `MASCOT_PERSONA` 是沙沙的人設，可以依角色設定書調整。

## 檔案

```
docs/                 GitHub Pages
  index.html          建樹頁（描述 → AI 設計、即時預覽）
  tree.html           樹頁（掛吊飾、分享、樹主人專區、開箱）
  js/art.js           2D 圖：背景場景、9 種樹、經典吊飾、角色圖對應
  js/stage.js         舞台：背景＋2D／3D＋雪，兩個頁面共用
  js/scene3d.js       3D 版（Three.js）
  js/snow.js          雪花引擎（三層景深、風、點一下搖雪）
  js/music.js         八音盒背景音樂（Web Audio）
  js/api.js           API 呼叫與示範模式後端
  js/templates.js     祝福範本（不用 AI）
  js/design.js        描述 → 設定的關鍵字對應
  js/share.js         LINE／系統分享、IG 圖卡（1080×1350）
  vendor/qrcode.js    QR Code（qrcode-generator, MIT）
  vendor/three/       Three.js r170（MIT）
  assets/chars/       沙沙與朋友們的去背圖
  assets/bg/          11 張背景插畫（Gemini 繪製，1280×1280 WebP，另有 _s 小圖給選單用）
gas/
  Code.gs             路由、建樹、掛吊飾、樹主人、限流
  Llm.gs              LLM 閘道（限速、熔斷、WAF 規範、備援）
  Moderation.gs       A1 兩層審核
  Ai.gs               C1 / C2 / C4 / AI 幫我設計
  Alert.gs            異常 Email 通知
```
