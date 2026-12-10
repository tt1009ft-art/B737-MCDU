# PROGRESS — D18-19～D18-21

**DOCUMENTED（提供仕様）** PROGから1/4に入り、NEXT/PREVで4ページを切り替える。ページ切替は操縦・ルート状態を変えない。ROUTEに入力した8英数字以内の便名を表示し、Flight Completeで消去する。

| 面 | 表示と操作 |
| --- | --- |
| 1/4 | 1L/R FROM・通過実績、2L/R TO・予測、3L/R NEXT・予測、4L/R DEST・予測。5L T/C・STEP・T/D・E/D、5R FQIS、6L 現在風、6R NAV STATUS。TOの識別子を強調 |
| 2/4 | 1L/R 向かい風・追い風／横風、2L/R 風／SAT・ISA偏差、3L/R XTK・VERT DEV、4L/R GPS-L真航跡・TAS、5L ローカルPre-flight Report、6L 訓練気象要求 |
| 3/4 | 1L/R RTA地点・UTC、2L/R RTA速度・時間誤差、3L/R 速度制約または推奨離陸時刻・GMT、4L/R 距離・予測高度/ETA、5L/R 時間窓、6L LIMITS/LOAD/ERASE |
| 4/4 | 1L/R 活動中のウェイポイント・コース／DTG・収録済み制約、2L/R 左右の要求精度と推定精度、3L/R XTK・VERT DEV、6L/R 進入RNP。残りは予約 |

**SIMULATED** 通過操作とLNAV自動シーケンスは同じ処理で、FROMの高度・機首方位・UTC・FQISを保存する。手動の訓練用シーケンスはNavigation Training Controlsへ移した。距離は活動中のルートから取得し、不連続をまたがない。ETAは対地速度とFMC時刻、燃料はNo.3/4の性能予測、プロファイル点はNo.4から取得する。計画燃料とFQISは独立。

ベクトル分解の基準は真航跡。シナリオの現在風・別計算の風・予報入力を独立に保持する。TASは訓練値またはMach/SATから算出し、GSとは別。地上SATは空欄、ISA偏差が取得できる場合は表示する。2/4のVERT DEVは降下・進入かつ有効なプロファイルの場合。4/4はプロファイルの有効性で判定する。XTKはFMC位置から元のレグを参照し、方位型レグの期限のない予測は保留する。作動中のオフセットに対する偏差はガイダンス側で別計算する。

ACARSは端末内でPre-flight Reportを記録する。気象要求はREQUESTED、RESPONSE_PENDING、RESPONSE_AVAILABLE／FAILEDに遷移し、保存済み訓練気象を使用する。外部気象プロバイダー、航空機通信ネットワークとの接続はない。

**UNVERIFIED** F18の正確な各桁、見出しの切替、各プロファイル点の表示優先順位、CRZ DESのVERT DEV条件、実機のXTK／気象・燃料演算。
