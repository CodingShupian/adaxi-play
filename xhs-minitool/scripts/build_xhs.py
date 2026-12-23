#!/usr/bin/env python3
"""
构建并校验「阿达西一起玩」小红书离线 H5 小工具静态包（xhs-minitool/dist/adaxi-play-xhs.zip）
1. 从权威词库与题库自动生成 ES2017 经典脚本 xhs-minitool/build/assets/data-bundle.js
2. 复制 src/ 静态资源及 12 款透明背景波普 PNG 图标至 xhs-minitool/build/（确保 index.html 位于根目录）
3. 严格执行静态合规审计（CSP、ES2017/Chrome 61、禁用端能力、相对路径完整性）
4. 压缩目录内容（无外层包裹目录）为 xhs-minitool/dist/adaxi-play-xhs.zip
5. 调用小红书官方 audit_artifact.py 审计目录与最终 zip
"""

from __future__ import annotations

import os
import re
import shutil
import subprocess
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent.parent
XHS_ROOT = ROOT / "xhs-minitool"
SRC_DIR = XHS_ROOT / "src"
BUILD_DIR = XHS_ROOT / "build"
DIST_DIR = XHS_ROOT / "dist"
ZIP_PATH = DIST_DIR / "adaxi-play-xhs.zip"
MP_ICONS_DIR = ROOT / "wechat-miniprogram" / "miniprogram" / "assets" / "icons"
OFFICIAL_AUDIT = Path.home() / ".gemini" / "config" / "skills" / "minitool-zip-builder" / "scripts" / "audit_artifact.py"


def extract_plain_js(path: Path) -> str:
    txt = path.read_text(encoding="utf-8")
    txt = re.sub(r"^\s*import\s+[\s\S]*?from\s+['\"][^'\"]+['\"];?\s*$", "", txt, flags=re.MULTILINE)
    txt = re.sub(r"^(\s*)export\s+(?=(?:const|let|var|function)\b)", r"\1", txt, flags=re.MULTILINE)
    txt = re.sub(r"module\.exports\s*=\s*\{[\s\S]*?\};?", "", txt)
    return txt.strip()


def build_data_bundle() -> str:
    wb = extract_plain_js(ROOT / "src" / "data" / "wordbank.js")
    spy = extract_plain_js(ROOT / "wechat-miniprogram" / "miniprogram" / "subpackages" / "deduction" / "data" / "spyfall-locations.js")
    ice = extract_plain_js(ROOT / "wechat-miniprogram" / "miniprogram" / "subpackages" / "icebreaker" / "data" / "icebreaker-data.js")
    return (
        "/* 自动同步自权威词库与聚会题库（ES2017 经典脚本） */\n"
        "(function (global) {\n"
        "  'use strict';\n\n"
        f"{wb}\n\n"
        f"{spy}\n\n"
        f"{ice}\n\n"
        "  global.ADAXI_DATA = {\n"
        "    WORD_CATEGORIES: WORD_CATEGORIES,\n"
        "    SPYFALL_LOCATIONS: SPYFALL_LOCATIONS,\n"
        "    TRUTH_DARE_DECKS: TRUTH_DARE_DECKS,\n"
        "    TABOO_CARDS: TABOO_CARDS,\n"
        "    BOMB_PUNISHMENTS: BOMB_PUNISHMENTS\n"
        "  };\n"
        "}(window));\n"
    )


