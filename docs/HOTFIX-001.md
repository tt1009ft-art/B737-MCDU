# HOTFIX-001 — CDU Display / LSK / Scratchpad

Ver.4.0.1 · develop-v4 · SIMULATED

## 原因と修正

修正前のLSK列は上下パディングと8 pxの隙間を除いた高さを6分割していた。CDUは独立した32 pxのブロックにラベルとデータを流し、各行の高さと位置はフォントと内容に依存していた。IDENTでは空欄を含む行でPOS INITと異なるずれが出た。Scratchpadは各ブロックの後ろに23 pxのボックスとして配置され、自己診断中と電源断ではDOMに存在しなかった。

CDUと左右のLSK列に同じ17 px × 14行を使用する。ベゼル9 pxと画面12 pxの縦パディングをLSK列の開始位置にも加える。LSKは左右とも3・5・7・9・11・13行目、Scratchpadは14行目に固定する。画面外寸の高さは262 px。キーの押下アニメーションは既存の3 px移動を維持し、座標テストでは押下後に測る。

ラベルは11 px、データは既存のビューポート連動サイズ、Scratchpadは通常14 pxで表示する。ブラウザーのテキスト自動拡大を抑え、既存の24文字Scratchpad入力が320 px幅でも収まるようにした。タイトル、フィールド、Scratchpadは折り返さず、長い表示は横幅の境界でクリップする。長いフィールドのDOM文字列は保持する。全ページを24列に組み直すには既存表示の再配置と資料照合が必要なため、24列の実機表示としての一致はUNVERIFIED。

## 修正前後のDOM実測

ChromiumのPlaywright iPad Mini縦向きプロファイルで測定。Y座標はビューポート上端からのCSS px。誤差はボタン中心Yから対応するデータ行の中心Yを引いた値。

| LSK | IDENT 修正前 | POS INIT 修正前 | 両ページ修正後 |
| --- | ---: | ---: | ---: |
| 1L | −12.75 | −12.75 | 0.00 |
| 2L | −7.25 | −7.25 | 0.00 |
| 3L | −1.75 | −1.75 | 0.00 |
| 4L | +13.25 | +3.75 | 0.00 |
| 5L | +18.75 | +9.25 | 0.00 |
| 6L | +14.75 | +14.75 | 0.00 |
| 1R | −12.75 | −12.75 | 0.00 |
| 2R | −7.25 | −7.25 | 0.00 |
| 3R | −1.75 | −1.75 | 0.00 |
| 4R | +13.25 | +3.75 | 0.00 |
| 5R | +18.75 | +9.25 | 0.00 |
| 6R | +14.75 | +14.75 | 0.00 |

| 項目 | 修正前の上端Y / 高さ | 修正後の上端Y / 高さ |
| --- | --- | --- |
| CDU画面 | 58 / 262 px | 58 / 262 px |
| タイトル行 | 68 / 19 px | 70 / 17 px |
| ページ番号領域 | タイトルと同じ行 | 70 / 17 px |
| Scratchpad | 286 / 23 px（IDENT、POS INIT） | 291 / 17 px（空欄、電源断、自己診断、故障中を含む） |

比較画像は `HOTFIX-001-before.png` と `HOTFIX-001-after.png`。いずれも上記のプロファイルで実際のIDENT 1/2を撮影。

## 回帰テスト

```sh
python3 -m http.server 3000
CHROMIUM_PATH=/usr/bin/chromium node --test tests/*.test.cjs
```

Playwright WebKitと必要なライブラリをセットアップ済みの環境では、テスト実行時に `MCDU_TEST_WEBKIT=1` を設定する。

- `tests/hotfix-alignment.test.cjs` は登録済み54ページを実レンダラーで測定。登録済みページ内のページ送りも含め、ルート、手順およびメッセージのテストデータで各画面幅75表示を検証する。
- 縦768×1024、横1024×768、Split View相当375×900・320×900で、全LSKの中心誤差、タイトル、ページ番号、Scratchpad、画面高と文字の横方向の重なりを確認する。デスクトップ1440×900でMENUからIDENTへのクリック遷移も確認する。
- 実タッチ操作で英数字、座標入力、エラー、DEL、CLR、EXEC、ERASE、FMC Source Select、Fault Injection、OFF、SELF TEST、Power Cycleを検証する。既存の試験でCDS BITE、航法、ルート、Ver.3.0の保存データ、オフライン起動を回帰確認する。
- 更新シナリオでは、旧リリースで開いているページが旧HTML/CSS・JavaScriptを使用し続け、そのページを閉じた後に新版へ移行することを確認する。旧版で保存したルートを新版でオフライン読み込みする。
- ChromiumとLinux Playwright WebKit 26.5で上記の画面寸法を検証。Chromiumで旧版データの引き継ぎ、新版のオフライン起動、CDS BITEとFault Injectionを確認。実機iPadのSafariとホーム画面に追加したPWAは実機確認待ち。

## キャッシュと残件

Service Workerのキャッシュ版を `4.2.0` から `4.2.1-hotfix-001` に上げた。新キャッシュの一括取得が完了し、旧Workerのタブが閉じた時点で新版を有効にする。旧アプリキャッシュは有効化後に同じスコープで整理する。端末保存データは従来のキーを使用する。

独立したPERF LIMITS、DES FORECASTS、SYSTEM BITEのCDUページは未登録。FMCS STATUS、CDS、DU OPTICAL TEST、DU LOOP TEST、DEU SELF-TESTは測定対象。電源投入時のInternal BITEは自己診断用の画面状態として測定した。

変更ファイルは `index.html`、`app.js`、`sw.js`、`tests/hotfix-alignment.test.cjs`、`tests/browser.test.cjs`、`tests/service-worker.test.cjs`、本書、`CHANGELOG.md`。
