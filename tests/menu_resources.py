"""Audit prepared menu files. Usage: python3 tests/menu_resources.py APP JP EU US"""
import json
from pathlib import Path
import re
import sys


def audit(app, regions):
    folder = app / 'js/gm/resource'
    buttons = json.loads((folder / 'imagebuttons.json').read_text())
    messages = json.loads((folder / 'messages.json').read_text())
    locales = [key for key in buttons['close-config']
               if key.split('_')[0] in regions and '(' not in key]
    if not locales:
        raise ValueError('No matching languages')
    errors = set()
    refs = 0
    for path in [*app.glob('index*.html'), *(app / 'views').glob('*.html')]:
        source = re.sub(r'<!--.*?-->', '', path.read_text(), flags=re.S)
        for src in re.findall(r"""\bsrc=["'](\.?/?img/[^"']+)""", source):
            if not (app / src).is_file():
                errors.add((path.name, src))
        for key in re.findall(r'data-msg-id="([^"]+)"', source):
            group, _, code = key.partition('.')
            for locale in locales:
                refs += 1
                if key in buttons:
                    name = buttons[key].get(locale, {}).get('text', '')
                    if not (app / name).is_file():
                        errors.add((path.name, key, locale, name))
                elif 'text' not in messages.get(group, {}).get(code, {}).get(locale, {}):
                    errors.add((path.name, key, locale))
    for path in [*app.glob('*.css'), *(app / 'css').glob('*.css')]:
        css = re.sub(r'/\*.*?\*/', '', path.read_text(), flags=re.S)
        for name in re.findall(r"""url\(['"]?([^'")]+)""", css):
            if 'img/' not in name:
                continue
            prefix = 'file:///vol/content/app/HexagonRe_for_1.0j/'
            image = app / name[len(prefix):] if name.startswith(prefix) else path.parent / name
            if not image.is_file():
                # The legacy TV zoom rule has no corresponding TV element.
                if name.endswith('/110-00_sv_bg_gamePad_zoom01.png') and path.name == 'style-tv.css':
                    if not any('id="zoom-level-ui"' in f.read_text() for f in
                               [app / 'index.html', *(app / 'views').glob('*-tv*.html')]):
                        print('Unused TV zoom rule:', name)
                        continue
                errors.add((path.name, name))
    print(regions, len(locales), 'languages,', refs, 'localized references,', len(errors), 'issues')
    return sorted(errors)


if __name__ == '__main__':
    problems = audit(Path(sys.argv[1]), sys.argv[2:])
    for issue in problems:
        print(*issue)
    sys.exit(bool(problems))
