# ACARS

**DOCUMENTED・D18-31提供文**　国際線構成のFMC COMMで1L FLT PLAN REQUEST、2L WINDS REQUEST、6L INDEX。Operator依存の位置は設定が有効な訓練プロンプトだけに使用。

**SIMULATED**　FMC Communication TrainingでSynthetic／User Import／Publicの来歴を付け、ブラウザーのローカルJSONとして受信する。要求、受信、レビュー、受理、拒否、失敗を共通モジュールで管理。

| チャンネル | 操作・確定 |
|---|---|
| Flight Plan | origin、dest、flt、companyRoute、legsを検証。RTEのLOADでMOD、ERASEで巻き戻し、EXECでACT。 |
| Winds | waypoint、altitudeFt、directionDeg、speedKt、forecastUtc、validFromUtc、validUntilUtc。要求時・承認時の経路リビジョンを照合。受理済み風は垂直計画に保存。 |
| Supplemental | effectiveDate、dataSource、records。全レコードの検証後に受理。Downlinkはローカル記録。 |
| Performance／Takeoff／RTA／Weather | No.3／5のレビュー、RTAロード、明示的な訓練気象を使用。 |
| Flight Report／Perf Limits Report | 共通ローカル記録。 |

**UNVERIFIED**　実機のデータフォーマット、国際仕様の全操作、Operator固有の配線、状態通知の文言。実通信ネットワークへの接続は提供しない。
