slug: spending-rules
cat: guide
case: research
read: 5
=== en
# Spending rules for an AI agent: what to set and why
desc: Per-payment caps, daily totals, approval thresholds, payee lists, expiry and the two ways to stop everything.
> **Spending rules turn “please be careful” into limits a contract checks before money moves.**
> The agent can ask. Only the rules decide.

## Start from the worst case
Ask what happens if the agent is tricked or simply wrong all day. The answer is the daily total, paid to your approved payees. The day changes at 00:00 UTC, so around that moment it can be twice the total. Choose a figure you could lose without trouble.

## The five settings
| Setting | What it limits | A cautious start |
| Largest single payment | One purchase | The price of a normal query |
| Largest total per day | Everything paid in one UTC day | A few normal purchases |
| Ask me above | Payments that need your signature | Zero, so everything waits |
| Expiry | How long the key works | The length of the task |
| Payee list | Who can be paid | One address |

## How a request is checked
The vault first checks that the agent is active. It then checks the pause switch, the expiry, the payee, the amount, the single-payment cap and the daily total. A request that fails any check is refused and nothing is recorded.

## When a payment waits
A payment larger than your threshold is recorded as waiting. When you approve it, the rules in force at that moment are checked again. Blocking the payee, lowering a cap or pausing the vault therefore also stops requests already in the queue.

^ Worth noticing | The payee list is shared by every agent in a vault. If two agents must never pay the same addresses, give them separate vaults.

## Two ways to stop
- **Revoke** one agent. Its key can no longer request, and its waiting requests can only be rejected.
- **Pause** the vault. No payment leaves, including approvals. You can still withdraw.

## Review and widen slowly
[ ] **Read the activity list** after the first week.
[ ] **Check each payment** against what you actually received.
[ ] **Raise one limit at a time**, and only when the history supports it.

_The contract checks amounts and addresses. It cannot check that you got what you paid for._

? Does the daily total include approved payments?
= Yes. Every payment counts on the UTC day it is actually paid.
? Can the agent change its own limits?
= No. Only the owner account can change rules, payees or the pause switch.
? What does a threshold of zero do?
= Every payment waits for the owner, whatever its size.
? Are limits per agent or per vault?
= Limits are set per agent. The payee list, balance and pause switch belong to the vault.
