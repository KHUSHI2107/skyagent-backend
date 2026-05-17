// ═══════════════════════════════════════════════════════
// services/alerts.js
// In-memory alert store with file persistence
// (Replace with DB like MongoDB/SQLite for production)
// ═══════════════════════════════════════════════════════

const fs = require("fs");
const path = require("path");
const logger = require("../config/logger");

const ALERTS_FILE = path.join(__dirname, "../data/alerts.json");

// Ensure data directory exists
const dataDir = path.join(__dirname, "../data");
if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });

// Load alerts from disk (survives restarts)
let alerts = [];
try {
  if (fs.existsSync(ALERTS_FILE)) {
    alerts = JSON.parse(fs.readFileSync(ALERTS_FILE, "utf8"));
    logger.info(`Loaded ${alerts.length} existing alerts from disk`);
  }
} catch (e) {
  logger.warn("Could not load alerts from disk, starting fresh");
  alerts = [];
}

// Persist to disk
function saveAlerts() {
  fs.writeFileSync(ALERTS_FILE, JSON.stringify(alerts, null, 2));
}

/**
 * Create a new price alert
 * @param {Object} config
 */
function createAlert({
  origin,          // "RPR" or "DEL"
  destination,     // "SKD" (Samarkand), "DXB", etc.
  departDate,      // "2026-06-01"
  returnDate,      // "2026-06-06" (optional)
  targetPrice,     // alert when price drops below this (INR)
  channels = ["whatsapp"],  // ["whatsapp", "email", "both"]
  label = "",      // friendly name e.g. "GEF Assembly Samarkand"
  travelClass = "ECONOMY",
}) {
  const alert = {
    id: `alert_${Date.now()}`,
    origin: origin.toUpperCase(),
    destination: destination.toUpperCase(),
    departDate,
    returnDate: returnDate || null,
    targetPrice: parseFloat(targetPrice),
    channels,
    label,
    travelClass,
    createdAt: new Date().toISOString(),
    lastChecked: null,
    lastPrice: null,
    triggerCount: 0,
    active: true,
    triggeredAt: null,
  };

  alerts.push(alert);
  saveAlerts();
  logger.info(`Alert created: ${alert.id} — ${origin}→${destination} @ ₹${targetPrice}`);
  return alert;
}

/**
 * Get all active alerts
 */
function getAlerts(activeOnly = false) {
  return activeOnly ? alerts.filter((a) => a.active) : alerts;
}

/**
 * Get single alert by ID
 */
function getAlert(id) {
  return alerts.find((a) => a.id === id);
}

/**
 * Update alert (e.g. after price check)
 */
function updateAlert(id, updates) {
  const idx = alerts.findIndex((a) => a.id === id);
  if (idx === -1) return null;
  alerts[idx] = { ...alerts[idx], ...updates };
  saveAlerts();
  return alerts[idx];
}

/**
 * Delete an alert
 */
function deleteAlert(id) {
  const idx = alerts.findIndex((a) => a.id === id);
  if (idx === -1) return false;
  alerts.splice(idx, 1);
  saveAlerts();
  logger.info(`Alert deleted: ${id}`);
  return true;
}

/**
 * Toggle alert active/paused
 */
function toggleAlert(id) {
  const alert = getAlert(id);
  if (!alert) return null;
  return updateAlert(id, { active: !alert.active });
}

/**
 * Check if a price triggers an alert
 */
function shouldTrigger(alert, currentPrice) {
  if (!alert.active) return false;
  if (!alert.targetPrice) return false;
  return currentPrice <= alert.targetPrice;
}

/**
 * Get alert summary stats
 */
function getStats() {
  return {
    total: alerts.length,
    active: alerts.filter((a) => a.active).length,
    triggered: alerts.filter((a) => a.triggeredAt).length,
    routes: [...new Set(alerts.map((a) => `${a.origin}-${a.destination}`))],
  };
}

module.exports = {
  createAlert, getAlerts, getAlert,
  updateAlert, deleteAlert, toggleAlert,
  shouldTrigger, getStats,
};
