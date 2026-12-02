/* ============================ ENGLISH ============================ */
CONTENT.en = {
  meta: {
    title: '{b}: Spending rules for AI agents on Robinhood Chain',
    desc: 'A spending vault you own, built for Robinhood Chain: give an AI agent such as Claude a budget, approved payees and human approval.'
  },
  hero: {
    eyebrow: '{p} · Built for Robinhood Chain',
    line1: 'AI agents can buy.',
    swap: ['No one', '{b}'],
    line3: 'sets the rules.',
    lead: '{p} is a spending vault you own, built for Robinhood Chain. Give an agent such as Claude its own key, set what it may pay, to whom and how much, and approve the bigger purchases yourself.',
    fine: 'Robinhood Chain mainnet · Not yet audited'
  },
  flow: {
    before: { k: 'Before {p}', t: 'Every agent holds its own wallet, with no shared limits.' },
    after:  { k: 'With {p}',   t: 'One vault in the middle, and you hold the keys.' },
    items: ['Spending limits', 'Approved payees', 'Human approval'],
    aria: 'Many crossed connections between agents and services become one vault: {p}'
  },
  steps: [
    ['01 Connect', 'Create your own vault', 'Connect a wallet on Robinhood Chain and deploy a vault. You are its only owner: there is no account to open with us, and we hold nothing.'],
    ['02 Rules', 'Give each agent a budget', 'Add an agent by its own address. Set the largest single payment, the daily total and an expiry, then list the payees your agents may use.'],
    ['03 Buy', 'The agent pays within the rules', 'Small purchases go through at once. The contract checks every request, so a clever prompt cannot raise a limit or add a payee.'],
    ['04 Approve', 'You decide the bigger ones', 'Anything above your threshold waits. Read the payee, the amount and the agent’s note, then approve or reject with your wallet.'],
    ['05 Oversee', 'See it all, stop it fast', 'Every accepted request stays on-chain with its status. Revoke one agent or pause the whole vault whenever you like.']
  ],
  journeyAria: 'Five blocks joined by a woven thread, one for each step: Connect, Rules, Buy, Approve and Oversee. The block for the step you are reading rises.',
  security: [
    ['Limits in the contract.', 'Caps are checked on-chain, not written into a prompt.'],
    ['Approved payees only.', 'An agent cannot send vault funds to an address you have not listed.'],
    ['Human approval.', 'Payments above your threshold wait for your signature.'],
    ['Revoke and pause.', 'Cut off one agent, or stop every payment at once.'],
    ['Separate keys.', 'An agent never needs the private key of your wallet.'],
    ['Not yet audited.', 'No independent review has been done. Start with a very small amount.']
  ],
  log: [
    ['10:21', 'You', 'Owner', 'Approved', '0.03 ETH to Compute'],
    ['10:14', 'Compute agent', 'Waiting', 'GPU hour', '0.03 ETH'],
    ['09:52', 'Research agent', 'Paid', 'Data API', '0.004 ETH'],
    ['09:40', 'Research agent', 'Paid', 'Search credits', '0.001 ETH'],
    ['09:18', 'You', 'Owner', 'Agent revoked', 'Old data bot']
  ],
  cards: [
    { t: 'Set the rules once', x: 'Limits and approved payees live in your vault contract. Change them and the next payment follows the new rules.',
      head: 'Agent rules', search: 'Find an agent', cols: ['Agent', 'Limit', 'State'],
      rows: [['Research', '0.01 / buy', 'Active'], ['Compute', '0.05 / buy', 'Active'], ['Data bot', '0.002 / buy', 'Active']], foot: 'Stored on-chain',
      live: { query: 'Compute', editing: 'Editing', fresh: 'Updated', saving: 'Saving on-chain…', saved: 'Applies from the next payment' } },
    { t: 'Bring the agent you like', x: 'Claude connects through an MCP server on your computer. Any program that can sign a transaction can use the same vault.',
      head: 'Agent connector', sub: 'One vault. Separate agent keys.', cap: 'Agents', state: 'Connected', cap2: 'Checked by the contract', line: 'Limits · Payees · Approval', foot: 'Ready to request payments',
      live: { waiting: 'Waiting', linking: 'Linking' } },
    { t: 'A person stays in charge', x: 'Larger purchases wait for you. Every accepted request is on record, and revoking closes an agent’s key.',
      head: 'Approvals', sub: 'Accepted requests on record', cols: ['Agent', 'Request', 'State'],
      rows: [['Research', 'Payment', '0.004 ETH', 'Paid'], ['Compute', 'Payment', '0.04 ETH', 'Approved'], ['Old agent', 'Key revoked', 'All payments', 'Closed']],
      foot: ['Spending rules', 'Activity record'],
      live: { busy: ['Checking', 'Needs you'], active: 'Active', open: 'Key active' } }
  ],
  faq: [
    ['Can I use real funds?', 'Yes. The app and the connector work with real ETH and USDG on Robinhood Chain. An independent audit has not been done yet, so start with a small amount.'],
    ['Does {b} hold my money?', 'No. You deploy your own vault, and only your wallet can change its rules or withdraw. {b} has no key to it and the vault has no administrator.'],
    ['Which agents can use it?', 'Claude through the {b} MCP connector, other MCP clients that can start a local server, or your own program calling the contract. The connector has been tested with an MCP test client, not yet inside each app.'],
    ['Can a prompt injection drain the vault?', 'It cannot get past the contract: only approved payees, only inside the limits. A tricked agent can still spend within those limits, so keep them small.'],
    ['What can an agent pay with?', 'ETH, or USDG, a dollar stablecoin issued by Paxos, on Robinhood Chain. Each vault holds one of the two, chosen when you create it. Other tokens are not supported. Paxos can pause USDG transfers or freeze addresses.'],
    ['Who pays the network fees?', 'Whoever sends the transaction. The owner pays for setup and approvals, and each agent needs a little ETH for its own requests.'],
    ['What does it cost?', 'The vault contracts charge no {b} fee. You pay only network fees, in ETH on the network you use.']
  ],
  faqMore: [
    ['Security and data', [
      ['Have the contracts been audited?', 'No. They have automated tests on local chains and an automated code analysis. Neither replaces an independent security review.'],
      ['What if an agent key leaks?', 'Revoke the agent in the app. Until you do, whoever holds the key can act within that agent’s limits.'],
      ['What if I lose my owner wallet?', 'There is no recovery. Funds in the vault stay locked. Keep your recovery phrase offline and never type it into a website.'],
      ['Are amounts and notes private?', 'No. Anything stored on a public chain can be read by anyone. Do not put personal or secret details in names or notes.'],
      ['Does the website ever see my keys?', 'No. The app asks your wallet to sign. It never asks for a private key or recovery phrase.']
    ]],
    ['Getting started', [
      ['What do I need?', 'A wallet that supports custom EVM networks, and ETH on Robinhood Chain for fees, plus USDG if you want a USDG vault. To try the rules without any funds, use the simulator. To connect an agent you also need a computer with Node.js 22 or newer.'],
      ['Can I do it from a phone?', 'You can use the app inside your wallet’s browser. The agent connector runs on a computer.'],
      ['Can I try it without a wallet?', 'Yes. The [simulator](#/simulator) applies the same checks without any network.'],
      ['Where are the terms?', 'See the [privacy policy](#/privacy), the [terms](#/terms) and the [risk disclosure](#/risks).']
    ]]
  ],
  roadmap: [
    ['Built', 'paid', 'Available now', ['ETH, USDG and $LOOM vaults', 'Web dashboard', 'Spending reports and CSV export', 'Rule templates for new agents', 'Daily caps per payee', 'Two-person approval for teams', 'Simulator', 'MCP connector for agents', 'Network status page']],
    ['Not built yet', 'waiting', 'Next', ['Verified payee directory: first listings', 'Notifications for waiting approvals', 'Session keys through account abstraction', 'Tokens other than ETH, USDG and LOOM']],
    ['Not done yet', 'rejected', 'Review', ['Independent security audit', 'Publishing the audit report', 'Fixes for what the audit and users find']]
  ],
  cases: [
    { slug: 'research', sector: 'Research', area: 'Buying data', title: 'An agent that buys datasets, a little at a time.', summary: 'Small data purchases go through, and a larger one waits for a person.',
      situation: 'A research assistant needs paid data from a handful of providers. Handing it a funded wallet means one mistake can empty it.',
      approach: ['List the providers that accept the vault’s currency on Robinhood Chain as approved payees.', 'Set a small cap per purchase and per day.', 'Ask for approval above the size of a normal query.', 'Read the activity list each week and adjust the caps.'],
      changes: ['The most one agent can spend in a day is known in advance.', 'An unlisted address is refused by the contract.', 'Unusual purchases reach a person before money moves.'],
      measure: [['Purchases that needed approval', 'Share of all requests per week'], ['Spend against budget', 'Vault history on the explorer'], ['Payees added or blocked', 'Count per month']],
      guides: ['spending-rules', 'connect-claude'] },
    { slug: 'compute', sector: 'Engineering', area: 'Renting compute', title: 'Rent processing time without handing over the treasury.', summary: 'A batch agent pays for short jobs on its own and asks before long reservations.',
      situation: 'An engineering agent starts jobs overnight. Compute is paid in advance, and a loop could keep ordering.',
      approach: ['Give the batch agent its own key and a daily total.', 'Set the single-payment cap to the price of a short job.', 'Add an expiry so the key stops after the project.', 'Pause the vault if the history looks wrong.'],
      changes: ['A runaway loop stops at the daily total.', 'The key ends on the date you chose.', 'Long reservations wait for approval.'],
      measure: [['Days that reached the daily total', 'Count per month'], ['Jobs paid without help', 'Share of all jobs'], ['Time to stop a faulty agent', 'Measured in a practice run']],
      guides: ['agent-keys', 'spending-rules'] },
    { slug: 'supplies', sector: 'Operations', area: 'Reordering', title: 'Reorder supplies, with a person on the large orders.', summary: 'Routine restocking stays routine, while bigger orders are checked first.',
      situation: 'An operations agent watches stock levels. Most orders are small and repetitive, a few are expensive.',
      approach: ['Approve only suppliers you have verified yourself.', 'Place the approval threshold just above a routine order.', 'Ask the agent to put the item and quantity in the note.', 'Compare notes with deliveries, because the contract cannot.'],
      changes: ['Routine orders need no signature.', 'Large orders arrive with payee, amount and note.', 'Each accepted request has a permanent record.'],
      measure: [['Orders matching a delivery', 'Checked by hand each week'], ['Approval waiting time', 'From request to decision'], ['Rejected requests', 'Count per month']],
      guides: ['prompt-injection', 'spending-rules'] },
    { slug: 'renewals', sector: 'Administration', area: 'Renewals', title: 'Every renewal proposed by an agent, approved by a person.', summary: 'With the threshold at zero, the agent can prepare payments but never send one alone.',
      situation: 'Someone has to remember monthly renewals. An agent can track dates, but the owner wants to decide each payment.',
      approach: ['Set “ask me above” to zero for this agent.', 'List each service address as a payee.', 'Have the agent request payment shortly before the due date.', 'Approve from your wallet after reading the note.'],
      changes: ['Nothing leaves the vault without a signature.', 'The queue shows what is due.', 'At most ten requests can wait at once.'],
      measure: [['Renewals paid on time', 'Share per month'], ['Requests rejected as unneeded', 'Count per month'], ['Missed renewals', 'Count per quarter']],
      guides: ['spending-rules', 'first-vault'] },
    { slug: 'team', sector: 'Small teams', area: 'Several agents', title: 'Several agents, one vault, separate budgets.', summary: 'Each agent has its own key and limits, so one can be cut off without touching the rest.',
      situation: 'A team runs a research agent, a build agent and a support agent. A single shared wallet would hide who spent what.',
      approach: ['Create a key per agent and name it clearly.', 'Set limits that match each job.', 'Share the payee list, which applies to all agents in the vault.', 'Use a second vault when agents must not share payees or balance.'],
      changes: ['History shows which agent asked.', 'Revoking one agent leaves the others working.', 'Pause stops all of them together.'],
      measure: [['Spend per agent', 'Vault history'], ['Idle keys revoked', 'Count per month'], ['Limit changes', 'Count per month']],
      guides: ['agent-keys', 'session-keys'] }
  ]
};
