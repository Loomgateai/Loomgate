<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/logo-dark.svg">
  <img src="assets/logo-light.svg" alt="Loomgate" width="320">
</picture>

<h3>Give your agent a budget, not your wallet.</h3>

<p>Spending rules for AI agents on Robinhood Chain: a vault you own, a web app, and an MCP connector.</p>

<p>
  <a href="https://loomgate.run"><b>loomgate.run</b></a> ·
  <a href="https://loomgate.run/docs/"><b>Docs</b></a> ·
  <a href="https://loomgate.run/#/community">Community</a> ·
  <a href="#quick-start-in-codespaces">Quick start</a> ·
  <a href="#using-the-vault">Use the vault</a> ·
  <a href="#connect-an-ai-agent">Connect an agent</a> ·
  <a href="#smart-contract">Contract</a> ·
  <a href="#deploy">Deploy</a> ·
  <a href="https://x.com/LoomgateAI">X @LoomgateAI</a>
</p>

<p>
  <a href="https://github.com/Loomgateai/Loomgate/actions/workflows/ci.yml"><img src="https://github.com/Loomgateai/Loomgate/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <img src="https://img.shields.io/badge/license-MIT-111110" alt="License: MIT">
  <img src="https://img.shields.io/badge/Solidity-0.8.28-111110" alt="Solidity 0.8.28">
  <img src="https://img.shields.io/badge/Node.js-22%2B-111110" alt="Node.js 22 or newer">
  <img src="https://img.shields.io/badge/Robinhood_Chain-4663-111110" alt="Robinhood Chain, chain ID 4663">
  <img src="https://img.shields.io/badge/MCP-connector-111110" alt="MCP connector">
  <img src="https://img.shields.io/badge/audit-not_yet-111110" alt="Independent audit not done yet">
</p>

<p>
  <a href="https://codespaces.new/Loomgateai/Loomgate"><img src="https://github.com/codespaces/badge.svg" alt="Open in GitHub Codespaces"></a>
</p>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/banner-dark.svg">
  <img src="assets/banner-light.svg" alt="Loomgate. Give your agent a budget, not your wallet. Agents connect to a Loomgate vault with spending limits, approved payees and human approval, and the vault pays data, compute, software and suppliers." width="100%">
</picture>

</div>

