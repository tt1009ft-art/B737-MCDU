# System Architecture — CDU Page Logic 更新差分

機器の構成と推定航法は[既存 System Architecture](../SYSTEM_ARCHITECTURE.md)を継承。

| 区分 | モジュール | 役割 |
|---|---|---|
| SIMULATED | Page Registry / LSK | `config/cdu-page-spec.json` と `systems/cdu-lsk.js`。アドレス、表示と書込可否を同じステートから決める |
| SIMULATED | CDU 1 / CDU 2 | 各セッションの画面、スクラッチパッド、エラー、ページ送りを独立させる |
| SIMULATED | NAV Database | `systems/fmc-database.js`。統合バンク、FAA 2612 地域バンク、欠落時の空カタログを分離 |
| SIMULATED | FMC 1 / FMC 2 | 各受信機と FMC の推定位置、OFP フラグ、時計。GPS Source に復帰したとき内蔵時計の手動差分を解除 |
| SIMULATED | Position and Preflight | 共通真位置・推定位置・On Ground・RNP と訓練 ANP、位置/ルート/性能の達成判定、永続化した LAST POS |
| SIMULATED | EXEC / Maintenance | ルートと複数の保留設定、BITE 項目と既存の CDS BITE を個別評価 |
| DOCUMENTED | Public data semantics | FAA d-TPP に明記された 2612 の有効範囲。統合データには期限の推測値を設定しない |
| UNVERIFIED | Real aircraft details | 左右 FMC のバンク同期、個別 OFP の Cross Compare、GPS 時計の実機同期方式、実機警告の厳密なタイミング |

保存形式は `localStorage["mcdu-v3"]` の互換拡張。既存状態が存在すれば不足キーに初期値を補う。CDU セッションや未確定編集は起動で初期化する。電源断時に主側の最後の有効な FMC 位置を保存する。Ground/Air、真位置、航法推定、時刻は画面コードから独立して取得する。

## 追加仕様 No.3

`performance/` は単一の正規化状態、重量/燃料と入力検証、エンジン候補、離陸計算結果のリビジョンを分担する。
`systems/performance.js` が Virtual Aircraft/FQIS、航法 DB、ACT Route、Phase、設定と入力を結合する。
`systems/acars.js` は通信の状態遷移とローカルレポートを保持する。受信値の承認時は状態複製上の全項目を検証してから確定。
`display/pages/` は PERF INIT / PERF LIMITS / N1 LIMIT / TAKEOFF REF の共通 LSK を生成する。

重量は kg、気温は °C、入力単位の変換は境界で一回。CDS/A/T の N1 は参照値であり実際の仮想 N1 とは独立。
DFCS には速度・高度目標と、エンジンアウト入力で選ばれた加速高度参照を渡す。CDS の V-Speed は現行リビジョンの確定値を使用する。

## No.4 — Vertical performance and guidance (SIMULATED)

`systems/vertical-navigation.js` assembles performance, active/MOD route metrics and Virtual Aircraft telemetry. `guidance/flight-phase.js`, `guidance/vertical-profile.js` and `guidance/vnav.js` own phase transitions, profile geometry and engagement. `performance/vertical.js` holds speed modes, RTA and forecast entry validation. `navigation/wind-profile.js` interpolates wind vectors. `systems/interfaces.js` maps the resulting valid commands to DFCS, A/T and CDS without driving aircraft motion. The MCP/FCC path and CDU page access use independent controls. [VNAV](VNAV_LOGIC.md) and [Flight Phase Manager](FLIGHT_PHASE_MANAGER.md).

## 追加仕様 No.5（SIMULATED）

`systems/navigation-system.js` と `systems/radio.js` が選局、センサー状態、GNSS／慣性／無線補正を管理する。`navigation/navigation-performance.js` と `navigation/air-data.js` が精度要求と風・温度・速度を分離する。`systems/navigation-monitor.js` が既存の航路・性能・FMC Clockを集約し、`display/pages/navigation-monitor.js` の10画面に渡す。 `performance/navigation-predictions.js` がDTG／ETA／燃料と代替先予測、`performance/rta.js` が共通RTAを担当する。

通過記録とEXECは `systems/flight-plan.js`、オフセット幾何とガイダンス参照は `navigation/lateral-offset.js`。CDS・地図への元経路、MOD、ACTの供給を分離する。OFSTは確定された有効なオフセットだけを表す。Navigation Displayは訓練用。

## 追加仕様 No.6（SIMULATED）

共通FMC SnapshotからAPPROACH／HOLD／FIXを評価し、display/pages/arrival-reference.jsが条件付きLSKを描画する。補足／一時データはnavigation/reference-data.js、VREFはperformance/approach.js、HOLD形状と状態はguidance/holding-guidance.js、FIX幾何はnavigation/fix-reference.js。RTE／LEGSは派生FIXの座標をレグに保存。EXECはsystems/flight-plan.jsを共用し、HOLD、HOLD EXIT、Flight Plan Uplinkを検証・確定する。

systems/acars.jsは共通ローカルACARS、core/message-manager.jsは優先順位・CDUごとの承認・原因、core/flight-completion.jsはFlight Complete時の一時航法データ・通過履歴を管理する。CDUセッションの入力・ページとFMC状態を分離。Local Storageは既存キーに追加フィールドを補完。キャッシュ4.6.0は画面とデータと依存コードをひとまとまりとして読み込む。

