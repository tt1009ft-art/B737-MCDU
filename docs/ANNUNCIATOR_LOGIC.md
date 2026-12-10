# Annunciator Logic

| Category | MSG要求 | FMC Warning要求 |
|---|---|---|
| ENTRY_ERROR | 入力元CDUのみ | なし |
| ALERTING | 対象CDU | あり |
| ADVISORY | 対象CDU | なし |
| ACARS_STATUS | なし | なし |

**DOCUMENTED・D18-32提供文**　区分による要求を上表に示す。

**SIMULATED**　ハードウェア故障／起動状態とMessage状態を組み合わせて既存の表示へ反映。Alertingの原因とCLR承認は独立。EXEC、OFST、MSGは独立し、配置と寸法は固定。

**UNVERIFIED**　FMC Warningの全Latch／Reset条件、ASA／機体ごとの配線と両CDUへの実機配信。
