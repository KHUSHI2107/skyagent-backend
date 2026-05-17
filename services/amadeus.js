// ═══════════════════════════════════════════════════════
// services/amadeus.js
// Amadeus API integration — live flight search & pricing
// ═══════════════════════════════════════════════════════

const Amadeus = require("amadeus");
const logger = require("../config/logger");

// Initialize Amadeus client
const amadeus = new Amadeus({
  clientId: process.env.AMADEUS_CLIENT_ID,
  clientSecret: process.env.AMADEUS_CLIENT_SECRET,
  hostname: process.env.AMADEUS_ENV === "production" ? "production" : "test",
  logLevel: "silent",
});

/**
 * Search for flight offers between two airports
 * @param {Object} params - Search parameters
 */
async function searchFlights({
  origin,         // IATA code e.g. "DEL"
  destination,    // IATA code e.g. "SKD"
  departDate,     // "YYYY-MM-DD"
  returnDate,     // "YYYY-MM-DD" (optional, for round trip)
  adults = 1,
  travelClass = "ECONOMY",  // ECONOMY, PREMIUM_ECONOMY, BUSINESS, FIRST
  maxResults = 10,
}) {
  try {
    const params = {
      originLocationCode: origin,
      destinationLocationCode: destination,
      departureDate: departDate,
      adults,
      travelClass,
      max: maxResults,
      currencyCode: "INR",
    };

    if (returnDate) params.returnDate = returnDate;

    logger.info(`Searching flights: ${origin} → ${destination} on ${departDate}`);

    const response = await amadeus.shopping.flightOffersSearch.get(params);
    const offers = response.data;

    if (!offers || offers.length === 0) {
      return { success: true, count: 0, flights: [] };
    }

    // Enrich and format results
    const flights = offers.map((offer) => {
      const price = parseFloat(offer.price.grandTotal);
      const itineraries = offer.itineraries;

      const formatSegments = (segments) =>
        segments.map((seg) => ({
          airline: seg.carrierCode,
          flightNo: `${seg.carrierCode}${seg.number}`,
          from: seg.departure.iataCode,
          to: seg.arrival.iataCode,
          dep: seg.departure.at,
          arr: seg.arrival.at,
          duration: seg.duration,
          aircraft: seg.aircraft?.code || "N/A",
          stops: seg.numberOfStops || 0,
        }));

      const outbound = itineraries[0];
      const inbound = itineraries[1] || null;

      const totalStops = outbound.segments.length - 1;
      const durationStr = outbound.duration;

      return {
        id: offer.id,
        price,
        currency: "INR",
        priceFormatted: `₹${Math.round(price).toLocaleString("en-IN")}`,
        seats: offer.numberOfBookableSeats,
        isRefundable: offer.pricingOptions?.refundableFare || false,
        outbound: {
          duration: durationStr,
          stops: totalStops,
          segments: formatSegments(outbound.segments),
        },
        inbound: inbound
          ? {
              duration: inbound.duration,
              stops: inbound.segments.length - 1,
              segments: formatSegments(inbound.segments),
            }
          : null,
        baggage: extractBaggageInfo(offer),
        validatingAirlines: offer.validatingAirlineCodes || [],
      };
    });

    // Sort by price
    flights.sort((a, b) => a.price - b.price);

    logger.info(`Found ${flights.length} flights. Cheapest: ${flights[0]?.priceFormatted}`);
    return { success: true, count: flights.length, flights, cheapest: flights[0] };
  } catch (error) {
    logger.error(`Amadeus search error: ${error.message}`, {
      code: error.response?.statusCode,
      detail: error.response?.result?.errors?.[0]?.detail,
    });
    return { success: false, error: error.message, flights: [] };
  }
}

/**
 * Get the cheapest price for a route (for alert comparison)
 */
async function getCheapestPrice(origin, destination, departDate, returnDate) {
  const result = await searchFlights({
    origin, destination, departDate, returnDate,
    adults: 1, maxResults: 5,
  });

  if (!result.success || result.flights.length === 0) return null;
  return result.flights[0].price;
}

/**
 * Get flight inspiration — cheapest destinations from origin
 */
async function getFlightInspiration(origin) {
  try {
    const response = await amadeus.shopping.flightDestinations.get({
      origin,
      maxPrice: 100000,
      currencyCode: "INR",
    });
    return response.data
      .sort((a, b) => a.price.total - b.price.total)
      .slice(0, 10)
      .map((d) => ({
        destination: d.destination,
        price: `₹${Math.round(d.price.total).toLocaleString("en-IN")}`,
        departDate: d.departureDate,
        returnDate: d.returnDate,
      }));
  } catch (error) {
    logger.error(`Flight inspiration error: ${error.message}`);
    return [];
  }
}

/**
 * Extract baggage allowance from offer
 */
function extractBaggageInfo(offer) {
  try {
    const travelerPricing = offer.travelerPricings?.[0];
    const fareDetailsBySegment = travelerPricing?.fareDetailsBySegment?.[0];
    const includedBags = fareDetailsBySegment?.includedCheckedBags;
    if (includedBags?.quantity) return `${includedBags.quantity} bag(s)`;
    if (includedBags?.weight) return `${includedBags.weight}${includedBags.weightUnit}`;
    return "Check airline";
  } catch {
    return "Check airline";
  }
}

/**
 * Convert ISO duration to human readable
 * e.g. "PT5H30M" → "5h 30m"
 */
function formatDuration(iso) {
  const match = iso?.match(/PT(?:(\d+)H)?(?:(\d+)M)?/);
  if (!match) return iso;
  const h = match[1] ? `${match[1]}h` : "";
  const m = match[2] ? ` ${match[2]}m` : "";
  return `${h}${m}`.trim();
}

module.exports = { searchFlights, getCheapestPrice, getFlightInspiration };
