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
