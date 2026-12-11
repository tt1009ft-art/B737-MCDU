# 仕様書 No.11 — Training Launcher・表紙・目次・App Icon

| 項目 | 内容 |
|---|---|
| 対象 | B737-800 Training Simulator |
| 実装版 | 5.1.0-rc2 |
| 開発ブランチ | develop-v5 |
| 作成日 | 2026-12-11 JST |
| 位置付け | 既存MCDU Simulatorの前に、表紙とTraining Menuを追加するUI更新 |
| 本仕様の検証状態 | Review Candidate。RC2でLauncherのDOM Harness 7件とService Worker単体1件、計8件PASS。RC1時の非Browser回帰122件PASSは過去の検証記録として保持。Browser回帰・実機Safariは未確認 |
| 関連仕様 | No.10 / No.10-1の既存MCDU・ACARS・ACMS・ADIRS・Printerを引き継ぐ。MSU緊急修正・ISDU追加仕様は別途管理する |

## 1. 目的と根拠

アプリを開いた際に表紙を表示し、タップでTraining Menuへ進む。Training Menuで学習項目を選択する構成へ変更する。既に実装されているMCDUを利用可能な入口とし、その他の項目は専用アイコンと「今後実装」の表示までを提供する。

添付PDFは構成イメージとして参照し、手書き文字や配置をそのまま画像化しない。操作対象はHTMLのButtonとして実装し、iPad / iPhoneの画面幅に合わせてレイアウトを変更する。

### 参照資料

| 資料 | 参考ページ | 本仕様で採用した内容 |
|---|---|---|
| MCDU Simulator 表紙　イメージ(1).pdf | PDF p.1 | Boeing 737-800、Training Simulator for iPad、機体ビジュアル、Designed by T.F。再添付版で内容は従来資料と同じ |
| MCDU Simulator 目次(1).pdf | PDF p.1 | Training Menuと7つの学習項目。再添付版で内容は従来資料と同じ |
| ユーザーの大型アップデート指示 | 2026-12-11の会話 | 表紙をタップして次へ、項目選択、MCDU以外は今後実装、図面の追加、App Iconの変更 |

分類は次の意味で使用する。

- **DOCUMENTED**：ユーザーの指示および上記PDFで確認できる構成要件。
- **SIMULATED**：本アプリ独自の画面遷移、装飾、概略図、学習メニューの実装。
- **UNVERIFIED**：実機寸法との一致、生成画像の細部、正式な整備図面としての正確性。本仕様ではそれらの一致を主張しない。

## 2. 対象範囲

本更新が変更するのは、表紙、Training Menu、既存Simulatorへの入口、戻る操作、概略図Dialog、App Icon、PWAの表示名・配色・資産キャッシュである。

MCDUの14行表示、LSK、キー配置、表示文字色、Scratchpad、FMC / ACARS / ACMSのページ作動は既存実装を使用する。技術資料内の説明用の色をMCDUの実機表示色として採用しない。

MSU / ISDUのHardware Runtime、ADIRU状態遷移、電源ロジック、ISDU表示条件を本仕様のUI追加と混同しない。ユーザーから追加されたMSU緊急修正およびISDU仕様は別仕様で扱い、本書をその修正完了の根拠としない。

## 3. 画面構成と遷移

```mermaid
flowchart TD
    A["アプリを新規起動"] --> B["表紙"]
    B -->|"タップ"| C["Training Menu"]
    C -->|"MCDU"| D["既存Simulator"]
    D -->|"Training Menu"| C
    C -->|"表紙へ戻る"| B
    C -->|"今後実装の項目"| E["実装予定の案内"]
    E --> C
    C -->|"機体の概略図"| F["概略図Dialog"]
    F -->|"閉じる"| C
```

### 3.1 初回表示

完全なページロード時は必ず表紙を表示する。バックグラウンドから既存ページへ復帰した場合は、開いていた画面とセッションを維持する。

表紙 / Training Menu / Simulatorの3つのDOMを同一ページ内で保持し、表示中の画面以外を `hidden`、`inert`、`aria-hidden` により非表示・操作対象外にする。画面ごとのScroll位置を記憶する。

LauncherのScriptは、これらのDOMの後、既存の97本の依存Scriptの前に置く。表紙や目次の操作Handlerを先に登録し、依存Scriptすべての取得が終わるまで開始Buttonが反応しない状態を解消する。依存Scriptの相互順序は変更しない。

### 3.2 表紙から目次

「タップしてはじめる」Button、および表紙のButtonやLink以外の部分をタップするとTraining Menuを表示する。文字列を選択している場合の背景Clickは遷移させない。

