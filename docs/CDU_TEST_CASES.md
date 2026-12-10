# CDU Test Cases

## 再現

別ターミナルで `python3 -m http.server 3000`。Playwright の利用できる環境で `CHROMIUM_PATH=/usr/bin/chromium node --test tests/*.test.cjs`。単体の追加試験は `node --test tests/cdu-logic.test.cjs`。

| 範囲 | 確認項目 | 方法 |
|---|---|---|
| Power Up | Cold BITE → MENU、6項目、Primary/Secondary/Cdu Failure、OFP Invalid、Source Select | Chromium と hardware/ident 単体。通常結果と個別故障 |
| MENU | 右 LSK が入力を変更しない。FMC Prompt か Mode Key で IDENT | Chromium、全右枠の設定検証 |
| IDENT | MODEL/ENG RATING、両 Pin Parity、Performance 欠落、Pin 性能不一致、DB 欠落 / Out of Date、Ground Swap/Air Inhibit、SIPART、NEXT/PREV | Chromium と単体。有効日越えはテスト時刻を固定 |
| INDEX | 全12アドレス定義、SEL CONFIG の地上/空中差、Groundspeed 0/19.9/20/35 kt、空中 NAV STATUS、ACARS 構成 | Chromium と単体。未確認 2R は予約 |
| POS INIT | 空港成功/未収録、REF なしゲート禁止、未収録ゲート、GPS/内部時計と変更抑止、保存位置 | Chromium。既知ゲート成功は単体フィクスチャ。実データの有効ゲートは未収録 |
| Scratchpad / EXEC | 6状態、読み取り専用、DEL/CLR、FORMAT・条件別処理、Pending/Committed と ERASE | 単体、POS SHIFT とルートの画面回帰 |
| Regressions | 既存キー/LSK、Ver.3.0 移行、BITE、Fault Injection、RTE/LEGS、世界地図、IATA、手順選択、オフライン起動、Cache Update | 既存 Chromium と Service Worker 試験 |

基準確認は変更前17件通過。更新後の最終実行は28件通過、失敗0件。自動タッチ環境は iPad Mini 相当の Chromium。実機 iPad の Safari、ホーム画面登録、機内モード更新、SG4 原本比較は未検証。

## 追加仕様 No.3 — Performance

| 範囲 | 確認内容 | テスト |
|---|---|---|
| PERF INIT | GW↔ZFW・kg/lb・FQIS 無効・PLAN 優先と解除・独立 CG/Reserve・CI境界・予測前提・CRZ ALT 共有・°C/°F・TRANS 優先・FLIGHT COMPLETE | performance 単体、PERF Chromium |
| PERF LIMITS | 5/30秒境界、範囲外、フェーズ別 min/max、レグ制約との競合、ローカル report | performance 単体、PERF Chromium |
| N1 LIMIT | 地上/空中、TO/TO-1/TO-2、TO-B 条件、ACT/SEL、同条件の自動 CLB、AUTO と空中モード、数値限界と実 N1 の分離 | performance 単体、TAKEOFF Chromium |
| TAKEOFF REF | フラップ、CG/trim 前提、候補小文字と個別承認、QRH、GW/TOW、ACARS 受信/拒否/承認、条件変更後 STALE、航法滑走路、風/傾斜、加速高度2種と境界、NEXT/PREV | performance 単体、TAKEOFF Chromium |
| 回帰 | 既存 BITE、Fault Injection、航法・EXEC、POS 画面、タッチ画面とキャッシュ更新、保存形式移行 | 全テスト |

F18-11～15 原本とのレイアウト照合、RTA 閉ループ制御、実機の性能値と警報条件、iPad 実機 Safari は未検証。

## 追加仕様 No.4（SIMULATED）

| 範囲 | 回帰項目 |
| --- | --- |
| CLB／CRZ／DES | ECON、MAX ANGLE／RATE、LRC、IAS／Mach、速度の強調、CRZ ALT増減、共通RTA、ENG OUT、PATH／SPD、10,000 ftの境界 |
| FORECASTS | DES 6L、全入力種別、複数風レイヤー、方向の折返し、保存とオフライン |
| Profile | T/C、T/D、E/D、経路投影、風補間、ゼロ速度、制約点、不連続、MOD／ACT、Revision |
| VNAV | FCC故障と個別抑止理由、SPD／PATH、早期降下・捕捉、MCP高度とALT INTV、離陸・進入・復行出力、確定ルートのみによる指令 |
| UI／PWA | iPad相当キー操作、HOTFIX-001の全ページ座標、UI-002、Ver.3データ移行、PWAキャッシュ更新 |

`tests/vertical-navigation.test.cjs` と `tests/vertical-browser.test.cjs` がNo.4の計算・画面のケースを含む。

## 追加仕様 No.5

- 計算・状態の単体試験は `tests/navigation-monitor.test.cjs`。モード選択・受信抑止・空域RNP、航路のDTG、通過記録、風とTAS、UTCとRTA、代替先、距離刻みとオフセット幾何を含む。
- `tests/navigation-monitor-browser.test.cjs` はPROGRESS、便名制限、Flight Complete、手動RNP、PWAオフライン、NAV OPTIONS、手動選局、RTAステージとUplink、代替先、地図とEXEC／ERASEをiPad相当のブラウザーで検証する。
- HOTFIX-001・UI-002テストを継続。LSK／画面位置はChromiumとWebKitで測定。実機iPadホーム画面での起動は別途確認。
- No.5 の全スイートは67件通過、失敗・スキップともに0件。ChromiumとWebKitそれぞれで、iPad縦・横および2種類のSplit View幅において、登録59ページ・101表示のレイアウトを検証した。オフライン再起動、キャッシュ更新、Ver.3.0データ移行はChromiumで検証した。

## 追加仕様 No.6

| 機能 | 試験項目 |
|---|---|
| APPROACH REF | ACT滑走路／ILS、ft/m、G/S ON/OFFと色、候補・選択フォント、手入力重量とFLAP/SPD、0・5・20 kt、Flight Complete |
| NAV Reference | Permanent照会、未知点フォーム、共有容量、日付、一時／補足の保存と削除、IDENT、PWA再起動 |
| HOLD／FIX | HOLD AT、PPOS、14,000 ft、EXEC前後とFIX離脱、ABM、方位／円の交点、非交差、日付変更線、MOD転送、独立2ページ |
| ACARS／Messages | 国際線アクセス、Flight Plan LOAD／ERASE／EXEC、Winds受信・失敗、FIFO、優先割り込み・承認、両CDUの入力エラー分離とProgram Pin警報 |
| 回帰 | [Master Regression](MASTER_REGRESSION_TEST.md) |
