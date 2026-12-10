# HOLD

- **DOCUMENTED・D18-28／29提供文**　LEGSからHOLDでRTE LEGS HOLD AT。6LでHOLD AT IDENTまたはIDENTを入力、6RでPPOS。NEXT HOLDから追加定義。EXIT HOLDをEXECで確定し、FIX通過まで離脱しない。EFC予定時刻は離脱命令から独立。
- **SIMULATED**　FIXはACTレグのインデックス・経路リビジョンを保持。PPOSは選択時のFMC位置。初期値は真方位、右ターン、14,000 ft以下1.0分／超1.5分。TIME／DISTを独立して保持し、最後の入力方式を使用。球面のラセトラックをLNAVと地図へ渡し、通常の経路シーケンスとOffset参照を保留する。HOLD AVAILは現在燃料 − Reserve − 予測Trip Fuelを一定流量で割る。BEST SPEEDは重量・高度・温度・フラップ条件が有効な場合の訓練値。
- **UNVERIFIED**　F18画面、14,000 ftちょうどの実機条件、磁気コース、ENTRYセクター、保護空域、風補正、バンク角、復帰時の表示。現在の公開セットにはHOLDレグが未収録。正規化済み真方位付きデータを使える構造を実装した。

経路リビジョンが一致するHOLDだけを使用する。アクティブHOLD中の経路EXECは離脱まで抑止。機体の運動は仮想機体設定から制御する。
