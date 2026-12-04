"""Plain HTML copies of the guides at loomgate.run/docs/, plus sitemap.xml and llms.txt.

The site itself is a single-page app, so its guides live at #/guides/... and only appear once
JavaScript runs. Search engines, directories and research crawlers read the HTML as served,
so each guide is also written here as an ordinary page. Called by web/build.py.
"""
import html, pathlib, re

SITE = 'https://loomgate.run'
REPO = 'https://github.com/Loomgateai/Loomgate'

CSS = """
:root{--bg:#f5f3f1;--ink:#111110;--ink2:#363533;--mute:#6d6a66;--line:#dad7d3;--paper:#fff}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.6 'Schibsted Grotesk',system-ui,-apple-system,Segoe UI,Roboto,sans-serif}
a{color:inherit}header,main,footer{max-width:760px;margin:0 auto;padding:0 20px}
header{display:flex;justify-content:space-between;align-items:center;padding-top:22px;padding-bottom:22px;border-bottom:1px solid var(--line)}
header a{text-decoration:none}.brand{font-weight:600;font-size:20px}header nav a{margin-left:18px;font-size:14px}
h1,h2{font-family:Newsreader,Georgia,serif;font-weight:400;line-height:1.15}h1{font-size:44px;margin:40px 0 10px}h2{font-size:28px;margin:38px 0 10px}
.lead{font-size:18px;color:var(--ink2)}.callout{background:var(--paper);border:1px solid var(--line);border-radius:10px;padding:14px 18px;margin:22px 0}
.callout p{margin:6px 0}code,pre{font-family:ui-monospace,Menlo,Consolas,monospace;font-size:14px}
pre{background:#111110;color:#f5f3f1;padding:16px;border-radius:10px;overflow:auto}table{border-collapse:collapse;width:100%;margin:14px 0;font-size:15px}
td,th{border-bottom:1px solid var(--line);padding:8px 6px;text-align:left;vertical-align:top}.aside{border-left:3px solid var(--ink);padding:4px 14px;margin:16px 0}
.aside b{display:block;font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:var(--mute)}.note{color:var(--mute);font-size:14px}
ul.guides{list-style:none;padding:0}ul.guides li{background:var(--paper);border:1px solid var(--line);border-radius:12px;padding:16px 18px;margin:12px 0}
ul.guides a{font-weight:600;text-decoration:none}ul.guides p{margin:4px 0 0;color:var(--ink2)}
footer{margin-top:60px;padding-top:22px;padding-bottom:40px;border-top:1px solid var(--line);color:var(--mute);font-size:14px}footer a{margin-right:14px}
"""


def absolute(fragment):
    """In-app links (#/app, #/guides/x) point at the live site; guide links stay on these static pages."""
    def fix(m):
        href = m.group(1)
        g = re.match(r'#/guides/([a-z0-9-]+)$', href)
        if g:
            return f'href="{SITE}/docs/{g.group(1)}/"'
        if href.startswith('#'):
            return f'href="{SITE}/{href}"'
        return m.group(0)
    return re.sub(r'href="([^"]*)"', fix, fragment)


def block_html(kind, data):
    if kind == 'p':
        return f'<p>{absolute(data)}</p>'
    if kind in ('ul', 'check'):
        return '<ul>' + ''.join(f'<li>{absolute(x)}</li>' for x in data) + '</ul>'
    if kind == 'table':
        head, *rows = data
        return '<table><thead><tr>' + ''.join(f'<th>{absolute(c)}</th>' for c in head) + '</tr></thead><tbody>' + ''.join(
            '<tr>' + ''.join(f'<td>{absolute(c)}</td>' for c in r) + '</tr>' for r in rows) + '</tbody></table>'
    if kind == 'aside':
        return f'<div class="aside"><b>{absolute(data[0])}</b>{absolute(data[1])}</div>'
    if kind == 'code':
        return f'<pre><code>{html.escape(data)}</code></pre>'
    if kind == 'note':
        return f'<p class="note">{absolute(data)}</p>'
    return ''  # interactive blocks ({{...}}) only exist in the app


def page(title, desc, path, body):
    url = f'{SITE}{path}'
    return f"""<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{html.escape(title)} · Loomgate docs</title>
<meta name="description" content="{html.escape(desc)}">
<link rel="canonical" href="{url}">
<link rel="icon" href="/favicon.svg">
<style>{CSS}</style>
</head>
<body>
<header><a class="brand" href="{SITE}/">loomgate</a><nav><a href="/docs/">Docs</a><a href="{SITE}/#/app">App</a><a href="{SITE}/#/community">Community</a><a href="{REPO}">GitHub</a></nav></header>
<main>
{body}
</main>
<footer><a href="/docs/">All docs</a><a href="{REPO}/releases">Releases</a><a href="{REPO}/blob/main/CHANGELOG.md">Changelog</a><a href="{REPO}/blob/main/contracts/LoomgateVault.sol">Contract source</a><a href="{SITE}/#/privacy">Privacy</a><br>
The vault contracts have not had an independent security audit. Start with small amounts.</footer>
</body>
</html>
"""


