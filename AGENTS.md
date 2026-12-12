# B737-MCDU 開発ルール

- Ver.5.0.x 開発・コミット・Push は `develop-v5` のみ。develop-v4 と main の変更・Push・Merge は禁止。
- Ver.3.0 の筐体、キー、CDU 操作、CDS BITE、既存の Fault Injection、PWA オフライン動作を回帰確認する。
- 各機能の根拠を DOCUMENTED、SIMULATED、UNVERIFIED で明示する。非公開 OFP や実機ロジックの完全再現を主張しない。
- 公開・再配布が許された航法データを使い、出典、版、有効日、範囲を記録する。未収録地点・手順の座標や内容を生成しない。
- 航法センサー、真位置、FMC の推定位置、Active と MOD のルートを区別する。
- スクリプトやデータを追加したら Service Worker の資産一覧とキャッシュ版を更新する。テストは TEST_CASES.md に従う。
- 実機運航、飛行計画、整備の判断に使用できない訓練用シミュレーターとする。

- CDU のアドレスは `config/cdu-page-spec.json` を更新する。変更後は `python3 tools/build-cdu-config.py` でブラウザー資産とマトリックスを再生成する。
- D18-01～05 の DOCUMENTED は提供文の範囲。SG4 原本の照合状況と既存の SIMULATED / UNVERIFIED 作動を分けて記録する。予約済み LSK に資料なしで実機仕様を割り当てない。
- CDU の試験と資料要件は `docs/CDU_TEST_CASES.md` と `docs/CDU_VERIFICATION_MATRIX.md` に記録する。

- D18-11～15 の DOCUMENTED は追加仕様 No.3 の提供文の範囲。F18-11～15 の配置と OEM の性能計算は未照合。書式・表示条件・状態の改修は CDU の定義とテストへ反映する。
- 性能の質量は kg、温度は °C を正本とする。合成予測、手入力データ、ローカル ACARS を識別する。飛行計画・離陸性能の実計算に使える V-Speed、N1、トリムを仮定しない。
- 模擬 ACARS はブラウザー内に閉じる。受信状態、承認と失効、EXEC を別々に管理する。

- No.4のD17-25～27とD18-16～18のDOCUMENTEDは提供文の範囲。F18-16～18の全LSK位置と実機VNAV／性能係数はUNVERIFIEDとして記録する。

- No.5のD17-24／D18-19～24でDOCUMENTEDとした項目は提供仕様の範囲。F18の桁位置、航法精度モデル、オフセット移行、進入メタデータの未収録を明記する。気象とRTAの模擬ACARSはローカルの訓練データを使用する。
- No.6のD18-25～32のDOCUMENTEDは提供仕様に基づく。F18の実機書式、HOLDの保護空域、G/S捕捉、実機VREF、警報の実機解除条件は未照合。補足・一時航法を公的DBに連結して永続変更しない。
- ND-001は共有FMC、単一時計、CDSのソフトウェアバスを使う。SG3／4提供文の範囲のみDOCUMENTEDとし、APP／VOR全シンボル、ARINC 429、実機警報遅延等を未照合として記録する。
- No.8はNDとEFIS、NAV、輝度操作を別部品として管理する。F図、受信範囲、VOR BITE時間の資料照合状況と、FAA NASR・OurAirportsの追加データをNo.8仕様書に記録する。
- No.9のACARSはアプリ内の地上局だけを使用し、会社のACCEPTとFMCのEXECを分離する。CDUの色・フォントは共通Rendererを使う。ACARSのLSKを変更したら `node tools/build-acars-config.cjs` の後で `python3 tools/build-cdu-config.py` を実行する。

- HOTFIX-002～007では両CDUのPrimary FMC参照、個別Interface Source、DME Power/Failure、GPS Integrity、Component別電源を区別する。測距による位置演算および未確認LOC条件はSIMULATED。検証状況は`docs/EMERGENCY_SYSTEM_VERIFICATION.md`で管理する。

- No.10はFDAU/ACMS、ADIRS、BITE、Printerを独立状態で管理する。未確認の実機閾値・Word Mapping・故障コード・試験SequenceはUNVERIFIED。ATISの外部Providerには利用承認が必要。

- ATIS-002は手動更新DatasetとOffline記録を使用する。実ATIS全文を公開するには保存・再配布許可の根拠を必要とし、未取得の原文を生成しない。Private Importは端末内のIndexedDBへ保存。

- 5.0.1 updates only develop-v5. No.10-1 supplied text and MSU drawing supersede old FAST timer/ADIRS assumptions. Independent clock-based IR/ADR state, status code and power model; F01 diagrams, exact thresholds, and actual recovery sequences remain UNVERIFIED. ATIS release gate requires 49 approved real-text airport records and evidence of all actual service types; no unlicensed publication.

- 5.1.0 RC4: No.11 Launcher, MSU Emergency, No.10-2 ISDU changes are tracked separately. Original `assets/adirs/ADIRS_MSU_reference.svg` is byte-preserved; regenerate embedding with `python3 tools/build-msu-svg.py`. Do not edit original. Keep No.10-2 individual-field ENT / Both ADIRU receipt separate from ISDU display-side selection; exact TEST sequence remains UNVERIFIED.

- RC5 regression: Keep the UI-002 hardware-relative 42/54/275 CSS px display/title/scratchpad insets, even with the external No.11 launcher header. Screen transition completion is independent of the simulation clock. POS INIT 5R in ATT uses a dynamic heading field; never write an ATT heading into `pos.irs` coordinates.

- 版番号は大型変更でX、新規ATA等の中型変更でY、修正パッチでZを上げる。ATA29はVer.5.2.0。専用入口と保存キーを使用し、実機図の重ね合わせ・端末試験・境界値は未実施の場合に明記する。
