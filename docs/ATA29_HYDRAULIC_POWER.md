# ATA 29 Hydraulic Power

Ver.5.2.0 · develop-v5 · 添付分冊 Rev.3.0 および統合仕様 Rev.2.0

## 起動と操作

表紙から **Training Menu → 01 Hydraulic Power** を開く。独立入口は `modules/hydraulic-power/index.html`。初回は地上・正常、SYS未選択。P2のSYSを押すとA/BのQTY、PRESS、RFが表示され、再押下で閉じる。訓練設定で地上／空中、給電、機械入力、センサ、故障を変更できる。系統図ではノードまたは観測点一覧から圧力、給電、指令、Valve実位置をたどる。演習E1～E7の進行点と自由操作を独立して保存する。

| 面板 | 操作・表示 |
|---|---|
| P5 Hydraulic | ENG 1 / ELEC 2 / ELEC 1 / ENG 2の順。各LOW PRESSUREと電動ポンプごとのOVERHEAT |
| P5 Flight Control | A/BそれぞれのGuardとSwitch、両LOW PRESSURE、Standbyの3灯、Alternate Flaps MasterとPosition |
| P7 | 左FLT CONT、右HYD、両端のMASTER CAUTION。保持中の要因を個別に処理 |
| P2 / SYS | ENG・SYS・C/Rの位置関係。通常Lower DU、訓練入力がINBD MFDならInboard DU。同じA/B計測値を使用 |

DOWNは押下中だけTE伸展を要求し、ポインター解除・キャンセル・領域外移動・キーボード解除・画面離脱でOFFへ戻す。K3はARMの間保持する。UPは保持操作。Standby圧とPTU状態は教材の観測点で確認する。P2のN1 SET、SPD REF、AUTO BRAKEなどは配置参照。

## モデルと出典

| 分類 | 対象 | 適用範囲 |
|---|---|---|
| DOCUMENTED | 29-09 D1-04、29-10 D2-05／D2-16／F2-10／F2-17 | Reservoir HeadとFluid、A/BのPump電源と供給、逆止弁、左T/R分岐、Cartと補給 |
| DOCUMENTED | 29-22 D3-06／F3-09／F3-10／F3-12、27-21 D3-09、AOM 9.10.1 | Standby要求の合成、K3、Rudder・LE・T/Rの独立経路、FFM、代替フラップの操作 |
| DOCUMENTED | 29-25 D3-15／D3-16／F3-17、32-31 D03-06、32-51 D08-08、78-34 D4-13 | S855の検知点、PTUの継続判定と保持、A駆動・B底部吸込み・LE局所加圧、Gear Transfer、NWS、T/R Shuttle |
| DOCUMENTED | 29-30 D4-04～D4-13、31-62 F06-45／F09-10、AOM 13.10 | ポンプ低圧のヒステリシス、過熱の独立接点、SYS欠測と出力先、P7のカテゴリ |
| SIMULATED | 定常圧、需要、残圧、熱、漏れ、流量 | 並列の供給圧を加算せず最大の有効圧を使う。EDPの閉じ込め圧は条件付き10 psi/s、Reservoir Air漏れは3 psi/s。電動ポンプのみの高需要例は1,100 psi。A/Bの量指示は資料中の対応点を線形補間。Standbyは3.6 galを100%とする教材尺度 |
| SIMULATED | 局所漏れとVolume Fuse | LEの教材閉止量310 in³、流量2.1 gpm。T/Rは175 in³、教材漏れ流量1.5 gpm。該当漏れ中の通過量を積算し、別経路へ波及させない。故障解除とFuse Resetを分ける |
| SIMULATED | 時計、データの有効性、描画、Caution確認 | 表示中だけ独立時計を進める。給電や接点が不明な場合は条件付きで不明を伝播。各表示の測定点・指令・有効性を同一revisionから生成 |
| UNVERIFIED | U01・U03・U04 | 60 kt、1,300 psi、3,600 psi、2,350 psi、50% N2、21%、125 psiなどの境界と一部給電経路の機番差。採用した比較式はアプリの「根拠」タブに記載 |
| UNVERIFIED | U02・U05・U07 | RFの76%とSG/AOM適用条件差、Leak終点、過渡特性、Motor過熱復帰の記載差。RF教材表示とAOM照合値を系統図で個別表示 |
| UNVERIFIED | U06・U08 | P7 Recall、復電順、実機パネルの寸法と機番別構成、Guardの立体形状。提供図は銘板と配置の照合に使用 |

DOCUMENTEDはユーザー提供の分冊に記載された出典と作動に基づく。今回の資料照合は分冊本文・提供画像の範囲。参考図、技術原本、運航データの再配布は成果物の範囲外。モジュールは自主学習用。

## 構成

- `model.js`は純粋な入力更新・時間進行・表示用Snapshotを提供する。機体条件の不明は教材入力で設定できる。供給先はsource・圧力・利用可否・Valve actual・validityとrevisionを共有する。
- `session.js`は演習の開始条件、採点、保存Schemaを所有する。未対応版、破損データ、別画面の新しい保存を保護する。DOWNは保存時に中立化し、K3は保持する。
- `app.js`は独立時計、描画、入力、専用保存キー `b737.training.ata29.v1` を管理する。PSEU、AACU、ATA24の電源等はローカルの訓練入力から受け取る。
- `schematic.js`は加圧、リターン、共通軸、空気・制御を描画する。圧力と供給可否は同じモデルから取得する。
- Launcherは遅延iframe、親子の画面制御、戻る／進む、起動エラーからの再試行を管理する。MCDU、ATA29、ATISはそれぞれ独立した保存を持つ。Service Workerのアプリ版は5.2.0。

試験結果は [ATA 29検証表](ATA29_VERIFICATION.md) を参照。
