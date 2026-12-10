# FMC Logic — CDU Page Logic 更新差分

共通ルート・航法・性能の仕様は[既存 FMC Logic](../FMC_LOGIC.md)。D18-01～05 と LSK の定義は[CDU Logic Specification](CDU_LOGIC_SPEC.md)。

- **DOCUMENTED**（提供文）— 起動後 MENU、選択中 FMC の故障時表示、SINGLE FMC OPERATION、OFP Invalid の要求、IDENT の空欄条件、地上のみ DB 交換、航法有効期間の警報、位置保存と時計ソース。
- **SIMULATED** — 起動診断の結果表と訓練用の OFP 不良フラグ。公開データのバンクを交換し、異なるカタログを選択する。配信日を AIRAC 期間へ変換しない。
- **SIMULATED** — Pending Route、PROCEDURE_CHANGE、POSITION_SHIFT、OFFSET_MODIFICATION、ALTERNATE_DESTINATION を区別。共通 EXEC 検証後に確定。ERASE/CANCEL で保留内容を取り消す。DIRECT_TO、HOLD_MODIFICATION、PERFORMANCE_MODIFICATION は候補種別として登録し、資料待ちの EXEC 作動を適用しない。
- **UNVERIFIED** — 実機ソフト識別子、OFP の内部処理、資料未提示画面の LSK・書式・EXEC 条件。既存の訓練動作は維持する。