**Status:** built for real ETH and USDG on Robinhood Chain mainnet. The contracts and connector are not independently audited yet (it is on the [roadmap](#status-and-roadmap)). Payments cannot be reversed, so start with a small amount. See [Security](#security).

---

## Contents

- [What is Loomgate](#what-is-loomgate)
- [How it works](#how-it-works)
- [Features](#features)
- [Screenshots](#screenshots)
- [Quick start in Codespaces](#quick-start-in-codespaces)
- [Run it on your computer](#run-it-on-your-computer)
- [Using the vault](#using-the-vault)
- [Connect an AI agent](#connect-an-ai-agent)
- [Smart contract](#smart-contract)
- [Verify it yourself](#verify-it-yourself)
- [Network](#network)
- [Configuration](#configuration)
- [Deploy](#deploy)
- [Development](#development)
- [Project structure](#project-structure)
- [Security](#security)
- [Status and roadmap](#status-and-roadmap)
- [FAQ](#faq)
- [License and credits](#license-and-credits)

---

## What is Loomgate

AI agents can now decide to buy things: data, machine time, software seats, supplies. Handing an agent a funded wallet means one wrong step, one runaway loop or one hidden instruction on a web page can empty it.

Loomgate puts a **vault** between the agent and your money.

| | Agent with its own funded wallet | Agent with a Loomgate vault |
| --- | --- | --- |
| Who can be paid | Any address | Only payees you approved |
| How much | Everything in the wallet | A cap per payment and per day |
| Large purchases | Sent immediately | Wait for your signature |
| Stopping it | Move the funds in time | Revoke one agent, or pause everything |
| Who enforces the rules | The prompt | The smart contract |

Each person deploys **their own vault**, holding either ETH or USDG. A vault has no administrator, no upgrade switch and takes no fee. Loomgate holds no key to your vault. You pay only network fees.

The vault cannot judge whether a purchase is a good idea, and it cannot check that goods or data arrive. It checks **who** is paid, **how much**, and **who must agree**.

## How it works

```mermaid
flowchart LR
  A1["Claude + MCP connector"] -- "requests, with the agent key" --> V
  A2["Your own program"] -- "requests, with its agent key" --> V
  O["You, the owner<br/>(your wallet)"] -- "rules, approve, pause, withdraw" --> V
  V[("Your vault<br/>on Robinhood Chain")] -- "ETH or USDG, only within the rules" --> P["Approved payees"]
```

1. **Connect.** Connect a wallet and deploy your own vault. You are its only owner.
2. **Set rules.** Add an agent by its own address. Set the largest single payment, the daily total, an approval threshold and an optional expiry. List approved payees.
3. **Let it buy.** The agent asks the vault to pay. The contract checks every request.
4. **Approve the big ones.** Anything above your threshold waits until you approve or reject it.
5. **Oversee.** Every accepted request stays on-chain. Revoke one agent or pause the vault at any time.

One request, step by step:

```mermaid
sequenceDiagram
  participant Agent
  participant Vault as Your vault
  participant Owner
  participant Payee
  Agent->>Vault: requestPayment(payee, amount, memo)
  alt a rule is broken
    Vault-->>Agent: refused, nothing recorded, nothing sent
  else amount is at or below the approval threshold
    Vault->>Payee: sends the payment
    Vault-->>Agent: Paid
  else amount is above the threshold
    Vault-->>Agent: Pending
    Owner->>Vault: approve(id) or reject(id)
    Vault->>Payee: pays if approved and the rules still pass
  end
```

## Features

**Vault contracts**
- One vault holds one currency: ETH, or USDG (a dollar stablecoin issued by Paxos)
- Per-agent limits: single payment, daily total (resets 00:00 UTC), approval threshold, expiry
- Approved payee list, shared by the agents of one vault
- Approval queue with at most 10 waiting requests per agent
- Revoke an agent (its waiting requests can no longer be approved) or pause every payment
- Owner-only withdrawal, and rescue of tokens sent by mistake
- No administrator, no proxy, no fee

**Web app**
- Create or open an ETH or USDG vault, deposit and withdraw
- Tabs for Overview, Agents, Payees, Approvals and Activity, plus a Request tab for the agent account
- A **simulator** that applies the same checks without a wallet or network
- Network page with a live status card for Robinhood Chain
- Ten pages on what an agent can pay for, each with a worked example
- Guides, use cases, FAQ, risk disclosure and legal pages
- Works on phones, including inside a wallet's built-in browser

**Agent connector (MCP)**
- Three tools: read the rules, request a payment, check a request
- Holds only the agent key, and cannot change rules or approve anything
- Refuses to act on any chain other than Robinhood Chain, or on a contract that is not a Loomgate vault
- Does nothing until `LOOMGATE_NETWORK=mainnet` is set on purpose

## Screenshots

| Home page | One vault in the middle |
| --- | --- |
| <img src="assets/screenshots/home.png" alt="Home page: AI agents can buy. Loomgate sets the rules." width="100%"> | <img src="assets/screenshots/vault-flow.png" alt="Diagram of agents connected to one vault and then to services" width="100%"> |
| **How it works** | **A worked example** |
| <img src="assets/screenshots/how-it-works.png" alt="Five steps shown as blocks: Connect, Rules, Buy, Approve, Oversee" width="100%"> | <img src="assets/screenshots/category.png" alt="Worked example showing each check the vault makes on a payment" width="100%"> |

<details>
<summary><b>Simulator and app</b></summary>

<br>

<img src="assets/screenshots/simulator.png" alt="Simulator with rule sliders, agent actions, an approval queue and a result log" width="100%">

<sub>The simulator. No network and no funds are involved.</sub>

<img src="assets/screenshots/app-overview.png" alt="App overview with vault balance, status, deposit, withdraw and emergency stop" width="100%">

<sub>The app's Overview tab, captured against a local test chain. The balance shown is test data.</sub>

</details>

## Quick start in Codespaces

No installation needed. Everything runs in your browser.

1. Press **Open in GitHub Codespaces** at the top of this page, or use **Code → Codespaces → Create codespace on main**.
2. Wait until setup finishes. The dev container installs Node.js 22 and the dependencies.
3. The site starts on port **8000** and opens in a preview. If it does not, run `npm start`, open the **Ports** tab and open port 8000.
4. Run the tests whenever you like:

```bash
npm test
```

After changing anything in `web/`, rebuild and refresh the preview:

```bash
npm run build
```

> Codespaces has a monthly free allowance on personal accounts. Stop the codespace when you are done.

## Run it on your computer

You need **Python 3** to build and serve the site, and **Node.js 22 or newer** for the contract tools, connector and tests.

```bash
git clone https://github.com/Loomgateai/Loomgate.git loomgate
cd loomgate
npm ci
npm start          # http://localhost:8000
```

## Using the vault

Try the [simulator](https://loomgate.run/#/simulator) first. It needs no wallet.

**You need:** a wallet that supports Robinhood Chain or can add a custom EVM network, and a small amount of ETH on Robinhood Chain for fees. A USDG vault also needs some USDG.

**Connecting a wallet.** Without extra setup the app uses the browser's own wallet (an extension, or a wallet app's built-in browser). Add a free Reown Project ID to [`docs/config.js`](docs/config.js) and the app also offers a **Connect wallet** window that links wallet apps through WalletConnect:

1. Create a project at <https://dashboard.reown.com>.
2. Add your domain to the project's allowed domains.
3. Put the Project ID in `walletConnectProjectId` and commit.

The window lists wallets that [Reown's registry](https://reown.com) marks as supporting Robinhood Chain, with Robinhood Wallet added at the top (set in [`web/vendor/wc-entry.js`](web/vendor/wc-entry.js); the registry does not list the chain for it yet).

If a wallet does not answer a network change, the app stops waiting and shows the network details to add by hand.

| Step | Where | What to do |
| --- | --- | --- |
| 1 | App | Connect the wallet and switch to Robinhood Chain (chain ID `4663`) |
| 2 | App | Pick ETH or USDG, create the vault, confirm the risk notice, and **save the vault address** |
| 3 | Payees | Approve one payee. A second account of your own is a good first target |
| 4 | Agents | Add the agent's address with tiny limits |
| 5 | Overview | Deposit a very small amount |
| 6 | Request | Switch the wallet to the agent account. Send one payment below and one above the threshold |
| 7 | Approvals | Switch back to the owner and decide the waiting request |
| 8 | Overview | Try pause, revoke and **withdraw** before adding more |

The five settings for each agent:

| Setting | Limits | A cautious start |
| --- | --- | --- |
| Largest single payment | One purchase | The price of a normal query |
| Largest total per day | Everything paid in one UTC day | A few normal purchases |
| Ask me above | Payments that need your signature | `0`, so every payment waits |
| Expiry | How long the key works | The length of the task |
| Payee list | Who can be paid (per vault) | One address |

Names and notes are stored on a public chain. Never put private details in them.

## Connect an AI agent

The connector is a small [Model Context Protocol](https://modelcontextprotocol.io) server that runs **on your computer**. It signs with the agent's key, and the vault decides.

### 1. Get the two files

Download them from the **Agents** page of the site, or take them from [`docs/agent/`](docs/agent). Each is a single file with its libraries included. Node.js 22 or newer is required.

### 2. Make a key for the agent

```bash
node keygen.mjs agent.key
```

The key is written to the file and only the address is printed. The tool never overwrites an existing key.

### 3. Register the agent

In the app, add the printed address under **Agents** with small limits, approve a payee, and send the agent account a little ETH for network fees.

### 4. Add the connector

**Claude Code**

```bash
claude mcp add \
  --env LOOMGATE_NETWORK=mainnet \
  --env LOOMGATE_VAULT=0xYourVaultAddress \
  --env LOOMGATE_KEY_FILE=/full/path/agent.key \
  --transport stdio loomgate -- node /full/path/loomgate-mcp.mjs
```

**Claude Desktop** (`claude_desktop_config.json`, then restart the app)

```json
{
  "mcpServers": {
    "loomgate": {
      "command": "node",
      "args": ["/full/path/loomgate-mcp.mjs"],
      "env": {
        "LOOMGATE_NETWORK": "mainnet",
        "LOOMGATE_VAULT": "0xYourVaultAddress",
        "LOOMGATE_KEY_FILE": "/full/path/agent.key"
      }
    }
  }
}
```

Other MCP clients that can start a local stdio server use the same command and variables.

### 5. Ask in plain language

> Check my Loomgate spending rules. Then pay the Data API 0.0001 ETH with the note "dataset test".

Confirm the result under **Activity** in the app. If you allow the payment tool permanently in your AI app, payments inside the limits go through without asking you there.

### Tools

| Tool | What it does | Moves funds |
| --- | --- | --- |
| `loomgate_get_rules` | Reads limits, what is left today, approved payees and balances | No |
| `loomgate_request_payment` | Asks the vault to pay an approved payee (`payee`, then `amount_eth` for an ETH vault or `amount_usdg` for a USDG vault, optional `memo`) | Only inside your rules; larger amounts wait for you |
| `loomgate_check_request` | Reads whether a request is waiting, paid or rejected (`id`) | No |

### Settings

| Variable | Required | Meaning |
| --- | --- | --- |
| `LOOMGATE_NETWORK` | Yes | Must be `mainnet`. Without it the connector does nothing |
| `LOOMGATE_VAULT` | Yes | Address of your vault |
| `LOOMGATE_KEY_FILE` | One of these two | Full path to the file made by `keygen.mjs` |
| `LOOMGATE_AGENT_KEY` | One of these two | The key itself. A file is safer |
| `LOOMGATE_RPC` | No | Your own network endpoint. The default is the public one |

### Troubleshooting

| What you see | Likely cause |
| --- | --- |
| The server does not start | A wrong file path, or Node.js older than 22 |
| Agent is not active | The address was not added, or was revoked |
| Not enough ETH for the network fee | The agent account has no ETH on Robinhood Chain |
| Not a Loomgate vault | The vault address is wrong or incomplete |
| Not an approved payee | The address is missing from the payee list |
| Result is `unknown` | Check the transaction on the explorer **before** sending it again |

## Smart contract

MIT · one vault per owner and currency.

| Vault | Source | Deposit |
| --- | --- | --- |
| ETH | [`contracts/LoomgateVault.sol`](contracts/LoomgateVault.sol) | Send ETH to the vault |
| USDG | [`contracts/LoomgateTokenVault.sol`](contracts/LoomgateTokenVault.sol) | An ordinary USDG `transfer` to the vault, no allowance |

Both follow the same rules and share the same functions, errors and events, except where the table below says otherwise. The token vault fixes its token when it is created. The app and the connector accept a token vault only when that token is USDG at `0x5fc5360D0400a0Fd4f2af552ADD042D716F1d168`, the address given in the [Robinhood Chain](https://docs.robinhood.com/chain/contracts) and [Paxos](https://docs.paxos.com/guides/stablecoin/usdg/mainnet) documentation.

Paxos, the issuer of USDG, [can pause transfers, freeze or wipe addresses and upgrade the token](https://github.com/paxosglobal/usdg-contract). A vault cannot prevent that.

### Checks on every payment

The agent must be active. Then: vault not paused → key not expired → payee approved → amount above zero → within the single-payment cap → within today's total. An immediate payment also needs enough balance. An approval runs the rules again, as they are **at that moment**.

### Functions

| Function | Caller | Purpose |
| --- | --- | --- |
| `constructor()` payable (ETH) · `constructor(token)` (USDG) | Deployer | Creates the vault; the deployer becomes the owner |
| `receive()` payable (ETH vault only) | Anyone | Deposit ETH |
| `token()` (USDG vault only) | View | The token the vault pays in |
| `withdraw(amount)` | Owner | Send funds back to the owner |
| `setAgent(agent, name, perPayment, dailyLimit, approvalAbove, expiresAt)` | Owner | Add, update or reactivate an agent |
| `revokeAgent(agent)` | Owner | Switch an agent off |
| `setPayee(payee, name, allowed)` | Owner | Approve or block a payee |
| `setPaused(value)` | Owner | Stop or resume all payments |
| `approve(id)` / `reject(id)` | Owner | Decide a waiting request |
| `rescueToken(token, amount)` | Owner | Return tokens sent by mistake |
| `requestPayment(payee, amount, memo)` | Agent | Pay now, or record a waiting request |
| `overview()` | View | Owner, pause state, balance, request counts |
| `getAgent(address)` / `getAgents()` | View | Rules and what is left today |
| `getPayees()` | View | Payee list |
| `getRequest(id)` / `getRequests(offset, limit)` / `getPending()` | View | Request history and queue |

Amounts are in the smallest unit of the vault's currency (wei for ETH; the token's own decimals for USDG). Names are at most 40 bytes and notes at most 140 bytes.

**Events:** `Deposited` (ETH vault only; a USDG deposit shows as the token's `Transfer`), `Withdrawn`, `TokenRescued`, `PausedSet`, `AgentSet`, `AgentRevoked`, `PayeeSet`, `PaymentRequested`, `PaymentMade`, `PaymentRejected`.

**Errors:** `NotOwner`, `VaultPaused`, `AgentInactive`, `AgentExpired`, `PayeeNotAllowed`, `ZeroAmount`, `OverPaymentLimit`, `OverDailyLimit`, `InsufficientBalance`, `NotPending`, `TextTooLong`, `BadLimits`, `BadAddress`, `TooManyWaiting`, `TransferFailed`, `Reentrancy`.

### Verify your vault on the explorer

Open your vault address on the explorer, choose to verify the contract, and use:

| Setting | Value |
| --- | --- |
| Method | Solidity, single file |
| Compiler | `v0.8.28+commit.7893614a` |
| Optimizer | Enabled, 200 runs |
| EVM version | `paris` |
| License | MIT |
| Constructor arguments | ETH vault: none. USDG vault: `0000000000000000000000005fc5360d0400a0fd4f2af552add042d716f1d168` |
| Source | `contracts/LoomgateVault.sol` or `contracts/LoomgateTokenVault.sol`, unchanged |

> The app and the connector recognise a vault by its deployed bytecode. Any change to the contract source, **including a comment**, produces a different build. After editing it, run `npm run build:all`. Vaults deployed from the old source will no longer be recognised.

## Verify it yourself

You do not have to take this README on trust.

### What the website asks your wallet to sign

Every transaction goes through `transact()` in [`web/src/onchain.js`](web/src/onchain.js). There are four kinds:

| Transaction | Goes to |
| --- | --- |
| Deploy your vault | A new contract |
| Deposit ETH | Your vault |
| Deposit USDG: a `transfer` of the amount you typed | The USDG token, paying your vault |
| Call a vault function, such as `setAgent`, `setPayee`, `approve` or `withdraw` | Your vault |

- **`approve(id)` is not a token approval.** It is the owner accepting one waiting payment request inside their own vault.
- The website never asks for an ERC-20 allowance and never asks you to sign a message.
- The website estimates the gas each transaction needs and sends it with a gas limit a quarter above that. Unused gas is not charged. A linked wallet app receives the limit under both common names, `gas` and `gasLimit`.
- A wallet app linked through WalletConnect is asked only for permission to send transactions and change network ([`web/vendor/wc-entry.js`](web/vendor/wc-entry.js)).
- The token functions involved are the `balanceOf` and `decimals` reads, your own `transfer` of USDG into your vault, and the vault's `rescueToken`, which returns other tokens sent by mistake to the owner.

### Where keys are made and used

- [`agent/keygen.mjs`](agent/keygen.mjs) makes a new key for one agent **on your own computer**, writes it to a new file and prints only the address. It makes no network request.
- [`agent/server.mjs`](agent/server.mjs) reads that key from your file or environment, signs `requestPayment` transactions locally and sends only the signed transaction to the network endpoint.
- The website never asks for a private key or recovery phrase.

### Built files match the source

Much of the code by size is third-party libraries bundled into built files. These files are generated, and the commands below recreate them from the source and the versions locked in `package-lock.json`:

| Built file | Made from | Command |
| --- | --- | --- |
| `web/vendor/viem.min.js` | `web/vendor/entry.js` | `npm run build:vendor` |
| `web/static/vendor/wallet-window.js` | `web/vendor/wc-entry.js` | `npm run build:vendor` |
| `contracts/artifact.json` | `contracts/LoomgateVault.sol` | `npm run compile` |
| `contracts/artifact-token.json` | `contracts/LoomgateTokenVault.sol` | `npm run compile` |
| `agent/vault.generated.mjs` | `contracts/artifact.json`, `contracts/artifact-token.json` | `npm run build:agent` |
| `web/static/agent/` (`.mjs` files and `source/`) | `agent/` | `npm run build:agent` |
| `docs/`, except `config.js` and `CNAME` | `web/` | `npm run build` |

[CI](https://github.com/Loomgateai/Loomgate/actions/workflows/ci.yml) rebuilds them on every push to `main` and every pull request, fails if a committed file differs, then runs the tests.

This shows what the code does and where the built files come from. **It is not a security audit.**

## Network

| Setting | Value |
| --- | --- |
| Name | Robinhood Chain |
| Chain ID | `4663` (`0x1237`) |
| Currency | ETH |
| RPC | `https://rpc.mainnet.chain.robinhood.com` |
| Explorer | <https://robinhoodchain.blockscout.com> |
| Documentation | <https://docs.robinhood.com/chain/> |

The public RPC is rate limited, and Robinhood's documentation does not recommend it for production. Compare these values with the official documentation before sending funds.

## Configuration

The published site reads [`docs/config.js`](docs/config.js). Edit it, commit, and the change goes live. No rebuild is needed, and `npm run build` never overwrites it. Everything in this file is public.

| Key | Default | Purpose |
| --- | --- | --- |
| `brand`, `product`, `year` | `Loomgate`, `Loomgate OS`, `2026` | Names shown on the site |
| `formEndpoint` | empty | Address that receives the contact form |
| `contactEmail` | empty | Used when there is no form endpoint |
| `xUrl` | `https://x.com/LoomgateAI` | X link |
| `githubUrl` | set by `scripts/setup.sh` | GitHub link in the footer |
| `walletConnectProjectId` | empty | Reown Project ID. Turns on the Connect wallet window |
| `mainnetRpc` | empty | Your own endpoint for the live status card |
| `liveBackups` | `true` | Allow public backup endpoints for the status card |
| `companyName`, `companyAddress` | empty | Operator details on the legal pages |
| `jurisdiction` | `the Republic of Indonesia` | Shown in the terms |
| `subprocessors` | `[]` | Providers that process data |
| `logos` | `[]` | Logo files you have permission to show |

Legal pages stay marked **Draft** until `companyName` and a contact (`formEndpoint` or `contactEmail`) are filled in.

## Deploy

The site is the ready-built folder [`docs/`](docs). It is static: no server and no database.

### GitHub Pages

1. Open **Settings → Pages**.
2. Under **Build and deployment**, choose **Deploy from a branch**, branch `main`, folder `/docs`, then **Save**.
3. After a few minutes the site is at `https://YOUR-NAME.github.io/REPOSITORY/`.

### Custom domain: loomgate.run

Do these in order.

**1. Verify the domain (recommended).** Click your profile photo → **Settings → Pages → Add a domain** → `loomgate.run`. Create the TXT record GitHub shows you (its name starts with `_github-pages-challenge-`), then press **Verify**. Keep the record.

**2. Tell the repository.** Repository **Settings → Pages → Custom domain** → `loomgate.run` → **Save**. GitHub adds the file `docs/CNAME`. Run `git pull` in any codespace or clone afterwards.

**3. Add DNS records** at your domain provider. Remove default records that conflict with these.

| Type | Name | Value |
| --- | --- | --- |
| A | `@` | `185.199.108.153` |
| A | `@` | `185.199.109.153` |
| A | `@` | `185.199.110.153` |
| A | `@` | `185.199.111.153` |
| AAAA (optional) | `@` | `2606:50c0:8000::153` |
| AAAA (optional) | `@` | `2606:50c0:8001::153` |
| AAAA (optional) | `@` | `2606:50c0:8002::153` |
| AAAA (optional) | `@` | `2606:50c0:8003::153` |
| CNAME | `www` | `YOUR-NAME.github.io` (without the repository name) |

Do not add a wildcard record such as `*.loomgate.run`.

**4. Turn on HTTPS.** DNS changes can take up to 24 hours. When **Enforce HTTPS** becomes available on the Pages settings screen, tick it.

Check from a terminal:

```bash
dig loomgate.run +noall +answer
dig www.loomgate.run +noall +answer
```

Official guide: [Managing a custom domain for your GitHub Pages site](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/managing-a-custom-domain-for-your-github-pages-site).

### Other hosts

> [!NOTE]
> GitHub says Pages is not intended for running an online business or a commercial service, or for sensitive transactions. Read the [usage limits](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits) and decide whether your use fits.

Any static host works: point it at this repository, leave the build command empty and set the output directory to `docs`. Follow that host's own DNS instructions and plan terms.

## Development

| Command | What it does | Needs |
| --- | --- | --- |
| `npm start` | Serves `docs/` on port 8000 | Python 3 |
| `npm run build` | Builds `docs/` and the single-file preview `dist/index.html` | Python 3 |
| `npm run compile` | Compiles both contracts into `contracts/` | `npm ci` |
| `npm run build:agent` | Bundles the connector and key tool into `web/static/agent/` | `npm ci` |
| `npm run build:vendor` | Rebuilds the small viem bundle used by the site | `npm ci` |
| `npm run build:all` | Compile, bundle the connector, build the site | `npm ci` |
| `npm test` | Runs every test file | `npm ci` |

Where to edit:

| To change | Edit |
| --- | --- |
| Page text | `web/src/content.en.js`, `web/src/content.pay.js` |
| Guides and legal pages | `web/src/articles/`, `web/src/legal/` |
| Look and animation | `web/src/styles.css`, `web/src/app.js` |
| App and wallet logic | `web/src/dapp.js`, `web/src/onchain.js` |
| Simulator | `web/src/sim.js` |
| Connector | `agent/server.mjs`, then `npm run build:agent` |

Never edit `docs/index.html` by hand: the next build replaces it.

### Tests

All tests run on throwaway chains on your machine. Nothing touches a real network. [CI](.github/workflows/ci.yml) runs them on every push to `main` and every pull request.

| File | Covers |
| --- | --- |
| `test/contract.mjs` | Vault rules and refusals |
| `test/hostile.mjs` | Re-entrancy attempts, unusual tokens, long random action runs |
| `test/token.mjs` | The USDG vault: rules, awkward tokens, and a step-for-step match with the ETH vault |
| `test/simulator.mjs` | The website simulator gives the same outcomes as the contract |
| `test/pages.mjs` | Every worked example on the category pages |
| `test/connector.mjs` | The bundled connector, driven by an MCP client |

## Project structure

```text
.
├── agent/            MCP connector and key tool (source)
├── assets/           Logo, banner and screenshots used by this README
├── contracts/        The ETH and token vaults and their compiled artifacts
├── docs/             The published website (built; config.js is yours to edit)
├── scripts/          setup, compile and bundling scripts
├── test/             Tests on local chains
├── web/
│   ├── build.py      Builds the site with the Python standard library
│   ├── src/          Pages, app, simulator, styles, guides, legal text
│   ├── static/       Files copied into docs/ as they are
│   ├── fonts/        Self-hosted fonts and their licences
│   └── vendor/       Entry files for the bundled libraries
└── .devcontainer/    Codespaces setup
```

## Security

**The model**

- The **owner key** controls the vault. It stays in your wallet. The site never asks for a private key or recovery phrase.
- Each **agent key** is separate and can only call `requestPayment`, inside its limits.
- **Limits live in the contract**, so a manipulated prompt cannot raise a cap or add a payee.

**What remains your risk**

| Risk | What to do |
| --- | --- |
| A contract has a fault (not audited yet) | Keep balances small |
| The USDG issuer pauses transfers or freezes an address | This is outside a vault's control; keep only what the agent needs |
| A tricked agent pays an approved payee within its limits | Set low limits; use a threshold of `0` while learning |
| An agent key leaks | Revoke it. The agent's own fee balance is not protected by the vault |
| The owner key is stolen or lost | There is no recovery. Protect the wallet and its recovery phrase |
| A daily limit resets at 00:00 UTC | Around that moment up to twice the daily total can be paid |
| A paid purchase is not delivered | The contract cannot check delivery; verify payees yourself |

Never commit a key file. `*.key` and `.env*` are ignored by Git. To report a vulnerability, see [SECURITY.md](SECURITY.md).

## Status and roadmap

**Tested** on local chains and in a headless browser with a simulated wallet.
**Not yet tested** on Robinhood Chain itself, or inside each AI app. Do your first real run with a very small amount and confirm that a withdrawal works.

- [x] ETH vault contract
- [x] USDG vault contract, in the app and the connector
- [x] Web app
- [x] Simulator
- [x] MCP connector for agents
- [x] Network status page
- [ ] Tokens other than ETH and USDG
- [ ] Session keys through account abstraction
- [ ] Shared payee directory
- [ ] Notifications for waiting approvals
- [ ] Independent security audit and published report

## FAQ

<details><summary><b>Does Loomgate hold my money?</b></summary><br>

No. You deploy your own vault. Only your wallet can change its rules or withdraw, and the contract has no administrator.
</details>

<details><summary><b>Which agents can use it?</b></summary><br>

Claude through the MCP connector, other MCP clients that can start a local server, or your own program calling the contract with the agent key. The connector has been tested with an MCP test client, not yet inside each app.
</details>

<details><summary><b>What can an agent pay with?</b></summary><br>

ETH, or USDG, on Robinhood Chain. Each vault holds one of the two, chosen when you create it. Other tokens are not supported.
</details>

<details><summary><b>Can a prompt injection drain the vault?</b></summary><br>

It cannot get past the contract: only approved payees, only inside the limits. A tricked agent can still spend within those limits, so keep them small.
</details>

<details><summary><b>What does it cost?</b></summary><br>

The contracts charge no Loomgate fee. You pay network fees in ETH. The owner pays for setup and approvals, and each agent pays for its own requests.
</details>

<details><summary><b>Can I try it without a wallet?</b></summary><br>

Yes. The simulator applies the same checks without any network.
</details>

<details><summary><b>Can I use it from a phone?</b></summary><br>

The app works inside a wallet's browser. With a Project ID set, it also works from an ordinary phone browser by linking your wallet app. The agent connector needs a computer.
</details>

## License and credits

Released under the [MIT License](LICENSE).

| Component | Licence |
| --- | --- |
| [Newsreader](web/fonts/LICENSE-Newsreader.txt) and [Schibsted Grotesk](web/fonts/LICENSE-SchibstedGrotesk.txt) fonts | SIL Open Font License 1.1 |
| viem, noble-hashes | MIT |
| [Reown AppKit and WalletConnect](web/static/vendor/NOTICE.txt) (`wallet-window.js`) | [Reown Community License](web/static/vendor/LICENSE-reown-appkit.md) and [WalletConnect licence](web/static/vendor/LICENSE-walletconnect.md), **not MIT** |
| Model Context Protocol TypeScript SDK, zod | MIT |
| X mark from Simple Icons | CC0 1.0 |
| GitHub mark from Primer Octicons | MIT |

Portions © 2025 Reown, Inc. All Rights Reserved. The wallet window libraries have their own terms, including usage limits above which Reown requires a commercial licence (500 monthly active wallets or 2,500,000 monthly RPC calls in the version used here).

<div align="center">
<br>
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="assets/icon-dark.svg">
  <img src="assets/icon-light.svg" alt="" width="44">
</picture>
<br>
<a href="https://loomgate.run">loomgate.run</a> · <a href="https://x.com/LoomgateAI">@LoomgateAI</a>
</div>
