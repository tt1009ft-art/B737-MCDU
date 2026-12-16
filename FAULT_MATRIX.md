# FAULT MATRIX

すべて **SIMULATED**。実機の故障検出・整備結果との一致は **UNVERIFIED**。

| 入力 | 対象 | CDU / FMC 表示と結果 |
|---|---|---|
| POWER OFF / POWER CYCLE | 左右電源、全コンポーネント | 電源停止で表示停止。再投入で SELF TEST、アラインの再設定 |
| AC Standby Bus / AC Transfer Bus 2 (`busL` / `busR`) | 明示的なComponent別電源表 | Standby喪失でFMC 1／CDU 1、Transfer 2喪失でFMC 2／CDU 2を停止。他LRUの訓練用供給は下記参照 |
| FMC 1 / 2 FAIL | 対応FMC | Primary故障で両CDUのFMC選択不可、警報。Primary健全かつPeer故障でSINGLE FMC OPERATION、NORMAL時にFMC警報 |
| CDU 1 / 2 FAIL | 選択 CDU | 対応画面と入力を停止。反対 CDU は選択可能 |
| GPS L/R signal fail | 対応 GPS | 位置無効。反対側GPS、無線、ADIRUへ再評価 |
| GPS L/R detected degradation (`gpsDegradedL/R`) | 対応 GPS | 受信有効のまま推定不確かさ増加。健全側・他モード選択、ANP/RNP再評価 |
| GPS L/R undetected bias (`gpsBiasL/R`) | 対応 GPS | 推定位置に訓練偏差。検出済み劣化やANPは独立 |
| DME 1/2 FAIL (`dmeReceiverL/R`) | 対応 interrogator | 当該測定無効、NAV STATUS FAIL。両系統が有効でない場合はDME測位を抑止（単系統能力は未照合） |
| DME 1/2 power unavailable (`dmeReceiverDcL/R`) | 対応 interrogator | 当該電源無効。NAV STATUSで有効測定として扱わない。故障フラグは独立 |
| ADIRU L/R FAIL | 対応 ADIRU | 反対側 ADIRU を使用。両側無効は GPS ONLY (SIM) または位置なし |
| ADIRU L/R drift | 対応 ADIRU 位置 | 連続的な位置偏差と訓練用 UNCERTAINTY |
| Radio Navigation FAIL | DME/VOR/LOC | 無線更新を停止し、GPS または ADIRU ONLY |
| DEU 1 FAULT | CDS | CURRENT STATUS、FAULT HISTORY、DEU SELF-TEST の FAIL (SIM) |
| CAPT OUTBD DU FAULT | CDS | CURRENT STATUS、FAULT HISTORY、DU LOOP TEST の FAIL (SIM) |
| AIR | 地上試験 | 開始禁止、試験画面を離脱、TEST INHIBITED |

電源・Source Select と独立故障の切り替えは Training Control 内。旧 Fault Injection メニューは引き続き使用できる。独立注入と旧注入は論理 OR で評価する。故障履歴とメッセージは各40件。現状、電気故障の詳細な原因連鎖や定期点検の判定は実装範囲外。

### Component別電源（HOTFIX-007）

| 電源 | Component | 根拠 |
|---|---|---|
| AC Standby Bus | FMC 1、CDU 1 | 提供されたHOTFIXの要件。D17-04/F17-04原図未照合 |
| AC Transfer Bus 2 | FMC 2、CDU 2 | 同上 |
| Standby / Transfer 2 | 左右GPS、ADIRU、NAV Panel、NAV Receiver、ADF、DME | 以前の訓練用供給関係を明示化。実機の各ATAを未照合 |
| いずれかのバス | Source Select、Radio、FCC、CDS、BITE | SIMULATEDの共有供給 |

LRUごとの詳細な実機給電・電圧変換・切替順序はUNVERIFIED。

## 5.0.1 No.10-1
Updated [ADIRS fault matrix](docs/ADIRS_FAULT_MATRIX.md): dual DC backup, right cutoff, Code 02/03/04/08/09, GPS dual fault, IR/ADR separate. Cooling and battery-bus faults are synthetic, independently configurable.

### RC4 ADIRS
See [ADIRS fault matrix](docs/ADIRS_FAULT_MATRIX.md) and [No.10-2](docs/SPECIFICATION_NO_10_2_ISDU.md). Code 02 represents injected IR failure or alignment fault; 20 represents injected ADR failure in the training model. Code display/CLR cannot erase fault history. Documented catalog labels are not evidence of all hardware detection logic.
