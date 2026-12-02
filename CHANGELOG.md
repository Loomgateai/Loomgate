# Changelog

## Unreleased

### Added

- **Spending reports.** A Reports tab reads the vault's whole request history from the chain and totals paid requests by agent, by payee and by month, in the browser
- **CSV export** of every request: id, time, agent, payee, amount, currency, status and note. Cells that a spreadsheet would run as a formula are escaped
- **Rule templates** when adding an agent: research, compute and strict starting points for ETH, USDG and LOOM vaults, with every figure editable
- A **verified payee directory** in the Payees tab, filled from `verifiedPayees` in `docs/config.js`. It starts empty and only shows entries with a valid address
- **Vault contracts v0.5** (`LoomgateVault` VERSION 3, `LoomgateTokenVault` VERSION 2), for vaults created from now on:
  - **Daily caps per payee.** `setPayeeLimit(payee, dailyCap)` caps what one payee can receive per UTC day, whichever agent pays. 0 removes the cap. Payments count from the moment a cap is set
  - **Two-person approval.** `setCoApprover(who, above)` names a second person. Above that amount a payment always waits, even under the agent's own threshold, and is paid only once the owner and the co-approver have both called `approve`. Either of them can reject. Any change to the co-approver or the amount voids signatures already given. An agent key can never be the co-approver, and the co-approver can never become an agent
  - New views `getPayeeLimits()` and `getApproval(id)`, and the errors `OverPayeeLimit` and `NotApprover`
- The app and the connector still recognise vaults made with the v0.4 contracts (kept in `contracts/artifact-v0.4.json` and `contracts/artifact-token-v0.4.json`). Those vaults keep working as before; the two new features need a new vault
- `test/v05.mjs`: tests for both features on the ETH and the token vault

### Known limits

- The v0.5 contracts have not had an independent security audit, like the versions before them

## 0.4.0 (2026-11-30)

### Added

- **$LOOM vaults.** The app and the connector work with token vaults that hold $LOOM (`0xD75AE454Af29F869f0dc96C94AC6886528C54C7F`). The vault contract is unchanged: `LoomgateTokenVault` already takes the token at creation. LOOM payments are given as `amount_loom`
- The home page explains what $LOOM is for, and that it is never needed to use a vault

## 0.3.1 (2026-11-30)

### Changed

- loomgate.run lists the $LOOM contract address, the explorer link and the GitHub repository as plain HTML, for readers that do not run JavaScript

## 0.3.0 (2026-11-30)

### Added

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
