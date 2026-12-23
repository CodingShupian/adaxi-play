#!/usr/bin/env python3
"""
生成 12 款粗描边波普多巴胺风（Neo-Pop）定制 SVG 矢量插画：
1. 输出至 wechat-miniprogram/miniprogram/assets/icons/<id>.svg（供微信小程序 <image> 直接加载）
2. 输出至 src/data/pop-icons.js（供 H5 内嵌试玩版直接内联渲染）
"""

import base64
import json
import re
import struct
import subprocess
import tempfile
import zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
MP_ICONS_DIR = ROOT / "wechat-miniprogram" / "miniprogram" / "assets" / "icons"
JS_ICONS_FILE = ROOT / "src" / "data" / "pop-icons.js"
CHROME_BIN = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"

POP_SVGS = {
    "undercover": """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80" fill="none">
  <circle cx="34" cy="34" r="21" fill="#F7E018" stroke="#111111" stroke-width="3.6"/>
  <circle cx="34" cy="34" r="14" fill="#FFFDF5" stroke="#111111" stroke-width="2.8"/>
  <path d="M50 50L68 68" stroke="#111111" stroke-width="9" stroke-linecap="round"/>
  <path d="M50 50L68 68" stroke="#3FA9F5" stroke-width="4" stroke-linecap="round"/>
  <circle cx="29" cy="32" r="2.6" fill="#111111"/>
  <circle cx="39" cy="32" r="2.6" fill="#111111"/>
  <path d="M28 39C31 42 37 42 40 39" stroke="#111111" stroke-width="2.8" stroke-linecap="round"/>
</svg>""",
    "spyfall": """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80" fill="none">
  <polygon points="10,20 30,14 50,22 70,14 70,60 50,68 30,60 10,66" fill="#FFFDF5" stroke="#111111" stroke-width="3.6" stroke-linejoin="round"/>
  <line x1="30" y1="14" x2="30" y2="60" stroke="#111111" stroke-width="2.6"/>
  <line x1="50" y1="22" x2="50" y2="68" stroke="#111111" stroke-width="2.6"/>
  <path d="M40 16C32 16 26 22 26 30C26 40 40 53 40 53C40 53 54 40 54 30C54 22 48 16 40 16Z" fill="#FF3B5C" stroke="#111111" stroke-width="3.4" stroke-linejoin="round"/>
  <circle cx="40" cy="29" r="5.5" fill="#F7E018" stroke="#111111" stroke-width="2.6"/>
</svg>""",
    "werewolf": """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80" fill="none">
  <polygon points="18,32 24,10 38,26" fill="#FF6A1A" stroke="#111111" stroke-width="3.4" stroke-linejoin="round"/>
  <polygon points="62,32 56,10 42,26" fill="#FF6A1A" stroke="#111111" stroke-width="3.4" stroke-linejoin="round"/>
  <circle cx="40" cy="44" r="24" fill="#F7E018" stroke="#111111" stroke-width="3.6"/>
  <path d="M22 44C26 52 33 56 40 56C47 56 54 52 58 44" fill="#FFFDF5" stroke="#111111" stroke-width="2.6"/>
  <circle cx="31" cy="39" r="4" fill="#111111"/>
  <circle cx="49" cy="39" r="4" fill="#111111"/>
  <circle cx="32.5" cy="37.5" r="1.4" fill="#FFFDF5"/>
  <circle cx="50.5" cy="37.5" r="1.4" fill="#FFFDF5"/>
  <polygon points="35,48 45,48 40,55" fill="#111111"/>
</svg>""",
    "avalon": """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80" fill="none">
  <path d="M40 10L64 19V39C64 55 40 70 40 70C40 70 16 55 16 39V19L40 10Z" fill="#3FA9F5" stroke="#111111" stroke-width="3.6" stroke-linejoin="round"/>
  <path d="M40 18L56 24V38C56 49 40 60 40 60C40 60 24 49 24 38V24L40 18Z" fill="#FFFDF5" stroke="#111111" stroke-width="2.6" stroke-linejoin="round"/>
  <polygon points="40,26 44,35 53,36 46,42 48,51 40,46 32,51 34,42 27,36 36,35" fill="#FF6A1A" stroke="#111111" stroke-width="2.4" stroke-linejoin="round"/>
</svg>""",
    "poker": """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80" fill="none">
  <rect x="12" y="16" width="38" height="52" rx="7" transform="rotate(-12 12 16)" fill="#F7E018" stroke="#111111" stroke-width="3.4"/>
  <rect x="28" y="13" width="38" height="52" rx="7" transform="rotate(8 28 13)" fill="#FFFDF5" stroke="#111111" stroke-width="3.4"/>
  <path d="M38 24L42 35M38 24L34 35M35.5 31.5H40.5" stroke="#FF2E5B" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="M46 43C46 39 51 39 51 43C51 39 56 39 56 43C56 48 51 53 51 53C51 53 46 48 46 43Z" fill="#FF2E5B" stroke="#111111" stroke-width="2.2" stroke-linejoin="round"/>
</svg>""",
    "charades": """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80" fill="none">
  <path d="M16 32L52 16V62L16 46V32Z" fill="#F7E018" stroke="#111111" stroke-width="3.6" stroke-linejoin="round"/>
  <rect x="10" y="31" width="10" height="16" rx="4" fill="#FF6A1A" stroke="#111111" stroke-width="3.2"/>
  <path d="M22 48L27 64H35L30 50" fill="#FFFDF5" stroke="#111111" stroke-width="3.2" stroke-linejoin="round"/>
  <path d="M60 26L69 20M62 39H72M60 52L69 58" stroke="#111111" stroke-width="3.6" stroke-linecap="round"/>
</svg>""",
    "truth": """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80" fill="none">
  <path d="M40 66C40 66 12 49 12 30C12 19 20 12 29 12C35 12 38 16 40 20C42 16 45 12 51 12C60 12 68 19 68 30C68 49 40 66 40 66Z" fill="#F7E018" stroke="#111111" stroke-width="3.6" stroke-linejoin="round"/>
  <polygon points="37,25 47,25 40,38 49,38 34,56 38,42 30,42" fill="#FF2E5B" stroke="#111111" stroke-width="2.6" stroke-linejoin="round"/>
</svg>""",
    "bomb": """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80" fill="none">
  <circle cx="36" cy="48" r="22" fill="#27272A" stroke="#111111" stroke-width="3.6"/>
  <path d="M26 39C28 34 32 32 36 32" stroke="#FFFDF5" stroke-width="3.4" stroke-linecap="round"/>
  <rect x="31" y="21" width="12" height="8" rx="3" fill="#FFFDF5" stroke="#111111" stroke-width="3"/>
  <path d="M40 21C44 13 54 13 58 19" stroke="#111111" stroke-width="3.6" stroke-linecap="round"/>
  <polygon points="62,10 65,17 72,18 66,22 68,29 62,25 56,29 58,22 52,18 59,17" fill="#F7E018" stroke="#111111" stroke-width="2.4" stroke-linejoin="round"/>
</svg>""",
    "taboo": """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80" fill="none">
  <circle cx="40" cy="40" r="26" fill="#FFFDF5" stroke="#111111" stroke-width="3.6"/>
  <circle cx="40" cy="40" r="19" fill="#FF3B5C" stroke="#111111" stroke-width="3.2"/>
  <circle cx="40" cy="40" r="12" fill="#FFFDF5" stroke="#111111" stroke-width="2.8"/>
  <line x1="25" y1="25" x2="55" y2="55" stroke="#111111" stroke-width="7.5" stroke-linecap="round"/>
  <line x1="25" y1="25" x2="55" y2="55" stroke="#FF3B5C" stroke-width="3.6" stroke-linecap="round"/>
</svg>""",
    "dice": """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80" fill="none">
  <polygon points="40,10 68,24 40,38 12,24" fill="#FFFDF5" stroke="#111111" stroke-width="3.4" stroke-linejoin="round"/>
  <polygon points="12,24 40,38 40,68 12,54" fill="#F7E018" stroke="#111111" stroke-width="3.4" stroke-linejoin="round"/>
  <polygon points="68,24 40,38 40,68 68,54" fill="#FFFDF5" stroke="#111111" stroke-width="3.4" stroke-linejoin="round"/>
  <circle cx="40" cy="24" r="4.2" fill="#FF2E5B" stroke="#111111" stroke-width="2.2"/>
  <circle cx="22" cy="40" r="3.5" fill="#111111"/>
  <circle cx="30" cy="52" r="3.5" fill="#111111"/>
  <circle cx="50" cy="44" r="3.5" fill="#FF2E5B" stroke="#111111" stroke-width="1.8"/>
  <circle cx="58" cy="52" r="3.5" fill="#111111"/>
  <circle cx="50" cy="56" r="3.5" fill="#111111"/>
</svg>""",
    "wheel": """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80" fill="none">
  <circle cx="40" cy="43" r="25" fill="#FFFDF5" stroke="#111111" stroke-width="3.6"/>
  <path d="M40 43L40 18A25 25 0 0 1 65 43Z" fill="#FF6A1A" stroke="#111111" stroke-width="2.6"/>
  <path d="M40 43L65 43A25 25 0 0 1 40 68Z" fill="#F7E018" stroke="#111111" stroke-width="2.6"/>
  <path d="M40 43L40 68A25 25 0 0 1 15 43Z" fill="#00D084" stroke="#111111" stroke-width="2.6"/>
  <path d="M40 43L15 43A25 25 0 0 1 40 18Z" fill="#3FA9F5" stroke="#111111" stroke-width="2.6"/>
  <circle cx="40" cy="43" r="7.5" fill="#111111"/>
  <circle cx="40" cy="43" r="3" fill="#FFFDF5"/>
  <polygon points="33,10 47,10 40,22" fill="#FF2E5B" stroke="#111111" stroke-width="2.6" stroke-linejoin="round"/>
</svg>""",
    "finger": """<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80" fill="none">
  <rect x="26" y="12" width="28" height="56" rx="14" transform="rotate(24 40 40)" fill="#FFFDF5" stroke="#111111" stroke-width="3.6"/>
  <circle cx="44" cy="30" r="3" fill="#111111"/>
  <circle cx="52" cy="34" r="3" fill="#111111"/>
  <path d="M42 40C45 43 49 43 51 40" stroke="#111111" stroke-width="2.8" stroke-linecap="round"/>
  <circle cx="33" cy="52" r="7.5" fill="#F7E018" stroke="#111111" stroke-width="2.6"/>
</svg>""",
}


