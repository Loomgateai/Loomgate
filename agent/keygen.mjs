#!/usr/bin/env node
/* Loomgate key tool: makes a new key for ONE agent and writes it to a file.
   Only the address is printed. Nothing is sent anywhere.
   Use:  node keygen.mjs agent.key                                           */
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';

const target = process.argv[2];
if (!target || target.startsWith('-')) {
  console.error('Use: node keygen.mjs <new-key-file>      for example: node keygen.mjs agent.key');
  process.exit(2);
}
const file = resolve(target);
const key = generatePrivateKey();
try {
  writeFileSync(file, key + '\n', { flag: 'wx', mode: 0o600 });   // never overwrites
} catch (e) {
  console.error(e.code === 'EEXIST' ? `${file} already exists. Choose another name: an existing key is never overwritten.` : `Could not write ${file}: ${e.code || e.message}`);
  process.exit(1);
}
console.log(`Key written to: ${file}`);
console.log(`Agent address:  ${privateKeyToAccount(key).address}`);
console.log('Add this address under Agents in the app. Keep the file private and never paste its content into a chat.');