Keyboard使用時は明示的な開始Buttonを操作できる。Training Menu表示後は見出しへFocusを移す。

### 3.3 MCDU起動

MCDUカードの初回選択でSimulator領域へ移り、「必要なデータを準備しています…」を表示する。既存の依存Scriptを順番通り読み込み終え、`DOMContentLoaded` が発生するまで `app.js` は追加しない。表紙・目次を見るだけではSimulator本体を初期化しない。依存Scriptの取得失敗を検知した場合は、`app.js` を実行せず起動失敗として扱う。

依存Scriptを待つ間に目次や表紙へ戻った場合、次に利用者がMCDUへ戻るまで本体の読込開始を保留する。依存Script完了だけを理由に画面を切り替えない。

Simulator領域が選択された状態で `app.js` を一度だけ追加し、「MCDUを読み込んでいます…」へ更新する。準備中は内部の操作領域を `inert` と `visibility:hidden` にし、寸法を保ったまま未初期化の操作を防ぐ。上部のTraining Menu Buttonは引き続き使用できる。MCDUカードは `aria-busy="true"` とし、再選択やHistory移動は同じ起動Promiseを共有する。目次から再び準備中画面へ入れるよう、カードをNative Disabledにしない。

Script読込後、MCDU表示領域の14行と左LSKの6 Buttonを確認した場合に起動完了とする。この確認は最低限の起動Guardであり、全Avionics機能の回帰試験を代替しない。

初期化済みの場合は同じDOMと状態を再使用する。Training Menuへ戻っても `app.js` を再実行しない。MCDUカードの表示は「トレーニングを再開」になる。

`app.js` の取得開始後に利用者が目次へ戻った場合、取得済みScriptの実行を取り消したり、既存Runtimeを作り直したりしない。初期化完了時も現在画面とFocusを変更しない。NDの現行 `mount()` は固定SVG座標を使い、初期サイズを測定して固定する実装ではないことを静的確認した。ただし、非表示中に本体初期化が終わる経路を含めたNDの描画・操作・再表示はBrowser受入項目として残す。DOM Harnessの合格をNDの画面確認と扱わない。

### 3.4 起動失敗

依存Scriptや本体Scriptを取得できない場合、または最低限の起動条件を満たさない場合は、現在の画面を保って失敗を案内する。Simulator領域には「再読み込みして再試行」Buttonを表示し、目次のMCDUカードも同じ再試行操作へ変更する。

利用者が明示的に再試行を選択した時点でページを再読込する。部分的に初期化された状態へ二重に起動処理を重ねない。失敗後のBack / ForwardでSimulatorへ戻るだけでは、再読込や起動処理を自動実行しない。

### 3.5 戻る操作と履歴

Simulator上部に `Training Menu` Buttonを追加する。これはMCDUのMENUキーと別のアプリ外枠操作である。

Training MenuのブランドButtonは表紙へ戻る。Browser Historyの `pushState` / `replaceState` / `popstate` を使用し、戻る・進む操作に対応する。外部URLやHashを変更するRouterは追加しない。

初回読込中も `popstate` に対応する表示を必ず更新する。起動Promiseが既に存在していても、画面切替を省略しない。Backで目次へ戻り、ForwardでSimulatorへ進んだ場合は準備中の同じ起動を表示する。Back後に読込が完了しても、目次から強制的にSimulatorへ移動しない。

### 3.6 セッション継続

Training Menuへ戻る操作でFMC状態、Scratchpad、ADIRS状態、Printer Queue、読み込んだATIS、仮想機体位置をResetしない。

Simulatorを一度起動した後は、非表示にした場合も既存のTimerが従来通り動作する。目次へ戻る操作はSimulation Pauseではない。Pause / Reset等の既存訓練操作は、従来の操作系で管理する。

## 4. Training Menu

### 4.1 7項目

| 順番 | 表示名 | 識別表示 | 今回の動作 | アイコン |
|---|---|---|---|---|
| 01 | Hydraulic Power | ATA 29 | 今後実装の案内のみ | Reservoir / Pump / Flowを連想する線画 |
| 02 | Electric Power | ATA 24 | 今後実装の案内のみ | Generator / Busを連想する線画 |
| 03 | Pneumatic Power | ATA 36 | 今後実装の案内のみ | Duct / Valveを連想する線画 |
| 04 | MCDU | AVIONICS | 既存Simulatorを起動・再表示 | MCDU筐体の概念イラスト |
| 05 | Exterior | AIRFRAME | 今後実装の案内のみ | 機体外形の線画 |
| 06 | Interior | CABIN | 今後実装の案内のみ | Seat / Cabinの線画 |
| 07 | Flight Control | ATA 27 | 今後実装の案内のみ | 翼・操縦面を連想する線画 |

