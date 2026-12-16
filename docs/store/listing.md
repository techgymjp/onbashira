# Google Play ストア掲載情報（下書き）

Play Console の「ストアの掲載情報」に貼り付けて使います。既定の言語を日本語にし、「翻訳を管理」から英語（en-US）を追加してください。

## 画像（`play/`、20 言語・22 掲載）

| 用途 | ファイル | サイズ |
| --- | --- | --- |
| アプリのアイコン（全言語共通） | `play/icon-512.png` | 512 × 512 |
| フィーチャー グラフィック | `play/<言語コード>/feature-graphic.png` | 1024 × 500 |
| スマートフォンのスクリーンショット | `play/<言語コード>/screenshots/1-title.jpg` 〜 `4-kawagoshi.jpg`（タイトル・山出し・木落し・川越し） | 1920 × 1080 |

`<言語コード>` は Play Console の言語コード（ja-JP / en-US / es-419 / es-ES / pt-BR / pt-PT / de-DE / fr-FR / it-IT / ko-KR / zh-TW / id / ru-RU / vi / tr-TR / th / ar / hi-IN / bn-BD / ur / sw / ta-IN）。ゲーム画面はそれぞれの言語で表示したもの、フィーチャー グラフィックはその言語のゲーム名と一言を入れたもの。

掲載文は `listings/listings.json` にまとめてあり（この文書と `listings/<言語>.md` から作ったもの）、画像とあわせて techgymjp/play-publisher の「Upload store listing」で Google Play に登録します。

## アプリ名の考え方（ASO）

| 置き場所 | 名前 | ねらい |
| --- | --- | --- |
| ストアのアプリ名（日本語） | 御柱祭3D木落し：諏訪大社祭りバランスゲーム | 検索されやすい語を並べる（22 字、上限 30 字） |
| ホーム画面の名前（日本語） | 御柱祭3D | ホーム画面では 10 字前後で切れるので短く |
| ストアのアプリ名（英語） | Onbashira: Japan Log Plunge | 海外では「Onbashira」を知らない人が多いので、「Japan」と、丸太（Log）が急坂を一気に突っ込む（Plunge）ことで何のゲームかを伝える（27 字） |
| ホーム画面の名前（英語） | Onbashira 3D | |

アプリ名に入れた語と、その理由：

- **御柱祭**：正式名。ひらがなの「おんばしら」は簡単な説明と詳しい説明に入れて、読みでの検索も拾う
- **木落し**：御柱祭でいちばん有名な場面。ニュースや動画で知った人が検索する語
- **諏訪大社**：「諏訪大社」「諏訪 祭り」の両方の検索に引っかかる（「諏訪」を含むため）
- **祭り**：「祭り ゲーム」で探す人向け
- **バランスゲーム**：ゲームの種類。祭りを知らない人にも遊び方が伝わる
- **3D**：見た目の手がかり

英語のアプリ名は **Onbashira: Japan Log Plunge**（27 字）。アプリ名に入らなかった「festival」「balance」は簡単な説明で補います。

英語の簡単な説明には「log」「festival」「Japan」「balance」を入れて、アプリ名に入らなかった語を補います。

Google Play のルールで、アプリ名に「No.1」「無料」「人気」などの宣伝文句、絵文字、同じ語のくり返しは入れられません。上の案はどれも入れていません。
簡単な説明と詳しい説明にも、同じ語（御柱祭・木落し・諏訪・祭り・バランス）を自然な文で入れてあります。Google Play は説明文も検索に使います。

---

## 日本語

**アプリ名**（30 文字以内）

```
御柱祭3D木落し：諏訪大社祭りバランスゲーム
```

**簡単な説明**（80 文字以内）

```
諏訪大社の御柱祭（おんばしら）を3Dで体験！巨木にまたがり、急坂の木落しや川越しで振り落とされるな。体重移動で耐える和風バランスゲーム
```

**詳しい説明**

