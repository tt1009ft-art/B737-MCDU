# CBT 問題バンク仕様

`data/examination/manifest.json` は配信版と図を、各科目JSONは設問を、`source-registry.json` は参照資料を、`topic-blueprints.json` は抽出比率を保持する。初期データ版は `cbt-2026.12.14-r1`。

| 分類 | 取扱い |
|---|---|
| `OFFICIAL_PAST_QUESTION` | 実際の試験年月または日付、試験コード、元の問題番号、公式資料を必須とする。元の正答と現行法令の正答が異なる場合は `officialChoiceId` と `correctChoiceId` を分ける。初期同梱は0件。 |
| `ORIGINAL_PRACTICE` | 独自の設問・選択肢。確認した技術資料または条文を出典とし、試験年月・コード・元番号は `null`。 |
| `CALCULATION_VARIANT` | 計算条件、対象、式、単位換算、代入、途中計算、答えを個別に保持する。初期同梱は17件。 |

`questionId` と選択肢の `id` は安定した識別子で、`correctChoiceId` は表示順に依存しない。順序依存の選択肢を持つ問題では `shuffleAllowed` を `false` にする。資料ごとの節・条項等は `sourceReferences[].locator` に記録する。法規の模擬試験には `currentLawVerified: true`、法令出典、施行日を備えた承認済み問題を使用する。

確認段階は `DRAFT`、`SOURCE_CHECKED`、`ANSWER_VERIFIED`、`APPROVED`。`APPROVED` はこの教材への出題承認を表す。出題集合から重複IDと正規化済み重複本文を除外し、分野別・難度別に抽出する。分野比率は令和5年7月期・9月期の観測、難度比率は教材の設計値。収録範囲内で分野と難度を近づけ、前回と異なる集合を作れる場合は少なくとも1問を入れ替える。リロード時は選択肢順も保存値を使う。

公開範囲は `PUBLIC_ORIGINAL`、`PUBLIC_LICENSED`、`PRIVATE_ONLY`、`UNVERIFIED`。同梱バンクには公開可能な区分を要求する。画面の問題バンク管理から `version`、`sources`、`questions` を持つJSONを最大16 MB・5,000問まで取り込める。外部の図ファイルの登録は同梱バンクで管理し、端末取込はテキスト・計算問題に対応する。既存IDや本文を重複登録する取込は拒否する。入力データと取り込んだ内容は端末内に保持し、試験資料そのものを送信する機能はない。

[同梱の問題JSON](../../data/examination/aviation-law.json) · [出典台帳](../../data/examination/source-registry.json)
