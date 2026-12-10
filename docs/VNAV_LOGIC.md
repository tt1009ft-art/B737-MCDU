# VNAV — D17-25～D17-27

**DOCUMENTED（提供仕様）** CDUのページ操作とMCPのMode Requestは独立。空中、ADIRU NAV・有効データ、有効な重量・予備燃料・CI・巡航高度、GS／GA非活性、Arm／Operative、E/Dを評価する。PATH降下には有効なLNAVを使用する。SPDの対象はレベルでない上昇またはSPD降下。PATH指令にはレベル保持またはPATH降下とLNAVエンゲージが必要。離陸・進入・復行には速度指令を送らない。

**SIMULATED** MCP入力を模擬FCCの状態を経由して評価する。電源またはFCC使用不可時は要求を転送しない。OFF／ARMED／ACTIVE／SUSPENDEDとSPD／PATH／NONEを独立管理し、Internal Logic Monitorに阻害理由とRevisionを出す。OFF、抑止中、離陸・進入・復行でDFCS/A/Tの速度指令は空値。A/TのN1は訓練入力の目標・上限に従う。指令は仮想機体へ自動適用せず、予測と機体テレメトリを分離する。ENG OUTの表示は新規エンゲージを抑止し、アドバイザリ選択だけで既に活動中のVNAVを解除しない。

**UNVERIFIED** 実機のFCC/DFCS制御則、VNAV SPD／PATH／ALTの完全な遷移、モード優先度、MCPインターロック、FMA。ATA 22・ATA 73とSG4 F18-16～18の追加照合が必要。Debug Monitorの理由コードは訓練用で、CDUスクラッチパッドは既存の入力検証を使用する。
