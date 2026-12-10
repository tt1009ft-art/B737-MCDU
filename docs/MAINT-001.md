# MAINT-001

INIT/REF MAINTアクセスはOn GroundかつGS<20kt。FMCS/DFCS/A/T/ADIRS/CDS/ENGINES/APU/FQISを登録し、Fault history・選択側・Test sessionを共通のStateで管理。CDS既存のDEU/DU試験を維持し、DUにOptical Patternを投影。ADIRSは左右とINPUT MONITORING INOPを区別する。

BITEのPASS (SIM)は訓練用Fault評価であり実機診断ではない。DFCSの群10/11/12/13/14/15/20/60は登録、一部テストの詳細Sequenceは未実装。A/TはFMC valid、仮想Engine停止/A/P未Engage、SurfaceはHydraulic条件を評価。FQISはユーザー入力の各タンク量および共通Total、History消去を分離。EngineとAPUのDEU Bufferは訓練用Interface表示。個別実機TestはNOT IMPLEMENTED。
