slug: connect-claude
cat: guide
case: research
read: 5
=== en
# Connect Claude to your vault with MCP
desc: Create an agent key, register it, add the Loomgate connector to Claude Code or Claude Desktop and make a first test payment.
> **The connector is a small program on your computer. Claude calls its tools, it signs with the agent’s key, and your vault contract decides.**
> Your owner wallet is never involved.

## Before you start
[ ] **A vault** created in the [app](#/app), holding a very small amount of ETH or USDG.
[ ] **A computer** with Node.js 22 or newer.
[ ] **The two files** from the [agents page](#/agents): the connector and the key tool.

## Make the agent key
Run the key tool once. It writes the key to a file that only your user account can read, where your system supports that, and prints the address. Do not paste the key into a chat.

```
node keygen.mjs agent.key
```

## Register the agent
In the app, open Agents and add the printed address with small limits. Approve one payee under Payees. Then send the agent a little ETH on Robinhood Chain, so it can pay network fees.

## Add the connector
For Claude Code, run this in a terminal with your own vault address and full file paths. Payments use real funds, so the connector starts only when the network setting says mainnet. It reads the vault’s currency by itself.

```
claude mcp add \
  --env LOOMGATE_NETWORK=mainnet \
  --env LOOMGATE_VAULT=0xYourVaultAddress \
  --env LOOMGATE_KEY_FILE=/full/path/agent.key \
  --transport stdio loomgate -- node /full/path/loomgate-mcp.mjs
```

For Claude Desktop, open the developer settings, choose to edit the configuration and add a `loomgate` entry with the same command and variables. Quit the app completely and start it again. The [agents page](#/agents) shows the full entry.

## Make a first payment
Ask Claude to read your spending rules, then to pay an approved payee a tiny amount. Open the Activity tab in the app and confirm that the payment is there.

^ Worth noticing | The connector offers no way to change rules. Your Claude app may ask before it runs a tool. If you allow the payment tool permanently, payments inside the limits go through without asking you.

## If it does not work
| What you see | Likely cause |
| The server does not start | A wrong file path, or Node.js older than 22 |
| Agent is not active | The address was not added, or was revoked |
| Not enough for fees | The agent account has no ETH on Robinhood Chain |
| Not a Loomgate vault | The vault address is wrong or incomplete |
| Payee not approved | The address is missing from the payee list |

_Tested with an MCP test client against local chains. Not yet tested on Robinhood Chain itself or inside each Claude app, so report what differs._

? Does Claude get my wallet key?
= No. The connector uses only the agent key, which has no power beyond the limits you gave it.
? Are the payments real?
= Yes. They use real ETH or USDG on Robinhood Chain and cannot be reversed, and the code has not had an independent audit.
? Does it work from the web version of Claude?
= This connector is a local program, so it needs an app that can start local MCP servers.
