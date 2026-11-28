slug: risks
updated: 2026-11-28
=== en
# Risk disclosure
desc: The main ways this software can fail you. Read it before connecting a wallet or an agent.
> **{p} is unaudited software that lets automated agents request payments. On mainnet the money is real, and you can lose it.**

## Contract faults
The vault contracts have not been audited. A fault could lock or lose the funds inside a vault. Automated tests reduce some risks and cannot rule them out.

## Irreversible payments
A confirmed payment cannot be undone by you or by us. A wrong payee address means the funds are gone.

## Agent mistakes and manipulation
An agent may misread a page, follow hidden instructions or repeat a purchase. The contract limits amounts and addresses. It does not judge whether a payment makes sense.

## No delivery guarantee
The contract cannot check that goods, data or services arrive, or that a price is fair.

## Key loss and theft
Loss of the owner key means loss of access to the vault. A stolen owner key gives full control to the thief. A stolen agent key allows spending within that agent’s limits until it is revoked.

## Network risks
The network, its sequencer, public endpoints and explorers can be slow, unavailable or changed. Revoking or pausing takes effect only once the transaction is confirmed.

## Public information
Addresses, amounts, names and notes are visible to everyone.

## USDG and its issuer
USDG is issued by Paxos, not by {p}. Paxos can pause transfers, freeze an address and remove its balance, and update the token contract. A vault cannot prevent any of this, and a frozen vault or payee may lose access to the funds. A stablecoin can also trade away from one dollar.

## Unsupported assets
A vault pays in one currency, ETH or USDG. The owner can return a standard token sent to a vault by mistake. NFTs and unusual tokens may stay stuck.

## Daily limits
A daily limit resets at 00:00 UTC. An agent can use one full day’s limit just before that moment and another just after it.

## Law and tax
Rules on digital assets and automated payments differ between countries and change. Check what applies to you before using real funds.

## Look-alike sites
Check the address of the site and of every contract. We never ask for a recovery phrase or private key.
