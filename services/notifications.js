// ═══════════════════════════════════════════════════════
// services/notifications.js
// WhatsApp (Twilio) + Email (Nodemailer) notifications
// ═══════════════════════════════════════════════════════

const twilio = require("twilio");
const nodemailer = require("nodemailer");
const logger = require("../config/logger");

// ─── Twilio WhatsApp ────────────────────────────────────
let twilioClient = null;

function getTwilioClient() {
  if (!twilioClient) {
    if (!process.env.TWILIO_ACCOUNT_SID || !process.env.TWILIO_AUTH_TOKEN) {
      throw new Error("Twilio credentials not configured in .env");
    }
    twilioClient = twilio(
      process.env.TWILIO_ACCOUNT_SID,
      process.env.TWILIO_AUTH_TOKEN
    );
  }
  return twilioClient;
}

// ─── Nodemailer (Gmail) ─────────────────────────────────
let mailTransporter = null;

function getMailTransporter() {
  if (!mailTransporter) {
    mailTransporter = nodemailer.createTransport({
      host: process.env.EMAIL_HOST || "smtp.gmail.com",
      port: parseInt(process.env.EMAIL_PORT) || 587,
      secure: false,
      auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS,
      },
    });
  }
  return mailTransporter;
}

// ─── Format WhatsApp message ────────────────────────────
function buildWhatsAppMessage(alert, flight, currentPrice) {
  const saving = alert.targetPrice
    ? Math.round(alert.targetPrice - currentPrice)
    : null;

  return (
    `✈️ *SkyAgent Pro — Price Alert Triggered!*\n\n` +
    `🛫 Route: *${alert.origin} → ${alert.destination}*\n` +
    `📅 Travel Date: *${alert.departDate}${alert.returnDate ? ` → ${alert.returnDate}` : ""}*\n` +
    `💰 Current Price: *${flight.priceFormatted}*\n` +
    (alert.targetPrice
      ? `🎯 Your Target: ₹${Math.round(alert.targetPrice).toLocaleString("en-IN")}\n`
      : "") +
    (saving && saving > 0
      ? `💸 You save: ₹${saving.toLocaleString("en-IN")} below your target!\n`
      : "") +
    `\n✈️ Best Flight:\n` +
    `• Airline: ${flight.outbound.segments[0]?.airline}\n` +
    `• Flight: ${flight.outbound.segments.map((s) => s.flightNo).join(" + ")}\n` +
    `• Departs: ${new Date(flight.outbound.segments[0]?.dep).toLocaleString("en-IN")}\n` +
    `• Duration: ${flight.outbound.duration}\n` +
    `• Stops: ${flight.outbound.stops === 0 ? "Direct ✅" : flight.outbound.stops + " stop(s)"}\n` +
    `• Baggage: ${flight.baggage}\n` +
    `• Seats Left: ${flight.seats}\n\n` +
    `📲 Book now before price rises!\n` +
    `🔗 MakeMyTrip: https://www.makemytrip.com\n` +
    `🔗 Skyscanner: https://www.skyscanner.co.in\n\n` +
    `_SkyAgent Pro | Your AI Flight Intelligence_`
  );
}

// ─── Send WhatsApp Alert ────────────────────────────────
async function sendWhatsApp(alert, flight, currentPrice) {
  try {
    const client = getTwilioClient();
    const message = buildWhatsAppMessage(alert, flight, currentPrice);

    const result = await client.messages.create({
      body: message,
      from: process.env.TWILIO_WHATSAPP_FROM || "whatsapp:+14155238886",
      to: process.env.USER_WHATSAPP || "whatsapp:+919926042188",
    });

    logger.info(`WhatsApp sent: SID ${result.sid} for alert ${alert.id}`);
    return { success: true, sid: result.sid };
  } catch (error) {
    logger.error(`WhatsApp error: ${error.message}`);
    return { success: false, error: error.message };
  }
}

