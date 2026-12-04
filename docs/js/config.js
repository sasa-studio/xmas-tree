// 部署設定：只有這個檔案需要改。這裡的內容都是公開的，不要放任何 key。
export const CONFIG = {
  // Apps Script 部署後的網址（…/exec）。留空 = 示範模式，資料只存在瀏覽器裡。
  API_URL: '',

  // Cloudflare Turnstile 的 site key（公開的那組）。留空 = 不顯示驗證。
  // 強烈建議開啟，並在 Apps Script 指令碼屬性填 TURNSTILE_SECRET。
  TURNSTILE_SITEKEY: '',

  SITE_NAME: '沙沙的聖誕樹',

  // 正式絨鼠圖到位後，把檔案放進 docs/assets/chinchilla/，再在這裡對應：
  // 建議 PNG 去背、正方形、至少 256×256。
  ASSET_OVERRIDES: {
    // cc_santa:  'assets/chinchilla/santa.png',
    // cc_scarf:  'assets/chinchilla/scarf.png',
    // cc_antler: 'assets/chinchilla/antler.png',
    // cc_cocoa:  'assets/chinchilla/cocoa.png',
    // cc_gift:   'assets/chinchilla/gift.png',
    // cc_star:   'assets/chinchilla/star.png',
    // cc_snow:   'assets/chinchilla/earmuff.png',
    // cc_sleep:  'assets/chinchilla/sleep.png',
    // cc_head:   'assets/chinchilla/topper.png',
  }
};
