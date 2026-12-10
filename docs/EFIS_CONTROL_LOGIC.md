# EFIS Control Logic

| Control | 動作 |
|---|---|
| MODE | APP／VOR／MAP／PLAN。タップで次、ドラッグで前後、矢印／Home／Endでも設定できる |
| RANGE | 5、10、20、40、80、160、320、640 NM。ND Training Configurationから設定可能な初期値は40 NM |
| CTR | MAP ExpandedとMAP Centeredを切替。他のモードでは無効 |
| VOR/ADF 1・2 | OFF／VOR／ADF。VORは既存の有効な選局結果を使用。ADFは受信モデル未提供のためNO DATA |
| STA／WPT／ARPT | 公開・ローカル航法データを現行レンジで検索し、カテゴリ別に表示 |
| DATA | ACTレグの保存された高度／速度制約と共通ETAを表示 |
| WXR／TERR／TFC | スイッチ状態を保存。各データ源は未実装のためNO DATA |
| ND BRT | NDの輝度。CDUのBRTとは独立 |

スライドは300 ms。操作対象から外れた表示面のタッチだけを判定する。水平60 CSS px以上かつ垂直移動の1.5倍以上、650 ms以内。端から24 pxはSafariのジェスチャーに譲る。キー、LSK、BRT、セレクター、スクロール、マウスドラッグからの誤操作を抑止し、動きを減らす端末設定時はアニメーションを省く。

PLANを選択した状態でLEGS 6RのMAP CTR STEPを押すと、解決済みの表示経路の次の点に進み、該当ページへ移動する。アクティブ経路を通常参照し、MOD表示中は同じMODレグをレビューする。末端で先頭に戻るのは訓練用の暫定仕様。実レグのシーケンス、アクティブウェイポイント、LNAVの状態には影響しない。レビュー点はシーケンスされても維持し、経路の改訂・表示経路の切替を再評価する。

ローカルMCPの選択方位は真方位入力。EFIS設定と機体方位を独立させる。[統合仕様](ND_INTEGRATION_SPEC.md)
