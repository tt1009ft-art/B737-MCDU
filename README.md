# B737 Integrated Avionics Simulator

## Ver.6.3.7 — 航空法規の模擬試験を334問に拡充

Training Menu 11「学科試験」で、航空法規の抽選対象を105問から334問に拡充しました。1回20問・40分です。出題当時の法規で復習する37問は採点対象外です。表紙右上の版番号をオンラインでタップすると更新できます。[照合の範囲と修正内容](docs/cbt/RELEASE.md#ver637) · [266問の判定一覧](docs/cbt/CBT-6.3.7-law-review-266.csv)

## Ver.6.3.6 — 学科試験の過去問を1,544問追加

Training Menu 11「学科試験」で科目ごとの「過去問を解く」を開き、試験期と問題番号を選べます。公開1,699問のうち、模擬試験の対象は1,433問です。出題当時の法規で復習する266問は成績に含めません。[収録範囲と更新方法](docs/cbt/RELEASE.md#ver636)

## Ver.6.3.5 — 学科試験の青本解説 Rev.5

Training Menu 11「学科試験」では、公開155問のうち151問で青本解説を確認できます。表紙右上のバージョン表示から更新できます。 [収録範囲と更新方法](docs/cbt/RELEASE.md#ver635)

## Ver.6.3.4 — トレーニング開始時のパスワード

表紙をタップし、パスワードを入力して「開く」を押します。3回連続で間違えると、同じブラウザーで60秒間入力が停止します。表紙に戻ったときや教材を直接開いたときも認証が必要です。照合はオフラインでも端末内で行います。GitHub Pages上の配信ファイルは公開されています。

## Ver.6.3.3 — 学科試験の青本解説 Rev.3

Training Menu 11「学科試験」の公開155問に、合計79問の青本解説を掲載しています。表紙右上のバージョンをタップすると最新版に更新できます。 [科目別の収録範囲と検証記録](docs/cbt/NO_12_8.md#ver633--解説-rev3)

## Ver.6.3.1 — 学科試験の青本解説 Rev.2

Training Menu 11「学科試験」の公開155問に、合計62問の青本解説を掲載しています。追加した25問のうち23問は根拠確認済み、2問は部分確認です。 [科目別の収録範囲と照合記録](docs/cbt/NO_12_8.md#ver631--解説-rev2)

## Ver.6.3.0 — 学科試験の青本解説と未解答提出

Training Menu 11「学科試験」の公開155問に、青本を参照する解説37件を追加しました。未解答を含めて提出でき、採点後に公式正答、配点・獲得点、解説を確認できます。航空法規は20問・40分です。 [収録範囲と試験結果](docs/cbt/NO_12_8.md)

## Ver.6.2.0 — ATA 27 Flight Control（develop-v5）

Training Menuの07「Flight Control」から操縦舵面、Speedbrake、Flaps、Trim、Yaw Damper、Stall Warningの作動を確認できます。構造図と演習では、油圧経路や警報の検出元を実位置と比較できます。 [資料対応と検証範囲](docs/ATA27_FLIGHT_CONTROL.md)

## Ver.6.1.3 — 学科試験4科目の出題開始（develop-v5）

Training Menuの「学科試験」から4科目を受験できます。国土交通省の令和5年7月・9月期の過去問155問を収録しています。航空法規は20問・40分、機体・電気装備品・タービン発動機は各25問・80分です。 [収録範囲と出典](docs/cbt/RELEASE.md#ver613公開バンク)

## Ver.6.1.2 — PWAの更新（develop-v5）

旧版が表示される場合は、インターネットに接続し、[更新ページ](update.html)で「最新版に更新」を押してください。更新完了後にTraining Menuを開けます。ホーム画面から起動したVer.5.1.0 RC5では、新版の取得後にアプリを開き直すと切り替わります。保存済みの設定や受験履歴は引き継がれます。

## Ver.6.1.1 — CBT Official Past Examination（develop-v5）

Training Menuの学科試験では、原本と公式正答を確認した承認済みの問題を使用します。青本で根拠を照合済みの解説を採点後に表示します。初回の公開候補は8期760問で、公開バンクの承認済み問題は0問です。航空法規は20問・40分です。 [出題と解説のルール](docs/cbt/RELEASE.md) · [受入試験](docs/cbt/ACCEPTANCE_TESTS.md)

## Ver.5.4.0 — QSG-001 System Training（develop-v5）

Training MenuからFlight ControlとInteriorを起動できます。ATA29の詳細系統図とP5／P7を追加・更新し、Electrical、Pneumatic、Air Conditioning、Engine Air、Engine、Exteriorにも資料に基づく更新を適用しました。[実装・検証記録](docs/QSG_001_VERIFICATION.md)

## Ver.5.3.0 — System Training（develop-v5）

Training Menuに6つの学習モジュールを追加しました。Electric Power、Pneumatic Power、Exterior、Air Conditioning、Engine Bleed Air、Engineを各カードから起動できます。 [実装仕様・PDF対応表](docs/TRAINING_SYSTEMS_5_3_0.md)

## Ver.5.2.0 — ATA 29 Hydraulic Power（develop-v5）

表紙から **Training Menu → 01 Hydraulic Power** を開きます。P5・P7・P2とSYS、油圧系統図、故障注入、E1～E7演習を利用できます。MCDUとATA29はそれぞれの教材データを保存します。

[ATA 29 実装仕様](docs/ATA29_HYDRAULIC_POWER.md) · [検証表](docs/ATA29_VERIFICATION.md)

## Ver.5.1.1 — Stability Hotfix（Review Candidate / develop-v5）

Launcher初期化判定、PWA Cacheの版と資産存在確認、保存データの保護、Virtual Printer出力の整合を修正しました。航空機のSystem／Performanceの演算・配置は変更していません。

[修正内容と検証結果](docs/RELEASE_5_1_1.md) を参照してください。既存の5.1.0 RC5の保存データとATIS Datasetを維持。当時のキャッシュ版は5.1.1です。適用後の回帰207件（Node 146件、Chromium/WebKit 61件）を最終PASSとし、iPad/iPhone実機の受入は未完了です。

## Ver.5.1.0 RC5 — Training Launcher / MSU / ISDU（develop-v5）

- No.11: 既存Launcherの起動・履歴・Icon・オフライン動作を再検証。
- MSU: 原本SVGのSHA-256照合、左右独立Detent・Pull・ATT latch・GPS警報。
- ISDU No.10-2: 左6/右7文字、FieldごとのENT、両ADIRUへのCommandと独立受理、TEST、BRT、Code・給電・Validity。

[RC5リリース記録](docs/RELEASE_5_1_0.md) · [MSU緊急修正](docs/EMERGENCY_SPEC_ADIRS_MSU.md) · [No.10-2](docs/SPECIFICATION_NO_10_2_ISDU.md) · [回帰試験](docs/MASTER_REGRESSION_TEST.md)

新しい表紙からTraining Menuへ進み、MCDUトレーニングを選択できる入口を追加しました。MCDU以外の6項目（Hydraulic Power / Electric Power / Pneumatic Power / Exterior / Interior / Flight Control）は専用Iconと「今後実装」の案内を表示します。表紙、機体の平面概略図、iPad / iPhone向けApp Iconも新しくしました。

表紙と目次の操作は既存の依存Scriptより先に準備します。MCDUを早く選択した場合は準備中を表示し、依存Scriptの読込完了後に本体を一度だけ起動します。読込中のBack / Forwardでも履歴と画面を一致させ、目次へ戻った後に勝手にSimulatorへ移動しません。読込失敗時は「再読み込みして再試行」を選択できます。

上部の `Training Menu` から目次へ戻っても、同じSimulatorの状態を維持します。既存Timerは継続するため、目次へ戻る操作はPauseではありません。Offline資産の準備は表紙表示時から開始します。

[仕様書 No.11 — Training Launcher](docs/SPECIFICATION_NO_11_TRAINING_LAUNCHER.md) を参照してください。初期RC2の記録と今回の追加試験を区別しています。RC5は訓練用Review Candidateであり、SG4原本照合やiPad/iPhone実機、実ホーム画面Icon更新は未完了です。

## Ver.5.0.1 RC2（develop-v5）

統合AvionicsのRelease Candidate。開発版No.10はdevelop-v4に保存。4画面（DU / MCDU / ADIRS ISDU + MSU / Virtual Printer）を共通状態で使用する。ATIS-003は記録DatasetをオフラインでACARSへ提供する。初期Dataset 2026.12.11-r1の対象は49空港、供給されたメタデータ10空港・20件、許可済み原文0件。ACARS Training Configuration → ATIS Database (Recorded) で状態を確認できる。

RC2追加：明示選択した記録事実要約の許諾確認付きPrivate Import（Schema 2）とACARS Review、期限管理を追加。提供ZIPの事実項目は44空港・81件、実ATIS全文0件・許諾未確認のため未収録。公開版Datasetは変更なし。 [操作と収録監査](docs/ATIS_SUMMARY_IMPORT.md)

[No.10-1 実装とリリース状況](docs/RELEASE_5_0_1.md) · [ADIRS 操作](docs/ISDU_LOGIC.md) · [ATIS更新ガイド](docs/ATIS_UPDATE_GUIDE.md) · [データライセンス](docs/ATIS_LICENSE.md) · [Master Verification Matrix](docs/MASTER_VERIFICATION_MATRIX.md)

B737 NG の MCDU 操作を学ぶための訓練用シミュレーターです。実機運航、飛行計画、整備の判断には使用できません。

## 起動と iPad での利用

このディレクトリを構成ごと HTTPS の静的サイトに配置してください。ローカルで確認する場合は `python3 -m http.server 3000` を実行し、ブラウザーで `http://localhost:3000/` を開きます。

iPad の Safari で公開 URL を開き、「共有」から「ホーム画面に追加」します。追加したアプリをオンラインで起動し、`Offline cache ready` を確認してから、機内モードでアプリを再起動します。地図、航法データ、MCDU、CDS BITE を端末内で利用できます。保存できる項目にはルート、性能設定、仮想機体設定、故障履歴が含まれます。Ver.3.0 と同じ URL で更新した場合は既存の保存データを読み込みます。画面が旧版のままの場合はオンラインで再読み込みしてください。`RESET` は端末内の訓練データを初期化します。

## 航法訓練

1. `Virtual Aircraft` の地図をタップするか、緯度・経度を十進度で入力します。高度 (ft)、真方位 (°)、Track、対地速度 (kt)、垂直速度を設定して `APPLY` を押します。Track が空欄なら Heading を初期進路として使います。空港・滑走路端からの位置設定、一時停止、時間加速も利用できます。座標を再設定した場合は IRS の再設定が必要です。
2. `MENU → FMC → POS INIT` で GPS または参照空港の座標をスクラッチパッドへコピーし、`SET IRS POS` に入力します。手入力形式の例は `N3533.0E13946.0` です。IRS は約5秒で `NAV` になり、`POS REF` に各測位結果が表示されます。FMC は GPS を優先します。GPS が使えない場合は、受信条件に応じた無線補正またはアライン済み ADIRU を使います。位置が得られない場合は位置依存の計算欄が空欄になります。電源サイクル後は IRS を再設定します。
3. `RTE` に出発・到着空港と経由地点を入力し、`ACTIVATE → EXEC` で有効化します。`LEGS` では区間の距離と初期真方位、`PROGRESS` では次地点と到着地までの距離・ETA、区間中心線に対する左右の Cross Track Error を確認できます。`NEXT LEG` でアクティブな区間を進めます。ETA は現在の対地速度を使う UTC の概算です。同じ識別子が複数ある場合は、直前の既知地点に最も近い候補を選びます。未収録の識別子は入力できますが、その地点を必要とする計算欄は空欄になります。
4. FIX INFOの2ページで空港・無線航法施設・滑走路・Waypointを選択できます。SRPからFMC位置への方位・距離、090や/20といった入力のACT Routeとの交点を表示します。ABMや交点はRTE／LEGSのMODへコピーできます。
5. `DEP ARR` で出発・到着空港を開きます。`DEP RUNWAYS` / `ARR RUNWAYS` では滑走路端、長さ (ft)、路面、収録されている真方位を確認して選択できます。`SID LIST` / `STAR LIST` で手順を選ぶと、`SID INFO` / `STAR INFO` に対応滑走路とトランジションが表示されます。到着側の `ILS FREQ` では滑走路端別にローカライザー識別子、周波数 (MHz)、磁方位の進入コースを確認できます。`APPROACH LIST` では公開索引の進入手順名を選択できます。複数ページは `NEXT PAGE` / `PREV PAGE` で切り替えます。活動中のルートに選択を反映するには `EXEC` を押します。

`POS INIT` の参照空港と `RTE` の出発・到着空港は、ICAO の4文字コード（`RJTT`）と IATA の3文字コード（`HND`）のどちらでも指定できます。`LEGS`・`FIX INFO` も両方のコードを検索できます。空港と無線航法施設で識別子が重なる場合、`LEGS`・`FIX INFO` は近い候補を選びます。空港を指定するには収録されている ICAO コードを入力してください。対応コードの表示順は ICAO / IATA です。

## 航法データと世界地図

| 項目 | 内容 |
|---|---|
| 出典と再配布条件 | [OurAirports Open Data](https://ourairports.com/data/) の `airports.csv` と `navaids.csv`。Public Domain として公開 |
| 更新日 | 2026-12-10 UTC。両 CSV の配信時 `Last-Modified` は 02:53:57 UTC |
| 世界の空港 | 22,953 件。閉鎖施設を除外し、ICAO、IATA、または従来の4英字 GPS・施設識別子で指定できる施設を収録 |
| コード収録件数 | ICAO 10,762 件、IATA 9,054 件（両方を収録する施設を含む）。各コードは配布元の `icao_code`・`iata_code` の列から取得。コードのない欄は空欄扱い |
| 世界の滑走路 | [OurAirports Open Data](https://ourairports.com/data/) の `runways.csv`（Public Domain）。2026-12-10 02:53:57 UTC 更新。収録空港に対応する 37,806 滑走路端。非閉鎖で番号 01～36 の滑走路端を収録 |
| 米国の ILS・SID・STAR | [FAA NASR 2026-11-26 有効サイクル](https://www.faa.gov/air_traffic/flight_info/aeronav/aero_data/NASR_Subscription/2026-11-26) の公開 CSV（米国政府作成データ）。米国と照合できた空港の ILS / ILS-DME 1,274 件、空港別 SID 1,600 件、空港別 STAR 1,787 件。ILS は配信スナップショットの値 |
| 世界の無線航法施設 | 10,795 件。VOR、DME、NDB などの識別子と位置を収録。識別子は英数字2～7文字 |
| 世界地図 | [Natural Earth 1:110m Land](https://www.naturalearthdata.com/downloads/110m-physical-vectors/110m-land/)。[Public Domain](https://www.naturalearthdata.com/about/terms-of-use/) |
| 手順の範囲 | SID・STAR は識別子、対応滑走路、トランジションの一覧。実飛行の経路・制約の自動展開、ILS 誘導、計器進入手順のレグ実装は対象外。収録のない空港では該当一覧に `NO DATA` と表示 |

更新時は公式配布ページからデータを取得して再生成します。両方の生成に同じ `airports.csv` を使用します。

```sh
python3 -B tools/build-nav-data.py <OurAirportsのCSVディレクトリ> <更新日> data/nav-data.js
python3 -B tools/build-terminal-data.py <airports.csv> <runways.csv> <FAAのZIPディレクトリ> <滑走路更新日> <FAA有効日> data/terminal-data.js
```

FAA NASR の個別 CSV グループを `APT.zip`、`ILS.zip`、`DP.zip`、`STAR.zip` の名前で配置します。FAA の FIX/AWY も取り込む場合はインポート元に `FIX.zip` と `AWY.zip` を置き、`python3 -B tools/build-enroute-data.py <FAAのZIPディレクトリ> <FAA有効日> data/enroute-data.js` を実行します。d-TPP の索引は `python3 -B tools/build-approach-data.py <airports.csv> <d-TPP_Metafile.xml> data/approach-data.js` で生成します。収録件数と日付を README に反映し、`sw.js` のキャッシュ名の版を上げます。

## 性能訓練

PERF INIT と PERF LIMITS は NEXT/PREV PAGE で切り替えます。N1 LIMIT は Ground/Air で切り替わり、TAKEOFF REF は2ページです。
重量単位、仮想 FQIS、入力した訓練用 N1／V-Speed、ローカル ACARS は **Performance Training Controls** から操作できます。[性能の操作とデータ出典](docs/PERFORMANCE_LOGIC.md)

## 実装と回帰テスト

[システム構成](SYSTEM_ARCHITECTURE.md)、[FMC の動作](FMC_LOGIC.md)、[CDU Page Logic と操作](docs/CDU_LOGIC_SPEC.md)、[航法データと更新](NAVIGATION.md)、[機体モデル](AIRCRAFT_MODEL.md)、[故障マトリックス](FAULT_MATRIX.md)、[試験項目](docs/CDU_TEST_CASES.md)、[変更履歴](CHANGELOG.md)を参照してください。

Ver.3.0 の MCDU、性能入力、故障注入、CDS BITE を起点に、測地演算（`navigation.js`）、機体・測位・航法データ（`flight.js`）、航法画面（`navigation-pages.js`）を追加しています。

- 航法演算とスナップショット。`node --test tests/navigation.test.cjs`
- Chromium での画面・PWA。`python3 -m http.server 3000` を起動し、Playwright が利用できる環境で `node --test tests/browser.test.cjs` を実行します。`CHROMIUM_PATH` で Chromium の実行ファイルを指定できます。
- iPad 実機では、Safari からのホーム画面追加、機内モードでの再起動、地図タップ、キー操作を確認します。自動テストは iPad 相当のビューポートとタッチ入力を使います。

## No.5 航法モニター

PROGは4ページ。NAV STATUS／NAV OPTIONSで更新モードと選局・抑止を確認できます。RTAはPROGRESS 3/4から入力しEXECで確定します。ALTN DESTは近隣空港と代替先を表示し、LATERAL OFFSETは2L～4Lに距離と開始・終了点を入力してEXECで適用します。Navigation Training Controlsは手動選局・訓練気象・模擬RTA・手動シーケンス用です。

世界のVOR／DME周波数は既存のOurAirports元CSVスナップショットと同じ2026-12-10 UTCの公開データです。ILSは既存のFAA NASR公開データです。進入索引の手順固有RNP、滑空角、ミスドアプローチレグは未収録です。

追加仕様 No.6 の操作と検証範囲は [Master CDU Specification](docs/MASTER_CDU_SPECIFICATION.md) を参照してください。

**ND-001** — CDUの表示面を左へ、ND表示面を右へスワイプするか、外枠の切替ボタンを使用します。EFISでMAP／PLANとレンジを選択できます。[操作と検証の詳細](docs/ND_INTEGRATION_SPEC.md)
