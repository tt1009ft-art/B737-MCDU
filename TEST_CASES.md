# TEST CASES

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


## No.11 Learning Launcher（Ver.5.1.0 RC1）

`5.1.0-rc1` はReview Candidate。以下は試験手順と期待結果であり、Browserでの確認済み一覧ではない。

`node --test tests/training-launcher.test.cjs` で表紙、目次と Simulator の接続を確認する。
既存 Browser Test は `tests/helpers/launcher.cjs` を通り、表紙 → 目次 → MCDU の実操作で起動する。

| 要件 | 確認内容 |
|---|---|
| 初回起動 | 表紙を表示し、MCDU はカード選択まで初期化しない |
| 目次 | PDF にある 7 項目を表示。MCDU だけ起動可能、他 6 項目は今後実装の説明だけ |
| セッション保持 | MCDU → 目次 → MCDU で DOM と未確定 Scratchpad を保持し、二重初期化を防止 |
| Touch Layout | iPhone / iPad 相当の縦横画面で横はみ出しがなく、開始ボタンと項目が 44 CSS px 以上 |
| Offline | 表紙から事前 Cache を開始し、MCDU を一度も起動せずに Offline 再起動 → 目次 → MCDU / ADIRS / Printer へ入れる |
| PWA 更新 | Cache Version と新しい Launcher / Icon / 図解資産を検証。既存の同時起動ページ保護を維持 |

実機 iPad / iPhone の Safari とホーム画面 Icon の更新は引き続き UNVERIFIED。自動化した Chromium のタッチ画面検証とは区別する。


### No.11 検証記録（2026-12-11 JST）

| 区分 | 結果と範囲 |
|---|---|
| 非Browser Node回帰 | 16ファイル・122件PASS、失敗0、Skip0 |
| Service Worker単体 | Assetの存在、Cache Version、Scope分離の試験PASS |
| 静的確認 | HTMLのID・参照先、資産とService Worker一覧、JavaScript構文、差分整合を確認 |
| Browser回帰 | 未実施。新規試験の起動を試みたがChromium本体がなく、アプリ到達前の実行環境エラーで終了。Browser取得も403で失敗した |
| 実機・表示受入 | iPad / iPhone実機Safari、Touch、見た目、Offline Cold Launch、ホーム画面Iconの更新は未確認 |
| Release判断 | Review Candidate。Browser・実機の受入完了を要する |

Browser Testの環境起動失敗は製品テストの不合格と区別する。Node単体試験の合格をBrowser / Offline / 実機受入の代替としない。検証の詳細は [仕様書 No.11](docs/SPECIFICATION_NO_11_TRAINING_LAUNCHER.md) を参照。
