# B737-MCDU Ver.5.1.1 — Stability Hotfix
2026-12-11 JST / Review Candidate / develop-v5

## 1. 対象
- 公開URL: https://tt1009ft-art.github.io/B737-MCDU/
- Base: develop-v5 / dee588c00e0d1d9d46a42c6b3d291d5890224a52 (Ver.5.1.0 RC5)
- 公開URLから取得した index.html、app.js、sw.js、manifest.json、ui/training-launcher.js は当該BaseとSHA-256が一致。
- Application Version / Manifest / Cache: 5.1.1。Bundled ATIS Dataset Version は変更しない。
- 本パッチはローカル作成物。Repository 更新、Commit、Push、公開反映は実施していない。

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
アプリ自身の出力制御。全OS・全ブラウザーでのコピー／画面撮影の禁止を意味しない。印刷プレビューの実ブラウザー検証は未実施。

## 3. SG4照合（今回の範囲）
| Reference | 確認内容 | 判定 |
|---|---|---|
| B737 SG4 / CDU INTERFACE / 737-800 / ATA 34-61 / 0703 / D17-11（PDF実ページ716） | NORMAL・BOTH ON LのCDU Digital OutputはFMC 1、BOTH ON RはFMC 2 | DOCUMENTED: 原本記述を確認。現行 `systems/hardware.js` のCDU source mappingと一致。既存修正を維持 |
| B737 SG4 / NAVIGATION SUB-FUNCTION / 737-800 / ATA 34-61 / 0803 / D17-24（PDF実ページ743） | ADIRUを基礎とするNavigation Sub-Functionと他Sensorの補正、ANPの説明 | DOCUMENTED: 資料の概念。実装の全数値・判定・遅延との一致はUNVERIFIED。今回演算を変更しない |

STB-001～004はWebアプリ固有の不具合であり、SGに規定された航空機機能ではない。実機のOFP、配線、性能、診断条件等を認定するものではない。SGの原本・図面・社内教材をパッチに同梱しない。

## 4. Verification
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
