# App Flow & Architecture

```mermaid
flowchart LR
  Donor["Donor"] --> DonatePage["Donation Page (/)"]
  DonatePage -->|"POST /api/donate (Turnstile + Slip)"| DonateAPI["Donate API (/api/donate)"]
  DonatePage <-->|"Mobile Sync (/api/donate/session, /slip)"| SessionAPI["Session API (/api/donate/session)"]
  DonateAPI --> Slip2Sure["Slip2Sure Verify"]
  Slip2Sure -->|"Verified"| DB["Database (Cloudflare D1)"]
  Slip2Sure -->|"Verified"| Events["Event Stream (/api/events/*)"]

  TikTok["TikTok Live"] -->|"Webhook / Gift"| TikTokAPI["TikTok API (/api/tiktok/*)"]
  TikTokAPI --> DB
  TikTokAPI --> Events

  Events --> Overlays["OBS Overlays (/overlay/*)"]
  Overlays --> TTS["TTS Audio (/api/tts)"]

  Owner["Owner / Admin"] -->|"Discord OAuth (/auth/discord)"| Dashboard["Dashboard (/dashboard)"]
  Dashboard --> DB
  Dashboard -->|"Controls"| Events
```
