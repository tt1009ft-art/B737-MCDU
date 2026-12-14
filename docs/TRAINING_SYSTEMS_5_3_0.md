# Ver.5.3.0 システム学習モジュール

B737-800 Training Simulator · develop-v5 · 2026-12-14 JST

## 起動と操作

表紙から Training Menu を開く。02 Electric Power、03 Pneumatic Power、05 Exterior、08 Air Conditioning、09 Engine Bleed Air、10 Engineを追加。既存01～07のカード番号を継承した。Engine仕様とATA21/36/75仕様が番号08を指定していたため、08をATA21、09をATA75、10をEngineに割り当てた。「Engine Bleed Air」はATA75のカード名。機体への抽気供給は03、EECとServo Fuelによるエンジン内部の空気制御は09で扱う。

各モジュールに学習、パネル、系統・構成、演習、根拠、専用の直接起動URLがある。起動時の時計は停止。入力グループの「適用」で教材入力を確定する。時間指定は秒表示のほか、停止中に1 ms単位で送れる。実行時は画面を離れると教材時刻を停止する。演習を開くと独立した課題用初期状態を読み込み、終了で自由学習に戻る。

| カード | モデル | 収録した演習 | 主な観察点 |
|---|---|---:|---|
| 02 Electric Power | ATA 24 | 22 | GPU／P13、IDG、APU、EPC／APB／GCB／BTB、TRU／R9／R622・Battery Standby、保護・負荷 |
| 03 Pneumatic Power | ATA 36 | 6 | 5th／9th、BAR／PRSOV、Isolation、APU／Ground、Duct二針、Bleed Trip、漏洩と検出 |
| 05 Exterior | ATA 00・50–57 | 18 | 座標・Zone・材料・荷重経路、Door／Window段階、Flight Lock、PSEU、模擬Access、差圧Panel |
| 08 Air Conditioning | ATA 21 | 14 | Pack Flow、Mix／Zone、Recirc、Equipment／Smoke、CPC、Outflow、差圧・Cabin警報 |
| 09 Engine Bleed Air | ATA 75 | 5 | HPTACC、LPTACC、VSV、VBV、TBV、Servo・A/B Feedback |
| 10 Engine | ATA 70–80 | 23 | 両Engine、始動、EEC、点火・燃料、Oil／REV／EAU、計器、駆動と機体境界 |

## 状態の境界

共通コードは画面、Clock、入力の確定、保存、観察点の描画を扱う。各モジュールの `model.mjs` が独自の入力、実位置、Latch、採点と出力を所有する。ATA 24／21／36／75とEngineは個別IndexedDBを使用し、同一transactionで既存の記録を照合してから保存する。Exteriorは専用localStorage記録。いずれもMCDU、ATA29、ATISの保存先から独立する。

他Systemとの関係は電源、信号、機械駆動・空気・油圧・燃料などのローカル教材入力で再現する。既存MCDUや別モジュールを同時起動する必要はない。Launcherは同一オリジンのiframeを遅延生成し、起動通知、画面の表示状態とMenu復帰を管理する。Service Workerは各入口、モデル、図、共通スタイルをVer.5.3.0の事前キャッシュ対象に含む。

## PDF 29冊の反映先

各冊の参照台帳を採用した。アプリの観測点は対応するSG頁や参照IDを記載する。技術資料の図版・画像・ページの複製は配布資産に含めていない。

