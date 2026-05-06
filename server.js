const net = require("net");
const https = require("https");
const http = require("http");

const TCP_PORT = process.env.TCP_PORT || 9100;
const LOVABLE_API_URL = process.env.LOVABLE_API_URL || "";
const KDS_TOKEN = process.env.KDS_TOKEN || "";
const STATION_NAME = process.env.STATION_NAME || "Kitchen";

// ─── ESC/POS Parser ───────────────────────────────────────────────────────────

function parseEscPos(buffer) {
  const lines = [];
  let current = "";
  let i = 0;

  while (i < buffer.length) {
    const byte = buffer[i];

    if (byte === 0x1b) {
      // ESC command — skip ESC + next byte
      i += 2;
    } else if (byte === 0x1d) {
      // GS command — skip GS + next byte
      i += 2;
    } else if (byte === 0x0a) {
      // Line feed — end of line
      const trimmed = current.trim();
      if (trimmed.length > 0) lines.push(trimmed);
      current = "";
      i++;
    } else if (byte === 0x0d) {
      // Carriage return — skip
      i++;
    } else if (byte >= 0x20 || byte === 0x09) {
      // Printable ASCII or tab
      current += String.fromCharCode(byte);
      i++;
    } else {
      // Other control character — skip
      i++;
    }
  }

  // Catch any remaining text
  const trimmed = current.trim();
  if (trimmed.length > 0) lines.push(trimmed);

  return lines;
}

// ─── Order Extractor ──────────────────────────────────────────────────────────

function extractOrder(lines) {
  let orderNumber = `Order-${Date.now() % 10000}`;
  const items = [];

  const orderRegex = /(?:order|table|#)\s*[:\-]?\s*(\w+)/i;
  const itemRegex = /^(\d+)\s*[xX×]\s*(.+)/;
  const altItemRegex = /^(\d+)\s+(.+)/;
  const separatorRegex = /^[-=*]+$/;

  for (const line of lines) {
    if (orderRegex.test(line)) {
      orderNumber = line;
      continue;
    }

    const itemMatch = line.match(itemRegex) || line.match(altItemRegex);
    if (itemMatch) {
      items.push({
        quantity: itemMatch[1],
        name: itemMatch[2].trim(),
        modifiers: "",
      });
    } else if (line.length > 2 && !separatorRegex.test(line)) {
      items.push({ quantity: "1", name: line, modifiers: "" });
    }
  }

  return { orderNumber, items };
}

// ─── HTTP POST to Lovable ─────────────────────────────────────────────────────

function postToLovable(orderNumber, items) {
  if (!LOVABLE_API_URL) {
    console.error("[ERROR] LOVABLE_API_URL env variable not set");
    return;
  }

  const payload = JSON.stringify({
    token: KDS_TOKEN,
    orderNumber,
    stationName: STATION_NAME,
    items,
  });

  const url = new URL(LOVABLE_API_URL);
  const isHttps = url.protocol === "https:";
  const lib = isHttps ? https : http;

  const options = {
    hostname: url.hostname,
    port: url.port || (isHttps ? 443 : 80),
    path: url.pathname,
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Content-Length": Buffer.byteLength(payload),
    },
  };

  const req = lib.request(options, (res) => {
    console.log(`[OK] Order forwarded: ${orderNumber} (HTTP ${res.statusCode})`);
  });

  req.on("error", (err) => {
    console.error(`[ERROR] Failed to forward order: ${err.message}`);
  });

  req.write(payload);
  req.end();
}

// ─── TCP Server ───────────────────────────────────────────────────────────────

const server = net.createServer((socket) => {
  const addr = `${socket.remoteAddress}:${socket.remotePort}`;
  console.log(`[+] Connection from ${addr}`);

  const chunks = [];

  socket.on("data", (chunk) => {
    chunks.push(chunk);
  });

  socket.on("end", () => {
    const buffer = Buffer.concat(chunks);
    if (buffer.length === 0) return;

    console.log(`[DATA] Received ${buffer.length} bytes from ${addr}`);

    const lines = parseEscPos(buffer);
    console.log(`[PARSED] ${lines.length} lines:`, lines);

    const { orderNumber, items } = extractOrder(lines);
    console.log(`[ORDER] ${orderNumber} — ${items.length} items`);

    postToLovable(orderNumber, items);
  });

  socket.on("error", (err) => {
    console.error(`[SOCKET ERROR] ${addr}: ${err.message}`);
  });
});

server.listen(TCP_PORT, "0.0.0.0", () => {
  console.log(`╔════════════════════════════════════════╗`);
  console.log(`║        KDS TCP Bridge — Running        ║`);
  console.log(`╚════════════════════════════════════════╝`);
  console.log(`  TCP Port    : ${TCP_PORT}`);
  console.log(`  Station     : ${STATION_NAME}`);
  console.log(`  Lovable URL : ${LOVABLE_API_URL || "(not set)"}`);
  console.log(`  Token       : ${KDS_TOKEN ? "****" + KDS_TOKEN.slice(-4) : "(not set)"}`);
  console.log(`────────────────────────────────────────`);
});

server.on("error", (err) => {
  console.error(`[SERVER ERROR] ${err.message}`);
});

// ─── Health check HTTP server (required by Railway/Render) ───────────────────

const healthPort = process.env.PORT || 3000;
http.createServer((req, res) => {
  res.writeHead(200);
  res.end(JSON.stringify({
    status: "ok",
    service: "KDS TCP Bridge",
    station: STATION_NAME,
    tcpPort: TCP_PORT,
  }));
}).listen(healthPort, () => {
  console.log(`  Health check : http://0.0.0.0:${healthPort}`);
});
