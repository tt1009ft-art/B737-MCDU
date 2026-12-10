# Navigation Reference

- **DOCUMENTED・D18-26／27提供文**　INDEX 1RでREF NAV DATA。SUPP入力後に1RでSUPP NAV DATA。REFは1L WPT／Runway、1R Navaid、2L Airport、2R Summary、6L INDEX、6R NAV OPTIONS。Summaryは一時、補足の順。SUPPの日付はIDENT 1/2に連動。
- **SIMULATED**　未収録識別子は入力候補を開く。緯度経度をCDUの連結座標形式で入力し、STOREで保存。RW04L/JFKのように滑走路を空港で限定できる。SUPP NAV DATA → NEXT PAGE → SUPP SUMMARY → ADD (SIM)から補足レコードを入力する。日付はYYYYMMDD、補足一括削除は6Rを2回選んで確定。個別画面のRECORDへDELを転送して個別削除する。
- **UNVERIFIED**　F18-26／27の配置、書式、登録方法、重複時の実機選択、SUPP ACARSの左右配置。しきい値未収録は空欄。一時滑走路登録は未実装。

Permanent→Temporary→日付の有効なSupplementalの順で検索する。SUPP SUMMARYでは日付未設定の補足でもレビューできる。[Database](NAVIGATION_DATABASE.md)
