"""Builds the website from web/ and contracts/.

   docs/             the published site (GitHub Pages serves this folder)
   dist/index.html   the same site as one self-contained file, for offline preview

Only the Python standard library is needed:  python3 web/build.py
docs/config.js, docs/CNAME and any file you add to docs/logos/ are never overwritten.
"""
import base64, gzip, json, pathlib, re, shutil

root = pathlib.Path(__file__).resolve().parent
repo = root.parent
src = root / 'src'
fonts = root / 'fonts'


def inline(s):
    s = re.sub(r'\*\*(.+?)\*\*', r'<b>\1</b>', s)
    s = re.sub(r'\[([^\]]+)\]\(([^)]+)\)', r'<a class="u" href="\2">\1</a>', s)
    return s


def parse_lang(lines, where):
    doc = {'title': '', 'desc': '', 'callout': [], 'sections': [], 'faq': []}
    i = 0
    sec = None
    while i < len(lines):
        line = lines[i].rstrip()
        i += 1
        if not line:
            continue
        if line.startswith('## '):
            sec = {'h': inline(line[3:]), 'b': []}
            doc['sections'].append(sec)
        elif line.startswith('# '):
            doc['title'] = line[2:]
        elif line.startswith('desc: '):
            doc['desc'] = line[6:]
        elif line.startswith('> '):
            doc['callout'].append(inline(line[2:]))
        elif line.startswith('? '):
            a = lines[i].rstrip()
            assert a.startswith('= '), f'{where}: FAQ question without an answer: {line}'
            i += 1
            doc['faq'].append([line[2:], inline(a[2:])])
        else:
            assert sec is not None, f'{where}: text outside a section: {line[:60]}'
            b = sec['b']
            if line.startswith('- ') or line.startswith('[ ] '):
                kind = 'ul' if line.startswith('- ') else 'check'
                text = inline(line[2:] if kind == 'ul' else line[4:])
                if b and b[-1][0] == kind and lines[i - 2].strip():
                    b[-1][1].append(text)
                else:
                    b.append([kind, [text]])
            elif line.startswith('| '):
                row = [inline(c.strip()) for c in line.strip().strip('|').split('|')]
                if b and b[-1][0] == 'table' and lines[i - 2].strip():
                    assert len(row) == len(b[-1][1][0]), f'{where}: table rows differ in column count: {line}'
                    b[-1][1].append(row)
                else:
                    b.append(['table', [row]])
            elif line.startswith('^ '):
                label, text = line[2:].split(' | ', 1)
                b.append(['aside', [label, inline(text)]])
            elif line == '```':
                code = []
                while lines[i].rstrip() != '```':
                    code.append(lines[i].rstrip())
                    i += 1
                i += 1
                b.append(['code', '\n'.join(code)])
            elif line.startswith('_') and line.endswith('_'):
                b.append(['note', inline(line[1:-1])])
            elif line.startswith('{{'):
                b.append([line.strip('{}'), ''])
            else:
                b.append(['p', inline(line)])
    assert doc['title'] and doc['desc'], f'{where}: title or desc is empty'
    return doc


def parse_doc(path):
    text = path.read_text(encoding='utf-8')
    head, *parts = re.split(r'^=== (en)\s*$', text, flags=re.M)
    meta = dict(l.split(': ', 1) for l in head.strip().splitlines())
    for lang, body in zip(parts[::2], parts[1::2]):
        meta[lang] = parse_lang(body.splitlines(), f'{path.name}[{lang}]')
    assert 'en' in meta, f'{path.name}: the === en part is missing'
    return meta


def load_docs():
    order = (src / 'articles' / '_order.txt').read_text().split()
    files = {p.stem: p for p in (src / 'articles').glob('*.md')}
    assert sorted(order) == sorted(files), f'_order.txt does not match the files: {set(order) ^ set(files)}'
    articles = [parse_doc(files[s]) for s in order]
    for a, s in zip(articles, order):
        assert a['slug'] == s, s
    legal = {p.stem: parse_doc(p) for p in sorted((src / 'legal').glob('*.md'))}
    return articles, legal


def read(name):
    return (src / name).read_text(encoding='utf-8')


faces = [
    ('Newsreader Variable', '200 800', fonts / 'newsreader-latin-standard-normal.woff2'),
    ('Schibsted Grotesk Variable', '400 900', fonts / 'schibsted-grotesk-latin-wght-normal.woff2'),
]
font_css = '/* Newsreader & Schibsted Grotesk — SIL Open Font License 1.1 */\n'
for family, weight, path in faces:
    b64 = base64.b64encode(path.read_bytes()).decode()
    font_css += (f"@font-face{{font-family:'{family}';font-style:normal;font-weight:{weight};font-display:swap;"
                 f"src:url(data:font/woff2;base64,{b64}) format('woff2')}}\n")