def build(articles, site_dir: pathlib.Path):
    out = site_dir / 'docs'
    out.mkdir(exist_ok=True)
    urls = [f'{SITE}/', f'{SITE}/docs/']
    items = []
    for a in articles:
        d, slug = a['en'], a['slug']
        body = [f'<h1>{html.escape(d["title"])}</h1>', f'<p class="lead">{html.escape(d["desc"])}</p>']
        if d['callout']:
            body.append('<div class="callout">' + ''.join(f'<p>{absolute(c)}</p>' for c in d['callout']) + '</div>')
        for sec in d['sections']:
            body.append(f'<h2>{sec["h"]}</h2>')
            body.extend(block_html(k, v) for k, v in sec['b'])
        if d['faq']:
            body.append('<h2>Questions</h2>')
            body.extend(f'<h3>{html.escape(q)}</h3><p>{absolute(ans)}</p>' for q, ans in d['faq'])
        body.append(f'<p class="note">Also in the app: <a href="{SITE}/#/guides/{slug}">{SITE}/#/guides/{slug}</a></p>')
        (out / slug).mkdir(exist_ok=True)
        (out / slug / 'index.html').write_text(page(d['title'], d['desc'], f'/docs/{slug}/', '\n'.join(body)), encoding='utf-8')
        urls.append(f'{SITE}/docs/{slug}/')
        items.append((slug, d['title'], d['desc']))
    index = ['<h1>Loomgate documentation</h1>',
             '<p class="lead">Spending rules for AI agents on Robinhood Chain: a vault you own, agent keys with limits, approved payees and human approval.</p>',
             '<h2>Guides</h2><ul class="guides">' + ''.join(f'<li><a href="/docs/{s}/">{html.escape(t)}</a><p>{html.escape(x)}</p></li>' for s, t, x in items) + '</ul>',
             '<h2>Reference</h2><ul>',
             f'<li><a href="{REPO}#readme">README</a>: how the vault, the app and the MCP connector fit together</li>',
             f'<li><a href="{REPO}/blob/main/contracts/LoomgateVault.sol">LoomgateVault.sol</a> and <a href="{REPO}/blob/main/contracts/LoomgateTokenVault.sol">LoomgateTokenVault.sol</a>: the contract source (MIT)</li>',
             f'<li><a href="{SITE}/#/contract">Contract page</a>: functions, roles and the verified source on the site</li>',
             f'<li><a href="{REPO}/blob/main/supabase/README.md">Community setup</a>: the backend behind loomgate.run/#/community</li>',
             f'<li><a href="{REPO}/releases">Releases</a> and <a href="{REPO}/blob/main/CHANGELOG.md">changelog</a></li></ul>',
             '<h2>Network</h2><p>Robinhood Chain mainnet, chain ID 4663. $LOOM token contract: <code>0xD75AE454Af29F869f0dc96C94AC6886528C54C7F</code>.</p>']
    (out / 'index.html').write_text(page('Documentation', 'Guides and reference for Loomgate: spending rules for AI agents on Robinhood Chain.', '/docs/', '\n'.join(index)), encoding='utf-8')

    (site_dir / 'sitemap.xml').write_text('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
                                          + ''.join(f'  <url><loc>{u}</loc></url>\n' for u in urls) + '</urlset>\n', encoding='utf-8')
    llms = ['# Loomgate', '',
            '> Spending rules for AI agents on Robinhood Chain: a vault you own, separate agent keys with limits, approved payees and human approval. Open source (MIT). The contracts are not yet independently audited.', '',
            '## Docs', ''] + [f'- [{t}]({SITE}/docs/{s}/): {x}' for s, t, x in items] + [
            '', '## Reference', '',
            f'- [README]({REPO}#readme): vault, app and MCP connector',
            f'- [Contract source]({REPO}/blob/main/contracts/LoomgateVault.sol): LoomgateVault.sol (MIT)',
            f'- [Releases]({REPO}/releases): every shipped version',
            f'- [Changelog]({REPO}/blob/main/CHANGELOG.md)',
            '', '## Optional', '',
            f'- [App]({SITE}/#/app): create and manage a vault',
            f'- [Community]({SITE}/#/community): posts and agent receipts from vault owners',
            '- $LOOM token (Robinhood Chain, chain ID 4663): 0xD75AE454Af29F869f0dc96C94AC6886528C54C7F', '']
    (site_dir / 'llms.txt').write_text('\n'.join(llms), encoding='utf-8')
    return len(items)
