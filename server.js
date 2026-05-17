// ═══════════════════════════════════════════════════════
// server.js — SkyAgent Pro Backend
// Express server with CORS, Amadeus API, Twilio, Cron
// ═══════════════════════════════════════════════════════

require("dotenv").config();
const express = require("express");
const cors = require("cors");
const logger = require("./config/logger");
const apiRoutes = require("./routes/api");
const { startPriceMonitor } = require("./jobs/priceMonitor");

const app = express();
const PORT = process.env.PORT || 3001;

// ─── Middleware ─────────────────────────────────────────
app.use(cors({
  origin: [
    "http://localhost:3000",       // React dev
    "http://localhost:5173",       // Vite dev
    "https://claude.ai",           // Claude artifacts
    /\.vercel\.app$/,              // Vercel deployments
    /\.railway\.app$/,             // Railway deployments
  ],
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE"],
  allowedHeaders: ["Content-Type", "Authorization"],
}));

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// ─── Request logging ─────────────────────────────────────
app.use((req, res, next) => {
  logger.info(`${req.method} ${req.path}`);
  next();
});

// ─── Routes ─────────────────────────────────────────────
app.use("/api", apiRoutes);

// ─── Root ────────────────────────────────────────────────
app.get("/", (req, res) => {
  res.json({
    service: "✈️ SkyAgent Pro Backend",
    version: "1.0.0",
    status: "running",
    endpoints: {
      health:       "GET  /api/health",
      searchFlights:"POST /api/flights/search",
      inspire:      "GET  /api/flights/inspire/:origin",
      samarkand:    "GET  /api/samarkand",
      alerts: {
        list:   "GET    /api/alerts",
        create: "POST   /api/alerts",
        delete: "DELETE /api/alerts/:id",
        toggle: "PATCH  /api/alerts/:id/toggle",
      },
      monitor:      "POST /api/monitor/run",
      testNotify:   "POST /api/test/notify",
    },
  });
});

// ─── Start server ─────────────────────────────────────────
app.listen(PORT, () => {
  logger.info(`✈️  SkyAgent Pro Backend running on port ${PORT}`);
  logger.info(`🌐 Amadeus: ${process.env.AMADEUS_ENV || "test"} environment`);
  logger.info(`📱 WhatsApp alerts → ${process.env.USER_WHATSAPP || "not configured"}`);
  logger.info(`📧 Email alerts → ${process.env.USER_EMAIL || "not configured"}`);

  // Start the price monitoring cron job
  startPriceMonitor();
  logger.info(`⏰ Price monitor started (every ${process.env.CHECK_INTERVAL_MINUTES || 30} min)`);
});

// ─── Graceful shutdown ────────────────────────────────────
process.on("SIGTERM", () => {
  logger.info("SIGTERM received — shutting down gracefully");
  process.exit(0);
});

module.exports = app;
