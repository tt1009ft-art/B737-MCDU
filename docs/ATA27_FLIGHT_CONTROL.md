# ATA 27 Flight Control

対象は B737-800 Training Simulator Ver.6.2.0 の Training Menu 07「Flight Control」。`modules/flight-control/` から直接起動できる。操縦入力や故障を設定し、パネル、状態表示、系統図、構造図、演習で同じ教材状態を確認する。自主学習用。

## 提供仕様との対応

| ATA27実装仕様 1.0（2026-12-14） | 実装・参照先 |
|---|---|
| 01 Scope and Launch（L01–L15） | Launcher 07、直接URL、戻る・履歴、時刻停止、チェックポイントと専用RESET |
| 02 Panels and Controls（P01–P15） | P5 ForwardのGuard、P10のLeverとFlap Gate、P8 Trim、P2左右指針、P5 AftのLE／Shaker、P1／P3の警報。実機面板の配置・寸法は要照合 |
| 03 Components and Connections（C01–C18） | 観測点12個の系統図、翼・尾翼の舵面配置、油圧A／Bと右MLG Interlockの経路 |
| 04 Normal Operation（N01–N26） | 一次操縦とManual Reversion、接地・RTO、Trim、Yaw／WTRIS、Normal・Alternate Flaps、Autoslat、Shaker、EFS |
| 05 System Interfaces（I01–I12） | 油圧・給電・PSEU・RA・ADIRU・SMYD・FCCの個別入力、PTU、Standby、CDS／PSEU相当の観測値 |
| 06 Faults and Indications（F01–F20） | Jam、圧力・給電・Valve、速度と接地の不一致、Flapの実測と表示、各系の無効化と警報 |
| 07 Exercises and Acceptance（A01–A27・E01–E03） | 11件の選択式演習、状態判定、操作履歴。受入試験の実行範囲は下表 |

添付PDFの本文と各冊の引用箇所を照合し、ソース上の観測点に参照番号を記載した。資料原本と切り出し画像は配布資産に含めず、図とパネルはHTMLおよび独自の模式図で構成した。

## 検証区分

- **DOCUMENTED** は提供仕様が出典を示す作動条件に適用する。例は低圧接点の1,300／1,600 psi、Landing Auto SpeedbrakeのRA 10 ftとWheel 60 ktまたはGround 4 s、Ground側のEXTENDED検出750 psi、Flap Load Reliefの5段、TE UCMの60 kt分岐、Shaker Testの20 s。
- **SIMULATED** は外部系統からの入力、舵面の速度・位置と作動時間の近似、WTRISの中間Gain、Stallの相対しきい値、個別LE故障の入力枚数、パネルの表示、教材時刻、演習判定。RTOは両IDLE・全輪60 kt超・地上・片側ReverseでActuatorを指令し、右脚の機械条件はGround Spoilerの実供給に適用した。N06とA10の記述差では、Actuatorと実供給を区別して試すA10を採用した。
- **UNVERIFIED** はSG原本に対する個別の照合、機番・改修差、Ground Spoilerの29°／31°差、RTO回路の最低輪数とRAリレー、FCC実機信号、FFM復帰、SMYDの校正式、精密な弁・モーター応答、面板の実寸・色、実端末の表示。Shakerは作動表示までを実装し、触覚・音の再現は対象外。LE／Ground Spoilerの個別アクチュエーター故障とFDAU／CDS実機ビットのモデル化は未完了。

## 保存と連携

ATA27の自由学習・演習・進捗はIndexedDB `b737.training.ata27` の `checkpoints` 内の1レコードに保存する。既存の `b737.training.ata27.v1` のローカルデータから移行し、元データを保持する。多重起動で保存が先行した場合は警告を表示し、再読込で最新データを取得する。押下中の入力は保存せず、Flapのラッチや実位置は保存する。

外部系統の状態はATA27の訓練入力で指定する。ATA24／29やMCDUからの実時間の値に依存しない。Service WorkerはATA27の追加資産をVer.6.2.0のキャッシュに含める。

## 受入試験

2026-12-14 JSTに実施した。Nodeの回帰テスト207件、LinuxのChromium／WebKitによるTraining Systemsのブラウザー試験11件が合格。ATA27の新規モデル試験12件と新規ブラウザー試験3件を含む。

| 仕様ID | 自動試験の範囲 | 残項目 |
|---|---|---|
| A01–A02 | Training Menu 07、直接URL、独立起動、Focus復帰、共通Launcherの再試行・履歴 | ATA27固有の読込失敗と離脱を組み合わせた全経路 |
| A03–A05 | 旧版移行、別タブからの上書き防止、Flap Gate、LEラッチと押下解除の再読込 | 破損・将来版・保存拒否を組み合わせたATA27全パターン、面板の原図照合 |
| A06–A12 | RollとJam、油圧、Landing／RTO、Interlock、圧力警報、DO NOT ARMの境界 | 実機操縦荷重、同時故障と全接地順序 |
| A13–A20 | Load Relief、Skew／Asymmetry／UCM、Alternate TE／LE、Cruise、Autoslat、PTU | 実機と同じ個別LE駆動と配線、公差 |
| A21–A26 | Standby Rudderの指令と実供給、Yaw／WTRIS、Trim、Shaker、Feel、Neutral Shift、表示給電。Shaker解放後の演習採点 | 全Trim制限と過渡、実機警報とハードウェアの実測 |
| A27 | Chromium／WebKitのエミュレーション、キャッシュ後のオフライン起動 | iPad／iPhone実機Safari、ホーム画面からの再起動 |
| E01–E03 | 構造図から舵面を選ぶ操作、圧力と舵面角、SkewとTX差、3課題の判定条件 | 3課題すべてを画面上で完遂する通し試験 |

`tests/ata27.test.cjs` と `tests/training-systems-browser.test.cjs` を使用する。共通回帰の起動方法は [TEST_CASES.md](../TEST_CASES.md) を参照。
