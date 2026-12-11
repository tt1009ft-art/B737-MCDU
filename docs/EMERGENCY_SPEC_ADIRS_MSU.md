# MSU Emergency Hotfix (2026-12-11, 5.1.0 RC3)
- 原本 `assets/adirs/ADIRS_MSU_reference.svg` SHA-256: `95628fb4bf2af98ca47c10c06a130c2d16ceb60c0c72a40eb807fa17fe6d65fa`。添付Manifest及びSHA256SUMSに一致。Manifest自体も添付のハッシュと一致。
- 組込み版は `tools/build-msu-svg.py` で原本の図形をグループ化し、固定刻印、ランプ、グリップのIDを分離。元画像・座標・比率・グラデーションを維持する。原本変更なし。
- DOCUMENTED（提供仕様書の範囲）：独立Detent、NAV→ATT / ALIGN→OFFのPull、OFFまでのATT保持、AC/DC独立、両側GPS故障または単側故障＋Annunciator Push。
- SIMULATED：450msのPull、水平ドラッグ、キーボード、角度、点灯色・共通Clockの1秒周期、GPS receiver failureとMMRの対応、OFFからの復帰、警報ACK・押下の状態分離。UNVERIFIED：厳密な実機の光学特性、電源復旧時のATTラッチ、詳細警報ラッチ。
- SG4 PDF pp.304–305 D01-14/F01-14, pp.360–361 D01-42/F01-42, p.526 D10-01。原本SG4未直接照合。AOM未取得。
- H01–H02: 原本ハッシュ・組込み形状・刻印順を自動テスト。H03–H09: 独立操作、Pull、ATT保持、GPS、点滅・電源の状態テスト。H10–H12: ブラウザー回帰記録参照。実機端末試験は NOT TESTED。

原本と生成Runtimeの個々の図形（rect/circle/path/text/gradient）および順序を比較し一致。生成時にも原本ハッシュ確認と埋込の再生成照合を行う。実描画の確認画像: [MSU RC4](screenshots/msu-v5.1-rc4.png)。RC3の対象ロジック24件、Chromium既存ADIRS・ACMS・BITE・Swipe/PWA 5件はPASS。

| ID | 自動試験範囲・実施結果 |
|---|---|
| H01 | SHA-256照合・全図形比較・実描画確認 PASS |
| H02 | 左右の灯順と固定刻印、図形一致 PASS |
| H03 | 左右操作・相手側Mode不変 PASS |
| H04 | NAV→ATTの非Pull停止／Pull後許可 PASS |
| H05 | ALIGN→OFFの非Pull停止／Pull後許可 PASS |
| H06 | 通常Detentの独立操作 PASS |
| H07 | ATT→NAV/ALIGN、OFF解除と30秒Shutdown PASS |
| H08 | 灯状態・White/Amber・Clock Phase・GPS故障＋押下の論理 PASS |
| H09 | AC/DC、DC FAIL、ADR独立、IR fault 02 PASS |
| H10 | Chromium Touchによる4画面Swipe、Knob/Pull状態解除 PASS |
| H11 | Chromium iPhone幅/回転、Linux WebKit iPad/iPhone相当幅・44px領域 PASS; 実機 NOT TESTED |
| H12 | Chromium Offline reloadと既存ADIRS/ACMS/Printer/BITE/ND回帰 PASS（個別対象）、全体の実機PWA更新 NOT TESTED |
