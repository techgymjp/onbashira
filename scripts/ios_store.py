#!/usr/bin/env python3
"""App Store Connect のストア掲載情報を App Store Connect API で登録する (GitHub Actions の「iOS store listing」用)。

登録するもの:
  - 言語ごとの名前・サブタイトル・プライバシーポリシー URL (App 情報)
  - 言語ごとの概要・キーワード・プロモーション用テキスト・サポート URL (バージョン)
  - 言語ごとのスクリーンショット (iPhone 6.3 インチ、2622×1206)。その言語で表示したゲーム画面 (metadata/<言語>/screenshots.txt に画像の接頭辞)
  - 著作権、審査へのメモ、バージョン番号 (package.json の version にそろえる)
審査への提出はしない (App Store Connect の画面で行う)。

参考実装: techgymjp/bonsai の scripts/ios_store.py。
文章は docs/store/ios/metadata/<言語>/*.txt、画像は docs/store/ios/6.3inch/、審査へのメモは docs/store/ios/review-notes.txt。
環境変数: ASC_KEY_ID, ASC_ISSUER_ID, ASC_KEY_PATH (AuthKey_XXXX.p8 のパス), BUNDLE_ID
"""
import glob, hashlib, json, os, sys, time, urllib.error, urllib.request
import jwt  # PyJWT (pip install pyjwt cryptography)

ROOT = os.path.join(os.path.dirname(__file__), '..')
META = os.path.join(ROOT, 'docs/store/ios/metadata')
SHOTS = os.path.join(ROOT, 'docs/store/ios/6.3inch')
API = 'https://api.appstoreconnect.apple.com/v1'
SUPPORT_URL = 'https://techgym.jp/'
PRIVACY_URL = 'https://techgym.jp/privacy-policy/'
COPYRIGHT = '2026 TECH GYM K.K.'
# 「Dynamic Island 搭載 iPhone（中型ディスプレイ）」の欄 (6.3 インチの 2622×1206 を受け付ける)
DISPLAY_TYPE = os.environ.get('DISPLAY_TYPE', 'APP_IPHONE_61')
VERSION = json.load(open(os.path.join(ROOT, 'package.json')))['version']
EDITABLE = {'PREPARE_FOR_SUBMISSION', 'DEVELOPER_REJECTED', 'REJECTED', 'METADATA_REJECTED', 'INVALID_BINARY'}

def token():
    # 有効期限は短めに (Apple は 20 分を超えるものを受け付けない)。通信のたびに作り直す
    key = open(os.environ['ASC_KEY_PATH']).read()
    now = int(time.time())
    return jwt.encode({'iss': os.environ['ASC_ISSUER_ID'], 'iat': now - 30, 'exp': now + 600, 'aud': 'appstoreconnect-v1'},
                      key, algorithm='ES256', headers={'kid': os.environ['ASC_KEY_ID'], 'typ': 'JWT'})


def call(method, path, body=None, retry=2):
    url = path if path.startswith('http') else API + path
    req = urllib.request.Request(url, method=method, data=json.dumps(body).encode() if body is not None else None,
                                 headers={'Authorization': 'Bearer ' + token(), 'Content-Type': 'application/json'})
    try:
        with urllib.request.urlopen(req) as r:
            data = r.read()
            return json.loads(data) if data else {}
    except urllib.error.HTTPError as e:
        detail = e.read().decode(errors='replace')
        if e.code in (401, 429, 500, 502, 503) and retry > 0:  # 一時的なエラーは少し待ってやり直す
            time.sleep(5)
            return call(method, path, body, retry - 1)
        raise SystemExit(f'::error::{method} {path} -> {e.code}\n{detail}')


def read(loc, name):
    p = os.path.join(META, loc, name + '.txt')
    return open(p, encoding='utf-8').read().strip() if os.path.exists(p) else None