項目名および番号は添付目次の並びを基にしている。視覚上は利用可能なMCDUを大きなカードとして強調し、残る6項目を均等なGridに配置する。番号04を保ち、元の分類を追跡できるようにする。

識別用のATA番号は項目の分類表示であり、現時点で当該Systemの学習機能を実装済みとする表示ではない。Exterior / Interiorは単一のATA章へ固定せずAIRFRAME / CABINと表記する。

### 4.2 未実装項目

6つのCardには「今後実装」と `aria-disabled="true"` を設定する。項目の説明・Simulation・詳細ページは開かない。タップすると「[項目名] は今後実装予定です。」と一時案内する。

案内は `role="status"` と `aria-live="polite"` を使用し、約4.2秒後に閉じる。連続選択した場合は最後の項目の案内へ更新する。ブラウザーのBlocking Alertは使用しない。

### 4.3 既存パネルへの案内

Training Menu下部に、既存のパネル構成を左から次の順で図示する。

| 左 → 右 | パネル |
|---|---|
| 1 | DU |
| 2 | MCDU |
| 3 | ADIRS（MSU / ISDU） |
| 4 | Virtual Printer |

これは右から `Virtual Printer → ADIRS → MCDU → DU` とする既存の指定に一致する。案内図はパネル間の位置関係を示す。実際の切替は既存のScreen Navigatorを使用する。

## 5. デザイン仕様

### 5.1 表紙

- 表示名：`Boeing 737–800 Training Simulator`。
- 著者表示：`Designed by T.F`。
- 濃紺を基調に、白銀の機体、シアンの細い線、薄いGridを重ねる。
- 機体画像と平面線図を組み合わせ、機体全体と技術学習の両方を連想できる表紙とする。
- 文字はHTMLとして描画する。機種名や開始Buttonを背景画像へ焼き込まない。
- 版表示は `EDITION 5.1 / RC2` とする。

### 5.2 目次

明るい背景と濃い文字を使用し、MCDUカードのみ濃紺の面で強調する。未実装Cardは識別しやすい線画と英語項目名、日本語補助名を表示する。

画面幅に応じて、MCDUを左に置く配置から上段に置く配置へ変更する。6項目Gridは広い画面で3列、狭いPhone画面で2列とする。CSSの主要な幅分岐は1050px / 760px / 440pxであり、横向きで高さが低い画面にも調整を設ける。

Safe Areaを考慮し、OSの上部・下部領域と操作対象が重ならないようにする。既存MCDU画面の縮尺・文字列・LSKの対応を本LauncherのCard Stylingで変更しない。

### 5.3 操作性

Buttonの最小高さを44pxとし、Keyboard Focusを明示する。装飾SVGは原則として読み上げ対象外とし、操作Buttonに名称を与える。

`prefers-reduced-motion` を設定した利用者には、新規UIのTransition / Animationを無効化する。表紙からの移動に自動再生動画・音声・強制待機時間は使用しない。

## 6. 概略図

Training Menu右上の「機体の概略図」から、Native `dialog` をModal表示する。閉じるButton、Dialog外側のClick、およびブラウザーのNative Dialog操作に対応する。

図は機体の平面概略図とし、次を明示する。

- `PLAN VIEW / 機体平面概略図`
- `SCHEMATIC / NOT TO SCALE`
- 機体の全体像を把握するためのイラストであり、整備作業用の図面・寸法図ではないこと。

機体概略図とSystem Iconは新規SVGで作成する。実機の寸法値、配管経路、配線番号、Component Locationの確認済み情報として扱わない。今後、Systemの学習内容を実装する際は、承認された参照資料と参考ページを紐付けた図を別途追加する。

表紙の機体画像とApp Iconは画像生成による装飾素材である。学習用の正確な技術図と混同しない。生成プロンプトは `docs/design/` に記録する。

## 7. App Icon・PWA

### 7.1 アイコン資産

| 資産 | サイズ | 用途 |
|---|---|---|
| `assets/app/icon-master-1024.png` | 1024 × 1024 | 原寸管理用 |
| `assets/app/icon-180.png` | 180 × 180 | Apple Touch Icon |
| `icon-192.png` | 192 × 192 | Manifest `purpose:any` / Favicon |
| `icon-512.png` | 512 × 512 | Manifest `purpose:any` |
| `assets/app/icon-maskable-512.png` | 512 × 512 | Manifest `purpose:maskable` |

