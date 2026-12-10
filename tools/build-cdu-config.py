"""Generate offline CDU configuration and the per-address verification matrix."""
import json
from pathlib import Path

config = Path("config/cdu-page-spec.json")
data = json.loads(config.read_text(encoding="utf-8"))
output = "window.MCDU_PAGE_SPEC = " + json.dumps(data, ensure_ascii=False, separators=(",", ":")) + ";\n"
config.with_suffix(".js").write_text(output, encoding="utf-8")

browser_slots = {
    "MENU": {"1L", "1R", "4L"},
    "IDENT#1": {"1L", "1R", "2L", "2R", "3R", "5L", "6L", "6R"},
    "IDENT#2": {"1L", "6L"},
    "INIT/REF INDEX": {"1R", "2L", "3L", "4R", "5R", "6R"},
    "POS INIT": {"1R", "2L", "2R", "3L", "3R", "5L", "5R"},
    "PERF INIT": {"1L", "1R", "2L", "3L", "3R", "5R", "6L"},
    "PERF LIMITS": {"1L", "2L", "2R", "5L"},
    "N1 LIMIT#GROUND": {"1R", "2L", "3L", "3R", "4L", "5L", "6R"},
    "N1 LIMIT#AIR": {"1L", "2L", "3L", "4L", "5L"},
    "TAKEOFF REF#1": {"1L", "1R", "2R", "3L", "4L", "4R", "5R", "6R"},
    "TAKEOFF REF#2": {"2L", "2R", "4L", "4R"},
}
lines = [
    "# CDU VERIFICATION MATRIX",
    "",
    "SG4 原本との照合は未実施。DOCUMENTED は依頼文と追加仕様 No.3 に明記された作動の範囲。原本未照合の既存作動と補助操作は SIMULATED または UNVERIFIED。VERSION や実機構成差は別途確認する。",
    "",
    "REGISTRY はアドレス・定義の自動検証。PWA はブラウザーで該当フィールドの表示条件または操作を検証。ゲートの有効入力はテスト用フィクスチャで検証し、実アプリに架空ゲートを収録しない。",
    "",
    "## 参照範囲",
    "",
    "| Reference Page | System / Page | 資料状態 |",
    "|---|---|---|",
]
for ref, entry in data["references"].items():
    lines.append(f"| {ref} | {entry['topic']} | {entry['status']} |")
lines += [
    "",
    "D18-01 の Power Up/BITE は MENU 外の状態機械で実装。D18-02 は Preflight Manager として実装し、対応する画面を生成しない。",
    "",
    "## LSK ごとの追跡",
]

def plain(value):
    if value is None:
        return "—"
    if isinstance(value, dict):
        return ", ".join(key + ": " + item for key, item in value.items())
    return str(value).replace("|", "\\|")

for name, page in data["pages"].items():
    lines += [
        "", f"### {name}", "",
        "| Reference Page | CDU Page | LSK Address | Display Condition | Input Condition | Action | State Transition | Message | Verification Status | Implementation Status | Test Status |",
        "|---|---|---|---|---|---|---|---|---|---|---|",
    ]
    for key, slot in page["lsk"].items():
        input_condition = " / ".join(filter(None, [slot["enabledWhen"], slot["inputFormat"], slot["validation"]]))
        action = " / ".join(filter(None, [slot["label"], slot["onSelect"], slot["onEntry"], slot["onDelete"]]))
        transition = " / ".join(filter(None, [
            plain(slot["nextPage"]) if slot["nextPage"] else None, slot["stateMutation"],
            "EXEC (pending)" if slot["requiresExec"] else None
        ]))
        fields = [", ".join(page["source"]), name, key, slot["visibleWhen"], input_condition,
                  action or None, transition or None, slot["message"], slot["verification"], slot["implementation"],
                  "REGISTRY / PWA" if key in browser_slots.get(name, set()) else "REGISTRY"]
        lines.append("| " + " | ".join(map(plain, fields)) + " |")
Path("docs/CDU_VERIFICATION_MATRIX.md").write_text("\n".join(lines) + "\n", encoding="utf-8")