def upsert(kind, existing, loc, attrs, parent_rel, parent_type, parent_id):
    """言語ごとのローカライズを作る、またはあれば書き換える"""
    if loc in existing:
        call('PATCH', f'/{kind}/{existing[loc]}', {'data': {'type': kind, 'id': existing[loc], 'attributes': attrs}})
        return existing[loc]
    r = call('POST', f'/{kind}', {'data': {'type': kind, 'attributes': dict(attrs, locale=loc),
                                            'relationships': {parent_rel: {'data': {'type': parent_type, 'id': parent_id}}}}})
    return r['data']['id']


def upload_screenshots(loc_id, files):
    sets = call('GET', f'/appStoreVersionLocalizations/{loc_id}/appScreenshotSets')['data']
    s = next((x for x in sets if x['attributes']['screenshotDisplayType'] == DISPLAY_TYPE), None)
    if s:  # 前に入れたものは消して入れ直す
        for shot in call('GET', f"/appScreenshotSets/{s['id']}/appScreenshots")['data']:
            call('DELETE', f"/appScreenshots/{shot['id']}")
    else:
        s = call('POST', '/appScreenshotSets', {'data': {'type': 'appScreenshotSets', 'attributes': {'screenshotDisplayType': DISPLAY_TYPE},
                 'relationships': {'appStoreVersionLocalization': {'data': {'type': 'appStoreVersionLocalizations', 'id': loc_id}}}}})['data']
    ids = []
    for f in files:
        data = open(f, 'rb').read()
        r = call('POST', '/appScreenshots', {'data': {'type': 'appScreenshots', 'attributes': {'fileName': os.path.basename(f), 'fileSize': len(data)},
                 'relationships': {'appScreenshotSet': {'data': {'type': 'appScreenshotSets', 'id': s['id']}}}}})['data']
        for op in r['attributes']['uploadOperations']:
            part = data[op['offset']:op['offset'] + op['length']]
            req = urllib.request.Request(op['url'], method=op['method'], data=part,
                                         headers={h['name']: h['value'] for h in op.get('requestHeaders', [])})
            urllib.request.urlopen(req).read()
        call('PATCH', f"/appScreenshots/{r['id']}", {'data': {'type': 'appScreenshots', 'id': r['id'],
             'attributes': {'uploaded': True, 'sourceFileChecksum': hashlib.md5(data).hexdigest()}}})
        ids.append((r['id'], os.path.basename(f)))
    return ids


