# TEST CASES

## SIMULATED — 回帰テスト

```sh
python3 -m http.server 3000
CHROMIUM_PATH=/usr/bin/chromium node --test tests/*.test.cjs
```

第1行は別のターミナルで起動する。Playwright が利用可能であること。Chromium を別の場所に入れた場合は `CHROMIUM_PATH` を指定する。純粋な単体テストは `node --test tests/navigation.test.cjs tests/system.test.cjs tests/service-worker.test.cjs`。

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
