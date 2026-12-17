import { generateKeyPairSync } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { keyPath } from './gate-git.mjs';

const pair = generateKeyPairSync('ed25519');
writeFileSync(keyPath, pair.privateKey.export({ type: 'pkcs8', format: 'pem' }), { flag: 'wx', mode: 0o600 });
writeFileSync(keyPath + '.pub', pair.publicKey.export({ type: 'spki', format: 'pem' }), { flag: 'wx' });
console.log('Created local signing key. Register only the .pub file with GitHub.');
