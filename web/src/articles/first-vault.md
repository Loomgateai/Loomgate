slug: first-vault
cat: guide
case: renewals
read: 5
=== en
# Your first vault on Robinhood Chain
desc: Add the network, create a vault, set tiny limits and try the whole loop with a very small amount.
> **The app uses real funds. The vault contracts are not independently audited yet.**
> Learn the steps in the [simulator](#/simulator) first, where no funds are involved.

## What you need
- A wallet that lets you add a custom EVM network
- A browser that can reach the wallet: the wallet’s own browser on a phone, or an extension on a computer
- A small amount of ETH on Robinhood Chain for network fees
- For a USDG vault, a small amount of USDG on Robinhood Chain

## Connect
Open the [app](#/app) in that browser. Connect your wallet and switch network when asked. Your wallet shows the details before saving them: compare the chain ID, 4663, with the official documentation.

## Create the vault
Pick the vault’s currency, ETH or USDG, then choose to create it. A vault keeps that currency for good. An ETH vault can take a first deposit at once; a USDG vault is funded on its Overview tab after it exists. The app asks you to confirm the risk before money goes in. Your wallet shows the transaction before you sign. Copy the vault address and keep it: it is how you open the vault again from another device.

## Set up the first rules
[ ] **Approve a payee.** A second account of your own is a good first target.
[ ] **Add an agent** with another account’s address and tiny limits.
[ ] **Deposit** a very small amount into the vault.

## Try the whole loop
Switch your wallet to the agent account. A Request tab appears in the app. Send one payment below the threshold and one above it, then switch back to the owner account and decide the waiting one. Then try pause, revoke and withdraw.

## Before you add more
[ ] **Check the vault on the explorer** and confirm that you are the owner.
[ ] **Save the vault address** somewhere safe.
[ ] **Confirm that a payment and a withdrawal both worked** before you rely on the vault.
[ ] **Keep limits low** until you have watched the agent work.

^ Worth noticing | Never type a recovery phrase into any website, including this one. No part of this app asks for it.

_Names and notes you type are public on the chain._

? Can I try it without real money?
= Use the simulator. It follows the same checks as the contract and sends nothing to any network.
? How much should I put in first?
= A small amount, enough to test a deposit, a payment and a withdrawal.
? The app says no wallet was found. What now?
= Open the site inside your wallet app’s browser, or use a browser with a wallet extension.
? What if the network is not reachable?
= Public endpoints are rate limited and can be busy. Wait, then try again or check the explorer.
