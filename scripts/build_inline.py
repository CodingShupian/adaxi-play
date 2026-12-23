#!/usr/bin/env python3
"""
生成适合在聊天内嵌容器（html_render）中直接交互游玩的移动端精简内嵌版 dist/whoru-inline.html
遵循内嵌渲染规范：
- html / body / 外层无背景色与边框
- 不使用 vh / dvh / height:100%
- 按钮与弹窗在容器内自然流式排布，手机端零遮挡直接可玩
"""

import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT_FILE = ROOT / "dist" / "whoru-inline.html"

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


def sanitize_for_embed(css: str) -> str:
    # 移除所有 vh / dvh 单位与 html/body 的 height:100% 和背景，避免被内嵌容器拒绝或撑爆高度
    css = re.sub(r"min-height:\s*100d?vh;", "min-height: auto;", css)
    css = re.sub(r"min-height:\s*100%;", "", css)
    css = re.sub(r"max-height:\s*\d+d?vh;", "max-height: 360px;", css)
    css = re.sub(r"width:\s*min\(92vw,\s*420px\);", "width: calc(100% - 24px);", css)
    css = re.sub(r"width:\s*min\(86vw,\s*324px\);", "width: 100%; max-width: 312px;", css)
    return css


INLINE_OVERRIDE_CSS = """
/* ===== 内嵌聊天视图适配 ===== */
html,
body {
  background: transparent !important;
  background-image: none !important;
  color: var(--foreground, #f8fafc);
  font-family: var(--font-sans, 'PingFang SC', -apple-system, sans-serif);
}

.app-shell {
  max-width: 100%;
  background: transparent;
}

.screen {
  padding-top: 4px;
  padding-bottom: 12px;
}

.hero-header {
  padding: 2px 2px 10px;
}

.topbar {
  padding: 2px 2px 10px;
}

.content {
  padding: 0;
  gap: 12px;
}

.panel {
  background: var(--card, #1d2233);
  border-color: var(--border, rgba(255, 255, 255, 0.1));
  border-radius: var(--radius, 16px);
  padding: 14px;
}

.sticky-footer {
  position: static;
  transform: none;
  left: auto;
  bottom: auto;
  width: 100%;
  max-width: 100%;
  padding: 12px 0 4px;
  background: none;
  backdrop-filter: none;
  -webkit-backdrop-filter: none;
}

.card-scene {
  width: 100%;
  max-width: 312px;
  height: 356px;
}

.modal-backdrop {
  align-items: flex-start;
  padding-top: 24px;
}

.modal-sheet {
  max-height: 460px;
}

.toast-root {
  top: 10px;
}
"""


def build():
    css_chunks = []
    for rel in CSS_FILES:
        text = sanitize_for_embed((ROOT / rel).read_text(encoding="utf-8"))
        css_chunks.append(f"/* ===== {rel} ===== */\n{text}")
    css_chunks.append(INLINE_OVERRIDE_CSS)

    js_chunks = []
    for rel in JS_FILES:
        text = (ROOT / rel).read_text(encoding="utf-8")
        # 内嵌视图里不注册 Service Worker，且替换内联样式里的 dvh
        text = re.sub(r"max-height:\s*\d+d?vh;", "max-height: 280px;", text)
        text = re.sub(r"width:min\(86vw,\s*324px\);", "width:100%;max-width:312px;", text)
        body = strip_module_syntax(text)
        js_chunks.append(f"// ===== {rel} =====\n{body}")

    bundled_css = "\n\n".join(css_chunks)
    bundled_js = "(function () {\n  'use strict';\n\n" + "\n\n".join(js_chunks) + "\n})();\n"

    html = f"""<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>谁是卧底 · 在线试玩</title>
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

    OUT_FILE.parent.mkdir(parents=True, exist_ok=True)
    OUT_FILE.write_text(html, encoding="utf-8")
    print(f"✅ 已生成聊天内嵌试玩版：{OUT_FILE} ({OUT_FILE.stat().st_size / 1024:.1f} KB)")


if __name__ == "__main__":
    build()
