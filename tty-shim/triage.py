# Sorts the failing cases of a run.sh run by cause.
import re, collections, pathlib
here = pathlib.Path(__file__).parent
FILES = ['block', 'term', 'border', 'clip', 'coverage', 'hyperlink', 'underline']
RULES = [
    ('missing feature: replay', r'replay'),
    ('only absolute URLs are links here', r'invalid targets \.\.\. (accepts every|reports once|reports on every|unlinks the cells)'),
    ('the shim writes no titles', r'title|after a long frame'),
    ('same color as the text, so not sent', r'default keywords against'),
    ('tty-only: floats that leave their clip', r'no clip target'),
    ('state of tty\'s host, not the engine', r'capabilities \.\.\.|element capacity'),
    ('caret', r'caret'),
    ('missing feature: grapheme clusters', r'grapheme'),
    ('missing feature: line mode row offset', r'row offset'),
    ('not planned: border.bg (tty-only)', r'bg|hex colors|system colors \.\.\. renders side|corners \.\.\. styles top|accepts every structured'),
    ('engine gap: rounded corners', r'rounded|renders borders and padding'),
    ('engine gap: inline formatting', r'inline box|pre-line|nowrap|line separator|block inside'),
    ('kept CSS: ZWSP is a break opportunity', r'zero-width space'),
    ('ignored: tty clip-depth limit', r'over-deep nesting'),
]
total = passed = 0
groups = collections.OrderedDict((k, []) for k, _ in RULES)
other = []
for f in FILES:
    t = re.sub(r'\x1b\[[0-9;]*m', '', (here / f'out-{f}.txt').read_text())
    head = t.split(' ERRORS ')[0]
    headers = set(re.findall(r'^( *.*) \.\.\.$', head, re.M))
    leaves = [l for l in head.split('\n') if re.search(r' \.\.\. (ok|FAILED)( \(|$)', l)
              and re.sub(r' \.\.\. (ok|FAILED).*', '', l) not in headers]
    total += len(leaves)
    passed += sum(' ... ok' in l for l in leaves)
    tail = t.split(' FAILURES ')[-1] if ' FAILURES ' in t else ''
    for name in re.findall(r'^(.*) => ', tail, re.M):
        line = f'{f}: {name}'
        for k, r in RULES:
            if re.search(r, line):
                groups[k].append(line)
                break
        else:
            other.append(line)
print(f'{passed}/{total} pass')
for k, v in groups.items():
    if v:
        print(f'{len(v):3} {k}')
for o in other:
    print('  unclassified:', o)
