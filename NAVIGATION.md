# NAVIGATION

## DOCUMENTED — 配信データの定義

| データ型 | 出典、版、有効日、範囲 |
|---|---|
| Airports / Navaids / Runways | [OurAirports](https://ourairports.com/data/) の Public Domain 配信物（2026-12-10 02:53:57 UTC 更新）。収録空港22,953、無線航法施設10,795、滑走路端37,806。滑走路端座標は原本に値がある場合のみ |
| Waypoints / Airways | [FAA NASR 公開 CSV](https://www.faa.gov/air_traffic/flight_info/aeronav/aero_data/NASR_Subscription/2026-11-26) の FIX と AWY（2026-11-26 有効サイクル、米国政府作成データ）。米国の地点69,412件、Gap を除いた規制航空路の区間15,595件・識別子1,180件 |
| SID / STAR / ILS | 同 NASR の DP、STAR、ILS、APT（2026-11-26 有効サイクル）。米国の空港別 SID 1,600、STAR 1,787、ILS/ILS-DME 1,274 |
| Approach | [FAA d-TPP](https://www.faa.gov/air_traffic/flight_info/aeronav/digital_products/dtpp/) の公開図面索引（米国政府作成データ）。サイクル 2612、2026-11-26〜2026-12-24、米国 1,644 空港の手順名 7,850 件を収録。PDF とヘリコプター用の項目は対象外 |
| Company Route | 端末で保存したルート。事業者配布ルートは同梱しない |
| World Map | [Natural Earth](https://www.naturalearthdata.com/about/terms-of-use/) の 1:110m Land、Public Domain |

公開資料の DME は斜距離と VOR/DME 等の施設種別を説明している。Simulator 向けの採用条件と範囲は以下の独自モデル。[FAA AIM — Navigation Aids](https://www.faa.gov/air_traffic/publications/atpubs/aim_html/chap1_section_1.html)

## SIMULATED — 更新モード

| 優先順 | 使用条件 |
|---|---|
| ADIRU/GPS | アライン済み ADIRU と受信可能な GPS |
| ADIRU/DME/DME | ADIRU、2局の受信 DME、局間視角 25～155° |
| ADIRU/DME/VOR | ADIRU、1局以上の DME、VOR |
| ADIRU/DME/LOC | ADIRU、1局以上の DME、18 NM 以内の LOC 進入側コリドー |
| ADIRU ONLY | 受信補正が使えないときの ADIRU |

電源、故障、有効データ、NAV OPTIONS の Inhibit を評価する。主側の GPS / ADIRU が使えない場合には反対側を参照できる。POS INIT を始める前は、従来の訓練用 GPS 表示に対応する `GPS ONLY (SIM)` を利用できる。アライン済み位置も GPS も使えない場合は位置なし。

地上距離による受信モデルの上限は130 NM。高度で範囲を変える。LOC は配布元の滑走路端座標と真方位を参照する。DME・VOR・LOC の観測は合成で、適格な局が揃った場合に小さな偏差を加えた位置を算出する。GPS は真位置から独立した小偏差を左右に付加し、ADIRU は入力位置から進行・ドリフトする。UNCERTAINTY は訓練用の指標であり保証精度ではない。

## UNVERIFIED / 未実装

実機のセンサー融合、DME 斜距離の測定値と受信地形、ILS の電波誘導やグライドスロープ、RNP 監視、航法性能の認証、SID・STAR・Approach の完全な経路、米国外の手順は未実装または未検証。未収録の方式や地点は生成しない。
