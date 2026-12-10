# FAULT MATRIX

すべて **SIMULATED**。実機の故障検出・整備結果との一致は **UNVERIFIED**。

| 入力 | 対象 | CDU / FMC 表示と結果 |
|---|---|---|
| POWER OFF / POWER CYCLE | 左右電源、全コンポーネント | 電源停止で表示停止。再投入で SELF TEST、アラインの再設定 |
| Electrical L / R | 選択側バス | 対応する FMC、CDU、GPS、ADIRU は電源なし。反対側を継続 |
| FMC 1 / 2 FAIL | 選択 FMC | FMCS STATUS で故障。選択故障時は FMC NOT AVAILABLE。反対側だけ故障の場合は SINGLE FMC OPERATION |
| CDU 1 / 2 FAIL | 選択 CDU | 対応画面と入力を停止。反対 CDU は選択可能 |
| GPS L/R FAIL | 対応 GPS | 反対側 GPS または無線・ADIRU へ |
| ADIRU L/R FAIL | 対応 ADIRU | 反対側 ADIRU を使用。両側無効は GPS ONLY (SIM) または位置なし |
| ADIRU L/R drift | 対応 ADIRU 位置 | 連続的な位置偏差と訓練用 UNCERTAINTY |
| Radio Navigation FAIL | DME/VOR/LOC | 無線更新を停止し、GPS または ADIRU ONLY |
| DEU 1 FAULT | CDS | CURRENT STATUS、FAULT HISTORY、DEU SELF-TEST の FAIL (SIM) |
| CAPT OUTBD DU FAULT | CDS | CURRENT STATUS、FAULT HISTORY、DU LOOP TEST の FAIL (SIM) |
| AIR | 地上試験 | 開始禁止、試験画面を離脱、TEST INHIBITED |

電源・Source Select と独立故障の切り替えは Training Control 内。旧 Fault Injection メニューは引き続き使用できる。独立注入と旧注入は論理 OR で評価する。故障履歴とメッセージは各40件。現状、電気故障の詳細な原因連鎖や定期点検の判定は実装範囲外。