def static_compliance_audit(build_dir: Path) -> None:
    errors: list[str] = []

    index_html = build_dir / "index.html"
    if not index_html.is_file():
        errors.append("缺少根目录 index.html")
    else:
        html = index_html.read_text(encoding="utf-8")
        if "<!DOCTYPE html>" not in html and "<!doctype html>" not in html:
            errors.append("index.html 缺少 DOCTYPE")
        if "viewport-fit=cover" not in html:
            errors.append("index.html 缺少 viewport-fit=cover")
        if re.search(r"<script(?![^>]*\bsrc=)[^>]*>", html, re.I):
            errors.append("index.html 包含禁止的内联 <script>")
        if re.search(r'type\s*=\s*["\']module["\']', html, re.I):
            errors.append("index.html 包含禁止的 type='module'")
        if re.search(r"\bon[a-z]+\s*=", html, re.I):
            errors.append("index.html 包含禁止的行内事件处理器")
        if re.search(r"<(base|iframe|object)\b", html, re.I):
            errors.append("index.html 包含禁止的 <base>/<iframe>/<object>")
        if re.search(r"https?://", html, re.I):
            errors.append("index.html 包含外部 http(s):// 引用")
        # 校验所有相对路径资源存在
        for m in re.finditer(r'(?:src|href)=["\'](\./[^"\']+)["\']', html):
            rel = m.group(1)[2:]
            if not (build_dir / rel).is_file():
                errors.append(f"index.html 引用的资源不存在: {rel}")

    forbidden_js_patterns = [
        ("fetch(", r"\bfetch\s*\("),
        ("XMLHttpRequest", r"\bXMLHttpRequest\b"),
        ("WebSocket", r"\bWebSocket\b"),
        ("EventSource", r"\bEventSource\b"),
        ("RTCPeerConnection", r"\bRTCPeerConnection\b"),
        ("localStorage/sessionStorage/indexedDB", r"\b(localStorage|sessionStorage|indexedDB)\b"),
        ("navigator.clipboard", r"navigator\.clipboard"),
        ("execCommand", r"document\.execCommand"),
        ("navigator.geolocation", r"navigator\.geolocation"),
        ("DeviceMotion/Orientation", r"DeviceMotionEvent|DeviceOrientationEvent|devicemotion|deviceorientation"),
        ("eval/new Function", r"\beval\s*\(|new\s+Function\s*\("),
        ("WebAssembly", r"\bWebAssembly\b"),
        ("window.open/prompt", r"window\.(open|prompt)\s*\("),
        ("ES module import/export", r"^\s*(?:import|export)\s+"),
        ("ES2018+ object spread", r"\{\s*\.\.\."),
        ("ES2020 optional chaining / nullish", r"\?\.|\?\?"),
        ("ES2019+ runtime API", r"\.(replaceAll|flat|flatMap|at)\s*\(|Object\.hasOwn\s*\(|structuredClone\s*\("),
        ("external http(s) URL", r"https?://"),
    ]

    for js_file in sorted(build_dir.rglob("*.js")):
        rel = js_file.relative_to(build_dir).as_posix()
        txt = js_file.read_text(encoding="utf-8")
        for label, pat in forbidden_js_patterns:
            if re.search(pat, txt, re.MULTILINE):
                errors.append(f"{rel} 命中禁止项 [{label}]")

        # 使用 node --check 校验语法
        node_bin = shutil.which("node") or str(Path.home() / ".local" / "node" / "bin" / "node")
        if Path(node_bin).exists():
            res = subprocess.run([node_bin, "--check", str(js_file)], capture_output=True, text=True)
            if res.returncode != 0:
                errors.append(f"{rel} JS 语法错误: {res.stderr.strip()}")

    forbidden_css_patterns = [
        ("inset shorthand (Chrome 61 unsupported)", r"\binset\s*:"),
        ("place-items shorthand (Chrome 61 unsupported)", r"\bplace-items\s*:"),
        ("clamp()/min()/max()", r"\b(clamp|min|max)\s*\("),
        ("aspect-ratio", r"\baspect-ratio\s*:"),
        (":has()", r":has\("),
        ("dvh/svh/lvh", r"\d+(dvh|svh|lvh)\b"),
        ("external url()", r"url\(\s*['\"]?https?://"),
    ]

    for css_file in sorted(build_dir.rglob("*.css")):
        rel = css_file.relative_to(build_dir).as_posix()
        txt = css_file.read_text(encoding="utf-8")
        for label, pat in forbidden_css_patterns:
            if re.search(pat, txt):
                errors.append(f"{rel} 命中 Chrome 61 不兼容 CSS [{label}]")

    if errors:
        print("❌ 静态合规审计失败：")
        for err in errors:
            print("  -", err)
        sys.exit(1)
    print("✅ 静态合规审计全部通过（CSP / Chrome 61 ES2017 & CSS / 端能力边界 / 资源路径）")


def pack_zip(build_dir: Path, zip_path: Path) -> None:
    zip_path.parent.mkdir(parents=True, exist_ok=True)
    if zip_path.exists():
        zip_path.unlink()
    with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
        for file in sorted(build_dir.rglob("*")):
            if not file.is_file():
                continue
            rel = file.relative_to(build_dir).as_posix()
            if rel.startswith(".") or "/." in rel or rel.endswith(".DS_Store"):
                continue
            zf.write(file, arcname=rel)

    # 校验 zip 根目录直出 index.html
    with zipfile.ZipFile(zip_path, "r") as zf:
        names = zf.namelist()
        assert "index.html" in names, "ZIP 根目录缺少 index.html！"
        assert not any(n.startswith("/") or ".." in n for n in names), "ZIP 存在非法路径！"
    print(f"✅ 已打包离线 ZIP：{zip_path} ({zip_path.stat().st_size / 1024:.1f} KB，共 {len(names)} 个文件，顶层直出 index.html)")


def main() -> None:
    if BUILD_DIR.exists():
        shutil.rmtree(BUILD_DIR)
    BUILD_DIR.mkdir(parents=True, exist_ok=True)

    # 1. 复制 src/ 下的静态文件
    shutil.copytree(SRC_DIR, BUILD_DIR, dirs_exist_ok=True)

    # 2. 同步 12 款透明背景波普 PNG 图标
    icons_out = BUILD_DIR / "assets" / "icons"
    icons_out.mkdir(parents=True, exist_ok=True)
    icon_count = 0
    for png in sorted(MP_ICONS_DIR.glob("*.png")):
        shutil.copy2(png, icons_out / png.name)
        icon_count += 1
    assert icon_count == 12, f"期望 12 个游戏图标，实际找到 {icon_count}"

    # 3. 生成权威词库/题库经典脚本
    (BUILD_DIR / "assets" / "data-bundle.js").write_text(build_data_bundle(), encoding="utf-8")

    # 4. 运行静态合规审计
    static_compliance_audit(BUILD_DIR)

    # 5. 打包 ZIP
    pack_zip(BUILD_DIR, ZIP_PATH)

    # 6. 运行小红书官方体积与结构审计脚本
    if OFFICIAL_AUDIT.is_file():
        print("=== 官方 audit_artifact.py（目录审计）===")
        subprocess.run([sys.executable, str(OFFICIAL_AUDIT), str(BUILD_DIR)], check=True)
        print("=== 官方 audit_artifact.py（ZIP 审计）===")
        subprocess.run([sys.executable, str(OFFICIAL_AUDIT), str(ZIP_PATH)], check=True)


if __name__ == "__main__":
    main()
