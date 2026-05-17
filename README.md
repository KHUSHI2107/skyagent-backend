# ✈️ SkyAgent Pro — Backend Setup Guide

> Real-time flight price monitoring with WhatsApp & Email alerts
> Built for: **Durg/Raipur, Chhattisgarh, India** | WhatsApp: **+91 99260 42188**

---

## 📁 Project Structure

```
skyagent-backend/
├── server.js               ← Main server (start here)
├── package.json
├── .env.example            ← Copy to .env and fill credentials
├── services/
│   ├── amadeus.js          ← Live flight search (Amadeus API)
│   ├── alerts.js           ← Alert storage & management
│   └── notifications.js    ← WhatsApp (Twilio) + Email alerts
├── routes/
│   └── api.js              ← All REST endpoints
├── jobs/
│   └── priceMonitor.js     ← Cron job (auto price checks)
├── config/
│   └── logger.js           ← Logging setup
├── data/
│   └── alerts.json         ← Auto-created, stores your alerts
└── logs/
    └── combined.log        ← Auto-created, activity log
```

---

## ⚙️ Step-by-Step Setup

### STEP 1 — Install Node.js
Download from https://nodejs.org (version 18 or higher)

Verify installation:
```bash
node --version    # Should show v18+
npm --version
```

### STEP 2 — Install Dependencies
```bash
cd skyagent-backend
npm install
```

### STEP 3 — Get Your API Credentials

#### A) Amadeus API (Live Flight Prices) — FREE
1. Go to https://developers.amadeus.com/
2. Click "Sign Up" → create free account
3. Go to "My Apps" → "Create New App"
4. Copy **Client ID** and **Client Secret**
5. Free tier: 2,000 API calls/month (enough for personal use)

#### B) Twilio WhatsApp (Alerts to +919926042188) — FREE TRIAL
1. Go to https://www.twilio.com/ → Sign Up (free $15 credit)
2. Go to Console Dashboard → copy **Account SID** and **Auth Token**
3. Go to: Messaging → Try it out → Send a WhatsApp message
4. **IMPORTANT**: From your phone (+919926042188), send this WhatsApp message to **+1 415 523 8886**:
   ```
   join [your-sandbox-keyword]
   ```
   (Twilio shows you the exact keyword — usually like "join purple-tiger")
5. Once joined, SkyAgent can send you WhatsApp alerts!

#### C) Gmail Email Alerts — FREE
1. Go to https://myaccount.google.com/security
2. Enable 2-Factor Authentication
3. Go to https://myaccount.google.com/apppasswords
4. Create App Password → select "Mail" → copy the 16-character password
5. Use this as EMAIL_PASS (NOT your regular Gmail password)

### STEP 4 — Configure Environment
```bash
# Copy the template
cp .env.example .env

# Edit with your credentials
nano .env    # or open with any text editor (Notepad, VS Code)
```

Fill in your `.env`:
```env
PORT=3001
AMADEUS_CLIENT_ID=your_key_here
AMADEUS_CLIENT_SECRET=your_secret_here
AMADEUS_ENV=test

TWILIO_ACCOUNT_SID=ACxxxxxxxxxxxxx
TWILIO_AUTH_TOKEN=your_token_here
TWILIO_WHATSAPP_FROM=whatsapp:+14155238886
USER_WHATSAPP=whatsapp:+919926042188

EMAIL_HOST=smtp.gmail.com
EMAIL_PORT=587
EMAIL_USER=your_gmail@gmail.com
EMAIL_PASS=xxxx xxxx xxxx xxxx
USER_EMAIL=your_gmail@gmail.com

CHECK_INTERVAL_MINUTES=30
```

### STEP 5 — Start the Server
```bash
npm start
```

You should see:
```
[2026-05-17] INFO: ✈️  SkyAgent Pro Backend running on port 3001
[2026-05-17] INFO: 🌐 Amadeus: test environment
[2026-05-17] INFO: 📱 WhatsApp alerts → whatsapp:+919926042188
[2026-05-17] INFO: ⏰ Price monitor started (every 30 min)
[2026-05-17] INFO: 🚀 Running initial price check on startup...
```

### STEP 6 — Test Everything
Open browser or Postman:

```bash
# Check system health
curl http://localhost:3001/api/health

# Test WhatsApp (sends you a test message!)
curl -X POST http://localhost:3001/api/test/notify \
  -H "Content-Type: application/json" \
  -d '{"channel": "whatsapp"}'

# Test Email
curl -X POST http://localhost:3001/api/test/notify \
  -H "Content-Type: application/json" \
  -d '{"channel": "email"}'
```

---

## 🎯 Using the System Daily

### Set a Price Alert (Command Line)
```bash
curl -X POST http://localhost:3001/api/alerts \
  -H "Content-Type: application/json" \
  -d '{
    "origin": "DEL",
    "destination": "SKD",
    "departDate": "2026-06-01",
    "returnDate": "2026-06-06",
    "targetPrice": 45000,
    "channels": ["whatsapp", "email"],
    "label": "GEF Assembly Samarkand"
  }'
```

