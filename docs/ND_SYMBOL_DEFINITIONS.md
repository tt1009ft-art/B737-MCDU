# ND Symbol Definitions

| レイヤー | 訓練用表示 |
|---|---|
| Compass | MAPはTrack Up、PLANはTrue North Up。5°目盛。Expandedは機首を下側に固定、Centeredは中央 |
| Range | Expandedの機首と外周の距離が設定レンジ。1/4、1/2、3/4のマークと、トラック近傍の1/2表示 |
| ACT／Inactive／MOD | Magenta、Cyan破線、White。EXEC前も元のACTとMODを独立して保持 |
| Waypoint | 四点星。アクティブはMagenta、他ACTはWhite、周辺WPTはCyan。レグ識別は経路版・経路区分・インデックス |
| Aircraft／Motion | 白抜き三角、方位ポインター、Track線。PLANの機体はレンジ内で位置とトラックを反映 |
| Selected Heading | MCP選択のMagentaマーク。実方位は別の白マーク |
| Trend | GSと訓練旋回率を使う白の30／60／90秒予測。5・10 NMは1区間、20 NMは2、40 NM以上は3 |
| Profile／VTK | Greenの有効なT/C、T/D、E/D、S/C、速度制約。後方の点を除外。偏差目盛はWhite、ポインターはMagenta |
| FIX | CyanでFIX名、Radial、距離円、ABM、交点。FIX削除は関連オーバーレイに限る |
| HOLD | 保留・レビューはWhite破線、飛行中はMagenta。使用する形状はHOLD Guidanceと共通 |
| OFFSET | PendingをWhite、ActiveをMagenta。開始・終了点を表示し、元の経路の座標を維持 |
| Source／Data | FMC L/Rと航法モードはGreen。アクティブ点は右上Magenta、ETA／DTGはWhite |

投影は大圏距離と初期方位を使う正距方位近似。日付変更線を跨いでも短い大圏を使う。経路の未解決部・Headingレグ・曲線未対応部を接続しない。地図記号は5°グリッドで検索し、カテゴリ最大22個に制限する。加速度や実機の表示フィルタは近似対象外。偏差のスケールは訓練設定で、認定値ではない。

磁気偏差を設定できない場合はTRU。偏差入力時のMAPはMAGの読み値と目盛を使い、投影に真方位を使う。風は画面の基準へ換算し、PLANでは風向矢印を消す。

APP／VORの現行表示は有効受信機の識別とレンジ枠を使う暫定表示。全シンボル、デフレクション、選局条件にはATA 31-62の追加照合が必要。
