# ADIRS state machine

SelectorとIR stateを分離する。OFF→POWER_CHECK→ALIGNING→WAITING_FOR_POSITION→NAV。Positionがない場合はCode 08。Motion検出後はCode 03と再アライン。ATTはATT_ALIGNで2秒+30秒経過とHeading入力を待ち、HeadingなしはCode 09。位置は無効。IR fault、ADR fault、AC/DC voltageを別々に評価する。

Pull必須：NAV→ATT、ALIGN→OFF。隣接Detent単位。Real-time profileは低緯度補間、60–70.2°10分、70.2–78.25°17分、78.25°以上不可という訓練境界。Application Suspendでは再開時のシミュレーションUTCを評価し、未観測サンプルを作らない。