def brand_icon(name):
    """An official mark from an icon package (see src/icons/SOURCES.txt)."""
    s = read(f'icons/{name}.svg').strip()
    s = re.sub(r'<title>.*?</title>', '', s)
    box = re.search(r'viewBox="([^"]+)"', s).group(1)
    inner = re.search(r'<svg[^>]*>(.*)</svg>', s, re.S).group(1).strip()
    return f'<svg viewBox="{box}" fill="currentColor" aria-hidden="true">{inner}</svg>'


USED_LOGOS = ()   # other brands' logos to embed in index.html (empty = built-in icons only)


def logo_data():
    """Embeds the logo files named in USED_LOGOS from static/logos/."""
    kinds = {'.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp'}
    return {p.stem: f'data:{kinds[p.suffix.lower()]};base64,{base64.b64encode(p.read_bytes()).decode()}'
            for p in sorted((root / 'static' / 'logos').glob('*')) if p.suffix.lower() in kinds and p.stem in USED_LOGOS}


articles, legal = load_docs()
dumps = lambda o: json.dumps(o, ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/')

# smart contract (compiled by scripts/compile.js) and the small wallet library
contracts = repo / 'contracts'
artifact = json.loads((contracts / 'artifact.json').read_text())
vault = {k: artifact[k] for k in ('abi', 'bytecode', 'deployedBytecode', 'immutables', 'compiler')}
vault['source'] = (contracts / 'LoomgateVault.sol').read_text(encoding='utf-8')
token_artifact = json.loads((contracts / 'artifact-token.json').read_text())
token_vault = {k: token_artifact[k] for k in ('abi', 'bytecode', 'deployedBytecode', 'immutables', 'compiler')}
token_vault['source'] = (contracts / 'LoomgateTokenVault.sol').read_text(encoding='utf-8')
# released contracts that vaults already on chain may use: recognised, never deployed again
legacy = []
for kind, f in (('eth', 'artifact-v0.4.json'), ('token', 'artifact-token-v0.4.json')):
    a = json.loads((contracts / f).read_text())
    legacy.append({'kind': kind, 'version': '0.4', 'deployedBytecode': a['deployedBytecode'], 'immutables': a['immutables']})
vendor = (root / 'vendor' / 'viem.min.js').read_text(encoding='utf-8')
assert '</script' not in vendor.lower()

content = '\n'.join([
    '/* viem (MIT licence), only the encoding helpers */', vendor, f'const VAULT = {dumps(vault)};', f'const TOKEN_VAULT = {dumps(token_vault)};', f'const LEGACY_VAULTS = {dumps(legacy)};',
    read('content.common.js'), read('content.en.js'), read('content.pay.js'),
    f'const ARTICLES = {dumps(articles)};', f'const LEGAL = {dumps(legal)};',
    f'const BRAND_ICONS = {dumps({n: brand_icon(n) for n in ("x", "github")})};',
    f'const LOGO_DATA = {dumps(logo_data())};',
    'const AGENT_FILES = /*__AGENT__*/null;',
])

html = read('index.template.html')
for marker, text in {
    '/*__FONTS__*/': font_css,
    '/*__CSS__*/': read('styles.css'),
    '/*__CONTENT__*/': content,
    '/*__JS__*/': read('app.js').replace('/*__MODULES__*/', '\n'.join(read(n) for n in ('onchain.js', 'sim.js', 'dapp.js', 'pay.js', 'community.js'))),
}.items():
    assert marker in html, marker
    html = html.replace(marker, text)

assert '<!--__CONFIG_FILE__-->' in html
out = repo / 'dist'
out.mkdir(exist_ok=True)
# the single file has no agent/ folder next to it, so it carries the two connector files itself (gzip + base64)
assert html.count('/*__AGENT__*/null') == 1
packed = dumps({n: base64.b64encode(gzip.compress((root / 'static' / 'agent' / n).read_bytes(), 9, mtime=0)).decode()
                for n in ('loomgate-mcp.mjs', 'keygen.mjs')})
(out / 'index.html').write_text(html.replace('<!--__CONFIG_FILE__-->\n', '').replace('/*__AGENT__*/null', packed), encoding='utf-8')

# docs/ is rebuilt piece by piece, so files that belong to the site owner stay untouched
site = repo / 'docs'
site.mkdir(exist_ok=True)
for name in ('agent', 'contract', 'docs'):
    shutil.rmtree(site / name, ignore_errors=True)
shutil.copytree(root / 'static', site, dirs_exist_ok=True)
(site / 'contract').mkdir()
shutil.copy(contracts / 'LoomgateVault.sol', site / 'contract')
(site / '.nojekyll').write_text('')
if not (site / 'config.js').exists():
    shutil.copy(root / 'config.default.js', site / 'config.js')
    print('docs/config.js created from web/config.default.js')
(site / 'index.html').write_text(html.replace('<!--__CONFIG_FILE__-->', '<script src="config.js"></script>'), encoding='utf-8')
import static_docs
static_docs.build(articles, site)
print('docs/ ready | index.html', round(len(html.encode()) / 1024), 'KB |', len(articles), 'articles |', len(legal), 'legal documents')
