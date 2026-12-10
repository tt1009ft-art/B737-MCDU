# ALTN DEST — D18-23

**DOCUMENTED（提供仕様）** INIT/REF INDEX、APPROACH REF、ROUTEからアクセス。Initial画面の1～5Lは空港・NAVAID・FIXの最大5英数字、右側で個別画面へ遷移。6Lで訓練気象、6Rで最寄り一覧。個別画面の1Cは独立したキーのないVIA表示。5LはMISSED APP／DIRECT-TOの切替。MISAPP時のみ3Rで原目的地から代替先までの距離を表示する。

**SIMULATED** FMC推定位置からの大圏距離順で最大5空港を表示。表示された距離順は空港の適否判定を含まない。Nearestの左側は訓練用の個別レビュー導線、右側は予測専用。DIRECTの距離・ETA・燃料・TRIP ALTは共通性能モデル。MISAPPは原目的地までの活動ルート、収録済みのミスドアプローチレグ、そこから代替先までを経由する。現行収録のd-TPP索引にはミスドアプローチレグがないため、MISAPP経路予測は表示を保留し `NO MISSED DATA` とする。DEST-ALTNは両地点間の距離として独立表示。レビューも最寄り選択もACTルートの変更から分離する。

**UNVERIFIED** 同名識別子の実機選択、Nearest左側・PREVIOUSの厳密な操作、MISAPPの性能計算と実機の表示桁。
