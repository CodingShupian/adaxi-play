#!/usr/bin/env python3
"""
微信小程序工程完整性与 CloudBase 联机云函数端到端自动化测试
使用 macOS JavaScriptCore (jsc) 运行：
1. 校验全部 JSON 文件与 app.json 页面文件完整性
2. 校验全部小程序前端 JS 与云函数 JS 语法
3. 使用内存 Mock 的 wx-server-sdk 对 cloudfunctions/roomAction/index.js 进行完整 6 人联机 E2E 流程测试
"""

import json
import struct
import subprocess
import sys
import tempfile
import zlib
from pathlib import Path

MP_ROOT = Path(__file__).resolve().parent.parent
JSC = "/System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc"


def run_jsc(code: str, label: str):
    with tempfile.NamedTemporaryFile("w", suffix=".js", delete=False, encoding="utf-8") as f:
        f.write(code)
        tmp = Path(f.name)
    try:
        res = subprocess.run([JSC, str(tmp)], capture_output=True, text=True)
        if res.returncode != 0:
            print(f"❌ [{label}] 失败:\n{res.stdout}\n{res.stderr}")
            sys.exit(1)
        if res.stdout.strip():
            print(res.stdout.strip())
    finally:
        tmp.unlink(missing_ok=True)


def verify_structure_and_json():
    json_files = sorted(MP_ROOT.rglob("*.json"))
    for jf in json_files:
        json.loads(jf.read_text(encoding="utf-8"))

    app_json = json.loads((MP_ROOT / "miniprogram/app.json").read_text(encoding="utf-8"))
    pages = app_json.get("pages", [])
    assert len(pages) == 7, f"期望 7 个主包页面，实际 {len(pages)}"
    for p in pages:
        for ext in (".wxml", ".wxss", ".js", ".json"):
            target = MP_ROOT / "miniprogram" / f"{p}{ext}"
            assert target.exists(), f"缺少主包页面文件: {target}"

    subpackages = app_json.get("subpackages", [])
    assert len(subpackages) == 3, f"期望 3 个分包，实际 {len(subpackages)}"
    sub_page_count = 0
    for sp in subpackages:
        root = sp["root"]
        for p in sp["pages"]:
            sub_page_count += 1
            for ext in (".wxml", ".wxss", ".js", ".json"):
                target = MP_ROOT / "miniprogram" / root / f"{p}{ext}"
                assert target.exists(), f"缺少分包页面文件: {target}"

    total_bytes = sum(f.stat().st_size for f in (MP_ROOT / "miniprogram").rglob("*") if f.is_file())
    assert total_bytes < 1024 * 1024, f"小程序总包体积过大: {total_bytes}"

    icon_names = ["undercover", "spyfall", "werewolf", "avalon", "poker", "charades", "truth", "bomb", "taboo", "dice", "wheel", "finger"]
    for name in icon_names:
        png_path = MP_ROOT / "miniprogram/assets/icons" / f"{name}.png"
        assert png_path.exists() and png_path.stat().st_size > 1000, f"缺少真机兼容波普 PNG 图标: {png_path}"
        png_bytes = png_path.read_bytes()
        pos, idat = 8, bytearray()
        while pos < len(png_bytes):
            length = struct.unpack(">I", png_bytes[pos : pos + 4])[0]
            ctype = png_bytes[pos + 4 : pos + 8]
            if ctype == b"IDAT":
                idat.extend(png_bytes[pos + 8 : pos + 8 + length])
            pos += 12 + length
        raw = zlib.decompress(bytes(idat))
        assert raw[4] == 0, f"图标 {name}.png 角落像素不透明(alpha={raw[4]})，请确认已去除白底"

    print(
        f"✅ 小程序工程结构完整：主包 {len(pages)} 页 + 3 个分包 {sub_page_count} 页 = 共 {len(pages) + sub_page_count} 页，12 个高清透明波普 PNG 图标，{len(json_files)} 个 JSON 均合法（总大小 {total_bytes / 1024:.1f} KB）"
    )


