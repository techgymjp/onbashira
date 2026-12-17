# iOS 版をビルドして App Store に出す手順（Mac での作業）

御柱祭 3D の iOS 版は、Android 版と同じ Capacitor で作っています（`ios/` フォルダ）。JET STRIKE（techgymjp/jet-fighter）と同じ構成です。
コードの準備はできているので、Mac では「ビルドして App Store Connect にアップロードする」作業だけを行います。

- Bundle ID：`jp.techgym.onbashira`（Android のパッケージ名と同じ）
- チーム：Team ID `GNM3VTX9YG`（Xcode の設定に入れてあります）。Apple Developer には**個人で登録**しています（App Store の販売元は個人名になります）
- 対応端末：iPhone（横画面固定）。iPad では iPhone 用の画面で動きます
- 言語：ゲームと同じ 20 言語。ホーム画面のアプリ名とトラッキング確認の説明も各言語にしてあります（`ios/App/App/<言語>.lproj/InfoPlist.strings`）
- 広告：AdMob（iOS 用のアプリと広告ユニット。Android とは別）。起動時に「トラッキングの許可」の確認画面が出ます

---

## 0. 先にブラウザで済ませること（最初の 1 回だけ）

1. **Apple Developer**（developer.apple.com）→「Certificates, Identifiers & Profiles」→「Identifiers」→「＋」→「App IDs」→「App」
   - Description：`Onbashira 3D`（英数字で）
   - Bundle ID：「Explicit」で `jp.techgym.onbashira`
   - Capabilities：何もチェックしない
2. **App Store Connect**（appstoreconnect.apple.com）→「マイ App」→「＋」→「新規 App」
   - プラットフォーム：iOS ／ 名前：`御柱祭3D木落し：諏訪大社祭りバランスゲーム` ／ プライマリ言語：日本語
   - バンドル ID：1 で登録したもの ／ SKU：`onbashira`（あとから変えられない）／ ユーザアクセス：アクセス制限なし
3. **AdMob**
   - 「アプリを追加」→ **iOS** →「ストアに掲載されていない」で登録し、**バナー・インタースティシャル・リワード**の広告ユニットを作る
   - アプリ ID と広告ユニット ID 3 つを Claude Code に渡す（`ios/App/App/Info.plist` の `GADApplicationIdentifier` と `ads.js` の `UNITS.ios.production` に入れます。**入れるまでは Google のテスト用のアプリ ID になっている**ので、App Store には出せません）
   - 「プライバシーとメッセージ」→「欧州の規制」のメッセージに iOS アプリも追加する

---

## 1. Mac の準備（最初の 1 回だけ）

1. **Xcode** を App Store からインストールする（数十 GB あるので時間がかかります）。インストール後に一度起動し、追加コンポーネントのインストールを済ませる
2. Xcode の「Settings…」→「Accounts」→「＋」で、Apple Developer に登録している Apple ID でサインインする（チームが個人名で表示されれば OK）
3. **Node.js**（LTS 版）を https://nodejs.org/ からインストールする
4. ターミナルでリポジトリを取得する
   ```bash
   cd ~/Desktop   # 置きたい場所（どこでもよい）
   git clone https://github.com/techgymjp/onbashira.git
   cd onbashira
   npm ci
   ```
   `git` がないと言われたら、表示に従って「コマンドライン・デベロッパツール」をインストールしてから、もう一度実行します。

2 回目以降は、`cd onbashira` のあと `git pull` と `npm ci` で最新にします。

---

## 2. 自分の iPhone で動作確認する（テスト広告）

```bash
npm run ios:sync    # ゲームのファイルを iOS のプロジェクトにコピー（テスト広告）
npm run ios:open    # Xcode で開く
```

1. iPhone を USB ケーブルで Mac につなぎ、iPhone で「このコンピュータを信頼」を許可する
2. iPhone の「設定」→「プライバシーとセキュリティ」→「デベロッパモード」をオンにする（再起動を求められます。項目がない場合は、Xcode で一度 iPhone を選ぶと表示されます）
3. Xcode の上部で、実行先に自分の iPhone を選ぶ
4. 左の「App」→「Signing & Capabilities」で、「Automatically manage signing」がオン、Team に自分（個人名）のチームが選ばれていることを確認する
5. ▶（Run）を押すと、iPhone にアプリが入って起動する

