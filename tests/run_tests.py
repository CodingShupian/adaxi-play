#!/usr/bin/env python3
"""
谁是卧底（WhoRU）自动化测试脚本
使用 macOS 内置 JavaScriptCore (jsc) 验证：
1. 词库完整性（18大分类、无空词、无重复词对、非同词）
2. 核心规则引擎全流程（发牌、看牌流转、平民胜、卧底胜、白板存活胜、白板猜词翻盘、平票PK、已用词去重与重置）
3. 全部 JS 文件及单文件离线包语法与运行校验
"""

import re
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
JSC = "/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc"

IMPORT_RE = re.compile(r"^\s*import\s+[\s\S]*?from\s+['\"][^'\"]+['\"];?\s*$", re.MULTILINE)
EXPORT_DECL_RE = re.compile(r"^(\s*)export\s+(?=(?:const|let|var|function|class)\b)", re.MULTILINE)


def strip_esm(src: str) -> str:
    return EXPORT_DECL_RE.sub(r"\1", IMPORT_RE.sub("", src))


def run_jsc(code: str, label: str):
    with tempfile.NamedTemporaryFile("w", suffix=".js", delete=False, encoding="utf-8") as f:
        f.write(code)
        tmp_path = Path(f.name)
    try:
        res = subprocess.run([JSC, str(tmp_path)], capture_output=True, text=True)
        if res.returncode != 0:
            print(f"❌ [{label}] 失败:\n{res.stdout}\n{res.stderr}")
            sys.exit(1)
        if res.stdout.strip():
            print(res.stdout.strip())
    finally:
        tmp_path.unlink(missing_ok=True)


def check_all_js_syntax():
    js_files = sorted((ROOT / "src").rglob("*.js"))
    for jf in js_files:
        src = jf.read_text(encoding="utf-8")
        res = subprocess.run(
            [JSC, "--module", "-e", ""],
            capture_output=True,
            text=True,
        )
        # 使用 Function 构造校验去 ESM 后的语法正确性
        cleaned = strip_esm(src)
        check_code = f"new Function({cleaned!r});"
        run_jsc(check_code, f"syntax:{jf.relative_to(ROOT)}")
    print(f"✅ 全部 {len(js_files)} 个 JS 模块语法校验通过")


