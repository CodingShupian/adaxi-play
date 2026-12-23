#!/usr/bin/env python3
"""
将多模块源码打包为单文件离线版 dist/whoru-standalone.html
支持直接隔空投送（AirDrop）到手机并用浏览器打开，无需任何服务器！
"""

import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DIST_FILE = ROOT / "dist" / "whoru-standalone.html"

CSS_FILES = [
    "styles/tokens.css",
    "styles/layout.css",
    "styles/components.css",
    "styles/animations.css",
]

JS_FILES = [
    "src/data/wordbank.js",
    "src/core/engine.js",
    "src/core/storage.js",
    "src/core/sound.js",
    "src/ui/dom.js",
    "src/ui/setupView.js",
    "src/ui/passRevealView.js",
    "src/ui/playView.js",
    "src/ui/resultView.js",
    "src/ui/wordbankView.js",
    "src/app.js",
]

IMPORT_RE = re.compile(r"^\s*import\s+[\s\S]*?from\s+['\"][^'\"]+['\"];?\s*$", re.MULTILINE)
EXPORT_DECL_RE = re.compile(r"^(\s*)export\s+(?=(?:const|let|var|function|class)\b)", re.MULTILINE)


SW_REG_RE = re.compile(r"// 注册 PWA Service Worker[\s\S]*?^\}\s*$", re.MULTILINE)


def strip_module_syntax(source: str) -> str:
    cleaned = IMPORT_RE.sub("", source)
    cleaned = EXPORT_DECL_RE.sub(r"\1", cleaned)
    cleaned = SW_REG_RE.sub("", cleaned)
    return cleaned.strip()


def build():
    css_chunks = []
    for rel in CSS_FILES:
        text = (ROOT / rel).read_text(encoding="utf-8")
        css_chunks.append(f"/* ===== {rel} ===== */\n{text}")

    js_chunks = []
    for rel in JS_FILES:
        text = (ROOT / rel).read_text(encoding="utf-8")
        body = strip_module_syntax(text)
        js_chunks.append(f"// ===== {rel} =====\n{body}")

    bundled_css = "\n\n".join(css_chunks)
    bundled_js = "(function () {\n  'use strict';\n\n" + "\n\n".join(js_chunks) + "\n})();\n"

    html = f"""<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8" />
    <meta
      name="viewport"
      content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover"
    />
    <meta name="theme-color" content="#0F111A" />
    <meta name="apple-mobile-web-app-capable" content="yes" />
    <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
    <meta name="apple-mobile-web-app-title" content="谁是卧底" />
    <title>谁是卧底 · 单文件离线版</title>
    <style>
{bundled_css}
    </style>
  </head>
  <body>
    <div id="app" class="app-shell"></div>
    <div id="modal-root" class="modal-root" aria-live="polite"></div>
    <div id="toast-root" class="toast-root" aria-live="assertive"></div>
    <script>
{bundled_js}
    </script>
  </body>
</html>
"""

    DIST_FILE.parent.mkdir(parents=True, exist_ok=True)
    DIST_FILE.write_text(html, encoding="utf-8")
    size_kb = DIST_FILE.stat().st_size / 1024
    print(f"✅ 已生成单文件离线版：{DIST_FILE} ({size_kb:.1f} KB)")


if __name__ == "__main__":
    build()
