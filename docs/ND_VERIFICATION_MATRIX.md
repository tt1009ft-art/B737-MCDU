# ND Verification Matrix

DOCUMENTEDは提供仕様に記述された範囲。SG3／SG4原本と対応するF図の照合はUNVERIFIED。

| 機能 | 参照 | 分類・実装 | 自動試験 |
|---|---|---|---|
| 画面切替とCDU状態保持 | ND-001 §2–3 | SIMULATED。300 ms、スワイプと切替ボタン | タッチ、回転、Scratchpad／MOD／EXEC／時刻 |
| MAP Expanded／CTR | D08-11–12、D08-15–18 | 5°刻み、レンジマークはDOCUMENTED。CTR描画はSIMULATED | モード、レンジ端、投影 |
| PLAN／STEP | D18-10、D18-37 | North Up、LEGS 6RはDOCUMENTED。巡回・MODレビューはSIMULATED | CTR、シーケンス分離 |
| 経路色／点／予測 | D08-13、D18-36 | ACT／Inactive／MOD、アクティブ識別はDOCUMENTED | RTE、ACTIVATE、EXEC、ERASE、シーケンス |
| FIX・HOLD・Offset・Profile | D18-24、D18-28–30、D18-36 | 既存のFMCデータを共有。Geometryと表示はSIMULATED | Overlay、Pending／ACT、範囲、実位置補正 |
| MAP／Range／VTK／RNP | D18-38 | 有効性と消去範囲はDOCUMENTED。応答周期と復帰はSIMULATED | 独立故障注入、解除、Source変更 |
| PWA・iPad | ND-001 §35–36 | SIMULATED。キャッシュ4.7.0と既存データ移行 | Service Worker、Chromium/WebKit |
| 実機記号・ARINC 429 | ATA 31-62／34-61／22 | UNVERIFIED。図面位置、APP／VOR、ADF、WXR/TERR/TFC、ラッチ・優先度 | 実機未試験 |

機種や実機条件の資料が不足する部分は訓練仕様で示す。物理iPad、実機Safariのホーム画面PWA、日本語OSジェスチャーと同時使用、実機での60 FPS維持はNOT TESTED。

## 実行結果

全90件通過。失敗・キャンセル・スキップは0件。ND-001の単体6件とブラウザー5件を含む。ChromiumとLinux WebKitでそれぞれiPad縦・横および2種類のSplit View幅の67登録ページ・109表示を検証した。HOTFIX-001の14行表示とLSK位置は押下中も1 CSS px以内。UI-002、Scratchpad、CDS BITE、既存Fault、Ver.3.0データ移行を回帰確認した。

Chromiumはオフライン再起動と旧／新キャッシュの分離、WebKitは配信元遮断後のCDUデータ、ND描画、事前キャッシュしたCSSの読み込みを検証した。PWAキャッシュ版は4.7.0。

ローカルHTTPサーバーを起動し、Playwright用Chromium／WebKitを用意して、MCDU_TEST_WEBKIT=1 CHROMIUM_PATH=/usr/bin/chromium node --test --test-concurrency=2 tests/*.test.cjs を実行する。
