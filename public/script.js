
"use strict";

const API = {
  live: "/api/livecams"
};

const $ = (id) => document.getElementById(id);

const state = {
  live: [],
  loading: false
};

function safeText(value, fallback = "") {
  if (value === undefined || value === null) return fallback;
  return String(value);
}

function safeHttpUrl(value) {
  if (typeof value !== "string" || !value.trim()) return "";

  try {
    const url = new URL(value, window.location.origin);

    if (url.protocol !== "https:" && url.protocol !== "http:") {
      return "";
    }

    return url.href;
  } catch {
    return "";
  }
}

function firstString(...values) {
  return values.find(
    value => typeof value === "string" && value.trim()
  ) || "";
}

function escapeHtml(value) {
  return safeText(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[char]));
}

function formatViewers(value) {
  const number = Number(value);

  return Number.isFinite(number) && number >= 0
    ? `${number.toLocaleString()} watching`
    : "";
}

function setStatus(message) {
  $("liveStatus").textContent = message;
}

/* PRIVATE VIDEO CALL PAYMENT */

let privateCallReference = "";
let privateCallAttempt = 0;

function createPrivateCallModal() {
  if ($("privateCallPaymentModal")) return;

  const styles = document.createElement("style");

  styles.textContent = `
    #privateCallPaymentModal {
      position: fixed;
      inset: 0;
      z-index: 20000;
      display: none;
      align-items: center;
      justify-content: center;
      padding: 18px;
      background: rgba(0,0,0,.78);
    }

    #privateCallPaymentModal.open {
      display: flex;
    }

    .private-payment-panel {
      width: 100%;
      max-width: 460px;
      padding: 16px 24px;
      border-radius: 14px;
      background: #15171c;
      color: #fff;
      border: 1px solid #30333b;
      box-shadow: 0 20px 60px rgba(0,0,0,.5);
    }

    .private-payment-top {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 10px;
    }

    .private-payment-top h2 {
      font-size: 20px;
      margin: 0;
    }

    #privatePaymentClose {
      border: 0;
      background: transparent;
      color: #fff;
      font-size: 27px;
      cursor: pointer;
    }

    .private-payment-price {
      font-size: 30px;
      font-weight: 700;
      margin: 12px 0 5px;
    }

    .private-payment-description {
      color: #aeb2bb;
      font-size: 14px;
      margin-bottom: 12px;
    }

    .private-payment-field {
      display: block;
      margin: 15px 0;
    }

    .private-payment-field span {
      display: block;
      font-size: 13px;
      margin-bottom: 7px;
      color: #d8dae0;
    }

    .private-payment-field input,
    .private-payment-field select {
      width: 100%;
      box-sizing: border-box;
      min-height: 48px;
      border-radius: 8px;
      border: 1px solid #3b3e47;
      background: #0c0d10;
      color: #fff;
      padding: 0 12px;
      font-size: 16px;
    }

    #privatePaymentSubmit {
      width: 100%;
      min-height: 49px;
      margin-top: 12px;
      border: 0;
      border-radius: 9px;
      background: var(--accent);
      color: #111;
      font-size: 15px;
      font-weight: 700;
      cursor: pointer;
    }

    #privatePaymentSubmit:disabled {
      opacity: .55;
      cursor: not-allowed;
    }

    #privatePaymentStatus {
      margin-top: 16px;
      font-size: 14px;
      line-height: 1.5;
      color: #d8dae0;
      overflow-wrap: anywhere;
    }

    #privatePaymentResult {
      display: none;
      margin-top: 18px;
      padding: 15px;
      border-radius: 10px;
      background: #20252b;
    }

    #privatePaymentResult a {
      display: block;
      margin-top: 12px;
      padding: 13px;
      border-radius: 8px;
      background: #168b55;
      color: #fff;
      text-align: center;
      text-decoration: none;
      font-weight: 700;
    }

    #privatePaymentResult button {
      width: 100%;
      margin-top: 9px;
      padding: 12px;
      border: 1px solid #555b65;
      border-radius: 8px;
      background: transparent;
      color: #fff;
      cursor: pointer;
    }
  `;

  document.head.appendChild(styles);

  const modal = document.createElement("div");

  modal.id = "privateCallPaymentModal";

  modal.innerHTML = `
    <div class="private-payment-panel">
      <div class="private-payment-top">
        <h2>Private Video Call</h2>
        <button id="privatePaymentClose"
                type="button"
                aria-label="Close">&times;</button>
      </div>

      <div class="private-payment-price">K120</div>
      <div class="private-payment-description">
        30-minute private video call
      </div>

      <form id="privatePaymentForm">
        <label class="private-payment-field">
          <span>Mobile money network</span>
          <select id="privatePaymentNetwork" required>
            <option value="">Select network</option>
            <option value="mtn">MTN</option>
            <option value="airtel">Airtel</option>
            <option value="zamtel">Zamtel</option>
          </select>
        </label>

        <label class="private-payment-field">
          <span>Mobile money phone number</span>
          <input
            id="privatePaymentPhone"
            type="tel"
            inputmode="tel"
            autocomplete="tel"
            placeholder="097XXXXXXX"
            required
          >
        </label>

        <button id="privatePaymentSubmit" type="submit">
          Pay K120
        </button>
      </form>

      <div id="privatePaymentStatus" role="status" aria-live="polite"></div>

      <div id="privatePaymentResult">
        <strong>Payment confirmed!</strong>
        <p>Your video-call link is ready.</p>
        <a id="privatePaymentCallLink"
           href="#"
           target="_blank"
           rel="noopener noreferrer">
          Open WhatsApp Video Call
        </a>
        <button id="privatePaymentCopy" type="button">
          Copy call link
        </button>
      </div>
    </div>
  `;

  document.body.appendChild(modal);

  $("privatePaymentClose").addEventListener("click", closePrivateCallModal);

  modal.addEventListener("click", event => {
    if (event.target === modal) {
      closePrivateCallModal();
    }
  });

  $("privatePaymentForm").addEventListener(
    "submit",
    startPrivateCallPayment
  );

  $("privatePaymentCopy").addEventListener("click", async () => {
    const link = $("privatePaymentCallLink").href;

    try {
      await navigator.clipboard.writeText(link);
      $("privatePaymentCopy").textContent = "Link copied!";
    } catch {
      $("privatePaymentStatus").textContent =
        "Copy was unavailable. Please open the WhatsApp link instead.";
    }
  });
}

