# CDU Page Logic Specification — Ver.4.0

## 資料の扱い

- **DOCUMENTED** は提供された依頼文と追加仕様 No.3 の D18-01～05・D18-11～15 から確認できる作動。SG4 原本そのものは未照合。
- **SIMULATED** は訓練用の実装。時間、合成航法解、診断結果、公開データバンクの操作、補助ページはこの区分。
- **UNVERIFIED** は実機への一致を確認できていない作動。D18-06～10・D18-16～32 の個別 LSK、OFP の内部状態機械、実機メッセージの文言を含む。

[検証マトリックス](CDU_VERIFICATION_MATRIX.md)は32の資料ページを追跡する。D18-02 は Preflight Manager として実装し、独立した CDU 画面を割り当てない。

## LSK とスクラッチパッド

`config/cdu-page-spec.json` に58画面・サブページ型の 1L～6R（計696アドレス）を記録する。IDENT と TAKEOFF REF の 1/2・2/2、および N1 LIMIT の地上・空中は別定義。可変件数の RTE 2、LEGS、カタログ、MESSAGES はページ番号を適用して12アドレスを毎ページ生成する。

アドレスごとの静的定義と現在のシステム状態から、`systems/cdu-lsk.js` が表示、可否、書式、コピー、入力、削除、遷移を評価する。条件付きセルはページの定義から解決する。表示専用の MENU 右側には操作を割り当てない。予約枠は空欄で操作不可。各 CDU は独立した `EMPTY` / `DATA_ENTRY` / `DELETE_REQUEST` を持ち、別に SYSTEM、ADVISORY、ERROR を保持する。CLR は最優先メッセージを解除し、次にデータを削る。入力内容はメッセージに隠れていても保持する。エラー分類は FORMAT、DATABASE、CONDITION を区別する。

`python3 tools/build-cdu-config.py` でオフライン用 JavaScript と Markdown マトリックスを再生成する。JSON が定義の正本。

## D18-01～05

| 参照 | 実装 | 照合待ちまたは訓練上の実装 |
|---|---|---|
| D18-01 | Cold Power Up と Power Cycle で BITE → MENU。利用できる FMC の 1L、FMCS Mode キーは IDENT。右 LSK は Status 専用。Primary Failure で選択側を MENU に戻して FMC Prompt を隠す。Single FMC、OFP Invalid、切替要求、CDU Blank | 起動時間と6項目の診断結果は訓練モデル。実機 OP Program 比較は識別子未提供のため UNVERIFIED。ACARS/DFDAU/CDS は既存構成を利用 |
| D18-02 | 機体初期位置、Route Structure、Performance Data の達成状況を共通状態から取得 | INDEX や機能キーへの強制順序制限は適用しない |
| D18-03 | IDENT 1/2・2/2、NEXT/PREV、Program Pin と性能データによる MODEL/ENG RATING Blank、DB 欠落、GPS/内部時計による有効期間判定、SIPART 問い合わせ | 公開バンク交換の UI は SIMULATED。3R に `SWAP` を入れて地上で確定。統合 OurAirports バンクに単一の AIRAC 期間は付与しない。FAA 2612 の有効期間は公開 d-TPP 付属資料を使用。未提供 OFP、SIPART、SUPP DATA の値は空欄または利用不可 |
| D18-04 | 全アドレスを登録。6L OFFSET、1R NAV DATA、3R ALTN DEST、4R ACARS、5R Ground Only、6R Air= NAV STATUS / Ground <20 kt = MAINT | ACARS 設定は SEL CONFIG で切替。未確認 2R は予約 |
| D18-05 | 空港とゲートの検証、2R Airport 座標転送、1R LAST POS、5L GPS/内蔵時刻、6L INDEX | 実機照合前の 1L SET POSITION、4L GPS copy、4R 経度、5R SET IRS POS、6R ROUTE の既存動作を保持。従来 3R の POS REF リンクは NAV DATA → POS REF に移し、3R は GATE POSITION。実 GATE データは未収録。内部時計の手動設定は GPS 無効時に `HHMM` を入力する訓練操作 |

### 訓練用画面への経路

- INIT/REF INDEX 1R → NAV REFERENCE 6R → POS REF。
- INIT/REF INDEX 1R → NAV REFERENCE 4R → NAV STATUS 6R → NAV OPTIONS。空中は INIT/REF INDEX 6R から NAV STATUS にも入れる。
- POS INIT の REF AIRPORT は ICAO/IATA を入力。未収録は AIRPORT NOT IN DB。ゲートは参照空港が必須で、未収録の場合 GATE NOT IN DB。既存保存データにゲート識別子があっても、座標はデータがある場合だけ表示する。
- Nav DB の有効期間を持たないバンクでは NAV DATA OUT DATE を出さない。選択切替後と Power Up で有効期間を評価する。

