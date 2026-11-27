import crypto from "crypto";

console.log("==========================================");
console.log("  AIR-TIGHT SECURITY CRYPTO VERIFICATION");
console.log("==========================================");

const secret = "e74f8812c8b846e9df528cbba3c14a2f913d7d42cf38a4fa1492b952a127f804";

function createSessionToken(payload, durationMs = 7 * 24 * 60 * 60 * 1000) {
  const sessionData = {
    ...payload,
    exp: Date.now() + durationMs,
  };
  const encodedData = Buffer.from(JSON.stringify(sessionData)).toString("base64url");
  const signature = crypto.createHmac("sha256", secret).update(encodedData).digest("base64url");
  return `${encodedData}.${signature}`;
}

function verifySessionToken(token) {
  if (!token || typeof token !== "string") return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encodedData, signature] = parts;
  try {
    const expectedSig = crypto.createHmac("sha256", secret).update(encodedData).digest("base64url");
    const sigBuffer = Buffer.from(signature);
    const expectedBuffer = Buffer.from(expectedSig);
    if (sigBuffer.length !== expectedBuffer.length) return null;
    if (!crypto.timingSafeEqual(sigBuffer, expectedBuffer)) return null;

    const jsonStr = Buffer.from(encodedData, "base64url").toString("utf8");
    const payload = JSON.parse(jsonStr);
    if (!payload.exp || Date.now() > payload.exp) return null;
    return payload;
  } catch {
    return null;
  }
}

// Test 1: Normal Generation & Verification
const payload = { role: "owner", slug: "target-library", username: "owner" };
const token = createSessionToken(payload);
const verified = verifySessionToken(token);
if (verified && verified.role === "owner" && verified.slug === "target-library") {
  console.log("✓ Test 1 Passed: Valid session token signed and verified.");
} else {
  console.error("✗ Test 1 Failed!");
  process.exit(1);
}

// Test 2: Tampered Token
const [encoded, sig] = token.split(".");
const tamperedToken = `${encoded}A.${sig}`;
const tamperedResult = verifySessionToken(tamperedToken);
if (tamperedResult === null) {
  console.log("✓ Test 2 Passed: Tampered payload rejected by HMAC-SHA256 signature.");
} else {
  console.error("✗ Test 2 Failed!");
  process.exit(1);
}

// Test 3: Forged Signature
const fakeSig = crypto.createHmac("sha256", "wrong-secret").update(encoded).digest("base64url");
const fakeToken = `${encoded}.${fakeSig}`;
const fakeResult = verifySessionToken(fakeToken);
if (fakeResult === null) {
  console.log("✓ Test 3 Passed: Forged signature rejected (constant-time verification).");
} else {
  console.error("✗ Test 3 Failed!");
  process.exit(1);
}

// Test 4: Expired Token
const expiredToken = createSessionToken(payload, -5000);
const expiredResult = verifySessionToken(expiredToken);
if (expiredResult === null) {
  console.log("✓ Test 4 Passed: Expired token rejected.");
} else {
  console.error("✗ Test 4 Failed!");
  process.exit(1);
}

console.log("==========================================");
console.log("  ALL TESTS PASSED WITH 100% SUCCESS");
console.log("==========================================");
