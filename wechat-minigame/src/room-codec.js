/**
 * 离线同种子房间码引擎（CommonJS 版，与小红书版算法 100% 互通！）
 * 同一房间码在微信小游戏与小红书小工具任意手机上都会算出完全一致的座位、词语、身份与视野。
 */

const AVATARS = ['🦊', '🐱', '🐶', '🐼', '🐨', '🐯', '🦁', '🐸', '🐵', '🐰', '🐻', '🦄', '🐙', '🐳', '🦉', '🐧'];

function modInverse(a, m) {
  let m0 = m;
  let x0 = 0;
  let x1 = 1;
  let aa = ((a % m) + m) % m;
  while (aa > 1) {
    const q = Math.floor(aa / m);
    let t = m;
    m = aa % m;
    aa = t;
    t = x0;
    x0 = x1 - q * x0;
    x1 = t;
  }
  if (x1 < 0) x1 += m0;
  return x1;
}

function createPrng(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function seededShuffle(arr, rng) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = a[i];
    a[i] = a[j];
    a[j] = tmp;
  }
  return a;
}

const CHECK_WEIGHTS = [1, 3, 7, 1, 3, 7, 1, 3];
function computeCheckDigit(digitsStr) {
  let sum = 0;
  for (let i = 0; i < digitsStr.length; i += 1) {
    sum += Number(digitsStr.charAt(i)) * CHECK_WEIGHTS[i % CHECK_WEIGHTS.length];
  }
  return String(sum % 10);
}

function cleanDigits(raw) {
  return String(raw == null ? '' : raw).replace(/[^0-9]/g, '');
}

function formatCode(code) {
  if (code.length === 8) return code.slice(0, 4) + ' ' + code.slice(4);
  if (code.length === 6) return code.slice(0, 3) + ' ' + code.slice(3);
  return code;
}

const M7 = 10000000;
const A7 = 6781337;
const B7 = 1357921;
const A7_INV = modInverse(A7, M7);

const M5 = 100000;
const A5 = 67813;
const B5 = 13579;
const A5_INV = modInverse(A5, M5);

function packPayload(payload, digitsLen) {
  const m = digitsLen === 7 ? M7 : M5;
  const a = digitsLen === 7 ? A7 : A5;
  const b = digitsLen === 7 ? B7 : B5;
  const scrambled = (payload * a + b) % m;
  const body = String(scrambled).padStart(digitsLen, '0');
  return body + computeCheckDigit(body);
}

function unpackPayload(raw, digitsLen) {
  const code = cleanDigits(raw);
  if (code.length !== digitsLen + 1) {
    return { ok: false, error: '请输入完整的 ' + (digitsLen + 1) + ' 位数字房间码' };
  }
  const body = code.slice(0, digitsLen);
  const chk = code.charAt(digitsLen);
  if (computeCheckDigit(body) !== chk) {
    return { ok: false, error: '房间码校验失败，请核对房主屏幕上的数字' };
  }
  const m = digitsLen === 7 ? M7 : M5;
  const b = digitsLen === 7 ? B7 : B5;
  const inv = digitsLen === 7 ? A7_INV : A5_INV;
  const scrambled = Number(body);
  const diff = (scrambled - b + m) % m;
  const payload = (diff * inv) % m;
  return { ok: true, code, payload };
}

const UC_TRIPLES = [];
for (let n = 3; n <= 16; n += 1) {
  for (let u = 0; u < n; u += 1) {
    for (let b = 0; b < n; b += 1) {
      if (u + b >= 1 && (n - u - b) >= (u + b)) {
        UC_TRIPLES.push([n, u, b]);
      }
    }
  }
}

function flattenWordPairs(categories) {
  const list = [];
  for (let i = 0; i < categories.length; i += 1) {
    const cat = categories[i];
    for (let j = 0; j < cat.pairs.length; j += 1) {
      list.push({ catId: cat.id, catLabel: cat.icon + ' ' + cat.name, pair: cat.pairs[j] });
    }
  }
  return list;
}

function buildUcDeal(tripleIdx, showRole, wordDrawId, shuffleSeed, categories) {
  const triple = UC_TRIPLES[tripleIdx];
  const flat = flattenWordPairs(categories);
  const pairIdx = Math.floor(wordDrawId / 2) % flat.length;
  const flip = wordDrawId % 2;
  const item = flat[pairIdx];
  const wordInfo = {
    cat: item.catLabel,
    civWord: flip ? item.pair[1] : item.pair[0],
    ucWord: flip ? item.pair[0] : item.pair[1],
  };
  const [playerCount, ucCount, blCount] = triple;
  const roles = [];
  for (let i = 0; i < playerCount - ucCount - blCount; i += 1) roles.push('civilian');
  for (let u = 0; u < ucCount; u += 1) roles.push('undercover');
  for (let b = 0; b < blCount; b += 1) roles.push('blank');

  const rng = createPrng(((tripleIdx + 1) * 2654435761) ^ ((wordDrawId + 17) * 2246822519) ^ ((shuffleSeed + 101) * 3266489917));
  const shuffled = seededShuffle(roles, rng);
  const players = shuffled.map((role, idx) => ({
    seat: idx + 1,
    name: `${idx + 1}号玩家`,
    avatar: AVATARS[idx % AVATARS.length],
    role,
    word: role === 'civilian' ? wordInfo.civWord : role === 'undercover' ? wordInfo.ucWord : '',
    alive: true,
  }));
  return { playerCount, ucCount, blCount, showRole: Boolean(showRole), wordInfo, players };
}