function openPrivateCallModal() {
  createPrivateCallModal();

  privateCallAttempt++;
  privateCallReference = "";

  $("privatePaymentForm").reset();
  $("privatePaymentForm").hidden = false;
  $("privatePaymentSubmit").disabled = false;
  $("privatePaymentSubmit").textContent = "Pay K120";
  $("privatePaymentStatus").textContent = "";
  $("privatePaymentResult").style.display = "none";
  $("privatePaymentCopy").textContent = "Copy call link";

  $("privateCallPaymentModal").classList.add("open");

  $("privatePaymentNetwork").focus();
}

function closePrivateCallModal() {
  privateCallAttempt++;
  $("privateCallPaymentModal").classList.remove("open");
  $("privatePaymentStatus").textContent = "";
}

function wait(milliseconds) {
  return new Promise(resolve => setTimeout(resolve, milliseconds));
}

async function startPrivateCallPayment(event) {
  event.preventDefault();

  const button = $("privatePaymentSubmit");
  const phone = $("privatePaymentPhone").value.trim();
  const operator = $("privatePaymentNetwork").value;

  if (!phone || !operator) {
    $("privatePaymentStatus").textContent =
      "Enter your phone number and select your network.";
    return;
  }

  const attempt = ++privateCallAttempt;

  button.disabled = true;
  button.textContent = "Starting payment...";
  $("privatePaymentStatus").textContent =
    "Please wait while we initiate your payment.";
  $("privatePaymentResult").style.display = "none";

  try {
    const response = await fetch("/api/private-call/initiate", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Accept": "application/json"
      },
      body: JSON.stringify({
        phone,
        operator
      })
    });

    const result = await response.json();

    if (!response.ok || !result.success || !result.reference) {
      throw new Error(
        result.error || "Could not start your payment."
      );
    }

    if (attempt !== privateCallAttempt) return;

    privateCallReference = result.reference;

    button.textContent = "Waiting for payment...";
    $("privatePaymentStatus").textContent =
      "A mobile money payment prompt should appear on your phone. " +
      "Approve the K120 payment to continue.";

    // Check payment status every 3 seconds, for up to 2 minutes.
    for (let i = 0; i < 40; i++) {
      await wait(3000);

      if (attempt !== privateCallAttempt) return;

      const verifyResponse = await fetch(
        "/api/private-call/verify?reference=" +
        encodeURIComponent(privateCallReference),
        {
          headers: {
            "Accept": "application/json"
          },
          cache: "no-store"
        }
      );

      const verification = await verifyResponse.json();

      if (!verifyResponse.ok) {
        throw new Error(
          verification.error || "Payment verification failed."
        );
      }

      if (verification.paid === true && verification.callLink) {
        if (attempt !== privateCallAttempt) return;

        $("privatePaymentForm").hidden = true;
        $("privatePaymentStatus").textContent =
          "Your K120 payment has been confirmed.";

        $("privatePaymentCallLink").href = verification.callLink;
        $("privatePaymentResult").style.display = "block";

        button.textContent = "Payment confirmed";
        return;
      }

      if (verification.status === "failed") {
        throw new Error(
          "Payment failed. Please try again."
        );
      }

      $("privatePaymentStatus").textContent =
        "Waiting for payment confirmation... Please approve the prompt on your phone.";
    }

    if (attempt !== privateCallAttempt) return;

    $("privatePaymentStatus").textContent =
      "We haven't received confirmation yet. If you approved the payment, " +
      "please wait and try checking again. Do not pay a second time until you check your mobile money balance.";

    button.disabled = false;
    button.textContent = "Check payment again";

  } catch (error) {
    if (attempt !== privateCallAttempt) return;

    console.error("Private call payment error:", error);

    $("privatePaymentStatus").textContent =
      error.message || "Something went wrong. Please try again.";

    button.disabled = false;
    button.textContent = "Try again";
  }
}

