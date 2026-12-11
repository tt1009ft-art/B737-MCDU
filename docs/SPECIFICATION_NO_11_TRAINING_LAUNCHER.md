# 仕様書 No.11 — Training Launcher・表紙・目次・App Icon

| 項目 | 内容 |
|---|---|
| 対象 | B737-800 Training Simulator |
| 実装版 | 5.1.0-rc1 |
| 開発ブランチ | develop-v5 |
| 作成日 | 2026-12-11 JST |
| 位置付け | 既存MCDU Simulatorの前に、表紙とTraining Menuを追加するUI更新 |
| 本仕様の検証状態 | Review Candidate。非BrowserのNode回帰試験122件PASS。Browser回帰は実行環境の制約により未実施、実機Safari未確認 |
| 関連仕様 | No.10 / No.10-1の既存MCDU・ACARS・ACMS・ADIRS・Printerを引き継ぐ。MSU緊急修正・ISDU追加仕様は別途管理する |

## 1. 目的と根拠

アプリを開いた際に表紙を表示し、タップでTraining Menuへ進む。Training Menuで学習項目を選択する構成へ変更する。既に実装されているMCDUを利用可能な入口とし、その他の項目は専用アイコンと「今後実装」の表示までを提供する。

添付PDFは構成イメージとして参照し、手書き文字や配置をそのまま画像化しない。操作対象はHTMLのButtonとして実装し、iPad / iPhoneの画面幅に合わせてレイアウトを変更する。

### 参照資料

| 資料 | 参考ページ | 本仕様で採用した内容 |
|---|---|---|
| MCDU Simulator 表紙　イメージ.pdf | PDF p.1 | Boeing 737-800、Training Simulator for iPad、機体ビジュアル、Designed by T.F |
| MCDU Simulator 目次.pdf | PDF p.1 | Training Menuと7つの学習項目 |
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

### 3.2 表紙から目次

「タップしてはじめる」Button、および表紙のButtonやLink以外の部分をタップするとTraining Menuを表示する。文字列を選択している場合の背景Clickは遷移させない。

Keyboard使用時は明示的な開始Buttonを操作できる。Training Menu表示後は見出しへFocusを移す。

### 3.3 MCDU起動

MCDUカードを最初に選択したときに、`app.js` をScript要素で追加する。既存の依存ScriptはHTMLで読み込むが、Simulator本体の初期化を行う `app.js` は表紙表示時には実行しない。

Simulatorの各画面を可視状態で初期化するため、Simulator領域を表示してから `app.js` を読み込む。NDは既存のSVG Rendererを使用する。重複Click中は起動ButtonをBusy / Disabledにし、同一の起動Promiseを共有する。

Script読込後、MCDU表示領域の14行と左LSKの6 Buttonを確認した場合に起動完了とする。この確認は最低限の起動Guardであり、全Avionics機能の回帰試験を代替しない。

初期化済みの場合は同じDOMと状態を再使用する。Training Menuへ戻っても `app.js` を再実行しない。MCDUカードの表示は「トレーニングを再開」になる。

### 3.4 起動失敗

Scriptを取得できない場合、または最低限の起動条件を満たさない場合はTraining Menuへ戻す。案内を表示し、Buttonを「再読み込みして再試行」に変更する。部分的に初期化された状態へ二重に起動処理を重ねず、ページ再読込で回復する。

### 3.5 戻る操作と履歴

Simulator上部に `Training Menu` Buttonを追加する。これはMCDUのMENUキーと別のアプリ外枠操作である。

Training MenuのブランドButtonは表紙へ戻る。Browser Historyの `pushState` / `replaceState` / `popstate` を使用し、戻る・進む操作に対応する。外部URLやHashを変更するRouterは追加しない。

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
- 版表示は `EDITION 5.1 / RC1` とする。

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
- `version`：`5.1.0-rc1`
- `id` / `scope`：`./`
- `start_url`：`./index.html`
- `display`：`standalone`
- `lang`：`ja`
- `background_color` / `theme_color`：`#081b2a`

HTMLのApple用Titleは `737 Training` とする。画面遷移に伴いTheme Colorを表紙・目次・Simulatorの背景色へ変更する。

### 7.3 Offline

MCDU初回起動を待たず、表紙表示時からService Workerの登録を行う。新しいCSS / JS / 機体画像 / SVG / Iconを `sw.js` の資産一覧へ追加し、Application Cacheの版を `5.1.0-rc1` に更新する。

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
| 本書 | UI要件、実装内容、検証条件 |

