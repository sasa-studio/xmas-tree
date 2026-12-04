// 部署設定：只有這個檔案需要改。這裡的內容都是公開的，不要放任何 key。
export const CONFIG = {
  // Apps Script 部署後的網址（…/exec）。留空 = 示範模式，資料只存在瀏覽器裡。
  API_URL: 'https://script.google.com/macros/s/AKfycby6EjZcpSaMCsFgoSGhomx3BW5meEjiKhTpMEEGez3IPPA9wW6B3bKGEpzDzd0ftiK6/exec',

  // Cloudflare Turnstile 的 site key（公開的那組）。留空 = 不顯示驗證。
  // 強烈建議開啟，並在 Apps Script 指令碼屬性填 TURNSTILE_SECRET。
  TURNSTILE_SITEKEY: '',

  SITE_NAME: '沙沙的聖誕樹',

  // 想替換某顆吊飾的圖：把檔案放進 docs/assets/，再在這裡對應（PNG/WebP 去背、正方形、至少 256×256）。
  // 自家角色（沙沙與朋友們）已經內建在 assets/chars/，不用設定。
  ASSET_OVERRIDES: {
    // star: 'assets/my-star.png',
  }
};
