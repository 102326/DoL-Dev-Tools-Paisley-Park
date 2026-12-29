"""Build or recheck a local development ZIP against a full Git commit. Never publishes."""
import argparse
import hashlib
import json
import posixpath
import re
import stat
import subprocess
import unicodedata
import zipfile
from pathlib import Path, PurePosixPath
from urllib.parse import unquote

REPO = Path(__file__).resolve().parents[2]
SKILL = '.agents/skills/dol-dev-tools-paisley-park/'
REQUIRED = {
    '.gitattributes', '.gitignore', 'AGENTS.md', 'DoL-Dev.cmd', 'LICENSE',
    'README.md', 'README.en.md', 'package-lock.json', 'package.json',
    'docs/CURRENT_STATUS.md', 'scripts/dol-dev.cjs', 'scripts/lib/test-app.cjs',
    'scripts/lib/play-task.cjs', 'scripts/lib/play-session.cjs', 'scripts/lib/dev-delivery.cjs',
}
ROOTS = {'docs', 'examples', 'integrations', 'probes', 'schemas', 'scripts'}
SKILL_FILES = {SKILL + name for name in ('SKILL.md', 'agents/openai.yaml', 'scripts/resolve.cjs')}
SUFFIXES = {'.cjs', '.css', '.html', '.java', '.js', '.json', '.md', '.py'}


def need(ok, reason):
    if not ok:
        raise ValueError(reason)


def git(*args, data=None):
    return subprocess.check_output(['git', *args], cwd=REPO, input=data)


def expected_files(commit):
    """Account for attributes on both directories and leaf paths of the requested tree."""
    files, paths = {}, set()
    for row in git('ls-tree', '-rz', commit).split(b'\0'):
        if not row:
            continue
        info, raw = row.split(b'\t', 1)
        mode, kind, oid = info.decode().split()
        name = raw.decode()
        files[name] = (mode, kind, oid)
        paths.add(name)
        paths.update(p.as_posix() for p in PurePosixPath(name).parents if str(p) != '.')
    query = b''.join(s.encode() + b'\0' for s in sorted(paths))
    answers = git('check-attr', '--source=' + commit, '-z', '--stdin', 'export-ignore', data=query).split(b'\0')
    need(len(answers) == 3 * len(paths) + 1, 'Incomplete attribute query')
    ignored = {answers[i].decode() for i in range(0, len(answers)-1, 3) if answers[i+2] == b'set'}
    expected = {}
    for name, (mode, kind, oid) in files.items():
        p = PurePosixPath(name)
        if name in ignored or any(str(parent) in ignored for parent in p.parents):
            continue
        need(kind == 'blob' and mode in ('100644', '100755'), 'Non-regular Git entry')
        need(name in REQUIRED | SKILL_FILES or
             (p.parts[0] in ROOTS and p.suffix in SUFFIXES), 'Review export path: ' + name)
        need(not set(p.parts).intersection({'artifacts', 'node_modules', 'browser-profile', '.git', 'tests'}),
             'Excluded directory included')
        expected[name] = oid
    need(REQUIRED | SKILL_FILES <= set(expected), 'Required tool or Skill missing')
    return expected


def anchors(text):
    result = set(re.findall(r'<(?:a|h[1-6])\s+(?:id|name)="([^"]+)"', text, re.I))
    for heading in re.findall(r'^#{1,6} +(.+?) *#*$', text, re.M):
        heading = re.sub(r'\[([^\]]+)\]\([^)]+\)', r'\1', heading)
        slug = re.sub(r'[^\w -]', '', heading.lower()).replace(' ', '-')
        current, count = slug, 0
        while current in result:
            count += 1
            current = slug + '-' + str(count)
        result.add(current)
    return result


def links(docs, names):
    """Check local inline Markdown links and fragments used by the GE tool guides."""
    headings = {name: anchors(text) for name, text in docs.items()}
    checked, failures = 0, []
    for name, text in docs.items():
        text = re.sub(r'^ *~~~.*?^ *~~~ *$|^ *\x60{3}.*?^ *\x60{3} *$', '', text, flags=re.M | re.S)
        for raw in re.findall(r'\[[^\]\n]*\]\(([^)\s]+)\)', text):
            if re.match(r'(?i)^(?:https?://|mailto:)', raw):
                continue
            dest, _, section = unquote(raw).partition('#')
            target = posixpath.normpath(posixpath.join(posixpath.dirname(name), dest)) if dest else name
            if target not in names or (section and section not in headings.get(target, set())):
                failures.append(name + ' -> ' + raw)
            checked += 1
    need(not failures, 'Missing local references: ' + repr(failures))
    return checked


