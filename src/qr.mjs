// Arkose+ check-in QR generator.
//
// Reverse-engineered from the Android app (Hermes bundle, fn `computeQrCodeString`):
//   QR = `${gestixiId}-${SHA256hex(SALT + token + bucket + SALT)}-arkose+`
// where `bucket` is wall-clock time quantized to a QRCODE_VALIDITY_DURATION_SEC
// (=10s) window. The exact numeric form of `bucket` (current window vs next
// boundary; seconds vs index vs ms) is the one thing not 100% pinned from the
// bytecode — `calibrate()` below resolves it from a single real reference QR.
import crypto from 'node:crypto';

export const SALT = 'paH3tGeqmugkUT5Ls';
export const WINDOW_SEC = 10;
export const SUFFIX = '-arkose+';

export const sha256hex = (s) => crypto.createHash('sha256').update(s, 'utf8').digest('hex');

// All plausible bucket encodings for a given instant.
export function bucketVariants(nowMs = Date.now()) {
  const idx = Math.floor(nowMs / (WINDOW_SEC * 1000)); // # of 10s windows since epoch
  return {
    curStartSec: idx * WINDOW_SEC,            // current window start, unix seconds (mult of 10)
    nextBoundarySec: (idx + 1) * WINDOW_SEC,  // next boundary, unix seconds (== computeQrcodeRemainingTime arr[0])
    windowIndex: idx,                         // raw window index
    curStartMs: idx * WINDOW_SEC * 1000,      // current window start, ms
    curStartSecStr: String(idx * WINDOW_SEC), // explicit string form
  };
}

export function qrForBucket(bucket, { gestixiId, token }) {
  return `${gestixiId}-${sha256hex(SALT + token + bucket + SALT)}${SUFFIX}`;
}

// Generate the QR using the chosen bucket strategy (default = our primary hypothesis).
export function generateQR(cfg, { nowMs = Date.now(), strategy = cfg.strategy || 'nextBoundarySec' } = {}) {
  const bucket = bucketVariants(nowMs)[strategy];
  return { qr: qrForBucket(bucket, cfg), bucket, strategy, expiresInMs: (Math.floor(nowMs / 10000) + 1) * 10000 - nowMs };
}

// Given a real QR string captured from the app at ~capturedAtMs, find which
// (strategy, window offset) reproduces it. Locks the algorithm definitively.
export function calibrate(realQr, capturedAtMs, cfg, { slackWindows = 3 } = {}) {
  const strategies = Object.keys(bucketVariants());
  for (let d = -slackWindows; d <= slackWindows; d++) {
    const t = capturedAtMs + d * WINDOW_SEC * 1000;
    const v = bucketVariants(t);
    for (const s of strategies) {
      if (qrForBucket(v[s], cfg) === realQr) return { strategy: s, windowOffset: d, bucket: v[s] };
    }
  }
  return null;
}