def render_transparent_pngs(svgs: dict, out_dir: Path, size: int = 240):
    """使用无头 Chrome + HTML5 透明 Canvas 将全部 SVG 精准栅格化为真正透明底（RGBA）高清 PNG"""
    html = f"""<!doctype html>
<html>
<head><meta charset="utf-8"></head>
<body>
<pre id="out"></pre>
<script>
const SVGS = {json.dumps(svgs, ensure_ascii=False)};
const SIZE = {size};
async function renderOne(svgText) {{
  return new Promise((resolve, reject) => {{
    const img = new Image();
    img.onload = () => {{
      const c = document.createElement('canvas');
      c.width = SIZE;
      c.height = SIZE;
      const ctx = c.getContext('2d');
      ctx.clearRect(0, 0, SIZE, SIZE);
      ctx.drawImage(img, 0, 0, SIZE, SIZE);
      resolve(c.toDataURL('image/png'));
    }};
    img.onerror = (e) => reject(new Error('SVG load error'));
    const b64 = btoa(unescape(encodeURIComponent(svgText)));
    img.src = 'data:image/svg+xml;base64,' + b64;
  }});
}}
(async () => {{
  const results = {{}};
  for (const [k, v] of Object.entries(SVGS)) {{
    results[k] = await renderOne(v);
  }}
  document.getElementById('out').textContent = '__PNG_JSON_START__' + JSON.stringify(results) + '__PNG_JSON_END__';
}})();
</script>
</body>
</html>"""
    with tempfile.NamedTemporaryFile("w", suffix=".html", delete=False, encoding="utf-8") as f:
        f.write(html)
        tmp_html = Path(f.name)
    try:
        res = subprocess.run(
            [
                CHROME_BIN,
                "--headless=new",
                "--disable-gpu",
                "--no-sandbox",
                "--virtual-time-budget=5000",
                "--dump-dom",
                tmp_html.as_uri(),
            ],
            capture_output=True,
            text=True,
            check=True,
        )
        m = re.search(r"__PNG_JSON_START__(.*?)__PNG_JSON_END__", res.stdout, re.S)
        if not m:
            raise RuntimeError(f"Chrome 未输出 PNG JSON:\n{res.stdout[:500]}\n{res.stderr[:500]}")
        data_map = json.loads(m.group(1))
        for key, data_url in data_map.items():
            b64_part = data_url.split(",", 1)[1]
            png_bytes = base64.b64decode(b64_part)
            (out_dir / f"{key}.png").write_bytes(png_bytes)
            # 校验角落像素 alpha == 0
            pos = 8
            idat = bytearray()
            while pos < len(png_bytes):
                length = struct.unpack(">I", png_bytes[pos : pos + 4])[0]
                ctype = png_bytes[pos + 4 : pos + 8]
                if ctype == b"IDAT":
                    idat.extend(png_bytes[pos + 8 : pos + 8 + length])
                pos += 12 + length
            raw = zlib.decompress(bytes(idat))
            corner = tuple(raw[1:5])
            assert corner[3] == 0, f"{key}.png 角落像素不是透明底: {corner}"
    finally:
        tmp_html.unlink(missing_ok=True)


def main():
    MP_ICONS_DIR.mkdir(parents=True, exist_ok=True)
    # 清理旧 svg，只保留真机 100% 兼容且透明底的 Retina PNG
    for old_svg in MP_ICONS_DIR.glob("*.svg"):
        old_svg.unlink()

    render_transparent_pngs(POP_SVGS, MP_ICONS_DIR, size=240)

    js_out = (
        "// 自动生成的 12 款粗描边波普多巴胺风定制 SVG 图标\n"
        f"const POP_ICONS = {json.dumps(POP_SVGS, ensure_ascii=False, indent=2)};\n"
    )
    JS_ICONS_FILE.write_text(js_out, encoding="utf-8")
    print(f"✅ 已生成 {len(POP_SVGS)} 个真正透明底 240×240 波普 PNG 图标至 {MP_ICONS_DIR} 与 {JS_ICONS_FILE}")


if __name__ == "__main__":
    main()
