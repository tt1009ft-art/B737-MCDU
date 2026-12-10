# DES FORECASTS — D18-18

**DOCUMENTED（提供仕様）** DES 6Lからアクセスする。Transition Level、Cabin Rate、風レイヤー、TAI ON/OFF高度、ISA DEV、QNHを扱う。

**SIMULATED** 1LはFL単位のTransition Level、1Rは客室降下率、2L–5Lは `FLnnn/DDD/SS` 形式の風レイヤー、2R／3RはTAI ON／OFF高度、4Rは偏差°C、5RはQNH hPa。風は高度順に北／東成分で補間する。同一高度の重複を拒否する。Transition LevelはPERF INITのTransition Altitudeとは別。客室レート、風、TAIは機体の実速度や実装置を直接操作しない。風・ISA・QNH・TAI高度帯は、限定的な幾何補正としてプロファイル更新へ反映する。すべての入力はオフラインに保存できる。

**UNVERIFIED** F18-18のレイアウト、各桁の入力範囲、実機の初期値、TAI時の推力／抗力、補正係数。
