// Encrypt secrets/config.json into docs/seed.enc.json using a passphrase.
// Uses Web Crypto (globalThis.crypto.subtle) so the format is byte-identical to
// what the browser decrypts. The passphrase is read from a hidden prompt (or the
// PASSPHRASE env var) and never stored.
//
//   node scripts/encrypt-seed.mjs           # prompts for passphrase (hidden)
//   PASSPHRASE='...' node scripts/encrypt-seed.mjs
//
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const subtle = globalThis.crypto.subtle;
const b64 = (buf) => Buffer.from(buf).toString('base64');
const ITER = 600000;

// Passphrase from env, or a hidden interactive prompt (nothing echoed / logged).
function promptHidden(q) {
  return new Promise((resolve) => {
    process.stdout.write(q);
    const stdin = process.stdin;
    const wasRaw = stdin.isRaw;
    stdin.setRawMode?.(true);
    stdin.resume();
    let buf = '';
    const onData = (ch) => {
      const code = ch[0];
      if (code === 0x0a || code === 0x0d || code === 0x04) { // enter / EOF
        stdin.setRawMode?.(wasRaw); stdin.pause(); stdin.removeListener('data', onData);
        process.stdout.write('\n'); resolve(buf);
      } else if (code === 0x03) { // ctrl-C
        process.stdout.write('\n'); process.exit(1);
      } else if (code === 0x7f || code === 0x08) { // backspace
        buf = buf.slice(0, -1);
      } else {
        buf += ch.toString('utf8');
      }
    };
    stdin.on('data', onData);
  });
}

const passphrase = process.env.PASSPHRASE || await promptHidden('New passphrase (hidden): ');
if (!passphrase) { console.error('Empty passphrase'); process.exit(1); }

const cfg = JSON.parse(readFileSync(join(root, 'secrets', 'config.json'), 'utf8'));
const payload = JSON.stringify({ gestixiId: cfg.gestixiId, token: cfg.token, strategy: cfg.strategy || 'nextBoundarySec' });

const salt = crypto.getRandomValues(new Uint8Array(16));
const iv = crypto.getRandomValues(new Uint8Array(12));
const baseKey = await subtle.importKey('raw', new TextEncoder().encode(passphrase), 'PBKDF2', false, ['deriveKey']);
const key = await subtle.deriveKey(
  { name: 'PBKDF2', salt, iterations: ITER, hash: 'SHA-256' },
  baseKey, { name: 'AES-GCM', length: 256 }, false, ['encrypt']
);
const ct = await subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(payload));

mkdirSync(join(root, 'docs'), { recursive: true });
const out = { v: 1, kdf: { name: 'PBKDF2', hash: 'SHA-256', iterations: ITER, salt: b64(salt) }, cipher: 'AES-GCM', iv: b64(iv), ct: b64(ct) };
writeFileSync(join(root, 'docs', 'seed.enc.json'), JSON.stringify(out, null, 2));
console.log('wrote docs/seed.enc.json (ciphertext only — safe to commit/publish)');
