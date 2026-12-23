#!/usr/bin/env python3
"""
生成极简高级感小红书宣传笔记封面图（1200x1600，严格 3:4 高清 PNG）
风格：大面积温润留白 + 克制黑字排版 + 居中端正极简视觉焦点，无花哨装饰与杂乱贴纸。
输出：xhs-minitool/store-assets/xhs-post-cover.png
"""

from __future__ import annotations

import base64
import struct
import subprocess
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent.parent
ICONS_DIR = ROOT / "wechat-miniprogram" / "miniprogram" / "assets" / "icons"
LOGO_PATH = ROOT / "wechat-miniprogram" / "store-assets" / "app-icon-bento.png"
OUT_PATH = ROOT / "xhs-minitool" / "store-assets" / "xhs-post-cover.png"
CHROME_BIN = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"


def b64_img(path: Path) -> str:
    return "data:image/png;base64," + base64.b64encode(path.read_bytes()).decode("ascii")


def build_html(icons: dict[str, str], logo: str) -> str:
    return f"""<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<style>
  * {{ box-sizing: border-box; margin: 0; padding: 0; }}
  html, body {{
    width: 1200px; height: 1600px; overflow: hidden;
    background: #faf8f4;
    font-family: "PingFang SC", "Hiragino Sans GB", -apple-system, sans-serif;
    color: #161618;
  }}
  .page {{
    width: 1200px; height: 1600px;
    padding: 96px 92px 84px;
    display: flex; flex-direction: column; align-items: center; justify-content: space-between;
  }}

  /* 顶部极简眉标 */
  .eyebrow {{
    display: inline-flex; align-items: center; gap: 12px;
    padding: 12px 26px;
    border-radius: 999px;
    background: #ffffff;
    border: 2px solid rgba(22, 22, 24, 0.1);
    box-shadow: 0 6px 20px rgba(22, 22, 24, 0.04);
    font-size: 26px; font-weight: 600; color: #52525b;
    letter-spacing: 1px;
  }}
  .dot {{
    width: 11px; height: 11px; border-radius: 50%;
    background: #ff6a1a;
  }}

  /* 居中克制主标题 */
  .header {{
    text-align: center;
    margin-top: 34px;
  }}
  .title {{
    font-size: 92px; font-weight: 800; line-height: 1.12;
    letter-spacing: -2px; color: #161618;
  }}
  .title-sub {{
    margin-top: 22px;
    font-size: 34px; font-weight: 500; color: #63636a;
    letter-spacing: 0.5px;
  }}

  /* 中央唯一视觉焦点：极简纯净画框 */
  .showcase {{
    width: 100%;
    margin: 56px 0 44px;
    background: #ffffff;
    border-radius: 48px;
    border: 2px solid rgba(22, 22, 24, 0.08);
    box-shadow: 0 32px 80px rgba(22, 22, 24, 0.07);
    padding: 58px 54px 52px;
    display: flex; flex-direction: column; align-items: center;
  }}
  .app-head {{
    display: flex; align-items: center; gap: 30px;
    width: 100%;
    padding-bottom: 42px;
    border-bottom: 2px solid #f1efe9;
  }}
  .app-logo {{
    width: 132px; height: 132px;
    border-radius: 32px;
    box-shadow: 0 12px 28px rgba(22, 22, 24, 0.12);
    flex-shrink: 0;
  }}
  .app-meta {{
    display: flex; flex-direction: column; gap: 10px;
  }}
  .app-name {{
    font-size: 50px; font-weight: 800; color: #161618; letter-spacing: -0.5px;
  }}
  .app-desc {{
    font-size: 27px; font-weight: 500; color: #71717a;
  }}

  /* 极简 4×2 干净图标网格（统一柔和浅底，零杂乱边框） */
  .grid {{
    width: 100%;
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 28px 22px;
    margin-top: 44px;
  }}
  .item {{
    display: flex; flex-direction: column; align-items: center; gap: 14px;
  }}
  .icon-tile {{
    width: 158px; height: 158px;
    border-radius: 34px;
    display: flex; align-items: center; justify-content: center;
  }}
  .icon-tile img {{
    width: 96px; height: 96px; object-fit: contain;
  }}
  .t1 {{ background: #fff1e6; }}
  .t2 {{ background: #eef6ff; }}
  .t3 {{ background: #f4efff; }}
  .t4 {{ background: #e8fbf3; }}
  .t5 {{ background: #fef9df; }}
  .t6 {{ background: #ffeff5; }}
  .t7 {{ background: #f2fce4; }}
  .t8 {{ background: #eef9ff; }}
  .item-label {{
    font-size: 25px; font-weight: 600; color: #27272a;
  }}

  /* 三条极简特性词 */
  .pills {{
    display: flex; align-items: center; justify-content: center; gap: 22px;
    margin-top: 48px;
    width: 100%;
    padding-top: 38px;
    border-top: 2px solid #f1efe9;
  }}
  .pill {{
    padding: 12px 26px;
    border-radius: 999px;
    background: #faf8f4;
    font-size: 24px; font-weight: 600; color: #3f3f46;
  }}

  /* 底部极简轻引导 */
  .footer {{
    display: flex; align-items: center; gap: 14px;
    font-size: 28px; font-weight: 600; color: #71717a;
    letter-spacing: 0.5px;
  }}
  .footer strong {{
    color: #161618; font-weight: 700;
  }}
</style>
</head>
<body>
  <div class="page">
    <div class="eyebrow">
      <span class="dot"></span>
      <span>小红书离线小工具 · 免费无广告</span>
    </div>

    <div class="header">
      <div class="title">把 12 款聚会游戏<br/>装进一个小工具</div>
      <div class="title-sub">谁是卧底 · 狼人杀 · 扑克骰盅 · 离线房间码各看各手机</div>
    </div>

    <div class="showcase">
      <div class="app-head">
        <img class="app-logo" src="{logo}" />
        <div class="app-meta">
          <div class="app-name">阿达西一起玩</div>
          <div class="app-desc">18 类 450 组词库 · 支持 3–16 人线下聚会</div>
        </div>
      </div>

      <div class="grid">
        <div class="item"><div class="icon-tile t1"><img src="{icons['undercover']}" /></div><div class="item-label">谁是卧底</div></div>
        <div class="item"><div class="icon-tile t2"><img src="{icons['spyfall']}" /></div><div class="item-label">间谍危机</div></div>
        <div class="item"><div class="icon-tile t3"><img src="{icons['werewolf']}" /></div><div class="item-label">狼人杀</div></div>
        <div class="item"><div class="icon-tile t4"><img src="{icons['poker']}" /></div><div class="item-label">聚会扑克</div></div>
        <div class="item"><div class="icon-tile t5"><img src="{icons['avalon']}" /></div><div class="item-label">阿瓦隆</div></div>
        <div class="item"><div class="icon-tile t6"><img src="{icons['truth']}" /></div><div class="item-label">真心话</div></div>
        <div class="item"><div class="icon-tile t7"><img src="{icons['dice']}" /></div><div class="item-label">大话骰盅</div></div>
        <div class="item"><div class="icon-tile t8"><img src="{icons['wheel']}" /></div><div class="item-label">大转盘</div></div>
      </div>

      <div class="pills">
        <span class="pill">离线房间码</span>
        <span class="pill">同屏防偷看</span>
        <span class="pill">打开直接玩</span>
      </div>
    </div>

    <div class="footer">
      <span>↓ 点击下方小工具</span>
      <strong>「阿达西一起玩」</strong>
      <span>直接体验</span>
    </div>
  </div>
</body>
</html>"""


def main() -> None:
    icons = {p.stem: b64_img(p) for p in sorted(ICONS_DIR.glob("*.png"))}
    logo = b64_img(LOGO_PATH)
    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as td:
        hf = Path(td) / "post.html"
        hf.write_text(build_html(icons, logo), encoding="utf-8")
        subprocess.run([
            CHROME_BIN,
            "--headless=new",
            "--disable-gpu",
            "--hide-scrollbars",
            "--force-device-scale-factor=1",
            "--window-size=1200,1600",
            f"--screenshot={OUT_PATH}",
            f"file://{hf}",
        ], check=True, capture_output=True)
    raw = OUT_PATH.read_bytes()
    w, h = struct.unpack(">II", raw[16:24])
    assert w == 1200 and h == 1600, f"Unexpected size: {w}x{h}"
    print(f"✅ 已生成极简版小红书宣传封面图：{OUT_PATH} ({w}x{h}, {OUT_PATH.stat().st_size / 1024:.1f} KB)")


if __name__ == "__main__":
    main()