/* NORMALISE LIVE API DATA */

function normaliseCam(item) {
  const username = firstString(
    item.username,
    item.model,
    item.name,
    item.nickname
  ) || "Live stream";

  const image = safeHttpUrl(firstString(
    item.image,
    item.image_url,
    item.imageCapture,
    item.thumbnail,
    item.thumb,
    item.photo
  ));

  const viewers =
    item.viewers ??
    item.viewer_count ??
    item.num_viewers ??
    "";

  // A profile URL is not necessarily a playable stream URL.
  const embed = safeHttpUrl(firstString(
    item.embed_url,
    item.player_url,
    item.iframe_url,
    item.embed
  ));

  const page = safeHttpUrl(firstString(
    item.url,
    item.profile_url,
    item.room_url,
    item.chat_url,
    item.link
  ));

  return {
    username,
    image,
    viewers,
    embed,
    page
  };
}

/* LIVE PLAYER */

function openPlayer(cam) {
  const modal = $("playerModal");
  const frame = $("playerFrame");
  // Restrict navigation from the embedded player.
frame.setAttribute(
  "sandbox",
  "allow-scripts allow-same-origin allow-forms"
);
  const providerLink = $("openProvider");

  $("playerTitle").textContent = `${cam.username} — Live`;

  frame.src = "about:blank";

  providerLink.hidden = true;
  providerLink.removeAttribute("href");

  if (cam.embed) {
  frame.src = cam.embed;
} else {
  // Hide the explanation when no direct player URL is available.
  frame.src =
    "https://l.amateur.tv/streamroom?base_domain=" +
    encodeURIComponent("https://www.amateur.tv/") +
    "&a=b05a029d-18d1-461b-a229-40f9bf7f44c3&noHud=1";
}

// Always hide the player explanation.
$("playerHelp").textContent = "";
$("playerHelp").hidden = true;

providerLink.hidden = true;
providerLink.removeAttribute("href");
  
  // Add Private Video Call button inside the live preview
const playerDetails = document.querySelector(".player-details");

let modalCallButton = $("modalPrivateCallButton");

if (!modalCallButton) {
  modalCallButton = document.createElement("button");
  modalCallButton.id = "modalPrivateCallButton";
  modalCallButton.className = "private-call-button";
  modalCallButton.type = "button";
  modalCallButton.textContent = "Private Video Call";

  modalCallButton.addEventListener("click", openPrivateCallModal);
}

playerDetails.appendChild(modalCallButton);

  modal.classList.remove("hidden");
  document.body.style.overflow = "hidden";
  $("closePlayer").focus();
}

