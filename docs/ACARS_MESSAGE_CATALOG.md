# ACARS-001 Message Catalog

Active Advisoryは既存FMCメッセージと別のキュー。6Rに優先順で1件表示し、選択は対象画面への遷移と当該Advisoryの解除を行う。参照元のメッセージを保存する。以下の順位は提供仕様に記載された順序。

| 順位 | Active Advisory | 対象／状態 |
|---|---|---|
| 1 | CONFIG | IDENT BLKを参照できる。構成不正の自動発生条件は未照合 |
| 2 | SELCAL | 操作未実装 |
| 3 | ATIS | ATS ATIS REVIEW |
| 4 | F-PLAN ACK RQRD | AOC FLT PLAN |
| 5 | RE-CLRNC ACK RQRD | 操作未実装 |
| 6 | W/B ACK RQRD | WT & BLNC |
| 7 | CLEAR MSG | 対応するInactive Advisoryを解除する内部処理。発生条件は未照合 |
| 8 | SPOT NR RECEIVED | ARRIVAL |
| 9 | INIT INCOMPLETE | INITIALIZE |
| 10 | FLT NR DISCREPANCY | INITIALIZE。発生条件は未照合 |
| 11 | ACK RQRD/FREE TEXT | FREE TEXT |
| 12 | MESSAGE RECEIVED | RCVD MESSAGE |

Inactive AdvisoryはLINK TEST SUCCESSFUL、UTC UPDATED、VOICE MODE、NO COMM、VHF IN PROG、SATCOM IN PROG、MESSAGE PRINTING、受信Free Text枠、INIT DATA RECEIVED、SELECT REJECT REASON、SELECT MSG ADDRESS、SELECT WX TYPE、SELECT LOG NO、ENTER FUEL & FL、ENTER STA/FIR、ENTER OOOI TIME、ENTER FREE TEXT、REQUIRED DATA MISSINGの順。未実装作動の順位は予約。VOICE MODEとNO COMMはリンク状態に従う。その他の一時表示は訓練用の10秒を使用する。

DATALINKのFAIL／VOICE／NO COMM／FULLはFMCの要求抑止。QUEUEDとACKDは送信処理と地上側確認。SEND ACKとAOC ACCEPTは乗員が開始する別のDownlink。受信確認や印刷でFMC Warningは発生しない。
