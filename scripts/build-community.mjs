// Writes the vault fingerprints into supabase/functions/community/index.ts, so the server function
// recognises exactly the vault contracts the website does: node scripts/build-community.mjs
// Each fingerprint is the keccak hash of the deployed code with the per-vault values (owner, token) blanked.
import { readFileSync, writeFileSync } from 'fs';
import { keccak256 } from 'viem';

const root = new URL('../', import.meta.url);
const list = [['eth', '0.5', 'artifact.json'], ['token', '0.5', 'artifact-token.json'], ['eth', '0.4', 'artifact-v0.4.json'], ['token', '0.4', 'artifact-token-v0.4.json']];
const rows = list.map(([kind, version, file]) => {
  const a = JSON.parse(readFileSync(new URL('contracts/' + file, root), 'utf8'));
  const code = a.deployedBytecode.toLowerCase(), chars = code.split('');
  const ranges = a.immutables.map(({ start, length }) => [start, length]);
  for (const [start, length] of ranges) for (let i = 2 + start * 2; i < 2 + (start + length) * 2; i++) chars[i] = '0';
  return `  { kind: '${kind}', version: '${version}', length: ${code.length}, hash: '${keccak256(chars.join(''))}', immutables: ${JSON.stringify(ranges)} as [number, number][] },`;
});
const file = new URL('supabase/functions/community/index.ts', root);
const src = readFileSync(file, 'utf8');
const start = src.indexOf('const VAULTS = ['), end = src.indexOf('/* __VAULTS_END__ */');
if (start < 0 || end < 0) throw new Error('VAULTS markers not found');
writeFileSync(file, src.slice(0, start) + 'const VAULTS = [\n' + rows.join('\n') + '\n];\n' + src.slice(end));
console.log('supabase/functions/community/index.ts:', rows.length, 'vault fingerprints');