確認すること：
- 横画面で全画面表示になる（どちら向きに横にしても回る）
- トラッキングの確認画面が出る（端末の言語で）
- 「音を準備中…」のあと「祭りをはじめる」が押せるようになり、音が鳴る
- 左右のボタンとしがみつくボタンで操作できる
- 幕の合間や結果画面で**テスト広告**が出る。振り落とされたときに「広告を見て乗り直す」が出て、見ると幕の最初からやり直せる
- 結果画面の「結果をシェア」で iOS の共有画面が出る
- タイトル画面と結果画面に、Google Play へのリンクが**出ない**（アプリでは取り除いてあります）

---

## 3. App Store 用にビルドしてアップロードする（本番広告）

```bash
git pull && npm ci
npm run ios:release   # 本番の広告 ID でコピーする（ここが ios:sync と違う）
npm run ios:open
```

1. Xcode の左で「App」→「General」→「Identity」を開き、**Build の番号を前回より大きくする**（初回は 1。アップロードのたびに 2、3…と上げる。同じ番号は二度アップロードできない）。Version はストアに表示されるバージョン（1.0.0。`package.json` の version とそろえる）
2. 上部の実行先を「**Any iOS Device (arm64)**」にする
3. メニューの「Product」→「**Archive**」（メニューバーは画面の最上部。全画面表示のときはマウスを上端に動かす）
4. 終わると Organizer が開くので、「**Distribute App**」→「**App Store Connect**」→「Upload」で進める（途中の確認は既定のまま「Next」でよい）
5. 10〜30 分ほどで、App Store Connect の「TestFlight」タブにビルドが表示される

輸出コンプライアンス（暗号化）の質問は、Info.plist で「独自の暗号化は使っていない」と設定済みなので、聞かれません。

**注意**：`ios:release` でビルドしたアプリは本番の広告が出ます。TestFlight で確認するときも、**本番の広告はタップしない**でください（AdMob のアカウント停止の対象）。Xcode から iPhone に直接入れて試すときは、`npm run ios:sync` でテスト広告に戻してから実行します。

---

## 4. TestFlight で確認する

1. App Store Connect の「TestFlight」→「内部テスト」でグループを作り、自分を追加する
2. iPhone に「TestFlight」アプリを App Store から入れ、届いた招待から御柱祭 3D をインストールする

---

## 5. App Store Connect で審査に出す

「配信」タブ（iOS App のバージョン 1.0.0）で入力します。**バージョンの番号が「1.0」になっていたら「1.0.0」に直して保存**してください（違うままだとビルドを選べません）。

| 項目 | 入力内容 |
| --- | --- |
| スクリーンショット | 「Dynamic Island 搭載 iPhone（中型ディスプレイ）」の欄に、`docs/store/ios/6.3inch/` の 2622 × 1206（横向き）。各言語 4 枚（タイトル・山出し・木落し・川越し）。下の「iOS store listing」で全言語分を入れられる |
| ヘッダ・検索結果 | 「ヘッダと検索結果」タブに `docs/store/ios/appstore-header-3840x1646.png`（木落し）と `appstore-search-3840x2560.png`（山出し）。文字は入れていない（App Store がアプリ名を重ねる）。ヘッダを入れたら検索結果も必ず入れる |
| 名前・サブタイトル・プロモーション用テキスト・概要・キーワード | `docs/store/ios/metadata/`（16 言語）。下の「iOS store listing」で登録できる。Google Play など他のストアの名前は書かない |
| サポート URL | https://techgym.jp/ |
| プライバシーポリシー URL（App 情報） | https://techgym.jp/privacy-policy/ |
| カテゴリ（App 情報） | ゲーム（サブカテゴリ：アクション、カジュアル など） |
| コンテンツの配信権（App 情報） | 第三者のコンテンツは「いいえ」（絵・音はすべて自作。three.js は MIT ライセンスのプログラム） |
| 著作権 | 2026 TECH GYM K.K. |
| ビルド | TestFlight で確認したビルドを選ぶ |
| 年齢制限 | 質問に答える（祭りで御柱から人が振り落とされる表現あり。けが・流血の描写なし） |
| App のプライバシー | AdMob が収集するデータを申告する（下記） |
| App Review に関する情報 | ログイン不要（「サインインが必要」のチェックを外す）。連絡先を入力。メモに下の「審査へのメモ」を貼る |

**App のプライバシー（AdMob を使うアプリの目安）**
Google の「Apple の App Store のデータ開示要件への準備」（AdMob のヘルプ）に、AdMob が収集するデータの一覧があります。必ずそちらを見て最終確認してください。目安は次のとおりです。

