Loomgate connector (works with real funds on mainnet; not independently audited)

Files
  loomgate-mcp.mjs   MCP server (stdio) that lets an AI agent request payments
                     from your Loomgate vault. It signs with the agent key only.
  keygen.mjs         Makes a new key for one agent and writes it to a file.
  source/            Readable source of both programs.

Both programs are single files with their libraries included. They need Node.js 22
or newer on a computer.

Settings
  LOOMGATE_NETWORK=mainnet   required. Payments use REAL FUNDS on Robinhood Chain,
                             so the connector does nothing without this setting.
  LOOMGATE_RPC=https://...   optional: your own network provider. The public
                             endpoints are rate limited and Robinhood's
                             documentation does not recommend them for production.

Quick start
  1. node keygen.mjs agent.key
  2. In the web app, create a vault (ETH or USDG), add the printed address under
     Agents, set small limits, approve one payee, and send the agent a little ETH
     on Robinhood Chain for fees.
  3. Claude Code:

     claude mcp add \
       --env LOOMGATE_NETWORK=mainnet \
       --env LOOMGATE_VAULT=0xYourVaultAddress \
       --env LOOMGATE_KEY_FILE=/full/path/agent.key \
       --transport stdio loomgate -- node /full/path/loomgate-mcp.mjs

     Claude Desktop: add the same command and variables under "mcpServers" in
     claude_desktop_config.json, then restart the app.

Currencies
  The connector reads the vault and uses its currency. For an ETH vault the agent
  gives amount_eth; for a USDG vault it gives amount_usdg. Any other field is
  refused. Network fees are paid in ETH in both cases.

Safety
  - Payments are real and cannot be reversed. Neither the contracts nor this
    connector has had an independent audit.
  - USDG is issued by Paxos, which can pause transfers or freeze addresses.
  - The connector refuses to act if the network it reaches is not Robinhood Chain
    (chain ID 4663).
  - It checks on every call that the address holds a Loomgate vault contract.
  - It cannot change rules or approve payments.
  - Keep the key file private. If it leaks, revoke the agent in the app.
  - Tested with an MCP test client against local chains. Not yet tested against
    Robinhood Chain itself or inside each Claude app.
