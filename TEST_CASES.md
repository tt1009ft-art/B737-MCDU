# TEST CASES

## CBT Ver.6.3.7 航空法規と原文表記

`tests/cbt-examination.test.cjs` で照合対象266問の判定内訳、適用基準日、e-Gov参照先、承認一覧、全IDの抽選、4問の転記と解説の対応を検証します。`tests/cbt-examination-browser.test.cjs` で解答前の理由非表示、現行法と復習専用の判定表示、スマートフォンでの分数・指数・選択肢、オフライン採点を確認します。法令の解釈は自動テストの対象外です。各設問の根拠は[照合一覧](docs/cbt/CBT-6.3.7-law-review-266.csv)を参照してください。

## 表紙と教材のパスワード入力

ブラウザー試験では環境変数 `MCDU_TEST_PASSWORD` に検証対象のパスワードを設定する。ローカルサーバーの URL を `MCDU_TEST_URL` に指定すると ATIS を含む全試験で同じ配信元を使える。Bash では次の手順で値を非表示で入力する。

```sh
read -rs -p 'Test password ' MCDU_TEST_PASSWORD
export MCDU_TEST_PASSWORD
export MCDU_TEST_URL=http://127.0.0.1:3000/
node --test tests/training-access-browser.test.cjs
```

表紙のボタンと背景、認証の中止、正解後の失敗回数リセット、表紙に戻った後の履歴移動、直リンク、別タブとオフライン再読込の制限を確認する。3回目の失敗から59,999ミリ秒と60,000ミリ秒の境界をブラウザーのテスト時計で確認する。全試験終了後に `unset MCDU_TEST_PASSWORD` で値を破棄する。

## 表紙のバージョン表示とワンタップ更新

`tests/browser.test.cjs` で、旧版を表示した状態からの更新、最新版での再読み込み、通信エラー後の再試行、既存の更新ページからの起動を検証する。ChromiumとWebKitで、表紙右上の表示とタップ領域も確認する。

## CBT No.12-8 Ver.6.3.0

`tests/cbt-examination.test.cjs` と `tests/cbt-examination-browser.test.cjs` で未解答提出、分母と得点、受験履歴、解説照合、PDF取込、オフライン復習を検証する。 [受入試験と収録範囲](docs/cbt/NO_12_8.md)

## ATA 27 Ver.6.2.0