### Search Live Flights
```bash
curl -X POST http://localhost:3001/api/flights/search \
  -H "Content-Type: application/json" \
  -d '{
    "origin": "DEL",
    "destination": "SKD",
    "departDate": "2026-06-01",
    "returnDate": "2026-06-06"
  }'
```

### Samarkand GEF Trip (Pre-built endpoint!)
```bash
curl "http://localhost:3001/api/samarkand?departDate=2026-06-01&returnDate=2026-06-06"
```

### View All Alerts
```bash
curl http://localhost:3001/api/alerts
```

### Force an Immediate Price Check
```bash
curl -X POST http://localhost:3001/api/monitor/run
```

---

## 🚀 Keep It Running 24/7 (Free Hosting)

### Option A — Railway.app (Recommended, FREE)
1. Go to https://railway.app → Sign up with GitHub
2. Click "New Project" → "Deploy from GitHub"
3. Push this folder to GitHub first:
   ```bash
   git init
   git add .
   git commit -m "SkyAgent Pro backend"
   # Create repo on github.com, then:
   git remote add origin https://github.com/YOUR_USERNAME/skyagent-backend.git
   git push -u origin main
   ```
4. In Railway: select your repo → it auto-deploys!
5. Go to your project → "Variables" tab → add all your .env variables
6. Your backend will be live at: `https://skyagent-backend.up.railway.app`

### Option B — Render.com (FREE)
1. Go to https://render.com → New Web Service → Connect GitHub
2. Build Command: `npm install`
3. Start Command: `npm start`
4. Add environment variables in the dashboard

### Option C — Your Own PC (Always On)
Use PM2 to keep it running even after terminal closes:
```bash
npm install -g pm2
pm2 start server.js --name skyagent
pm2 startup        # auto-start on reboot
pm2 save
pm2 logs skyagent  # view logs
pm2 status         # check if running
```

---

## 🔄 Daily Management Commands

```bash
pm2 status              # Is it running?
pm2 restart skyagent    # Restart after .env changes
pm2 logs skyagent       # View real-time logs
pm2 stop skyagent       # Pause monitoring
pm2 start skyagent      # Resume monitoring
```

---

## 🛫 SAMARKAND FLIGHT PLAN — GEF Assembly Jun 1–6, 2026

### Your Budget Strategy (Raipur → Samarkand)

Since RPR has no international flights, use this 2-leg approach:

**LEG 1: Raipur (RPR) → Delhi (DEL)**
| Airline | Flight | Dep | Arr | Price |
|---------|--------|-----|-----|-------|
| IndiGo  | 6E-xxx | 06:00 | 07:55 | ₹3,500–5,000 |
| Air India | AI-xxx | 10:30 | 12:25 | ₹4,500–6,000 |

**LEG 2: Delhi (DEL) → Samarkand (SKD)**
| Airline | Route | Duration | Price (one-way) |
|---------|-------|----------|-----------------|
| 🥇 Uzbekistan Airways HY | DEL→SKD direct | ~3h 15m | ₹19,000–28,000 |
| 🥈 Turkish Airlines TK | DEL→IST→SKD | ~14–22h | ₹22,000–43,000 |
| 🥉 flydubai FZ | DEL→DXB→SKD | ~10h | ₹20,000–35,000 |

**CHEAPEST TOTAL ROUND TRIP ESTIMATE:**
- RPR→DEL: ₹3,500 × 2 = **₹7,000**
- DEL→SKD→DEL: **₹38,000–56,000** (round trip, Uzbekistan Airways)
- **Total: ₹45,000–63,000** for full round trip

**BEST MONEY-SAVING TIPS FOR SAMARKAND:**
1. Book RPR→DEL and DEL→SKD as SEPARATE tickets (saves ₹3,000–8,000)
2. Uzbekistan Airways is cheapest and flies direct DEL→SKD
3. Use promo code **CTINT** on Cleartrip (₹10,000 off international)
4. Check MakeMyTrip, Yatra, Cleartrip, and Skyscanner simultaneously
5. June is NOT peak season for Uzbekistan — prices reasonable
6. Book return on June 6 or June 7 for more options
7. Travel dates: Depart May 31 (arrive Jun 1 morning) to catch full assembly

**Where to Book:**
- https://booking.uzairways.com (official Uzbekistan Airways, sometimes cheapest)
- https://www.makemytrip.com/flights/
- https://www.skyscanner.co.in
- https://www.kiwi.com (best for mixing airlines)

**Visa:** Uzbekistan visa-on-arrival for Indian citizens OR e-visa at https://e-visa.gov.uz ($20 USD, takes 3 days)

---

## 📊 API Reference

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | /api/health | System status |
| POST | /api/flights/search | Search live flights |
| GET | /api/flights/inspire/:origin | Cheapest destinations |
| GET | /api/samarkand | GEF trip search |
| GET | /api/alerts | List all alerts |
| POST | /api/alerts | Create alert |
| DELETE | /api/alerts/:id | Remove alert |
| PATCH | /api/alerts/:id/toggle | Pause/resume |
| POST | /api/monitor/run | Force price check |
| POST | /api/test/notify | Test WhatsApp/email |

---

*SkyAgent Pro Backend v1.0.0 — Built for personal flight monitoring*
*Powered by: Amadeus API + Twilio + Nodemailer + Node-Cron*
