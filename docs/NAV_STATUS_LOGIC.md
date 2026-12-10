# NAV STATUS — D18-21 / D18-22

**DOCUMENTED（提供仕様）** 1L/Rの左右VOR/ILS選局、2L～4RのDME、5L/Rの使用GPS/IRS、6L INDEXと6R POS SHIFT。選局のM（手動）、P（手順）、A（自動）は小フォント。DMEは有効・使用中なら識別子のみを強調し、有効・未使用は強調なし、選局済み・無効は小フォント、周波数FAILは小フォントでFAIL、NCDは空欄。GPS UPDATE OFFで使用GPSの欄を空欄にする。

**SIMULATED** 受信機の選局、周波数の可用性、データ有効性、FMCでの使用を独立して保持する。Navigation Training Controlsで識別子を指定する。同名局はVORを優先し、VOR/IDENTまたはILS/IDENTで種別を指定できる。選択したILS手順と滑走路が索引に見つかる場合は手順選局、他は周辺の受信候補を自動選局する。VOR／DME周波数は同梱済みOurAirportsの元CSV（Public Domain、2026-12-10 UTC）、ILSは既存の公開FAA NASR（2026-11-26有効）。欠落周波数に架空値を入れない。タイトルのFMC番号と5Lラベルの更新モードを維持する。

**UNVERIFIED** F18の正確な桁位置、GPS/IRSの左右配置、異常条件の優先順、実機の選局制御とSSMワード。小フォントと部分強調は14行の高さに影響しない。
