# ACARS-001 ページ実装台帳

| 画面 | 訓練機能 | 資料照合 |
|---|---|---|
| MENU／ACARS／ACARS MENU 1–3 | FMC・ACARS・装備済SATCOMの選択、保留、ページ復帰、Active Advisory | 実機LSKとACT／HLD／REQ遷移の装備差はUNVERIFIED |
| INITIALIZE | 便名・運航日、IATA／ICAO、登録、UTC要求、初期化応答と印刷 | AOM 5.20.17提供記述 |
| FLT PLAN／NXT FLT PLAN／FLT PLAN REJECT | Log選択、会社向けの応答と拒否理由送信 | NXT FLT PLANは同じ訓練操作、実機差はUNVERIFIED |
| WT & BLNC／WB REJECT | Log選択、同意・拒否、複数理由と行番号 | 実荷重の更新から独立 |
| WEATHER／NOTAM／ATIS/AEIS | METAR・TAF・滑走路状態、STA/FIR排他、自動METAR、仮想応答 | 更新周期・取消条件とAEISエリアは訓練用 |
| FREE TEXT | 21行編集、宛先、ACK REQ、別メッセージへのSEND ACK | 24文字×21行。1画面に最大2編集行を確保するページ配分はSIMULATED |
| ARRIVAL／OOOI SUMRY | ETA/FUEL、SPOT、OOOIの入力と記録、PRINT／REPORT | シミュレーターの離着陸信号と外部BLOCK OUT／IN |
| PIREP | 3ページで現況を参照、遭遇状況の手入力と局所レポート | 選択値・入力書式・全LSKはUNVERIFIED |
| RCVD MSG／SENT MSG／個別表示 | 通信記録、未読・印刷記録と送信最新20件、長文のページ送り | 古い送信記録は保存。CDUの表示件数から独立 |
| ATS MENU／ATS ATIS RQ／ATS ATIS REVIEW | 出発・到着・AEIS選択、合成応答、条件付き自動更新、全ページ閲覧、PRINT | 対象空港は訓練構成 |
| DEPART CLX RQ／ATS LOG | 2ページ、FMC便情報、備考、局所応答、ATIS除外ログ | ATS応答は架空の訓練メッセージ |
| LINK STATUS／SATCOM STATUS | VHF／SATCOMの設定・独立TESTと通信周波数入力 | NAV受信機から独立。電波・衛星条件はSIMULATED |
| ACARS STATUS／IDENT BLK／WRITE CONFIG | 構成の参照、編集、確認後の書込み | Software Versionは訓練用 |
| T/O DATA／L/D DATA | 訓練要求と計算データなしの応答 | 性能計算は未実装 |
| TECHNICAL／PAX WCHR／MEDICAL／AMB RQST／GTB | 台帳およびメニュー入口 | Function未実装。確認済み整備・連絡作動として扱わない |

[全LSK配置](ACARS_LSK_MATRIX.md)
