#!/usr/bin/env python3
"""
打包 12 款朋友聚会游戏大厅内嵌试玩版 dist/party-hall-inline.html
采用已确认的「方案 B · 潮玩便当盒混排风（Bento Neo-Pop）」：
暖米白漫画波点画布 + 高饱和多巴胺糖果色块 + 粗黑描边硬阴影 + 12 款定制波普 SVG 插画。
"""

import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT_INLINE = ROOT / "dist" / "party-hall-inline.html"

HALL_CSS = """
*, *::before, *::after { box-sizing: border-box; -webkit-tap-highlight-color: transparent; }
html, body {
  margin: 0;
  padding: 0;
  background: transparent;
  color: var(--foreground, #111111);
  font-family: var(--font-sans, 'PingFang SC', 'Hiragino Sans GB', -apple-system, sans-serif);
  touch-action: manipulation;
}
button, input { font-family: inherit; color: inherit; }
button {
  cursor: pointer;
  border: none;
  background: none;
  padding: 0;
  user-select: none;
  -webkit-user-select: none;
  -webkit-touch-callout: none;
}
#app { display: flex; flex-direction: column; gap: 12px; width: 100%; }

/* ===== 方案 B：潮玩便当盒波普画布与网格 ===== */
.bento-surface {
  background-color: #fff9ee;
  background-image: radial-gradient(rgba(17, 17, 17, 0.085) 1.2px, transparent 1.2px);
  background-size: 14px 14px;
  border-radius: 22px;
  border: 2.5px solid #111111;
  box-shadow: 0 5px 0 #111111;
  padding: 15px 13px 16px;
  color: #111111;
}

.b-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 10px 13px;
  border-radius: 16px;
  background: #fff9ee;
  border: 2.5px solid #111111;
  box-shadow: 3px 4px 0 #111111;
}
.b-brand {
  font-size: 21px;
  font-weight: 900;
  color: #111111;
  letter-spacing: -0.3px;
}
.b-rand-btn {
  padding: 7px 13px;
  border-radius: 999px;
  background: #f7e018;
  border: 2px solid #111111;
  box-shadow: 2px 3px 0 #111111;
  font-size: 12px;
  font-weight: 900;
  color: #111111;
  flex-shrink: 0;
  transition: transform 0.12s ease;
}
.b-rand-btn:active { transform: translate(1px, 2px); box-shadow: 1px 1px 0 #111111; }

.b-bento {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 11px;
}
.b-card {
  text-align: left;
  border-radius: 18px;
  border: 2.5px solid #111111;
  box-shadow: 3px 4px 0 #111111;
  padding: 13px 12px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 6px;
  color: #111111;
  transition: transform 0.12s ease, box-shadow 0.12s ease;
}
.b-card:active {
  transform: translate(2px, 2px);
  box-shadow: 1px 2px 0 #111111;
}
.b-span-2 {
  grid-column: span 2;
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
  padding: 14px 14px;
  gap: 10px;
}

/* 高饱和多巴胺波普色块 */
.b-bg-orange { background: #ff6a1a; }
.b-bg-blue { background: #3fa9f5; }
.b-bg-purple { background: #a77bff; }
.b-bg-green { background: #00d084; }
.b-bg-yellow { background: #f7e018; }
.b-bg-pink { background: #ff5492; }
.b-bg-cyan { background: #4fe3f5; }
.b-bg-amber { background: #ff9f1c; }
.b-bg-lime { background: #b8f24d; }
.b-bg-coral { background: #ff7a59; }
.b-bg-violet { background: #c084fc; }
.b-bg-sky { background: #56c2ff; }

.b-tag {
  display: inline-block;
  align-self: flex-start;
  padding: 2px 8px;
  border-radius: 6px;
  background: #111111;
  color: #ffffff;
  font-size: 10.5px;
  font-weight: 800;
}
.bw-left {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 5px;
}
.b-name {
  font-size: 17.5px;
  font-weight: 900;
  color: #111111;
  line-height: 1.15;
}
.b-name-lg {
  font-size: 22px;
}
.b-sub {
  font-size: 11.5px;
  font-weight: 700;
  color: rgba(17, 17, 17, 0.8);
  line-height: 1.35;
}
.bw-pills {
  display: flex;
  gap: 6px;
  margin-top: 3px;
}
.b-row-foot {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  margin-top: 2px;
}
.b-badge {
  display: inline-block;
  padding: 2px 8px;
  border-radius: 7px;
  background: #ffffff;
  border: 2px solid #111111;
  font-size: 10.5px;
  font-weight: 900;
  color: #111111;
}
.b-badge-y { background: #f7e018; }
.b-big-art { width: 74px; height: 74px; flex-shrink: 0; }
.b-big-art svg, .b-mini-art svg { width: 100%; height: 100%; display: block; }
.b-mini-art { width: 52px; height: 52px; flex-shrink: 0; }

/* ===== 子游戏页面：统一 Neo-Pop 粗描边硬阴影风格 ===== */
.topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 10px 12px;
  border-radius: 16px;
  background: #fff9ee;
  border: 2.5px solid #111111;
  box-shadow: 3px 4px 0 #111111;
  color: #111111;
}
.back-btn {
  padding: 6px 12px;
  border-radius: 999px;
  background: #f7e018;
  border: 2px solid #111111;
  color: #111111;
  font-size: 12px;
  font-weight: 900;
}
.topbar-title { font-size: 15.5px; font-weight: 900; flex: 1; text-align: center; color: #111111; }
.topbar-right { display: flex; align-items: center; gap: 6px; }

.card {
  background: #ffffff;
  color: #111111;
  border: 2.5px solid #111111;
  border-radius: 18px;
  padding: 14px;
  box-shadow: 3px 4px 0 #111111;
}
.lbl { font-size: 14px; font-weight: 900; color: #111111; }
.sub { font-size: 12px; color: #3f3f46; font-weight: 600; line-height: 1.45; }
.row-between { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.row-gap { display: flex; align-items: center; gap: 8px; }
.flex-1 { flex: 1; }
.list-col { display: flex; flex-direction: column; gap: 8px; }
.center-col { display: flex; flex-direction: column; align-items: center; gap: 12px; text-align: center; }

.stepper { display: flex; align-items: center; gap: 10px; }
.sbtn { width: 32px; height: 32px; border-radius: 10px; background: #f7e018; border: 2px solid #111111; color: #111111; font-size: 18px; font-weight: 900; }
.sval { min-width: 24px; text-align: center; font-size: 18px; font-weight: 900; color: #111111; }
.role-trio { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-top: 12px; }
.rbox { border-radius: 14px; padding: 10px 6px; text-align: center; font-size: 12px; font-weight: 800; display: flex; flex-direction: column; align-items: center; gap: 4px; color: #111111; border: 2px solid #111111; }
.rbox strong { font-size: 22px; font-weight: 900; }
.r-civ { background: #3fa9f5; }
.r-uc { background: #ff5492; }
.r-bl { background: #f7e018; }
.mini-st { display: flex; gap: 8px; }
.mbtn { width: 26px; height: 26px; border-radius: 8px; background: #ffffff; border: 2px solid #111111; color: #111111; font-weight: 900; }

.chips-wrap { display: flex; flex-wrap: wrap; gap: 6px; }
.chip {
  padding: 6px 11px;
  border-radius: 999px;
  background: #fff9ee;
  border: 2px solid #111111;
  font-size: 12px;
  font-weight: 800;
  color: #111111;
}
.chip.is-on { background: #ff6a1a; color: #ffffff; }
.chip.is-crossed { opacity: 0.35; text-decoration: line-through; }
.mini-btn {
  padding: 6px 11px;
  border-radius: 10px;
  background: #ffffff;
  border: 2px solid #111111;
  box-shadow: 2px 2px 0 #111111;
  color: #111111;
  font-size: 12px;
  font-weight: 900;
}
.mini-btn.is-on { background: #f7e018; }
.mini-btn:disabled { opacity: 0.4; }

.seg { display: flex; gap: 6px; background: #fff3d6; border: 2px solid #111111; padding: 4px; border-radius: 13px; }
.seg-b { flex: 1; height: 34px; border-radius: 9px; font-size: 12.5px; font-weight: 800; color: #3f3f46; }
.seg-b.is-on { background: #111111; color: #f7e018; }

.btn-main, .btn-ok, .btn-danger, .btn-warn, .btn-blue, .btn-sec {
  width: 100%;
  height: 46px;
  border-radius: 15px;
  border: 2.5px solid #111111;
  box-shadow: 3px 4px 0 #111111;
  font-size: 15px;
  font-weight: 900;
}
.btn-main { background: #ff6a1a; color: #ffffff; }
.btn-ok { background: #00d084; color: #111111; }
.btn-danger { background: #ff5492; color: #ffffff; }
.btn-warn { background: #f7e018; color: #111111; }
.btn-blue { background: #3fa9f5; color: #111111; }
.btn-sec { background: #ffffff; color: #111111; }
button:disabled { opacity: 0.42; cursor: not-allowed; }

.flip-box {
  width: 100%;
  min-height: 290px;
  border-radius: 22px;
  padding: 24px 18px;
  background: #f7e018;
  border: 3px solid #111111;
  box-shadow: 4px 5px 0 #111111;
  color: #111111;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 12px;
  text-align: center;
  cursor: pointer;
}
.flip-box.is-open { background: #3fa9f5; }
.flip-box.is-gold { background: #f7e018; }
.flip-box.is-red { background: #ff5492; }
.giant-av { font-size: 56px; }
.giant-word { font-size: 34px; font-weight: 900; color: #111111; letter-spacing: 1px; }
.big-name { font-size: 20px; font-weight: 900; color: #111111; }
.cta-txt { font-size: 15px; font-weight: 900; color: #111111; }
.td-big { font-size: 19px; font-weight: 900; line-height: 1.5; color: #111111; }
.pill { display: inline-block; padding: 4px 12px; border-radius: 999px; background: #ffffff; border: 2px solid #111111; color: #111111; font-size: 12px; font-weight: 900; }
.pill-hl { background: #111111; color: #f7e018; }

.stat-bar { display: flex; flex-wrap: wrap; gap: 6px; font-size: 12px; }
.stat-bar span { padding: 5px 11px; border-radius: 999px; background: #ffffff; border: 2px solid #111111; color: #111111; font-weight: 800; }
.pgrid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px; width: 100%; }
.ptile { padding: 12px; border-radius: 16px; background: #ffffff; border: 2.5px solid #111111; box-shadow: 2px 3px 0 #111111; color: #111111; text-align: left; }
.ptile.is-out { opacity: 0.45; background: #f4f4f5; }
.ptile.is-picked { background: #f7e018; }
.pt-top { display: flex; justify-content: space-between; align-items: center; font-size: 14px; font-weight: 900; }
.pt-sub { font-size: 11.5px; color: #3f3f46; font-weight: 700; margin-top: 4px; }
.eye-btn { padding: 2px 6px; border-radius: 8px; background: #fff9ee; border: 1.5px solid #111111; font-size: 13px; }

.hero-win {
  border-radius: 20px;
  padding: 20px 16px;
  text-align: center;
  background: #00d084;
  border: 2.5px solid #111111;
  box-shadow: 3px 4px 0 #111111;
  color: #111111;
}
.hero-win.is-gold { background: #f7e018; }
.hero-win.is-red { background: #ff5492; }
.hw-em { font-size: 42px; }
.hw-t { font-size: 20px; font-weight: 900; color: #111111; }
.hw-s { font-size: 13px; color: #111111; font-weight: 700; margin-top: 6px; }
.cmp-row { display: grid; grid-template-columns: repeat(2, 1fr); gap: 8px; }
.cmp-box { border-radius: 15px; padding: 12px; text-align: center; color: #111111; border: 2px solid #111111; }
.cmp-box strong { display: block; font-size: 20px; margin-top: 4px; }
.cmp-box.is-ring { box-shadow: 0 0 0 3px #f7e018; }
.hold-word { font-size: 28px; font-weight: 900; padding: 14px 28px; border-radius: 14px; background: #fff9ee; border: 2px solid #111111; color: #111111; filter: blur(10px); transition: filter 0.12s; cursor: pointer; }
.hold-word.is-show { filter: blur(0); }

.clock-big { font-size: 32px; font-weight: 900; color: #111111; }
.clock-sm { font-size: 14px; font-weight: 900; color: #111111; background: #f7e018; padding: 3px 9px; border-radius: 999px; border: 2px solid #111111; }
.btrack { width: 100%; height: 12px; border-radius: 999px; background: #fff9ee; border: 2px solid #111111; position: relative; overflow: hidden; }
.bsafe { position: absolute; top: 0; bottom: 0; border-radius: 999px; background: #ff6a1a; }
.kdisplay { width: 100%; height: 46px; border-radius: 13px; background: #f7e018; border: 2px solid #111111; display: grid; place-items: center; font-size: 22px; font-weight: 900; color: #111111; }
.keypad { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
.kbtn { height: 50px; border-radius: 14px; background: #ffffff; border: 2.5px solid #111111; box-shadow: 2px 3px 0 #111111; color: #111111; font-size: 20px; font-weight: 900; }
.k-ok { background: #ff6a1a; color: #ffffff; font-size: 16px; }
.is-red-bg { background: #ff5492; }
.forbid-pill { padding: 8px; border-radius: 11px; background: #ff5492; border: 2px solid #111111; font-size: 15px; font-weight: 900; color: #ffffff; }

/* Poker */
@keyframes wobble { 0%,100%{transform:rotate(0)} 25%{transform:rotate(-5deg) translateX(-8px)} 75%{transform:rotate(5deg) translateX(8px)} }
.is-shake { animation: wobble 0.35s ease; }
.poker-card { width: 224px; height: 316px; border-radius: 20px; position: relative; box-shadow: 5px 6px 0 #111111; cursor: pointer; display: flex; align-items: center; justify-content: center; border: 3px solid #111111; }
.poker-card.is-back { background: #ff6a1a; padding: 10px; }
.pk-back-in { width: 100%; height: 100%; border-radius: 12px; border: 2.5px dashed #111111; background: #f7e018; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px; }
.pk-em { font-size: 64px; }
.pk-bt { font-size: 14px; font-weight: 900; color: #111111; }
.poker-card.is-face { background: #ffffff; color: #111111; }
.poker-card.is-red { color: #e11d48; }
.pk-c { position: absolute; display: flex; flex-direction: column; align-items: center; line-height: 1.05; font-size: 20px; }
.pk-tl { top: 12px; left: 14px; }
.pk-br { bottom: 12px; right: 14px; transform: rotate(180deg); }
.pk-mid { text-align: center; }
.pk-art { font-size: 86px; line-height: 1; }
.pk-fn { font-size: 16px; font-weight: 900; margin-top: 6px; }
.pk-hist { padding: 4px 9px; border-radius: 8px; background: #ffffff; border: 2px solid #111111; color: #111111; font-size: 13px; font-weight: 900; }
.pk-hist.is-red { background: #fff0f4; color: #e11d48; }

/* Dice */
.dice-cup { position: relative; height: 256px; border-radius: 22px; background: #00d084; border: 3px solid #111111; box-shadow: 4px 5px 0 #111111; overflow: hidden; display: flex; align-items: center; justify-content: center; padding: 16px; }
.dice-tray { display: flex; flex-wrap: wrap; justify-content: center; gap: 14px; max-width: 240px; }
.die { width: 62px; height: 62px; border-radius: 14px; background: #ffffff; border: 2.5px solid #111111; padding: 8px; display: grid; grid-template-columns: repeat(3, 1fr); place-items: center; box-shadow: 2px 3px 0 #111111; }
.pip { width: 10px; height: 10px; border-radius: 50%; background: transparent; }
.pip.on { background: #111111; }
.pip.on.red { background: #e11d48; }
.cup-lid { position: absolute; inset: 0; background: #f7e018; color: #111111; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; transition: transform 0.25s ease, opacity 0.2s ease; }
.lid-peek { transform: translateY(-74%); }
.lid-open { transform: translateY(-105%); opacity: 0; pointer-events: none; }

/* Wheel */
.wheel-wrap { position: relative; display: flex; justify-content: center; align-items: center; padding: 18px 0 8px; background: #fff9ee; border-radius: 22px; border: 2.5px solid #111111; box-shadow: 3px 4px 0 #111111; }
.wheel-ptr { position: absolute; top: 2px; left: 50%; transform: translateX(-50%); font-size: 26px; color: #ff2e5b; z-index: 5; }
.wheel-go { position: absolute; width: 62px; height: 62px; border-radius: 50%; background: #111111; border: 4px solid #f7e018; font-weight: 900; color: #f7e018; font-size: 16px; }
.inp { height: 38px; padding: 0 12px; border-radius: 11px; background: #fff9ee; border: 2px solid #111111; color: #111111; font-size: 13px; font-weight: 700; outline: none; }

/* Finger Roulette */
.finger-arena { position: relative; width: 100%; height: 370px; border-radius: 22px; background: #3fa9f5; border: 3px solid #111111; box-shadow: 4px 5px 0 #111111; color: #111111; overflow: hidden; display: flex; align-items: center; justify-content: center; touch-action: none; }
.fg-hud { text-align: center; padding: 16px; font-size: 15px; font-weight: 900; color: #111111; pointer-events: none; }
.f-ring { position: absolute; width: 74px; height: 74px; border-radius: 50%; border: 5px solid #111111; background: #f7e018; transform: translate(-50%, -50%); display: grid; place-items: center; font-size: 22px; font-weight: 900; color: #111111; pointer-events: none; }
.f-ring.is-win { width: 104px; height: 104px; border-width: 6px; font-size: 32px; background: #00d084; }
.f-ring.is-lose { opacity: 0.22; }

#toast-root { position: fixed; top: 10px; left: 50%; transform: translateX(-50%); z-index: 99; pointer-events: none; }
.toast { background: #111111; border: 2px solid #f7e018; padding: 8px 15px; border-radius: 999px; font-size: 13px; font-weight: 900; color: #f7e018; margin-bottom: 6px; box-shadow: 2px 3px 0 #ff6a1a; }
"""