def verify_game_datasets():
    spy_src = (MP_ROOT / "miniprogram/subpackages/deduction/data/spyfall-locations.js").read_text(encoding="utf-8")
    ice_src = (MP_ROOT / "miniprogram/subpackages/icebreaker/data/icebreaker-data.js").read_text(encoding="utf-8")
    code = f"""
function loadMod(src) {{
  const m = {{ exports: {{}} }};
  new Function('module', 'exports', src)(m, m.exports);
  return m.exports;
}}
function assert(c, msg) {{ if (!c) throw new Error(msg); }}

const spy = loadMod({spy_src!r});
assert(spy.SPYFALL_LOCATIONS.length === 30, '间谍危机应有 30 个地点');
for (const loc of spy.SPYFALL_LOCATIONS) {{
  assert(loc.id && loc.name && loc.roles.length >= 6, '地点数据异常: ' + loc.name);
}}

const ice = loadMod({ice_src!r});
assert(ice.TRUTH_DARE_DECKS.length === 4, '真心话大冒险应有 4 大场景');
let tdCount = 0;
for (const d of ice.TRUTH_DARE_DECKS) {{
  assert(d.truths.length >= 20 && d.dares.length >= 20, '题库数量不足: ' + d.name);
  tdCount += d.truths.length + d.dares.length;
}}
assert(ice.TABOO_CARDS.length === 50, '禁忌词挑战应有 50 组卡片');
for (const t of ice.TABOO_CARDS) {{
  assert(t.word && t.taboo.length === 4, '禁忌词格式错误: ' + t.word);
}}
assert(ice.BOMB_PUNISHMENTS.length >= 20, '数字炸弹惩罚不少于 20 条');
print('✅ 游戏大厅题库校验通过：30地点×6职业(180角色) · 真心话大冒险' + tdCount + '题 · 禁忌词50组 · 炸弹惩罚20条');
"""
    run_jsc(code, "game_datasets")


def verify_all_js_syntax():
    js_files = sorted(MP_ROOT.rglob("*.js"))
    for jf in js_files:
        src = jf.read_text(encoding="utf-8")
        # 包装在 CJS 函数内验证语法
        run_jsc(f"new Function('require', 'module', 'exports', {src!r});", f"syntax:{jf.relative_to(MP_ROOT)}")
    print(f"✅ 全部 {len(js_files)} 个小程序与云函数 JS 文件语法校验通过")


