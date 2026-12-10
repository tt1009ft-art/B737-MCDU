# EFIS-001 — EFIS Control Panel

| 操作 | 共有状態と表示 |
|---|---|
| MINS外環・中環・RST | RADIO／BAROとそれぞれの高度を保持。RADIOのRSTは訓練用Amber状態をWhiteへ戻す。BAROのRSTは参照Bugの表示要求を解除 |
| FPV / MTRS | FPVとHorizon Heading Scaleの要求、機体とMCPのメートル表示要求を個別に管理 |
| BARO外環・中環・STD | IN／HPA切替と補正値を共有。hPaを正本として保持し、STDは29.92 inHg／1013 hPaで表示。実気圧と機体高度は独立 |
| Bearing 1／2 | 左右のVOR／OFF／ADFを独立選択。受信機の周波数はNAV側で操作する |
| Mode／CTR | APP、VOR、MAP、PLNの4位置。中央CTRはAPP、VOR、MAPのExpanded／Centeredを切り替える |
| Range／TFC | 5、10、20、40、80、160、320、640 NMの8位置。中央TFCは表示要求を切り替える |
| WXR、STA、WPT、ARPT、DATA、POS、TERR | 7つの選択を個別管理。WXRは選択した形式と320 NMの上限を評価 |
| Display Brightness | 独立のパネルがNDの輝度を保持。既存のEFIS内の輝度設定を起動時に移行 |

DOCUMENTEDは提供仕様にある操作と状態変化。ダイヤルとトグルの寸法、刻印、画面への正確な配置はUNVERIFIED。つまみ操作のドラッグ量、最小高度・気圧の調整刻みと範囲、気圧による補正高度はSIMULATED。FPV・MTRSは将来のPFD向け状態として保持する。TCAS、Terrain、Weather RadarとTurbulenceのデータモデルは未実装。

つまみはタップ・ドラッグか矢印キー、固定位置つまみはHome／Endでも操作できる。バックライトはTraining Configurationにある。EFISモデルはCAPT／FOを初期化でき、現行画面はCAPT側を基本とする。NDの表示側と、設定中のNAV 1／2側は独立している。

参照は仕様No.8に引用されたATA 31-62 D06-42／43、D08-19／20、ATA 34-43 D04-11。 [ND Verification Matrix](ND_VERIFICATION_MATRIX.md)
