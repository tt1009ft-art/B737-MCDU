# CDU SPEC — Ver.4.0 統合時の参照

D18-01～05 更新後の LSK 配置は [CDU Page Logic Specification](docs/CDU_LOGIC_SPEC.md) と [検証マトリックス](docs/CDU_VERIFICATION_MATRIX.md) が正本です。以下は統合時の履歴です。

## SIMULATED — ページと操作

実行時の登録は `systems/page-registry.js`。ページごとにタイトル・アクセス区分・ファンクションキー・ページ送り・共通 EXEC ポリシー・障害メッセージを定義する。各画面の最大6行の左・右 LSK は `P([左,右], …)` の行順で定義し、入力、リンク、アクション、表示専用を区別する。入力書式・検証・空欄は各入力セルの `type` と `blank` を使用し、利用可能なアクションはシステム状態から決まる。

| ページ | アクセスと主な LSK |
|---|---|
| MENU | MENU。1L FMC、2L ACARS、3L DFDAU、4L CDS |
| IDENT | FMC 接続、INDEX から。機種、データ版。6L INDEX、6R POS INIT |
| INIT/REF INDEX | INIT REF。1L IDENT、1R NAV STATUS、2L POS INIT、2R POS REF、3L PERF INIT、3R NAV OPTIONS、4L TAKEOFF、5L APPROACH、6L MAINT、6R FMC COMM |
| POS INIT / POS REF | 参照空港、GPS 座標コピー、SET IRS POS、FMC・GPS・IRS 位置、IRS 状態 |
| POS SHIFT | NAV OPTIONS 4L。2L 座標、5L CANCEL、EXEC で補正 |
| RTE 1 / RTE 2 | RTE、NEXT/PREV。ORIGIN/DEST、滑走路、VIA/TO、ACTIVATE/ERASE |
| DEP/ARR INDEX | DEP ARR。1L 出発、1R 到着。各カタログで滑走路、SID/STAR、ILS、進入手順名を参照・選択 |
| LEGS | LEGS。1～5L ウェイポイント/DISCO、1～5R SPD/ALT、6L ERASE/ROUTE |
| PERF INIT / N1 LIMIT / TAKEOFF REF | INIT REF または N1 LIMIT。重量・高度・制限、訓練用 N1 や V-Speed の手入力 |
| CLB / CRZ / DES | 対応キー。速度目標・制限と高度入力。モードを選択 |
| PROGRESS | PROG。次地点、方位、ETA、XTK、残距離、6R NEXT LEG |
| NAV STATUS | INIT/REF 1R。更新モード、FMC とセンサー状態、5L LNAV・5R VNAV 訓練操作 |
| NAV OPTIONS | INIT/REF 3R または NAV STATUS 6R。GPS/DME/VOR/LOC Inhibit、POS SHIFT、NAV REF、ALTN DEST、OFFSET、FMC COMM |
| ALTERNATE DESTINATION / LATERAL OFFSET | NAV OPTIONS 5L / 5R。1L 入力、5L CANCEL、EXEC |
| APPROACH REF | INIT/REF 5L。重量と未計算のフラップ/速度表示 |
| NAVIGATION REFERENCE | NAV OPTIONS 4R。1L 識別子、緯度経度、航空路の収録区間数、COMPANY ROUTE |
| HOLD / FIX INFO | HOLD / FIX。保持入力、地点・方位・距離とオフセット座標 |
| FMC COMM / MESSAGES | INIT/REF 6R または NAV OPTIONS 6R。通信状態と履歴。MESSAGES は PREV/NEXT |
| MAINT INDEX | INIT/REF 6L。CDS、FMCS STATUS、地上限定の試験と履歴 |

共通のスクラッチパッドは LSK から値をコピーし、CLR でエラー解除または一文字削除、DEL と対象 LSK で項目削除。空欄、ダッシュ、ボックスはページのセル定義に従う。書式が合わない値は INVALID ENTRY、必要な空港がないルートは ENTER ORIGIN/DEST、選択 FMC 故障時は FMC NOT AVAILABLE。電源オフ・CDU 故障時は画面と入力が停止。起動中は SELF TEST。EXEC ランプは保留トランザクションを示す。

## DOCUMENTED / UNVERIFIED

公開データの識別子書式（ICAO/IATA、ILS 周波数、Runway 表示）を採用。画面名・キー操作は訓練用の仕様。個別装備差、OFP ごとの LSK 割り当て、スクラッチパッド文言、タイミングは実機一致未検証。FMC COMM は通信未実装状態を示す。
