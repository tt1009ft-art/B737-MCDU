# Flight Phase Manager

**SIMULATED** Flight PhaseはCDU Page、速度スケジュール、VNAVモードから独立。地上、対地速度、高度・垂直速度、確定巡航高度、T/D、E/D、MCP介入、進入・復行設定を評価する。PREFLIGHT、TAKEOFF、CLIMB、CRUISE、CRUISE_CLIMB、CRUISE_DESCENT、DESCENT、APPROACH、GO_AROUND、FLIGHT_COMPLETEを扱う。地上ロール40 kt、巡航高度±300 ft、進入の12 NM／2500 ftなどの境界は訓練用。

Domesticは筐体のCLB／CRZ／DESキーを使用する。Internationalの訓練設定では、コントロール欄の `CDU VNAV PAGE` から現在フェーズのページを開く。物理キーの配置を維持する。MCP LNAV／VNAVは別の操作。要求巡航高度を捕捉すると、訓練状態で確定巡航高度を更新する。Virtual Aircraftの高度、速度、燃料は機体入力とシミュレーションクロックに従う。

**UNVERIFIED** 実機の全フェーズ境界、コンフィグの型番差、空中／地上の全インターロック条件。
