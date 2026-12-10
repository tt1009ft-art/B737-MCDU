# Master CDU Specification

B737-800 / CFM56-7Bの訓練用FMCS。D18-01～D18-32を[検証マトリクス](CDU_VERIFICATION_MATRIX.md)で追跡する。D18-02は事前準備の状態管理、D18-32は全ページ共通のメッセージ管理として実装。開発対象は develop-v4。

| 範囲 | 機能 | 詳細 |
|---|---|---|
| D18-01～10 | Power Up、IDENT、INDEX、POS、RTE／LEGS、DEP/ARR | [CDU Logic](CDU_LOGIC_SPEC.md) |
| D18-11～18 | PERF INIT／LIMITS、N1 LIMIT、TAKEOFF、CLB／CRZ／DES、VNAV | [性能](PERFORMANCE_LOGIC.md)・[VNAV](VNAV_LOGIC.md) |
| D18-19～24 | PROGRESS、RTA、NAV STATUS／OPTIONS、ALTN DEST、LATERAL OFFSET | [Navigation Performance](NAVIGATION_PERFORMANCE.md) |
| D18-25～27 | APPROACH REF、REF／TEMP／SUPP NAV DATA、Summaryと個別詳細 | [Approach Reference](APPROACH_REFERENCE.md)・[Navigation Reference](NAVIGATION_REFERENCE.md) |
| D18-28～30 | HOLD AT、RTE HOLD、HOLDのEXEC、FIX INFO 1/2・2/2 | [HOLD](HOLD_LOGIC.md)・[FIX INFO](FIX_INFO_LOGIC.md) |
| D18-31～32 | 国際線FMC COMM、ACARS、Message・警報 | [ACARS](ACARS_LOGIC.md)・[Messages](MESSAGE_MANAGEMENT.md) |

確認資料、承認済みの設計、既存Simulator、訓練用近似の順に採用する。DOCUMENTEDは提供文で確認できた振る舞い、SIMULATEDは訓練用設計、UNVERIFIEDは照合が必要な領域。config/cdu-page-spec.jsonは全12アドレスと共通ロジックを保持する。

| 衝突 | 採用した処理 | 追加照合 |
|---|---|---|
| D18-04、25、26 | INDEX 5L／1Rを維持。空中INIT REFはAPPROACH REFへ。SUPP入力＋1Rで分岐。POS INIT→POS REF→POS SHIFTはページキー | 全モードキーの優先度 |
| NAV DATA | REFの6RはNAV OPTIONS。既存NAV STATUS／Company Routeは補助LSKからアクセス | REF 3L／4R／5L／5Rの実機機能 |
| FMC COMM | 国際線かつACARS有効時にアクセス。既存筐体のキー配置は共通 | Operator構成別の実機キー |
| EXEC | Route／Procedure、POS SHIFT、RTA、Offset、HOLD、HOLD EXIT、Flight Plan Uplinkを共有 | 実機のTransaction優先度と同時編集 |
| Flight Complete | 訓練イベントで便名、対象性能、着陸滑走路長、一時データ、通過履歴を処理 | 実機イベント条件 |
| 容量・HOLD | 一時・補足の共有容量。14,000 ftちょうどは1.0分の訓練設定 | 14,000 ftの実機境界 |
| 航法更新 | No.5の到達距離、抑止、位置不確かさの比較を継承 | FMCS内部の精度関数と選局規則 |

[回帰・リリース判定](MASTER_REGRESSION_TEST.md)

## Registryの集計

| 集計対象 | 定義 | 表示・操作を実装 | 操作を割り当て |
|---|---:|---:|---:|
| 全体 67登録ページ、90画面・サブページ定義 | 1,080 LSK | 824 | 487 |
| No.6の15画面定義 | 180 LSK | 142 | 98 |

全1,080定義の分類はDOCUMENTED 240、SIMULATED 12、UNVERIFIED 828。No.6の180定義はそれぞれ49、12、119。未割当の枠は定義数に含める。D18-32の共通ロジック7項目は別集計でDOCUMENTED 5、SIMULATED 1、UNVERIFIED 1。
