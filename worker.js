
/*
 * Bakulu Worker
 *
 * Existing routes:
 *   GET /api/livecams
 *   GET /api/videos
 *
 * Private video call payment routes:
 *   POST /api/private-call/initiate
 *   GET  /api/private-call/verify?reference=...
 */

const LIVE_FEED_URL =
  "https://api.a00s.net/v3/cache/affiliates/camsfeed/json";

const EPORNER_API_URL =
  "https://www.eporner.com/api/v2/video/search/";

const LENCO_COLLECTION_URL =
  "https://api.lenco.co/access/v2/collections/mobile-money";

const LENCO_STATUS_URL =
  "https://api.lenco.co/access/v2/collections/status/";

const PRIVATE_CALL_PRICE = 120;
const PRIVATE_CALL_CURRENCY = "ZMW";

const PRIVATE_CALL_LINK =
  "https://wa.me/260766892848?text=Hello%20I%20just%20paid%20for%20VideoCall";

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/check-ip") {
  try {
    const response = await fetch("https://api4.ipify.org", {
      headers: {
        "Cache-Control": "no-cache"
      }
    });

    if (!response.ok) {
      return json({ error: "Could not retrieve IP address" }, 502);
    }

    const ip = (await response.text()).trim();

    return json({
      ip: ip
    });

  } catch (error) {
    return json({
      error: "IP lookup failed",
      message: error.message
    }, 502);
  }
}

    // Handle browser preflight requests.
    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: corsHeaders()
      });
    }

    // Existing live camera route.
    if (url.pathname === "/api/livecams") {
      if (request.method !== "GET") {
        return json({ error: "Method not allowed" }, 405);
      }

      return proxyJson(LIVE_FEED_URL, {
        headers: {
          Accept: "application/json"
        }
      });
    }

    // Existing video route.
    if (url.pathname === "/api/videos") {
      if (request.method !== "GET") {
        return json({ error: "Method not allowed" }, 405);
      }

      const page = clampInteger(
        url.searchParams.get("page"), 1, 1, 10000
      );

      const perPage = clampInteger(
        url.searchParams.get("per_page"), 30, 1, 50
      );

      const apiUrl = new URL(EPORNER_API_URL);

      apiUrl.searchParams.set("query", "all");
      apiUrl.searchParams.set("per_page", String(perPage));
      apiUrl.searchParams.set("page", String(page));
      apiUrl.searchParams.set("format", "json");

      const allowedOrders = [
        "latest",
        "most-popular",
        "top-rated",
        "top-weekly",
        "top-monthly"
      ];

      const requestedOrder =
        url.searchParams.get("order") || "latest";

      const order = allowedOrders.includes(requestedOrder)
        ? requestedOrder
        : "latest";

      apiUrl.searchParams.set("order", order);

      return proxyJson(apiUrl.toString(), {
        headers: {
          Accept: "application/json",
          "User-Agent": "Mozilla/5.0 (compatible; BakuluVideoSite/1.0)"
        }
      });
    }

    // Start a private-call mobile money payment.
    if (url.pathname === "/api/private-call/initiate") {
      if (request.method !== "POST") {
        return json({ error: "Method not allowed" }, 405);
      }

      return initiatePrivateCallPayment(request, env);
    }

    // Verify a private-call payment.
    if (url.pathname === "/api/private-call/verify") {
      if (request.method !== "GET") {
        return json({ error: "Method not allowed" }, 405);
      }

      return verifyPrivateCallPayment(url, env);
    }

    // Existing static website fallback.
    if (env?.ASSETS?.fetch) {
      return env.ASSETS.fetch(request);
    }

    return new Response(
      "LiveCams Worker is running. Configure the ASSETS binding to serve the website.",
      {
        status: 200,
        headers: {
          "Content-Type": "text/plain; charset=utf-8"
        }
      }
    );
  }
};


// ---------------------------------------------
// PRIVATE CALL: INITIATE PAYMENT
// ---------------------------------------------

