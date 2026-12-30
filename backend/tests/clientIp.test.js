const assert = require("node:assert/strict");
const getClientIp = require("../src/utils/clientIp");

const request = (headers) => ({ headers, ip: "10.0.0.1", socket: {} });
const forwarded = (secret, ip = "203.0.113.7") =>
  request({ "x-proxy-secret": secret, "x-client-ip": ip });

delete process.env.PROXY_SHARED_SECRET;
assert.equal(getClientIp(forwarded("anything")), "10.0.0.1");

process.env.PROXY_SHARED_SECRET = "s".repeat(32);
assert.equal(getClientIp(forwarded("s".repeat(32))), "203.0.113.7");
assert.equal(getClientIp(forwarded("wrong")), "10.0.0.1");
assert.equal(getClientIp(forwarded("s".repeat(32), "not-an-ip")), "10.0.0.1");
assert.equal(getClientIp(request({})), "10.0.0.1");

console.log("Client IP tests passed.");
