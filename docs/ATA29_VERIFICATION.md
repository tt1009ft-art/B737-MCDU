# ATA 29 検証表

第8～12冊に対するVer.5.4.0の試験結果は [QSG-001 検証記録](QSG_001_VERIFICATION.md) と [受入結果 CSV](QSG_001_VERIFICATION.csv) を参照。

対象は develop-v5 の Ver.5.2.0。第7冊の受入条件を自動試験の確認範囲に対応付ける。PASSは表に記載した範囲。日本時間 2026-12-12、Linux上のNode.js v24.22.3、Chromium、Playwright WebKit。実装コミットは `2893772bb6236c57c23f290df61d40fe1be9536b`。Chromiumは156.0.8078.79。端末サイズはエミュレーション。

| 受入ID | 自動試験の入力と観測対象 | 結果 |
|---|---|---|
| A01–A03 | 初期3,000 psi、EDP OFFと対応DC、Fireの遮断と警報抑止 | PASS |
| A04–A05 | AC/DC・GFDの側別動作、Cart Aのみ、左T/R・停止ポンプの独立 | PASS |
| A06–A08 | 全5出口の1,300/1,600 psi保持、Standby 51→50%、二つの過熱接点 | PASS |
| A09–A10 | RFの75/76/77%、地上・飛行条件、片側欠測と個別接点故障 | PASS |
| A11–A12 | A EDP／A共通／B主系統／Standbyの漏れ、圧保持、B補給 | PASS |
| B01–B02 | Guard、STBY RUDと固着弁、瞬時DOWN・K3、ARM解除後のLE位置 | PASS |
| B03–B05 | Wheel 59/61 ktとPSEU Air、5秒、FFMの独立保持、AC XFR 2喪失 | PASS |
| B06–B08 | 0.49/0.50秒、S855とB合流圧の分離、保持、解除、A駆動・B底部の欠如 | PASS |
| B09–B12 | Gear Transfer、NWS低量保持、T/R差圧、側別供給 | PASS |
| C01–C02 | 独立iframeの初回起動、MCDU読込なし、直URLでE3とMenu復帰 | PASS |
| C03–C04 | 既存Scratchpadの往復、RESET、履歴、遅延、資産失敗と再試行 | PASS |
| C05–C07 | 0.25秒のcheckpoint、Menu経由の手動Pause、破損・将来版・保存拒否、K3復元 | PASS。OS Suspend は NOT RUN |
| C08–C09 | A出口・合流・左T/R、PTU軸、キーボード、Touchエミュレーション、320～1,180 CSS px | PASS。実端末は NOT RUN |
| C10 | Service Workerによる直URL・Menu・MCDU起動と資産欠落時のReady取消 | PASS |
| C11 | Chromiumの14行・左右各6 LSK・Scratchpad。既存のADIRS・ND・Printerは回帰群 | PASS。実機Safariとホーム画面PWAは NOT RUN |
| C12 | 左N2不明のGear Transfer、既知Groundによる不成立 | PASS |
| P01–P02 | P5原図への重ね合わせ、中心2%・外枠1% | NOT RUN |
| P03–P04 | GuardとSwitch、K3、キーボード・Touchエミュレーション | PASS。実機Guard形状は UNVERIFIED |
| P05 | 左右カテゴリ、同時警報と要因単位の解除 | PASS。原図への重ね合わせは NOT RUN |
| P06–P07 | SYS二押下、描画の幅、操作域 | PASS。実機倍率・外観は NOT RUN |
| P08 | 対象機P/N・実機固有の面板外観 | UNVERIFIED |
| D01–D06 | SYS個別欠測、200/185°F、RF相違点、両OFF、低圧復帰、燃料量による自動Trip抑止 | PASS |
| D07 | 現行MCDU RESETとATA29 Resetの保存分離 | PASS。別配布のVer.5.1.2候補との組み合わせは NOT RUN |
| D08 | INBD MFD、Lower DUとSYS非選択時 | PASS |

自動試験は `tests/hydraulic-power.test.cjs`、`tests/hydraulic-power-browser.test.cjs`。E1～E7はNodeで全手順を検証する。Chrome/Safari系の実機ハードウェアでの受入記録は、機種、OS、画面方向、起動方式を添えて別途管理する。

## 自動試験の集計

- Node回帰は159件PASS、失敗・Skipなし。ATA29のモデル・保存・全演習・Volume Fuseの13件を含む。
- ATA29のブラウザー受入は7件PASS。Chromiumの独立起動、演習E1・E3・E4、E2のK3保持、保存と履歴、Offline Cold Launch、WebKitのSYSとMomentaryを確認。
- ブラウザー回帰は68件を実行。一括では64件PASS、PWA更新1件FAIL、CDU配置3件は時間超過。配置の3件はいずれも単独再試験でPASS。重複を除く最終結果は67件PASS／1件FAIL。HOTFIX-001はChromiumとWebKitの両方で、4画面サイズごとに137登録ページ・200表示を確認。UI-002のChromium／WebKit試験もPASS。
- PWAの旧版からの更新試験はChromiumでFAIL。新WorkerのActivationと新版Cacheの内容は一致したが、オフラインで新たに開いた画面のHTMLとJSが両方とも旧版だった。変更前の `8bc40e7` でも同じ結果を再現。新版を準備した状態からのオフライン起動は別項目としてPASS。
- iPad／iPhone実機Safari、ホーム画面PWA、OS Suspend、原図への重ね合わせ、別配布のVer.5.1.2候補との組み合わせは未実施。
