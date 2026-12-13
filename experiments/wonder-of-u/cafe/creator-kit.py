"""Bundle this sample's playable ZIP, editable source and offline notebook for authors."""
from hashlib import sha256
from pathlib import Path
from subprocess import run
import sys
from tempfile import TemporaryDirectory
from zipfile import ZipFile, ZipInfo

here = Path(__file__).resolve().parent
repo = here.parents[2]
mod = here / 'mod'
out = Path(sys.argv[1])
out.parent.mkdir(parents=True, exist_ok=True)
package = 'GERainCafe-0.1.1.mod.zip'
# Keep this handoff tied to the ZIP that was tested with a fresh and an upgraded game.
with TemporaryDirectory() as tmp:
    run([sys.executable, str(mod / 'build.py'), tmp], check=True)
    data = (Path(tmp) / package).read_bytes()
    if sha256(data).hexdigest() != '6cc5c3ac72bb95cb38020323865a2339a26fe0cd54d6f2b45e114274edb30df7':
        raise ValueError('Review the playable version and author notes before changing the kit')

files = {
    '先读我.txt': (here / '先读我.txt').read_text(encoding='utf-8').encode('utf-8-sig'),
    '创作手记.html': (repo / 'examples/creator/cafe.html').read_text(encoding='utf-8').encode('utf-8'),
    package: data,
    '作品工程/作品接续.md': (here / '作品接续.md').read_text(encoding='utf-8').encode('utf-8'),
    '作品工程/LICENSE': (repo / 'LICENSE').read_text(encoding='utf-8').encode('utf-8'),
}
for name in ('boot.json', 'street.js', 'cafe.css', 'cafe.twee', 'build.py'):
    files['作品工程/' + name] = (mod / name).read_text(encoding='utf-8').encode('utf-8')
with ZipFile(out, 'x') as archive:
    for name, content in files.items():
        info = ZipInfo(name)
        info.create_system = 3
        info.external_attr = 0o100644 << 16
        archive.writestr(info, content)
print(sha256(out.read_bytes()).hexdigest())