## ND-001（SIMULATED）

既存の単一シミュレーションループとFMC SnapshotをCDUとNDで共用する。systems/nd-bus.jsがCDS向けソフトウェアバス、systems/efis-control.jsがEFIS、display/nd/projection.jsが測地投影と空間索引、display/nd/nd-renderer.jsがSVGレイヤーと描画を担当する。ui/screen-navigator.jsはページ再生成を伴わないスライド切替を担当する。

PLANのレビューはルート改訂に関連付けた別インデックスで管理する。ACT、MOD、未アクティブ経路を別レイヤーへ渡す。ETA／DTG、HOLD、FIX、Offset、垂直プロファイルは共通エンジンの出力を描画し、既存CDUやガイダンスに双方向の副作用を持ち込まない。[ND統合仕様](ND_INTEGRATION_SPEC.md)

## No.8 — ND-002／EFIS-001／NAV-001（SIMULATED）

`ui/controls/rotary-selector.js` がダイヤルのポインターとキーボードを処理する。EFIS操作は `systems/efis-control.js` から `systems/efis-state.js` と共通CDS設定に渡す。輝度は個別の `ui/panels/brightness-control.js` と保存設定で管理する。

`ui/panels/nav-control-panel.js` から `systems/nav-radio.js` の左右別kHz記録へ入力する。TFR後の選局は `systems/radio.js` が公開DBと照合し、`systems/navigation-system.js` の受信機とFMC Snapshotに渡る。左右の28V供給、パネル、受信機、DMEは `systems/hardware.js` の独立した状態を使う。BITEとMaster Dim/Testは共通時計の経過で表示状態を変更する。NAV STATUSとNDは共通Snapshotを使い、EFIS表示選択とNAV受信設定は独立する。

`systems/nd-bus.js` は地図データと無線偏差を分ける。`display/nd/symbology.js` が表示境界とPOS記号の重なりを判定し、既存のNDレンダラーと空間索引が描画する。元データと単一時計はMCDUと共有する。 [ND-002](ND-002.md) · [EFIS-001](EFIS-001.md) · [NAV-001](NAV-001.md)

## Ver.4.0.2 — Emergency System Logic Correction

`systems/hardware.js` のComponent別電源表とInterface Routingを使用する。両CDUのFMCデータはNORMAL／BOTH ON LでFMC 1、BOTH ON RでFMC 2。ND・DFCS・A/Tの出力ソースは個別に評価（SIMULATED、配線図未照合）。`systems/radio.js` は独立したDME受信状態、測距、手動選局されたVOR/LOCの観測値を提供し、`navigation/radio-fix.js` により位置を演算する。ADIRUとGPS Integrity、測位モード、ANP、NAV STATUSは`systems/navigation-system.js`の共通Snapshotで評価する。既存保存キーを継承しキャッシュ4.10.0に更新。詳細は [Verification Matrix](EMERGENCY_SYSTEM_VERIFICATION.md)。

## No.10-1
ADIRS and ISDU share Simulation Clock with FMC, CDS and FDAU. ADIRU power/processor/availability and selected/actual modes are independent. Modeled sensor outputs carry validity and source; ND directions and IR/ADR data are gated separately. See [power](ADIRU_POWER_LOGIC.md), [alignment](ADIRU_ALIGNMENT_LOGIC.md), [ISDU](ISDU_LOGIC.md). Public ATIS build/installation uses manifest-hashed collection and license registries and retains private data under source policy.

## ATA 29独立モジュール

`modules/hydraulic-power/` は同一オリジンの独立Document。Launcherが初回の表示、履歴とフォーカスを管理し、子ページが演算、描画、時計と保存を管理する。親子の通知は起動結果・表示状態・Menu帰還を扱う。ATA29の機体条件は訓練入力で設定する。A/B合流圧、ポンプ出口、Flight Control圧、各ユーザー入口とDU計測値は独立の信号として一つのrevisionに確定する。永続化キーは `b737.training.ata29.v1`。MCDUの `mcdu-v3` とATISのIndexedDBは固有のデータ経路を使う。

詳しくは [ATA 29 実装仕様](ATA29_HYDRAULIC_POWER.md) を参照。

## Ver.5.3.0の独立教材

Launcherはモデルの所有権を各専用Documentへ渡す。`modules/training-kit` は時計、観察図、入力、復元の共通処理を持つ。モデルは相手ATAから受ける状態をローカルの訓練入力として扱い、MCDU実行状態や別ATAのDBを参照しない。ATA24／21／36／75とEngineはIndexedDB、Exteriorは専用localStorageを使用。 [モジュールと資料対応](TRAINING_SYSTEMS_5_3_0.md)

## Ver.5.4.0の独立教材

Flight ControlとInteriorを既存Launcherのルートと共通コントローラーへ接続する。`panel-decks.mjs` はモデルの指令・実状態・有効性を表示し、操作を同じモデルに戻す。ATA29の `plates.js` はSnapshotの給電・流体・機械軸・信号から系統図を描画する。既存教材の保存キーに対し、保存読込時にモデルが定義した追加項目の初期値を補う。キャッシュは5.4.0。 [資料・試験範囲](QSG_001_VERIFICATION.md)
