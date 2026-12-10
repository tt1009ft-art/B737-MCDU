# ACARS-001 FMC Interface

国際線訓練構成でFMC COMMを使用する。RTEのFLT PLAN REQUEST、RTE DATAとDES FORECASTSのREQUESTは、AOC・ATSと共通の局所通信エンジンに送る。構成でAutomatic FMC Training Repliesを有効にすると仮想局が現ルートから合成データを返す。Training Configurationの入力・注入は既存の取込操作と同じ検証を受ける。FMC通信とAOC勤務便の手入力は独立する。

| 操作 | 状態 |
|---|---|
| FLT PLAN REQUEST | 要求記録と要求時点のRoute Revisionを保存 |
| UPLINK／LOAD | 公開Nav DB・航法識別子・手順・連続性・Route Revisionを検証。RouteをMODとして描画 |
| ACTIVATE | 保留ルートにEXECを許可。ACT RouteとNDのActive描画は旧版を参照 |
| EXEC／ERASE | 既存Transaction Managerで再検証後に確定、または保留を破棄 |
| WINDS REQUEST | 有効なCruise Altitudeとルートを確認。RTE DATAでは降下中の要求を抑止 |
| WINDS LOAD | 修正風を保留しEXECを点灯。ERASEでは保留を破棄 |
| WINDS EXEC | Revisionと予報の有効時間を再検証。確定した予報をVertical Profile／ETA／Fuel予測の共通モデルへ反映 |
| DEL長押し | 1秒で当該RouteまたはWindの保留を破棄。確定済みRouteと他の保留トランザクションは維持。MODを伴わないSupplementalの受信レビューは30秒間無操作で復帰 |

予報・仮想機体の実風は独立。予報風による対地速度補正と高度層の選択はSIMULATED。同周波数のCommunication Radioと既存NAV Control Panelのチューニングは別管理。装備差、FMCデータ転送の正確な保留期間、自動Downlinkの実機条件はUNVERIFIED。
