// compiles contracts/LoomgateVault.sol into contracts/artifact.json (used by the site, the connector and the tests)
const solc = require('solc'), fs = require('fs'), path = require('path');
const contracts = path.join(__dirname, '..', 'contracts');
const file = path.join(contracts, 'LoomgateVault.sol');
const input = { language: 'Solidity', sources: { 'LoomgateVault.sol': { content: fs.readFileSync(file, 'utf8') } },
  settings: { optimizer: { enabled: true, runs: 200 }, evmVersion: 'paris', viaIR: false,
    outputSelection: { '*': { '*': ['abi', 'evm.bytecode.object', 'evm.deployedBytecode.object', 'evm.deployedBytecode.immutableReferences', 'evm.gasEstimates'] } } } };
const out = JSON.parse(solc.compile(JSON.stringify(input)));
for (const e of out.errors || []) console.log(e.formattedMessage);
if ((out.errors || []).some(e => e.severity === 'error')) process.exit(1);
const c = out.contracts['LoomgateVault.sol'].LoomgateVault;
const art = { contract: 'LoomgateVault', compiler: solc.version(), settings: { optimizer: 200, evmVersion: 'paris' }, abi: c.abi,
  bytecode: '0x' + c.evm.bytecode.object, deployedBytecode: '0x' + c.evm.deployedBytecode.object,
  immutables: Object.values(c.evm.deployedBytecode.immutableReferences || {}).flat() };
fs.writeFileSync(path.join(contracts, 'artifact.json'), JSON.stringify(art));
console.log('deployed size', (art.deployedBytecode.length - 2) / 2, 'bytes (limit 24576); init', (art.bytecode.length - 2) / 2, '; immutables', art.immutables.length);