function encodeUndercover(cfg, categories) {
  let tripleIdx = UC_TRIPLES.findIndex((t) => t[0] === cfg.playerCount && t[1] === cfg.ucCount && t[2] === cfg.blCount);
  if (tripleIdx < 0) tripleIdx = 0;
  const flat = flattenWordPairs(categories);
  const totalDraws = flat.length * 2;
  const candidates = [];
  for (let k = 0; k < flat.length; k += 1) {
    if (!cfg.catId || flat[k].catId === cfg.catId) candidates.push(k);
  }
  const chosenPairIdx = (candidates.length ? candidates : flat.map((_, i) => i))[Math.floor(Math.random() * (candidates.length || flat.length))];
  const flip = Math.random() < 0.5 ? 1 : 0;
  const wordDrawId = chosenPairIdx * 2 + flip;
  const showRole = cfg.showRole ? 1 : 0;
  const configIdx = tripleIdx * 2 + showRole;
  const configSpace = UC_TRIPLES.length * 2;
  const maxSeeds = Math.max(1, Math.floor(M7 / (configSpace * totalDraws)));
  const shuffleSeed = Math.floor(Math.random() * maxSeeds);
  const payload = (shuffleSeed * configSpace + configIdx) * totalDraws + wordDrawId;
  const code = packPayload(payload, 7);
  const deal = buildUcDeal(tripleIdx, showRole, wordDrawId, shuffleSeed, categories);
  return Object.assign({ code, formatted: formatCode(code) }, deal);
}

function decodeUndercover(rawCode, categories) {
  const u = unpackPayload(rawCode, 7);
  if (!u.ok) return u;
  const flat = flattenWordPairs(categories);
  const totalDraws = flat.length * 2;
  const configSpace = UC_TRIPLES.length * 2;
  const maxSeeds = Math.max(1, Math.floor(M7 / (configSpace * totalDraws)));
  if (u.payload >= maxSeeds * configSpace * totalDraws) {
    return { ok: false, error: '这不是有效的谁是卧底房间码，请核对数字' };
  }
  const wordDrawId = u.payload % totalDraws;
  const rem = Math.floor(u.payload / totalDraws);
  const configIdx = rem % configSpace;
  const shuffleSeed = Math.floor(rem / configSpace);
  const showRole = configIdx % 2;
  const tripleIdx = Math.floor(configIdx / 2);
  const deal = buildUcDeal(tripleIdx, showRole, wordDrawId, shuffleSeed, categories);
  return Object.assign({ ok: true, code: u.code, formatted: formatCode(u.code) }, deal);
}

function buildSpyDeal(count, locIdx, shuffleSeed, locations) {
  const loc = locations[locIdx % locations.length];
  const rng = createPrng(((count + 3) * 2654435761) ^ ((locIdx + 19) * 2246822519) ^ ((shuffleSeed + 71) * 3266489917));
  const spySeat = Math.floor(rng() * count) + 1;
  const roles = seededShuffle(loc.roles, rng);
  const players = [];
  for (let i = 0; i < count; i += 1) {
    players.push({
      seat: i + 1,
      avatar: AVATARS[i % AVATARS.length],
      isSpy: i + 1 === spySeat,
      role: i + 1 === spySeat ? '间谍' : roles[i % roles.length],
    });
  }
  return { count, loc, players };
}

function encodeSpyfall(count, locations) {
  const c = Math.max(3, Math.min(12, count));
  const locCount = locations.length;
  const locIdx = Math.floor(Math.random() * locCount);
  const maxSeeds = Math.max(1, Math.floor(M5 / (10 * locCount)));
  const shuffleSeed = Math.floor(Math.random() * maxSeeds);
  const payload = (shuffleSeed * 10 + (c - 3)) * locCount + locIdx;
  const code = packPayload(payload, 5);
  return Object.assign({ code, formatted: formatCode(code) }, buildSpyDeal(c, locIdx, shuffleSeed, locations));
}

