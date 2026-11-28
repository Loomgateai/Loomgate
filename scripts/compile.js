// compiles the two vault contracts into JSON files used by the site, the connector and the tests:
//   contracts/LoomgateVault.sol      (pays in ETH)            -> contracts/artifact.json
//   contracts/LoomgateTokenVault.sol (pays in one ERC-20)     -> contracts/artifact-token.json
// each file is compiled on its own, so changing one never changes the bytecode of the other
const solc = require('solc'), fs = require('fs'), path = require('path');
const contracts = path.join(__dirname, '..', 'contracts');
function compile(name, outFile) {
  const input = { language: 'Solidity', sources: { [name + '.sol']: { content: fs.readFileSync(path.join(contracts, name + '.sol'), 'utf8') } },
    settings: { optimizer: { enabled: true, runs: 200 }, evmVersion: 'paris', viaIR: false,
      outputSelection: { '*': { '*': ['abi', 'evm.bytecode.object', 'evm.deployedBytecode.object', 'evm.deployedBytecode.immutableReferences', 'evm.gasEstimates'] } } } };
  const out = JSON.parse(solc.compile(JSON.stringify(input)));
  for (const e of out.errors || []) console.log(e.formattedMessage);
  if ((out.errors || []).some(e => e.severity === 'error')) process.exit(1);
  const c = out.contracts[name + '.sol'][name];
  const art = { contract: name, compiler: solc.version(), settings: { optimizer: 200, evmVersion: 'paris' }, abi: c.abi,
    bytecode: '0x' + c.evm.bytecode.object, deployedBytecode: '0x' + c.evm.deployedBytecode.object,
    immutables: Object.values(c.evm.deployedBytecode.immutableReferences || {}).flat() };
  fs.writeFileSync(path.join(contracts, outFile), JSON.stringify(art));
  console.log(name, 'deployed size', (art.deployedBytecode.length - 2) / 2, 'bytes (limit 24576); init', (art.bytecode.length - 2) / 2, '; immutables', art.immutables.length);
}
compile('LoomgateVault', 'artifact.json');
compile('LoomgateTokenVault', 'artifact-token.json');