def extract_var(path: Path) -> str:
    txt = path.read_text(encoding="utf-8")
    txt = re.sub(r"^\s*import\s+[\s\S]*?from\s+['\"][^'\"]+['\"];?\s*$", "", txt, flags=re.MULTILINE)
    txt = re.sub(r"^(\s*)export\s+(?=(?:const|let|var|function)\b)", r"\1", txt, flags=re.MULTILINE)
    txt = re.sub(r"module\.exports\s*=\s*\{[\s\S]*?\};?", "", txt)
    return txt.strip()


def compact_css(css: str) -> str:
    css = re.sub(r"/\*[\s\S]*?\*/", "", css)
    css = re.sub(r"\s+", " ", css)
    css = re.sub(r"\s*([{}:;,])\s*", r"\1", css)
    return css.strip()


def compact_js(js: str) -> str:
    # 安全移除整行注释和缩进空行，保持模板字符串与普通字符串 100% 完整
    lines = []
    for line in js.splitlines():
        s = line.strip()
        if not s or s.startswith("//"):
            continue
        lines.append(s)
    out = "\n".join(lines)
    # HTML5 内联 SVG 无需 xmlns 声明，减小体积并避免外链样式字符串
    out = out.replace(' xmlns=\\"http://www.w3.org/2000/svg\\"', "")
    out = out.replace('\\n  ', "")
    out = out.replace('\\n', "")
    return out


