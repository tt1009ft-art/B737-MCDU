> Historical No.10 document: No.10-1 supersedes FAST 5-second alignment and prior mode assumptions. See [updated model](ADIRS_STATE_MACHINE.md).

# ADIRS-001

独立MSU、左右Selector、OFF/ALIGN/NAV/ATT、Pull interlock、ON DC/ALIGN/FAULT/DC FAIL、GPS表示を組み込み。MSUを操作するまでは既存データ移行・従来POS INIT操作用の互換NAV状態を維持する。明示的なMSU操作後は左右独立のPower Check、Alignment、Position Entry、ATTを評価する。POS INITから位置またはATT時3桁Headingを受け取る。FMC/ND/FDAUへIR/ADR validityを供給。旧式GPS ONLY (SIM)を維持する。

ON DCの5秒、Motion 30秒再確認、ATT 2秒+30秒、Code 03/08/09は提供文を参照。5分～10分の低緯度範囲は補間、70.2/78.25境界と電源切替・灯火の詳細はUNVERIFIED。FASTの5秒は訓練設定。
