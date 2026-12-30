const crypto = require("node:crypto");
const net = require("node:net");

const digest = (value) => crypto.createHash("sha256").update(value).digest();

// Behind our Vercel proxies, req.ip is the proxy. They forward the visitor's IP
// together with a shared secret. Without a matching secret the header is ignored,
// because anyone can call the backend directly and set it.
const getClientIp = (req) => {
  const secret = process.env.PROXY_SHARED_SECRET;
  const sentSecret = req.headers?.["x-proxy-secret"];
  const sentIp = req.headers?.["x-client-ip"];

  if (
    secret &&
    typeof sentSecret === "string" &&
    crypto.timingSafeEqual(digest(sentSecret), digest(secret)) &&
    net.isIP(sentIp)
  ) {
    return sentIp;
  }

  return req.ip || req.socket?.remoteAddress || "unknown";
};

module.exports = getClientIp;
