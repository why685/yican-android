"""Publish already validated local artifacts using the repository's short-lived CI token."""
import hashlib
import io
import json
import os
from pathlib import Path
import re
import urllib.error
import urllib.parse
import urllib.request
import zipfile

REPOSITORY = 'why685/yican-android'
API = 'https://api.github.com/repos/' + REPOSITORY

def sha(data):
    return hashlib.sha256(data).hexdigest()

def checked_file(root, relative, expected):
    root = Path(root).resolve()
    path = (root / relative).resolve()
    if not path.is_relative_to(root) or not path.is_file():
        raise ValueError('Invalid artifact path')
    data = path.read_bytes()
    if sha(data) != expected:
        raise ValueError('Artifact checksum mismatch: ' + relative)
    return data

def verify_payload(root, manifest):
    if manifest['repository'] != REPOSITORY or not re.fullmatch(r'v\d+\.\d+\.\d+', manifest['tag']):
        raise ValueError('Invalid repository or tag')
    if not re.fullmatch(r'[0-9a-f]{40}', manifest['targetCommit']):
        raise ValueError('Invalid target commit')
    version = manifest['tag'][1:]
    expected = {'YiCan-' + version + '.apk', 'YiCan-' + version + '.apk.sha256',
                'YiCan-Android-Source-' + version + '.zip', 'update.json'}
    if set(manifest['assets']) != expected:
        raise ValueError('Unexpected asset list')
    assets = {}
    for name, info in manifest['assets'].items():
        if 'parts' in info:
            data = b''.join(checked_file(root, p['path'], p['sha256']) for p in info['parts'])
        else:
            data = checked_file(root, info['path'], info['sha256'])
        if sha(data) != info['sha256'] or len(data) != info['size']:
            raise ValueError('Assembled asset mismatch: ' + name)
        assets[name] = data
    apk_name = 'YiCan-' + version + '.apk'
    update = json.loads(assets['update.json'])
    if (update['schemaVersion'] != 1 or update['versionName'] != version
        or update['versionCode'] != manifest['versionCode']
        or update['sha256'] != sha(assets[apk_name])
        or update['apkUrl'] != 'https://github.com/' + REPOSITORY + '/releases/download/' + manifest['tag'] + '/' + apk_name):
        raise ValueError('Update manifest mismatch')
    if assets[apk_name + '.sha256'].decode().strip() != sha(assets[apk_name]) + '  ' + apk_name:
        raise ValueError('Checksum sidecar mismatch')
    with zipfile.ZipFile(io.BytesIO(assets['YiCan-Android-Source-' + version + '.zip'])) as archive:
        forbidden = [n for n in archive.namelist() if re.search(r'(?i)(?:^|/)(?:signing|local)\.properties$|\.(?:jks|keystore)$|(?:^|/)(?:quality-assurance|toolchain|release-payload)/', n)]
        if forbidden:
            raise ValueError('Private or local files in source archive')
    return assets

class GitHub:
    def __init__(self, token):
        self.token = token

    def request(self, method, url, data=None, binary=False):
        host = urllib.parse.urlsplit(url).hostname
        if host not in {'api.github.com', 'uploads.github.com'}:
            raise ValueError('Unexpected authenticated host')
        body = data if binary else (json.dumps(data).encode() if data is not None else None)
        headers = {'Authorization': 'Bearer ' + self.token, 'Accept': 'application/vnd.github+json',
                   'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'YiCan-Verified-Release',
                   'Content-Type': 'application/octet-stream' if binary else 'application/json'}
        class NoRedirect(urllib.request.HTTPRedirectHandler):
            def redirect_request(self, *args):
                return None
        request = urllib.request.Request(url, data=body, headers=headers, method=method)
        with urllib.request.build_opener(NoRedirect()).open(request, timeout=180) as response:
            return json.load(response)

    def optional(self, url):
        try:
            return self.request('GET', url)
        except urllib.error.HTTPError as error:
            if error.code == 404:
                return None
            raise

def publish(root, manifest, api):
    assets = verify_payload(root, manifest)
    commit = api.request('GET', API + '/git/commits/' + manifest['targetCommit'])
    if commit['sha'] != manifest['targetCommit']:
        raise ValueError('Target commit mismatch')
    release = api.optional(API + '/releases/tags/' + manifest['tag'])
    tag = api.optional(API + '/git/ref/tags/' + manifest['tag'])
    marker = '<!-- yican-apk-sha256:' + sha(assets['YiCan-' + manifest['tag'][1:] + '.apk']) + ' -->'
    if release or tag:
        if not release or not release['draft'] or marker not in release.get('body', ''):
            raise ValueError('Version already occupied; refusing to overwrite')
    else:
        notes = checked_file(root, manifest['notes']['path'], manifest['notes']['sha256']).decode('utf-8')
        release = api.request('POST', API + '/releases', {
            'tag_name': manifest['tag'], 'target_commitish': manifest['targetCommit'],
            'name': '味决 Android ' + manifest['tag'][1:], 'body': notes + '\n\n' + marker,
            'draft': True, 'prerelease': False})
    existing = {a['name']: a for a in api.request('GET', API + '/releases/' + str(release['id']) + '/assets')}
    for name, data in assets.items():
        if name in existing:
            if existing[name].get('digest') != 'sha256:' + sha(data):
                raise ValueError('Existing draft asset differs; refusing overwrite')
            continue
        uploaded = api.request('POST', release['upload_url'].split('{')[0] + '?name=' + urllib.parse.quote(name), data, True)
        if uploaded['size'] != len(data) or uploaded.get('digest') not in {None, 'sha256:' + sha(data)}:
            raise ValueError('Uploaded asset mismatch: ' + name)
    final_assets = api.request('GET', API + '/releases/' + str(release['id']) + '/assets')
    if {a['name'] for a in final_assets} != set(assets):
        raise ValueError('Unexpected release assets; keep draft for inspection')
    result = api.request('PATCH', API + '/releases/' + str(release['id']), {'draft': False, 'make_latest': 'true'})
    print(json.dumps({'release': result['html_url'], 'assets': len(final_assets)}))

if __name__ == '__main__':
    root = Path('release-payload').resolve()
    manifest = json.loads((root / 'manifest.json').read_text(encoding='utf-8'))
    token = os.environ.get('GH_TOKEN', '')
    if not token or os.environ.get('GITHUB_REPOSITORY') != REPOSITORY:
        raise ValueError('Repository CI authentication required')
    publish(root, manifest, GitHub(token))
