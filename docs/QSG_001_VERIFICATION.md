# Ver.5.4.0 QSG-001 実装・検証記録

`develop-v5` の比較元は `2e6581a55f42d6183da3b1b0ad9ee948a90c2924`。ATA27とInteriorを新設したため、5.3.0からマイナー版を更新した。各教材は独立起動し、他ATAからの信号を教材入力として受ける。

添付のQSG-001-S／Q、ATA29第8～12冊・登録座標・受入表、ATA24／ATA70–80／ATA21・36・75の増補PDF、Structure General第8～12冊を照合に用いた。受入結果の集計対象は今回の実行記録。アプリで配信する面板と観察図は実装内で描画する。

## 実装と証拠

`DOCUMENTED` は提供資料で確認した条件。`SIMULATED` は教材上の数値、力学、回路の抽象化。`UNVERIFIED` は適用機材または照合条件が残る項目。試験結果の `PASS` は記載した条件で実行した結果を示す。

| 教材・参照範囲 | DOCUMENTED として扱った条件 | SIMULATED／UNVERIFIED の範囲 | 実装と試験の場所 |
|---|---|---|---|
| ATA29 第8～12冊、QSG H29 | A/B EDP・EMDP構成、ポンプと合流の低圧分離、Standby制御、PTUのA駆動／B流体、R353保持、P7の発生原因別Ack。D本文／F図・RFの差を条件付きで選択 | 流量・圧力過渡は教材値。全面板と原図の重ね合わせ、Valve transit全角度、個別P/Nは未照合 | `modules/hydraulic-power/model.js`／`plates.js`／`app.js`。ATA29単体・ブラウザーとQSG試験。[受入ID別結果](QSG_001_VERIFICATION.csv) |
| ATA24 第8～12冊、E24 | AC系統・BTB・別系統のP13 Ground Service、AUX BATの装備分離、Meterの選択・空欄、SOURCE OFFとPhase CのTRANSFER BUS OFFの分離 | 遮断器過渡・全相測定、二種類のP19面板、充電温度曲線、全低圧・負荷遮断条件と整備BITEの完全一致は未照合。電流未入力の窓は空欄 | `modules/electric-power/model.mjs`／`modules/training-kit/panel-decks.mjs`。QSG独立選択・P13・メーター試験、ATA24ブラウザー回帰 |
| ATA36 第2・3・10・12冊、P36 | Isolation AUTOは4つのスイッチ位置で判定、DUAL BLEEDはBAVとIsolation実位置を参照、OVHT TESTは実過熱と独立。SG49運用制限を比較表示 | 圧力・流量は教材値。3系統全接点、保護閾値と全過渡の実機照合は未完了 | `modules/pneumatic-power/model.mjs`／`panel-decks.mjs`。QSGの16組合せ・5秒保持、WebKitの操作 |
| ATA21 第8・9・12冊 | 独立PACK、Standby Mixerの有効指令選択、Cabin Altitude Switch 2系統、Relief経路を分離 | 温度・与圧曲線、High Altitude Landing警報の全条件、Equipment Coolingの配線を教材範囲で近似 | `modules/air-conditioning/model.mjs`／`modules/training-kit/instruments.mjs`。QSGの有効性・与圧試験 |
| ATA75 第3・11・12冊 | T12のADIRU 5分、T25の有効測定平均、HPTACCの故障時指令と実位置、LPTのRVDTの区別 | EEC Schedule、実機BITEの全コード・履歴・消去条件は未確認。履歴は教材イベント | `modules/engine-air/model.mjs`。QSGとWebKitの選択・有効性 |
| ATA70–80 第8～12冊 | Start cutoutの55/56%、Approach Idleの15,500/19,000 ft、REV表示条件、EAUのFAULTS／RESET時間を出典別に管理 | エンジン・T/R各Halfの動きとEAU出力は教材モデル。油量・始動グラフ、着陸側警報全時間、全Interlock・実機EAUコードは未照合 | `modules/engine/model.mjs`／`panel-decks.mjs`。QSGのSG/AOM境界、EAUと故障記録 |
| Exterior Structure 第8～12冊、X00/X32/X33 | P5の11灯、P8のLock／AUTO UNLK、左右の窓加熱、-800/-800W、Position／Strobe／Beacon、Gear指令と実位置の分離 | Door／Windowの動きは学習用段階。全Doorの精密運動、荷重伝達、機番別外形、外灯点滅周期、Gear実作動は一部未実装・未照合 | `modules/structure-general/model.mjs`／`panel-decks.mjs`／`controller.mjs`。QSG・狭幅・独立起動試験 |
| Flight Control、F27-01～06 | A/BとStandby分離、Spoiler番号、TE正常／Alternate、LE Extendのみ、Speedbrakeの着陸条件、FCC Neutral Shiftの許可条件 | 舵角・速度は教材値。RTO、Manual Reversion、FSEU・UCM全作動は部分実装 | `modules/flight-control/model.mjs`。QSGの正常／Alternate電源経路、LE、AUTO Speedbrake |
| Interior、I25／I33／I35／I38 | DOM 165／INT 144席、Galley Load Shed、Fasten Seat Belt、非常灯と充電経路、PSU／LSU／ASU別の酸素要求 | Cabin位置・個別装備の設定、Oxygen起動入力、水・廃棄物は教材用。高度による全自動作動、給水・排水の完全回路は未実装 | `modules/interior/model.mjs`／`panel-decks.mjs`。QSGの電源・非常灯・選択展開試験 |

