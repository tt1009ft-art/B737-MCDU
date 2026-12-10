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

## ND-002／EFIS-001／NAV-001

| 機能 | 参照 | 分類と実装 | 検証 |
|---|---|---|---|
| 4筐体／操作分離／データ移行 | No.8 §2、§46–47 | SIMULATED。縦配置、スワイプ除外、旧輝度設定を移行 | ブラウザーの配置、タッチドラッグ、画面切替、輝度 |
| EFISの操作 | D06-42／43 | DOCUMENTEDは提供文の状態変化。SIMULATEDは入力範囲・寸法・外観 | MINS／RST、BARO／STD、FPV、MTRS、左右Selector、CTR／TFC、8レンジ、7 Map Switch |
| NDの基本記号 | D08-11～20 | DOCUMENTEDは提供文の数字・閾値。SIMULATEDは投影・記号幾何 | TRK枠、5°刻み、経路、GS／TAS、風、各レンジ |
| APP・VORとPOS | D08-02～10、D08-20 | SIMULATED。実データに基づく偏差・方位、POS重なり処理 | 7形式、ILS／VOR TEST、GPS位置誤差、PLAN抑止 |
| WPT／STA／ARPT／DATA | D08-13、D08-19／20 | DOCUMENTEDは提供文のWPTとSTAのレンジ・分類。SIMULATEDは間引きと未収録データ処理 | 局分類、レンジ、ACT高度制限、ND-001経路 |
| 垂直偏差・VTK | D08-14、D18-38 | DOCUMENTEDは提供文の偏差範囲。SIMULATEDは地上抑止、NCDと故障の分離 | 地上VTK抑止、NCD／Invalid、故障復帰 |
| NAV TFR・受信 | D05-09、D06-06 | DOCUMENTEDは提供文のTFR。SIMULATEDはチャネル選局、DME、サービス範囲、M/P/A | 周波数境界、同周波数局、別系統、NAV STATUS |
| BITE／28V DC／Master Dim | D05-09、D06-06 | DOCUMENTEDは提供文の故障表示、電源なし、ILSシーケンス、Master Test周期。SIMULATEDはVOR時間とDME試験 | 単体の時間境界、ブラウザーのILS／VOR起動、Fault、復元 |
| F図／PFD／気象・交通・地形 | F06-42／43、F08-02～20、D04-11 | UNVERIFIEDはF図との外観照合・全符号。PFDと実データ出力モデルは未実装 | 原本照合・PFD表示・実信号はNOT TESTED |
| iPhone／iPad／PWA | No.8 §47、§49 | SIMULATED。画面回転、狭幅、キャッシュ4.8.0 | ChromiumとLinux WebKit。物理端末とホーム画面からの起動はNOT TESTED |

[ND-002](ND-002.md) · [EFIS-001](EFIS-001.md) · [NAV-001](NAV-001.md)

PWA更新では配信元を遮断する前に、旧画面のHTMLとJavaScriptが同じ版に保たれ、新しいService Workerに切り替わってから4.8.0の両資産が揃うことを確認する。Chromiumは新バージョンのオフライン起動と既存ルートの復元、Linux WebKitは同梱無線データの読み込みとNAV周波数転送を検証する。

最終結果は100件通過。並列実行で時間切れだったWebKitの2件と、配信元遮断で再検証したChromiumのPWA更新を含む。WebKitの整列試験はiPad縦・横・Split View 2幅で67登録ページと109画面表示を確認した。

## Ver.4.0.2（HOTFIX-002～007）

FMC source、DME受信機故障・Manual Tune、GPS integrity、ANP/RNPの変更は [Emergency System Verification](EMERGENCY_SYSTEM_VERIFICATION.md) を参照。NDは個別ソースの位置・予測・ANPを使用する。SG原図と実機Interfaceの割当はUNVERIFIED。