通常版は濃紺・白銀の機体・シアンのArc・大きな「737」で統一する。Maskable版は別素材として余白を確保する。角丸は素材へ焼き込まず、OSのMaskに委ねる。

### 7.2 Manifest

`manifest.json` の設定は次の通り。

- `name`：`B737-800 Training Simulator`
- `short_name`：`737 Training`
- `version`：`5.1.0-rc2`
- `id` / `scope`：`./`
- `start_url`：`./index.html`
- `display`：`standalone`
- `lang`：`ja`
- `background_color` / `theme_color`：`#081b2a`

HTMLのApple用Titleは `737 Training` とする。画面遷移に伴いTheme Colorを表紙・目次・Simulatorの背景色へ変更する。

### 7.3 Offline

MCDU初回起動を待たず、表紙表示時からService Workerの登録を行う。新しいCSS / JS / 機体画像 / SVG / Iconを `sw.js` の資産一覧へ追加し、Application Cacheの版を `5.1.0-rc2` に更新する。

Service WorkerがReadyになった場合に目次Headerへ `OFFLINE READY` を表示する。これはService WorkerのReady状態に対応する表示であり、資料や機体仕様の検証完了表示ではない。

更新時は現行Workerが開いているページの処理を終えるまで新WorkerのActivateを待つ設計を維持する。ATISのDataset Cacheは独立した既存管理を維持する。LauncherはATISの本文、版、許諾状態、Private Importを変更しない。

`file:` URLではService Workerを登録しない。PWA / Offline確認はHTTPSまたはLocalhostのHTTP Serverで行う。

## 8. 実装ファイル

| ファイル | 役割 |
|---|---|
| `index.html` | 表紙・目次・概略図Dialog・Simulatorの外枠とPWA Meta |
| `ui/training-launcher.css` | 新規画面の配色・Responsive Layout・Focus・Safe Area |
| `ui/training-launcher.js` | 画面切替・履歴・MCDU初回起動・今後実装案内・SW登録 |
| `manifest.json` | アプリ名称・版・新Icon |
| `sw.js` | 新規資産とCache版 |
| `assets/training/cover-aircraft.png` | 表紙用の生成装飾画像 |
| `assets/training/aircraft-plan.svg` | 新規作成した機体平面概略図 |
| `assets/training/icons/` | 7項目の線画Icon |
| `assets/app/`、RootのIcon PNG | OS向けIconの書出し |
| `docs/design/` | 画像生成プロンプト |
| `tests/training-launcher-state.test.cjs` | Browserを使わず、実Launcherの非同期起動・履歴・失敗回復を検証するDOM Harness |
| 本書 | UI要件、実装内容、検証条件 |

`B737TrainingLauncher` は `startMcdu()`、`showMenu()`、`view`、`ready` を提供する。画面変更時に `training:viewchange`、Simulator初期化完了時に `training:ready` のCustom Eventを送出する。これらはアプリ内のUI連携点であり、実機Busを表すものではない。

## 9. 受入条件

以下は受入条件であり、実行済みの合格一覧ではない。RC2で追加したDOM Harness 7件とService Worker単体1件、計8件はPASSした。RC1時の非Browser回帰16ファイル・122件PASSは過去の記録として維持し、RC2で全件を再実行したとは扱わない。Browserによる画面操作、Touch、Offline Cold Launchは未実施で、iPad / iPhone実機Safariも未確認である。

