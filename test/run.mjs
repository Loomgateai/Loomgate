// runs every test file in turn: node test/run.mjs
// All of them use throwaway chains on this machine. Nothing touches a real network.
import { spawnSync } from 'child_process';
import { fileURLToPath } from 'url';
const files = [
  ['contract.mjs', 'vault rules'],
  ['hostile.mjs', 'hostile contracts and random actions'],
  ['token.mjs', 'token vault rules, awkward tokens and a match with the ETH vault'],
  ['v05.mjs', 'per-payee caps and two-person approval'],
  ['simulator.mjs', 'website simulator matches the contract'],
  ['pages.mjs', 'examples on the category pages'],
  ['connector.mjs', 'MCP connector']
];
const failed = [];
for (const [file, label] of files) {
  console.log(`\n=== ${label} (${file}) ===`);
  const r = spawnSync(process.execPath, [fileURLToPath(new URL(file, import.meta.url))], { stdio: 'inherit' });
  if (r.status !== 0) failed.push(file);
}
console.log(failed.length ? `\nFAILED: ${failed.join(', ')}` : '\nAll test files passed.');
process.exit(failed.length ? 1 : 0);
