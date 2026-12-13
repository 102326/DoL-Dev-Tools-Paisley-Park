"""Build the ZIP that goes directly into ModLoader. No game or save inputs."""
from hashlib import sha256
import json
from pathlib import Path
import sys
from zipfile import ZipFile, ZipInfo

root = Path(__file__).resolve().parent
boot = json.loads((root / "boot.json").read_text(encoding="utf-8"))
files = ["boot.json", *boot["scriptFileList"], *boot["styleFileList"], *boot["tweeFileList"]]
if files != ["boot.json", "street.js", "cafe.css", "cafe.twee"]:
    raise ValueError("Review package contents before changing the list")
out = Path(sys.argv[1]) if len(sys.argv) > 1 else root / "dist"
out.mkdir(parents=True, exist_ok=True)
target = out / f'{boot["name"]}-{boot["version"]}.mod.zip'
with ZipFile(target, "x") as archive:
    for name in files:
        info = ZipInfo(name)
        info.create_system = 3
        info.external_attr = 0o100644 << 16
        archive.writestr(info, (root / name).read_text(encoding="utf-8").encode("utf-8"))
print(target.name, sha256(target.read_bytes()).hexdigest())
