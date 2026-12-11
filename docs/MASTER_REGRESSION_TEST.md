# Master Regression Test

| 検証範囲 | テスト |
|---|---|
| Registry／Scratchpad | cdu-logic、system、arrival-reference。全12アドレス、入力と保留取引、優先順位 |
| No.1～No.5 | browser、navigation-monitor、navigation-monitor-browser、navigation、performance、vertical-navigation、vertical-browser、system |
| No.6 | arrival-reference、arrival-reference-browser。Approach、DB層、HOLD、FIX、ACARS、警報 |
| HOTFIX-001 | hotfix-alignment。Chromium／WebKitのiPadサイズ、全登録画面、14行、LSK中心差1 CSS px以内 |
| UI-002 | ui-002。Chromium／WebKitの寸法、Chromiumのタッチキー、EXEC／BRT、Backlight、MSG |
| PWA | browser、service-worker。オフライン更新、旧／新キャッシュ分離、既存データ移行 |

実機iPadのSafari／ホーム画面登録、機内モード更新、SG4原本の差分照合は **NOT TESTED**。実機運航・飛行計画・性能計算・整備判断には使用できない訓練用Simulatorとして評価する。

[再現方法とNo.6の試験項目](CDU_TEST_CASES.md)

## リリース前に残る照合

| 項目 | 状態 |
|---|---|
| SG4 F18-25～32の桁位置と未確認LSK | UNVERIFIED。追加図面が必要 |
| VREF、HOLDの保護空域・実機進入方式、ATA 22 G/Sの認定作動 | UNVERIFIED。訓練用の参照・幾何を実装 |
| FIXのHeading／曲線レグの交点と有効資料がない飛行手順 | 対象外の経路では予測値を表示しない |
| Winds Uplinkの風を用いたガイダンス | 受理と経路への関連づけを実装。実測風・MCP速度指令は独立 |
| 実機iPad・ホーム画面起動・実機の機内モード | NOT TESTED |

## No.6の実行結果

79件すべて通過（失敗・キャンセル・スキップ0件）。ChromiumとWebKitで、iPad縦768×1024、横1024×768、Split View 375×900と320×900それぞれの67登録ページ・109表示についてHOTFIX-001の位置を確認した。UI-002、BITE、Fault Injection、Ver.3.0のデータ移行を回帰確認した。WebKitでは配信元遮断後にキャッシュからFIX INFOと保存状態を復元し、Chromiumではバージョンを切り替えて旧版と新版を分離できることを確認した。

