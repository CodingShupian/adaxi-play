#!/usr/bin/env python3
"""
生成 3 套严格 3:4 比例（900x1200）的小红书小工具封面图（PNG）：
- cover-a.png: 方案 A · 潮玩便当盒海报风（高还原实景 Bento）
- cover-b.png: 方案 B · 爆款活力橙大字报风（强冲击信息流吸睛）
- cover-c.png: 方案 C · 极简多巴胺贴纸墙风（奶白网格 + 12 款插画环绕）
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
OUT_DIR = ROOT / "xhs-minitool" / "store-assets"
CHROME_BIN = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"


def b64_img(path: Path) -> str:
    data = base64.b64encode(path.read_bytes()).decode("ascii")
    return f"data:image/png;base64,{data}"


def png_size(path: Path) -> tuple[int, int]:
    raw = path.read_bytes()
    assert raw[:8] == b"\x89PNG\r\n\x1a\n", f"Not PNG: {path}"
    w, h = struct.unpack(">II", raw[16:24])
    return w, h


def render_html_to_png(html: str, out_path: Path) -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as td:
        html_file = Path(td) / "cover.html"
        html_file.write_text(html, encoding="utf-8")
        cmd = [
            CHROME_BIN,
            "--headless=new",
            "--disable-gpu",
            "--hide-scrollbars",
            "--force-device-scale-factor=1",
            "--window-size=900,1200",
            f"--screenshot={out_path}",
            f"file://{html_file}",
        ]
        subprocess.run(cmd, check=True, capture_output=True)
    w, h = png_size(out_path)
    assert w == 900 and h == 1200 and w * 4 == h * 3, f"Unexpected size: {w}x{h}"
    kb = out_path.stat().st_size / 1024
    print(f"✅ 生成封面 {out_path.name}: {w}x{h} (3:4), {kb:.1f} KB")


def build_cover_a(icons: dict[str, str], logo: str) -> str:
    return f"""<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<style>
  * {{ box-sizing: border-box; margin: 0; padding: 0; }}
  html, body {{
    width: 900px; height: 1200px; overflow: hidden;
    background-color: #fff9ee;
    background-image: radial-gradient(rgba(17, 17, 17, 0.11) 2.2px, transparent 2.2px);
    background-size: 26px 26px;
    font-family: "PingFang SC", "Hiragino Sans GB", -apple-system, sans-serif;
    color: #111111;
  }}
  .page {{
    width: 900px; height: 1200px;
    padding: 36px 40px 36px;
    display: flex; flex-direction: column; justify-content: space-between;
  }}
  .header {{
    background: #ffffff;
    border: 6px solid #111111;
    border-radius: 30px;
    box-shadow: 8px 10px 0 #111111;
    padding: 20px 26px;
    display: flex; align-items: center; justify-content: space-between;
  }}
  .brand-left {{ display: flex; align-items: center; gap: 18px; }}
  .logo {{
    width: 96px; height: 96px; border-radius: 24px;
    border: 5px solid #111111; box-shadow: 4px 5px 0 #111111;
    object-fit: cover; flex-shrink: 0;
  }}
  .kicker {{
    display: inline-block; padding: 5px 14px; border-radius: 999px;
    background: #f7e018; border: 3.5px solid #111111;
    font-size: 20px; font-weight: 900; margin-bottom: 8px;
  }}
  .title {{
    font-size: 56px; font-weight: 900; line-height: 1.05; letter-spacing: -1px;
  }}
  .count-pill {{
    background: #ff6a1a; color: #ffffff;
    border: 5px solid #111111; border-radius: 22px;
    box-shadow: 5px 6px 0 #111111;
    padding: 12px 18px; text-align: center;
    transform: rotate(3deg);
  }}
  .count-pill .num {{ font-size: 42px; font-weight: 900; line-height: 1; }}
  .count-pill .lbl {{ font-size: 18px; font-weight: 900; margin-top: 4px; }}

  .bento {{
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    grid-template-rows: 1.15fr 0.92fr 1.05fr 0.92fr;
    gap: 18px;
    margin: 20px 0;
    flex: 1;
    min-height: 0;
  }}
  .card {{
    border: 5.5px solid #111111;
    border-radius: 26px;
    box-shadow: 7px 8px 0 #111111;
    padding: 18px 20px;
    display: flex; flex-direction: row; align-items: center; justify-content: space-between;
    position: relative;
    overflow: hidden;
  }}
  .card-left {{
    display: flex; flex-direction: column; justify-content: center; gap: 8px; min-width: 0;
  }}
  .span2 {{
    grid-column: span 2;
    padding: 20px 28px;
  }}
  .c-orange {{ background: #ff6a1a; }}
  .c-blue {{ background: #3fa9f5; }}
  .c-purple {{ background: #a77bff; }}
  .c-green {{ background: #00d084; }}
  .c-yellow {{ background: #f7e018; }}
  .c-pink {{ background: #ff5492; }}

  .tag {{
    display: inline-block; align-self: flex-start;
    padding: 4px 12px; border-radius: 9px;
    background: #111111; color: #ffffff;
    font-size: 18px; font-weight: 900;
  }}
  .name {{ font-size: 36px; font-weight: 900; line-height: 1.08; }}
  .name-lg {{ font-size: 46px; }}
  .sub {{ font-size: 21px; font-weight: 800; color: rgba(17,17,17,0.85); }}
  .badge {{
    display: inline-block; align-self: flex-start; padding: 4px 14px; border-radius: 10px;
    background: #ffffff; border: 3.5px solid #111111;
    font-size: 18px; font-weight: 900;
  }}
  .badge-y {{ background: #f7e018; margin-left: 8px; }}
  .art-lg {{ width: 136px; height: 136px; object-fit: contain; flex-shrink: 0; }}
  .art-sm {{ width: 108px; height: 108px; object-fit: contain; flex-shrink: 0; }}

  .footer {{
    background: #111111; color: #f7e018;
    border-radius: 22px; padding: 18px 30px;
    display: flex; align-items: center; justify-content: space-between;
    font-size: 25px; font-weight: 900;
    box-shadow: 0 7px 0 #ff6a1a;
  }}
  .footer span.white {{ color: #ffffff; }}
</style>
</head>
<body>
<div class="page">
  <div class="header">
    <div class="brand-left">
      <img class="logo" src="{logo}" />
      <div>
        <div class="kicker">朋友聚会 · 线下秒开局</div>
        <div class="title">阿达西一起玩</div>
      </div>
    </div>
    <div class="count-pill">
      <div class="num">12款</div>
      <div class="lbl">聚会神器</div>
    </div>
  </div>

  <div class="bento">
    <div class="card span2 c-orange">
      <div>
        <span class="tag">🔥 王牌必玩 · 18类450组词</span>
        <div class="name name-lg">谁是卧底</div>
        <div class="sub">平民 / 卧底 / 白板 · 传手机防偷看翻牌</div>
        <div style="margin-top:14px;">
          <span class="badge">3–16人</span>
          <span class="badge badge-y">自带词库</span>
        </div>
      </div>
      <img class="art-lg" src="{icons['undercover']}" />
    </div>

    <div class="card c-purple">
      <div class="card-left">
        <span class="tag">法官助手</span>
        <div class="name">狼人杀</div>
        <span class="badge">6–12人</span>
      </div>
      <img class="art-sm" src="{icons['werewolf']}" />
    </div>

    <div class="card c-blue">
      <div class="card-left">
        <span class="tag">30大地点</span>
        <div class="name">间谍危机</div>
        <span class="badge">3–12人</span>
      </div>
      <img class="art-sm" src="{icons['spyfall']}" />
    </div>

    <div class="card span2 c-green">
      <div class="card-left">
        <span class="tag">🍺 酒桌必备 · 扑克 / 骰盅 / 转盘 / 按手指</span>
        <div class="name name-lg">聚会扑克 &amp; 万能工具</div>
        <div class="sub">54张含王一键洗牌 · 附酒桌 A–K 经典规则</div>
      </div>
      <img class="art-lg" src="{icons['poker']}" />
    </div>

    <div class="card c-pink">
      <div class="card-left">
        <span class="tag">160道题</span>
        <div class="name">真心话<br/>大冒险</div>
      </div>
      <img class="art-sm" src="{icons['truth']}" />
    </div>

    <div class="card c-yellow">
      <div class="card-left">
        <span class="tag">爆笑决策</span>
        <div class="name">大转盘<br/>&amp; 骰盅</div>
      </div>
      <img class="art-sm" src="{icons['wheel']}" />
    </div>
  </div>

  <div class="footer">
    <span>🎉 一部手机就能玩</span>
    <span class="white">·</span>
    <span>离线秒开 · 聚会不冷场</span>
  </div>
</div>
</body>
</html>"""


def build_cover_b(icons: dict[str, str], logo: str) -> str:
    return f"""<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<style>
  * {{ box-sizing: border-box; margin: 0; padding: 0; }}
  html, body {{
    width: 900px; height: 1200px; overflow: hidden;
    background: #ff6a1a;
    font-family: "PingFang SC", "Hiragino Sans GB", -apple-system, sans-serif;
    color: #111111;
    position: relative;
  }}
  .rays {{
    position: absolute; top: -200px; left: -300px; width: 1500px; height: 1500px;
    background: repeating-conic-gradient(
      from 0deg,
      rgba(255, 249, 238, 0.14) 0deg 15deg,
      transparent 15deg 30deg
    );
    z-index: 0;
  }}
  .page {{
    position: relative; z-index: 2;
    width: 900px; height: 1200px;
    padding: 54px 48px 48px;
    display: flex; flex-direction: column; justify-content: space-between;
  }}
  .top-row {{
    display: flex; align-items: center; justify-content: space-between;
  }}
  .pill-top {{
    background: #111111; color: #f7e018;
    border-radius: 999px; padding: 12px 26px;
    font-size: 26px; font-weight: 900;
    box-shadow: 6px 6px 0 #ffffff;
  }}
  .ver-badge {{
    background: #00d084; color: #111111;
    border: 5px solid #111111; border-radius: 999px;
    padding: 10px 24px; font-size: 24px; font-weight: 900;
    box-shadow: 5px 5px 0 #111111;
  }}

  .hero-title {{
    margin-top: 26px;
    text-align: center;
  }}
  .sub-bubble {{
    display: inline-block;
    background: #ffffff;
    border: 6px solid #111111;
    box-shadow: 8px 8px 0 #111111;
    border-radius: 24px;
    padding: 12px 30px;
    font-size: 36px; font-weight: 900;
    transform: rotate(-2deg);
    margin-bottom: 20px;
  }}
  .giant {{
    font-size: 112px; font-weight: 900; line-height: 1.05;
    color: #f7e018;
    -webkit-text-stroke: 7px #111111;
    paint-order: stroke fill;
    text-shadow: 10px 12px 0 #111111;
    letter-spacing: 2px;
  }}

  .stage {{
    position: relative;
    height: 520px;
    margin: 18px 0;
    background: #fff9ee;
    border: 7px solid #111111;
    border-radius: 42px;
    box-shadow: 14px 16px 0 #111111;
    overflow: hidden;
    background-image: radial-gradient(rgba(17, 17, 17, 0.1) 2px, transparent 2px);
    background-size: 22px 22px;
  }}
  .center-logo {{
    position: absolute; top: 50%; left: 50%;
    transform: translate(-50%, -50%);
    width: 246px; height: 246px;
    border-radius: 54px;
    border: 8px solid #111111;
    box-shadow: 10px 12px 0 #111111;
    z-index: 5;
  }}
  .float-card {{
    position: absolute;
    border: 5px solid #111111;
    border-radius: 24px;
    box-shadow: 6px 8px 0 #111111;
    padding: 14px 18px;
    display: flex; align-items: center; gap: 12px;
    font-size: 26px; font-weight: 900;
    z-index: 4;
  }}
  .float-card img {{ width: 64px; height: 64px; object-fit: contain; }}
  .fc1 {{ top: 28px; left: 26px; background: #3fa9f5; transform: rotate(-6deg); }}
  .fc2 {{ top: 32px; right: 26px; background: #a77bff; transform: rotate(5deg); }}
  .fc3 {{ bottom: 32px; left: 24px; background: #00d084; transform: rotate(4deg); }}
  .fc4 {{ bottom: 28px; right: 24px; background: #ff5492; color: #ffffff; transform: rotate(-5deg); }}
  .fc5 {{ top: 205px; left: 18px; background: #f7e018; transform: rotate(-4deg); padding: 12px 14px; font-size: 22px; }}
  .fc6 {{ top: 205px; right: 18px; background: #4fe3f5; transform: rotate(4deg); padding: 12px 14px; font-size: 22px; }}

  .bottom-pills {{
    display: grid; grid-template-columns: repeat(3, 1fr); gap: 16px;
  }}
  .bp {{
    background: #ffffff;
    border: 5px solid #111111;
    border-radius: 22px;
    box-shadow: 6px 8px 0 #111111;
    padding: 18px 12px;
    text-align: center;
  }}
  .bp .b1 {{ font-size: 32px; font-weight: 900; }}
  .bp .b2 {{ font-size: 20px; font-weight: 800; color: #3f3f46; margin-top: 4px; }}
  .bp.y {{ background: #f7e018; }}
</style>
</head>
<body>
  <div class="rays"></div>
  <div class="page">
    <div class="top-row">
      <div class="pill-top">🔥 聚会破冰救场王</div>
      <div class="ver-badge">离线即开即玩</div>
    </div>

    <div class="hero-title">
      <div class="sub-bubble">朋友聚会玩什么？</div>
      <div class="giant">阿达西一起玩</div>
    </div>

    <div class="stage">
      <div class="float-card fc1"><img src="{icons['undercover']}" /><span>谁是卧底</span></div>
      <div class="float-card fc2"><img src="{icons['werewolf']}" /><span>狼人杀</span></div>
      <div class="float-card fc5"><img src="{icons['dice']}" /><span>骰盅</span></div>
      <div class="float-card fc6"><img src="{icons['wheel']}" /><span>转盘</span></div>
      <img class="center-logo" src="{logo}" />
      <div class="float-card fc3"><img src="{icons['poker']}" /><span>聚会扑克</span></div>
      <div class="float-card fc4"><img src="{icons['truth']}" /><span>真心话</span></div>
    </div>

    <div class="bottom-pills">
      <div class="bp y">
        <div class="b1">12 款</div>
        <div class="b2">聚会游戏全收录</div>
      </div>
      <div class="bp">
        <div class="b1">450 组</div>
        <div class="b2">18大类卧底词库</div>
      </div>
      <div class="bp">
        <div class="b1">1 部手机</div>
        <div class="b2">3–16人同屏开玩</div>
      </div>
    </div>
  </div>
</body>
</html>"""


def build_cover_c(icons: dict[str, str], logo: str) -> str:
    sticker_order = [
        ("undercover", "#ff6a1a", -8, "谁是卧底"),
        ("spyfall", "#3fa9f5", 6, "间谍危机"),
        ("werewolf", "#a77bff", -5, "狼人杀"),
        ("avalon", "#f7e018", 7, "阿瓦隆"),
        ("poker", "#00d084", 5, "扑克牌"),
        ("truth", "#ff5492", -6, "真心话"),
        ("charades", "#4fe3f5", 7, "疯狂猜词"),
        ("bomb", "#ff9f1c", -7, "数字炸弹"),
        ("dice", "#b8f24d", -5, "大话骰盅"),
        ("taboo", "#ff7a59", 6, "禁忌词"),
        ("wheel", "#c084fc", -6, "大转盘"),
        ("finger", "#56c2ff", 5, "按手指"),
    ]
    top_row = "".join(
        f'<div class="st" style="background:{bg};transform:rotate({rot}deg);"><img src="{icons[gid]}" /><span>{name}</span></div>'
        for gid, bg, rot, name in sticker_order[:4]
    )
    mid_left = "".join(
        f'<div class="st" style="background:{bg};transform:rotate({rot}deg);"><img src="{icons[gid]}" /><span>{name}</span></div>'
        for gid, bg, rot, name in sticker_order[4:6]
    )
    mid_right = "".join(
        f'<div class="st" style="background:{bg};transform:rotate({rot}deg);"><img src="{icons[gid]}" /><span>{name}</span></div>'
        for gid, bg, rot, name in sticker_order[6:8]
    )
    bot_row = "".join(
        f'<div class="st" style="background:{bg};transform:rotate({rot}deg);"><img src="{icons[gid]}" /><span>{name}</span></div>'
        for gid, bg, rot, name in sticker_order[8:]
    )
    return f"""<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8" />
<style>
  * {{ box-sizing: border-box; margin: 0; padding: 0; }}
  html, body {{
    width: 900px; height: 1200px; overflow: hidden;
    background-color: #fffdf7;
    background-image:
      linear-gradient(rgba(17,17,17,0.06) 2px, transparent 2px),
      linear-gradient(90deg, rgba(17,17,17,0.06) 2px, transparent 2px);
    background-size: 40px 40px;
    font-family: "PingFang SC", "Hiragino Sans GB", -apple-system, sans-serif;
    color: #111111;
  }}
  .page {{
    width: 900px; height: 1200px;
    padding: 46px 40px;
    display: flex; flex-direction: column; justify-content: space-between;
  }}
  .s-row {{
    display: grid; grid-template-columns: repeat(4, 1fr); gap: 18px;
  }}
  .st {{
    border: 5px solid #111111;
    border-radius: 26px;
    box-shadow: 6px 8px 0 #111111;
    padding: 16px 10px 14px;
    display: flex; flex-direction: column; align-items: center; justify-content: center;
    gap: 8px;
  }}
  .st img {{ width: 108px; height: 108px; object-fit: contain; }}
  .st span {{
    font-size: 22px; font-weight: 900;
    background: #ffffff; border: 3px solid #111111;
    border-radius: 999px; padding: 3px 14px;
  }}

  .center-band {{
    display: grid;
    grid-template-columns: 185px 1fr 185px;
    gap: 18px;
    align-items: center;
    margin: 22px 0;
  }}
  .side-col {{
    display: flex; flex-direction: column; gap: 22px;
  }}
  .hero-card {{
    background: #ffffff;
    border: 7px solid #111111;
    border-radius: 40px;
    box-shadow: 12px 14px 0 #111111;
    padding: 36px 26px;
    text-align: center;
    display: flex; flex-direction: column; align-items: center; gap: 18px;
  }}
  .hero-card img {{
    width: 170px; height: 170px;
    border-radius: 38px;
    border: 6px solid #111111;
    box-shadow: 6px 8px 0 #111111;
  }}
  .h-title {{
    font-size: 58px; font-weight: 900; line-height: 1.08; letter-spacing: -1px;
  }}
  .h-sub {{
    font-size: 25px; font-weight: 800; color: #3f3f46; line-height: 1.4;
  }}
  .h-pill {{
    background: #f7e018;
    border: 5px solid #111111;
    box-shadow: 5px 6px 0 #111111;
    border-radius: 999px;
    padding: 12px 26px;
    font-size: 24px; font-weight: 900;
  }}
</style>
</head>
<body>
<div class="page">
  <div class="s-row">{top_row}</div>
  <div class="center-band">
    <div class="side-col">{mid_left}</div>
    <div class="hero-card">
      <img src="{logo}" />
      <div class="h-title">阿达西一起玩</div>
      <div class="h-sub">12 款朋友聚会<br/>线下游戏合集</div>
      <div class="h-pill">3–16人 · 传手机秒开</div>
    </div>
    <div class="side-col">{mid_right}</div>
  </div>
  <div class="s-row">{bot_row}</div>
</div>
</body>
</html>"""


def main() -> None:
    icons = {p.stem: b64_img(p) for p in sorted(ICONS_DIR.glob("*.png"))}
    logo = b64_img(LOGO_PATH)
    render_html_to_png(build_cover_a(icons, logo), OUT_DIR / "cover-a.png")
    render_html_to_png(build_cover_b(icons, logo), OUT_DIR / "cover-b.png")
    render_html_to_png(build_cover_c(icons, logo), OUT_DIR / "cover-c.png")


if __name__ == "__main__":
    main()