function decodeSpyfall(rawCode, locations) {
  const u = unpackPayload(rawCode, 5);
  if (!u.ok) return u;
  const locCount = locations.length;
  const maxSeeds = Math.max(1, Math.floor(M5 / (10 * locCount)));
  if (u.payload >= maxSeeds * 10 * locCount) {
    return { ok: false, error: '这不是有效的间谍危机房间码，请核对数字' };
  }
  const locIdx = u.payload % locCount;
  const rem = Math.floor(u.payload / locCount);
  const countIdx = rem % 10;
  const shuffleSeed = Math.floor(rem / 10);
  return Object.assign({ ok: true, code: u.code, formatted: formatCode(u.code) }, buildSpyDeal(countIdx + 3, locIdx, shuffleSeed, locations));
}

function buildWwDeal(presetIdx, shuffleSeed, presets, wwMeta) {
  const pre = presets[presetIdx % presets.length];
  const rng = createPrng(((presetIdx + 5) * 2654435761) ^ ((shuffleSeed + 131) * 3266489917));
  const roles = seededShuffle(pre.roles, rng);
  const players = roles.map((rid, i) => Object.assign({ seat: i + 1, avatar: AVATARS[i % AVATARS.length], rid, alive: true }, wwMeta[rid]));
  return { presetIdx, presetId: pre.id, presetName: pre.name, players };
}

function encodeWerewolf(presetIdx, presets, wwMeta) {
  const pCount = presets.length;
  const idx = Math.max(0, Math.min(pCount - 1, presetIdx));
  const maxSeeds = Math.max(1, Math.floor(M5 / pCount));
  const shuffleSeed = Math.floor(Math.random() * maxSeeds);
  const code = packPayload(shuffleSeed * pCount + idx, 5);
  return Object.assign({ code, formatted: formatCode(code) }, buildWwDeal(idx, shuffleSeed, presets, wwMeta));
}

function decodeWerewolf(rawCode, presets, wwMeta) {
  const u = unpackPayload(rawCode, 5);
  if (!u.ok) return u;
  const pCount = presets.length;
  const maxSeeds = Math.max(1, Math.floor(M5 / pCount));
  if (u.payload >= maxSeeds * pCount) {
    return { ok: false, error: '这不是有效的狼人杀房间码，请核对数字' };
  }
  return Object.assign({ ok: true, code: u.code, formatted: formatCode(u.code) }, buildWwDeal(u.payload % pCount, Math.floor(u.payload / pCount), presets, wwMeta));
}

function buildAvDeal(count, shuffleSeed, avPresets, avRolesMap) {
  const pre = avPresets[count];
  const rng = createPrng(((count + 11) * 2654435761) ^ ((shuffleSeed + 211) * 3266489917));
  const raw = seededShuffle(pre.roles, rng).map((rid, i) => ({
    seat: i + 1,
    avatar: AVATARS[i % AVATARS.length],
    rid,
    name: avRolesMap[rid][0],
    icon: avRolesMap[rid][1],
    camp: avRolesMap[rid][2],
  }));
  const players = raw.map((p) => {
    let vis = '你是忠臣，靠逻辑与投票找出可靠队友！';
    if (p.rid === 'merlin') vis = '看到的红方坏人：' + raw.filter((x) => x.camp === 'evil').map((x) => x.seat + '号').join('、');
    else if (p.rid === 'percival') vis = '梅林与莫甘娜是：' + raw.filter((x) => x.rid === 'merlin' || x.rid === 'morgana').map((x) => x.seat + '号').join('、');
    else if (p.camp === 'evil') vis = '你的红方队友：' + raw.filter((x) => x.camp === 'evil' && x.seat !== p.seat).map((x) => x.seat + '号').join('、');
    return Object.assign({}, p, { vis });
  });
  return { count, quests: pre.quests.map((sz) => ({ sz, st: 'pending' })), players };
}

function encodeAvalon(count, avPresets, avRolesMap) {
  const c = Math.max(5, Math.min(8, count));
  const maxSeeds = Math.floor(M5 / 4);
  const shuffleSeed = Math.floor(Math.random() * maxSeeds);
  const code = packPayload(shuffleSeed * 4 + (c - 5), 5);
  return Object.assign({ code, formatted: formatCode(code) }, buildAvDeal(c, shuffleSeed, avPresets, avRolesMap));
}

function decodeAvalon(rawCode, avPresets, avRolesMap) {
  const u = unpackPayload(rawCode, 5);
  if (!u.ok) return u;
  return Object.assign({ ok: true, code: u.code, formatted: formatCode(u.code) }, buildAvDeal((u.payload % 4) + 5, Math.floor(u.payload / 4), avPresets, avRolesMap));
}

module.exports = {
  AVATARS,
  encodeUndercover,
  decodeUndercover,
  encodeSpyfall,
  decodeSpyfall,
  encodeWerewolf,
  decodeWerewolf,
  encodeAvalon,
  decodeAvalon,
};