def audit(file, prefix, commit, expected):
    docs, rows, unique = {}, [], set()
    with zipfile.ZipFile(file) as z:
        need(z.comment == commit.encode(), 'Unexpected archive commit')
        for item in z.infolist():
            full = item.filename
            key = unicodedata.normalize('NFC', full.rstrip('/')).casefold()
            need(item.orig_filename == full and full.startswith(prefix)
                 and not re.search(r'[\\:\x00-\x1f\x7f]', full)
                 and all(part not in ('', '.', '..') and not part.endswith((' ', '.'))
                         for part in full.rstrip('/').split('/')), 'Invalid archive path')
            need(key not in unique, 'Colliding portable ZIP paths')
            unique.add(key)
            mode = stat.S_IFMT(item.external_attr >> 16)
            need(mode in (0, stat.S_IFDIR if item.is_dir() else stat.S_IFREG), 'Non-regular ZIP member')
            if item.is_dir():
                continue
            name = full[len(prefix):]
            need(name in expected, 'Unlisted ZIP member')
            # ZIP reads validate CRC. Git object ID and content SHA-256 cover different identities.
            data = z.read(item)
            blob = hashlib.sha1(b'blob %d\0' % len(data) + data).hexdigest()
            need(blob == expected[name], 'ZIP vs Git blob mismatch: ' + name)
            text = data.decode('utf-8')
            need(not re.search(r'(?:/Users/[^ /]{2,}/|[A-Z]:\\Users\\[^\\\s]+\\|-----BEGIN [A-Z ]*PRIVATE KEY'
                               r'|(?:github_pat_|gh[pousr]_)[A-Za-z0-9_]{25,}|AKIA[A-Z0-9]{16})', text),
                 'Review local data in ' + name)
            if name.endswith('.md'):
                docs[name] = text
            rows.append({'path':name, 'gitBlob':blob, 'size':len(data), 'sha256':hashlib.sha256(data).hexdigest()})
        need({x['path'] for x in rows} == set(expected), 'Incomplete ZIP')
        root = json.loads(z.read(prefix + 'package.json'))
        lock = json.loads(z.read(prefix + 'package-lock.json'))
        need(set(lock['packages']) == {''} and not root.get('dependencies'), 'Recheck production dependencies')
        for field in ('name', 'version', 'engines'):
            need(lock['packages'][''][field] == root[field], 'Root / lock mismatch')
        need(lock['version'] == root['version'] and lock['name'] == root['name'], 'Lock identity mismatch')
        checked = links(docs, set(expected))
    return sorted(rows, key=lambda x: x['path']), checked


def prepare(commit, output, verify=False):
    need(re.fullmatch('[a-f0-9]{40}', commit) and git('cat-file', '-t', commit).strip() == b'commit',
         'Supply an exact full Git commit')
    version = json.loads(git('show', commit+':package.json'))['version']
    need(re.fullmatch(r'9\.[0-9]+\.[0-9]+(?:-[0-9A-Za-z.-]+)?', version), 'Unexpected GE version')
    expected = expected_files(commit)
    label = 'DoL-Dev-Tools-' + version
    prefix = label + '/'
    archive = output / (label + '.zip')
    if not verify:
        output.mkdir(mode=0o700)
        with archive.open('xb') as stream:
            subprocess.run(['git', '-c', 'core.autocrlf=false', '-c', 'core.eol=lf', 'archive',
                            '--format=zip', '--prefix='+prefix, commit], cwd=REPO, stdout=stream, check=True)
    need(archive.is_file() and not archive.is_symlink(), 'Expected a regular ZIP file')
    rows, checked = audit(archive, prefix, commit, expected)
    digest = hashlib.sha256(archive.read_bytes()).hexdigest()
    manifest = {'version':version, 'commit':commit, 'prefix':prefix,
                'zip':{'name':archive.name, 'sha256':digest, 'size':archive.stat().st_size},
                'files':rows}
    for name, value in (
        ('artifact-manifest.json', json.dumps(manifest, ensure_ascii=False, indent=2) + '\n'),
        ('SHA256SUMS.txt', digest + '  ' + archive.name + '\n'),
    ):
        path = output / name
        if not verify:
            with path.open('xb') as stream:
                stream.write(value.encode())
        need(not path.is_symlink() and path.read_bytes() == value.encode(), 'Receipt mismatch: '+name)
    return {'commit':commit,'version':version,'zip':archive.name,'sha256':digest,
            'files':len(rows),'localLinks':checked,'result':'verified'}


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('commit')
    parser.add_argument('output', type=Path)
    parser.add_argument('--verify', action='store_true', help='Compare existing ZIP and manifest without writing.')
    args = parser.parse_args()
    print(json.dumps(prepare(args.commit, args.output, args.verify)))