| ID | 確認内容 | 期待結果 |
|---|---|---|
| LAUNCH-01 | 新規ページ起動 | 表紙が最初に表示される |
| LAUNCH-02 | 表紙の開始Button・背景タップ | Training Menuへ進む |
| LAUNCH-03 | 未実装6項目 | 実装予定案内のみ。学習画面を開かない |
| LAUNCH-04 | 初回MCDU選択 | `app.js` が一度だけ実行される |
| LAUNCH-05 | 目次へ戻りMCDUを再選択 | 同じSimulator DOM / 状態が継続する |
| LAUNCH-06 | 初回読込中を含むBrowser Back / Forward | 履歴と表示が一致し、同じ起動を共有。目次へ戻った後に強制再遷移しない |
| LAUNCH-07 | 概略図Dialog | 開閉でき、概略図とNOT TO SCALEが読める |
| LAUNCH-08 | iPad縦横・iPhone縦横 | 内容が欠けず、操作対象へ到達できる |
| LAUNCH-09 | 初回オンラインの表紙表示後Offline再起動 | キャッシュ完了後、表紙・目次・MCDUを利用できる |
| LAUNCH-10 | Icon / Manifest | ファイル寸法・パス・Purposeが一致する |
| LAUNCH-11 | 低速回線で依存Script読込前に開始操作 | 表紙から目次へ進める。MCDU選択後は準備中を表示し、依存Script完了まで本体を実行しない |
| LAUNCH-12 | 準備中に目次へ戻る | 依存Script完了だけでは本体の読込を始めず、MCDUへ戻った時点で一度だけ開始する |
| LAUNCH-13 | 本体取得中に離れて再訪し、DUへ切替 | NDの寸法・SVG描画・操作が正常。非表示中の初期化完了を含めBrowserで確認する |
| REG-01 | MCDU表示 | 14行、左右6 LSK、Scratchpad、既存文字色を保持 |
| REG-02 | 既存入力・CDS BITE・Fault Injection | Launcher追加による操作回帰がない |
| REG-03 | DU / ADIRS / Printer切替 | 既存Screen Navigatorを利用できる |
| REG-04 | ATIS Private Import / Review | 既存のDataと表示機能を保持する |
| REG-05 | 読込失敗 | 現在画面を保ち、Simulatorと目次から明示的なページ再読込を選べる。履歴移動だけでは再試行しない |

Browserの自動試験とiPad / iPhone実機の確認は区別して記録する。ViewportをiPad相当にした試験を、実機Safariの確認済みと表現しない。

## 10. 配布と将来拡張

変更は `develop-v5` で管理する。本書は `main` へのMergeや公開版の切替を承認した記録ではない。

供給されたPDF、Manualの生画像、図面のScanを本更新の公開資産へ追加しない。公開資産は新規のUIコード、SVG、生成装飾、Icon、実装仕様書とする。

将来、新しいSystemを実装する際は、対象Cardの状態を明示的に利用可能へ変更し、専用の画面入口、共有状態との接続、参考資料・ページ、検証条件を追加する。現在の「今後実装」Cardから未完成のHardware Logicへ遷移させない。


## 検証記録（2026-12-11 JST）

### RC2で実行した確認

`node --test tests/training-launcher-state.test.cjs tests/service-worker.test.cjs`：8件PASS、失敗0、Skip0。

- DOM Harness 7件：実LauncherをNode VMで動かし、Script順序、依存読込前の表紙・目次操作、本体開始待ち、非表示中の開始保留、読込中のBack / Forward、一回だけの起動、完了時の画面・Focus保持、取得失敗・初期化不成立・依存取得失敗と明示再試行を確認した。
- Service Worker単体1件：資産、RC2 Cache Version、Scope分離と既存Workerの保護を再確認した。
- HTMLのID・参照先、資産とService Worker一覧、JavaScript構文、依存Script順序、差分整合を静的確認した。
- `app.js`、MSU / ISDU、Hardware Runtime、ND Renderer、ATIS Datasetは本修正で変更していない。

### 継承する検証記録と未確認項目

- RC1時の非Browser回帰：16ファイル・122件PASS、失敗0、Skip0。RC2では全件再実行していない。今回の8件とは実行範囲を分け、重複するService Worker試験を加算して総合合格数にしない。
- RC1時にSVG IDの重複、Simulator Fontの継承、Dialogを開いたHistory移動を修正済み。
- Browser回帰：未実施。RC1時の起動試行はChromium本体がなく、アプリ到達前の実行環境エラーで終了した。Browser取得は403、Cloud BrowserもローカルPreviewへ接続できなかった。RC2ではBrowserの再試行を行っていない。
- iPhone / iPad実機Safari、Touch操作、画面の見た目、Offline Cold Launch、ホーム画面Iconの更新、LAUNCH-13のND再表示：未確認。DOM Harnessは実ブラウザーのParserや描画を再現しない。NodeのService Worker単体試験PASSもBrowserでのOffline受入完了を意味しない。
- `5.1.0-rc2` はReview Candidate。Browser・実機の受入項目を通過するまでは検証済みReleaseと扱わない。

### 引継ぎ時再検証（2026-12-11）

既存実装 fa8ce16 を保持。追加検証は遅延ロード、履歴移動、初回オフライン起動（ローカルサーバ切断）、アイコン寸法・manifestを対象とした。Chromium と Linux WebKit（iPad相当 viewport）で対象15件を確認。WebKit のオフライン切替APIが失敗したためサーバ切断方式で再試験し PASS。実機iPad/iPhone・ホーム画面の実アイコン更新は NOT TESTED。
実装画面: [カバー](screenshots/launcher-cover-v5.1.png)、[メニュー](screenshots/launcher-menu-v5.1.png)。
