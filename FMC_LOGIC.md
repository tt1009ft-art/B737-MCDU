# FMC LOGIC

## SIMULATED — ルートと EXEC

| 状態 | 入力 | 結果 |
|---|---|---|
| INACTIVE | ORIGIN / DEST、経由点、滑走路など | 未確定のルートを編集する |
| INACTIVE | ACTIVATE、必須空港入力済み | MOD を生成して EXEC ランプを点灯 |
| ACT | 編集 | Active を複製し MOD を編集 |
| MOD | EXEC | 必須入力と全トランザクションを検証してから Active に反映 |
| MOD | ERASE | MOD と保留中の設定を破棄 |
| 任意 | ALTN DEST / LATERAL OFFSET / POS SHIFT | 保留し EXEC 後に有効化。各画面の CANCEL は対象設定を取消 |

ルートの経由点と順序が変わった場合はアクティブ区間を先頭から再開する。SID/STAR・滑走路・進入入力はルート属性。LEGS の `DISCO` は Route Discontinuity として登録し、手動または自動のシーケンシングを停止させる。CLR/DEL で取り消せる。見つからない地点は既存ルート入力との互換のため保持できるが、該当区間の計算と案内資格を失う。

RTE 2 の VIA は、直前地点と直後地点が同じ航空路上の収録済み隣接区間である場合にのみ航空路を登録できる。LEGS の制約書式は `250/FL180A`、`/10000B` など。会社ルートは明示的に SAVE ACTIVE した端末内のルートを LOAD MOD で読み込み、EXEC で確定する。

## SIMULATED — 性能とガイダンス

- CLB、CRZ、DES のキーで使用する入力プロファイルを選ぶ。各モードは目標速度と上限を保持する。アクティブなレグの速度制約も目標を抑える。
- PERF INIT は Gross Weight の既存入力を受け付ける。N1 LIMIT の訓練用値は手入力。表示される速度や N1 は使用者の入力と訓練用の範囲制限に基づく。
- 大圏距離と真方位で次地点までのベクトルを計算。XTK はプログラム区間に対する横ずれ。DTG は残区間の和。ETA は現在の対地速度を一定とする UTC 概算。
- LNAV / VNAV は OFF、ARMED、ACTIVE、SUSPENDED を持つ。LNAV の資格には有効な FMC 位置と解決済みの現区間が必要。速度が正のとき ACTIVE にできる。VNAV はさらに速度目標と高度目標を必要とする。
- LNAV が ACTIVE で次地点まで 0.5 NM 以下のとき、約1秒周期で自動シーケンスする。PROGRESS の NEXT LEG は手動進行。DISCO で中断する。シミュレーション一時停止中は自動進行しない。
- POS SHIFT は指定 FMC の現在の未補正解からの差を EXEC で適用する。10 NM を超える訓練入力を拒否する。真位置と他側 FMC に対する補正は書き換えない。
- LATERAL OFFSET は現在の横ずれ表示の基準を左右へ移動する。位置経路や操舵の閉ループ制御には使わない。

## UNVERIFIED / 未実装

OFP の内部状態遷移、実機の Crossfill、LNAV/VNAV 実機の engage/disengage 条件、ターン予測、VNAV 垂直プロファイル、速度・高度制約の実飛行での達成、FMC COMM の実データリンクは未実装または未検証。SID/STAR/Approach の完全なレグ展開、Airway の中間地点展開、V-Speed と Thrust Limit の実機性能計算も未実装。
