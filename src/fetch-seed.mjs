// One-shot: authenticate to Arkose's Meteor DDP with a resume login token and
// fetch the persistent QR seed token. Run once; the seed is long-lived, so after
// this we never need the resume token again (unless the seed is rotated).
//
//   ARKOSE_RESUME_TOKEN=... node src/fetch-seed.mjs
//
// The resume token is read from the environment and never written to disk.
// Only the resulting seed is persisted, to secrets/seed.json (gitignored).
import { connectDDP } from './ddp.mjs';
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const URL = process.env.ARKOSE_DDP_URL || 'wss://plus.arkose.com/websocket';
const RESUME = process.env.ARKOSE_RESUME_TOKEN;
const VERSION = process.env.ARKOSE_APP_VERSION || '2.9.8';
if (!RESUME) { console.error('Set ARKOSE_RESUME_TOKEN'); process.exit(1); }

const ddp = await connectDDP(URL);
const login = await ddp.loginResume(RESUME);
console.log('logged in as userId:', login.id, '| token expires:', JSON.stringify(login.tokenExpires));

const res = await ddp.call('_users.createQrCodeTokenIfNotExists', [{ groupSlug: 'arkose', version: VERSION }]);
console.log('createQrCodeTokenIfNotExists ->', JSON.stringify(res, null, 2));

mkdirSync(join(root, 'secrets'), { recursive: true });
writeFileSync(join(root, 'secrets', 'seed.json'), JSON.stringify({ userId: login.id, result: res, fetchedAt: new Date().toISOString() }, null, 2));
console.log('\nsaved -> secrets/seed.json');
ddp.close();
process.exit(0);
