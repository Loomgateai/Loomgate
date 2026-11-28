# Security

**Status: the vault contracts and the connector are not independently audited yet.** They work with real ETH and USDG, so start with small amounts.

## Reporting a problem

Please do **not** open a public issue for anything that could put funds or keys at risk.

1. Open the [Security tab](https://github.com/Loomgateai/Loomgate/security) of this repository and choose **Report a vulnerability**.
2. If that button is not there, send a direct message to [@LoomgateAI](https://x.com/LoomgateAI) on X and ask for a private channel. Do not include details in a public post.

Tell us what you found, how to reproduce it on a local chain, and what could be lost. Please do not test against vaults or funds that are not yours.

## In scope

- `contracts/LoomgateVault.sol` and `contracts/LoomgateTokenVault.sol`
- The web app in `web/`
- The MCP connector and key tool in `agent/`

## Keys and secrets

- This repository must never contain a private key, recovery phrase or `.env` file. `*.key` and `.env*` are ignored by Git.
- `docs/config.js` is public. Never put a secret in it.
- If a key was ever committed, treat it as stolen: revoke the agent or move the funds at once. Deleting the file does not remove it from Git history.

## What the contracts do not protect against

- A stolen **owner** key gives full control of the vault.
- A stolen **agent** key can spend inside that agent's limits until the agent is revoked.
- A tricked agent can still pay an approved payee within the limits.
- A contract cannot check that goods or data were delivered.
- The issuer of USDG can pause transfers, freeze or wipe addresses and upgrade the token.