ブラウザー環境: Playwright、Chromium、Linux WebKit。テストコマンド: MCDU_TEST_WEBKIT=1 CHROMIUM_PATH=/usr/bin/chromium node --test --test-concurrency=2 tests/*.test.cjs

## Ver.4.0.2 HOTFIX-002～007

全124件（既存115件と新規9件）が最終的にPASS。実機iPad／SG原本はNOT TESTED。テスト内訳、再試験、近似モデルと残りの照合は [Emergency System Verification](EMERGENCY_SYSTEM_VERIFICATION.md) に記載。


## Ver.5.0.1 RC1 — No.10-1 (2026-12-11 JST)

| Suite | Final consolidated result |
|---|---:|
| Node logic / schema / cache / data | 117 / 117 |
| Avionics (ADIRS / ISDU / ND / emergency / reference) | 16 / 16 |
| Other browser regressions incl. ATIS / ACARS / PWA | 23 / 23 |
| HOTFIX-001 / UI-002 geometry and touch | 7 / 7 |
| Total distinct cases | **163 / 163** |

Results aggregate completed browser runs and targeted retries, not one uninterrupted run. During parallel execution two cases required retries (ACARS advisory timeout and Chromium coherent-old offline navigation) and WebKit geometry timed out. Advisory timing was corrected and tested, PWA new bundle/offline retry verified, and separate WebKit geometry retry passed (146.2s). Both engines swept 137 registered pages and 200 views at each of 768×1024, 1024×768, 375×900 and 320×900. No physical iPad/iPhone, SG originals, or licensed real ATIS text receipt was tested. Formal release remains blocked.

## Ver.5.0.1 RC2 — ATIS factual-summary supplement

122 Node tests (five new) and ten targeted browser cases (ACARS, ATIS private import, reviewed-summary pagination, print/expiry, offline and RC1→RC2 cache update) passed. Total 132/132 executed tests. The previous RC1 full browser regression is not represented as a new RC2 result; full RC2 browser re-sweep and physical device tests remain NOT TESTED. No actual provider data was installed. See [ATIS_SUMMARY_IMPORT](ATIS_SUMMARY_IMPORT.md).

## Ver.5.1.0 RC3–RC5 handoff (2026-12-11 JST)

No.11の既存実装fa8ce16を出発点として、Launcher確認、MSU、ISDUの変更を別コミットに記録。RC3はMSU原本保全・左右Selector・Lampの共通State接続、RC4はISDUの各Field入力・Both ADIRU Command・13 Character・BRT、RC5は回帰試験で判明したWebKitの画面遷移停止対策とCDU ATT Headingの表示・入力連携である。

### 再現した問題と回帰の扱い

- Linux WebKitのND切替で画面Stateは変わったがCSS transformが途中で停止していた。350ms後に状態を確定する処理を追加し、ND-001 WebKitの試験を再実行してPASS。
- UI-002旧試験の絶対Y座標はNo.11 Headerの追加で44px変化。筐体内の従来のDisplay/Title/Scratchpadの上端オフセット（42/54/275 CSS px）を維持しているため、基準を筐体上端に補正した。表示RendererのCSSは変更していない。Chromium/WebKit再試験を含む4件PASS。
- CDU POS INIT 5RのATT Headingが位置入力表示を流用していたため、共有ADIRU実作動とManual Magnetic Headingの表示・入力へ分離。CDU/ISDU相互入力とPosition保持のブラウザー試験PASS。
- 原本SG4/AOMの直接照合、実iPad/iPhone、実Safari Home ScreenのIcon更新・機内モードはNOT TESTED。Linux WebKitはSafari実機試験と区別する。

### 最終結果（RC3～RC5、重複再試験を除く）

| 試験区分 | PASS | 結果 |
|---|---:|---|
| Node 単体・統合モデル・Registry・資産・Service Worker | 138 | RC5最終実行PASS、失敗0 |
| ADIRS / ND / EFIS / NAV / ATIS / ACMS / Printer ブラウザー対象 | 17 | Chromium 16件、WebKit ND 1件（再試験PASS） |
| その他既存CDU / ACARS / FMC / Performance / Navigation / Launcher / PWA | 30 | 全件PASS |
| HOTFIX-001 | 3 | ChromiumとWebKit、各4 viewport・137登録ページ/200表示ずつ、全12LSK中心差1 CSS px以内。追加Touch試験PASS |
| UI-002 | 4 | Chromium/WebKit寸法、Touch・全キー、BRT・MSG・Backlight PASS |
| No.10-2 ADIRS WebKit responsive | 1 | 320px～iPad相当、13枠・44px PASS |
| CDU / ISDU ATT Heading相互入力 | 1 | PASS |
| **合計** | **194** | **対象194件すべて最終PASS** |

RC5でADIRS/関連7件およびPWA cache update 1件を追加再実行してすべてPASS（上表に重複計上しない）。WebKitのHOTFIX-001初回は並行試験中320秒timeout; 単独再試験で182.5秒、4 viewport全てPASS。UI-002およびNDの初回不成立については上記の修正・再試験を参照。全194件をRC5で一括再実行したという意味ではなく、RC3～RC5の統合試験と修正対象のRC5再検証を合算した。実機使用不可。

実施環境: Node v24.22.3、Playwright Chromium (Linux)、Playwright WebKit (Linux)、ローカルHTTP及びPWA Cache Storage。WebKit offlineはサーバ切断で再現。実機iPad/iPhone、実際のiPadOSホーム画面とIcon更新は NOT TESTED。