def build():
    wb_src = compact_js(extract_var(ROOT / "src/data/wordbank.js"))
    spy_src = compact_js(extract_var(ROOT / "wechat-miniprogram/miniprogram/subpackages/deduction/data/spyfall-locations.js"))
    ice_src = compact_js(extract_var(ROOT / "wechat-miniprogram/miniprogram/subpackages/icebreaker/data/icebreaker-data.js"))
    icons_src = compact_js((ROOT / "src/data/pop-icons.js").read_text(encoding="utf-8").strip())
    hall_js = compact_js((ROOT / "src/hall-app.js").read_text(encoding="utf-8"))
    css_min = compact_css(HALL_CSS)

    html = (
        '<!doctype html><html lang="zh-CN"><head><meta charset="UTF-8" />'
        '<meta name="viewport" content="width=device-width, initial-scale=1.0" />'
        '<title>朋友聚会游戏大厅</title>'
        f'<style>{css_min}</style></head><body>'
        '<div id="app"></div><div id="toast-root"></div>'
        f'<script>{wb_src}\n{spy_src}\n{ice_src}\n{icons_src}\n{hall_js}</script>'
        '</body></html>'
    )
    OUT_INLINE.parent.mkdir(parents=True, exist_ok=True)
    OUT_INLINE.write_text(html, encoding="utf-8")
    print(f"✅ 已生成轻量压缩版（方案 B 潮玩便当盒波普）：{OUT_INLINE} ({OUT_INLINE.stat().st_size / 1024:.1f} KB)")


if __name__ == "__main__":
    build()