function closePlayer() {
  $("playerFrame").src = "about:blank";
  $("playerModal").classList.add("hidden");
  document.body.style.overflow = "";
}

/* CREATE PROFILE PREVIEW */

function liveCard(cam) {
  const card = document.createElement("button");

  card.type = "button";
  card.className = "live-profile";
  card.setAttribute("aria-label", `Open ${cam.username} live stream`);

  const viewers = formatViewers(cam.viewers);

  const imageHtml = cam.image
    ? `<img
         class="profile-image"
         src="${escapeHtml(cam.image)}"
         alt="${escapeHtml(cam.username)}"
         loading="lazy"
         referrerpolicy="no-referrer"
         onerror="this.outerHTML='<div class=&quot;thumb-placeholder&quot;>No preview</div>'"
       >`
    : `<div class="thumb-placeholder">No preview</div>`;

  card.innerHTML = `
    <span class="profile-image-wrap">
      ${imageHtml}
      <span class="profile-live-dot"></span>
    </span>

    <span class="profile-info">
      <span class="profile-name">${escapeHtml(cam.username)}</span>
      <span class="profile-status">● Live now</span>
      ${viewers
        ? `<span class="profile-viewers">${escapeHtml(viewers)}</span>`
        : ""}
    </span>

    <span class="profile-open" aria-hidden="true">›</span>
  `;

  card.addEventListener("click", () => openPlayer(cam));

  return card;
}

/* LOAD LIVE CAMS */

async function loadLiveCams() {
  if (state.loading) return;

  state.loading = true;

  const container = $("liveContainer");
  const refreshButton = $("refreshLive");

  refreshButton.disabled = true;
  setStatus("Loading live streams…");

  try {
    const response = await fetch(API.live, {
      headers: {
        "Accept": "application/json"
      }
    });

    if (!response.ok) {
      throw new Error(`Live API returned ${response.status}`);
    }

    const data = await response.json();

    const items = Array.isArray(data) ? data
      : Array.isArray(data.body) ? data.body
      : Array.isArray(data.cams) ? data.cams
      : Array.isArray(data.models) ? data.models
      : Array.isArray(data.results) ? data.results
      : Array.isArray(data.data) ? data.data
      : Array.isArray(data.camsfeed) ? data.camsfeed
      : [];

    state.live = items
      .map(normaliseCam)
      .filter(cam => cam.username);

    // Update the small live preview in the header.
    const firstLiveImage =
      state.live.find(cam => cam.image)?.image || "";

    const navImage = $("liveNavImage");
    const navFallback = $("liveNavFallback");

    if (firstLiveImage) {
      navImage.src = firstLiveImage;
      navImage.hidden = false;
      navFallback.hidden = true;
    } else {
      navImage.hidden = true;
      navFallback.hidden = false;
    }

    // Render the live profiles.
    container.replaceChildren();

    state.live.slice(0, 40).forEach(cam => {
      container.appendChild(liveCard(cam));
    });

    if (state.live.length) {
      setStatus(`${state.live.length} live listings found.`);
    } else {
      setStatus("No live listings are available right now.");
    }

  } catch (error) {
    console.error("Unable to load live streams:", error);

    setStatus(
      "Live streams could not be loaded. Please try refreshing."
    );

  } finally {
    state.loading = false;
    refreshButton.disabled = false;
  }
}

