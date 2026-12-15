# 変更履歴

## Ver.6.3.7 — 航空法規の照合と原文表記の修正

- 復習専用だった航空法規266問を2026年12月15日適用の法令と照合し、229問を模擬試験に追加。37問は出題当時の公式正答で復習できる。全科目の公開数1,699問、模擬試験対象1,662問。
- 解答・解説画面に判定理由、基準日、条文へのリンクを表示。旧制度に基づく問題では、解答前に判定理由を表示しない。
- 原本PDFに合わせて減速比の分数、電線の抵抗の指数と乗算記号、非破壊検査の選択肢を修正。公式正答、配点、制限時間、受験履歴の保存形式を維持。PWAキャッシュを更新。

## Ver.6.3.6 — 学科試験の過去問と解説

- 19期の過去問を1,544問追加。新規分はすべて公式正答と解説付き。既存155問の本文・正答と既存151件の解説を維持。
- 「過去問を解く」で試験期と問題番号を選んで解答し、その場で正答と解説を確認可能。現行法との整合が不確かな航空法規266問は復習専用。
- 分野の比率を保ちながら少数の分野にも出題機会があるよう、模擬試験の抽選を改善。PWAキャッシュを更新。

## Ver.6.3.5 — 学科試験の青本解説 Rev.5

- 公開済みの問題に、青本の版と参照頁を照合した解説を72件追加しました。出題は155問、解説は151件です。
- 表紙右上のバージョン表示から更新できます。保存済みの受験履歴を引き継ぎます。

## Ver.6.3.4 — トレーニング開始時のパスワード

- 表紙からの入室、学科試験の再開、各教材の直接起動にパスワード入力を追加しました。表紙へ戻ると、次の入室時に再入力が必要です。
- 3回連続の誤入力で60秒間、入力と送信を停止し、残り秒数を表示します。同じブラウザーのタブ間で失敗回数と解除時刻を共有します。
- オフラインでも端末内で照合できます。GitHub Pagesの配信ファイルは公開されており、画面ロックの適用範囲はブラウザー内です。

## Ver.6.3.3 — 学科試験の青本解説 Rev.3

