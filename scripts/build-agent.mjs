// bundles the connector and the key tool into single files the website serves (web/static/agent/)
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { build } from 'esbuild';
const root = fileURLToPath(new URL('..', import.meta.url)), agent = path.join(root, 'agent');
const art = JSON.parse(fs.readFileSync(path.join(root, 'contracts', 'artifact.json')));
fs.writeFileSync(path.join(agent, 'vault.generated.mjs'),
  `// generated from LoomgateVault.sol (solc ${art.compiler})\nexport const ABI = ${JSON.stringify(art.abi)};\nexport const DEPLOYED_BYTECODE = '${art.deployedBytecode}';\nexport const IMMUTABLES = ${JSON.stringify(art.immutables)};\n`);
const out = path.join(root, 'web', 'static', 'agent');
fs.mkdirSync(path.join(out, 'source'), { recursive: true });
for (const [entry, name] of [['server.mjs', 'loomgate-mcp.mjs'], ['keygen.mjs', 'keygen.mjs']]) {
  await build({ entryPoints: [path.join(agent, entry)], outfile: path.join(out, name), bundle: true, platform: 'node', format: 'esm', target: 'node18',
    legalComments: 'eof', charset: 'utf8', absWorkingDir: root,
    // some bundled packages are CommonJS and ask for require()
    banner: { js: "import { createRequire as __lgRequire } from 'node:module';\nconst require = __lgRequire(import.meta.url);" } });
  fs.copyFileSync(path.join(agent, entry), path.join(out, 'source', entry));
}
fs.copyFileSync(path.join(agent, 'vault.generated.mjs'), path.join(out, 'source', 'vault.generated.mjs'));
for (const f of fs.readdirSync(out)) if (fs.statSync(path.join(out, f)).isFile()) console.log(f, fs.statSync(path.join(out, f)).size);
