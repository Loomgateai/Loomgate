slug: agent-keys
cat: guide
case: team
read: 4
=== en
# Agent keys: separate, small and easy to revoke
desc: How to create, store, fund, rotate and retire the key an AI agent uses.
> **An agent key is an ordinary account that only one agent uses. Its power is exactly what your vault grants it, plus whatever it holds itself.**
> Keep both small.

## One agent, one key
Separate keys make the history readable and let you cut off one agent without stopping the others. Never reuse your own wallet account: the vault refuses the owner address as an agent.

## Create it
The key tool on the [agents page](#/agents) writes a new key to a file and shows the address only. It refuses to overwrite an existing file.

## Store it
- Keep the file out of shared folders and code repositories
- Do not paste it into chats, tickets or screenshots
- Use a machine account with as little other access as possible

## Fund it
The agent needs a little ETH for network fees, held in its own account rather than in the vault. Send small amounts. Anyone holding the key can move that balance, and the vault rules do not protect it.

## Rotate it
Create a new key, add it as an agent, switch the connector to the new file, then revoke the old one. Reject anything the old key left waiting.

^ Worth noticing | Revoking is immediate once the transaction is confirmed. A payment already confirmed before that cannot be reversed.

## Retire it
[ ] **Revoke** the agent in the app.
[ ] **Move out** any ETH left in the agent account.
[ ] **Delete** the key file.

_Set an expiry on keys for short tasks, so forgetting to revoke has an end date._

? Is the key file encrypted?
= No. It is a plain file protected by your system’s permissions. Protect the machine.
? Can I use a hardware wallet for an agent?
= An agent signs without a person present, so a device that needs a button press does not fit. Use it for the owner account instead.
? What if I lose an agent key?
= Revoke it and create another. No vault funds are lost.
? What if I lose the owner key?
= There is no recovery, and funds in the vault stay locked.
