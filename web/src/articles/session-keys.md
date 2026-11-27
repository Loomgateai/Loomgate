slug: session-keys
cat: brief
pillar: agent-keys
case: team
read: 3
=== en
# Session keys and account abstraction: where this could go
desc: A plain explanation of session keys, and why Loomgate does not use them yet.
> **A session key is a limited, temporary permission to act for a smart account.**
> Loomgate does not use session keys today. This briefing explains the idea.

## The building blocks
ERC-4337 lets smart contract accounts send operations through a separate mempool, with bundlers delivering them to a shared entry point contract. EIP-7702 lets an ordinary account delegate to contract code. Robinhood Chain documents support for account abstraction.

## What a session key adds
A smart account can accept a second key for a limited time, limited targets or limited amounts. The agent holds that key and the main key stays with the person.

## How Loomgate works instead
Loomgate keeps funds in a separate vault contract. Each agent is an ordinary account listed in the vault, and the vault enforces the limits. It is simple to read and test, but each agent pays its own fees.

## Possible benefits
| Today | With session keys |
| Funds sit in a vault | Funds could stay in a smart account |
| Agents hold ETH for fees | Fees could be sponsored |
| One contract type to review | More parts to review |

## Before adopting it
Each added part needs its own review: the account, the permission module, the bundler and any paymaster. It is listed as not built yet on the [roadmap](#/roadmap).

_This is background, not a description of a working feature._

? Can I use session keys with Loomgate now?
= No. It uses ordinary agent accounts.
? Are session keys automatically safer?
= No. Safety depends on how narrow the permission is and on the code that enforces it.
? Will existing vaults upgrade?
= The current vault cannot be upgraded. A new design would mean a new contract.
? Does this change what the agent may spend?
= The limits you choose matter in both designs.
