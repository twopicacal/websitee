const express = require("express");
const path = require("path");
const fs = require("fs").promises;

const app = express();
const PORT = process.env.PORT || 3000;
const DATA_FILE = path.join(__dirname, "bookings.json");
const ADMIN_PASSWORD = "tropicaladmin";
const activeTokens = new Set();

async function ensureDataFile() {
  try {
    await fs.access(DATA_FILE);
  } catch (error) {
    await fs.writeFile(DATA_FILE, "[]", "utf8");
  }
}

async function readBookings() {
  await ensureDataFile();
  const raw = await fs.readFile(DATA_FILE, "utf8");
  return raw ? JSON.parse(raw) : [];
}

async function writeBookings(bookings) {
  await fs.writeFile(DATA_FILE, JSON.stringify(bookings, null, 2), "utf8");
}

function requireAdmin(req, res, next) {
  const authHeader = req.get("Authorization") || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : null;
  if (!token || !activeTokens.has(token)) {
    return res.status(401).json({ error: "Unauthorized" });
  }
  next();
}

app.use(express.json());
app.use(express.static(path.join(__dirname)));

app.post("/api/admin/login", (req, res) => {
  const { password } = req.body;
  if (password !== ADMIN_PASSWORD) {
    return res.status(401).json({ error: "Invalid password" });
  }
  const token = Math.random().toString(36).slice(2) + Date.now().toString(36);
  activeTokens.add(token);
  res.json({ token });
});

app.get("/api/bookings", requireAdmin, async (req, res) => {
  const bookings = await readBookings();
  res.json(bookings);
});

app.post("/api/bookings", async (req, res) => {
  const { name, email, day, notes } = req.body;
  if (!name || !email || !day) {
    return res.status(400).json({ error: "Name, email, and day are required." });
  }
  const bookings = await readBookings();
  const booking = {
    id: Date.now().toString(),
    name,
    email,
    day,
    notes: notes || "",
    status: "pending",
    sentToAdmin: true,
    sentAt: new Date().toISOString(),
    createdAt: new Date().toISOString(),
  };
  bookings.push(booking);
  await writeBookings(bookings);
  res.status(201).json(booking);
});

app.put("/api/bookings/:id/approve", requireAdmin, async (req, res) => {
  const bookings = await readBookings();
  const booking = bookings.find((item) => item.id === req.params.id);
  if (!booking) {
    return res.status(404).json({ error: "Booking not found." });
  }
  booking.status = "approved";
  await writeBookings(bookings);
  res.json(booking);
});

app.delete("/api/bookings/approved", requireAdmin, async (req, res) => {
  const bookings = await readBookings();
  const remaining = bookings.filter((booking) => booking.status !== "approved");
  await writeBookings(remaining);
  res.json({ success: true });
});

app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});