def main():
    app = call('GET', f"/apps?filter[bundleId]={os.environ['BUNDLE_ID']}")['data']
    if not app:
        raise SystemExit(f"::error::App Store Connect に {os.environ['BUNDLE_ID']} のアプリがありません。先に「新規 App」で作ってください")
    app = app[0]
    print('app:', app['attributes']['name'], app['id'], 'primary locale:', app['attributes']['primaryLocale'])

    # バージョン (提出前のもの)。番号を package.json にそろえる
    versions = call('GET', f"/apps/{app['id']}/appStoreVersions?filter[platform]=IOS")['data']
    state = lambda v: v['attributes'].get('appStoreState') or v['attributes'].get('appVersionState')
    ver = next((v for v in versions if state(v) in EDITABLE), None)
    if not ver:
        raise SystemExit('::error::編集できるバージョンがありません (審査中か公開済み)')
    attrs = {'copyright': COPYRIGHT}
    if ver['attributes']['versionString'] != VERSION:
        attrs['versionString'] = VERSION
    call('PATCH', f"/appStoreVersions/{ver['id']}", {'data': {'type': 'appStoreVersions', 'id': ver['id'], 'attributes': attrs}})
    print('version:', ver['attributes']['versionString'], '->', VERSION, state(ver))

    # App 情報 (名前・サブタイトル)
    infos = call('GET', f"/apps/{app['id']}/appInfos")['data']
    # 公開済みでない App 情報 (はじめての提出なら 1 つだけ)
    live = ('READY_FOR_DISTRIBUTION', 'READY_FOR_SALE')
    info = next((i for i in infos if (i['attributes'].get('state') or i['attributes'].get('appStoreState')) not in live), infos[0])
    info_locs = {l['attributes']['locale']: l['id'] for l in call('GET', f"/appInfos/{info['id']}/appInfoLocalizations?limit=50")['data']}
    ver_locs = {l['attributes']['locale']: l['id'] for l in call('GET', f"/appStoreVersions/{ver['id']}/appStoreVersionLocalizations?limit=50")['data']}

    locales = sorted(os.listdir(META), key=lambda l: (l != app['attributes']['primaryLocale'], l))
    failed = []
    for loc in locales:
        try:
            upsert('appInfoLocalizations', info_locs, loc, {'name': read(loc, 'name'), 'subtitle': read(loc, 'subtitle'),
                   'privacyPolicyUrl': PRIVACY_URL}, 'appInfo', 'appInfos', info['id'])
            # App 情報に言語を足すと、バージョン側の同じ言語も自動でできるので、読み直す
            if loc not in ver_locs:
                ver_locs = {l['attributes']['locale']: l['id'] for l in call('GET', f"/appStoreVersions/{ver['id']}/appStoreVersionLocalizations?limit=50")['data']}
            vid = upsert('appStoreVersionLocalizations', ver_locs, loc, {'description': read(loc, 'description'), 'keywords': read(loc, 'keywords'),
                         'promotionalText': read(loc, 'promotional_text'), 'supportUrl': SUPPORT_URL}, 'appStoreVersion', 'appStoreVersions', ver['id'])
            lang = read(loc, 'screenshots') or 'en'
            files = sorted(glob.glob(os.path.join(SHOTS, f'{lang}-*.jpg')) + glob.glob(os.path.join(SHOTS, f'{lang}-*.png')))
            if not files:
                raise SystemExit(f'::error::{loc}: {lang}- のスクリーンショットがありません')
            shots = upload_screenshots(vid, files)
            print(f'{loc}: text ok, {len(shots)} screenshots')
        except SystemExit as e:
            print(e); failed.append(loc)

    # 審査へのメモ
    notes = open(os.path.join(ROOT, 'docs/store/ios/review-notes.txt'), encoding='utf-8').read().strip()
    try:
        d = call('GET', f"/appStoreVersions/{ver['id']}/appStoreReviewDetail").get('data')
    except SystemExit:
        d = None
    # 連絡先(氏名・メール・電話)は個人の情報なので入れない。連絡先がまだないと書き換えられないことがあるので、そのときは警告だけ
    try:
        if d:
            call('PATCH', f"/appStoreReviewDetails/{d['id']}", {'data': {'type': 'appStoreReviewDetails', 'id': d['id'], 'attributes': {'notes': notes, 'demoAccountRequired': False}}})
        else:
            call('POST', '/appStoreReviewDetails', {'data': {'type': 'appStoreReviewDetails', 'attributes': {'notes': notes, 'demoAccountRequired': False},
                 'relationships': {'appStoreVersion': {'data': {'type': 'appStoreVersions', 'id': ver['id']}}}}})
        print('review notes:', len(notes), 'chars')
    except SystemExit:
        print('::warning::審査へのメモを書き換えられませんでした。App Store Connect で審査の連絡先を入れてから、もう一度動かすか、メモを貼ってください')

    # スクリーンショットの処理結果 (Apple 側で画像を確認し終わるまで少し待つ)
    time.sleep(30)
    bad = []
    for l in call('GET', f"/appStoreVersions/{ver['id']}/appStoreVersionLocalizations?limit=50")['data']:
        loc, vid = l['attributes']['locale'], l['id']
        for s in call('GET', f'/appStoreVersionLocalizations/{vid}/appScreenshotSets')['data']:
            for shot in call('GET', f"/appScreenshotSets/{s['id']}/appScreenshots")['data']:
                st = (shot['attributes'].get('assetDeliveryState') or {})
                if st.get('state') == 'FAILED':
                    bad.append(f"{loc} {shot['attributes']['fileName']}: {st.get('errors')}")
    if bad:
        print('::error::画像が受け付けられませんでした\n' + '\n'.join(bad))
    if failed:
        print('::error::登録できなかった言語: ' + ', '.join(failed))
    if bad or failed:
        sys.exit(1)
    print(f'done: {len(locales)} languages')


if __name__ == '__main__':
    main()
