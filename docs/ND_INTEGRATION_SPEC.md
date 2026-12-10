# ND-001 Navigation Display Integration

B737-800訓練用SimulatorのNDは、既存CDUと同じ仮想機体、センサー、デュアルFMC、Flight Plan、性能予測、ガイダンスを利用する。NDから経路や機体位置を直接書き換える操作は設けていない。アプリ起動時はMCDU。表示部を左へスワイプしてND、ND表示部を右へスワイプしてMCDUへ戻る。画面右下の切替ボタンはキーパッド外枠に置いた。

## データ経路

1. 既存の航法・性能・ガイダンスが同じシミュレーション時刻で共有Snapshotを生成する。
2. ソフトウェアCDSバスが選択側FMCの位置と有効性、要求レンジと受信レンジ、独立したVTKを評価する。Bus 08／09のMAP・PLANへのデータ供給という役割に対応する。
3. SVG Rendererは公開ナビデータ、ACT・MOD・初期経路、HOLD、Offset、FIX、垂直プロファイルを別レイヤーとして投影する。NDはPROGRESSのアクティブレグ用ETA／DTGを受け取り、独自の予測値を計算しない。

CDU／ND切替はDOMの表示を切り替える。CDUのページ・Scratchpad・メッセージ、MOD／EXEC保留、FMC、時計、選局、EFIS設定を保持する。NDの描画はrequestAnimationFrameでまとめ、非表示時は描画を停止する。縮尺を維持するSVGで各端末のピクセル密度に対応する。

## シミュレーション時刻

単一の既存シミュレーションループを両画面で使う。航法・燃料・予測・故障監視は画面切替に依存しない。燃料流量の既定は0 kg/hで、Performance Training Controlsから設定できる。時計の経過時間に比例し、ポーズと電源OFF時は消費しない。

Safariによりバックグラウンドのタイマーが間引かれた場合、同じページが復帰すると時計・機体位置・任意の訓練燃料消費を経過シミュレーション時間で反映する。WAYPOINT／HOLDは再開時の現在スナップショットで判定する。アプリ停止中に失われた連続経路やFIX通過は補間して確定しない。ページが再生成された場合は保存済みデータから起動し、アプリ終了中の燃料消費は加算しない。

## データ状態

| 状態 | 振る舞い |
|---|---|
| ANP > RNP | AmberのUNABLE REQD NAV PERF - RNP。地図を維持 |
| レンジ未応答 | MAP RANGE DISAGREE。取得済みレンジと要求値を分離。地図レイヤーを隠す |
| MAP Invalid／NCD | MAP Flag。地図レイヤーを隠し、表示の枠を維持 |
| VTK Invalid／NCD | VTK Flag。垂直偏差スケールだけを隠す |
| 故障解除 | 次の共有データ応答でレイヤーを回復 |

故障注入はIndependent Fault Injectionで操作できる。精度警報と地図／偏差の有効性は独立して評価する。実機の同時故障優先順位、遅延とラッチ、ARINC 429ビット配置はUNVERIFIED。

## PWA

4.7.0のService WorkerはCSSを含むND、EFIS、ルート、共通エンジン、データを事前キャッシュする。既存のLocal Storageキーを拡張し、EFIS設定を保存する。アプリ再起動時の画面はMCDU。公開航法データへのオンラインアクセスを要求しない。

[EFIS操作](EFIS_CONTROL_LOGIC.md) · [シンボル定義](ND_SYMBOL_DEFINITIONS.md) · [検証マトリクス](ND_VERIFICATION_MATRIX.md)
