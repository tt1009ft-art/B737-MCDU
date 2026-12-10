# 変更履歴

## Ver.4.0

- 世界の空港を 22,953 件に拡充。IATA の3文字コードと ICAO の4文字コードで検索でき、POS INIT・RTE・FIX INFO で対応コードを確認可能。到着空港を両方のコードで指定した場合は、同じ空港が末尾に重複しないようにした。
- Ver.3.0 の MCDU 筐体、物理キー風の操作、性能入力、CDS BITE、Fault Injection、FMC ソース切り替えを継承。
- OurAirports の 2026-12-10 UTC スナップショットと Natural Earth の世界地図を同梱。
- 地図と数値入力による仮想機体設定、GPS／IRS／FMC の連動、FMC の測位ソース表示を追加。
- POS INIT、POS REF、RTE、LEGS、PROGRESS、FIX INFO を更新し、大圏距離、真方位、UTC ETA、符号付き Cross Track Error を追加。
- FMC 故障でメニューに戻った場合に編集中のルートと EXEC 状態が食い違う問題を修正。空の経由地点に DELETE を適用しても編集状態を生成しないよう修正。電源投入時の自己診断中に Air / Ground を変更しても起動が完了するよう修正。
- PWA のオフライン対象に地図と航法データを追加し、起動 URL と既存の端末内データを引き継ぎ。キャッシュはアプリの公開パスごとに管理。
- 航法演算、ルートの編集と実行、測位ソースの切り替え、CDS BITE、オフライン再起動の回帰テストを追加。
