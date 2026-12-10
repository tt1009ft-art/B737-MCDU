# Navigation Database

| 層 | 範囲・出典 | 保存・有効日 |
|---|---|---|
| Permanent | OurAirportsの空港・航法施設・世界の滑走路しきい値。FAA NASR／d-TPPの米国FIX・AWY・ILS・SID・STAR・チャート索引。 | 同梱オフライン。OurAirportsの公開元更新日は2026-12-10。FAA NASRは2026-11-26、d-TPPは2612。 |
| Temporary | Waypoint、Navaid、Airportの入力レコード | 同ブラウザーに保存。FLIGHT COMPLETE操作で消去。 |
| Supplemental | ユーザー入力と検証済みローカルUPLINKのWaypoint、Navaid、Airport | リロード・FLIGHT COMPLETE後も保存。独自のEffectivity Dateが必要。 |

OurAirportsの再配布可能なデータから、既存33,748件の識別子・位置と照合して28,353件の標高、10,787件の磁気偏差、6,456件のNDB周波数を取り込んだ。未収録項目は空欄。収録範囲と出典は[README](../README.md)を参照。 [OurAirports Data](https://ourairports.com/data/) · [FAA NASR](https://www.faa.gov/air_traffic/flight_info/aeronav/aero_data/) · [FAA d-TPP](https://www.faa.gov/air_traffic/flight_info/aeronav/digital_products/dtpp/)

**DOCUMENTED**　一時と補足でタイプ別容量を共有。Waypointは20件または新ソフトウェア設定40件、Navaidは40件、Airportは6件。

**SIMULATED**　型、座標、周波数・単位、日付、重複、容量を検証し、UPLINKを一括確定する。更新は新規枠を消費しない。

**UNVERIFIED**　実機の資料変換形式、識別子が重複する場合の検索順位、有効期間の追加規則、容量超過の実機文言。

No.8ではFAA NASRの公開ILSアンテナ、G/S、DMEと、OurAirportsの航法局用途分類を追加した。出典、有効日、収録範囲および選局モデルは[NAV-001](NAV-001.md)を参照。
