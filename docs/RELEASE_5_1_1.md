# B737-MCDU Ver.5.1.1 — Stability Hotfix
2026-12-11 JST / Review Candidate / develop-v5

## 1. 対象
- 公開URL: https://tt1009ft-art.github.io/B737-MCDU/
- Base: develop-v5 / dee588c00e0d1d9d46a42c6b3d291d5890224a52 (Ver.5.1.0 RC5)
- 公開URLから取得した index.html、app.js、sw.js、manifest.json、ui/training-launcher.js は当該BaseとSHA-256が一致。
- Application Version / Manifest / Cache: 5.1.1。Bundled ATIS Dataset Version は変更しない。
- 同梱パッチ作成時はRepository更新・公開未実施。適用時の検証・公開記録は本書末尾を参照。

## 2. Findings / Corrective actions
今回の「重要度」は訓練アプリのデータ保護・可用性・表示整合性の優先度。実機の故障分類ではない。

| ID | 重要度 | 原因（静的解析） | 修正内容 |
|---|---|---|---|
| STB-001 | High | Launcherがscript.onloadと14行・左LSKのみを確認。後段の初期化失敗が区別できない | 最終初期化フラグと14行・左右各6 LSKを全て確認。未成立の場合は失敗表示と既存の再試行経路を維持 |
| STB-002 | High | serviceWorker.readyだけでOffline Readyとなる。旧版Workerが制御する場合やCache資産が不足する場合に実態と表示が異なる。Launcher/Appが二重登録 | Launcherへ登録を一本化。制御中のWorkerのApplication Versionおよび全Precache資産を照合。準備中・更新待ち・別版・未確認状態を区別。既存の同時開放ページを保持し、強制Activationなし |
| STB-003 | High | 不正な保存JSONのparse例外が握り潰され、初期値の通常保存で元データを上書きする可能性。型不整合で起動不能、保存失敗も無表示 | 開けないJSON・検出可能なTop-level型不整合・不正Clockの元Recordを保持。通常保存を停止し、Simulatorヘッダー下に警告。既存の明示RESETでのみ置換可能。保存失敗を表示、成功時に解除 |
| STB-004 | Medium/High | Printerの現在紙面とTXT／PDF／REPRINTの選択規則が別。PDFには既存の出力許諾判定が適用されない | 表示対象を共通化し、完成済み・既存の許諾条件を満たすReportだけ出力。CUT後はHistoryで選択し直す。出力不可はボタンを無効化し、Browser印刷前にも確認 |

### STB-003 の制限
保存データの全Schemaの修復・復元を保証する機能ではない。不正なJSON、Top-level Recordの型、Clockを検査する。既存の各モジュールのMigrationを維持し、個別の深いSchema不整合は別途検証する。RESETは訓練用の明示的な初期化である。自動削除、IndexedDB初期化、Private ATISの外部送信は行わない。

### STB-004 の制限
アプリ自身の出力制御。全OS・全ブラウザーでのコピー／画面撮影の禁止を意味しない。添付作成時は印刷プレビューの実ブラウザー検証未実施。適用後の確認範囲は末尾を参照。

## 3. SG4照合（提供パッチノートの記載）
提供者の照合結果を引用したもので、今回の適用・回帰作業ではSG4原本を直接再照合していない。
| Reference | 確認内容 | 判定 |
|---|---|---|
| B737 SG4 / CDU INTERFACE / 737-800 / ATA 34-61 / 0703 / D17-11（PDF実ページ716） | NORMAL・BOTH ON LのCDU Digital OutputはFMC 1、BOTH ON RはFMC 2 | DOCUMENTED: 原本記述を確認。現行 `systems/hardware.js` のCDU source mappingと一致。既存修正を維持 |
| B737 SG4 / NAVIGATION SUB-FUNCTION / 737-800 / ATA 34-61 / 0803 / D17-24（PDF実ページ743） | ADIRUを基礎とするNavigation Sub-Functionと他Sensorの補正、ANPの説明 | DOCUMENTED: 資料の概念。実装の全数値・判定・遅延との一致はUNVERIFIED。今回演算を変更しない |

STB-001～004はWebアプリ固有の不具合であり、SGに規定された航空機機能ではない。実機のOFP、配線、性能、診断条件等を認定するものではない。SGの原本・図面・社内教材をパッチに同梱しない。

## 4. Verification（添付パッチ作成時点の記録）
| 試験 | 結果 |
|---|---|
| Base非Browser回帰 | 138 PASS / 0 FAIL / 0 SKIP |
| Patch後非Browser回帰 | 146 PASS / 0 FAIL / 0 SKIP |
| 追加・変更Hotfix試験（Launcher/Cache/Storage/Printer） | 16 PASS（上記146件に含む） |
| JS Syntax / git diff --check / 静的資産確認 | PASS |
| Chromium Browser回帰 | NOT EXECUTED: 起動前にChromium実行本体欠落、Playwright取得HTTP 403 |
| 新規 Browser受入（3件） | 未実行、テストを同梱 |
| iPad/iPhone 実機 Safari／ホーム画面PWA | NOT TESTED |

