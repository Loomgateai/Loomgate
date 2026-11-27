Logo folder (optional)

By default the site uses its own plain black icons. No other brand's logo is
installed. Other product names are written as text only.

Before adding another brand's logo: only do so with the owner's permission. A
logo next to your product name is easily read as an official partnership.
Anthropic's trademark guidelines for Claude:
https://www.anthropic.com/legal/trademark-guidelines

To add one:
1. Put the owner's official file (SVG, PNG or WebP) in docs/logos/. Do not
   change its colour or shape.
2. Name it after one of the names below.
3. Open docs/config.js and list it:  logos: ['mcp-client.png']
   A name without an extension is treated as .svg

File names the home page recognises:
  claude, mcp-client, your-agent

Use a logo only for an integration that really works and that the owner allows.
If a file is missing, the built-in black icon is shown again.
