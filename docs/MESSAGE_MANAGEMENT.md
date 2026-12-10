# Message Management

**DOCUMENTED・D18-32提供文**　Entry Error → Alerting → Advisory → ACARS Status。同じ優先順位は発生順。ENTRY ERRORは該当CDUだけ。CLRで対象のメッセージを消去できる場合、次のメッセージを表示する。PROGRAM PIN ERRORはCLRとページ変更で消去できない。

**SIMULATED**　共通キューは単調シーケンス、配信先、CDU別承認、原因条件を管理。CDUごとに入力バッファとDEL要求を保持する。CLRで警報を承認しても、原因とFault Historyは保持。ページ変更による消去可否は各項目のポリシーに従う。旧診断ログはInternal Logic Monitorから閲覧可能。表示には全ページ共通の14行目を使用する。

**UNVERIFIED**　完全な実機メッセージ辞書、再投入時の解除条件、FMC Source Select切替時の全配信条件、CLR長押し。PROGRAM PINの故障解除は訓練操作。