## 共通品質の確認範囲

| QSG-001-Q | 結果の範囲 |
|---|---|
| Q-01／Q-04／Q-15 | 8つの共通教材と独立ATA29をLauncherから起動し、履歴、重複起動、起動失敗時の再試行を試験。個々の操作の全エラー監査は未実施。 |
| Q-02／Q-03／Q-05／Q-08／Q-09／Q-13 | 指令と実位置、検出と故障Ack、教材Clockに依存する境界、保存バージョン移行を試験。各Controlの全Position・倍速・リセットの組合せは未実施。 |
| Q-06／Q-07／Q-10／Q-11 | 出典付き操作面と状態連動図を追加。ATA29の登録座標、狭幅と一部iPad寸法で試験。全図面の重ね合わせ・実機タッチは未実施。 |
| Q-12 | `5.4.0` のCache、訓練教材とMCDUのオフライン直起動、ATIS保存データ経路を回帰試験。ホーム画面からの実端末更新は未実施。 |
| Q-14 | ATA29の7件を含む系統教材の101演習を選択可能。新規6演習は共通教材へ追加。重要な分岐を自動確認。全操作を実施する人手の受入は未実施。 |

MCDU 100を基準にした相対点はN/Vを含むため保留。個別の試験実績と対象機種を以下に記録する。

## 今回の実行結果

Linux Cloud上のNode.js、Chromium、Playwright WebKitで2026-12-14（日本時間）に実行。再試験を重複集計せず、最終結果は **265件 PASS、FAIL 0**。

- Node.jsは188件PASS。うちQSGの追加試験16件で、ATA29の厳密境界、警報、各系統の指令・実状態、新教材、保存移行を確認した。
- ブラウザーは77件PASS。MCDU、ND、EFIS、NAV、Fault Injection、CDS BITE、ACARS、画面履歴、ATIS保存、PWA更新を含む。CDU配置はChromium／WebKitの各4画面サイズで、137登録ページ・200表示ずつを検査。単独実行したWebKit全ページ試験を含む。
- 一括試験中に追加したWindow HeatでExteriorの灯数が20から28に増え、開始時点の試験が1件失敗した。最終版の期待値と給電・側別の個別確認に更新し、再試験PASS。Flight Controlの舵面操作は、初期Pauseから教材時計を1秒進める操作を含めて再試験PASS。
- 追加のChromium確認で、1440×900、1024×768、768×1024、390×844の各サイズで9系統の面板を開いた。ページ全体の横はみ出し、JS例外、HTTPエラーは0件。ATA29の狭幅面板内は横スクロールを許容する。
- ATA29の受入CSVは34条件。20件PASS、14件PARTIAL。iPad／iPhone実機、ホーム画面PWA、寸法を使った全原図比較、実機または機番固有の挙動は未確認。
