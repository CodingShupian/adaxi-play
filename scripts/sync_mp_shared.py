#!/usr/bin/env python3
"""
将权威词库 src/data/wordbank.js 与核心规则引擎 src/core/engine.js
同步转换为 CommonJS 模块，供微信小程序前端和云函数共用，保持零漂移。
"""

import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
MP_UTILS = ROOT / "wechat-miniprogram" / "miniprogram" / "utils"
CF_ROOM = ROOT / "wechat-miniprogram" / "cloudfunctions" / "roomAction"


def esm_to_cjs(source: str, import_map: dict) -> str:
    exported_names = []

    # 替换 import 语句为 require
    def replace_import(match):
        names = match.group(1).strip()
        target = match.group(2).strip()
        mapped = import_map.get(target, target)
        return f"const {{ {names} }} = require('{mapped}');"

    out = re.sub(
        r"import\s+\{([\s\S]*?)\}\s+from\s+['\"]([^'\"]+)['\"];?",
        replace_import,
        source,
    )

    # 收集并剥离 export const / function
    def replace_export(match):
        kind = match.group(1)
        name = match.group(2)
        exported_names.append(name)
        return f"{kind} {name}"

    out = re.sub(
        r"^export\s+(const|let|var|function)\s+([A-Za-z0-9_]+)",
        replace_export,
        out,
        flags=re.MULTILINE,
    )

    exports_block = ",\n  ".join(exported_names)
    banner = "// 自动同步自核心源码，请勿手改；如需更新词库或规则，请运行 python3 scripts/sync_mp_shared.py\n\n"
    return f"{banner}{out.strip()}\n\nmodule.exports = {{\n  {exports_block},\n}};\n"


def sync():
    wb_src = (ROOT / "src/data/wordbank.js").read_text(encoding="utf-8")
    eng_src = (ROOT / "src/core/engine.js").read_text(encoding="utf-8")

    wb_cjs = esm_to_cjs(wb_src, {})
    eng_cjs = esm_to_cjs(eng_src, {"../data/wordbank.js": "./wordbank"})

    for target_dir in (MP_UTILS, CF_ROOM):
        target_dir.mkdir(parents=True, exist_ok=True)
        (target_dir / "wordbank.js").write_text(wb_cjs, encoding="utf-8")
        (target_dir / "engine.js").write_text(eng_cjs, encoding="utf-8")

    print("✅ 已同步 wordbank.js 与 engine.js 至小程序 utils/ 和云函数 roomAction/")


if __name__ == "__main__":
    sync()