`tests/ata27.test.cjs` は油圧、操縦経路、Speedbrake、Flaps、Trim、Yaw Damper、Shakerの境界を検証する。`tests/training-systems-browser.test.cjs` はATA27の単独起動、保存移行・競合、操作とキャッシュを検証する。WebKitは `MCDU_TEST_WEBKIT=1` で有効化する。 [試験範囲と残項目](docs/ATA27_FLIGHT_CONTROL.md#受入試験)

## CBT-610 Ver.6.1.0

公式出典照合、出題可否、原本番号と選択肢順、特例採点、旧データ保持、公開PWAの試験結果は [受入試験](docs/cbt/ACCEPTANCE_TESTS.md) を参照。

## CBT-001 Ver.6.0.0（旧方式）

`tests/cbt-examination.test.cjs` は承認済み問題の抽出、重複防止、法令の扱い、締切、二重提出、採点・履歴、17計算問の独立検算を検証する。`tests/cbt-examination-browser.test.cjs` は操作、リロード、オフライン、WebKitのタッチを検証する。 [受入試験](docs/examination/ACCEPTANCE_TESTS.md)

## QSG-001 Ver.5.4.0

- `tests/qsg-alignment.test.cjs` はATA29のSG図／本文境界とP7、ATA24／21／36／75、Engine、Exterior、Flight Control、Interiorおよびチェックポイントの互換性を検証する。
- `tests/hydraulic-power-browser.test.cjs` と `tests/training-systems-browser.test.cjs` は登録座標とP5／P7、面板操作、受入試験中の表示、Launcher・オフライン起動を検証する。WebKitの試験は `MCDU_TEST_WEBKIT=1` で有効化する。
- 要件別の実行範囲と未実施項目は [QSG-001 検証記録](docs/QSG_001_VERIFICATION.md) と [ATA29 受入結果 CSV](docs/QSG_001_VERIFICATION.csv) を参照。

## SIMULATED — 回帰テスト

```sh
python3 -m http.server 3000
node --test --test-concurrency=2 tests/*.test.cjs
```

第1行は別のターミナルで起動する。Playwright と対応するChromium本体が利用可能であること。既存のChromiumを使用する場合は、実際の実行ファイルの絶対パスを `CHROMIUM_PATH` に指定する。Wrapperだけが存在し本体がない環境ではBrowser Testを実行できない。純粋な単体テストは `node --test tests/navigation.test.cjs tests/system.test.cjs tests/service-worker.test.cjs`。

| 要件 | 確認内容 | 自動テスト |
|---|---|---|
| Power Up | OFF、SELF TEST、起動中の Air/Ground 切り替え | system / browser |
| Dual FMC, Single FMC, CDU, Source Select | NORMAL、BOTH ON L/R、セッションの切り替え、故障とバス分離 | system / browser |
| GPS Failure / IRS Drift | 側別 GPS 故障と反対側、真位置との分離、ドリフト、無線故障 | system / browser |
| Navigation Update Mode | 5モード、利用できないモード、DME 範囲、Inhibit | system |
| POS INIT / REF / SHIFT | アライン、位置表示、EXEC 前の補正保留、確定後の表示 | system / browser |
| Route Activation / EXEC / ERASE | INACTIVE→MOD→ACT、トランザクション失敗時の不変性、ERASE、空港手順選択 | system / browser |
| Route Discontinuity / Sequencing | 手動と自動の中断、連続区間の切替、ETA と XTK、位置消失時 LNAV 抑止 | navigation / system / browser |
| LNAV Eligibility / Performance | LNAV/VNAV 適格性、SUSPENDED、速度上限、目標高度 | system |
| Data Validation | IATA・ICAO・滑走路・ILS・SID・STAR、FIX、航空路、進入手順名、未収録項目 | navigation / system |
| Maintenance Access | AIR 抑止、DU の色、故障履歴、DEU/DU 試験結果 | browser / system |
| Offline Operation | iPad 相当タッチ Chromium でキャッシュ取得、オフライン再起動、地図、空港と端末手順選択 | browser |
| Service Worker Cache Update | 依存資産の事前キャッシュ、旧スコープキャッシュ除去、保存済みオフライン起動 | service-worker / browser |
| Ver.3.0 Regression | 旧保存形式を読む、FMC・性能表示・CDS・Fault Injection を回帰確認 | browser |

## UNVERIFIED — リリース前の実機チェック

iPad 実機 Safari で同じ HTTPS URL を開く。ホーム画面追加後の初回オンライン起動、キャッシュ確認、機内モードで再起動、オンライン復帰後の旧版からの更新を確認する。ブラウザー自動化は実機操作の代替確認であり、実機 Safari および実機 FMC との一致は未検証。

## HOTFIX-002～007

`emergency-navigation.test.cjs` はSource routing、故障・電源、DME測距・Manual Tune、GPS Integrity、ANP/RNP、球面交点を検証する。`emergency-navigation-browser.test.cjs` は両CDUのソース・警報、FO ND、DMEの両FAIL表示、GPS RNP警報と回復を検証する。試験結果は [Emergency System Verification](docs/EMERGENCY_SYSTEM_VERIFICATION.md) に記録する。


## No.11 Learning Launcher（Ver.5.1.0 RC2）

`5.1.0-rc2` はReview Candidate。以下は試験手順と期待結果であり、Browserでの確認済み一覧ではない。

`node --test tests/training-launcher-state.test.cjs tests/service-worker.test.cjs` はBrowser不要。実LauncherをDOM Harnessで実行し、初回Readiness、非同期起動中の履歴、完了後の画面保持、失敗時再試行とCache資産を検証する。実ブラウザーのParser・LayoutやAvionics本体はこのHarnessの対象外。

`node --test tests/training-launcher.test.cjs` で表紙、目次と Simulator の接続を確認する。
既存 Browser Test は `tests/helpers/launcher.cjs` を通り、表紙 → 目次 → MCDU の実操作で起動し、準備中表示だけでなくLauncherの起動完了を待つ。

| 要件 | 確認内容 |
|---|---|
| 初回起動 | 表紙を表示し、MCDU はカード選択まで初期化しない |
| 初回Readiness | 依存Script読込前でも表紙→目次へ進める。早期MCDU選択は準備中を示し、DOMContentLoadedまでapp.jsを実行しない |
| 読込中の履歴 | Back / Forwardで履歴と表示が一致し、二重起動しない。目次へ戻った後の読込完了で強制再遷移しない |
| 読込開始の保留 | 依存Script読込中に目次へ戻ると、本体の読込はMCDUへの明示的な再訪まで待つ |
| 起動失敗 | 依存Script失敗、本体取得失敗、初期化不成立で明示的なページ再読込を案内。History移動だけでは再試行しない |
| 目次 | PDF にある 7 項目を表示。MCDU だけ起動可能、他 6 項目は今後実装の説明だけ |
| セッション保持 | MCDU → 目次 → MCDU で DOM と未確定 Scratchpad を保持し、二重初期化を防止 |
| Touch Layout | iPhone / iPad 相当の縦横画面で横はみ出しがなく、開始ボタンと項目が 44 CSS px 以上 |
| Offline | 表紙から事前 Cache を開始し、MCDU を一度も起動せずに Offline 再起動 → 目次 → MCDU / ADIRS / Printer へ入れる |
| PWA 更新 | Cache Version と新しい Launcher / Icon / 図解資産を検証。既存の同時起動ページ保護を維持 |
| ND再表示 | 低速回線でapp.js取得中に目次へ戻り、完了後にMCDU→DUへ進む。寸法・SVG描画・操作・再表示をBrowserで確認する |

実機 iPad / iPhone の Safari とホーム画面 Icon の更新は引き続き UNVERIFIED。自動化した Chromium のタッチ画面検証とは区別する。


### No.11 検証記録（2026-12-11 JST）

| 区分 | 結果と範囲 |
|---|---|
| RC2 Launcher DOM Harness | 7件PASS、失敗0、Skip0。初回Readiness、非同期起動と履歴、再試行を確認 |
| RC2 Service Worker単体 | 1件PASS。Assetの存在、RC2 Cache Version、Scope分離を再確認。今回の実行は上記と合わせて8件 |
| RC1 非Browser Node回帰 | 過去の記録として16ファイル・122件PASS、失敗0、Skip0を保持。RC2で全件は再実行していない |
| 静的確認 | HTMLのID・参照先、資産とService Worker一覧、JavaScript構文、差分整合を確認 |
| Browser回帰 | 未実施。RC1時の起動試行はChromium本体がなく、アプリ到達前の環境エラーで終了。Browser取得も403。RC2では再試行していない |
| 実機・表示受入 | iPad / iPhone実機Safari、Touch、見た目、Offline Cold Launch、ホーム画面Icon更新、ND再表示は未確認 |
| Release判断 | Review Candidate。Browser・実機の受入完了を要する |

Browser Testの環境起動失敗は製品テストの不合格と区別する。Node単体試験の合格をBrowser / Offline / 実機受入の代替としない。検証の詳細は [仕様書 No.11](docs/SPECIFICATION_NO_11_TRAINING_LAUNCHER.md) を参照。


## Ver.5.1.1 — Stability Hotfix（Review Candidate）

- `node --test tests/training-launcher-state.test.cjs tests/service-worker.test.cjs tests/training-storage.test.cjs tests/printer-panel-hotfix.test.cjs`：DOM Harness と Node 単体。
- `CHROMIUM_PATH=/path/to/chromium node --test tests/hotfix-5-1-1-browser.test.cjs`：別TerminalでHTTP Serverを起動。壊れた保存Record、部分初期化、Offline確認のBrowser受入。
- 過去の全回帰試験をリリース前に実行する。iPad／iPhone実機 Safari と PWA更新、Offline Cold Launch、Printerの印刷Previewを別途受入。
- 今回の実行結果は [RELEASE_5_1_1](docs/RELEASE_5_1_1.md) 参照。Browser Test実行環境の欠落は不合格・合格のいずれにも数えない。

### Ver.5.1.1 適用後の追加試験

- 明示RESET後もISDU初期State、共有時計、CDU/BITE、保存が復元し、破損Recordの警告が正常保存後に消えることを確認する。
- 既存の紙面とPaper installed checkboxのIDは異なる。完成済み許可ReportだけがPrint mediaで可視、許諾なし・CUT済みは非表示、History選択で適切な出力対象が復元することを確認する。
- 使い捨てBrowser contextでCache資産の欠落を模擬し、Workerの応答によりOFFLINE READYが解除されることを確認する（実利用者のデータは削除しない）。

## Ver.5.2.0 ATA 29

`tests/hydraulic-power.test.cjs` は主系統、Standby、PTU、表示故障と7演習を検証する。`tests/hydraulic-power-browser.test.cjs` は別Document起動、画面復帰、保存分離、操作域とオフライン起動を検証する。実施範囲と結果は [ATA 29検証表](docs/ATA29_VERIFICATION.md) に記録する。

## Ver.5.3.0 System Training

`tests/training-systems.test.cjs` は6つのモデルの88プリセット、代表境界、状態の分離・保存を確認する。`tests/training-systems-browser.test.cjs` はLauncher・操作・再起動・PWAを検証する。既存ATA29およびLauncher回帰は同じカタログ構成に更新した。 [検証の範囲](docs/TRAINING_SYSTEMS_5_3_0.md)
