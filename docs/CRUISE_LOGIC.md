# CRZ — D18-17

**DOCUMENTED（提供仕様）** CRZ ALTの増減でCRZ CLB／CRZ DESへ移る。乱気流N1は助言値。RTA CRZでは乱気流N1の代わりに時間誤差を表示する。

**SIMULATED** ECON、LRC、IAS／MachによるMANUAL SPD、RTA、ENG OUTを提供する。OPT／MAX高度、目的地燃料、残航程、STEP TO、STEP POINTのETAと距離、Saving／Penaltyは幾何・合成モデル。予備燃料はPERF INITの値を使う。FQIS燃料は予測の入力で、消費量を実燃料に書き込む処理は行わない。STEP POINTを通過しても上昇指令は出ない。ENG OUTはCON N1の訓練データがある場合に表示し、選択エンジン、T/Dの時間・距離に置き換える。乱気流N1はA/T出力へ送らない。

RTAの入力は全フェーズ共通の `IDENT/HHMM[SS]`。入力時に次のUTC出現時刻を固定し、ETA−RTAを秒表示する。PERF LIMITSの許容値5–30秒を使用する。補正量は訓練モデルで±15 kt以内。未収録・通過済みウェイポイントと速度ゼロでは予測を保留する。

**UNVERIFIED** F18-17に基づく全LSK位置、実機のLRC／最適高度・最大高度・ENG OUT曲線、燃料・費用・風の正確なモデル。