async function initiatePrivateCallPayment(request, env) {
  if (!env.LENCO_SECRET_KEY) {
    return json({
      error: "Payment service is not configured."
    }, 500);
  }

  let body;

  try {
    body = await request.json();
  } catch {
    return json({ error: "Invalid JSON request." }, 400);
  }

  const allowedOperators = ["mtn", "airtel", "zamtel"];

  const operator = String(body.operator || "")
    .trim()
    .toLowerCase();

  if (!allowedOperators.includes(operator)) {
    return json({
      error: "Select MTN, Airtel or Zamtel."
    }, 400);
  }

  // Normalize the phone number to digits.
  let phone = String(body.phone || "").replace(/\D/g, "");

  // Convert local Zambian format to country-code format.
  if (phone.startsWith("0")) {
    phone = "260" + phone.slice(1);
  }

  if (phone.startsWith("260")) {
    if (phone.length !== 12) {
      return json({
        error: "Enter a valid Zambian mobile number."
      }, 400);
    }
  } else {
    return json({
      error: "Enter your Zambian number, for example 097XXXXXXX."
    }, 400);
  }

  // Generate the reference on the server.
  const reference = "BAKULU-" + crypto.randomUUID();

  try {
    const response = await fetch(LENCO_COLLECTION_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.LENCO_SECRET_KEY}`,
        "Content-Type": "application/json",
        Accept: "application/json"
      },
      body: JSON.stringify({
        amount: String(PRIVATE_CALL_PRICE),
        reference,
        phone,
        operator,
        country: "zm"
      })
    });

    const result = await response.json();

    if (!response.ok || result.status === false) {
      return json({
        error: "Lenco could not initiate the payment.",
        details: result.message || result.error || null
      }, 502);
    }

    const paymentData = result.data || result;

    return json({
      success: true,
      reference,
      amount: PRIVATE_CALL_PRICE,
      currency: PRIVATE_CALL_CURRENCY,
      status: paymentData.status || "pending",
      message: "Check your phone and approve the K120 payment."
    });

  } catch (error) {
    return json({
      error: "Could not connect to the payment provider.",
      message: error instanceof Error
        ? error.message
        : "Unknown error"
    }, 502);
  }
}


// ---------------------------------------------
// PRIVATE CALL: VERIFY PAYMENT
// ---------------------------------------------

async function verifyPrivateCallPayment(url, env) {
  if (!env.LENCO_SECRET_KEY) {
    return json({
      error: "Payment service is not configured."
    }, 500);
  }

  const reference = url.searchParams.get("reference") || "";

  // Only accept references generated by this Worker.
  if (!/^BAKULU-[0-9a-f-]{36}$/i.test(reference)) {
    return json({
      error: "Invalid payment reference."
    }, 400);
  }

  try {
    const response = await fetch(
      LENCO_STATUS_URL + encodeURIComponent(reference),
      {
        method: "GET",
        headers: {
          Authorization: `Bearer ${env.LENCO_SECRET_KEY}`,
          Accept: "application/json"
        }
      }
    );

    const result = await response.json();

    if (!response.ok || result.status === false) {
      return json({
        error: "Could not verify payment.",
        details: result.message || null
      }, 502);
    }

    const payment = result.data || result;

    const paidAmount = Number(payment.amount);
    const paidCurrency = String(payment.currency || "").toUpperCase();
    const paymentStatus = String(payment.status || "").toLowerCase();

    // Do not release the link unless the payment is confirmed.
    if (
      paymentStatus === "successful" &&
      paidAmount === PRIVATE_CALL_PRICE &&
      paidCurrency === PRIVATE_CALL_CURRENCY
    ) {
      return json({
        success: true,
        paid: true,
        status: "successful",
        amount: PRIVATE_CALL_PRICE,
        currency: PRIVATE_CALL_CURRENCY,
        callLink: PRIVATE_CALL_LINK,
        message: "Payment confirmed. Your video-call link is ready."
      });
    }

    return json({
      success: true,
      paid: false,
      status: paymentStatus || "pending",
      message: paymentStatus === "failed"
        ? "Payment failed. Please try again."
        : "Payment has not been confirmed yet. Please approve the prompt on your phone."
    });

  } catch (error) {
    return json({
      error: "Could not contact the payment provider.",
      message: error instanceof Error
        ? error.message
        : "Unknown error"
    }, 502);
  }
}


// ---------------------------------------------
// EXISTING HELPERS
// ---------------------------------------------

function clampInteger(value, fallback, min, max) {
  const number = Number.parseInt(value || "", 10);

  if (!Number.isFinite(number)) {
    return fallback;
  }

  return Math.max(min, Math.min(max, number));
}

async function proxyJson(url, options = {}) {
  try {
    const response = await fetch(url, {
      ...options,
      redirect: "follow",
      cf: {
        cacheTtl: 0,
        cacheEverything: false
      }
    });

    const contentType =
      response.headers.get("content-type") || "";

    const bodyText = await response.text();

    let data = null;

    try {
      data = JSON.parse(bodyText);
    } catch {
      // Provider may have returned HTML instead of JSON.
    }

    if (!response.ok) {
      return json({
        error: "Upstream provider returned an error",
        upstream_status: response.status,
        upstream_content_type: contentType,
        upstream_final_url: response.url
      }, 502);
    }

    if (data === null) {
      return json({
        error: "Provider returned HTML or invalid JSON",
        upstream_status: response.status,
        upstream_content_type: contentType,
        upstream_final_url: response.url,
        response_preview: bodyText.slice(0, 250),
        hint: "The provider may require approved API access or a supported endpoint."
      }, 502);
    }

    return json(data, 200);

  } catch (error) {
    return json({
      error: "Could not contact upstream provider",
      message: error instanceof Error
        ? error.message
        : "Unknown network error"
    }, 502);
  }
}

function corsHeaders() {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Max-Age": "86400"
  };
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Authorization",
      "X-Content-Type-Options": "nosniff"
    }
  });
}
