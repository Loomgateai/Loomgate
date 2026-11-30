# Changelog

## Unreleased

### Added

- **$LOOM vaults.** The app and the connector work with token vaults that hold $LOOM (`0xD75AE454Af29F869f0dc96C94AC6886528C54C7F`). The vault contract is unchanged: `LoomgateTokenVault` already takes the token at creation. LOOM payments are given as `amount_loom`
- The home page explains what $LOOM is for, and that it is never needed to use a vault
- **USDG vaults.** A second contract, `LoomgateTokenVault`, follows the same rules as the ETH vault and pays in one token fixed at creation. The ETH contract is unchanged
- The app creates, opens, funds and manages ETH or USDG vaults, and shows both contract sources
- The connector reads the vault's currency; USDG payments are given as `amount_usdg`
- Optional **Connect wallet** window (Reown AppKit, WalletConnect) that links wallet apps, switched on by `walletConnectProjectId` in `docs/config.js`, with Robinhood Wallet listed first
- "Use another wallet" and "Disconnect"
- GitHub links in the header, the menu, the home page and the Contract page
- The Sub-processors page names the hosting and wallet window providers

### Fixed

- Transactions carry a gas limit worked out by the website. A wallet that chose too low a limit made vault creation run out of gas; if a wallet still does, the app says which limit to set
- Linked wallet apps also receive the gas limit as `gasLimit`
- A wallet that never answers a network change no longer leaves the app waiting: it watches the network, stops after a while and shows how to add the network by hand

## 0.2.0 (2026-11-28)

First public version.

### Included

- `LoomgateVault` contract: per-payment cap, daily limit, approval threshold, key expiry, approved payees, approval queue, pause and revoke
- Web app, simulator and network status page
- MCP connector and agent key tool
- Tests on local chains
- Continuous integration that rebuilds the committed files and runs the tests

### Known limits

- No independent security audit
- Not yet tested on Robinhood Chain itself
- ETH only: stablecoins and other tokens are not supported