非Browser回帰はbrowser系、training-launcher.test.cjs、hotfix-alignment.test.cjs、ui-002.test.cjsを除いたテスト。既存のNavigation/Performance/ADIRS/ACARS/ACMS/故障テストを含む。

## 5. Acceptance gate / Unverified
- 実機iPadと実ブラウザーで初回・再訪・Slow Network・Offline・更新待ちを受入確認。
- 既存保存Record／Private ATIS／Printer履歴の維持を確認。ユーザーの元データを無断初期化しない。
- CDU 14行・左右12 LSK、既存の外観、MSU原本SVG、航法DB、各System演算は変更しない。
- 航空機の実運航、航法・飛行計画、離陸性能計算、整備判定に使用不可。訓練専用Review Candidate。

## 6. Repository適用時の独立検証（2026-12-11 JST）

- BaseのローカルHEAD・remote develop-v5は `dee588c00e0d1d9d46a42c6b3d291d5890224a52`。作業ツリーclean、`git apply --check` PASS。
- 添付SHA256SUMSの5点を一致確認。パッチSHA256は `ec945dc6305720a6a92a03b8853a507606b6a5abbadf4de32bc716c1eb4b4726`。
- 変更18ファイルをMANIFESTの全SHA256と照合し、完全一致した原パッチをcommit `c19c755` に保存した。後続の追加試験・検証記録は別commitで管理する。
- Node v24.22.3、非Browser回帰146件PASS / 0 FAIL / 0 SKIP。
- 航法データ、MSU原本SVG、実機関連の演算/Logicは原パッチの範囲外。ユーザーの元保存データを消去していない。試験は独立した使い捨てBrowser contextで実行した。

### 適用後に発見・修正した項目

- STB-003: 提供パッチの新規Browser試験で、破損Recordを上書きしないことは確認できたが、明示RESET時に既存ISDUの初期値が欠落し、描画・Tickが停止した。共通初期状態にISDUを含め、Reset時はControl初期化後に保存保護を解除。破損保持→明示RESET→ADIRSの13枠表示まで再試験PASS（Page Errorなし）。
- STB-004: 追加Chromium試験で、出力紙面とPaper Installed checkboxのHTML ID重複を発見。checkboxのIDを分離し、Print CSSを明示的に許可された紙面だけに限定。合成の非公開Summary fixtureに必要なTraining/Public Release属性を設定して、許諾あり・なし、History選択、CUT、Print mediaの可視性を確認した。OSの実印刷ダイアログ・物理Printerは対象外。
- STB-002: 独立した使い捨てBrowser Contextで実Service Workerの一資産を欠落させ、次の状態照合でOFFLINE READYにならないことを確認した。ユーザーのCacheやLocalStorageは操作していない。

### 最終回帰記録

| 区分 | 結果 |
|---|---|
| Nodeモデル・Registry・保存・Printer・Cache単体/統合 | 146 PASS / 0 FAIL |
| Launcher / Storage / Cache / ATIS / 既存CDUブラウザー | 20件（初回RESET 1件失敗、上記修正後に新規3件を再実行PASS） |
| ACARS / ADIRS / ND / NAV / Performance / Printer / UI-002 | 36 PASS / 0 FAIL |
| 新規Printer Print media・実Worker資産欠落 | 2 PASS / 0 FAIL |
| HOTFIX-001 Chromium全ページ、実Touch | 2 PASS / 0 FAIL（4 viewport × 137登録Page / 200表示） |
| HOTFIX-001 WebKit全ページ | 1 PASS / 0 FAIL（4 viewport × 137登録Page / 200表示、162秒） |
| **計（重複再試験を除く）** | **207件最終PASS：146非Browser + 61 Browser** |

公開前のRC5のindex.html、app.js、sw.js、manifest.json、ui/training-launcher.jsを再取得してBase Commitの内容と一致することを別途確認した。追加修正は `1ce78ba` に分けて管理。原パッチと修正後の試験を区別し、未実施の実機試験をPASSとしない。207件は原パッチおよび追加修正後の試験の重複を除いた合計であり、最終Commitの一括再実行ではない。最初の追加Printer試験はfixture属性不足で既存許諾判定により除外され、正しい合成fixtureで再実行。ID重複修正後にPrinter/実Workerの2件がPASS。

残る受入: iPad/iPhone実機Safari、Home Screen PWA、実機での印刷ダイアログ、SG4/AOM原本直接照合。学習専用Review Candidateとして利用する。
