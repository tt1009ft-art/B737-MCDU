# NAV OPTIONS — D18-22

**DOCUMENTED（提供仕様）** 1L/Rに各DMEの抑止、2L/Rに各VORの抑止。3L DME、3R GPS、4L VOR、4R LOCの既定値はON。6L INDEXでINIT/REF INDEXへ進む。センサー種別ごとの更新禁止と、個別局の抑止は別の状態。

**SIMULATED** DBの識別子（1–7英数字）を入力して個別抑止。DELで解除し、同じ種別での重複入力は拒否する。選択中のON/OFFを通常フォント、未選択側を小フォントで表示する。GPSが位置更新に使用されているかとLOCのON/OFFは別管理。いずれの操作も現在の候補・位置精度・表示・ガイダンス入力を再評価する。既存のFMC COMM／MESSAGESへの導線はNAVIGATION REFERENCEの5Rに置く。保存済みの抑止はPower CycleおよびFlight Completeをまたいで保持する。受信機の可用性や故障状態はFault Injectionの状態に従う。

**UNVERIFIED** GPSフォント記載の不整合、LOC切替の全条件、個別抑止の厳密な入力・重複・解除規則と実機のリセット条件。