- 収集する：ID（デバイス ID）、使用状況データ（広告データ、製品の操作）、診断（クラッシュデータ、パフォーマンスデータ、その他の診断データ）、位置情報（おおよその場所）
- 目的：サードパーティ広告、アナリティクス
- ユーザーに関連付け：しない
- トラッキングに使用：デバイス ID と広告データは「する」

### 掲載文・スクリーンショット・審査へのメモを API で登録する

上の表のうち、名前・サブタイトル・プロモーション用テキスト・概要・キーワード・サポート URL・プライバシーポリシー URL・著作権・スクリーンショット・審査へのメモは、GitHub の「Actions」→「**iOS store listing**」→「Run workflow」でまとめて登録できます（`scripts/ios_store.py`。techgymjp/bonsai と同じ仕組み。7 章の API キーの Secrets を使う）。審査への提出はしません。

- 文章：`docs/store/ios/metadata/<言語>/`（`name` `subtitle` `promotional_text` `keywords` `description`。`screenshots.txt` はその言語に使う画像の接頭辞）
- 言語：ja・en-US・es-ES・es-MX・pt-BR・pt-PT・de-DE・fr-FR・it・ko・zh-Hant・id・ru・vi・tr・th・ar-SA・hi（16 言語・18 掲載）。**ベンガル語・ウルドゥー語・スワヒリ語・タミル語は App Store の掲載言語にない**ので、その国でも英語などの掲載が表示されます（ゲーム自体は 20 言語で遊べる）
- スクリーンショット：`docs/store/ios/6.3inch/<言語>-*.jpg`（それぞれの言語で表示したゲーム画面）
- ヘッダ・検索結果の画像、年齢制限、App のプライバシー、カテゴリ、価格、ビルドの選択は API では入れないので、画面で入れる
- 審査の連絡先（氏名・メール・電話）は入れません。まだ入れていないとメモを書き込めないことがあるので、そのときは連絡先を入れてからもう一度動かします

### 審査へのメモ

`docs/store/ios/review-notes.txt` の全文（英語・約 3,900 文字。上限は 4,000 文字）を、**最初の提出のときから**「App Review に関する情報」の「メモ」に貼ります。初回に「Guideline 2.1 - Information Needed」が来たら、同じ文を App Review への返信に貼ります（実機の画面録画は不要）。

中身は jet-fighter の `docs/ANDROID_PORTING.md` 7-6 のひな形どおりで、特に次の 2 つに先回りしています。

- **Guideline 4.3（スパム・同じ作りのアプリの量産）**：自分たちで企画して作ったオリジナルであること、自社のほかのアプリのテンプレートでもないこと、このゲームだけの仕組み（ゲージのない体重移動、「見事！」「神業！」の判定と連続、4 つの幕それぞれの動き、数百人の観客、合成した太鼓・ほら貝・木遣り）、共通なのは Capacitor や AdMob などの技術的な土台だけであること、1 つの Bundle ID で出していること
- **Guideline 5.6（審査で見えない機能）**：条件によって出る画面・ボタン（振り落とされたときの乗り直し、音の準備中、各広告の出る場面、EU だけの「広告の設定」、アプリ切り替えでの一時停止）をすべて書き、デバッグ用の仕組みや他ストアへのリンクがアプリに入っていないことを書いています

ゲームに画面やボタンを足したら、8 のリストにも足してください。

**アプリから取り除いているもの（Guideline 5.6 対策）**：`npm run build:app`（`ios:sync` / `ios:release` / Android のビルドが使う）は、Web 版だけの要素をファイルごと消します。非表示にするだけでは「審査で見えない機能」が入ったままになるためです。

- Google Play へのリンク（`game.js` の `// @web-only` の行、言語ファイルの `get_play`、`style.css` の `.gplay`）
- 開発用の途中開始（`?stage=`）と、テスト・撮影用の `window.__g`

Web 版だけに何かを足すときは、`game.js` のその行の最後に `// @web-only` を付けてください。

入力が終わったら「審査用に追加」→「審査へ提出」。

---

## 6. 公開後にやること

- AdMob で iOS アプリを App Store のアプリに紐づける（「アプリ」→ iOS の御柱祭 3D →「アプリの設定」）
- App Store からインストールして、起動・同意画面・トラッキングの確認・広告を確認する

---

## 7. 自動化の準備（2 回目以降を GitHub Actions に任せる場合）

