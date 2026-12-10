# DES — D18-18

**DOCUMENTED（提供仕様）** DES 6LからFORECASTSへ移る。PATH／SPDの両方で10,000 ft未満に240 ktの制限を適用する。早期降下開始後はパス捕捉まで−1,000 ft/minの目標を使う。

**SIMULATED** PATHとSPDの戦略をECON／MANUAL SPD／RTAと別に保持する。2LからIAS／Machを入力しても戦略は維持される。CRZの低い高度要求はCRZ DESとして表示し、目的地の降下計画と区別する。訓練のDES NOWは空中、PATH選択、有効E/D、低いMCP高度を条件とし、捕捉判定は計画線から±150 ftとする。指令値と実機体垂直速度は別々に表示する。

FPAは実垂直速度と対地速度、V/Bは指定地点・高度への幾何角、必要V/Sは距離と対地速度から算出する。V/Bの参照点はDES MODESから入力できる。その他の最大速度、制限高度とウェイポイントの速度制約も同時に評価する。

**UNVERIFIED** FORECASTSへの6L以外のLSK配置、DES NOW許可と捕捉条件、実機のVERT DEV・V/B・V/Sの符号、FMA・ピッチ／推力制御。
