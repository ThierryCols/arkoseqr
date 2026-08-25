# arkoseqr

> can I get arkose QR code without the damn app — yes.

Self-hosted generator for the Arkose+ gym check-in QR code, so you don't need
the mobile app. Reverse-engineered from the Android app; runs as a tiny static
page (works on GitHub Pages) that computes the rotating QR entirely in-browser.

## How the QR works

```
QR = `${gestixiId}-${SHA256hex( SALT + token + bucket + SALT )}-arkose+`
```

- `SALT` = `paH3tGeqmugkUT5Ls` (hardcoded in the app)
- `gestixiId` = your member id
- `token` = a long-lived per-user seed fetched once from the Meteor backend
- `bucket` = wall-clock time quantized to a 10-second window (`QRCODE_VALIDITY_DURATION_SEC`)

The seed is fetched once over Meteor DDP; after that the code is generated
locally, offline, with no backend calls. Verified against the server (the
stored `qrCodeTokens.arkose.hashed` equals `sha256(token)`).

## Layout

- `src/ddp.mjs` — minimal raw-DDP client (Meteor `/websocket`)
- `src/fetch-seed.mjs` — one-shot: log in with a resume token, fetch the seed
- `src/qr.mjs` — QR generator + `calibrate()` helper
- `src/show.mjs` — print candidate QR strings for the current instant
- `scripts/encrypt-seed.mjs` — encrypt the seed with a passphrase → `docs/seed.enc.json`
- `docs/` — the static page (passphrase-gated, in-browser AES-GCM decrypt + QR render)
- `secrets/` — gitignored: `config.json` (plaintext seed) and `seed.json`

## Usage

Fetch the seed (once):
```
ARKOSE_RESUME_TOKEN='<Meteor.loginToken>' node src/fetch-seed.mjs
```

Encrypt it for the web page:
```
PASSPHRASE='your-passphrase' node scripts/encrypt-seed.mjs
```

Test locally:
```
cd docs && python3 -m http.server 8787
# open http://127.0.0.1:8787/  → enter passphrase → live QR
# http://127.0.0.1:8787/?all   → calibration mode (all bucket candidates)
```

Deploy: commit everything in `docs/` (only the *encrypted* seed ships) and enable
GitHub Pages. The passphrase is never stored and never leaves your device.

## Security notes

- Only `docs/seed.enc.json` (ciphertext) is publishable. `secrets/` is gitignored.
- The passphrase gates decryption client-side (PBKDF2 + AES-GCM). Without it the
  published blob is useless.
- The seed grants only the ability to mint your check-in QR; rotate it via the
  app / `refreshQrCodeTokenByUserRequest` if ever exposed.