/* SIDE MENU */

(() => {
  const menu = $("sideMenu");
  const overlay = $("menuOverlay");
  const openButton = $("menuToggle");
  const closeButton = $("menuClose");
  const joinButton = $("joinToggle");
  const countryList = $("countryList");

  function openMenu() {
    menu.classList.add("open");
    overlay.classList.add("open");
    menu.setAttribute("aria-hidden", "false");
    openButton.setAttribute("aria-expanded", "true");
    document.body.style.overflow = "hidden";
  }

  function closeMenu() {
    menu.classList.remove("open");
    overlay.classList.remove("open");
    menu.setAttribute("aria-hidden", "true");
    openButton.setAttribute("aria-expanded", "false");
    document.body.style.overflow = "";
  }

  openButton.addEventListener("click", openMenu);
  closeButton.addEventListener("click", closeMenu);
  overlay.addEventListener("click", closeMenu);

  $("liveMenuLink").addEventListener("click", closeMenu);

  joinButton.addEventListener("click", () => {
    const expanded =
      joinButton.getAttribute("aria-expanded") === "true";

    joinButton.setAttribute("aria-expanded", String(!expanded));
    countryList.hidden = expanded;
  });

  document.addEventListener("keydown", event => {
    if (event.key === "Escape") {
      closeMenu();

      if (!$("playerModal").classList.contains("hidden")) {
        closePlayer();
      }
    }
  });
})();

/* MENU DESTINATIONS */

const menuLinks = {
  contact:
    "mailto:nkanizm@gmail.com?subject=Bakulu%20Contact&body=My%20phone%20number%20and%20location%20is%3A",

  countries: {
    zambia:
      "https://panipay.panigale.tech/pay/3f00816a5454747d578c519d44652acff1b1d5429d547f96982667c512d8d799",

    malawi:
      "https://panipay.panigale.tech/pay/f8b0bfcb95ab2a7d12764f8293025e72d2a0de467675d50c95d61b2e71cae61e",

    kenya:
      "https://panipay.panigale.tech/pay/460a966200372afc49334b9fb062feebf391a6096522488229db901849a32cf7",

    "south-africa":
      "https://panipay.panigale.tech/pay/5ab8bcc712ccc16d64a4812f9de4c5516e55a502f4ea63f35f20e24d7d26c183"
  }
};

$("contactLink").href = menuLinks.contact;

document.querySelectorAll("[data-country]").forEach(link => {
  const country = link.dataset.country;
  const destination = menuLinks.countries[country];

  if (destination) {
    link.href = destination;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
  }
});

/* PRIVATE VIDEO CALL BUTTON */

$("privateCallButton").addEventListener("click", openPrivateCallModal);

/* PLAYER CONTROLS */

$("closePlayer").addEventListener("click", closePlayer);

$("playerModal").addEventListener("click", event => {
  if (event.target === $("playerModal")) {
    closePlayer();
  }
});

$("refreshLive").addEventListener("click", loadLiveCams);
// Prevent pinch-to-zoom gestures on supported mobile browsers.
document.addEventListener("gesturestart", event => {
  event.preventDefault();
}, { passive: false });

document.addEventListener("gesturechange", event => {
  event.preventDefault();
}, { passive: false });

document.addEventListener("gestureend", event => {
  event.preventDefault();
}, { passive: false });

/* START */

loadLiveCams();

// Refresh the live listings every 60 seconds.
setInterval(loadLiveCams, 60000);
