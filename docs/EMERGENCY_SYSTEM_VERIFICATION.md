# Ver.4.0.2 — HOTFIX-002～007 Verification Matrix

対象は提供されたHotfix仕様と既存Ver.4.0.1のシミュレーター。記載されているSG4 D17-04/06/11/24、F17-04/11、D18-01の原本・図面は参照できていない。提供仕様に明示された要件を実装し、独自計算をSIMULATED、実機照合待ちをUNVERIFIEDとして管理する。公開許可のない資料を同梱していない。

| ID | 仕様・参照 | 実装 | Verification | テスト |
|---|---|---|---|---|
| 002 | NORMAL／BOTH ON LでCDU 1/2はFMC 1、BOTH ON RでFMC 2。D17-11／F17-11 | `hardware.sources`、各CDUセッションの独立保持 | UNVERIFIED（提供仕様に基づき実装。SG原図の照合待ち） | 全3位置×両CDU、POS SHIFT、個別ソース |
| 002 | D18-01 Primary/Secondary故障 | 選択側不作動でFMC接続不可。Primary健全でPhysical Peer不作動時SINGLE FMC OPERATION。NORMALで警報要求。OP PROGRAM INVALIDは原因解消後に消去。CDUごとのCLRを保持 | UNVERIFIED（提供仕様に基づき実装。警報解除・切替過渡は原本照合待ち） | Primary/Peer、OFP、CLRと警報、回復 |
| 002 | ND、DFCS、A/T Interface | NDはCAPT/FO別のソース（NORMALは左/右、強制時は指定側）。DFCS、A/Tは独立したソース項目、訓練既定値はPrimary。NDで選択FMCの予測・位置・ANPを利用 | SIMULATED。正式なInterface割当はUNVERIFIED | CAPT/FOと強制、ND RNP、ソース反映 |
| 003 | D17-06 DME 1/2 | Power、Failure、Validityを独立評価。使用中の観測をNAV STATUSで強調。失敗中のInterrogatorはFAIL。両系統が有効な場合にのみDME測位候補を許可 | SIMULATED。単系統DMEの複数局測距能力・割当はUNVERIFIED | Single/Both FAIL、個別電源、NAV STATUS一致 |
| 004 | D17-06/24 GPS Integrity | 信号FAIL、検出劣化、未検出偏差を独立フラグで保持。正常／劣化報告の不確かさ、健全GPS選択、RNP超過判定を分離 | SIMULATED。実機GPS Integrity通知・ANP係数はUNVERIFIED | bias時のANP維持、検出時のANP増加、受信故障、ND警報と回復 |
| 005 | D17-24無線航法 | 観測距離とDME局位置、VOR方位、LOC偏差から球面交点を求める。ADIRUを曖昧解選択の事前推定とし、位置を補正する | SIMULATED。実機フィルターと測距幾何・閾値・係数はUNVERIFIED | DME/DME、DME/VOR、DME/LOC、交点なし、同局、日付変更線、POS SHIFT |
| 005 | GPS ONLY | ADIRUが未使用時のGPS単独フォールバックを`GPS ONLY (SIM)`、`trainingFallback`で区別 | SIMULATED | ADIRU失効、GPS失効、GPS-only精度 |
| 006 | D17-06 Radio Tuning | DME Auto Tuneと手動NAV選局を区別。A/Pの訓練用受信表示は既存仕様を維持し、FMC測位にはManual TuneのVOR/LOCだけを許可 | SIMULATED（受信モデル）。Manual Tuneの実機条件はUNVERIFIED | Manual/Auto/Procedural、VOR受信と更新範囲、LOC選択進入 |
| 006 | LOC Update | Airborne、ACT ILS進入と局の滑走路が一致、前方方位と進入Track、不確かさ、距離、AGLを評価 | SIMULATED。実機最終進入条件・距離・AltitudeはUNVERIFIED | 地上、高低度、反対方向、進入未選択、範囲外 |
| 007 | D17-04/F17-04 | 明示的Power Source表を使用しFMC1/CDU1をAC Standby Bus、FMC2/CDU2をAC Transfer Bus 2へ接続。旧保存キー継承 | UNVERIFIED（提供仕様に基づき実装。原図、その他LRUのATAと配線を照合待ち） | バス故障、別系統継続、個別電源、起動試験 |