def test_cloud_function_e2e():
    wb_src = (MP_ROOT / "cloudfunctions/roomAction/wordbank.js").read_text(encoding="utf-8")
    eng_src = (MP_ROOT / "cloudfunctions/roomAction/engine.js").read_text(encoding="utf-8")
    ww_src = (MP_ROOT / "cloudfunctions/roomAction/werewolf.js").read_text(encoding="utf-8")
    ded_src = (MP_ROOT / "cloudfunctions/roomAction/deduction_online.js").read_text(encoding="utf-8")
    idx_src = (MP_ROOT / "cloudfunctions/roomAction/index.js").read_text(encoding="utf-8")

    harness = f"""
// 轻量 CommonJS + wx-server-sdk 内存 Mock
const __store = {{ whoru_rooms: {{}}, whoru_secrets: {{}} }};
let __autoId = 1;
let __currentOpenId = 'user_1';

function clone(obj) {{
  return JSON.parse(JSON.stringify(obj));
}}

function matchQuery(doc, query) {{
  for (const [k, v] of Object.entries(query || {{}})) {{
    if (v && typeof v === 'object' && v.__op === 'neq') {{
      if (doc[k] === v.val) return false;
    }} else if (doc[k] !== v) {{
      return false;
    }}
  }}
  return true;
}}

const mockCloud = {{
  DYNAMIC_CURRENT_ENV: 'mock-env',
  init() {{}},
  getWXContext() {{
    return {{ OPENID: __currentOpenId }};
  }},
  database() {{
    return {{
      command: {{
        neq(val) {{ return {{ __op: 'neq', val }}; }},
      }},
      collection(colName) {{
        const col = __store[colName] || (__store[colName] = {{}});
        return {{
          async add({{ data }}) {{
            const id = colName + '_' + (__autoId++);
            col[id] = {{ _id: id, ...clone(data) }};
            return {{ _id: id }};
          }},
          doc(id) {{
            return {{
              async get() {{
                return {{ data: col[id] ? clone(col[id]) : null }};
              }},
              async set({{ data }}) {{
                col[id] = {{ _id: id, ...clone(data) }};
                return {{ stats: {{ updated: 1 }} }};
              }},
              async update({{ data }}) {{
                if (!col[id]) throw new Error('Doc not found: ' + id);
                col[id] = {{ ...col[id], ...clone(data) }};
                return {{ stats: {{ updated: 1 }} }};
              }},
            }};
          }},
          where(query) {{
            let orderField = null;
            let orderDir = 'asc';
            let lim = 100;
            const chain = {{
              orderBy(f, d) {{ orderField = f; orderDir = d; return chain; }},
              limit(n) {{ lim = n; return chain; }},
              async get() {{
                let arr = Object.values(col).filter((d) => matchQuery(d, query)).map(clone);
                if (orderField) {{
                  arr.sort((a, b) => orderDir === 'desc' ? (b[orderField] - a[orderField]) : (a[orderField] - b[orderField]));
                }}
                return {{ data: arr.slice(0, lim) }};
              }},
            }};
            return chain;
          }},
        }};
      }},
    }};
  }},
}};

const __modules = {{}};
function loadCjs(id, src) {{
  const mod = {{ exports: {{}} }};
  const fn = new Function('require', 'module', 'exports', src);
  fn((dep) => {{
    if (dep === 'wx-server-sdk') return mockCloud;
    if (dep === './wordbank') return __modules.wordbank;
    if (dep === './engine') return __modules.engine;
    if (dep === './werewolf') return __modules.werewolf;
    if (dep === './deduction_online') return __modules.deduction_online;
    throw new Error('Unknown dep: ' + dep);
  }}, mod, mod.exports);
  __modules[id] = mod.exports;
}}

loadCjs('wordbank', {wb_src!r});
loadCjs('engine', {eng_src!r});
loadCjs('werewolf', {ww_src!r});
loadCjs('deduction_online', {ded_src!r});
loadCjs('index', {idx_src!r});

const main = __modules.index.main;

function assert(cond, msg) {{
  if (!cond) throw new Error('E2E ASSERTION FAILED: ' + msg);
}}

async function callAs(openId, event) {{
  __currentOpenId = openId;
  return await main(event);
}}

(async () => {{
  // 1. 房主使用自定义 4 位房号建房，且返回完整 room 文档实现 0ms 秒开
  const badCode = await callAs('u1', {{ action: 'createRoom', roomCode: '12a', name: '房主小明' }});
  assert(!badCode.ok, '非法房间号应被拒绝');
  const created = await callAs('u1', {{ action: 'createRoom', roomCode: '8888', name: '房主小明', avatar: '🦊' }});
  assert(created.ok && created.roomId && created.roomCode === '8888' && created.room && created.room.roomCode === '8888', '自定义4位号建房应成功并返回完整 room');
  const {{ roomId, roomCode }} = created;
  // 同游戏等待中撞号应返回 ROOM_EXISTS_LOBBY 引导一键加入
  const dupLobby = await callAs('u2', {{ action: 'createRoom', roomCode: '8888', name: '好友2' }});
  assert(!dupLobby.ok && dupLobby.code === 'ROOM_EXISTS_LOBBY' && dupLobby.roomCode === '8888', '同游戏撞号应提示一键加入');
  // getRoom 通用拉取应返回房间文档
  const gotRoom = await callAs('u1', {{ action: 'getRoom', roomId }});
  assert(gotRoom.ok && gotRoom.room && gotRoom.room._id === roomId && gotRoom.openId === 'u1', 'getRoom 应返回最新房间数据');
  // 谁是卧底房间内改名
  assert((await callAs('u1', {{ action: 'updateProfile', roomId, name: '阿达西房主', avatar: '🐼' }})).ok, '谁是卧底房间内改名应成功');
  assert(__store.whoru_rooms[roomId].players[0].name === '阿达西房主', '改名应同步到房间');

  // 2. 5 位好友陆续通过房间号加入（共 6 人）
  for (let i = 2; i <= 6; i++) {{
    const j = await callAs('u' + i, {{ action: 'joinRoom', roomCode, name: '好友' + i, avatar: '🐼' }});
    assert(j.ok && j.roomId === roomId, '好友' + i + '应成功加入');
  }}
  // 断线重连测试
  const rejoin = await callAs('u3', {{ action: 'joinRoom', roomCode, name: '好友3改名', avatar: '🐱' }});
  assert(rejoin.ok && rejoin.rejoined === true, '已有玩家重新加入应视为断线重连');

  // 校验自动推荐配比（6人应为 4平 1卧 1白）
  let roomDoc = __store.whoru_rooms[roomId];
  assert(roomDoc.players.length === 6, '房间应有 6 人');
  assert(roomDoc.config.undercoverCount === 1 && roomDoc.config.blankCount === 1, '6人局应自动配置 1卧1白');

  // 非房主改配置应被拒绝
  const badCfg = await callAs('u2', {{ action: 'updateConfig', roomId, config: {{ showRoleOnCard: true }} }});
  assert(!badCfg.ok, '非房主修改配置应被拒绝');

  // 3. 房主开局发牌
  const started = await callAs('u1', {{ action: 'startGame', roomId }});
  assert(started.ok, '6人开局应成功');

  roomDoc = __store.whoru_rooms[roomId];
  assert(roomDoc.status === 'playing' && roomDoc.phase === 'speaking', '状态应为 playing/speaking');
  // 严格防作弊校验：公开房间文档中绝不能泄露任何玩家的 word 或真实 role！
  const publicJson = JSON.stringify(roomDoc);
  const secretDoc = __store.whoru_secrets[roomId];
  assert(!publicJson.includes(secretDoc.wordInfo.civilianWord), '公开房间文档绝不能泄露平民词！');
  assert(!publicJson.includes(secretDoc.wordInfo.undercoverWord), '公开房间文档绝不能泄露卧底词！');

  // 4. 6 名玩家各自通过 OPENID 获取私密卡牌（默认暗牌模式）
  let blankOpenId = null;
  let civOpenIds = [];
  let ucOpenId = null;
  for (let i = 1; i <= 6; i++) {{
    const oid = 'u' + i;
    const cardRes = await callAs(oid, {{ action: 'getMyCard', roomId }});
    assert(cardRes.ok && cardRes.card, oid + ' 应成功拿到自己的手牌');
    if (cardRes.card.isBlank) {{
      assert(cardRes.card.role === 'blank' && cardRes.card.word === '', '白板应看到 blank 且无词');
      blankOpenId = oid;
    }} else {{
      assert(cardRes.card.role === 'mystery', '暗牌模式下平民与卧底均只能看到 mystery，防泄露');
      if (cardRes.card.word === secretDoc.wordInfo.civilianWord) civOpenIds.push(oid);
      else if (cardRes.card.word === secretDoc.wordInfo.undercoverWord) ucOpenId = oid;
    }}
  }}
  assert(civOpenIds.length === 4 && ucOpenId && blankOpenId, '应精确分配 4 平民、1 卧底、1 白板');

  // 5. 开启全员暗投：制造 3 vs 3 平票 -> 自动进入 PK！
  assert((await callAs('u1', {{ action: 'startVoting', roomId }})).ok, '房主开启投票应成功');
  // 不能投给自己
  const selfVote = await callAs(civOpenIds[0], {{ action: 'submitVote', roomId, targetOpenId: civOpenIds[0] }});
  assert(!selfVote.ok, '不能投票给自己');

  const tA = civOpenIds[0];
  const tB = blankOpenId;
  // 3 票给 tA，3 票给 tB
  await callAs(civOpenIds[1], {{ action: 'submitVote', roomId, targetOpenId: tA }});
  await callAs(civOpenIds[2], {{ action: 'submitVote', roomId, targetOpenId: tA }});
  await callAs(tB, {{ action: 'submitVote', roomId, targetOpenId: tA }});
  await callAs(tA, {{ action: 'submitVote', roomId, targetOpenId: tB }});
  await callAs(civOpenIds[3], {{ action: 'submitVote', roomId, targetOpenId: tB }});
  const lastTieVote = await callAs(ucOpenId, {{ action: 'submitVote', roomId, targetOpenId: tB }});
  assert(lastTieVote.ok && lastTieVote.autoSettled && lastTieVote.settled === 'tie', '全员投完3v3应自动结算为平票PK');

  roomDoc = __store.whoru_rooms[roomId];
  assert(roomDoc.pkCandidateOpenIds.length === 2, '应写入 2 位 PK 候选人');

  // 6. PK 再次开启投票：把白板投出 -> 触发白板猜词翻盘阶段！
  assert((await callAs('u1', {{ action: 'startVoting', roomId }})).ok, 'PK轮开启投票应成功');
  for (const oid of [civOpenIds[0], civOpenIds[1], civOpenIds[2], civOpenIds[3], ucOpenId]) {{
    await callAs(oid, {{ action: 'submitVote', roomId, targetOpenId: blankOpenId }});
  }}
  const pkFinal = await callAs(blankOpenId, {{ action: 'submitVote', roomId, targetOpenId: tA }});
  assert(pkFinal.ok && pkFinal.settled === 'white_guess', '白板出局应自动进入 white_guess 猜词阶段');

  roomDoc = __store.whoru_rooms[roomId];
  assert(roomDoc.status === 'white_guess' && roomDoc.pendingWhiteGuess.openId === blankOpenId, '应锁定白板猜词人');

  // 7. 白板精准猜中平民词 -> 自动判白板翻盘获胜并公开复盘！
  const guessRes = await callAs(blankOpenId, {{
    action: 'submitWhiteGuess',
    roomId,
    guessedWord: secretDoc.wordInfo.civilianWord,
  }});
  assert(guessRes.ok && guessRes.exactWin === true, '白板精确猜中平民词应自动判胜');

  roomDoc = __store.whoru_rooms[roomId];
  assert(roomDoc.status === 'finished' && roomDoc.revealedResult.winner === 'blank', '终局胜方应为 blank');
  assert(roomDoc.revealedResult.playersWithRoles.length === 6, '终局应公开全部 6 人身份与词语');

  // 8. 房主返回大厅 + 房主离开自动移交房主
  assert((await callAs('u1', {{ action: 'restartLobby', roomId }})).ok, '返回大厅应成功');
  assert((await callAs('u1', {{ action: 'leaveRoom', roomId }})).ok, '房主离开大厅应成功');
  roomDoc = __store.whoru_rooms[roomId];
  assert(roomDoc.hostOpenId === 'u2' && roomDoc.players.length === 5, '房主离开后应自动移交给下一位玩家');

    print('✅ 谁是卧底 CloudBase 6人联机 E2E 通过（建房/入房/防作弊/3v3平票PK/白板猜词翻盘）');

  // ===== 狼人杀 6 人联机 E2E（含自定义 4 位房号） =====
  const wwCreated = await callAs('w1', {{ action: 'wwCreateRoom', roomCode: '6688', name: '狼房主', avatar: '🐺' }});
  assert(wwCreated.ok && wwCreated.roomCode === '6688' && wwCreated.room && wwCreated.room.roomCode === '6688', '狼人杀自定义4位号建房应成功并返回完整 room');
  // 跨游戏撞号拦截
  const crossDup = await callAs('w9', {{ action: 'createRoom', roomCode: '6688', name: '错游戏' }});
  assert(!crossDup.ok && !crossDup.code, '其他游戏不应能复用狼人杀活跃房号');
  for (let i = 2; i <= 6; i++) {{
    const r = await callAs('w' + i, {{ action: 'wwJoinRoom', roomCode: wwCreated.roomCode, name: '玩家' + i, avatar: '🦊' }});
    assert(r.ok && r.roomId === wwCreated.roomId, '狼人杀好友入房应成功');
  }}
  // 跨游戏房号防误进校验
  const wrongGame = await callAs('w9', {{ action: 'joinRoom', roomCode: wwCreated.roomCode, name: '走错门' }});
  assert(!wrongGame.ok, '谁是卧底入口不应能加入狼人杀房间');
  // 房间内自定义改名校验
  assert((await callAs('w2', {{ action: 'wwUpdateProfile', roomId: wwCreated.roomId, name: '阿达西二号', avatar: '🐼' }})).ok, '狼人杀房间内改名应成功');
  assert(__store.whoru_rooms[wwCreated.roomId].players[1].name === '阿达西二号', '改名应立刻写入房间文档');
  assert((await callAs('w1', {{ action: 'wwStartGame', roomId: wwCreated.roomId }})).ok, '狼人杀6人开局应成功');
  const wwPub = JSON.stringify(__store.whoru_rooms[wwCreated.roomId]);
  assert(!wwPub.includes('"roleId"'), '狼人杀公开房间绝不能泄露任何玩家 roleId');
  const wwSec = __store.whoru_secrets[wwCreated.roomId];
  const wolfOids = Object.keys(wwSec.hands).filter((k) => wwSec.hands[k].camp === 'wolf');
  const goodOids = Object.keys(wwSec.hands).filter((k) => wwSec.hands[k].camp !== 'wolf');
  const witchOid = Object.keys(wwSec.hands).find((k) => wwSec.hands[k].roleId === 'witch');
  const seerOid = Object.keys(wwSec.hands).find((k) => wwSec.hands[k].roleId === 'seer');
  assert(wolfOids.length === 2 && witchOid && seerOid, '6人狼人杀应分配2狼+女巫+预言家+2民');
  const wolfCard = await callAs(wolfOids[0], {{ action: 'wwGetMyCard', roomId: wwCreated.roomId }});
  assert(wolfCard.ok && wolfCard.card.teammates.length === 1, '狼人应私密看到1名狼队友');
  const seerCard = await callAs(seerOid, {{ action: 'wwGetMyCard', roomId: wwCreated.roomId }});
  assert(seerCard.ok && seerCard.card.teammates.length === 0, '好人不应看到狼队友');
  // 第 1 夜：狼刀 -> 女巫救 -> 预言家查验 -> 平安夜天亮
  assert((await callAs(wolfOids[0], {{ action: 'wwNightAction', roomId: wwCreated.roomId, op: 'act', targetOpenId: goodOids[0] }})).ok, '狼人袭击应成功');
  const witchInfo = await callAs(witchOid, {{ action: 'wwGetNightInfo', roomId: wwCreated.roomId }});
  assert(witchInfo.ok && witchInfo.canAct && witchInfo.killedSeat > 0, '女巫应私密获知今晚被刀玩家');
  assert((await callAs(witchOid, {{ action: 'wwNightAction', roomId: wwCreated.roomId, op: 'save' }})).ok, '女巫解药救人应成功');
  const seerAct = await callAs(seerOid, {{ action: 'wwNightAction', roomId: wwCreated.roomId, op: 'act', targetOpenId: wolfOids[0] }});
  assert(seerAct.ok && seerAct.seerResult && seerAct.seerResult.isWolf === true && seerAct.phase === 'day', '预言家查验后应天亮平安夜');
  assert((await callAs('w1', {{ action: 'wwAbortReveal', roomId: wwCreated.roomId }})).ok, '狼人杀提前亮牌应成功');
  assert(__store.whoru_rooms[wwCreated.roomId].revealedResult.playersWithRoles.length === 6, '复盘应公开6人真实身份');
  print('✅ 狼人杀 CloudBase 6人联机 E2E 通过（建房/入房/改名/防作弊/狼人互认/夜晚全流程/亮牌复盘）');

  // ===== 间谍危机 4 人联机 E2E（含自定义 4 位房号） =====
  const sfCreated = await callAs('s1', {{ action: 'sfCreateRoom', roomCode: '5566', name: '间谍房主', avatar: '🗺️' }});
  assert(sfCreated.ok && sfCreated.roomCode === '5566' && sfCreated.room, '间谍危机自定义4位号建房应成功并返回 room');
  for (let i = 2; i <= 4; i++) {{
    assert((await callAs('s' + i, {{ action: 'sfJoinRoom', roomCode: sfCreated.roomCode, name: '探员' + i }})).ok, '间谍危机入房应成功');
  }}
  assert((await callAs('s1', {{ action: 'sfStartGame', roomId: sfCreated.roomId }})).ok, '间谍危机4人开局应成功');
  const sfSec = __store.whoru_secrets[sfCreated.roomId];
  assert(!JSON.stringify(__store.whoru_rooms[sfCreated.roomId]).includes(sfSec.location.name), '公开房间绝不能泄露秘密地点');
  const spyOid = Object.keys(sfSec.hands).find((k) => sfSec.hands[k].isSpy);
  const civOid = Object.keys(sfSec.hands).find((k) => !sfSec.hands[k].isSpy);
  const spyCard = await callAs(spyOid, {{ action: 'sfGetMyCard', roomId: sfCreated.roomId }});
  const civCard = await callAs(civOid, {{ action: 'sfGetMyCard', roomId: sfCreated.roomId }});
  assert(spyCard.card.isSpy && spyCard.card.locationName === '', '间谍卡不能看到地点');
  assert(!civCard.card.isSpy && civCard.card.locationName === sfSec.location.name, '平民应看到秘密地点与职业');
  const guessWin = await callAs(spyOid, {{ action: 'sfSpyGuess', roomId: sfCreated.roomId, locationId: sfSec.location.id }});
  assert(guessWin.ok && guessWin.right === true && __store.whoru_rooms[sfCreated.roomId].revealedResult.winner === 'spy', '间谍猜中地点应获胜');
  print('✅ 间谍危机 CloudBase 4人联机 E2E 通过（建房/入房/防地点泄露/间谍抢猜翻盘）');

  // ===== 阿瓦隆 5 人联机 E2E（含自定义 4 位房号） =====
  const avCreated = await callAs('a1', {{ action: 'avCreateRoom', roomCode: '7799', name: '亚瑟王', avatar: '⚔️' }});
  assert(avCreated.ok && avCreated.roomCode === '7799' && avCreated.room, '阿瓦隆自定义4位号建房应成功并返回 room');
  for (let i = 2; i <= 5; i++) {{
    assert((await callAs('a' + i, {{ action: 'avJoinRoom', roomCode: avCreated.roomCode, name: '骑士' + i }})).ok, '阿瓦隆入房应成功');
  }}
  assert((await callAs('a1', {{ action: 'avStartGame', roomId: avCreated.roomId }})).ok, '阿瓦隆5人开局应成功');
  const avSec = __store.whoru_secrets[avCreated.roomId];
  assert(!JSON.stringify(__store.whoru_rooms[avCreated.roomId]).includes('visionText'), '公开房间绝不能泄露阿瓦隆夜晚视野');
  const merlinOid = Object.keys(avSec.hands).find((k) => avSec.hands[k].roleId === 'merlin');
  const merlinCard = await callAs(merlinOid, {{ action: 'avGetMyCard', roomId: avCreated.roomId }});
  assert(merlinCard.ok && merlinCard.card.visionText.includes('红方坏人'), '梅林应看到带玩家名字的红方视野');
  // 第 1 轮出征 2 人并暗投成功
  assert((await callAs('a1', {{ action: 'avToggleTeamSeat', roomId: avCreated.roomId, targetOpenId: 'a1' }})).ok, '选队员1');
  assert((await callAs('a1', {{ action: 'avToggleTeamSeat', roomId: avCreated.roomId, targetOpenId: 'a2' }})).ok, '选队员2');
  assert((await callAs('a1', {{ action: 'avLaunchQuest', roomId: avCreated.roomId }})).ok, '确认发车应成功');
  assert((await callAs('a1', {{ action: 'avCastMissionVote', roomId: avCreated.roomId, ok: true }})).ok, '队员1投成功');
  const q1Done = await callAs('a2', {{ action: 'avCastMissionVote', roomId: avCreated.roomId, ok: true }});
  assert(q1Done.ok && q1Done.autoSettled && __store.whoru_rooms[avCreated.roomId].goodWins === 1, '全员投完应自动结算蓝方胜1轮');
  print('✅ 阿瓦隆 CloudBase 5人联机 E2E 通过（建房/入房/自动带名视野/发车暗投自动结算）');

    print('__E2E_ALL_PASSED__');
  }})().catch((err) => {{
    print('E2E_FAILED: ' + (err && err.message ? err.message : String(err)));
    print(err && err.stack ? err.stack : '');
  }});
"""
    with tempfile.NamedTemporaryFile("w", suffix=".js", delete=False, encoding="utf-8") as f:
        f.write(harness)
        tmp = Path(f.name)
    try:
        res = subprocess.run([JSC, str(tmp)], capture_output=True, text=True)
        if res.stdout.strip():
            print(res.stdout.strip())
        if res.returncode != 0 or "__E2E_ALL_PASSED__" not in res.stdout:
            if res.stderr.strip():
                print(res.stderr.strip())
            sys.exit(1)
    finally:
        tmp.unlink(missing_ok=True)


if __name__ == "__main__":
    print("🧪 开始校验微信小程序聚会游戏大厅与多人联机云函数...\n")
    verify_structure_and_json()
    verify_all_js_syntax()
    verify_game_datasets()
    test_cloud_function_e2e()
    print("\n🎉 微信小程序全量校验与 E2E 测试全部通过！")
