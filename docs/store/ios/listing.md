# App Store 掲載情報

**API で登録する文章は `metadata/<言語>/*.txt`（16 言語・18 掲載）です。** GitHub の「Actions」→「iOS store listing」で App Store Connect に登録します（`scripts/ios_store.py`）。この文書は日本語・英語の文章を一覧で見るためのものです。

App Store Connect のバージョンのページ（と「App 情報」）に貼る文章です。概要は Google Play の詳しい説明（`../listings/listings.json`）と同じです。
他のストア（Google Play など）の名前やリンクは入れていません（App Store の審査ガイドライン 2.3.10）。

| 項目 | 上限 | 置く場所 |
| --- | --- | --- |
| 名前 | 30 文字 | App 情報 |
| サブタイトル | 30 文字 | App 情報 |
| プロモーション用テキスト | 170 文字 | バージョンのページ（審査なしでいつでも変えられる） |
| 概要 | 4000 文字 | バージョンのページ |
| キーワード | 100 文字（カンマ区切り・空白なし。名前にある語は入れなくてよい） | バージョンのページ |

## 日本語

**名前**（22 / 30 文字）

```
御柱祭3D木落し：諏訪大社祭りバランスゲーム
```

**サブタイトル**（16 / 30 文字）

```
巨木にまたがる和風バランスゲーム
```

**プロモーション用テキスト**（65 / 170 文字）

```
諏訪の御柱祭（おんばしら）を3Dで体験。山出し・木落し・川越し・建御柱の4つの見せ場で、巨木から振り落とされずに祭りを乗り切ろう。
```

**キーワード**（67 / 100 文字）

```
おんばしら,御柱,祭り,諏訪,長野,木落とし,山出し,川越し,バランス,和風,日本,伝統,神社,アクション,カジュアル,体重移動,3D
```

**概要**（533 / 4000 文字）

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

## English

**名前**（27 / 30 文字）

```
Onbashira: Japan Log Plunge
```

**サブタイトル**（26 / 30 文字）

```
Ride a sacred log downhill
```

**プロモーション用テキスト**（149 / 170 文字）

```
Experience Japan's wild Onbashira festival in 3D. Ride a giant sacred log down a steep slope and across a river, and hold on until the festival ends.
```

**キーワード**（99 / 100 文字）

```
festival,japanese,balance,ride,matsuri,shrine,tradition,culture,casual,action,river,slide,timing,3d
```

**概要**（1173 / 4000 文字）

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
