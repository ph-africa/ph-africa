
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

  modalCallButton.addEventListener("click", () => {
    alert("Private video calls will be available soon.");
  });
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

/* PRIVATE VIDEO CALL PLACEHOLDER */

$("privateCallButton").addEventListener("click", () => {
  alert("Private video calls will be available soon.");
});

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
