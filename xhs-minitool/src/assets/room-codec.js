/**
 * 离线同种子房间码引擎（纯 ES2017 / Chrome 61 安全，无 BigInt、无联网）
 * 原理：将局数配置与随机种子打包为带防输错校验位的纯数字房间码，
 * 同一房间码在任意手机上使用相同确定性 Mulberry32 PRNG 与内置题库算出 100% 一致的座位发牌！
 */
(function (global) {
  'use strict';

  var AVATARS = ['🦊', '🐱', '🐶', '🐼', '🐨', '🐯', '🦁', '🐸', '🐵', '🐰', '🐻', '🦄', '🐙', '🐳', '🦉', '🐧'];

  /* 扩展欧几里得求模逆元（Chrome 61 精确 IEEE-754 整数） */
  function modInverse(a, m) {
    var m0 = m;
    var x0 = 0;
    var x1 = 1;
    var aa = ((a % m) + m) % m;
    while (aa > 1) {
      var q = Math.floor(aa / m);
      var t = m;
      m = aa % m;
      aa = t;
      t = x0;
      x0 = x1 - q * x0;
      x1 = t;
    }
    if (x1 < 0) x1 += m0;
    return x1;
  }

  /* Mulberry32 确定性伪随机数生成器（跨端 32-bit 整数运算完全一致） */
  function createPrng(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function seededShuffle(arr, rng) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i -= 1) {
      var j = Math.floor(rng() * (i + 1));
      var tmp = a[i];
      a[i] = a[j];
      a[j] = tmp;
    }
    return a;
  }

  /* 权重校验位（权重 1,3,7 均与 10 互质：100% 捕获单数字输错与绝大多数相邻位颠倒） */
  var CHECK_WEIGHTS = [1, 3, 7, 1, 3, 7, 1, 3];
  function computeCheckDigit(digitsStr) {
    var sum = 0;
    for (var i = 0; i < digitsStr.length; i += 1) {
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

  var M7 = 10000000;
  var A7 = 6781337;
  var B7 = 1357921;
  var A7_INV = modInverse(A7, M7);

  var M5 = 100000;
  var A5 = 67813;
  var B5 = 13579;
  var A5_INV = modInverse(A5, M5);

  function packPayload(payload, digitsLen) {
    var m = digitsLen === 7 ? M7 : M5;
    var a = digitsLen === 7 ? A7 : A5;
    var b = digitsLen === 7 ? B7 : B5;
    var scrambled = (payload * a + b) % m;
    var body = String(scrambled).padStart(digitsLen, '0');
    return body + computeCheckDigit(body);
  }

  function unpackPayload(raw, digitsLen) {
    var code = cleanDigits(raw);
    if (code.length !== digitsLen + 1) {
      return { ok: false, error: '请输入完整的 ' + (digitsLen + 1) + ' 位数字房间码' };
    }
    var body = code.slice(0, digitsLen);
    var chk = code.charAt(digitsLen);
    if (computeCheckDigit(body) !== chk) {
      return { ok: false, error: '房间码校验失败，请核对房主屏幕上的数字' };
    }
    var m = digitsLen === 7 ? M7 : M5;
    var b = digitsLen === 7 ? B7 : B5;
    var inv = digitsLen === 7 ? A7_INV : A5_INV;
    var scrambled = Number(body);
    var diff = (scrambled - b + m) % m;
    var payload = (diff * inv) % m;
    return { ok: true, code: code, payload: payload };
  }

  /* ===== 1. 谁是卧底（8 位纯数字房间码，含 1 位校验位） ===== */
  var UC_TRIPLES = [];
  (function buildUcTriples() {
    for (var n = 3; n <= 16; n += 1) {
      for (var u = 0; u < n; u += 1) {
        for (var b = 0; b < n; b += 1) {
          if (u + b >= 1 && (n - u - b) >= (u + b)) {
            UC_TRIPLES.push([n, u, b]);
          }
        }
      }
    }
  }());

  function flattenWordPairs(categories) {
    var list = [];
    for (var i = 0; i < categories.length; i += 1) {
      var cat = categories[i];
      for (var j = 0; j < cat.pairs.length; j += 1) {
        list.push({
          catId: cat.id,
          catLabel: cat.icon + ' ' + cat.name,
          pair: cat.pairs[j]
        });
      }
    }
    return list;
  }

  function buildUcDeal(tripleIdx, showRole, wordDrawId, shuffleSeed, categories) {
    var triple = UC_TRIPLES[tripleIdx];
    var flat = flattenWordPairs(categories);
    var pairIdx = Math.floor(wordDrawId / 2) % flat.length;
    var flip = wordDrawId % 2;
    var item = flat[pairIdx];
    var wordInfo = {
      cat: item.catLabel,
      civWord: flip ? item.pair[1] : item.pair[0],
      ucWord: flip ? item.pair[0] : item.pair[1]
    };
    var playerCount = triple[0];
    var ucCount = triple[1];
    var blCount = triple[2];
    var roles = [];
    for (var i = 0; i < playerCount - ucCount - blCount; i += 1) roles.push('civilian');
    for (var u = 0; u < ucCount; u += 1) roles.push('undercover');
    for (var b = 0; b < blCount; b += 1) roles.push('blank');

    var rng = createPrng(((tripleIdx + 1) * 2654435761) ^ ((wordDrawId + 17) * 2246822519) ^ ((shuffleSeed + 101) * 3266489917));
    var shuffled = seededShuffle(roles, rng);
    var players = shuffled.map(function (role, idx) {
      return {
        seat: idx + 1,
        name: (idx + 1) + '号玩家',
        avatar: AVATARS[idx % AVATARS.length],
        role: role,
        word: role === 'civilian' ? wordInfo.civWord : role === 'undercover' ? wordInfo.ucWord : '',
        alive: true
      };
    });
    return {
      playerCount: playerCount,
      ucCount: ucCount,
      blCount: blCount,
      showRole: Boolean(showRole),
      wordInfo: wordInfo,
      players: players
    };
  }

  function encodeUndercover(cfg, categories) {
    var tripleIdx = -1;
    for (var i = 0; i < UC_TRIPLES.length; i += 1) {
      if (UC_TRIPLES[i][0] === cfg.playerCount && UC_TRIPLES[i][1] === cfg.ucCount && UC_TRIPLES[i][2] === cfg.blCount) {
        tripleIdx = i;
        break;
      }
    }
    if (tripleIdx < 0) tripleIdx = 0;
    var flat = flattenWordPairs(categories);
    var totalDraws = flat.length * 2;
    var candidates = [];
    for (var k = 0; k < flat.length; k += 1) {
      if (!cfg.catId || cfg.catId === '__custom__' || flat[k].catId === cfg.catId) {
        candidates.push(k);
      }
    }
    if (candidates.length === 0) {
      for (var m = 0; m < flat.length; m += 1) candidates.push(m);
    }
    var chosenPairIdx = candidates[Math.floor(Math.random() * candidates.length)];
    var flip = Math.random() < 0.5 ? 1 : 0;
    var wordDrawId = chosenPairIdx * 2 + flip;
    var showRole = cfg.showRole ? 1 : 0;
    var configIdx = tripleIdx * 2 + showRole;
    var configSpace = UC_TRIPLES.length * 2;
    var maxSeeds = Math.max(1, Math.floor(M7 / (configSpace * totalDraws)));
    var shuffleSeed = Math.floor(Math.random() * maxSeeds);
    var payload = (shuffleSeed * configSpace + configIdx) * totalDraws + wordDrawId;
    var code = packPayload(payload, 7);
    var deal = buildUcDeal(tripleIdx, showRole, wordDrawId, shuffleSeed, categories);
    return Object.assign({ code: code, formatted: formatCode(code) }, deal);
  }

  function decodeUndercover(rawCode, categories) {
    var u = unpackPayload(rawCode, 7);
    if (!u.ok) return u;
    var flat = flattenWordPairs(categories);
    var totalDraws = flat.length * 2;
    var configSpace = UC_TRIPLES.length * 2;
    var maxSeeds = Math.max(1, Math.floor(M7 / (configSpace * totalDraws)));
    var maxPayload = maxSeeds * configSpace * totalDraws;
    if (u.payload >= maxPayload) {
      return { ok: false, error: '这不是有效的谁是卧底房间码，请核对数字' };
    }
    var wordDrawId = u.payload % totalDraws;
    var rem = Math.floor(u.payload / totalDraws);
    var configIdx = rem % configSpace;
    var shuffleSeed = Math.floor(rem / configSpace);
    var showRole = configIdx % 2;
    var tripleIdx = Math.floor(configIdx / 2);
    var deal = buildUcDeal(tripleIdx, showRole, wordDrawId, shuffleSeed, categories);
    return Object.assign({ ok: true, code: u.code, formatted: formatCode(u.code) }, deal);
  }

  /* ===== 2. 间谍危机（6 位纯数字房间码，含 1 位校验位） ===== */
  function buildSpyDeal(count, locIdx, shuffleSeed, locations) {
    var loc = locations[locIdx % locations.length];
    var rng = createPrng(((count + 3) * 2654435761) ^ ((locIdx + 19) * 2246822519) ^ ((shuffleSeed + 71) * 3266489917));
    var spySeat = Math.floor(rng() * count) + 1;
    var roles = seededShuffle(loc.roles, rng);
    var players = [];
    for (var i = 0; i < count; i += 1) {
      players.push({
        seat: i + 1,
        avatar: AVATARS[i % AVATARS.length],
        isSpy: i + 1 === spySeat,
        role: i + 1 === spySeat ? '间谍' : roles[i % roles.length]
      });
    }
    return { count: count, loc: loc, players: players };
  }

  function encodeSpyfall(count, locations) {
    var c = Math.max(3, Math.min(12, count));
    var countIdx = c - 3;
    var locCount = locations.length;
    var locIdx = Math.floor(Math.random() * locCount);
    var maxSeeds = Math.max(1, Math.floor(M5 / (10 * locCount)));
    var shuffleSeed = Math.floor(Math.random() * maxSeeds);
    var payload = (shuffleSeed * 10 + countIdx) * locCount + locIdx;
    var code = packPayload(payload, 5);
    var deal = buildSpyDeal(c, locIdx, shuffleSeed, locations);
    return Object.assign({ code: code, formatted: formatCode(code) }, deal);
  }

  function decodeSpyfall(rawCode, locations) {
    var u = unpackPayload(rawCode, 5);
    if (!u.ok) return u;
    var locCount = locations.length;
    var maxSeeds = Math.max(1, Math.floor(M5 / (10 * locCount)));
    if (u.payload >= maxSeeds * 10 * locCount) {
      return { ok: false, error: '这不是有效的间谍危机房间码，请核对数字' };
    }
    var locIdx = u.payload % locCount;
    var rem = Math.floor(u.payload / locCount);
    var countIdx = rem % 10;
    var shuffleSeed = Math.floor(rem / 10);
    var deal = buildSpyDeal(countIdx + 3, locIdx, shuffleSeed, locations);
    return Object.assign({ ok: true, code: u.code, formatted: formatCode(u.code) }, deal);
  }

  /* ===== 3. 狼人杀（6 位纯数字房间码，含 1 位校验位） ===== */
  function buildWwDeal(presetIdx, shuffleSeed, presets, wwMeta) {
    var pre = presets[presetIdx % presets.length];
    var rng = createPrng(((presetIdx + 5) * 2654435761) ^ ((shuffleSeed + 131) * 3266489917));
    var roles = seededShuffle(pre.roles, rng);
    var players = roles.map(function (rid, i) {
      return Object.assign({ seat: i + 1, avatar: AVATARS[i % AVATARS.length], rid: rid, alive: true }, wwMeta[rid]);
    });
    return { presetIdx: presetIdx, presetId: pre.id, presetName: pre.name, players: players };
  }

  function encodeWerewolf(presetIdx, presets, wwMeta) {
    var pCount = presets.length;
    var idx = Math.max(0, Math.min(pCount - 1, presetIdx));
    var maxSeeds = Math.max(1, Math.floor(M5 / pCount));
    var shuffleSeed = Math.floor(Math.random() * maxSeeds);
    var payload = shuffleSeed * pCount + idx;
    var code = packPayload(payload, 5);
    var deal = buildWwDeal(idx, shuffleSeed, presets, wwMeta);
    return Object.assign({ code: code, formatted: formatCode(code) }, deal);
  }

  function decodeWerewolf(rawCode, presets, wwMeta) {
    var u = unpackPayload(rawCode, 5);
    if (!u.ok) return u;
    var pCount = presets.length;
    var maxSeeds = Math.max(1, Math.floor(M5 / pCount));
    if (u.payload >= maxSeeds * pCount) {
      return { ok: false, error: '这不是有效的狼人杀房间码，请核对数字' };
    }
    var presetIdx = u.payload % pCount;
    var shuffleSeed = Math.floor(u.payload / pCount);
    var deal = buildWwDeal(presetIdx, shuffleSeed, presets, wwMeta);
    return Object.assign({ ok: true, code: u.code, formatted: formatCode(u.code) }, deal);
  }

  /* ===== 4. 阿瓦隆（6 位纯数字房间码，含 1 位校验位） ===== */
  function buildAvDeal(count, shuffleSeed, avPresets, avRolesMap) {
    var pre = avPresets[count];
    var rng = createPrng(((count + 11) * 2654435761) ^ ((shuffleSeed + 211) * 3266489917));
    var raw = seededShuffle(pre.roles, rng).map(function (rid, i) {
      return {
        seat: i + 1,
        avatar: AVATARS[i % AVATARS.length],
        rid: rid,
        name: avRolesMap[rid][0],
        icon: avRolesMap[rid][1],
        camp: avRolesMap[rid][2]
      };
    });
    var players = raw.map(function (p) {
      var vis = '你是忠臣，靠逻辑与投票找出可靠队友！';
      if (p.rid === 'merlin') {
        vis = '看到的红方坏人：' + raw.filter(function (x) { return x.camp === 'evil'; }).map(function (x) { return x.seat + '号'; }).join('、');
      } else if (p.rid === 'percival') {
        vis = '梅林与莫甘娜是：' + raw.filter(function (x) { return x.rid === 'merlin' || x.rid === 'morgana'; }).map(function (x) { return x.seat + '号'; }).join('、');
      } else if (p.camp === 'evil') {
        vis = '你的红方队友：' + raw.filter(function (x) { return x.camp === 'evil' && x.seat !== p.seat; }).map(function (x) { return x.seat + '号'; }).join('、');
      }
      return Object.assign({}, p, { vis: vis });
    });
    var quests = pre.quests.map(function (sz) { return { sz: sz, st: 'pending' }; });
    return { count: count, quests: quests, players: players };
  }

  function encodeAvalon(count, avPresets, avRolesMap) {
    var c = Math.max(5, Math.min(8, count));
    var countIdx = c - 5;
    var maxSeeds = Math.floor(M5 / 4);
    var shuffleSeed = Math.floor(Math.random() * maxSeeds);
    var payload = shuffleSeed * 4 + countIdx;
    var code = packPayload(payload, 5);
    var deal = buildAvDeal(c, shuffleSeed, avPresets, avRolesMap);
    return Object.assign({ code: code, formatted: formatCode(code) }, deal);
  }

  function decodeAvalon(rawCode, avPresets, avRolesMap) {
    var u = unpackPayload(rawCode, 5);
    if (!u.ok) return u;
    var countIdx = u.payload % 4;
    var shuffleSeed = Math.floor(u.payload / 4);
    var deal = buildAvDeal(countIdx + 5, shuffleSeed, avPresets, avRolesMap);
    return Object.assign({ ok: true, code: u.code, formatted: formatCode(u.code) }, deal);
  }

  global.AdaxiRoomCodec = {
    encodeUndercover: encodeUndercover,
    decodeUndercover: decodeUndercover,
    encodeSpyfall: encodeSpyfall,
    decodeSpyfall: decodeSpyfall,
    encodeWerewolf: encodeWerewolf,
    decodeWerewolf: decodeWerewolf,
    encodeAvalon: encodeAvalon,
    decodeAvalon: decodeAvalon
  };
}(window));