## Phase 状況

| Phase | 開発・試験 | 資料状態 |
|---|---|---|
| 1 | 既存コードを確認し変更前17テストを確認 | 旧版 Simulator が比較対象 |
| 2 | 共通 LSK、スクラッチパッド、トランザクション種別、マトリックスを統合 | D18-01～05 提供文と既存挙動を分離 |
| 3 | Power Up、MENU、IDENT、INIT/REF を更新 | D18-01、03、04 の指定条件を実装。実 OFP・ソフトウェア番号は未提供 |
| 4 | POS INIT、真位置、GPS、FMC 時計と LAST POS を接続 | D18-05 提供条件を実装。実ゲートデータは未提供 |
| 5 | POS REF/SHIFT と有効期間付きバンクを共通状態に接続 | D18-06 LSK は UNVERIFIED |
| 6 | 既存 RTE、DEP/ARR、LEGS、EXEC を同じ LSK Engine で実行 | D18-07～10 原本待ち |
| 7 | PERF INIT、PERF LIMITS、N1 LIMIT、TAKEOFF REF を更新。既存 LNAV/VNAV に性能目標を接続 | D18-11～15 提供文の範囲・F18 原本待ち。D18-16～18 は原本待ち |
| 8 | 既存 PROGRESS、NAV STATUS、HOLD、FIX を登録。モデルの ANP と訓練用 RNP を NAV STATUS に接続 | D18-19～32 個別 LSK、RNP 警報、一致は未検証 |
| 9 | 起動診断6項目を分離。既存 CDS BITE と故障注入を回帰試験 | 実機 BITE 診断、Cross Compare 詳細は未提供 |
| 10 | Unit、iPad 相当 Chromium、オフライン、Service Worker を検証 | iPad 実機 Safari は未検証 |

## 追加提供が必要な資料

D18-01～05 と F18-01/03/04 の共有許可済み原本または関連抜粋、D18-06～32 の LSK 表・画面遷移・書式・メッセージ・障害動作が必要。特に IDENT の未定義枠と実在ソフト識別子、DB 交換操作、POS REF/SHIFT と TIME の正式な動作、実ゲートデータの根拠、各操作の EXEC/ERASE 要否、航空機構成依存条件、ANP/RNP の監視条件を確認する。非公開資料のコピーはリポジトリに含めない。

## 追加仕様 No.3

D18-11～15 の入力、画面遷移とローカル ACARS は [Performance Logic](PERFORMANCE_LOGIC.md) を参照。重量と燃料、N1、TAKEOFF REF の詳細は [Weight and Fuel](WEIGHT_AND_FUEL.md)、[Thrust Limit](THRUST_LIMIT_LOGIC.md)、[Takeoff Reference](TAKEOFF_REFERENCE.md)。

## No.4 — CLB／CRZ／DES

CLB／CRZ／DESは同じ性能計画を使用し、ページの表示だけではFlight PhaseやVNAV要求を変更しない。CLBのRTA 2R・CRZ CLB 3R／4R、DESのFORECASTS 6Lを提供仕様に基づき登録した。他のLSK、モード選択ページ、FORECASTS内の配置はSIMULATED／UNVERIFIED。12アドレスと各モードの条件は[検証マトリックス](CDU_VERIFICATION_MATRIX.md)。

## 追加仕様 No.5

PROGは4面。NAV STATUS、NAV OPTIONS、ALTN DEST（初期／近隣／詳細）、LATERAL OFFSETを共通モニターに接続した。Small FontとHighlightはセル内で切り替え、HOTFIX-001の位置を維持する。無操作・予約LSKの表示と全12アドレスの条件は[検証マトリックス](CDU_VERIFICATION_MATRIX.md)。

## 追加仕様 No.6

APPROACH REF、REF／TEMP／SUPP NAV DATA、両Summaryと4種の参照詳細、HOLD AT／RTE HOLD、FIX INFO 1/2・2/2、FMC COMMを共通Registryへ接続。D18-32は共通メッセージ優先順位とCDU配信として実装し、旧診断ログはInternal Logic Monitorから閲覧できる。D18-25～32提供文をDOCUMENTEDの根拠とし、F18図面はUNVERIFIED。[全体仕様](MASTER_CDU_SPECIFICATION.md)
