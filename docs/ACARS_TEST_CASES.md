# ACARS-001 試験項目

- 単体試験はVHF／SATCOM、MUと電源条件、送信キュー、地上確認と乗員確認、仮想応答、印刷、気象自動更新、ATISページ、UTC日跨ぎ、Advisory順、読込検証を対象とする。 [ACARS単体](../tests/acars.test.cjs)
- ブラウザー試験はINITIALIZE、会社LOG選択とACCEPT、ATIS閲覧・印刷、14行・文字色・フォント・LSK中心、FMC復帰、長押しDEL、ACTIVATE／EXEC、ND、PWAオフラインを対象とする。 [ACARSブラウザー](../tests/acars-browser.test.cjs)
- 既存統合試験はルート、Winds、EXEC／ERASE、GPS／IRS、CDS BITE、Fault Injection、ND／EFIS／NAV、Service Worker更新と保存データを対象とする。
- 手動検証対象は現物iPad／iPhone、Safariホーム画面起動、実際の機体図面との照合。実機通信・実機性能結果は試験対象外。

## 開発時の自動試験結果

- 115件通過。ACARS追加15件と既存回帰100件を分けて実行した。
- HOTFIX-001はChromiumとLinux WebKitで103の登録画面をiPad相当の縦・横・Split View 2幅から確認した。WebKit全画面試験は並列実行時の時間切れ後に単独で通過。FREE TEXTの11ページ目やATISの複数ページは個別のACARS試験で確認した。
- Chromiumではオフライン再起動、既存ルート復元、Service Workerの4.8.0から4.9.0への更新を確認した。Linux WebKitでは配信元遮断後の既存データと無線画面の復元、および狭幅のACARS操作を確認した。
- 物理iPhone／iPad、Safariホーム画面起動、AOM図面の照合はNOT TESTED。
