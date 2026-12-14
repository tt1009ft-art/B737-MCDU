# CBT-001 受入試験

| No. | 確認対象 | 試験 |
|---:|---|---|
| 1–4 | 独立起動、4科目、問題数、締切 | `cbt-examination-browser.test.cjs` と `cbt-examination.test.cjs` |
| 5–7 | 解答保持、前後・番号移動、見直し | Chromiumの実画面、Nodeの状態遷移 |
| 8–11 | 全問解答後の提出、期限切れ、重複提出抑止、採点、全選択肢の解説 | Chromiumの試験操作、オフライン時の締切、Node |
| 12–16 | 終了後の科目選択、新セット、重複防止、リロード、未承認・未照合の除外 | Chromiumの再受験とNodeの出題バンク・履歴試験 |
| 17–18 | Service Workerによるオフライン起動、保存、MCDU独立起動と14行 | Chromiumのオフライン・MCDU回帰 |
| 19 | iPad相当WebKitの縦・横、狭幅、タッチ | WebKitエミュレーション。iPad実機は未実施。 |
| 20 | キャッシュ資産完全性、保存互換性、既存PWA回帰 | `service-worker.test.cjs`、既存トレーニングとPWA試験 |

```sh
python3 -m http.server 3000
MCDU_TEST_WEBKIT=1 node --experimental-test-isolation=none --test tests/cbt-examination.test.cjs tests/cbt-examination-browser.test.cjs tests/service-worker.test.cjs
```

別ターミナルでサーバーを開始する。ChromiumおよびPlaywright WebKitが必要。既存Chromiumを用いる場合は `CHROMIUM_PATH` を指定する。

## 実行結果

Ver.6.0.1ではNode試験195件とCBTのブラウザー試験4件がPASS。科目選択と開始前画面の40分表示、開始時の `40:00`、締切1秒前の再開、40分ちょうどの自動提出、1問正解時の5点を確認した。

2026年12月14日（日本時間）、Linux上のNode.js・Chromium・Playwright WebKitで実行。最終195件のNode試験、CBTブラウザー3件、既存ブラウザー回帰33件がPASS。重複する再試験を含めず計231件、失敗・Skipは0件。

- CBTは保存済み出題セットの直接再開、100点の提出・全80選択肢の解説、科目への復帰と次回抽出を確認。オフライン中に締切を越えた25問試験は、既回答1問を4点、未解答24問として一度だけ確定した。
- WebKitで1024×768、768×1024、390×844の範囲とタッチ操作を確認。iPad実機とOSスリープの実測は未実施。
- 既存試験ではMCDUの14行・左右LSK、CDS BITE、航法・Fault Injection、ATA29と他の独立教材、PWAのオフラインと旧キャッシュからの更新を確認。
- 初回ブラウザー試験で、親ページのリロードが表紙へ戻る経路を再現した。CBTの履歴に限り試験を再開するよう変更し、確認画面と解説画面の保存完了待ちを試験へ追加して再実行した。
