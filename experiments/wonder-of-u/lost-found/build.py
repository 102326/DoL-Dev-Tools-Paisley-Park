"""Build the isolated station desk candidate from its four reviewed members."""
from hashlib import sha256
from io import BytesIO
import json
from pathlib import Path
import sys
from zipfile import ZipFile, ZipInfo

root = Path(__file__).resolve().parent
output = Path(sys.argv[1])
boot = json.loads((root / "boot.json").read_text(encoding="utf-8"))
members = ["boot.json", *boot["scriptFileList"], *boot["styleFileList"], *boot["tweeFileList"]]
if (boot["name"], boot["version"]) != ("GELostDesk", "0.1.0") or boot["imgFileList"] or members != [
    "boot.json", "desk.js", "desk.css", "desk.twee"
]:
    raise ValueError("Review the version and four ZIP members before rebuilding")

data = BytesIO()
with ZipFile(data, "w") as archive:
    for name in members:
        item = ZipInfo(name)
        item.create_system = 3
        item.external_attr = 0o100644 << 16
        archive.writestr(item, (root / name).read_text(encoding="utf-8").encode("utf-8"))

output.mkdir(parents=True, exist_ok=True)
target = output / "GELostDesk-0.1.0.mod.zip"
with target.open("xb") as stream:
    stream.write(data.getvalue())
print(target.name, sha256(target.read_bytes()).hexdigest())