```
七年に一度、諏訪の山から巨木を曳き出す天下の大祭「御柱祭（おんばしら）」。
あなたは御柱にまたがる「乗り手」。何千人もの氏子が曳く柱の上で、最後まで振り落とされずに祭りを乗り切れ！

■ 御柱祭の名場面を 3D で再現
・山出し：森の中の曳行路を、木遣りと掛け声に合わせて進む
・木落し：最大の見せ場。急坂を一気に滑り落ちる御柱にしがみつけ
・川越し：冷たい川に柱ごと突っ込み、波と流れに耐える
・建御柱：ワイヤーで起き上がる柱のてっぺんで、最後の大見得を切る
・上社（全4幕）と下社（全3幕）の 2 つのコース

■ ゲージなし、体で感じるバランス
・乗り手の傾き、柱のきしみ、群衆の「オー！」で危なさを読む
・体重をかけて立て直し、揺れが来る瞬間にしがみつく
・タイミングよく耐えると「見事！」「神業！」で連続ボーナス
・後半の幕ほど揺れが激しくなる。初めての人の多くは途中で落とされる

■ 祭りの音
・太鼓、法螺貝、木遣り、群衆の歓声とため息
・落とされたときの「アー……」まで再現

■ その他
・称号と自己ベスト。結果を友だちにシェア
・20 言語に対応
・オフラインでも遊べる（広告・シェアは通信が必要）

ヨイサ！ 天下の大祭、あなたは乗り切れるか。
```

---

## English

**App name** (max 30 characters)

```
Onbashira: Japan Log Plunge
```

**Short description** (max 80 characters)

```
Balance on a sacred log plunging down a steep slope in a wild Japan festival!
```

**Full description**

```
Once every seven years, the people of Suwa, Japan haul giant fir trees down the mountains in the Onbashira festival, and brave riders sit on top of them.

You are one of those riders. Stay on the log through the whole festival, and don't get thrown off!

■ The great moments of Onbashira, in 3D
・Yamadashi: haul the log through the forest to the chants of the crowd
・Kiotoshi: the famous slide. Hold on as the log plunges down a steep slope
・Kawagoshi: charge into an icy river and ride out the waves
・Tatemashira: rise with the log as it is raised upright, and strike a pose at the top
・Two courses: Kamisha (4 acts) and Shimosha (3 acts)

■ No gauges: feel the balance
・Read the danger from the rider's lean, the creaking log and the crowd's gasps
・Shift your weight to recover, and grip hard when the jolt comes
・Hold on at the right moment for "Superb!" and combo bonuses
・Each act shakes harder than the last

■ Festival sound
・Taiko drums, conch horns, work songs, and a crowd that cheers and sighs

■ More
・Titles and personal best, share your result with friends
・20 languages
・Play offline (ads and sharing need a connection)

Yoisa! Can you ride out the festival?
```

---

## ほかの言語（英語版から翻訳）

英語版を各言語に訳した掲載文は `listings/` にあります。Play Console の「翻訳を管理」で言語を追加し、それぞれ貼り付けてください。ゲーム内の言葉（幕の名前、「見事！」の訳など）に合わせてあります。

| 言語 | ファイル | Play Console の言語コード |
| --- | --- | --- |
| スペイン語 | [listings/es.md](listings/es.md) | es-419 / es-ES |
| ポルトガル語 | [listings/pt.md](listings/pt.md) | pt-BR / pt-PT |
| ドイツ語 | [listings/de.md](listings/de.md) | de-DE |
| フランス語 | [listings/fr.md](listings/fr.md) | fr-FR |
| イタリア語 | [listings/it.md](listings/it.md) | it-IT |
| 韓国語 | [listings/ko.md](listings/ko.md) | ko-KR |
| 中国語（繁体字） | [listings/zh-TW.md](listings/zh-TW.md) | zh-TW |
| インドネシア語 | [listings/id.md](listings/id.md) | id |
| ロシア語 | [listings/ru.md](listings/ru.md) | ru-RU |
| ベトナム語 | [listings/vi.md](listings/vi.md) | vi |
| トルコ語 | [listings/tr.md](listings/tr.md) | tr-TR |
| タイ語 | [listings/th.md](listings/th.md) | th |
| アラビア語 | [listings/ar.md](listings/ar.md) | ar |
| ヒンディー語 | [listings/hi.md](listings/hi.md) | hi-IN |
| ベンガル語 | [listings/bn.md](listings/bn.md) | bn-BD |
| ウルドゥー語 | [listings/ur.md](listings/ur.md) | ur |
| スワヒリ語 | [listings/sw.md](listings/sw.md) | sw |
| タミル語 | [listings/ta.md](listings/ta.md) | ta-IN |
