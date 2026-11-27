slug: mcp-basics
cat: guide
case: compute
read: 4
=== en
# MCP in plain language: how an agent reaches your vault
desc: The pieces of the Model Context Protocol and what to check before turning a connector on.
> **MCP is an open standard that gives AI applications one consistent way to connect to other systems.**
> A system offers its tools once, and compatible assistants can use them.

## Why a standard helps
Without one, every assistant needs its own integration with every tool. A common protocol turns many custom bridges into one pattern.

## The pieces
| Piece | What it is | In this project |
| Client | The AI application you use | Claude Code or Claude Desktop |
| Server | A program that exposes a system | The Loomgate connector |
| Tool | An action the model can request | Read rules, request a payment |

## Local and remote servers
A local server runs on your own computer. A remote server runs online. The Loomgate connector is local, so the agent key stays on your machine.

## Connector or server
In everyday speech, a connector is what you add inside the assistant, and a server is what answers on the other side. Here one small program plays the server.

^ Worth noticing | Installing a server means trusting its code with whatever it can reach. Read it, or have someone you trust read it. The source is published with this site.

## What to check before enabling
- Who wrote it and whether you can read the source
- Which actions it offers, and which of them move money
- Where its keys are stored
- Whether your app asks before running a tool
- How to turn it off

## Origins
Anthropic introduced MCP in November 2024. In December 2025 it was donated to the Agentic AI Foundation, a directed fund under the Linux Foundation.

_Start with reading rules. Allow payments once you have watched it work._

? Is MCP tied to one AI vendor?
= No. It is an open standard supported by a range of products.
? Is it safe by default?
= A protocol is not a safety guarantee. Safety depends on the server, its permissions and your review.
? Does the connector send my key anywhere?
= It uses the key to sign transactions locally and sends only signed transactions to the network endpoint.
? Do I need MCP to use a vault?
= No. The app and any program calling the contract work without it.
