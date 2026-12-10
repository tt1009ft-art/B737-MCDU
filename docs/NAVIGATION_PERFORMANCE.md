# Navigation Performance — D17-24 / D18-21

**DOCUMENTED（提供仕様）** ADIRUのNAVモードを慣性航法の有効条件とし、GPSと無線航法で補正する。ANPは推定位置の周りの95%精度半径として説明される。RNPは要求値で、ANPとは独立。対象SGの横方向の既定値はOceanic 12、Enroute 2、Terminal 1、Approach 0.5 NM。

**SIMULATED** Navigation masterは切替器のNORMALでFMC1、BOTH ON L/Rで指定側。両CDUはPrimary FMCのデータを使用する。CDUセッション選択からソース切替を分離し、各FMCは独立したセンサー推定値を保持する。初期アラインメントにはmasterのIDを記録する。GPS UPDATE OFFは生のGPS受信、受信機電源、FMC Clockへの時刻供給から分離する。

候補ごとにセンサーの可用性、有効性、個別・型別の抑止、範囲、DMEの交差角と推定不確かさを評価する。提供仕様の200／25／20 NMを参照する。HOTFIXでDME/DMEの測距上限200 NM、DME/VORの更新上限25 NM、LOCの受信上限20 NMと暫定更新上限10 NMに分離。LOCの選択進入、方向、200～2500 ft AGLは訓練用条件。DMEは左右の測定可否を反映し、VOR/LOCは有効なManual Tuneのみを測位に使用する。最小推定不確かさの候補を使い、固定優先順位だけで選ばない。GPSだけの初期位置は `GPS ONLY (SIM)` と表示する。衛星補正、慣性ドリフト、推定高度、95%半径に見立てたANPは合成モデルで、真位置との差や実測統計から逆算しない。

手入力を優先し、収録がある場合は選択中の進入手順のレグ別最小RNPを採用する。縦方向の内部単位はft。AUTOの訓練フェーズまたはNavigation Regionを使って既定RNPを選ぶ。現行の進入索引は横・縦RNPと滑空角を収録していないため、手順固有欄は空欄またはダッシュになる。ANP超過は監視欄に記録する。

**UNVERIFIED** 実機の測距対象、受信範囲、KFに相当する位置補正と精度評価、ARINC形式、縦ANP/RNPの実機単位、警報遅延・FMAやガイダンスへの影響。現行空域の要求値はこの訓練モデルから判定できない。

HOTFIX-004/005ではGPSの信号喪失、検出精度劣化、未検出Biasを独立させる。DMEの測距円交点、VOR RadialまたはLOC偏差との交点を慣性位置で選び、スカラー重みで補正する。実機係数、単系統DME能力、LOC条件は [検証マトリックス](EMERGENCY_SYSTEM_VERIFICATION.md) 参照。
