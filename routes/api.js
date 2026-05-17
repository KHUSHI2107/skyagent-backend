// ═══════════════════════════════════════════════════════
// routes/api.js
// REST API endpoints for SkyAgent Pro
// ═══════════════════════════════════════════════════════

const express = require("express");
const router = express.Router();
const { searchFlights, getFlightInspiration } = require("../services/amadeus");
const {
  createAlert, getAlerts, getAlert,
  deleteAlert, toggleAlert, getStats,
} = require("../services/alerts");
const { sendTestNotification } = require("../services/notifications");
const { checkAllAlerts } = require("../jobs/priceMonitor");
const logger = require("../config/logger");

// ─── GET /api/health ─────────────────────────────────────
router.get("/health", (req, res) => {
  res.json({
    status: "ok",
    service: "SkyAgent Pro Backend",
    version: "1.0.0",
    timestamp: new Date().toISOString(),
    alerts: getStats(),
    env: process.env.NODE_ENV,
    amadeusConfigured: !!(process.env.AMADEUS_CLIENT_ID && process.env.AMADEUS_CLIENT_SECRET),
    twilioConfigured: !!(process.env.TWILIO_ACCOUNT_SID && process.env.TWILIO_AUTH_TOKEN),
    emailConfigured: !!(process.env.EMAIL_USER && process.env.EMAIL_PASS),
  });
});

// ─── POST /api/flights/search ────────────────────────────
// Search live flights via Amadeus
router.post("/flights/search", async (req, res) => {
  const { origin, destination, departDate, returnDate, adults, travelClass } = req.body;

  if (!origin || !destination || !departDate) {
    return res.status(400).json({ error: "origin, destination, departDate are required" });
  }

  const result = await searchFlights({
    origin, destination, departDate, returnDate,
    adults: adults || 1, travelClass: travelClass || "ECONOMY",
    maxResults: 15,
  });

  res.json(result);
});

// ─── GET /api/flights/inspire/:origin ────────────────────
// Get cheapest destinations from an origin
router.get("/flights/inspire/:origin", async (req, res) => {
  const destinations = await getFlightInspiration(req.params.origin);
  res.json({ origin: req.params.origin, destinations });
});

// ─── GET /api/alerts ─────────────────────────────────────
// List all alerts
router.get("/alerts", (req, res) => {
  const alerts = getAlerts(req.query.active === "true");
  res.json({ count: alerts.length, alerts });
});

// ─── POST /api/alerts ────────────────────────────────────
// Create a new price alert
router.post("/alerts", (req, res) => {
  const { origin, destination, departDate, returnDate, targetPrice, channels, label, travelClass } = req.body;

  if (!origin || !destination || !departDate || !targetPrice) {
    return res.status(400).json({
      error: "origin, destination, departDate, targetPrice are required",
    });
  }

  const alert = createAlert({
    origin, destination, departDate, returnDate,
    targetPrice, channels, label, travelClass,
  });

  logger.info(`New alert via API: ${alert.id}`);
  res.status(201).json({ success: true, alert });
});

// ─── DELETE /api/alerts/:id ───────────────────────────────
router.delete("/alerts/:id", (req, res) => {
  const deleted = deleteAlert(req.params.id);
  if (!deleted) return res.status(404).json({ error: "Alert not found" });
  res.json({ success: true, message: "Alert deleted" });
});

// ─── PATCH /api/alerts/:id/toggle ────────────────────────
router.patch("/alerts/:id/toggle", (req, res) => {
  const alert = toggleAlert(req.params.id);
  if (!alert) return res.status(404).json({ error: "Alert not found" });
  res.json({ success: true, alert });
});

// ─── POST /api/monitor/run ───────────────────────────────
// Manually trigger a price check
router.post("/monitor/run", async (req, res) => {
  logger.info("Manual price check triggered via API");
  const results = await checkAllAlerts();
  res.json({ success: true, results });
});

// ─── POST /api/test/notify ───────────────────────────────
// Test WhatsApp/Email notification
router.post("/test/notify", async (req, res) => {
  const { channel = "whatsapp" } = req.body;
  const result = await sendTestNotification(channel);
  res.json(result);
});

// ─── GET /api/samarkand ──────────────────────────────────
// Pre-configured search for GEF Assembly (your trip!)
router.get("/samarkand", async (req, res) => {
  const { departDate = "2026-06-01", returnDate = "2026-06-06" } = req.query;

  logger.info(`Samarkand GEF Assembly search: ${departDate} → ${returnDate}`);

  // Search via DEL as hub (cheapest from RPR perspective)
  const result = await searchFlights({
    origin: "DEL",
    destination: "SKD",
    departDate,
    returnDate,
    adults: 1,
    travelClass: "ECONOMY",
    maxResults: 10,
  });

  res.json({
    route: "DEL → SKD (Samarkand)",
    event: "8th GEF Assembly — Samarkand, Uzbekistan",
    dates: { depart: departDate, return: returnDate },
    note: "Book RPR→DEL separately (IndiGo ~₹3,500-5,000) and combine for lowest total cost",
    ...result,
  });
});

module.exports = router;