`B737TrainingLauncher` は `startMcdu()`、`showMenu()`、`view`、`ready` を提供する。画面変更時に `training:viewchange`、Simulator初期化完了時に `training:ready` のCustom Eventを送出する。これらはアプリ内のUI連携点であり、実機Busを表すものではない。

## 9. 受入条件

以下は受入条件であり、実行済みの合格一覧ではない。非BrowserのNode回帰試験は16ファイル・122件PASS、失敗0・Skip0。Browserによる画面操作、Touch、Offline Cold Launchは未実施で、iPad / iPhone実機Safariも未確認である。静的確認の範囲と実行環境の制約は末尾の検証記録に示す。

| ID | 確認内容 | 期待結果 |
|---|---|---|
| LAUNCH-01 | 新規ページ起動 | 表紙が最初に表示される |
| LAUNCH-02 | 表紙の開始Button・背景タップ | Training Menuへ進む |
| LAUNCH-03 | 未実装6項目 | 実装予定案内のみ。学習画面を開かない |
| LAUNCH-04 | 初回MCDU選択 | `app.js` が一度だけ実行される |
| LAUNCH-05 | 目次へ戻りMCDUを再選択 | 同じSimulator DOM / 状態が継続する |
| LAUNCH-06 | Browser Back / Forward | 表紙・目次・Simulatorの履歴に対応する |
| LAUNCH-07 | 概略図Dialog | 開閉でき、概略図とNOT TO SCALEが読める |
| LAUNCH-08 | iPad縦横・iPhone縦横 | 内容が欠けず、操作対象へ到達できる |
| LAUNCH-09 | 初回オンラインの表紙表示後Offline再起動 | キャッシュ完了後、表紙・目次・MCDUを利用できる |
| LAUNCH-10 | Icon / Manifest | ファイル寸法・パス・Purposeが一致する |
| REG-01 | MCDU表示 | 14行、左右6 LSK、Scratchpad、既存文字色を保持 |
| REG-02 | 既存入力・CDS BITE・Fault Injection | Launcher追加による操作回帰がない |
| REG-03 | DU / ADIRS / Printer切替 | 既存Screen Navigatorを利用できる |
| REG-04 | ATIS Private Import / Review | 既存のDataと表示機能を保持する |
| REG-05 | 読込失敗 | 目次へ戻り再読込の案内を出す |

Browserの自動試験とiPad / iPhone実機の確認は区別して記録する。ViewportをiPad相当にした試験を、実機Safariの確認済みと表現しない。

## 10. 配布と将来拡張

変更は `develop-v5` で管理する。本書は `main` へのMergeや公開版の切替を承認した記録ではない。

供給されたPDF、Manualの生画像、図面のScanを本更新の公開資産へ追加しない。公開資産は新規のUIコード、SVG、生成装飾、Icon、実装仕様書とする。

将来、新しいSystemを実装する際は、対象Cardの状態を明示的に利用可能へ変更し、専用の画面入口、共有状態との接続、参考資料・ページ、検証条件を追加する。現在の「今後実装」Cardから未完成のHardware Logicへ遷移させない。


## 検証記録（2026-12-11 JST）

- 非BrowserのNode回帰試験：16ファイル、122件PASS、失敗0、Skip0。
- Service WorkerのAsset・Cache Version・Scope分離：単体試験PASS。
- HTML参照先・Resource存在・JavaScript構文・SVG ID一意性・遅延起動構造：静的確認を実施。
- 査読で指摘されたSVG IDの重複、Simulator Fontの継承、Dialogを開いたHistory移動を修正。
- Browser回帰：未実施。新規Browser Testの起動を試みたが、Chromium本体がなく、アプリ到達前に実行環境エラーで終了した。PlaywrightのBrowser取得は403で失敗し、Cloud BrowserからもローカルPreviewへ接続できなかった。製品上のテスト成功・失敗とは区別する。
- iPhone / iPad実機Safari、Touch操作、画面の見た目、Offline Cold Launch、ホーム画面Iconの更新：未確認。NodeのService Worker単体試験PASSは、BrowserでのOffline受入完了を意味しない。
- `5.1.0-rc1` はReview Candidate。Browser・実機の受入項目を通過するまでは検証済みReleaseと扱わない。
