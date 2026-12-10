# ACARS-001 — B737-800 MCDU Simulator

MENU 2LからACARSを開く。AOC JALのメニューは3ページ。ATSは独立メニュー。SATCOMを訓練構成で装備した場合は、専用の表示とTESTを使用できる。ACMSの実装は将来対象。TECHNICALの入口は資料確認待ち。

既存のCDU Rendererが14行、文字色、フォント、12個のLSK、Scratchpadを描画する。記号による選択と既存のLarge／Smallを使用する。ACARS Training ConfigurationとVirtual PrinterはCDU筐体の外に置く。ACARS MESSAGEとCALLの表示先は訓練用Annunciation。FMC WarningとMSGのキューから独立する。

ACARS状態は既存のローカルACARS記録の中に追加した。Management Unit、外部設定、仮想VHF／SATCOM、送受信、地上確認、乗員確認、プリンターの状態を個別に保持する。Datalinkの時限処理には端末の経過時刻、表示される送受信・OOOIの記録には共有のシミュレーションUTCを用いる。航空機通信網、航空会社、ATC、衛星回線を使用する通信処理は実装していない。

## 根拠と未照合範囲

| 区分 | 内容 |
|---|---|
| DOCUMENTED（提供仕様） | ACARSメニューの項目、6R Active Advisory、優先順、4桁便名、FREE TEXTの24文字×21行、送信履歴の20件、ATISのOPEN／VIEWED、OOOI経過時間、ACARSとFMCの独立した承認 |
| DOCUMENTED（提供仕様） | FMC COMMの装備条件、FLT PLANのLOAD／ACTIVATE／EXEC、WINDSのLOAD／EXEC／ERASE、DELの1秒長押しと30秒無操作の区別 |
| SIMULATED | 仮想局、通信時間・可否、手動注入、リンクTEST、位置・便情報・風・気象・ATS応答、セッション保留、OOOI、プリンター、データの検証と復元 |
| UNVERIFIED | AOMとSG4の原本・図面、全LSKの正確な位置、選択記号、実機の通信プロトコル、地上ACK時点とPriorityの装備差、実際のCALL・プリンター条件、全AOC入力、ADIRUとSATCOMの関連、ACMS接続 |
| UNVERIFIED／未実装 | TECHNICAL、PAX WCHR、MEDICAL、AMB RQST、GTBの手順。T/O DATAとL/D DATAは訓練要求と「計算データなし」の応答。AEISの実運用エリアコード、SELCAL・再クリアランスの操作画面・実機OOOI検知条件 |

参照範囲は依頼文に記載された B737 SG4 ATA 34-61 D18-31／32、AOM（2023-04-01）5.20.15～18／5.30.1／11.33.3～5、ACMS SIM の画面・色に関する説明。原本の図面、実際の運航データ、非公開資料を同梱していない。

[ページ実装台帳](ACARS_PAGE_REGISTRY.md) · [全LSK配置](ACARS_LSK_MATRIX.md) · [メッセージ](ACARS_MESSAGE_CATALOG.md) · [FMCインターフェース](ACARS_FMC_INTERFACE.md) · [試験項目](ACARS_TEST_CASES.md)

本アプリは非認定の学習用シミュレーター。実機運航、航空管制通信、整備判断、性能計算には使用しない。
