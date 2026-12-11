# Fault Matrix — CDU Page Logic 更新差分

既存の CDS、DU/DEU、左右機器とバスの故障は[既存 Fault Matrix](../FAULT_MATRIX.md)を継承。

| 区分 | 条件 | 表示と結果 |
|---|---|---|
| DOCUMENTED（提供文） | 選択中 Primary FMC が Failure | FMC Prompt 非表示、MENU、FMC WARNING |
| DOCUMENTED（提供文） | Secondary Failure、選択側有効 | IDENT に SINGLE FMC OPERATION。NORMAL の場合 warning |
| DOCUMENTED（提供文） | CDU Failure | 選択 CDU の画面を Blank |
| DOCUMENTED（提供文） | Primary OFP Invalid | OP PROGRAM INVALID。右側 FMC が valid のとき BOTH ON RIGHT を表示 |
| DOCUMENTED（提供文） | Program Pin Parity / Perf DB 欠落 / Pin 配置が対象外 | IDENT MODEL と ENG RATING の2枠が空欄 |
| DOCUMENTED（提供文） | NAV Database 欠落、または期限外 | 欠落時に NAV DATA 識別フィールド空欄。有効期限外の起動で NAV DATA OUT DATE |
| SIMULATED | Airframe Pin、Engine Pin、NAV DB Compare、OFP Compare 等の訓練用フラグ | 6個の独立した起動試験を Internal Logic Monitor に表示。試験結果の値は訓練用 |
| UNVERIFIED | OEM OFP Cross Compare と実機故障判定基準 | OFP 識別子を提供されていない状態は UNVERIFIED。実機の手順を仮定しない |

No.10-1: see [ADIRS Fault Matrix](ADIRS_FAULT_MATRIX.md) for modeled power, alignment, codes, annunciators, FDAU and BITE relationships.
