# B737-MCDU 開発ルール

- 開発・コミット・Push は `develop-v4` のみ。main の変更・Push・Merge は禁止。
- Ver.3.0 の筐体、キー、CDU 操作、CDS BITE、既存の Fault Injection、PWA オフライン動作を回帰確認する。
- 各機能の根拠を DOCUMENTED、SIMULATED、UNVERIFIED で明示する。非公開 OFP や実機ロジックの完全再現を主張しない。
- 公開・再配布が許された航法データを使い、出典、版、有効日、範囲を記録する。未収録地点・手順の座標や内容を生成しない。
- 航法センサー、真位置、FMC の推定位置、Active と MOD のルートを区別する。
- スクリプトやデータを追加したら Service Worker の資産一覧とキャッシュ版を更新する。テストは TEST_CASES.md に従う。
- 実機運航、飛行計画、整備の判断に使用できない訓練用シミュレーターとする。

- CDU のアドレスは `config/cdu-page-spec.json` を更新する。変更後は `python3 tools/build-cdu-config.py` でブラウザー資産とマトリックスを再生成する。
- D18-01～05 の DOCUMENTED は提供文の範囲。SG4 原本の照合状況と既存の SIMULATED / UNVERIFIED 作動を分けて記録する。予約済み LSK に資料なしで実機仕様を割り当てない。
- CDU の試験と資料要件は `docs/CDU_TEST_CASES.md` と `docs/CDU_VERIFICATION_MATRIX.md` に記録する。