push するだけで GitHub Actions（GitHub の Mac 環境）がビルドし、App Store Connect（TestFlight）にアップロードできるようにするための準備です。ワークフロー `.github/workflows/ios-release.yml`（と `scripts/ios_profile.py`）は JET STRIKE・首都高グランプリと同じものを入れてあります。

**API キーと証明書は Apple Developer のチーム共通**なので、JET STRIKE などで作ったものがあれば、同じ .p12・.p8 とパスワードを使い回せます。初めて作る場合の手順は jet-fighter の `docs/IOS_BUILD.md` の 7-1・7-2 と同じです（App Store Connect の「ユーザとアクセス」→「統合」で API キー〔アクセス：管理〕を作り、Xcode で「Apple Distribution」の証明書を作って .p12 で書き出す）。

ターミナルで、ファイルを文字列に変換してクリップボードにコピーします（1 つずつ実行して、そのつど GitHub に貼り付ける）。

```bash
base64 -i 証明書.p12 | tr -d '\n' | pbcopy
```

```bash
base64 -i AuthKey_XXXXXXXXXX.p8 | tr -d '\n' | pbcopy
```

このリポジトリの Settings → Secrets and variables → Actions（`https://github.com/techgymjp/onbashira/settings/secrets/actions`）に、次の 5 つを登録します。techgymjp は個人のアカウントなので、全リポジトリ共通の Secrets は使えません。

| 名前 | 内容 |
| --- | --- |
| `IOS_DIST_CERT_P12_BASE64` | 証明書（.p12）を変換した文字列 |
| `IOS_DIST_CERT_PASSWORD` | .p12 を書き出したときのパスワード |
| `ASC_KEY_ID` | API キーのキー ID |
| `ASC_ISSUER_ID` | Issuer ID |
| `ASC_KEY_P8_BASE64` | API キー（.p8）を変換した文字列 |

5 つそろうと、main に push するたびに本番広告の設定（`build:app`）でビルドして TestFlight にアップロードします。Secrets がなければ何もしません。

- 手で動かすとき：GitHub の「Actions」→「iOS release (TestFlight)」→「Run workflow」
- ビルド番号は **100 + 実行回数**（Mac から手でアップロードした 1、2 と重ならない）。Version は `package.json` の version
- TestFlight に出たら、バージョンのページの「ビルド」で新しい番号を選んで審査に出す（審査への提出は App Store Connect で行う）

push のたびに、`.github/workflows/ios.yml` が署名なしでシミュレーター向けにビルドできるかも確認しています（Secrets は不要）。

**注意**：証明書（.p12）、そのパスワード、API キー（.p8）は、アップロード鍵と同じく、チャット・AI へのアップロード・リポジトリへのコミットで**絶対に共有しない**でください。誤って共有したら、App Store Connect で API キーを取り消し、証明書も取り消して作り直します。

---

## つまずきやすいところ

| 症状 | 対処 |
| --- | --- |
| アップロードで「同じビルド番号がすでにある」 | General の Build の番号を上げてから Archive し直す |
| Signing でエラー（チームが選べない、証明書がない） | Xcode の Accounts で Apple ID にサインインし直し、Team を選ぶ。「Automatically manage signing」をオンにする |
| 実行先に iPhone が出ない | ケーブルをつなぎ直し、iPhone で「信頼」を許可。デベロッパモードをオンにする |
| 実行先に「iOS 26.x Not Installed」と出る | 「Get」で iOS のシミュレーターと部品をダウンロードする（8 GB ほど。Archive にも必要） |
| ビルドが古いゲームのまま | `npm run ios:sync`（または `ios:release`）を実行し忘れている。`git pull` してから実行し直す |
| アップロードしたビルドを選べない | バージョンのページの「バージョン」が 1.0 のまま。1.0.0 に直して保存する |
| 「審査用に追加できません」 | 「App 情報」のコンテンツの配信権、「App のプライバシー」のプライバシーポリシー URL が入っているか確認する |
| 6.9 インチのスクリーンショットが入らない | 欄が「中型ディスプレイ」。`6.3inch/` の 2622 × 1206 を使う |
| 「Guideline 4.3(a) - Spam」で却下 | 同じアカウントから同じ構成のゲームを続けて出すと来ることがある。jet-fighter の `docs/ANDROID_PORTING.md` 7-5 の対処（返信で違いを説明 → 変わらなければ App Review Board に異議申し立て。同じまま何度も再提出しない） |
| 本番広告とテスト広告の取り違え | App Store 用は必ず `npm run ios:release`。Xcode から実機で試すときは `npm run ios:sync` に戻す |
