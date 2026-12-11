# SYSTEM ARCHITECTURE

## 対象と根拠

- **SIMULATED** — 737-800 MCDU / FMC の学習用 PWA。ATA 34-61 を開発上の対象にし、Ver.3.0 の筐体、キー配置、LSK、スクラッチパッド、CDS 診断の操作を継承する。
- **UNVERIFIED** — 実機の OFP、バス通信、冗長化タイミング、ディスプレイ間同期、FMC の内部判断との一致。独自シミュレーションとして扱う。
- **DOCUMENTED** — 収録した公開データの定義・区分は配布元の記載に従う。出典と範囲は [NAVIGATION.md](NAVIGATION.md) に記す。

## 構成

| 区分 | コンポーネント | 実装と入出力 |
|---|---|---|
| SIMULATED | Electrical Power | `systems/hardware.js`。Component別の電源表でAC Standby Bus／AC Transfer Bus 2を評価。バス故障、個別電源喪失、起動テストを分離 |
| SIMULATED | FMC 1 / FMC 2 | `systems/hardware.js` と `systems/navigation-system.js`。各計算機の電源・状態と推定位置を個別評価。`navigation/radio-fix.js` で測定値から位置を求め補正 |
| SIMULATED | CDU 1 / CDU 2 | `app.js` の独立 CDU セッション。共有筐体を選択。ページ、サブシステム、スクラッチパッド、エラー、ページ番号は各セッションに保持 |
| SIMULATED | FMC Source Select | `systems/hardware.js`。NORMAL／BOTH ON Lは両CDUがFMC 1、BOTH ON Rは両CDUがFMC 2。物理CDUの選択と分離 |
| SIMULATED | GPS L/R・ADIRU L/R | `systems/navigation-system.js`。左右位置・受信状態・故障・ドリフトを個別評価。POS INIT の座標は共通入力 |
| SIMULATED | Virtual Aircraft / Clock | `flight.js`、`systems/clock.js`。真位置と加速・一時停止可能な UTC シミュレーション時刻を提供 |
| SIMULATED | Radio Navigation | `systems/radio.js`。DME・VOR・LOC の候補、範囲、幾何条件、Inhibit を評価 |
| SIMULATED | Navigation Database | `systems/nav-database.js`。ID 検索とデータ型別カタログを提供 |
| SIMULATED | Performance Engine | `systems/performance.js`。入力設定、制約、上限から表示用目標値を算出 |
| SIMULATED | Flight Plan / Transactions | `systems/flight-plan.js`。INACTIVE、MOD、ACT を分離し、検証後に EXEC で反映 |
| SIMULATED | LNAV / VNAV | `systems/guidance.js`。適格性と状態遷移を管理し、制御系への参照値を生成 |
| SIMULATED | CDS / DFCS / Autothrottle | `systems/interfaces.js` と従来の DU 表示。接続状態、ガイダンス、表示用目標を公開 |
| SIMULATED | Maintenance BITE / Fault Injection | `systems/maintenance.js`、`systems/fault-injection.js`。試験条件、結果、履歴、独立故障を管理 |
| SIMULATED | CDU Registry | `systems/page-registry.js` と各ページモジュール。画面は共通状態と各 CDU のセッションから組み立てる |

FMC 位置、CDU、GPS、ADIRU、左右電源、無線、CDS、BITE には個別の `power`、`failure`、`validity`、`dataStatus` を持つ。ND、DFCS、Autothrottleのソースは個別のInterface Routingとして保持し、選択物理CDUに依存させない。各Interfaceの詳細な実機切替条件はUNVERIFIED。ソフトウェア機能は独立計算モジュールであり、航法 DB、性能、ルート管理、ガイダンスの専用電源や個別故障スイッチは未実装。

## 状態の流れ

`app.js` が DOM 入力と保存状態を管理し、真位置 → センサー → 各 FMC の解 → Primary FMCと各Interfaceのソース選択 → Active Routeに対するGuidance・Prediction → CDU/外部インターフェイスという順で評価する。MOD ルートと未 EXEC の設定は編集画面に表示し、Active Guidance への供給はコミット後に切り替える。左右 FMC のルートデータはこのリリースでは共通で、実機の Crossfill プロトコルを模擬するものではない。

保存先は同じオリジンの `localStorage["mcdu-v3"]`。旧版のルート、性能、位置入力、故障履歴と互換性を保つ。未確定の MOD と設定トランザクションは起動時に破棄する。Service Worker はスコープ別に全スクリプトと同梱データを事前キャッシュする。

**UNVERIFIED / 未実装** — 個別バスの実機電気シーケンス、FMC ごとの独立した Route Copy/Crossfill、実機相当の DFCS/A/T 閉ループ制御、実機 CDU 2 の同時並列表示。iPad 実機 Safari は未検証。

## HOTFIX-002～007（Ver.4.0.2）

FMC/CDUの電源表とソース選択、DMEの独立したPower/Failure/Validity、GPS Integrity、観測値を使う航法位置補正については [Emergency System Verification](docs/EMERGENCY_SYSTEM_VERIFICATION.md) に根拠と試験を記録する。旧 `busL/busR` と `gpsBiasL/R` の保存キーを維持し、新規の故障キーを追加する。

## No.10-1 (5.0.1 RC1)
Independent ISDU and MSU UI consume `systems/adirs/msu.js` and `systems/adirs/isdu.js`. Dual AC/DC supply, IR and ADR state, clock-based alignment and source-tagged position entry feed the common snapshot. Software signal output bus, ND HDG/TRK, FMC update, FDAU/ACMS, BITE and caution use this snapshot. See [No.10-1](docs/SPECIFICATION_NO_10_1.md). Public ATIS license and collection metadata are independent from app revision; hashes and approval gate protect offline dataset installs.

### RC4 — ISDU command bus
`isdu.js` owns display selection and editing only. `msu.js` owns per-ADIRU command eligibility, alignment epochs, field receipt and history. App supplies the shared clock, separate source/validity records, and test discrete. No parallel navigation or communication engine. See [No.10-2](docs/SPECIFICATION_NO_10_2_ISDU.md).
