# ACMS-001 / FDAU

No.10の提供文を根拠に、FDAU/ACMS独立状態、共通センサーのParameter Registry、1秒ISFC、フライトレグ、記録バッファ、Report Memory、QAR manual/auto、Option、状態ページ、ローカルLoader/ACARS/Printer出力を統合した。表示は既存CDUの14行Rendererを利用する。

- Engine StartはTrainingのFuel Valve Openイベントで開始し、60秒間のサンプルを保存する。1 leg・左右別3件を上限とする。
- Exceedanceはユーザーが設定したSIMULATEDのルールでのみ発生する。PEAKと継続時間を保持し、Replayは前後60秒の範囲（端点を含む121サンプル）。途切れた記録はPARTIAL。最大6ブロック。
- Engine Dataは連続4サンプルの平均を使用する。連続4秒がない場合、値を生成しない。Remote EVENTはACMSと模擬DFDRのマークを保存。
- Maintenance Reportと印刷物は生成時のスナップショット。Triggerの閾値はTraining専用。実機限界・整備判定には使用不可。
- Engine Trend、Takeoff RMR、Stable、Reverse RMR、Oil、APU、Other RMR等の個別実機Trigger・完全なReport Formatは未実装／UNVERIFIED。Report Listの空欄はNO REPORT GENERATED。DITS/QARは限られた訓練用アドレスのみ。Raw ARINC word、実機アクセス、Software Loading、FDMの未確認機能はUNVERIFIED。

参照：提供仕様 SG3 31-35 D05-01～13 / ACMS資料p.5～158。原本未閲覧のため分類はSIMULATED/UNVERIFIED。
