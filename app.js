const ADMIN_TOKEN_KEY = "tropicalLawncareAdminToken";
const ADMIN_SESSION = "tropicalLawncareAdminSignedIn";
const API_ROOT = "/api";

function getAuthToken() {
  return localStorage.getItem(ADMIN_TOKEN_KEY);
}

function setAuthToken(token) {
  if (token) {
    localStorage.setItem(ADMIN_TOKEN_KEY, token);
    localStorage.setItem(ADMIN_SESSION, "true");
    document.body.classList.add("admin-signed-in");
  } else {
    localStorage.removeItem(ADMIN_TOKEN_KEY);
    localStorage.removeItem(ADMIN_SESSION);
    document.body.classList.remove("admin-signed-in");
  }
}

function isAdminSignedIn() {
  return localStorage.getItem(ADMIN_SESSION) === "true" && !!getAuthToken();
}

function syncAdminUI() {
  if (isAdminSignedIn()) {
    document.body.classList.add("admin-signed-in");
  } else {
    document.body.classList.remove("admin-signed-in");
  }
}

function apiRequest(path, options = {}) {
  const token = getAuthToken();
  const headers = {
    "Content-Type": "application/json",
    ...(options.headers || {}),
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  return fetch(`${API_ROOT}${path}`, {
    ...options,
    headers,
  }).then(async (response) => {
    const contentType = response.headers.get("Content-Type");
    const isJson = contentType && contentType.includes("application/json");
    const data = isJson ? await response.json() : null;
    if (!response.ok) {
      const message = data?.error || response.statusText || "Server error";
      throw new Error(message);
    }
    return data;
  });
}

function showMessage(message, selector) {
  const element = document.querySelector(selector);
  if (!element) return;
  element.textContent = message;
  element.classList.remove("hidden");
}

function hideMessage(selector) {
  const element = document.querySelector(selector);
  if (!element) return;
  element.classList.add("hidden");
}

function handleRequestPage() {
  const form = document.getElementById("bookingForm");

  if (!form) return;

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const formData = new FormData(form);
    const name = formData.get("name")?.toString().trim();
    const email = formData.get("email")?.toString().trim();
    const day = formData.get("day")?.toString();
    const notes = formData.get("notes")?.toString().trim();

    if (!name || !email || !day) {
      showMessage("Please fill in your name, email, and preferred day.", "#bookingMessage");
      return;
    }

    try {
      await apiRequest("/bookings", {
        method: "POST",
        body: JSON.stringify({ name, email, day, notes }),
      });
      form.reset();
      showMessage("Your booking request has been sent to the admin successfully.", "#bookingMessage");
    } catch (error) {
      showMessage(`Unable to send booking request: ${error.message}`, "#bookingMessage");
    }
  });
}

function buildPanel(booking) {
  const panel = document.createElement("div");
  panel.className = "booking-panel";

  const statusClass = booking.status === "approved" ? "approved" : "pending";

  panel.innerHTML = `
    <div>
      <h2>${booking.name}</h2>
      <p>${booking.email}</p>
      <p><strong>Requested day:</strong> ${booking.day}</p>
      <p>${booking.notes ? booking.notes : "No additional notes."}</p>
      <p><strong>Sent to admin:</strong> ${booking.sentToAdmin ? new Date(booking.sentAt).toLocaleString() : "No"}</p>
      <div class="panel-meta">
        <span class="status ${statusClass}">${booking.status.toUpperCase()}</span>
      </div>
    </div>
  `;

  if (booking.status === "pending") {
    const actions = document.createElement("div");
    actions.className = "panel-actions";
    const approveButton = document.createElement("button");
    approveButton.className = "button button-primary";
    approveButton.textContent = "Approve";
    approveButton.addEventListener("click", () => approveBooking(booking.id));
    actions.appendChild(approveButton);
    panel.appendChild(actions);
  }

  return panel;
}

async function renderBookings() {
  const bookingPanels = document.getElementById("bookingPanels");
  if (!bookingPanels) return;
  bookingPanels.innerHTML = "";

  try {
    const bookings = await apiRequest("/bookings");
    if (!bookings.length) {
      bookingPanels.innerHTML = "<p>No booking requests yet. Once a customer requests a day, it will appear here.</p>";
      return;
    }

    const pending = bookings.filter((booking) => booking.status === "pending");
    const approved = bookings.filter((booking) => booking.status === "approved");

    if (pending.length) {
      const heading = document.createElement("h2");
      heading.textContent = "Pending Requests";
      bookingPanels.appendChild(heading);
      pending.forEach((booking) => bookingPanels.appendChild(buildPanel(booking)));
    }

    if (approved.length) {
      const heading = document.createElement("h2");
      heading.textContent = "Approved Bookings";
      bookingPanels.appendChild(heading);
      approved.forEach((booking) => bookingPanels.appendChild(buildPanel(booking)));
    }
  } catch (error) {
    bookingPanels.innerHTML = `<p class="message">Unable to load bookings: ${error.message}</p>`;
  }
}

async function approveBooking(id) {
  try {
    await apiRequest(`/bookings/${id}/approve`, { method: "PUT" });
    showMessage("Booking approved.", "#adminMessage");
    renderBookings();
  } catch (error) {
    showMessage(`Unable to approve booking: ${error.message}`, "#adminMessage");
  }
}

async function clearApprovedBookings() {
  try {
    await apiRequest("/bookings/approved", { method: "DELETE" });
    showMessage("Approved bookings cleared.", "#adminMessage");
    renderBookings();
  } catch (error) {
    showMessage(`Unable to clear approved bookings: ${error.message}`, "#adminMessage");
  }
}

function handleAdminPage() {
  const loginPanel = document.getElementById("adminLogin");
  const adminContent = document.getElementById("adminContent");
  const passwordInput = document.getElementById("adminPassword");
  const loginButton = document.getElementById("loginButton");
  const refreshButton = document.getElementById("refreshButton");
  const clearButton = document.getElementById("clearApprovedButton");
  const logoutButton = document.getElementById("logoutButton");

  if (!loginPanel || !adminContent || !loginButton || !passwordInput || !logoutButton) return;

  function showAdminContent() {
    loginPanel.classList.add("hidden");
    adminContent.classList.remove("hidden");
    renderBookings();
  }

  async function unlockAdmin() {
    const password = passwordInput.value.trim();
    if (!password) {
      showMessage("Enter the admin password.", "#adminMessage");
      return;
    }

    try {
      const data = await apiRequest("/admin/login", {
        method: "POST",
        body: JSON.stringify({ password }),
      });
      setAuthToken(data.token);
      hideMessage("#adminMessage");
      showAdminContent();
    } catch (error) {
      showMessage(`Unable to sign in: ${error.message}`, "#adminMessage");
    }
  }

  if (isAdminSignedIn()) {
    showAdminContent();
  }

  loginButton.addEventListener("click", unlockAdmin);
  passwordInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter") unlockAdmin();
  });

  refreshButton.addEventListener("click", () => {
    hideMessage("#adminMessage");
    renderBookings();
  });

  clearButton.addEventListener("click", clearApprovedBookings);

  logoutButton.addEventListener("click", () => {
    setAuthToken(null);
    hideMessage("#adminMessage");
    window.location.reload();
  });
}

function init() {
  syncAdminUI();
  handleRequestPage();
  handleAdminPage();
}

document.addEventListener("DOMContentLoaded", init);
