# ADIRS state machine — No.10-1 supersedes No.10

See [ADIRU Mode Transitions](ADIRU_MODE_TRANSITIONS.md), [Alignment](ADIRU_ALIGNMENT_LOGIC.md) and [Power](ADIRU_POWER_LOGIC.md). Former 5-second FAST alignment and immediate OFF reset are superseded by the real-duration training model and independent selected/actual modes.

2026-12-11 MSU: selectedMode と ATT latch を分離。ATT後にNAV/ALIGNを選択してもOFFまで実ATTを保持。実作動でHeading/Position CommandおよびND Validityを評価。復電時のラッチ継続はSIMULATED。