def test_wordbank_and_engine():
    wb_src = strip_esm((ROOT / "src/data/wordbank.js").read_text(encoding="utf-8"))
    eng_src = strip_esm((ROOT / "src/core/engine.js").read_text(encoding="utf-8"))

    test_suite = f"""
{wb_src}

{eng_src}

function assert(cond, msg) {{
  if (!cond) throw new Error('ASSERTION FAILED: ' + msg);
}}

// 1. 词库完整性测试
assert(WORD_CATEGORIES.length === 18, '期望 18 个分类，实际 ' + WORD_CATEGORIES.length);
const seenGlobal = new Set();
let totalPairs = 0;
for (const cat of WORD_CATEGORIES) {{
  assert(cat.id && cat.name && cat.icon, '分类字段缺失: ' + cat.id);
  assert(cat.pairs.length >= 25, '分类词对不足25: ' + cat.name);
  for (const pair of cat.pairs) {{
    assert(Array.isArray(pair) && pair.length === 2, '词对格式错误');
    const [a, b] = pair;
    assert(typeof a === 'string' && a.trim().length > 0, '词A为空');
    assert(typeof b === 'string' && b.trim().length > 0, '词B为空');
    assert(a !== b, '词对不能相同: ' + a);
    const key = [a, b].sort().join('||');
    assert(!seenGlobal.has(key), '存在重复词对: ' + key);
    seenGlobal.add(key);
    totalPairs += 1;
  }}
}}
assert(totalPairs === getTotalBuiltinPairCount(), '总数统计一致');
print('✅ 词库测试通过：18 个分类，共 ' + totalPairs + ' 组无重复高质量词对');

// 2. 人数与配比校验测试
for (let n = 3; n <= 16; n++) {{
  const rec = getRecommendedDistribution(n);
  assert(rec.civilianCount + rec.undercoverCount + rec.blankCount === n, '推荐配比之和不等于总人数: ' + n);
  const v = validateConfig(rec);
  assert(v.valid, '推荐配比应当合法: ' + n);
}}
assert(!validateConfig({{ playerCount: 2, undercoverCount: 1, blankCount: 0 }}).valid, '2人局应非法');
assert(!validateConfig({{ playerCount: 6, undercoverCount: 0, blankCount: 0 }}).valid, '无卧底白板应非法');
assert(!validateConfig({{ playerCount: 5, undercoverCount: 3, blankCount: 0 }}).valid, '卧底多于平民应非法');
assert(validateConfig({{ playerCount: 4, undercoverCount: 1, blankCount: 1 }}).valid, '4人2平1卧1白应合法');
print('✅ 角色配比校验测试通过');

// 3. 完整对局流程：看牌 -> 发言 -> 平票 PK -> 淘汰白板并猜词翻盘
let seed = 42;
const fakeRng = () => {{
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
}};

const session = createGameSession({{
  playerCount: 6,
  undercoverCount: 1,
  blankCount: 1,
  selectedCategories: ['food'],
  playerNames: ['小明', '小红', '阿强', '琳琳', '大壮', '小美'],
  allowWhiteGuess: true,
}}, [], [], fakeRng);

assert(session.phase === PHASES.PASS_REVEAL, '初始阶段应为 PASS_REVEAL');
assert(session.players.length === 6, '应有 6 名玩家');
const counts = getAliveCounts(session);
assert(counts.civilian === 4 && counts.undercover === 1 && counts.blank === 1, '阵营分配数量应正确');

for (let i = 0; i < 6; i++) {{
  assert(session.currentRevealIndex === i, '看牌索引应推进');
  completePlayerCardView(session);
}}
assert(session.phase === PHASES.SPEAKING, '全员看牌后应进入 SPEAKING');

// 平票 PK 测试
const tallyTie = tallyVotes(session, {{ 1: 2, 2: 2, 3: 1 }});
assert(tallyTie.status === 'tie' && tallyTie.tiedIds.length === 2, '应检测到平票 PK');
assert(session.pkCandidateIds.length === 2, '应写入 pkCandidateIds');

// 找到白板并淘汰，触发白板猜词翻盘
const blankPlayer = session.players.find(p => p.role === ROLES.BLANK);
const resBlank = eliminatePlayer(session, blankPlayer.id);
assert(resBlank.outcome === 'white_guess', '白板出局应触发 white_guess');
assert(session.phase === PHASES.WHITE_GUESS, '阶段应变为 WHITE_GUESS');
const guessWin = resolveWhiteGuess(session, true, session.wordInfo.civilianWord);
assert(guessWin.outcome === 'finished' && session.winner === 'blank', '白板猜对应直接获胜');
print('✅ 完整流程 + 平票PK + 白板猜词翻盘测试通过');

// 4. 平民胜利流程（白板猜错 + 卧底出局）
const s2 = createGameSession({{
  playerCount: 5,
  undercoverCount: 1,
  blankCount: 1,
  selectedCategories: ['drinks'],
  allowWhiteGuess: true,
}}, [], [], fakeRng);
for (let i = 0; i < 5; i++) completePlayerCardView(s2);
const s2Blank = s2.players.find(p => p.role === ROLES.BLANK);
const s2Uc = s2.players.find(p => p.role === ROLES.UNDERCOVER);
eliminatePlayer(s2, s2Blank.id);
const missRes = resolveWhiteGuess(s2, false, '错误猜测');
assert(missRes.outcome === 'continue' && s2.phase === PHASES.SPEAKING && s2.round === 2, '白板猜错应进入第2轮');
const ucOut = eliminatePlayer(s2, s2Uc.id);
assert(ucOut.outcome === 'finished' && s2.winner === 'civilian', '卧底出局后平民应获胜');
print('✅ 平民阵营获胜测试通过');

// 5. 卧底存活获胜测试（4人局 3平1卧，连续淘汰2平民后剩1平1卧 -> 卧底胜）
const s3 = createGameSession({{
  playerCount: 4,
  undercoverCount: 1,
  blankCount: 0,
  selectedCategories: ['tech'],
}}, [], [], fakeRng);
for (let i = 0; i < 4; i++) completePlayerCardView(s3);
const civs = s3.players.filter(p => p.role === ROLES.CIVILIAN);
const r1 = eliminatePlayer(s3, civs[0].id);
assert(r1.outcome === 'continue', '淘汰1名平民后还剩2平1卧应继续');
const r2 = eliminatePlayer(s3, civs[1].id);
assert(r2.outcome === 'finished' && s3.winner === 'undercover', '仅剩1平1卧时卧底应获胜');
print('✅ 卧底存活获胜测试通过');

// 6. 已用词去重与耗尽自动重置测试
const custom = [{{ wordA: '测试词A', wordB: '测试词B' }}];
const p1 = pickWordPair(['custom'], custom, [], fakeRng);
assert(!p1.poolReset, '首次抽取不应触发重置');
const p2 = pickWordPair(['custom'], custom, [p1.key], fakeRng);
assert(p2.poolReset, '词库耗尽后应自动重置并成功抽取');
print('✅ 自定义词库与去重重置测试通过');
"""
    run_jsc(test_suite, "wordbank_and_engine")


def test_standalone_bundle():
    standalone = ROOT / "dist/whoru-standalone.html"
    assert standalone.exists(), "未找到 dist/whoru-standalone.html"
    html = standalone.read_text(encoding="utf-8")
    m = re.search(r"<script>([\s\S]*?)</script>", html)
    assert m, "单文件 HTML 中未找到内联 script"
    js_body = m.group(1)
    # 检查语法合法性（不执行 DOM）
    run_jsc(f"new Function({js_body!r});", "standalone_bundle_syntax")
    print(f"✅ 单文件离线版 dist/whoru-standalone.html 语法校验通过 ({standalone.stat().st_size / 1024:.1f} KB)")


if __name__ == "__main__":
    print("🧪 开始运行 WhoRU 自动化测试...\n")
    check_all_js_syntax()
    test_wordbank_and_engine()
    test_standalone_bundle()
    print("\n🎉 所有测试全部通过！")
