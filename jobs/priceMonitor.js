// ═══════════════════════════════════════════════════════
// jobs/priceMonitor.js
// Scheduled job: checks prices every N minutes, fires alerts
// ═══════════════════════════════════════════════════════

const cron = require("node-cron");
const { getCheapestPrice, searchFlights } = require("../services/amadeus");
const { getAlerts, updateAlert, shouldTrigger } = require("../services/alerts");
const { sendAlert } = require("../services/notifications");
const logger = require("../config/logger");

// Tracks currently running to avoid overlap
let isRunning = false;

/**
 * Core price check logic
 * Called by the cron job and also on-demand
 */
async function checkAllAlerts() {
  if (isRunning) {
    logger.warn("Price check already running, skipping this cycle");
    return;
  }

  const activeAlerts = getAlerts(true);
  if (activeAlerts.length === 0) {
    logger.info("No active alerts to check");
    return;
  }

  isRunning = true;
  logger.info(`Starting price check for ${activeAlerts.length} alerts...`);

  const results = [];

  for (const alert of activeAlerts) {
    try {
      logger.info(`Checking: ${alert.origin} → ${alert.destination} on ${alert.departDate}`);

      const searchResult = await searchFlights({
        origin: alert.origin,
        destination: alert.destination,
        departDate: alert.departDate,
        returnDate: alert.returnDate,
        adults: 1,
        travelClass: alert.travelClass || "ECONOMY",
        maxResults: 5,
      });

      const now = new Date().toISOString();

      if (!searchResult.success || searchResult.flights.length === 0) {
        logger.warn(`No results for ${alert.origin}→${alert.destination}`);
        updateAlert(alert.id, { lastChecked: now, lastPrice: null });
        results.push({ alertId: alert.id, status: "no_results" });
        continue;
      }

      const cheapestFlight = searchResult.flights[0];
      const currentPrice = cheapestFlight.price;
      const priceChange = alert.lastPrice
        ? ((currentPrice - alert.lastPrice) / alert.lastPrice * 100).toFixed(1)
        : null;

      logger.info(
        `${alert.origin}→${alert.destination}: ${cheapestFlight.priceFormatted}` +
        (priceChange ? ` (${priceChange > 0 ? "+" : ""}${priceChange}%)` : "")
      );

      // Update last known price
      updateAlert(alert.id, {
        lastChecked: now,
        lastPrice: currentPrice,
        lastFlight: cheapestFlight,
      });

      // Check if alert should trigger
      if (shouldTrigger(alert, currentPrice)) {
        logger.info(`🔔 ALERT TRIGGERED: ${alert.id} — Price ${cheapestFlight.priceFormatted} ≤ ₹${alert.targetPrice}`);

        // Send notification
        const notifResult = await sendAlert(alert, cheapestFlight, currentPrice);

        // Update trigger count
        updateAlert(alert.id, {
          triggerCount: (alert.triggerCount || 0) + 1,
          triggeredAt: now,
          lastNotified: now,
        });

        results.push({
          alertId: alert.id,
          status: "triggered",
          price: cheapestFlight.priceFormatted,
          notification: notifResult,
        });
      } else {
        results.push({
          alertId: alert.id,
          status: "watching",
          price: cheapestFlight.priceFormatted,
          priceChange,
        });
      }

      // Small delay between API calls to avoid rate limits
      await new Promise((r) => setTimeout(r, 1500));
    } catch (error) {
      logger.error(`Error checking alert ${alert.id}: ${error.message}`);
      results.push({ alertId: alert.id, status: "error", error: error.message });
    }
  }

  isRunning = false;
  logger.info(`Price check complete. Results: ${JSON.stringify(results)}`);
  return results;
}

/**
 * Start the scheduled cron job
 */
function startPriceMonitor() {
  const intervalMinutes = parseInt(process.env.CHECK_INTERVAL_MINUTES) || 30;

  // Build cron expression for every N minutes
  // e.g. 30 min → "*/30 * * * *"
  const cronExpression =
    intervalMinutes >= 60
      ? `0 */${Math.floor(intervalMinutes / 60)} * * *`  // hourly
      : `*/${intervalMinutes} * * * *`;                  // every N minutes

  logger.info(`Starting price monitor — checking every ${intervalMinutes} min [${cronExpression}]`);

  const job = cron.schedule(cronExpression, async () => {
    logger.info("⏰ Scheduled price check triggered");
    await checkAllAlerts();
  });

  // Also run once at startup (after 10 second delay)
  setTimeout(() => {
    logger.info("🚀 Running initial price check on startup...");
    checkAllAlerts();
  }, 10000);

  return job;
}

module.exports = { startPriceMonitor, checkAllAlerts };
