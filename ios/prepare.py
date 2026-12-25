"""Stage the Android editor, rabbit icon, surface interpreter and supplier links for Xcode."""
from pathlib import Path
import json
import re
import shutil
import subprocess

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'build/ios-resources'
OUT.mkdir(parents=True, exist_ok=True)
shutil.copytree(ROOT/'assets', OUT/'assets', dirs_exist_ok=True)
main = (ROOT/'src/com/thedynamiclinker/optimal/MainActivity.java').read_text()
references = dict(re.findall(r'case "([\w-]+)": url = "(https://[^"]+)";', main))
assert len(references) >= 15
(OUT/'References.json').write_text(json.dumps(references))
surface = (ROOT/'src/org/yhwh/surface/SurfaceScript.java').read_text()
(OUT/'Surface.js').write_text(json.loads(re.search(r'SOURCE = (".*");', surface)[1]))
# Provide the iOS host's actual operations to the model instead of Android service contracts.
workshop = OUT/'assets/workshop.js'
source = workshop.read_text()
lines = source.splitlines(keepends=True)
for index, line in enumerate(lines):
    if line.startswith("    'For Android capabilities outside browser APIs"):
        lines[index] = """    'This is the iOS host. Isolated page blocks have browser APIs and local storage. Use file inputs for document selection. Embedded programs support readText, saveText, shareText, location and scanFolder. Supported host requests: '+JSON.stringify(native),\n"""
    elif line.startswith("    'An installed definition can also attach surface entries"):
        lines[index] = """    'Use surface entries of kind dom to change an existing editor element. Each takes a CSS selector and a set object with text, description or style. Choose selectors from the user or the runtime inventory: '+JSON.stringify(surface||{}),\n"""
workshop.write_text(''.join(lines).replace('Android folder','Files folder').replace('Android Files','Files').replace('Android app','iOS app').replace('on Android','on iOS').replace('Waiting for Android','Waiting for iOS'))
# Avoid exposing remote scripts in the privileged studio. Features use a separate WKWebView.
index = OUT/'assets/index.html'
policy = "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; connect-src 'self' blob: data:; worker-src blob:; object-src 'none'; frame-src 'none'; base-uri 'none'; form-action 'none'"
index.write_text(index.read_text().replace('<meta charset="utf-8">', '<meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="' + policy + '">'))
catalog = OUT/'Images.xcassets'
icons = catalog/'AppIcon.appiconset'
icons.mkdir(parents=True, exist_ok=True)
(catalog/'Contents.json').write_text(json.dumps({'info': {'author':'xcode','version':1}}))
(icons/'Contents.json').write_text(json.dumps({'info': {'author':'xcode','version':1},
    'images':[{'idiom':'universal','platform':'ios','size':'1024x1024','filename':'Optimal.png'}]}))
if shutil.which('sips'):
    subprocess.run(['sips','-z','1024','1024',str(ROOT/'res/drawable-nodpi/optimal_legacy.png'),'--out',str(icons/'Optimal.png')],check=True)