## SIMULATEDの判断・計算範囲

- 受信範囲はDME最大200 NM、VOR最大130 NM（局分類と高度で制約）、LOC最大20 NM。FMC航法更新の暫定上限はDME/DME 200 NM、DME/VOR 25 NM、DME/LOC 10 NM。LOCの更新には選択されたILS進入、200～2500 ft AGL、進入側±12°および受信時のTrack条件±35°を使用する。10 NM・高度・角度の数値は訓練用暫定値であり、過去提供仕様のLOC最大20 NMは上限参照値として保持する。
- DMEは仮想受信機が生成する斜距離を使用し、記録の標高とADIRU高度がある場合は水平距離へ近似換算する。測距円の球面交点とRadial/LOC rayの交点は受信機の観測値から計算し、位置演算関数は真位置を直接参照しない。単系統DMEの能力未確認のため、SIMULATEDの更新条件は両Interrogator有効とする。
- DME/DMEの交差角は25～155°を許容する。ADIRUの推定不確かさと無線測位候補の不確かさからスカラー重みを決める。位置の曖昧解選択はADIRU推定位置に近い解を採用する。ノイズ・幾何・分散は訓練モデル。
- GPS信号が有効な場合は nominal 0.01 NM、detected degradation 0.85 NMを報告不確かさとして用いる。偏差注入は2 NM、正常時の訓練偏差は0.025 NM。未検出BiasとANPは独立。同時に複数のフラグが存在しても信号喪失が有効性を決定する。GPS-onlyのANP既定値は0.10 NM。これは実機の精度保証や95%統計を示す値ではない。
- 既存`localStorage["mcdu-v3"]`を拡張し、`busL/R`、`gpsBiasL/R`、既存経路、航法データ、故障履歴を維持する。`gpsDegradedL/R`、`dmeReceiverDcL/R`は新しい個別注入キー。

## 追加照合が必要な項目

D17-04/F17-04の電源原図、LRU別ATAの給電系統、D17-06のDME単系統測距能力、VOR/ILSのManual Tune条件・DME Auto Tune割当、LOC最終進入条件、D17-11/F17-11のFMC/ND/DFCS/A/T経路、D18-01の警報とメッセージ解除条件、D17-24の測位アルゴリズムとANP算出係数。実機原本と照合できた段階で該当行のVerification分類を更新する。

## Regression

新規 `tests/emergency-navigation.test.cjs` と `tests/emergency-navigation-browser.test.cjs`、既存 `tests/system.test.cjs`、`tests/navigation-monitor.test.cjs`、`tests/browser.test.cjs` の期待値を対象仕様に合わせる。PWAの更新資産には `navigation/radio-fix.js` を含め、キャッシュを4.10.0に更新する。

### 実施結果（2026-12-11）

| 範囲 | 最終結果 |
|---|---:|
| Node.jsロジック・単体 | 86/86 PASS |
| 既存ブラウザー回帰（FMC、PWA、航法、ND、EFIS／NAV、ACARS、性能、UI-002等） | 33/33 PASS |
| HOTFIX-001（Chromium geometry、WebKit geometry、タッチ入力） | 3/3 PASS |
| 新規ブラウザーHOTFIX（両CDU、FO NDのMAP、両DME FAIL、GPS IntegrityとRNP警報） | 2/2 PASS（修正後再実行） |
| 合計（重複再実行は除外） | 124/124 PASS |
| 実機iPad Safari／ホーム画面PWA、SG原本照合 | NOT TESTED |

ChromiumとLinux WebKit（Playwright）で、768×1024、1024×768、375×900、320×900の各画面幅について、103登録ページ・161表示状態の14行、12 LSKの中心差1 CSS px以内を確認した。既存PWAのキャッシュ更新、オフライン、保存データ移行、CDS BITE、Fault Injectionを含む回帰試験を実行した。新規試験の初回実行で操作パネルの開閉・ページアクセスを調整し、DME故障の重複表示を修正して再試験した。

本アプリは自主学習専用。実機の整備判定、運航判断、性能計算には使用しない。