| 資料 | 反映した要素 |
|---|---|
| ATA70-80_01_Scope_and_Launch | 左右Engine、独立起動、初回状態、専用DB |
| ATA70-80_02_Panels_and_Controls | P5始動、P10 Lever、P2選択、CDSのN1／EGT・二次指示 |
| ATA70-80_03_Components_and_Connections | Fan Case、Mount、Rotor、AGB、FMV、油路、T/R構成 |
| ATA70-80_04_Normal_Operation | N2 15/25/55%、点火、Idle、T/Rの指令・Half・Interlock |
| ATA70-80_05_Interfaces | AC／DC、Pneumatic、Hydraulic A/B／Standby、燃料、FCC／RA、DEU境界 |
| ATA70-80_06_Faults_and_Indications | Wet/Hot、PT Alternate、EAU、Fuel DP、Oil、AVM |
| ATA70-80_07_Exercises_and_Acceptance | E01–E23の課題識別子、教材プリセット、代表観測 |
| ATA24_01_Scope_and_Launch | 02入口、地上・無給電、専用DB |
| ATA24_02_Panels_and_Controls | P5-13・P5-5・P5-4、P13/P19、計器と表示 |
| ATA24_03_Components_and_Connections | CSD・GCU、発電源とBreaker、TRU、Battery、Inverter |
| ATA24_04_Normal_Operation | Last Selection、Auto Transfer、TRU3充電経路、K1/K2、Standby |
| ATA24_05_System_Interfaces | DEU RTL、Engine駆動・Fire、GPU/APU/Autoland、負荷境界 |
| ATA24_06_Faults_and_Indications | 電圧・周波数・過電流・差動の時間判定、接点固着、BAT DISCHARGE、TR UNIT |
| ATA24_07_Exercises_and_Acceptance | E01–E22の課題識別子、教材プリセット、代表観測 |
| ATA21_36_75_01_Module_Contract | 3つの入口と独立DB・時計、初期プリセット |
| ATA21_36_75_02_Panels_and_Controls | P5-10、P5-17、P5-6、EQUIP COOLING、EEC入力 |
| ATA21_36_75_03_Components_and_Schematics | ACM／除湿、Trim／OEV、左右Manifold、Servo／LVDT系統図 |
| ATA21_36_75_04_Normal_Operation | Pack公称流量、Cabin Phase、抽気Stage、HPTACC/VSV/TBV |
| ATA21_36_75_05_System_Interfaces | PSEU、ATA24給電、Engine/APU、FireとAnti-Ice、ADIRU・EEC端点 |
| ATA21_36_75_06_Faults_and_Indications | Pack/Zone Trip、CPC/Horn、Bleed Trip、Duct漏洩、Servo・Feedback不一致 |
| ATA21_36_75_07_Training_and_Acceptance | E21-01–14、E36-01–06、E75-01–05の課題と代表観測 |
| Structure_General_01_Module_and_Launch | 05 Exterior、別Document、独立Clockと保存 |
| Structure_General_02_Screens_and_Controls | 機体図、P5/P8表示、DoorとNo.2 Window、模擬Access |
| Structure_General_03_Structure_and_Load_Paths | STA／BL／WL、8 Major Zone、材料、胴体・Pylon・尾翼・窓・翼 |
| Structure_General_04_Normal_Operation | Door段階、Flight Lock、Caution、Release Panel |
| Structure_General_05_System_Interfaces | Air/Ground、TRA/N2、R737/R738、給電、差圧・Heat |
| Structure_General_06_Abnormal_Operation | ラッチ検出、EQUIP、Lock不一致、PSEU、Pane Fail-Safe、Section 48 |
| Structure_General_07_Exercises_and_Acceptance | E01–E18の課題識別子、教材プリセット、代表観測 |
| Structure_General_08 | pp.1–6のGuide・Latch・Stop／ヒンジ・非常出口、pp.7–8のFlight LockとWarning、pp.9–16のEntry・Cowl観察内容を補助参照 |

## 検証の範囲

DOCUMENTEDは提供仕様書に出典が明示された構造、回路、信号、確認済み閾値。SIMULATEDは初期状態、教材の動特性、図・操作面、外部入力、代表結果の採点。UNVERIFIEDは機番別Effectivity、AOM指定版の照合、実機応答、公差、未確認の同時故障を含む。

収録した88演習は、各PDFの識別子に対応するプリセットと代表条件の判定。全サブケースを逐次採点する実装や全手順の実行試験は未完了。面板は操作と観測を組み合わせた教材ビューで、原図どおりの正面配置・操作荷重・全BITE表示は未確認。ATA24の相・接点・Load Shedは代表状態モデル、ATA21のCPC過渡・Pack制御とATA75／Engineの制御曲線は近似。Exteriorの図は荷重経路の識別用で、寸法の採寸・構造解析・修理可否の判定は対象外。

### 自動試験

- Node.jsの単体・統合試験172件に合格。6モジュールの88プリセットと代表的な動作、保存とService Worker資産の境界を確認した。
- ChromiumとLinux WebKitによる新規・関連回帰25件に合格。Chromiumで新規6モジュールとATA29・MCDUのオフライン起動を確認した。Linux WebKitで新規モジュールの表示・操作を確認し、配信元を遮断した後にカバーからMCDUとPneumatic Powerを起動した。
- 全回帰の初回一括実行は246件中243件合格。Linux WebKitのFIXオフライン復元と全画面HOTFIX-001計測は単独実行で追加合格。全画面計測はChromiumとLinux WebKitで137ページ・200表示を対象に14行表示とLSK位置を確認した。
- Chromiumの旧版からのPWA更新は、条件によって新Workerの有効化後に旧画面を返す。Ver.5.2.0以前から追跡している事象。 [ATA29の検証記録](ATA29_VERIFICATION.md)
- iPad／iPhone実機とホーム画面からの起動、原図との寸法比較は未試験。