- 公開問題と照合した解説17問（根拠確認済み14問、部分確認3問）を追加しました。公開155問のうち79問の解説を確認できます。 [科目別の収録範囲と検証記録](docs/cbt/NO_12_8.md#ver633--解説-rev3)
- 表紙の右上からワンタップで最新版を確認して再読み込みできます。PWAのキャッシュを更新しました。

## Ver.6.3.2 — 表紙から最新版に更新

- 表紙の右上に現在のバージョンを表示しました。タップすると最新版を確認し、取得完了後に表紙を再読み込みします。通信できない場合は表紙から再試行できます。

## Ver.6.3.1 — 学科試験の青本解説 Rev.2

- 解説Rev.2の差分を公開問題と照合し、根拠確認済み23件と部分確認2件を追加しました。公開155問のうち、合計62問の解説を確認できます。
- PWAのキャッシュを更新しました。 [科目別の収録範囲と照合記録](docs/cbt/NO_12_8.md#ver631--解説-rev2)

## Ver.6.3.0 — 学科試験の青本解説と未解答提出

- 提供されたNo.12-8の解説から、公開済み問題と照合できた37件を追加しました。根拠確認済み34件と部分確認3件の出典を、採点後と復習で表示します。
- 未解答を含めた提出に対応し、新規試験で未解答を0点とします。採点後に各問の状態、公式正答、配点と獲得点を確認できます。
- 青本PDFを端末内に任意で取り込めます。台帳と同じ版を確認し、対象のPDFページを開きます。PWAのキャッシュを更新しました。 [公開範囲と確認結果](docs/cbt/NO_12_8.md)

## Ver.6.2.0 — ATA 27 Flight Control

- Training Menu 07のFlight Controlを拡張し、一次操縦、SpoilerとSpeedbrake、Normal／Alternate Flaps、Trim、Yaw Damper、Stall Warningを個別に観察できるようにしました。
- 操作パネル、左右TE Flap指針、舵面の構造・系統図、11件の演習を追加・更新しました。指令と実位置、センサー入力、警報を個別表示します。
- 旧ATA27の端末内データを専用IndexedDBへ移行し、複数タブから同じ保存を上書きする競合を保護します。PWAのキャッシュを更新しました。 [資料対応と検証範囲](docs/ATA27_FLIGHT_CONTROL.md)

## Ver.6.1.3 — 学科試験4科目の出題開始

- 国土交通省の令和5年7月・9月期の過去問から、原本・公式正答・公開条件を確認した155問を公開。航空法規は現行法令との照合を経た23問を収録し、20問・40分で実施します。他3科目は各25問・80分です。
- 採点後は出題元PDFと公式解答PDFの該当ページを参照できます。青本で確認できていない解説は未確認と表示します。 [収録範囲と出典](docs/cbt/RELEASE.md#ver613公開バンク)

## Ver.6.1.2 — PWAの更新

- Ver.5.1.0 RC5からの更新では、新版のアプリ資産とATISキャッシュを取得できた時点で切り替えます。旧版の画面が表示されたままの場合は、オンラインの[更新ページ](update.html)から最新版を取得できます。保存データの初期化は不要です。

## Ver.6.1.1 — 学科試験の出題条件

- 公式正答を確認済みの承認問題は、青本で解説を照合する前でも出題・採点できる。解説が未確認の場合は、採点と復習で公式正答と出典を表示する。 [現行ルール](docs/cbt/RELEASE.md#出題と青本による解説照合)

## Ver.6.1.0 — CBT Official Past Examination

- 指定された過去問原本、同一試験期・科目・設問の公式解答、青本根拠、利用許諾の照合を出題条件に追加。承認済みJSONの端末内取込に対応。
- 18件のPDFから対象8期760問を候補として確認。平成30年7月期は資格区分相違で除外。青本と公開許諾の確認を待つため、公開出題は0問。
- 原本の選択肢順・図表、公式の例外配点、締切と受験時の正答版を扱い、旧方式の履歴を保存。航空法規は利用者指定の40分。PWAキャッシュを更新。 [実装・資料と移行記録](docs/cbt/RELEASE.md)

## Ver.6.0.1 — 航空法規の制限時間

- 航空法規の模擬試験を20問・40分とし、科目選択、試験開始前の案内、締切と自動提出に反映。

## Ver.6.0.0 — CBT Examination

- 独立した学科試験教材を追加。4科目、Deadline方式の試験、採点、全問解説、分野別復習、端末内の履歴を実装。
- 独自問題109問、説明用図9点、公開過去問2期190問の分類・解答索引を追加。
- Service WorkerのCacheを6.0.0に更新し、試験と問題バンクをオフラインで利用可能にした。 [仕様・資料の確認範囲](docs/examination/CBT-001.md)

## Ver.5.4.0 — QSG-001 System Training

- Flight ControlとInteriorをTraining Menuに追加し、10教材を起動可能にした。ATA29の7件を含め、各系統で101演習を選択できる。
- ATA29に5つの詳細系統図を追加。P5とP7、PTUの給電・遅延、警報の解除とRecall、SG本文／図とAOMの比較を更新。
- ATA24、ATA21／36／75、Engine、Exteriorの面板、故障、検出、表示を増補資料に沿って更新。
- Service WorkerのCacheを5.4.0に更新し、既存の教材チェックポイントを互換移行。[実装・検証記録](docs/QSG_001_VERIFICATION.md)

## Ver.5.3.0 — System Training

- Electric Power、Pneumatic Power、Exterior、Air Conditioning、Engine Bleed Air、Engineの6モジュールを追加。
- 独立起動、教材時計、保存、Fault入力、系統図と88演習。Trainerのカード番号08の重複を解消し、Engineを10へ割り当て。
- PWAキャッシュを5.3.0へ更新。[PDF対応・実装範囲](docs/TRAINING_SYSTEMS_5_3_0.md)

## Ver.5.2.0 — ATA 29 Hydraulic Power

- Training Menuの01を有効化。System A/B、Standby、PTU、地上加圧・補給、供給先と故障の学習モジュールを追加。
- P5、左右P7、P2とSYS、操作できる系統図、E1～E7演習、専用の時計とチェックポイントを追加。
- Service Workerのアプリキャッシュを5.2.0へ更新。ATA29を独立起動・オフライン利用できる構成。
- [実装仕様](docs/ATA29_HYDRAULIC_POWER.md) · [検証表](docs/ATA29_VERIFICATION.md)

## Ver.5.1.1 — Stability hotfix（Review Candidate）

- Launcher起動完了を明示的な初期化完了フラグと14行・左右LSKで確認。部分起動をReady扱いしない。
- PWA Offline確認をLauncherに集約し、制御中のService Workerの版と全Cache資産を照合。更新待ちと未確認を区別。
- 読込不能な保存Recordを通常起動やTimerで上書きしない。端末保存失敗を画面上に表示。既存保存キー・IndexedDBは維持。
- Virtual Printerの表示中Reportと出力対象を統一し、TXT／PDF／REPRINTに同一の出力条件を適用。
- Application Cache／Manifest／表示Versionを5.1.1に統一。新規回帰テストを追加。SG4 D17-11の既存Source routingは提供資料の照合記録を維持し、変更なし。
- 適用後の修正: RESETにISDU初期状態を含め、Paper Installedと印刷紙面のIDを分離。印刷許可が明示された紙面のみPrint mediaに表示。
- 適用後の回帰: 非Browser146件とChromium/WebKit61件、計207件最終PASS。全CDUページ・4 viewportのLSK位置を確認。
- 詳細：[Ver.5.1.1 Release Notes](docs/RELEASE_5_1_1.md)。iPad実機受入は未完了。

## 5.1.0 RC2 — No.11 初回起動と履歴（Review Candidate）

- Launcherを既存97本の依存Scriptより前へ移し、表紙・目次の操作を先に準備。MCDU本体はDOMContentLoaded後に起動し、待機中の案内を追加。
- 初回読込中のBack / Forwardで履歴と画面がずれる問題を修正。同じ起動Promiseを共有し、目次へ戻った後の完了で強制的に再遷移しない。依存読込中に離れた場合は明示的な再訪まで本体の読込を保留。
- 依存取得失敗・本体取得失敗・初期化不成立の再試行を明示的なページ再読込に統一。`app.js`、MSU / ISDU、Hardware Runtime、ND Rendererは変更なし。
- DOM Harness 7件とService Worker単体1件、計8件PASS、失敗0・Skip0。RC1時の非Browser122件PASSは過去の記録として維持し、今回全件再実行したとは扱わない。
- Browser回帰は未実施のままで、RC2では再試行していない。実機Safari・表示・Touch・Offline Cold Launch・非表示中に初期化が完了した場合のND再表示は未確認。
- No.11の参照資料名を再添付された表紙・目次PDFの名前へ更新。Application Cache / Manifestを `5.1.0-rc2` に統一。

## 5.1.0 RC1 — No.11 Training Launcher（Review Candidate）

- 表紙 → Training Menu → 既存MCDUへの入口と、Training Menuへ戻る操作を追加。MCDUは初回選択時に初期化し、再訪時はDOMとセッションを保持。
- 7つの学習項目を表示。MCDU以外の6項目は専用Iconと今後実装の案内のみ。
- 機体の概略図Dialog、新App Icon、Responsive Layout、表紙からのPWA資産Cacheを追加。既存Avionics Runtimeは変更なし。
- 非Browser Node回帰は16ファイル・122件PASS。Browser回帰は実行環境の制約により未実施、実機Safari・表示・Touch・Offline Cold Launchは未確認。検証済みReleaseとして扱わない。
- 詳細と参照資料は [仕様書 No.11](docs/SPECIFICATION_NO_11_TRAINING_LAUNCHER.md) を参照。


## Ver.5.0.1 RC2 — ATIS factual-summary private adapter

- Schema 2の事実要約を原文ATISと分離するPrivate Import機能。許諾証跡、保存期限、明示モード、サービス種別、未確認時刻／単位を保持。
- ACARS Review・Printerと連動し、許諾未確認・期限切れ・推定COMBINED・原文未収録を区別。既存ユーザーデータを維持。
- 提供ZIPの内容は44空港・81要約、原文0件、公開許諾未確認。データ本体をPublic Repositoryへ登録せず、既存r1 Datasetを維持。
- PWA application cache 5.0.1-rc2。正式リリース条件は未達。

## Ver.5.0.1 RC1 — No.10-1

- ADIRS-002/003：MSU独立筐体、左右セレクター、実時間基準のAlignment、AC/DCとIR/ADR電源分離、状態コード・Annunciator、Ground Hornを改修。
- ISDU-001：二つのDisplay、5モード、輝度、キーパッド、位置・Heading入力、状態コード、側選択を追加。
- MAINT-002/SYS-001：共通IR/ADR出力、FMC/ND HDG・TRK、FDAU/ACMS、BITEとの連動、旧localStorage移行を修正。
- ATIS-003：提供された49空港Registry、License Registry、公開/印刷/Archive制約、チェックサム、正式リリースGateを追加。許諾済み実ATIS 0/49のためRC。
- ACARS低優先度の一時Advisoryが上位表示の終了前に消失する場合に、最小表示余裕を付与（訓練タイムアウト）。
- PWA Cache 5.0.1-rc1。実機資料未照合部分・iPad実機は未確認。

## Ver.5.0.0 RC1 — ATIS-002 World Recorded ATIS

- No.10の統合Avionicsをdevelop-v5へ継承。常時稼働・外部ATIS取得機能を、手動更新のローカルDatasetへ置換。
- 初期Dataset 2026.12.11-r1は49対象空港、10空港の提供メタデータ20件、許諾済み実ATIS原文0件。収録数をmanifestから実測集計。
- JSON/CSV/normalized XML/Manual private import、SHA-256・schema/ライセンス検証、IndexedDBへの原子的な導入・前版復元、ACARS REVIEW / Printer、オフライン機能を追加。
- Application SW cache 5.0.0-rc1、ATIS bundled cache/Dataset versionを分離。実ATIS原文の許可とiPad実機検証が未達のためRelease Candidate。

## Ver.4.0.3 — No.10 Integrated Avionics (development)

- 4 Screen（DU / MCDU / ADIRS / Printer）、共通Simulation ClockとPrinter Spoolerを統合。
- 左右独立のMSU・IR/ADR状態、Alignment、FMC/ND/FDAU連動を追加。
- ACMS独立Subsystem、Report Memory、Training triggers、QAR、Maintenance BITE、ATIS Provider Adapterを追加。実機未照合・部分実装はMaster Verification Matrixを参照。
- PWA Cache 4.11.0。

## Ver.4.0.2 — Emergency System Logic Correction

- HOTFIX-002：FMC Source Selectの両CDU共通ルーティング、独立Interface Source、Primary/Peer故障とSINGLE FMC OPERATIONを修正。
- HOTFIX-003：DME 1/2の電源・故障・有効性、測位候補とNAV STATUSの一致を修正。
- HOTFIX-004：GPSの信号喪失、検出精度劣化、未検出Biasを分離し、ANP/RNP監視を更新。
- HOTFIX-005：DME測距・VOR Radial・LOC偏差とADIRUから訓練用の推定位置を演算。GPS ONLY (SIM)を訓練用フォールバックとして扱う。
- HOTFIX-006：VOR/LOC Manual TuneとDME Auto Tune、受信範囲・更新範囲、暫定LOC進入条件を分離。
- HOTFIX-007：AC Standby／AC Transfer Bus 2をComponent別の電源表で評価。旧保存キーと14行CDUのレイアウトを継承。
- Service Worker 4.10.0。実機資料との照合状況、訓練用近似、試験は[検証マトリックス](docs/EMERGENCY_SYSTEM_VERIFICATION.md)に記録。

## Ver.4.0.1 — ACARS-001

- 既存の14行CDUにACARS、AOC JAL、ATS、装備選択式SATCOMを統合。FMCと各通信サブシステムの画面・入力を分離。
- 仮想地上局、リンク故障、会社便情報と重量、気象・ATIS、Free Text、OOOI、受信／送信履歴、Virtual Printerと優先Advisoryを追加。
- FMCのFlight Plan／Windを共通Datalinkから取得可能にし、LOAD、ACTIVATE、EXEC、ERASE、DELの長押し、共通予測への連動を実装。
- PWAキャッシュを4.9.0へ更新。資料照合状況と訓練用近似はACARS-001仕様書に記録。

## Ver.4.0.1 — ND-002／EFIS-001／NAV-001

- ND、EFIS、NAV、輝度操作を分離。新しいEFISのトグルと同軸ダイヤル、7種類のND表示、POSオーバーレイを実装。
- GS／TAS、風、レンジマーク、FMCソース表示と地上時のVTK抑止を更新。APPのLOC／G/SとVORの偏差を共有受信機から描画。
- NAV 1／2の周波数、TFR、DME、NAV STATUS、自己試験と故障注入を統合。公開FAAのILSメタデータとOurAirportsの局分類を追加。
- PWAキャッシュを4.8.0へ更新。旧EFISの輝度設定と既存の保存データを引き継ぐ。

## Ver.4.0.1 — ND-001

- MCDUとND／EFISを同じFMCに統合。水平スワイプと外枠のボタンで画面を切り替える。
- MAP Expanded／Centered、PLAN、レンジ／マップオプション、LEGSのMAP CTR STEPを追加。
- EXEC／ERASE、FMC選択、FIX、HOLD、Offset、Profile、RNP・MAP・レンジ・VTKをNDに同期。
- デフォルト停止の訓練燃料流量を共通Clockに対応させ、Service Workerを4.7.0へ更新。

## Ver.4.0.1 — 追加仕様 No.6

- APPROACH REFの重量、物理滑走路長、ACT ILS、訓練VREF、風補正、G/S許可を実装。
- REF／TEMP／SUPP、個別参照、Summary、標高・磁気偏差・NDBを追加。
- HOLD AT／RTE HOLD、EXIT EXEC、FIX INFO 2ページ、地図オーバーレイとルート転送を実装。
- 国際線FMC COMM、Flight Plan／WindsのローカルUplink、CDUごとのMessage表示を統合。
- Flight Completeを拡張し、PWAキャッシュを4.6.0に更新。未照合項目をMaster Verification Matrixに記録。

## Ver.4.0.1 — 追加仕様 No.5

- PROGRESS 4ページ、通過履歴、共通RTA、NAV STATUS／NAV OPTIONSとANP/RNP監視を追加。
- ALTN DESTに5枠・最寄り空港・個別レビューを追加。ローカル気象応答と模擬ACARSを共有。
- LATERAL OFFSETのMOD／EXEC、OFST、球面上の経路と地図オーバーレイを追加。
- 同梱済みOurAirports元スナップショットから公開VOR／DME周波数を取り込み、PWAキャッシュを `4.5.0` に更新。

## Ver.4.0.1 — 追加仕様 No.4

- CLB／CRZ／DESの性能モード、DES FORECASTS、共通RTAと仮想機体との連動を追加。
- 確定ルートとMODルートに独立した幾何プロファイルを生成。T/C、T/D、E/D、STEP、垂直偏差・必要V/S・目的地燃料を訓練用として表示。
- MCP／模擬FCC、Flight Phase、VNAV SPD／PATHを独立管理し、DFCS／A/TとCDSに条件付きで出力。
- オフラインキャッシュを `4.4.0` に更新。HOTFIX-001、UI-002、No.3を回帰確認。

## Ver.4.0 — Performance Initialization / N1 LIMIT / TAKEOFF REF

- PERF INIT と PERF LIMITS の LSK を更新。kg 正規化の重量、PLAN／FQIS、CI、共通 CRZ ALT、温度・風・速度制限を実装。
- N1 LIMIT の地上・空中、TO-B 構成、独立した SEL/OAT、同じ条件の訓練候補による CLB 選択を追加。
- TAKEOFF REF 2ページと QRH、V-Speed の個別承認、GW/TOW、リビジョン失効、滑走路と加速高度を追加。
- ブラウザー内の模擬 ACARS を追加。実機性能表なしの数値を認定値として表示しない。D18-11～15 の追加仕様に基づく作動と原本未照合条件を仕様書へ記録。

## Ver.4.0.1 — UI-002

- ブルーグレーの金属調筐体に変更し、Function Key、円形数字キーと英字キーを仕様の行構成に再配置。
- 右上にBRTつまみ、直下にEXEC、右LSK下にMSGを配置。明るさ、キー入力、表示行とLSKの位置を回帰確認。
- PWAキャッシュを `4.2.2-ui-002` に更新し、旧版からの更新とオフライン動作を検証。

## Ver.4.0.1 — HOTFIX-001

- CDU画面と左右のLSKを共通の14行グリッドに揃え、Scratchpadを14行目に固定。電源断・自己診断・故障時も行の位置を維持。
- PWAキャッシュを更新。旧版で開いているページが閉じてから新キャッシュを有効にし、旧版で保存したルートを引き継ぐ。
- 全登録ページのDOM座標、画面幅変更、Scratchpad操作、PWA更新とオフライン動作の回帰テストを追加。

## Ver.4.0 — CDU Page Logic

- D18-01～32 の参照を登録し、全55画面・サブページ型に個別の 12 LSK を割り当て。共通スクラッチパッドと未確定トランザクションを分離。
- Cold BITE、Primary / Secondary FMC と OFP 不良、IDENT 2ページ、公開航法バンクの地上交換、航法期限表示を実装。
- INIT/REF の LSK と地上・速度条件、POS INIT の空港・ゲート検証、内蔵時計フォールバック、電源断時の LAST POS を実装。
- D18-06～32 の個別 LSK は既存訓練作動を維持して UNVERIFIED として追跡。SG4 原本や架空の OFP 番号・ゲート座標は同梱しない。

## Ver.4.0 — 開発仕様の統合

- 左右 CDU セッション、左右バス・FMC・GPS・ADIRU の独立故障、無線航法、5種類の更新モード、訓練用の位置不確かさを追加。
- 真位置と推定位置、Track・垂直速度、空港・滑走路端からの再配置、一時停止と時間倍率を追加。
- CDU ページレジストリを追加。POS SHIFT、NAV STATUS、NAV OPTIONS、ALTN DEST、LATERAL OFFSET、NAV REFERENCE、FMC COMM、MESSAGES、ローカル会社ルートを接続。
- ルートと設定のトランザクション、Route Discontinuity、LNAV/VNAV・速度目標の訓練ロジックを追加。
- 2026-11-26 有効の FAA FIX/AWY と d-TPP の進入手順名カタログを追加。全資産のオフラインキャッシュと回帰テストを更新。
- 未実装または実機一致未検証の項目はシステム・FMC・航法・テスト仕様書に記録。

## Ver.4.0 — 既存版

- 世界の滑走路データと米国 FAA NASR の ILS 周波数・SID・STAR を追加。DEP/ARR に滑走路と手順の選択、対応滑走路・トランジションの参照、到着側 ILS 一覧を追加。航法データと画面はオフラインで利用可能。
- 世界の空港を 22,953 件に拡充。IATA の3文字コードと ICAO の4文字コードで検索でき、POS INIT・RTE・FIX INFO で対応コードを確認可能。到着空港を両方のコードで指定した場合は、同じ空港が末尾に重複しないようにした。
- Ver.3.0 の MCDU 筐体、物理キー風の操作、性能入力、CDS BITE、Fault Injection、FMC ソース切り替えを継承。
- OurAirports の 2026-12-10 UTC スナップショットと Natural Earth の世界地図を同梱。
- 地図と数値入力による仮想機体設定、GPS／IRS／FMC の連動、FMC の測位ソース表示を追加。
- POS INIT、POS REF、RTE、LEGS、PROGRESS、FIX INFO を更新し、大圏距離、真方位、UTC ETA、符号付き Cross Track Error を追加。
- FMC 故障でメニューに戻った場合に編集中のルートと EXEC 状態が食い違う問題を修正。空の経由地点に DELETE を適用しても編集状態を生成しないよう修正。電源投入時の自己診断中に Air / Ground を変更しても起動が完了するよう修正。
- PWA のオフライン対象に地図と航法データを追加し、起動 URL と既存の端末内データを引き継ぎ。キャッシュはアプリの公開パスごとに管理。
- 航法演算、ルートの編集と実行、測位ソースの切り替え、CDS BITE、オフライン再起動の回帰テストを追加。

## 5.1.0-rc3 — 2026-12-11
- No.11 launcher verification and user-supplied MSU original asset integration.
- Separate physical selector / ATT latch, momentary annunciator push, shared simulation-clock lamp phase and pull reset.
- Preserve original MSU SHA-256, existing storage and CDU geometry.

## 5.1.0-rc4 — 2026-12-11
- No.10-2 ISDU: IRS DISPLAY, independent 6+7 slots, 44px touch controls, two-line keypad engravings, display and legend BRT.
- Per-field ENT, both ADIRU command delivery with independent receipt, alignment-epoch protection and command history, TEST discrete, status code catalog.
- Shared source/validity records and localStorage migration; offline cache version updated.

## 5.1.0-rc5 — 2026-12-11
- Regression follow-up: settle decorative screen transitions after 350ms if the browser suspends a transform; the shared application state is unchanged.
- POS INIT 5R displays/accepts the actual ATT manual magnetic heading separately from coordinates; heading and position remain separate on CDU and ISDU.
- UI-002 geometry checks retain the original enclosure-relative display/title/scratchpad insets; the No.11 launcher header is outside the enclosure.
- Handoff regression: 138 model/config and 56 browser tests (194 distinct, RC3–RC5) ultimately passed. Recorded initial timeout/failures, fixes and retries; actual iPad/iPhone and original manual verification remain outstanding.
