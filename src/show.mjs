import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { bucketVariants, qrForBucket, generateQR } from './qr.mjs';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const cfg = JSON.parse(readFileSync(join(root, 'secrets', 'config.json'), 'utf8'));
const now = Date.now();
console.log('now:', now, '(' + new Date(now).toISOString() + ')  gestixiId:', cfg.gestixiId);
console.log('\nCandidate QR strings for THIS instant (compare against the app):');
const v = bucketVariants(now);
for (const [s, b] of Object.entries(v)) {
  console.log(`  ${s.padEnd(18)} bucket=${String(b).padEnd(13)} -> ${qrForBucket(b, cfg)}`);
}
console.log('\nprimary ->', generateQR(cfg).qr);