// ─── Send Email Alert ───────────────────────────────────
async function sendEmail(alert, flight, currentPrice) {
  try {
    const transporter = getMailTransporter();

    const saving = alert.targetPrice
      ? Math.round(alert.targetPrice - currentPrice)
      : null;

    const htmlBody = `
      <div style="font-family: 'Segoe UI', sans-serif; max-width: 600px; margin: 0 auto; background: #050a14; color: #e8f4fd; border-radius: 16px; overflow: hidden;">
        <div style="background: linear-gradient(135deg, #00e5ff, #2563eb); padding: 24px; text-align: center;">
          <h1 style="margin: 0; font-size: 24px; color: #000;">✈️ SkyAgent Pro</h1>
          <p style="margin: 4px 0 0; color: #000; font-size: 14px;">Flight Price Alert Triggered!</p>
        </div>
        <div style="padding: 28px;">
          <div style="background: #0a1628; border-radius: 12px; padding: 20px; margin-bottom: 20px; border-left: 4px solid #00e5ff;">
            <h2 style="color: #00e5ff; margin: 0 0 12px;">${alert.origin} → ${alert.destination}</h2>
            <table style="width: 100%; border-collapse: collapse;">
              <tr><td style="color: #4a6fa5; padding: 4px 0;">Current Price</td><td style="color: #00ff88; font-weight: bold; font-size: 22px;">${flight.priceFormatted}</td></tr>
              ${alert.targetPrice ? `<tr><td style="color: #4a6fa5; padding: 4px 0;">Your Target</td><td style="color: #e8f4fd;">₹${Math.round(alert.targetPrice).toLocaleString("en-IN")}</td></tr>` : ""}
              ${saving && saving > 0 ? `<tr><td style="color: #4a6fa5; padding: 4px 0;">You Save</td><td style="color: #00ff88; font-weight: bold;">₹${saving.toLocaleString("en-IN")} below target!</td></tr>` : ""}
              <tr><td style="color: #4a6fa5; padding: 4px 0;">Travel Date</td><td style="color: #e8f4fd;">${alert.departDate}${alert.returnDate ? " → " + alert.returnDate : ""}</td></tr>
            </table>
          </div>
          <div style="background: #0a1628; border-radius: 12px; padding: 20px; margin-bottom: 20px;">
            <h3 style="color: #00e5ff; margin: 0 0 14px;">✈️ Best Flight Available</h3>
            <table style="width: 100%; border-collapse: collapse;">
              <tr><td style="color: #4a6fa5; padding: 4px 0; width: 140px;">Airline(s)</td><td style="color: #e8f4fd;">${flight.outbound.segments.map((s) => s.airline).join(" → ")}</td></tr>
              <tr><td style="color: #4a6fa5; padding: 4px 0;">Flight No.</td><td style="color: #e8f4fd;">${flight.outbound.segments.map((s) => s.flightNo).join(" + ")}</td></tr>
              <tr><td style="color: #4a6fa5; padding: 4px 0;">Duration</td><td style="color: #e8f4fd;">${flight.outbound.duration}</td></tr>
              <tr><td style="color: #4a6fa5; padding: 4px 0;">Stops</td><td style="color: ${flight.outbound.stops === 0 ? "#00ff88" : "#ffab00"};">${flight.outbound.stops === 0 ? "✅ Direct" : flight.outbound.stops + " stop(s)"}</td></tr>
              <tr><td style="color: #4a6fa5; padding: 4px 0;">Baggage</td><td style="color: #e8f4fd;">${flight.baggage}</td></tr>
              <tr><td style="color: #4a6fa5; padding: 4px 0;">Seats Left</td><td style="color: #ff4444;">${flight.seats} seats</td></tr>
            </table>
          </div>
          <div style="display: flex; gap: 12px;">
            <a href="https://www.makemytrip.com/flights/international/delhi-samarkand.html" style="background: linear-gradient(135deg, #00e5ff, #2563eb); color: #000; padding: 12px 24px; border-radius: 10px; text-decoration: none; font-weight: bold; display: inline-block;">Book on MakeMyTrip</a>
            <a href="https://www.skyscanner.co.in" style="background: #0a1628; color: #00e5ff; padding: 12px 24px; border-radius: 10px; text-decoration: none; font-weight: bold; display: inline-block; border: 1px solid #00e5ff;">Compare on Skyscanner</a>
          </div>
        </div>
        <div style="background: #0a1628; padding: 14px 28px; text-align: center; color: #4a6fa5; font-size: 12px;">
          SkyAgent Pro · AI Flight Intelligence · Prices subject to change
        </div>
      </div>
    `;

    const result = await transporter.sendMail({
      from: `"SkyAgent Pro ✈️" <${process.env.EMAIL_USER}>`,
      to: process.env.USER_EMAIL,
      subject: `✈️ Price Alert: ${alert.origin}→${alert.destination} now ${flight.priceFormatted}!`,
      html: htmlBody,
    });

    logger.info(`Email sent: ${result.messageId} for alert ${alert.id}`);
    return { success: true, messageId: result.messageId };
  } catch (error) {
    logger.error(`Email error: ${error.message}`);
    return { success: false, error: error.message };
  }
}

// ─── Send via both channels ─────────────────────────────
async function sendAlert(alert, flight, currentPrice) {
  const results = {};
  const channels = alert.channels || ["whatsapp"];

  if (channels.includes("whatsapp") || channels.includes("both")) {
    results.whatsapp = await sendWhatsApp(alert, flight, currentPrice);
  }
  if (channels.includes("email") || channels.includes("both")) {
    results.email = await sendEmail(alert, flight, currentPrice);
  }

  return results;
}

// ─── Test notification ──────────────────────────────────
async function sendTestNotification(channel = "whatsapp") {
  const mockAlert = { id: "test", origin: "DEL", destination: "SKD", targetPrice: 50000 };
  const mockFlight = {
    priceFormatted: "₹48,500",
    outbound: {
      duration: "3h 15m",
      stops: 0,
      segments: [{ airline: "HY", flightNo: "HY-101", dep: new Date().toISOString() }],
    },
    baggage: "20 kg",
    seats: 7,
  };

  if (channel === "email") return sendEmail(mockAlert, mockFlight, 48500);
  return sendWhatsApp(mockAlert, mockFlight, 48500);
}

module.exports = { sendAlert, sendWhatsApp, sendEmail, sendTestNotification };
