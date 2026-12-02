(function (root) {
  'use strict';

  const I18N = root.MitjosGrupsI18n || (typeof require === 'function' ? require('./i18n.js') : null);

  const STORAGE_KEY = 'mitjos_grups_primaria_v1';
  const THEME_KEY = 'mitjos_grups_theme_v1';
  const LANG_KEY = I18N ? I18N.LANG_STORAGE_KEY : 'mitjos_grups_lang_v1';

  function t(key, params, langOverride) {
    return I18N ? I18N.t(key, params, langOverride) : key;
  }

  function currentLocale(langOverride) {
    return I18N ? I18N.getLocale(langOverride) : 'ca-ES';
  }

  function getDefaultGroupA(langOverride) {
    return t('defaults.groupA', {}, langOverride);
  }

  function getDefaultGroupB(langOverride) {
    return t('defaults.groupB', {}, langOverride);
  }

  function getGenderLabel(code, short = false, langOverride) {
    const k = code === 'F' || code === 'M' || code === 'X' ? code : 'X';
    return t(short ? `gender.short.${k}` : `gender.${k}`, {}, langOverride);
  }

  function getAutonomyLabel(key, short = false, langOverride) {
    if (!key || !AUTONOMY_META[key]) return t('autonomy.none', {}, langOverride);
    return t(short ? `autonomy.short.${key}` : `autonomy.${key}`, {}, langOverride);
  }

  function getTagLabel(key, short = false, langOverride) {
    if (!key || !TAG_META[key]) return short ? '' : t('tag.none', {}, langOverride);
    return t(`tag.${key}`, {}, langOverride);
  }

  const AUTONOMY_META = {
    referent: { label: 'Referent positiu', short: 'Referent', icon: '✦', score: 3, order: 0 },
    autonom: { label: 'Autònom/a', short: 'Autònom', icon: '★', score: 2, order: 1 },
    puntual: { label: 'Ajuda puntual', short: 'Puntual', icon: '◐', score: 1, order: 2 },
    suport: { label: 'Poc autònom / Suport', short: 'Suport', icon: '✚', score: 0, order: 3 }
  };

  const AUTONOMY_KEYS = ['referent', 'autonom', 'puntual', 'suport'];

  const GENDER_META = {
    F: { label: 'Nena', short: 'Nena' },
    M: { label: 'Nen', short: 'Nen' },
    X: { label: 'Altre', short: 'Altre' }
  };

  const TAG_META = {
    '': { label: 'Cap', short: '' },
    nese: { label: 'NESE', short: 'NESE' },
    vetlladora: { label: 'Vetllador/a', short: 'Vetllador/a' },
    nouvingut: { label: 'Nouvingut/da', short: 'Nouvingut/da' }
  };

  const TAG_KEYS = ['nese', 'vetlladora', 'nouvingut'];

  const PRESETS = {
    balanced: { gender: 500, autonomy: 500, history: 100 },
    mix: { gender: 350, autonomy: 400, history: 240 },
    autonomy: { gender: 400, autonomy: 850, history: 90 },
    gender: { gender: 850, autonomy: 450, history: 90 }
  };

  /* =========================================================================
     UTILITATS PURES I ALGORISME D'OPTIMITZACIÓ (EXPORTABLE PER A TESTS NODE)
     ========================================================================= */

  function createRng(seed) {
    let a = (seed >>> 0) || 1;
    return function () {
      a |= 0;
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function makePairKey(id1, id2) {
    return id1 < id2 ? [id1, id2] : [id2, id1];
  }

  function normalizePairString(id1, id2) {
    return id1 < id2 ? `${id1}::${id2}` : `${id2}::${id1}`;
  }

  function normalizeTextKey(str) {
    return String(str || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .trim();
  }

  /**
   * Detecta si el graf d'incompatibilitats té cicles senars (impossibles de separar en 2 grups).
   */
  function detectOddCycles(students, incompatibilities) {
    const ids = students.map((s) => s.id);
    const adj = new Map(ids.map((id) => [id, []]));

    for (const [a, b] of incompatibilities || []) {
      if (adj.has(a) && adj.has(b) && a !== b) {
        adj.get(a).push(b);
        adj.get(b).push(a);
      }
    }

    const color = new Map();
    const parent = new Map();
    const cycles = [];

    for (const start of ids) {
      if (color.has(start)) continue;
      color.set(start, 0);
      parent.set(start, null);
      const queue = [start];

      while (queue.length > 0) {
        const u = queue.shift();
        for (const v of adj.get(u)) {
          if (!color.has(v)) {
            color.set(v, 1 - color.get(u));
            parent.set(v, u);
            queue.push(v);
          } else if (color.get(v) === color.get(u)) {
            const pathU = [];
            const pathV = [];
            let cur = u;
            while (cur !== null) {
              pathU.push(cur);
              cur = parent.get(cur);
            }
            cur = v;
            while (cur !== null) {
              pathV.push(cur);
              cur = parent.get(cur);
            }
            const setU = new Set(pathU);
            const lca = pathV.find((x) => setU.has(x));
            const cycle = [];
            for (const x of pathU) {
              cycle.push(x);
              if (x === lca) break;
            }
            const tail = [];
            for (const x of pathV) {
              if (x === lca) break;
              tail.push(x);
            }
            cycles.push(cycle.concat(tail.reverse()));
            return cycles;
          }
        }
      }
    }
    return cycles;
  }

  /**
   * Construeix la matriu de co-ocurrència històrica entre parelles d'alumnes.
   */
  function buildCoOccurrenceContext(students, history, useFullHistory) {
    const n = students.length;
    const indexById = new Map(students.map((s, idx) => [s.id, idx]));
    const coMatrix = Array.from({ length: n }, () => new Float64Array(n));
    const immediatePrevPeers = Array.from({ length: n }, () => []);

    const hasExplicitPrev = students.some((s) => s.prevGroup === 'A' || s.prevGroup === 'B');
    const latestTerm = Array.isArray(history) && history.length > 0 ? history[history.length - 1] : null;

    let immediateGroupOf = students.map((s) => s.prevGroup || '');

    if (!hasExplicitPrev && latestTerm) {
      const setA = new Set(latestTerm.groupAIds || []);
      const setB = new Set(latestTerm.groupBIds || []);
      immediateGroupOf = students.map((s) => (setA.has(s.id) ? 'A' : setB.has(s.id) ? 'B' : ''));
    }

    for (let i = 0; i < n; i++) {
      if (!immediateGroupOf[i]) continue;
      for (let j = i + 1; j < n; j++) {
        if (immediateGroupOf[i] === immediateGroupOf[j]) {
          coMatrix[i][j] += 3;
          coMatrix[j][i] += 3;
          immediatePrevPeers[i].push(j);
          immediatePrevPeers[j].push(i);
        }
      }
    }

    if (useFullHistory && Array.isArray(history) && history.length > 0) {
      const skipLast =
        hasExplicitPrev &&
        latestTerm &&
        students.every((s) => {
          const inA = (latestTerm.groupAIds || []).includes(s.id);
          const inB = (latestTerm.groupBIds || []).includes(s.id);
          if (!inA && !inB) return !s.prevGroup;
          return (inA && s.prevGroup === 'A') || (inB && s.prevGroup === 'B');
        });

      const endIndex = !hasExplicitPrev || skipLast ? history.length - 1 : history.length;
      for (let t = 0; t < endIndex; t++) {
        const term = history[t];
        const addGroupPairs = (ids) => {
          const idxs = (ids || []).map((id) => indexById.get(id)).filter((idx) => idx !== undefined);
          for (let a = 0; a < idxs.length; a++) {
            for (let b = a + 1; b < idxs.length; b++) {
              const i = idxs[a];
              const j = idxs[b];
              coMatrix[i][j] += 1;
              coMatrix[j][i] += 1;
            }
          }
        };
        addGroupPairs(term.groupAIds);
        addGroupPairs(term.groupBIds);
      }
    }

    return { coMatrix, immediateGroupOf, immediatePrevPeers };
  }

  /**
   * Matriu detallada (recompte enter de vegades que cada parella ha coincidit al curs).
   */
  function buildCoOccurrenceMatrixDetailed(students, history) {
    const n = students.length;
    const indexById = new Map(students.map((s, idx) => [s.id, idx]));
    const counts = Array.from({ length: n }, () => new Int16Array(n));

    const hasExplicitPrev = students.some((s) => s.prevGroup === 'A' || s.prevGroup === 'B');
    const latestTerm = Array.isArray(history) && history.length > 0 ? history[history.length - 1] : null;
    const matchesLatest =
      hasExplicitPrev &&
      latestTerm &&
      students.every((s) => {
        const inA = (latestTerm.groupAIds || []).includes(s.id);
        const inB = (latestTerm.groupBIds || []).includes(s.id);
        if (!inA && !inB) return !s.prevGroup;
        return (inA && s.prevGroup === 'A') || (inB && s.prevGroup === 'B');
      });

    let termCount = 0;
    for (const term of history || []) {
      termCount++;
      const addGroup = (ids) => {
        const idxs = (ids || []).map((id) => indexById.get(id)).filter((idx) => idx !== undefined);
        for (let a = 0; a < idxs.length; a++) {
          for (let b = a + 1; b < idxs.length; b++) {
            counts[idxs[a]][idxs[b]]++;
            counts[idxs[b]][idxs[a]]++;
          }
        }
      };
      addGroup(term.groupAIds);
      addGroup(term.groupBIds);
    }

    // Si hi ha trimestre anterior manual que no està duplicat a l'últim historial, el comptem també
    if (hasExplicitPrev && !matchesLatest) {
      termCount++;
      for (let i = 0; i < n; i++) {
        if (!students[i].prevGroup) continue;
        for (let j = i + 1; j < n; j++) {
          if (students[i].prevGroup === students[j].prevGroup) {
            counts[i][j]++;
            counts[j][i]++;
          }
        }
      }
    }

    return { counts, termCount };
  }

  /**
   * Avalua completament una partició [assign] (0 -> A, 1 -> B).
   */
  function evaluatePartition(students, incompatibilities, history, assign, weights = {}, affinities = []) {
    const n = students.length;
    const indexById = new Map(students.map((s, idx) => [s.id, idx]));
    const { coMatrix, immediateGroupOf, immediatePrevPeers } = buildCoOccurrenceContext(
      students,
      history,
      weights.useFullHistory !== false
    );

    const makeGroupStats = () => {
      const base = { total: 0, F: 0, M: 0, X: 0, referent: 0, autonom: 0, puntual: 0, suport: 0, supportScore: 0, fromPrevA: 0, fromPrevB: 0 };
      for (const k of TAG_KEYS) base[k] = 0;
      return base;
    };

    const stats = {
      A: makeGroupStats(),
      B: makeGroupStats()
    };

    for (let i = 0; i < n; i++) {
      const s = students[i];
      const g = assign[i] === 0 ? stats.A : stats.B;
      g.total++;
      if (s.gender === 'F') g.F++;
      else if (s.gender === 'M') g.M++;
      else g.X++;

      if (s.autonomy && AUTONOMY_META[s.autonomy]) {
        g[s.autonomy]++;
        g.supportScore += AUTONOMY_META[s.autonomy].score;
      }

      if (immediateGroupOf[i] === 'A') g.fromPrevA++;
      else if (immediateGroupOf[i] === 'B') g.fromPrevB++;

      if (s.tag && g[s.tag] !== undefined) g[s.tag]++;
    }

    const conflicts = [];
    const conflictStudentIds = new Set();
    for (const [id1, id2] of incompatibilities || []) {
      const i = indexById.get(id1);
      const j = indexById.get(id2);
      if (i !== undefined && j !== undefined && assign[i] === assign[j]) {
        conflicts.push([id1, id2]);
        conflictStudentIds.add(id1);
        conflictStudentIds.add(id2);
      }
    }

    const brokenAffinities = [];
    const brokenAffinityStudentIds = new Set();
    for (const [id1, id2] of affinities || []) {
      const i = indexById.get(id1);
      const j = indexById.get(id2);
      if (i !== undefined && j !== undefined && assign[i] !== assign[j]) {
        brokenAffinities.push([id1, id2]);
        brokenAffinityStudentIds.add(id1);
        brokenAffinityStudentIds.add(id2);
      }
    }

    const repeatCountsById = {};
    let totalImmediatePairs = 0;
    let totalRepeatedImmediatePairs = 0;
    let excessRepeatPenalty = 0;
    let coMatrixCost = 0;

    for (let i = 0; i < n; i++) {
      let sameImmediate = 0;
      for (const j of immediatePrevPeers[i]) {
        if (assign[i] === assign[j]) sameImmediate++;
      }
      if (immediateGroupOf[i]) {
        const prevSize = immediatePrevPeers[i].length;
        repeatCountsById[students[i].id] = { repeated: sameImmediate, prevPeers: prevSize };
        const idealMax = Math.ceil(prevSize / 2);
        if (sameImmediate > idealMax) {
          excessRepeatPenalty += Math.pow(sameImmediate - idealMax, 2);
        }
      } else {
        repeatCountsById[students[i].id] = null;
      }

      for (let j = i + 1; j < n; j++) {
        if (immediateGroupOf[i] && immediateGroupOf[i] === immediateGroupOf[j]) {
          totalImmediatePairs++;
          if (assign[i] === assign[j]) totalRepeatedImmediatePairs++;
        }
        if (assign[i] === assign[j]) {
          coMatrixCost += coMatrix[i][j];
        }
      }
    }

    const hasPrevData = immediateGroupOf.some((g) => g === 'A' || g === 'B');
    let avgFreshPercent = null;
    if (hasPrevData) {
      let sumRatio = 0;
      let counted = 0;
      for (let i = 0; i < n; i++) {
        if (!immediateGroupOf[i]) continue;
        const myGroupSize = assign[i] === 0 ? stats.A.total : stats.B.total;
        if (myGroupSize <= 1) continue;
        const rep = repeatCountsById[students[i].id].repeated;
        sumRatio += (myGroupSize - 1 - rep) / (myGroupSize - 1);
        counted++;
      }
      if (counted > 0) {
        avgFreshPercent = Math.round((sumRatio / counted) * 100);
      }
    }

    const wGender = weights.gender ?? 500;
    const wAuto = weights.autonomy ?? 500;
    const wHist = weights.history ?? 100;

    const sizeDiff = Math.abs(stats.A.total - stats.B.total);
    const genderDiffSq =
      Math.pow(stats.A.F - stats.B.F, 2) +
      Math.pow(stats.A.M - stats.B.M, 2) +
      Math.pow(stats.A.X - stats.B.X, 2);

    let autonomyDiffSq = 0.4 * Math.pow(stats.A.supportScore - stats.B.supportScore, 2);
    for (const k of AUTONOMY_KEYS) {
      autonomyDiffSq += Math.pow(stats.A[k] - stats.B[k], 2);
    }

    let tagBalancePenalty = 0;
    for (const k of TAG_KEYS) {
      if (k === 'vetlladora' && weights.togetherVetlladora) {
        tagBalancePenalty += stats.A.vetlladora > 0 && stats.B.vetlladora > 0 ? 4000 : 0;
      } else {
        tagBalancePenalty += Math.pow(stats.A[k] - stats.B[k], 2) * 280;
      }
    }

    const cost =
      conflicts.length * 200000 +
      brokenAffinities.length * 120000 +
      Math.max(0, sizeDiff - (n % 2)) * 50000 +
      genderDiffSq * wGender +
      autonomyDiffSq * wAuto +
      tagBalancePenalty +
      (coMatrixCost + excessRepeatPenalty * 1.5) * wHist;

    return {
      cost,
      stats,
      conflicts,
      conflictStudentIds,
      brokenAffinities,
      brokenAffinityStudentIds,
      repeatCountsById,
      hasPrevData,
      avgFreshPercent,
      totalImmediatePairs,
      totalRepeatedImmediatePairs,
      oddCycles: detectOddCycles(students, incompatibilities)
    };
  }

  /**
   * Resol la partició òptima dels alumnes en 2 mitjos grups (A=0, B=1).
   */
  function solveHalfGroups(students, incompatibilities, history, options = {}) {
    const n = students.length;
    if (n < 2) return null;

    const weights = {
      gender: options.weights?.gender ?? 500,
      autonomy: options.weights?.autonomy ?? 500,
      history: options.weights?.history ?? 100,
      useFullHistory: options.weights?.useFullHistory ?? true,
      togetherVetlladora: options.weights?.togetherVetlladora ?? false
    };
    const affinities = options.affinities || [];
    const seed = options.seed ?? Date.now();
    const rng = createRng(seed);

    const indexById = new Map(students.map((s, idx) => [s.id, idx]));
    const { coMatrix, immediateGroupOf, immediatePrevPeers } = buildCoOccurrenceContext(
      students,
      history,
      weights.useFullHistory
    );

    const incompatAdj = Array.from({ length: n }, () => []);
    for (const [id1, id2] of incompatibilities || []) {
      const i = indexById.get(id1);
      const j = indexById.get(id2);
      if (i !== undefined && j !== undefined && i !== j) {
        incompatAdj[i].push(j);
        incompatAdj[j].push(i);
      }
    }

    const affinityAdj = Array.from({ length: n }, () => []);
    for (const [id1, id2] of affinities) {
      const i = indexById.get(id1);
      const j = indexById.get(id2);
      if (i !== undefined && j !== undefined && i !== j) {
        affinityAdj[i].push(j);
        affinityAdj[j].push(i);
      }
    }

    const pinned = students.map((s) => (s.pin === 'A' ? 0 : s.pin === 'B' ? 1 : -1));
    const pinnedACount = pinned.filter((p) => p === 0).length;
    const pinnedBCount = pinned.filter((p) => p === 1).length;

    const floorHalf = Math.floor(n / 2);
    const ceilHalf = Math.ceil(n / 2);

    let targetA = floorHalf;
    let targetB = ceilHalf;
    if (pinnedACount > floorHalf) {
      targetA = Math.max(ceilHalf, pinnedACount);
      targetB = n - targetA;
    } else if (pinnedBCount > ceilHalf) {
      targetB = pinnedBCount;
      targetA = n - targetB;
    }

    const freeIndices = [];
    for (let i = 0; i < n; i++) {
      if (pinned[i] === -1) freeIndices.push(i);
    }

    const genderCode = students.map((s) => (s.gender === 'F' ? 0 : s.gender === 'M' ? 1 : 2));
    const autoIndexByKey = new Map(AUTONOMY_KEYS.map((k, idx) => [k, idx]));
    const autoCode = students.map((s) => (autoIndexByKey.has(s.autonomy) ? autoIndexByKey.get(s.autonomy) : -1));
    const autoScore = students.map((s) => (AUTONOMY_META[s.autonomy] ? AUTONOMY_META[s.autonomy].score : 0));
    const tagIndexByKey = new Map(TAG_KEYS.map((k, idx) => [k, idx + 1]));
    const vetIdx = tagIndexByKey.get('vetlladora');
    const tagCode = students.map((s) => tagIndexByKey.get(s.tag) || 0);
    const numTagSlots = TAG_KEYS.length + 1;

    function fastCost(assign) {
      let cA = 0, cB = 0;
      const gA = [0, 0, 0], gB = [0, 0, 0];
      const aA = [0, 0, 0, 0], aB = [0, 0, 0, 0];
      const tA = new Int16Array(numTagSlots);
      const tB = new Int16Array(numTagSlots);
      let sA = 0, sB = 0;

      for (let i = 0; i < n; i++) {
        if (assign[i] === 0) {
          cA++;
          gA[genderCode[i]]++;
          if (autoCode[i] >= 0) aA[autoCode[i]]++;
          tA[tagCode[i]]++;
          sA += autoScore[i];
        } else {
          cB++;
          gB[genderCode[i]]++;
          if (autoCode[i] >= 0) aB[autoCode[i]]++;
          tB[tagCode[i]]++;
          sB += autoScore[i];
        }
      }

      let conflicts = 0;
      let brokenAff = 0;
      let histCost = 0;
      let excessPen = 0;

      for (let i = 0; i < n; i++) {
        const ai = assign[i];
        const inc = incompatAdj[i];
        for (let k = 0; k < inc.length; k++) {
          const j = inc[k];
          if (j > i && assign[j] === ai) conflicts++;
        }

        const aff = affinityAdj[i];
        for (let k = 0; k < aff.length; k++) {
          const j = aff[k];
          if (j > i && assign[j] !== ai) brokenAff++;
        }

        if (immediateGroupOf[i]) {
          const peers = immediatePrevPeers[i];
          let same = 0;
          for (let k = 0; k < peers.length; k++) {
            if (assign[peers[k]] === ai) same++;
          }
          const idealMax = Math.ceil(peers.length / 2);
          if (same > idealMax) {
            const d = same - idealMax;
            excessPen += d * d;
          }
        }

        for (let j = i + 1; j < n; j++) {
          if (assign[j] === ai) histCost += coMatrix[i][j];
        }
      }

      const gDiff =
        (gA[0] - gB[0]) * (gA[0] - gB[0]) +
        (gA[1] - gB[1]) * (gA[1] - gB[1]) +
        (gA[2] - gB[2]) * (gA[2] - gB[2]);

      const aDiff =
        (aA[0] - aB[0]) * (aA[0] - aB[0]) +
        (aA[1] - aB[1]) * (aA[1] - aB[1]) +
        (aA[2] - aB[2]) * (aA[2] - aB[2]) +
        (aA[3] - aB[3]) * (aA[3] - aB[3]) +
        0.4 * (sA - sB) * (sA - sB);

      let tagPen = 0;
      for (let t = 1; t < numTagSlots; t++) {
        if (t === vetIdx && weights.togetherVetlladora) {
          tagPen += tA[t] > 0 && tB[t] > 0 ? 4000 : 0;
        } else {
          const d = tA[t] - tB[t];
          tagPen += d * d * 280;
        }
      }

      const sizeExcess = Math.max(0, Math.abs(cA - cB) - (n % 2));

      return (
        conflicts * 200000 +
        brokenAff * 120000 +
        sizeExcess * 50000 +
        gDiff * weights.gender +
        aDiff * weights.autonomy +
        tagPen +
        (histCost + excessPen * 1.5) * weights.history
      );
    }

    let globalBestAssign = null;
    let globalBestCost = Infinity;
    const restarts = 24;
    const stepsPerRestart = 1100;

    for (let r = 0; r < restarts; r++) {
      const assign = new Int8Array(n);
      let remA = targetA - pinnedACount;

      const shuffled = freeIndices.slice();
      for (let i = shuffled.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        const tmp = shuffled[i];
        shuffled[i] = shuffled[j];
        shuffled[j] = tmp;
      }

      for (let i = 0; i < n; i++) {
        if (pinned[i] !== -1) assign[i] = pinned[i];
      }
      for (let k = 0; k < shuffled.length; k++) {
        const idx = shuffled[k];
        if (remA > 0) {
          assign[idx] = 0;
          remA--;
        } else {
          assign[idx] = 1;
        }
      }

      let curCost = fastCost(assign);
      let bestRestartAssign = assign.slice();
      let bestRestartCost = curCost;

      if (freeIndices.length >= 2) {
        for (let step = 0; step < stepsPerRestart; step++) {
          const temp = 2500 * Math.pow(0.992, step);
          const freeA = [];
          const freeB = [];
          for (let k = 0; k < freeIndices.length; k++) {
            const idx = freeIndices[k];
            if (assign[idx] === 0) freeA.push(idx);
            else freeB.push(idx);
          }
          if (freeA.length === 0 || freeB.length === 0) break;

          const iA = freeA[Math.floor(rng() * freeA.length)];
          const iB = freeB[Math.floor(rng() * freeB.length)];

          assign[iA] = 1;
          assign[iB] = 0;
          const nextCost = fastCost(assign);
          const delta = nextCost - curCost;

          if (delta <= 0 || rng() < Math.exp(-delta / Math.max(1, temp))) {
            curCost = nextCost;
            if (curCost < bestRestartCost) {
              bestRestartCost = curCost;
              bestRestartAssign = assign.slice();
            }
          } else {
            assign[iA] = 0;
            assign[iB] = 1;
          }
        }
      }

      if (n % 2 === 1 && freeIndices.length >= 1) {
        const cand = bestRestartAssign.slice();
        for (let k = 0; k < freeIndices.length; k++) {
          const idx = freeIndices[k];
          const countA = cand.filter((x) => x === 0).length;
          const countB = cand.filter((x) => x === 1).length;
          if (cand[idx] === 1 && Math.abs(countA + 1 - (countB - 1)) <= 1) {
            cand[idx] = 0;
            const c = fastCost(cand);
            if (c < bestRestartCost) {
              bestRestartCost = c;
              bestRestartAssign = cand.slice();
            } else {
              cand[idx] = 1;
            }
          }
        }
      }

      if (bestRestartCost < globalBestCost) {
        globalBestCost = bestRestartCost;
        globalBestAssign = bestRestartAssign;
      }
    }

    let improved = true;
    while (improved && freeIndices.length >= 2) {
      improved = false;
      for (let p = 0; p < freeIndices.length; p++) {
        const i = freeIndices[p];
        for (let q = p + 1; q < freeIndices.length; q++) {
          const j = freeIndices[q];
          if (globalBestAssign[i] === globalBestAssign[j]) continue;
          const oldI = globalBestAssign[i];
          const oldJ = globalBestAssign[j];
          globalBestAssign[i] = oldJ;
          globalBestAssign[j] = oldI;
          const c = fastCost(globalBestAssign);
          if (c < globalBestCost - 1e-6) {
            globalBestCost = c;
            improved = true;
          } else {
            globalBestAssign[i] = oldI;
            globalBestAssign[j] = oldJ;
          }
        }
      }
    }

    const groupAIds = [];
    const groupBIds = [];
    for (let i = 0; i < n; i++) {
      if (globalBestAssign[i] === 0) groupAIds.push(students[i].id);
      else groupBIds.push(students[i].id);
    }

    return {
      groupAIds,
      groupBIds,
      seed,
      evaluation: evaluatePartition(students, incompatibilities, history, globalBestAssign, weights, affinities)
    };
  }

  /**
   * Analitza una línia enganxada (nom o CSV/TSV amb camps opcionals en qualsevol dels 5 idiomes).
   */
  function parsePastedLine(rawLine) {
    const line = rawLine.trim();
    if (!line) return null;

    let parts;
    if (line.includes('\t')) parts = line.split('\t');
    else if (line.includes(';')) parts = line.split(';');
    else if (line.includes(',')) parts = line.split(',');
    else parts = [line];

    parts = parts.map((p) => p.trim());
    const name = parts[0];
    if (!name) return null;
    const nameKey = normalizeTextKey(name);
    if (/^(nom|nom i cognoms|alumne|alumna|alumne\/a|nombre|nombre y apellidos|alumno|alumno\/a|izena|izen-abizenak|ikaslea|nome|nome e apelidos|name|full name|student)$/.test(nameKey)) {
      return null;
    }

    let gender = 'F';
    if (parts[1]) {
      const g = normalizeTextKey(parts[1]);
      if (/^(f|nena|noia|dona|nina|chica|mujer|femen|neska|emakume|rapaza|girl|female)/.test(g)) gender = 'F';
      else if (/^(m|nen\b|noi|h|home|nino|chico|hombre|varon|mascul|mutil|gizon|neno|rapaz|boy|male)/.test(g)) gender = 'M';
      else if (/^(x|altre|nb|no.?binar|otro|otra|beste|outro|outra|other|non.?binar)/.test(g)) gender = 'X';
      else gender = 'F';
    }

    let autonomy = 'autonom';
    if (parts[2]) {
      const a = normalizeTextKey(parts[2]);
      if (/^(sense definir|sin definir|zehaztu gabe|sen definir|undefined|-|—)$/.test(a)) autonomy = '';
      else if (/referent|erreferente|model|role model/.test(a)) autonomy = 'referent';
      else if (/puntual|uneko|occasional|semi|mitj|medi|2|moder/.test(a)) autonomy = 'puntual';
      else if (/suport|apoyo|apoio|laguntza|support|ajuda freq|molta|no autonom|poc aut|poco aut|pouco aut|autonomia txik|low aut|high sup|baix|3|alt/.test(a)) autonomy = 'suport';
      else autonomy = 'autonom';
    }

    let prevGroup = '';
    if (parts[3]) {
      const p = normalizeTextKey(parts[3]).toUpperCase();
      if (p === 'A' || p === '1' || /\b(GRUP|GRUPO|GROUP)\s+A\b/.test(p) || /^A\s+TALDE/.test(p) || p.endsWith(' A')) {
        prevGroup = 'A';
      } else if (p === 'B' || p === '2' || /\b(GRUP|GRUPO|GROUP)\s+B\b/.test(p) || /^B\s+TALDE/.test(p) || p.endsWith(' B')) {
        prevGroup = 'B';
      }
    }

    let tag = '';
    if (parts[4]) {
      const tk = normalizeTextKey(parts[4]);
      if (/vetlla|ptis|auxiliar|\bhle\b|laguntzaile|coidador|support assist|1:1/.test(tk)) tag = 'vetlladora';
      else if (/nouv|recien lleg|etorri berri|recen cheg|newcomer/.test(tk)) tag = 'nouvingut';
      else if (/\b(nese|nee|neae|hpb|sen)\b/.test(tk)) tag = 'nese';
    }

    return { name, gender, autonomy, prevGroup, tag };
  }

  /**
   * Emparella dues llistes de noms (antic Grup A / antic Grup B) amb l'alumnat existent.
   */
  function matchPrevGroupBlocks(students, textA, textB) {
    const byKey = new Map();
    for (const s of students) {
      byKey.set(normalizeTextKey(s.name), s.id);
    }

    const parseLines = (txt) =>
      String(txt || '')
        .split(/\r?\n/)
        .map((l) => l.replace(/^\d+[.)\s-]+/, '').trim())
        .filter(Boolean);

    const assigned = new Map();
    const unmatched = [];

    for (const raw of parseLines(textA)) {
      const id = byKey.get(normalizeTextKey(raw));
      if (id) assigned.set(id, 'A');
      else unmatched.push(raw);
    }
    for (const raw of parseLines(textB)) {
      const id = byKey.get(normalizeTextKey(raw));
      if (id) assigned.set(id, 'B');
      else unmatched.push(raw);
    }

    return { assigned, unmatched };
  }

  /**
   * Formata els grups resultants en TSV preparat per enganxar a Google Sheets.
   */
  function formatGroupsForSheets(cls, mode = 'columns', langOverride) {
    if (!cls.lastResult) return '';
    const studentMap = new Map(cls.students.map((s) => [s.id, s]));
    const loc = currentLocale(langOverride);
    const gA = cls.groupAName || getDefaultGroupA(langOverride);
    const gB = cls.groupBName || getDefaultGroupB(langOverride);

    const listA = cls.lastResult.groupAIds
      .map((id) => studentMap.get(id))
      .filter(Boolean)
      .sort((a, b) => a.name.localeCompare(b.name, loc));

    const listB = cls.lastResult.groupBIds
      .map((id) => studentMap.get(id))
      .filter(Boolean)
      .sort((a, b) => a.name.localeCompare(b.name, loc));

    if (mode === 'columns') {
      const rows = [[gA, gB]];
      const maxLen = Math.max(listA.length, listB.length);
      for (let i = 0; i < maxLen; i++) {
        rows.push([listA[i]?.name || '', listB[i]?.name || '']);
      }
      return rows.map((r) => r.join('\t')).join('\n');
    }

    // Taula completa respectant el Mode pissarra si és actiu
    if (cls.publicView) {
      const rows = [[t('sheets.colHalfGroup', {}, langOverride), t('sheets.colName', {}, langOverride)]];
      for (const s of listA) rows.push([gA, s.name]);
      for (const s of listB) rows.push([gB, s.name]);
      return rows.map((r) => r.join('\t')).join('\n');
    }

    const rows = [[
      t('sheets.colHalfGroup', {}, langOverride),
      t('sheets.colName', {}, langOverride),
      t('sheets.colGender', {}, langOverride),
      t('sheets.colAutonomy', {}, langOverride),
      t('sheets.colPrev', {}, langOverride),
      t('sheets.colTag', {}, langOverride)
    ]];
    const appendGroup = (label, list) => {
      for (const s of list) {
        rows.push([
          label,
          s.name,
          getGenderLabel(s.gender, false, langOverride),
          getAutonomyLabel(s.autonomy, false, langOverride),
          s.prevGroup ? t('sheets.prevGroupPrefix', { group: s.prevGroup }, langOverride) : t('tag.none', {}, langOverride),
          getTagLabel(s.tag || '', false, langOverride)
        ]);
      }
    };
    appendGroup(gA, listA);
    appendGroup(gB, listB);
    return rows.map((r) => r.join('\t')).join('\n');
  }

  const SolverAPI = {
    solveHalfGroups,
    evaluatePartition,
    detectOddCycles,
    parsePastedLine,
    buildCoOccurrenceContext,
    buildCoOccurrenceMatrixDetailed,
    matchPrevGroupBlocks,
    formatGroupsForSheets
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = SolverAPI;
  }

  if (typeof document === 'undefined') return;

  /* =========================================================================
     ESTAT DE L'APLICACIÓ I PERSISTÈNCIA EN LOCALSTORAGE
     ========================================================================= */

  function uid(prefix) {
    return `${prefix}_${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-4)}`;
  }

  function resolveInitialLang() {
    if (!I18N) return 'ca';
    try {
      const saved = localStorage.getItem(LANG_KEY);
      if (saved && I18N.normalizeLangCode(saved)) {
        return I18N.setLang(saved);
      }
    } catch (_) {}
    return I18N.setLang(I18N.detectBrowserLang());
  }

  const initialLang = resolveInitialLang();

  function createEmptyClass(name) {
    return {
      id: uid('cls'),
      name,
      groupAName: getDefaultGroupA(),
      groupBName: getDefaultGroupB(),
      preset: 'balanced',
      publicView: false,
      weights: { gender: 500, autonomy: 500, history: 100, useFullHistory: true, togetherVetlladora: false },
      students: [],
      incompatibilities: [],
      affinities: [],
      history: [],
      lastResult: null
    };
  }

  function createDemoClass() {
    const demoMeta = I18N ? I18N.getDemoData() : null;
    const demoSlots = [
      ['F', 'referent', 'A', ''],
      ['M', 'autonom', 'A', ''],
      ['F', 'puntual', 'A', ''],
      ['M', 'suport', 'A', 'vetlladora'],
      ['F', 'autonom', 'A', ''],
      ['M', 'puntual', 'A', ''],
      ['F', 'suport', 'A', 'nese'],
      ['M', 'autonom', 'A', ''],
      ['F', 'puntual', 'A', ''],
      ['M', 'puntual', 'A', ''],
      ['F', 'suport', 'A', ''],
      ['M', 'puntual', 'A', ''],
      ['F', 'referent', 'B', ''],
      ['M', 'autonom', 'B', ''],
      ['F', 'puntual', 'B', ''],
      ['M', 'suport', 'B', 'nese'],
      ['F', 'autonom', 'B', ''],
      ['M', 'puntual', 'B', ''],
      ['F', 'suport', 'B', ''],
      ['M', 'autonom', 'B', ''],
      ['F', 'puntual', 'B', ''],
      ['M', 'puntual', 'B', ''],
      ['F', 'puntual', 'B', ''],
      ['M', 'suport', 'B', 'nouvingut']
    ];

    const names = demoMeta && Array.isArray(demoMeta.names) && demoMeta.names.length === demoSlots.length
      ? demoMeta.names
      : demoSlots.map((_, idx) => `Student ${idx + 1}`);

    const students = demoSlots.map(([gender, autonomy, prevGroup, tag], idx) => ({
      id: `demo_${idx + 1}`,
      name: names[idx],
      gender,
      autonomy,
      prevGroup,
      tag,
      pin: ''
    }));

    const groupAIds = students.filter((s) => s.prevGroup === 'A').map((s) => s.id);
    const groupBIds = students.filter((s) => s.prevGroup === 'B').map((s) => s.id);
    const gA = getDefaultGroupA();
    const gB = getDefaultGroupB();

    return {
      id: uid('cls'),
      name: demoMeta ? demoMeta.className : '4t A (Exemple)',
      groupAName: gA,
      groupBName: gB,
      preset: 'balanced',
      publicView: false,
      weights: { gender: 500, autonomy: 500, history: 100, useFullHistory: true, togetherVetlladora: false },
      students,
      incompatibilities: [
        makePairKey('demo_2', 'demo_4'),
        makePairKey('demo_11', 'demo_19'),
        makePairKey('demo_8', 'demo_16')
      ],
      affinities: [
        makePairKey('demo_14', 'demo_24')
      ],
      history: [
        {
          id: uid('term'),
          label: demoMeta ? demoMeta.termLabel : '1r Trimestre (Anterior)',
          createdAt: new Date().toISOString(),
          groupAName: gA,
          groupBName: gB,
          groupAIds,
          groupBIds
        }
      ],
      lastResult: null
    };
  }

  function normalizeClass(cls) {
    cls.affinities = Array.isArray(cls.affinities) ? cls.affinities : [];
    cls.incompatibilities = Array.isArray(cls.incompatibilities) ? cls.incompatibilities : [];
    cls.history = Array.isArray(cls.history) ? cls.history : [];
    cls.publicView = Boolean(cls.publicView);
    cls.weights = {
      gender: 500,
      autonomy: 500,
      history: 100,
      useFullHistory: true,
      togetherVetlladora: false,
      ...(cls.weights || {})
    };
    for (const s of cls.students || []) {
      if (s.tag === 'referent') {
        s.autonomy = 'referent';
        s.tag = '';
      } else if (s.tag === 'suport_no_nese') {
        s.autonomy = 'suport';
        s.tag = '';
      } else if (s.tag === 'atencio') {
        s.tag = '';
      }
      if (s.autonomy && !AUTONOMY_META[s.autonomy]) s.autonomy = '';
      if (s.autonomy === undefined) s.autonomy = '';
      if (s.tag === undefined) s.tag = '';
      if (s.pin === undefined) s.pin = '';
      if (s.prevGroup === undefined) s.prevGroup = '';
    }
    return cls;
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.classes) && parsed.classes.length > 0) {
          parsed.classes.forEach(normalizeClass);
          return parsed;
        }
      }
    } catch (_) {}
    const firstClass = createEmptyClass(t('defaults.firstClass'));
    return {
      version: 1,
      activeClassId: firstClass.id,
      classes: [firstClass]
    };
  }

  let state = loadState();
  let searchQuery = '';
  let sortBy = 'added';
  let selectedSwapId = null;
  let classDialogMode = 'new';
  let toastTimer = null;
  const undoByClass = new Map();

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_) {
      showToast(t('toast.saveError'));
    }
  }

  function getActiveClass() {
    return state.classes.find((c) => c.id === state.activeClassId) || state.classes[0];
  }

  function pushUndo(cls) {
    if (!cls.lastResult) return;
    const stack = undoByClass.get(cls.id) || [];
    stack.push({
      groupAIds: cls.lastResult.groupAIds.slice(),
      groupBIds: cls.lastResult.groupBIds.slice(),
      seed: cls.lastResult.seed
    });
    if (stack.length > 20) stack.shift();
    undoByClass.set(cls.id, stack);
  }

  /* =========================================================================
     REFERÈNCIES DOM I DIÀLEGS
     ========================================================================= */

  const el = {
    appMain: document.getElementById('main-content'),
    tabStudents: document.getElementById('tab-students'),
    tabGroups: document.getElementById('tab-groups'),
    tabStudentsCount: document.getElementById('tab-students-count'),

    classSelect: document.getElementById('class-select'),
    btnNewClass: document.getElementById('btn-new-class'),
    btnRenameClass: document.getElementById('btn-rename-class'),
    btnDeleteClass: document.getElementById('btn-delete-class'),
    langSelect: document.getElementById('lang-select'),
    themeSelect: document.getElementById('theme-select'),
    btnLoadDemo: document.getElementById('btn-load-demo'),
    btnBackup: document.getElementById('btn-backup'),
    btnHelp: document.getElementById('btn-help'),

    btnPasteImport: document.getElementById('btn-paste-import'),
    btnPrevBlocks: document.getElementById('btn-prev-blocks'),
    btnIncompatibilities: document.getElementById('btn-incompatibilities'),
    incompatCountBadge: document.getElementById('incompat-count-badge'),
    btnHistory: document.getElementById('btn-history'),
    historyCountBadge: document.getElementById('history-count-badge'),
    btnMatrix: document.getElementById('btn-matrix'),

    addForm: document.getElementById('add-student-form'),
    newName: document.getElementById('new-name'),
    newGender: document.getElementById('new-gender'),
    newAutonomy: document.getElementById('new-autonomy'),
    newPrev: document.getElementById('new-prev'),
    newTag: document.getElementById('new-tag'),
    addError: document.getElementById('add-student-error'),

    classStatsBar: document.getElementById('class-stats-bar'),
    studentSearch: document.getElementById('student-search'),
    studentSort: document.getElementById('student-sort'),
    btnClearStudents: document.getElementById('btn-clear-students'),
    studentsEmpty: document.getElementById('students-empty'),
    studentsTableWrapper: document.getElementById('students-table-wrapper'),
    studentsTbody: document.getElementById('students-tbody'),
    btnEmptyPaste: document.getElementById('btn-empty-paste'),
    btnEmptyDemo: document.getElementById('btn-empty-demo'),

    publicViewToggle: document.getElementById('public-view-toggle'),
    presetSelect: document.getElementById('preset-select'),
    groupAName: document.getElementById('group-a-name'),
    groupBName: document.getElementById('group-b-name'),
    wGender: document.getElementById('w-gender'),
    wAutonomy: document.getElementById('w-autonomy'),
    wHistory: document.getElementById('w-history'),
    wGenderVal: document.getElementById('w-gender-val'),
    wAutonomyVal: document.getElementById('w-autonomy-val'),
    wHistoryVal: document.getElementById('w-history-val'),
    useFullHistory: document.getElementById('use-full-history'),
    togetherVetlladora: document.getElementById('together-vetlladora'),

    btnGenerate: document.getElementById('btn-generate'),
    btnAlternative: document.getElementById('btn-alternative'),
    btnUndo: document.getElementById('btn-undo'),
    btnSaveTerm: document.getElementById('btn-save-term'),
    btnSheetsExport: document.getElementById('btn-sheets-export'),
    btnCopyGroups: document.getElementById('btn-copy-groups'),
    btnExportCsv: document.getElementById('btn-export-csv'),
    btnPrint: document.getElementById('btn-print'),

    diagnosticBanner: document.getElementById('diagnostic-banner'),
    swapPreviewBanner: document.getElementById('swap-preview-banner'),
    groupsEmpty: document.getElementById('groups-empty'),
    groupsBoard: document.getElementById('groups-board'),
    groupAHeading: document.getElementById('group-a-heading'),
    groupBHeading: document.getElementById('group-b-heading'),
    groupACount: document.getElementById('group-a-count'),
    groupBCount: document.getElementById('group-b-count'),
    groupAMetrics: document.getElementById('group-a-metrics'),
    groupBMetrics: document.getElementById('group-b-metrics'),
    groupAList: document.getElementById('group-a-list'),
    groupBList: document.getElementById('group-b-list'),
    swapHint: document.getElementById('swap-hint'),
    printTitle: document.getElementById('print-title'),
    printSubtitle: document.getElementById('print-subtitle'),

    dialogPaste: document.getElementById('dialog-paste'),
    pasteTextarea: document.getElementById('paste-textarea'),
    pasteReplace: document.getElementById('paste-replace'),
    btnConfirmPaste: document.getElementById('btn-confirm-paste'),

    dialogPrevBlocks: document.getElementById('dialog-prev-blocks'),
    prevBlockA: document.getElementById('prev-block-a'),
    prevBlockB: document.getElementById('prev-block-b'),
    prevBlocksFeedback: document.getElementById('prev-blocks-feedback'),
    btnApplyPrevBlocks: document.getElementById('btn-apply-prev-blocks'),

    dialogIncompat: document.getElementById('dialog-incompat'),
    addIncompatForm: document.getElementById('add-incompat-form'),
    relationType: document.getElementById('relation-type'),
    incompatA: document.getElementById('incompat-a'),
    incompatB: document.getElementById('incompat-b'),
    incompatWarning: document.getElementById('incompat-warning'),
    incompatListWrap: document.getElementById('incompat-list-wrap'),

    dialogHistory: document.getElementById('dialog-history'),
    historyList: document.getElementById('history-list'),

    dialogMatrix: document.getElementById('dialog-matrix'),
    matrixContainer: document.getElementById('matrix-container'),

    dialogSaveTerm: document.getElementById('dialog-save-term'),
    saveTermForm: document.getElementById('save-term-form'),
    termLabelInput: document.getElementById('term-label-input'),
    applyAsPrevCheckbox: document.getElementById('apply-as-prev-checkbox'),

    dialogSheets: document.getElementById('dialog-sheets'),
    sheetsPreviewTextarea: document.getElementById('sheets-preview-textarea'),
    btnDownloadTsv: document.getElementById('btn-download-tsv'),
    btnCopySheets: document.getElementById('btn-copy-sheets'),

    dialogBackup: document.getElementById('dialog-backup'),
    btnDownloadJson: document.getElementById('btn-download-json'),
    inputImportJson: document.getElementById('input-import-json'),
    backupFeedback: document.getElementById('backup-feedback'),

    dialogClass: document.getElementById('dialog-class'),
    classDialogTitle: document.getElementById('class-dialog-title'),
    classDialogForm: document.getElementById('class-dialog-form'),
    classNameInput: document.getElementById('class-name-input'),

    dialogHelp: document.getElementById('dialog-help'),

    dialogConfirm: document.getElementById('dialog-confirm'),
    confirmTitle: document.getElementById('confirm-title'),
    confirmMessage: document.getElementById('confirm-message'),
    confirmAcceptBtn: document.getElementById('confirm-accept-btn'),

    toast: document.getElementById('toast')
  };

  function showToast(msg) {
    el.toast.textContent = msg;
    el.toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.toast.hidden = true;
    }, 3200);
  }

  function setupDialogFallbacks() {
    document.querySelectorAll('[data-close-dialog]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const d = document.getElementById(btn.dataset.closeDialog);
        if (d && d.open) d.close('');
      });
    });

    if (!('closedBy' in HTMLDialogElement.prototype)) {
      const outside = (e, dialog) => {
        const r = dialog.getBoundingClientRect();
        return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      };
      document.querySelectorAll('dialog[closedby="any"]').forEach((dialog) => {
        let pressedOutside = false;
        dialog.addEventListener('pointerdown', (e) => {
          pressedOutside = outside(e, dialog);
        });
        dialog.addEventListener('pointerup', (e) => {
          if (pressedOutside && outside(e, dialog)) dialog.close('');
        });
      });
    }
  }

  function askConfirm(title, message, acceptLabel = t('common.confirm')) {
    return new Promise((resolve) => {
      el.confirmTitle.textContent = title;
      el.confirmMessage.textContent = message;
      el.confirmAcceptBtn.textContent = acceptLabel;
      const onClose = () => {
        const val = el.dialogConfirm.returnValue;
        el.dialogConfirm.returnValue = '';
        el.dialogConfirm.removeEventListener('close', onClose);
        resolve(val === 'confirm');
      };
      el.dialogConfirm.addEventListener('close', onClose);
      el.dialogConfirm.showModal();
    });
  }

  function setMobileView(view) {
    const v = view === 'groups' ? 'groups' : 'students';
    el.appMain.dataset.mobileView = v;
    el.tabStudents.classList.toggle('is-active', v === 'students');
    el.tabGroups.classList.toggle('is-active', v === 'groups');
    el.tabStudents.setAttribute('aria-pressed', String(v === 'students'));
    el.tabGroups.setAttribute('aria-pressed', String(v === 'groups'));
  }

  /* =========================================================================
     NETEJA DE REFERÈNCIES I RENDERITZAT PRINCIPAL
     ========================================================================= */

  function cleanPairList(pairs, validIds) {
    const seen = new Set();
    return (pairs || [])
      .filter(([a, b]) => validIds.has(a) && validIds.has(b) && a !== b)
      .map(([a, b]) => makePairKey(a, b))
      .filter(([a, b]) => {
        const k = normalizePairString(a, b);
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      });
  }

  function pruneInvalidReferences(cls) {
    const validIds = new Set(cls.students.map((s) => s.id));
    cls.incompatibilities = cleanPairList(cls.incompatibilities, validIds);
    cls.affinities = cleanPairList(cls.affinities, validIds);

    if (cls.lastResult) {
      const aIds = (cls.lastResult.groupAIds || []).filter((id) => validIds.has(id));
      const bIds = (cls.lastResult.groupBIds || []).filter((id) => validIds.has(id));
      const assigned = new Set([...aIds, ...bIds]);
      for (const s of cls.students) {
        if (!assigned.has(s.id)) {
          if (s.pin === 'A') aIds.push(s.id);
          else if (s.pin === 'B') bIds.push(s.id);
          else if (aIds.length <= bIds.length) aIds.push(s.id);
          else bIds.push(s.id);
        }
      }
      if (aIds.length + bIds.length < 2) {
        cls.lastResult = null;
      } else {
        cls.lastResult = { ...cls.lastResult, groupAIds: aIds, groupBIds: bIds };
      }
    }
  }

  function renderClassSelector() {
    el.classSelect.innerHTML = '';
    for (const cls of state.classes) {
      const opt = document.createElement('option');
      opt.value = cls.id;
      opt.textContent = `${cls.name} (${cls.students.length})`;
      if (cls.id === state.activeClassId) opt.selected = true;
      el.classSelect.appendChild(opt);
    }
    el.btnDeleteClass.disabled = state.classes.length <= 1;
  }

  function renderClassStats(cls) {
    const s = cls.students;
    const total = s.length;
    el.tabStudentsCount.textContent = String(total);
    el.incompatCountBadge.textContent = String(cls.incompatibilities.length + cls.affinities.length);
    el.historyCountBadge.textContent = String(cls.history.length);

    if (total === 0) {
      el.classStatsBar.innerHTML = '';
      return;
    }

    const fCount = s.filter((x) => x.gender === 'F').length;
    const mCount = s.filter((x) => x.gender === 'M').length;
    const xCount = s.filter((x) => x.gender === 'X').length;
    const rCount = s.filter((x) => x.autonomy === 'referent').length;
    const aCount = s.filter((x) => x.autonomy === 'autonom').length;
    const pCount = s.filter((x) => x.autonomy === 'puntual').length;
    const sCount = s.filter((x) => x.autonomy === 'suport').length;
    const prevDefined = s.filter((x) => x.prevGroup === 'A' || x.prevGroup === 'B').length;

    const chips = [
      `${escapeHtml(t('stats.total'))}: <strong>${total}</strong>`,
      `${escapeHtml(t('gender.plural.F'))}: <strong>${fCount}</strong> · ${escapeHtml(t('gender.plural.M'))}: <strong>${mCount}</strong>${xCount ? ` · ${escapeHtml(t('gender.plural.X'))}: <strong>${xCount}</strong>` : ''}`,
      `✦ ${escapeHtml(t('autonomy.plural.referent'))}: <strong>${rCount}</strong> · ★ ${escapeHtml(t('autonomy.plural.autonom'))}: <strong>${aCount}</strong> · ◐ ${escapeHtml(t('autonomy.plural.puntual'))}: <strong>${pCount}</strong> · ✚ ${escapeHtml(t('autonomy.plural.suport'))}: <strong>${sCount}</strong>`,
      `${escapeHtml(t('stats.prevShort'))}: <strong>${prevDefined}/${total}</strong>`
    ];
    el.classStatsBar.innerHTML = chips.map((html) => `<span class="stat-chip">${html}</span>`).join('');
  }

  function getFilteredAndSortedStudents(cls) {
    const q = searchQuery.trim().toLowerCase();
    const loc = currentLocale();
    let list = cls.students.filter((s) => !q || s.name.toLowerCase().includes(q));

    if (sortBy === 'name') {
      list = list.slice().sort((a, b) => a.name.localeCompare(b.name, loc));
    } else if (sortBy === 'autonomy') {
      list = list.slice().sort((a, b) => (AUTONOMY_META[a.autonomy]?.order ?? 99) - (AUTONOMY_META[b.autonomy]?.order ?? 99) || a.name.localeCompare(b.name, loc));
    } else if (sortBy === 'gender') {
      list = list.slice().sort((a, b) => a.gender.localeCompare(b.gender) || a.name.localeCompare(b.name, loc));
    } else if (sortBy === 'prevGroup') {
      list = list.slice().sort((a, b) => (a.prevGroup || 'Z').localeCompare(b.prevGroup || 'Z') || a.name.localeCompare(b.name, loc));
    }
    return list;
  }

  function getRelationCountMaps(cls) {
    const inc = new Map();
    const aff = new Map();
    for (const [a, b] of cls.incompatibilities) {
      inc.set(a, (inc.get(a) || 0) + 1);
      inc.set(b, (inc.get(b) || 0) + 1);
    }
    for (const [a, b] of cls.affinities) {
      aff.set(a, (aff.get(a) || 0) + 1);
      aff.set(b, (aff.get(b) || 0) + 1);
    }
    return { inc, aff };
  }

  function buildSegGroup(options, currentVal, groupLabel, onSelect) {
    const wrap = document.createElement('div');
    wrap.className = 'seg-group';
    wrap.setAttribute('role', 'group');
    wrap.setAttribute('aria-label', groupLabel);
    for (const [val, text, title, tone] of options) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'seg-btn';
      btn.textContent = text;
      btn.title = title;
      if (tone) btn.dataset.tone = tone;
      btn.setAttribute('aria-pressed', String(val === currentVal));
      btn.addEventListener('click', () => onSelect(val));
      wrap.appendChild(btn);
    }
    return wrap;
  }

  function buildSelect(options, currentVal, ariaLabel) {
    const select = document.createElement('select');
    select.className = 'inline-select';
    select.setAttribute('aria-label', ariaLabel);
    for (const [val, label] of options) {
      const opt = document.createElement('option');
      opt.value = val;
      opt.textContent = label;
      if (val === currentVal) opt.selected = true;
      select.appendChild(opt);
    }
    return select;
  }

  function renderStudentsTable(cls) {
    const hasStudents = cls.students.length > 0;
    el.studentsEmpty.hidden = hasStudents;
    el.studentsTableWrapper.hidden = !hasStudents;
    el.btnClearStudents.disabled = !hasStudents;
    el.btnIncompatibilities.disabled = cls.students.length < 2;
    el.btnPrevBlocks.disabled = !hasStudents;
    el.btnMatrix.disabled = cls.students.length < 2;

    if (!hasStudents) {
      el.studentsTbody.innerHTML = '';
      return;
    }

    const list = getFilteredAndSortedStudents(cls);
    const { inc, aff } = getRelationCountMaps(cls);
    const frag = document.createDocumentFragment();

    if (list.length === 0) {
      const tr = document.createElement('tr');
      const td = document.createElement('td');
      td.colSpan = 7;
      td.textContent = t('list.noMatch');
      td.style.textAlign = 'center';
      td.style.padding = '1rem';
      tr.appendChild(td);
      frag.appendChild(tr);
    } else {
      for (const s of list) {
        const tr = document.createElement('tr');
        tr.dataset.studentId = s.id;

        // 1. Nom
        const tdName = document.createElement('td');
        tdName.dataset.label = t('table.colName');
        const nameInput = document.createElement('input');
        nameInput.type = 'text';
        nameInput.className = 'student-name-input';
        nameInput.value = s.name;
        nameInput.setAttribute('aria-label', t('table.ariaName', { name: s.name }));
        nameInput.addEventListener('change', () => {
          const val = nameInput.value.trim();
          if (val) {
            s.name = val;
            saveState();
            renderResults(cls);
          } else {
            nameInput.value = s.name;
          }
        });
        tdName.appendChild(nameInput);

        // 2. Sexe (1 clic)
        const tdGender = document.createElement('td');
        tdGender.dataset.label = t('table.colGender');
        tdGender.appendChild(
          buildSegGroup(
            [
              ['F', t('gender.code.F'), getGenderLabel('F')],
              ['M', t('gender.code.M'), getGenderLabel('M')],
              ['X', t('gender.code.X'), getGenderLabel('X')]
            ],
            s.gender,
            t('table.ariaGender', { name: s.name }),
            (val) => {
              s.gender = val;
              saveState();
              renderClassStats(cls);
              renderStudentsTable(cls);
              renderResults(cls);
            }
          )
        );

        // 3. Autonomia (1 clic)
        const tdAuto = document.createElement('td');
        tdAuto.dataset.label = t('table.colAutonomy');
        tdAuto.appendChild(
          buildSegGroup(
            [
              ['referent', '✦', getAutonomyLabel('referent'), 'referent'],
              ['autonom', '★', getAutonomyLabel('autonom'), 'autonom'],
              ['puntual', '◐', getAutonomyLabel('puntual'), 'puntual'],
              ['suport', '✚', getAutonomyLabel('suport'), 'suport']
            ],
            s.autonomy || '',
            t('table.ariaAutonomy', { name: s.name }),
            (val) => {
              s.autonomy = s.autonomy === val ? '' : val;
              saveState();
              renderClassStats(cls);
              renderStudentsTable(cls);
              renderResults(cls);
            }
          )
        );

        // 4. Trimestre anterior (1 clic)
        const tdPrev = document.createElement('td');
        tdPrev.dataset.label = t('table.colPrev');
        tdPrev.appendChild(
          buildSegGroup(
            [
              ['', '—', t('table.prevNoneTitle')],
              ['A', 'A', t('table.prevATitle'), 'A'],
              ['B', 'B', t('table.prevBTitle'), 'B']
            ],
            s.prevGroup || '',
            t('table.ariaPrev', { name: s.name }),
            (val) => {
              s.prevGroup = val;
              saveState();
              renderClassStats(cls);
              renderStudentsTable(cls);
              renderResults(cls);
            }
          )
        );

        // 5. Etiqueta (independent d'autonomia)
        const tdTag = document.createElement('td');
        tdTag.dataset.label = t('table.colTag');
        const tagSel = buildSelect(
          [
            ['', '—'],
            ['nese', getTagLabel('nese')],
            ['vetlladora', getTagLabel('vetlladora')],
            ['nouvingut', getTagLabel('nouvingut')]
          ],
          s.tag || '',
          t('table.ariaTag', { name: s.name })
        );
        tagSel.dataset.tag = s.tag || '';
        tagSel.addEventListener('change', () => {
          s.tag = tagSel.value;
          tagSel.dataset.tag = s.tag;
          saveState();
          renderResults(cls);
        });
        tdTag.appendChild(tagSel);

        // 6. Fixar grup (1 clic)
        const tdPin = document.createElement('td');
        tdPin.dataset.label = t('table.colPin');
        tdPin.appendChild(
          buildSegGroup(
            [
              ['', t('table.pinFree'), t('table.pinFreeTitle')],
              ['A', 'A', t('table.pinATitle'), 'A'],
              ['B', 'B', t('table.pinBTitle'), 'B']
            ],
            s.pin || '',
            t('table.ariaPin', { name: s.name }),
            (val) => {
              s.pin = val;
              saveState();
              renderStudentsTable(cls);
              renderResults(cls);
            }
          )
        );

        // 7. Relacions / Elimina
        const tdAct = document.createElement('td');
        tdAct.dataset.label = t('table.colActionsShort');
        const actWrap = document.createElement('div');
        actWrap.className = 'row-actions';

        const incCount = inc.get(s.id) || 0;
        const affCount = aff.get(s.id) || 0;
        const relBtn = document.createElement('button');
        relBtn.type = 'button';
        relBtn.className = `incompat-mini-btn${incCount > 0 ? ' has-incompat' : affCount > 0 ? ' has-affinity' : ''}`;
        if (incCount > 0 && affCount > 0) relBtn.textContent = `≠${incCount} 🤝${affCount}`;
        else if (incCount > 0) relBtn.textContent = `≠ ${incCount}`;
        else if (affCount > 0) relBtn.textContent = `🤝 ${affCount}`;
        else relBtn.textContent = t('table.addRelation');
        relBtn.title = t('table.manageRelationsTitle', { name: s.name });
        relBtn.addEventListener('click', () => openIncompatModal(s.id));

        const delBtn = document.createElement('button');
        delBtn.type = 'button';
        delBtn.className = 'btn btn-ghost btn-sm btn-danger-text';
        delBtn.textContent = '✕';
        delBtn.setAttribute('aria-label', t('table.deleteStudentAria', { name: s.name }));
        delBtn.title = t('table.deleteStudentAria', { name: s.name });
        delBtn.addEventListener('click', () => {
          cls.students = cls.students.filter((x) => x.id !== s.id);
          if (selectedSwapId === s.id) selectedSwapId = null;
          pruneInvalidReferences(cls);
          saveState();
          renderAll();
        });

        actWrap.append(relBtn, delBtn);
        tdAct.appendChild(actWrap);

        tr.append(tdName, tdGender, tdAuto, tdPrev, tdTag, tdPin, tdAct);
        frag.appendChild(tr);
      }
    }

    el.studentsTbody.innerHTML = '';
    el.studentsTbody.appendChild(frag);
  }

  function renderGeneratorControls(cls) {
    el.publicViewToggle.checked = Boolean(cls.publicView);
    document.querySelector('.panel-generator').classList.toggle('is-public-view', Boolean(cls.publicView));

    el.presetSelect.value = cls.preset || 'balanced';
    el.groupAName.value = cls.groupAName || getDefaultGroupA();
    el.groupBName.value = cls.groupBName || getDefaultGroupB();

    el.wGender.value = cls.weights.gender;
    el.wAutonomy.value = cls.weights.autonomy;
    el.wHistory.value = cls.weights.history;
    el.wGenderVal.textContent = cls.weights.gender;
    el.wAutonomyVal.textContent = cls.weights.autonomy;
    el.wHistoryVal.textContent = cls.weights.history;
    el.useFullHistory.checked = cls.weights.useFullHistory !== false;
    el.togetherVetlladora.checked = Boolean(cls.weights.togetherVetlladora);

    el.btnGenerate.disabled = cls.students.length < 2;
    const stack = undoByClass.get(cls.id) || [];
    el.btnUndo.disabled = stack.length === 0;
  }

  function renderResults(cls) {
    const hasResult = Boolean(cls.lastResult && cls.students.length >= 2);
    el.groupsEmpty.hidden = hasResult;
    el.groupsBoard.hidden = !hasResult;
    el.swapHint.hidden = !hasResult;
    el.btnAlternative.disabled = !hasResult;
    el.btnSaveTerm.disabled = !hasResult;
    el.btnSheetsExport.disabled = !hasResult;
    el.btnCopyGroups.disabled = !hasResult;
    el.btnExportCsv.disabled = !hasResult;
    el.btnPrint.disabled = !hasResult;

    const stack = undoByClass.get(cls.id) || [];
    el.btnUndo.disabled = stack.length === 0;

    const gAName = cls.groupAName || getDefaultGroupA();
    const gBName = cls.groupBName || getDefaultGroupB();
    const loc = currentLocale();
    el.groupAHeading.textContent = gAName;
    el.groupBHeading.textContent = gBName;
    el.printTitle.textContent = `${cls.name} · ${gAName} / ${gBName}`;
    el.printSubtitle.textContent = t('generator.printGeneratedOn', { date: new Date().toLocaleDateString(loc) });

    if (!selectedSwapId || !hasResult) {
      el.swapPreviewBanner.hidden = true;
      el.swapPreviewBanner.textContent = '';
    }

    if (!hasResult) {
      renderIdleDiagnostics(cls);
      el.groupAList.innerHTML = '';
      el.groupBList.innerHTML = '';
      return;
    }

    const studentMap = new Map(cls.students.map((s) => [s.id, s]));
    const assign = new Int8Array(cls.students.length);
    const setB = new Set(cls.lastResult.groupBIds);
    cls.students.forEach((s, idx) => {
      assign[idx] = setB.has(s.id) ? 1 : 0;
    });

    const evalRes = evaluatePartition(
      cls.students,
      cls.incompatibilities,
      cls.history,
      assign,
      cls.weights,
      cls.affinities
    );

    renderResultDiagnostics(cls, evalRes);
    renderGroupMetrics(el.groupACount, el.groupAMetrics, evalRes.stats.A, evalRes.hasPrevData, cls.publicView);
    renderGroupMetrics(el.groupBCount, el.groupBMetrics, evalRes.stats.B, evalRes.hasPrevData, cls.publicView);

    const sortByName = (ids) =>
      ids
        .map((id) => studentMap.get(id))
        .filter(Boolean)
        .sort((a, b) => a.name.localeCompare(b.name, loc));

    renderGroupList(el.groupAList, sortByName(cls.lastResult.groupAIds), 'A', evalRes, cls, assign);
    renderGroupList(el.groupBList, sortByName(cls.lastResult.groupBIds), 'B', evalRes, cls, assign);
  }

  function renderIdleDiagnostics(cls) {
    const cycles = detectOddCycles(cls.students, cls.incompatibilities);
    if (cycles.length > 0 && !cls.publicView) {
      const nameMap = new Map(cls.students.map((s) => [s.id, s.name]));
      const names = cycles[0].map((id) => nameMap.get(id) || id).join(' ≠ ');
      el.diagnosticBanner.className = 'diagnostic-banner status-warn';
      el.diagnosticBanner.innerHTML = t('diag.idleOddCycleHtml', { names: escapeHtml(names) });
    } else {
      el.diagnosticBanner.className = 'diagnostic-banner';
      el.diagnosticBanner.innerHTML = '';
    }
  }

  function renderResultDiagnostics(cls, evalRes) {
    if (cls.publicView) {
      el.diagnosticBanner.className = 'diagnostic-banner';
      el.diagnosticBanner.innerHTML = '';
      return;
    }

    const { stats, conflicts, brokenAffinities, hasPrevData, avgFreshPercent, oddCycles } = evalRes;
    const nameMap = new Map(cls.students.map((s) => [s.id, s.name]));

    let statusClass = 'status-ok';
    let headline = t('diag.okHeadline');
    const details = [];

    if (conflicts.length > 0 || brokenAffinities.length > 0) {
      statusClass = conflicts.length > 0 ? 'status-error' : 'status-warn';
      const parts = [];
      if (conflicts.length > 0) {
        const pairNames = conflicts.map(([a, b]) => `${nameMap.get(a) || '?'} ≠ ${nameMap.get(b) || '?'}`).join('; ');
        parts.push(t(conflicts.length === 1 ? 'diag.conflictItemOne' : 'diag.conflictItemMany', { n: conflicts.length, pairs: pairNames }));
      }
      if (brokenAffinities.length > 0) {
        const affNames = brokenAffinities.map(([a, b]) => `${nameMap.get(a) || '?'} 🤝 ${nameMap.get(b) || '?'}`).join('; ');
        parts.push(t(brokenAffinities.length === 1 ? 'diag.brokenAffOne' : 'diag.brokenAffMany', { n: brokenAffinities.length, pairs: affNames }));
      }
      headline = t('diag.attentionPrefix', { parts: parts.join(' · ') });
      if (oddCycles.length > 0) {
        const cycleNames = oddCycles[0].map((id) => nameMap.get(id) || id).join(' ≠ ');
        details.push(t('diag.oddCycleDetail', { names: cycleNames }));
      }
    } else {
      const genderDiff = Math.max(Math.abs(stats.A.F - stats.B.F), Math.abs(stats.A.M - stats.B.M));
      const autoDiff = Math.max(
        ...AUTONOMY_KEYS.map((k) => Math.abs(stats.A[k] - stats.B[k]))
      );
      if (genderDiff > 1 || autoDiff > 1) {
        statusClass = 'status-warn';
        headline = t('diag.warnRestrictionsHeadline');
      }
    }

    const pills = [
      t('diag.pillIncompat', { value: conflicts.length === 0 ? t('diag.pillZeroConflicts') : t('diag.pillConflicts', { n: conflicts.length }) }),
      t('diag.pillGender', {
        aF: stats.A.F,
        aM: stats.A.M,
        bF: stats.B.F,
        bM: stats.B.M,
        cF: t('gender.code.F'),
        cM: t('gender.code.M')
      }),
      t('diag.pillAutonomy', {
        aR: stats.A.referent,
        aA: stats.A.autonom,
        aP: stats.A.puntual,
        aS: stats.A.suport,
        bR: stats.B.referent,
        bA: stats.B.autonom,
        bP: stats.B.puntual,
        bS: stats.B.suport
      })
    ];
    if (cls.affinities.length > 0) {
      pills.push(t('diag.pillTogether', { value: brokenAffinities.length === 0 ? t('diag.pillAllRespected') : t('diag.pillSeparated', { n: brokenAffinities.length }) }));
    }
    if (hasPrevData && avgFreshPercent !== null) {
      pills.push(t('diag.pillRenewal', { pct: avgFreshPercent }));
    }

    el.diagnosticBanner.className = `diagnostic-banner ${statusClass}`;
    el.diagnosticBanner.innerHTML = `
      <div><strong>${escapeHtml(headline)}</strong></div>
      ${details.map((d) => `<div>${escapeHtml(d)}</div>`).join('')}
      <div class="diag-summary-pills">${pills.map((p) => `<span class="diag-pill">${escapeHtml(p)}</span>`).join('')}</div>
    `;
  }

  function renderGroupMetrics(countEl, metricsEl, gStats, hasPrevData, isPublicView) {
    countEl.textContent = t(gStats.total === 1 ? 'metrics.studentOne' : 'metrics.studentMany', { n: gStats.total });
    if (isPublicView) {
      metricsEl.innerHTML = '';
      return;
    }
    const tags = [
      `${t('gender.plural.F')}: ${gStats.F} · ${t('gender.plural.M')}: ${gStats.M}${gStats.X ? ` · ${t('gender.plural.X')}: ${gStats.X}` : ''}`,
      `✦ ${gStats.referent} · ★ ${gStats.autonom} · ◐ ${gStats.puntual} · ✚ ${gStats.suport}`
    ];
    if (hasPrevData) {
      tags.push(t('metrics.prevMix', { a: gStats.fromPrevA, b: gStats.fromPrevB }));
    }
    metricsEl.innerHTML = tags.map((tStr) => `<span class="metric-tag">${escapeHtml(tStr)}</span>`).join('');
  }

  function showSwapImpactPreview(cls, id1, id2, currentEval) {
    if (!id1 || !id2 || id1 === id2 || !cls.lastResult) return;
    const inA = new Set(cls.lastResult.groupAIds);
    const g1 = inA.has(id1) ? 'A' : 'B';
    const g2 = inA.has(id2) ? 'A' : 'B';
    if (g1 === g2) return;

    const studentMap = new Map(cls.students.map((s) => [s.id, s]));
    const s1 = studentMap.get(id1);
    const s2 = studentMap.get(id2);
    if (!s1 || !s2) return;

    const newSetB = new Set(cls.lastResult.groupBIds);
    if (g1 === 'A') {
      newSetB.delete(id2);
      newSetB.add(id1);
    } else {
      newSetB.delete(id1);
      newSetB.add(id2);
    }
    const newAssign = new Int8Array(cls.students.length);
    cls.students.forEach((s, idx) => {
      newAssign[idx] = newSetB.has(s.id) ? 1 : 0;
    });

    const nextEval = evaluatePartition(
      cls.students,
      cls.incompatibilities,
      cls.history,
      newAssign,
      cls.weights,
      cls.affinities
    );

    const deltaConf = nextEval.conflicts.length - currentEval.conflicts.length;
    const deltaAff = nextEval.brokenAffinities.length - currentEval.brokenAffinities.length;
    const deltaRep = nextEval.totalRepeatedImmediatePairs - currentEval.totalRepeatedImmediatePairs;
    const nextGenderDiff = Math.max(Math.abs(nextEval.stats.A.F - nextEval.stats.B.F), Math.abs(nextEval.stats.A.M - nextEval.stats.B.M));
    const nextAutoDiff = Math.max(
      ...AUTONOMY_KEYS.map((k) => Math.abs(nextEval.stats.A[k] - nextEval.stats.B[k]))
    );

    const parts = [
      t('swap.conflicts', { n: nextEval.conflicts.length, delta: deltaConf >= 0 ? `+${deltaConf}` : deltaConf }),
      t('swap.genderDiff', { n: nextGenderDiff }),
      t('swap.autoDiff', { n: nextAutoDiff })
    ];
    if (cls.affinities.length > 0) {
      parts.push(t('swap.brokenAff', { n: nextEval.brokenAffinities.length, delta: deltaAff >= 0 ? `+${deltaAff}` : deltaAff }));
    }
    if (currentEval.hasPrevData) {
      parts.push(t('swap.repeatedPairs', { delta: deltaRep === 0 ? t('swap.same') : deltaRep > 0 ? `+${deltaRep}` : deltaRep }));
    }

    el.swapPreviewBanner.innerHTML = `<strong>${escapeHtml(t('swap.previewTitle', { name1: s1.name, name2: s2.name }))}</strong> ${escapeHtml(parts.join(' · '))}`;
    el.swapPreviewBanner.hidden = false;
  }

  function renderGroupList(ulEl, studentsInGroup, groupKey, evalRes, cls) {
    ulEl.innerHTML = '';
    const frag = document.createDocumentFragment();
    const otherGroup = groupKey === 'A' ? 'B' : 'A';
    const otherGroupName = groupKey === 'A' ? (cls.groupBName || t('defaults.groupBShort')) : (cls.groupAName || t('defaults.groupAShort'));

    const affSet = new Set();
    for (const [a, b] of cls.affinities) {
      affSet.add(a);
      affSet.add(b);
    }

    for (const s of studentsInGroup) {
      const li = document.createElement('li');
      const isConflict = !cls.publicView && evalRes.conflictStudentIds.has(s.id);
      const isSelected = selectedSwapId === s.id;
      li.className = `group-student-item${isConflict ? ' has-conflict' : ''}${isSelected ? ' is-selected-swap' : ''}`;
      li.draggable = true;
      li.dataset.studentId = s.id;
      li.dataset.group = groupKey;

      li.addEventListener('dragstart', (e) => {
        e.dataTransfer.setData('text/plain', s.id);
        e.dataTransfer.effectAllowed = 'move';
      });

      const main = document.createElement('div');
      main.className = 'student-card-main';

      const nameRow = document.createElement('div');
      nameRow.className = 'student-card-name';
      nameRow.textContent = s.name;

      const badges = document.createElement('div');
      badges.className = 'student-card-badges sensitive-only';

      const gBadge = document.createElement('span');
      gBadge.className = 'badge badge-gender';
      gBadge.textContent = getGenderLabel(s.gender, true);
      badges.appendChild(gBadge);

      if (s.autonomy && AUTONOMY_META[s.autonomy]) {
        const aMeta = AUTONOMY_META[s.autonomy];
        const aBadge = document.createElement('span');
        aBadge.className = `badge badge-${s.autonomy}`;
        aBadge.textContent = `${aMeta.icon} ${getAutonomyLabel(s.autonomy, true)}`;
        badges.appendChild(aBadge);
      }

      if (s.tag && TAG_META[s.tag]) {
        const tBadge = document.createElement('span');
        tBadge.className = 'badge badge-tag';
        tBadge.textContent = getTagLabel(s.tag, true);
        badges.appendChild(tBadge);
      }

      if (s.prevGroup) {
        const pBadge = document.createElement('span');
        pBadge.className = 'badge badge-prev';
        pBadge.textContent = t('card.prevPrefix', { group: s.prevGroup });
        badges.appendChild(pBadge);
      }

      const repInfo = evalRes.repeatCountsById[s.id];
      if (repInfo) {
        const rBadge = document.createElement('span');
        rBadge.className = 'badge badge-repeat';
        rBadge.textContent = t('card.repeats', { rep: repInfo.repeated, total: Math.max(0, studentsInGroup.length - 1) });
        badges.appendChild(rBadge);
      }

      if (affSet.has(s.id)) {
        const isBroken = evalRes.brokenAffinityStudentIds.has(s.id);
        const afBadge = document.createElement('span');
        afBadge.className = isBroken ? 'badge badge-conflict' : 'badge badge-affinity';
        afBadge.textContent = isBroken ? t('card.separated') : t('card.together');
        badges.appendChild(afBadge);
      }

      if (isConflict) {
        const cBadge = document.createElement('span');
        cBadge.className = 'badge badge-conflict';
        cBadge.textContent = t('card.incompatible');
        badges.appendChild(cBadge);
      }

      main.append(nameRow, badges);

      const actions = document.createElement('div');
      actions.className = 'student-card-actions';

      const pinBtn = document.createElement('button');
      pinBtn.type = 'button';
      pinBtn.className = `icon-btn${s.pin === groupKey ? ' is-active' : ''}`;
      pinBtn.textContent = s.pin === groupKey ? t('card.pinned') : t('card.pin');
      pinBtn.title = s.pin === groupKey ? t('card.unpinTitle', { name: s.name }) : t('card.pinTitle', { name: s.name, group: groupKey });
      pinBtn.addEventListener('click', () => {
        s.pin = s.pin === groupKey ? '' : groupKey;
        saveState();
        renderStudentsTable(cls);
        renderResults(cls);
      });

      const swapBtn = document.createElement('button');
      swapBtn.type = 'button';
      swapBtn.className = `icon-btn${isSelected ? ' is-active' : ''}`;
      swapBtn.textContent = isSelected ? t('card.selected') : t('card.swap');
      swapBtn.addEventListener('mouseenter', () => {
        if (selectedSwapId && selectedSwapId !== s.id) showSwapImpactPreview(cls, selectedSwapId, s.id, evalRes);
      });
      swapBtn.addEventListener('focus', () => {
        if (selectedSwapId && selectedSwapId !== s.id) showSwapImpactPreview(cls, selectedSwapId, s.id, evalRes);
      });
      swapBtn.addEventListener('click', () => handleSwapClick(cls, s.id, groupKey));

      const moveBtn = document.createElement('button');
      moveBtn.type = 'button';
      moveBtn.className = 'icon-btn';
      moveBtn.textContent = groupKey === 'A' ? '→ B' : '← A';
      moveBtn.setAttribute('aria-label', t('card.moveAria', { name: s.name, group: otherGroupName }));
      moveBtn.addEventListener('click', () => moveStudentToGroup(cls, s.id, otherGroup));

      actions.append(pinBtn, swapBtn, moveBtn);
      li.append(main, actions);
      frag.appendChild(li);
    }

    ulEl.appendChild(frag);
  }

  function handleSwapClick(cls, studentId, groupKey) {
    if (!selectedSwapId) {
      selectedSwapId = studentId;
      renderResults(cls);
      el.swapPreviewBanner.textContent = t('swap.selectOther');
      el.swapPreviewBanner.hidden = false;
      return;
    }
    if (selectedSwapId === studentId) {
      selectedSwapId = null;
      renderResults(cls);
      return;
    }
    const inA = new Set(cls.lastResult.groupAIds);
    const firstGroup = inA.has(selectedSwapId) ? 'A' : 'B';

    if (firstGroup === groupKey) {
      selectedSwapId = studentId;
      renderResults(cls);
      return;
    }

    pushUndo(cls);
    const idA = firstGroup === 'A' ? selectedSwapId : studentId;
    const idB = firstGroup === 'A' ? studentId : selectedSwapId;
    cls.lastResult.groupAIds = cls.lastResult.groupAIds.filter((id) => id !== idA).concat(idB);
    cls.lastResult.groupBIds = cls.lastResult.groupBIds.filter((id) => id !== idB).concat(idA);
    selectedSwapId = null;
    saveState();
    renderResults(cls);
    showToast(t('toast.swapped'));
  }

  function moveStudentToGroup(cls, studentId, targetGroup) {
    if (!cls.lastResult) return;
    pushUndo(cls);
    cls.lastResult.groupAIds = cls.lastResult.groupAIds.filter((id) => id !== studentId);
    cls.lastResult.groupBIds = cls.lastResult.groupBIds.filter((id) => id !== studentId);
    if (targetGroup === 'A') cls.lastResult.groupAIds.push(studentId);
    else cls.lastResult.groupBIds.push(studentId);
    selectedSwapId = null;
    saveState();
    renderResults(cls);
  }

  function setupDropZones() {
    document.querySelectorAll('.group-card').forEach((card) => {
      card.addEventListener('dragover', (e) => {
        e.preventDefault();
        card.classList.add('drag-over');
      });
      card.addEventListener('dragleave', () => {
        card.classList.remove('drag-over');
      });
      card.addEventListener('drop', (e) => {
        e.preventDefault();
        card.classList.remove('drag-over');
        const studentId = e.dataTransfer.getData('text/plain');
        const targetGroup = card.dataset.group;
        const cls = getActiveClass();
        if (studentId && targetGroup && cls.lastResult) {
          moveStudentToGroup(cls, studentId, targetGroup);
        }
      });
    });
  }

  function renderAll() {
    const cls = getActiveClass();
    pruneInvalidReferences(cls);
    renderClassSelector();
    renderClassStats(cls);
    renderStudentsTable(cls);
    renderGeneratorControls(cls);
    renderResults(cls);
  }

  /* =========================================================================
     DIÀLEGS: RELACIONS, HISTORIAL, MATRIU DEL CURS, GOOGLE SHEETS
     ========================================================================= */

  function openIncompatModal(preselectStudentId = null) {
    const cls = getActiveClass();
    if (cls.students.length < 2) {
      showToast(t('toast.needTwoForRelations'));
      return;
    }

    const sorted = cls.students.slice().sort((a, b) => a.name.localeCompare(b.name, currentLocale()));
    el.incompatA.innerHTML = '';
    el.incompatB.innerHTML = '';

    for (const s of sorted) {
      el.incompatA.appendChild(new Option(s.name, s.id));
      el.incompatB.appendChild(new Option(s.name, s.id));
    }

    if (preselectStudentId && sorted.some((s) => s.id === preselectStudentId)) {
      el.incompatA.value = preselectStudentId;
      const other = sorted.find((s) => s.id !== preselectStudentId);
      if (other) el.incompatB.value = other.id;
    } else if (sorted.length >= 2) {
      el.incompatB.value = sorted[1].id;
    }

    renderIncompatList(cls);
    el.dialogIncompat.showModal();
  }

  function renderIncompatList(cls) {
    const nameMap = new Map(cls.students.map((s) => [s.id, s.name]));
    const cycles = detectOddCycles(cls.students, cls.incompatibilities);

    if (cycles.length > 0) {
      const names = cycles[0].map((id) => nameMap.get(id) || id).join(' ≠ ');
      el.incompatWarning.textContent = t('relations.oddCycleWarning', { names });
      el.incompatWarning.hidden = false;
    } else {
      el.incompatWarning.hidden = true;
    }

    if (cls.incompatibilities.length === 0 && cls.affinities.length === 0) {
      el.incompatListWrap.innerHTML = `<p class="dialog-help">${escapeHtml(t('relations.empty'))}</p>`;
      return;
    }

    el.incompatListWrap.innerHTML = '';
    const appendItem = (idA, idB, type) => {
      const row = document.createElement('div');
      row.className = 'incompat-pair-item';
      const label = document.createElement('span');
      const symbol = type === 'incompat' ? t('relations.symbolIncompat') : t('relations.symbolAffinity');
      label.innerHTML = `<strong>${escapeHtml(nameMap.get(idA) || '?')}</strong> ${escapeHtml(symbol)} <strong>${escapeHtml(nameMap.get(idB) || '?')}</strong>`;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn btn-ghost btn-sm btn-danger-text';
      btn.textContent = t('common.delete');
      btn.addEventListener('click', () => {
        const targetKey = normalizePairString(idA, idB);
        if (type === 'incompat') {
          cls.incompatibilities = cls.incompatibilities.filter(([x, y]) => normalizePairString(x, y) !== targetKey);
        } else {
          cls.affinities = cls.affinities.filter(([x, y]) => normalizePairString(x, y) !== targetKey);
        }
        saveState();
        renderIncompatList(cls);
        renderAll();
      });
      row.append(label, btn);
      el.incompatListWrap.appendChild(row);
    };

    for (const [a, b] of cls.incompatibilities) appendItem(a, b, 'incompat');
    for (const [a, b] of cls.affinities) appendItem(a, b, 'affinity');
  }

  function openHistoryModal() {
    renderHistoryModal(getActiveClass());
    el.dialogHistory.showModal();
  }

  function renderHistoryModal(cls) {
    if (cls.history.length === 0) {
      el.historyList.innerHTML = `<p class="dialog-help">${t('history.emptyHtml')}</p>`;
      return;
    }

    const nameMap = new Map(cls.students.map((s) => [s.id, s.name]));
    const loc = currentLocale();
    el.historyList.innerHTML = '';

    for (let i = cls.history.length - 1; i >= 0; i--) {
      const term = cls.history[i];
      const card = document.createElement('article');
      card.className = 'history-card';

      const top = document.createElement('div');
      top.className = 'history-card-top';
      const title = document.createElement('div');
      title.innerHTML = `<strong>${escapeHtml(term.label)}</strong> <small>(${new Date(term.createdAt).toLocaleDateString(loc)})</small>`;

      const btns = document.createElement('div');
      btns.className = 'row-actions';

      const applyPrevBtn = document.createElement('button');
      applyPrevBtn.type = 'button';
      applyPrevBtn.className = 'btn btn-secondary btn-sm';
      applyPrevBtn.textContent = t('history.useAsPrev');
      applyPrevBtn.addEventListener('click', () => {
        const setA = new Set(term.groupAIds || []);
        const setB = new Set(term.groupBIds || []);
        cls.students.forEach((s) => {
          s.prevGroup = setA.has(s.id) ? 'A' : setB.has(s.id) ? 'B' : '';
        });
        saveState();
        renderAll();
        showToast(t('toast.historyAppliedPrev', { label: term.label }));
      });

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn btn-ghost btn-sm btn-danger-text';
      delBtn.textContent = t('common.delete');
      delBtn.addEventListener('click', () => {
        cls.history = cls.history.filter((h) => h.id !== term.id);
        saveState();
        renderHistoryModal(cls);
        renderAll();
      });

      btns.append(applyPrevBtn, delBtn);
      top.append(title, btns);

      const cols = document.createElement('div');
      cols.className = 'history-card-cols';
      const dropped = t('history.droppedOut');
      const namesA = (term.groupAIds || []).map((id) => nameMap.get(id) || dropped).join(', ');
      const namesB = (term.groupBIds || []).map((id) => nameMap.get(id) || dropped).join(', ');
      cols.innerHTML = `
        <div><strong>${escapeHtml(term.groupAName || t('defaults.groupAShort'))} (${(term.groupAIds || []).length}):</strong> ${escapeHtml(namesA)}</div>
        <div><strong>${escapeHtml(term.groupBName || t('defaults.groupBShort'))} (${(term.groupBIds || []).length}):</strong> ${escapeHtml(namesB)}</div>
      `;

      card.append(top, cols);
      el.historyList.appendChild(card);
    }
  }

  function openMatrixModal() {
    const cls = getActiveClass();
    const sorted = cls.students.slice().sort((a, b) => a.name.localeCompare(b.name, currentLocale()));
    const { counts, termCount } = buildCoOccurrenceMatrixDetailed(sorted, cls.history);

    if (termCount === 0) {
      el.matrixContainer.innerHTML = `<p class="dialog-help" style="padding:1rem;">${escapeHtml(t('matrix.empty'))}</p>`;
      el.dialogMatrix.showModal();
      return;
    }

    const table = document.createElement('table');
    table.className = 'matrix-table';
    const thead = document.createElement('thead');
    const headRow = document.createElement('tr');
    headRow.appendChild(document.createElement('th'));

    const shortName = (n) => {
      const parts = n.trim().split(/\s+/);
      return parts.length > 1 ? `${parts[0]} ${parts[1][0]}.` : parts[0];
    };

    for (const s of sorted) {
      const th = document.createElement('th');
      th.textContent = shortName(s.name);
      th.title = s.name;
      headRow.appendChild(th);
    }
    thead.appendChild(headRow);
    table.appendChild(thead);

    const tbody = document.createElement('tbody');
    for (let i = 0; i < sorted.length; i++) {
      const tr = document.createElement('tr');
      const rowHead = document.createElement('th');
      rowHead.className = 'row-head';
      rowHead.textContent = shortName(sorted[i].name);
      rowHead.title = sorted[i].name;
      tr.appendChild(rowHead);

      for (let j = 0; j < sorted.length; j++) {
        const td = document.createElement('td');
        if (i === j) {
          td.className = 'self-cell';
          td.textContent = '·';
        } else {
          const val = counts[i][j];
          td.textContent = String(val);
          td.className = val === 0 ? 'mat-0' : val === 1 ? 'mat-1' : 'mat-2';
          td.title = t('matrix.cellTitle', { name1: sorted[i].name, name2: sorted[j].name, val });
        }
        tr.appendChild(td);
      }
      tbody.appendChild(tr);
    }
    table.appendChild(tbody);

    el.matrixContainer.innerHTML = '';
    el.matrixContainer.appendChild(table);
    el.dialogMatrix.showModal();
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  /* =========================================================================
     GENERACIÓ, EXPORTACIÓ I ESDEVENIMENTS
     ========================================================================= */

  function runGeneration(extraSeedOffset = 0) {
    const cls = getActiveClass();
    if (cls.students.length < 2) {
      showToast(t('toast.needTwoForGroups'));
      return;
    }

    pushUndo(cls);
    const seed = Math.floor(Date.now() % 100000000) + extraSeedOffset * 7919;
    const result = solveHalfGroups(cls.students, cls.incompatibilities, cls.history, {
      weights: cls.weights,
      affinities: cls.affinities,
      seed
    });

    if (result) {
      selectedSwapId = null;
      cls.lastResult = {
        groupAIds: result.groupAIds,
        groupBIds: result.groupBIds,
        seed: result.seed
      };
      saveState();
      renderResults(cls);
      if (window.innerWidth <= 1180) {
        setMobileView('groups');
      }
    }
  }

  function exportCsv(cls) {
    if (!cls.lastResult) return;
    const studentMap = new Map(cls.students.map((s) => [s.id, s]));
    const loc = currentLocale();
    const gA = cls.groupAName || getDefaultGroupA();
    const gB = cls.groupBName || getDefaultGroupB();

    const rows = cls.publicView
      ? [[t('sheets.colHalfGroup'), t('sheets.colName')]]
      : [[t('sheets.colHalfGroup'), t('sheets.colName'), t('sheets.colGender'), t('sheets.colAutonomy'), t('sheets.colPrev'), t('sheets.colTag')]];

    const pushGroup = (label, ids) => {
      const sorted = ids.map((id) => studentMap.get(id)).filter(Boolean).sort((a, b) => a.name.localeCompare(b.name, loc));
      for (const s of sorted) {
        if (cls.publicView) {
          rows.push([label, s.name]);
        } else {
          rows.push([
            label,
            s.name,
            getGenderLabel(s.gender),
            getAutonomyLabel(s.autonomy),
            s.prevGroup ? t('sheets.prevGroupPrefix', { group: s.prevGroup }) : t('tag.none'),
            getTagLabel(s.tag || '')
          ]);
        }
      }
    };

    pushGroup(gA, cls.lastResult.groupAIds);
    pushGroup(gB, cls.lastResult.groupBIds);

    const csvContent = '\uFEFF' + rows.map((r) => r.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(';')).join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    triggerDownload(blob, `${slugify(cls.name)}_mitjos_grups.csv`);
    showToast(t('toast.csvExported'));
  }

  function copyGroupsToClipboard(cls) {
    if (!cls.lastResult) return;
    const studentMap = new Map(cls.students.map((s) => [s.id, s]));
    const loc = currentLocale();
    const formatList = (ids) =>
      ids
        .map((id) => studentMap.get(id))
        .filter(Boolean)
        .sort((a, b) => a.name.localeCompare(b.name, loc))
        .map((s, idx) => `${idx + 1}. ${s.name}`)
        .join('\n');

    const gA = cls.groupAName || getDefaultGroupA();
    const gB = cls.groupBName || getDefaultGroupB();
    const text = `${cls.name}\n\n${gA} (${cls.lastResult.groupAIds.length}):\n${formatList(cls.lastResult.groupAIds)}\n\n${gB} (${cls.lastResult.groupBIds.length}):\n${formatList(cls.lastResult.groupBIds)}`;
    copyText(text, t('toast.copiedList'));
  }

  function copyText(text, okMsg) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(
        () => showToast(okMsg),
        () => showToast(t('toast.copyFailed'))
      );
    } else {
      showToast(t('toast.copyUnsupported'));
    }
  }

  function triggerDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function slugify(str) {
    return (str || t('defaults.classSlugFallback')).toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
  }

  function applyStaticTranslations() {
    document.documentElement.lang = I18N ? I18N.getLang() : 'ca';
    document.title = t('meta.title');
    const descMeta = document.querySelector('meta[name="description"]');
    if (descMeta) descMeta.setAttribute('content', t('meta.description'));

    document.querySelectorAll('[data-i18n]').forEach((node) => {
      node.textContent = t(node.dataset.i18n);
    });
    document.querySelectorAll('[data-i18n-html]').forEach((node) => {
      node.innerHTML = t(node.dataset.i18nHtml);
    });
    document.querySelectorAll('[data-i18n-placeholder]').forEach((node) => {
      node.setAttribute('placeholder', t(node.dataset.i18nPlaceholder));
    });
    document.querySelectorAll('[data-i18n-title]').forEach((node) => {
      node.setAttribute('title', t(node.dataset.i18nTitle));
    });
    document.querySelectorAll('[data-i18n-aria-label]').forEach((node) => {
      node.setAttribute('aria-label', t(node.dataset.i18nAriaLabel));
    });
    document.querySelectorAll('[data-i18n-alt]').forEach((node) => {
      node.setAttribute('alt', t(node.dataset.i18nAlt));
    });
  }

  function applyLanguage(lang, persist = true) {
    const resolved = I18N ? I18N.setLang(lang) : 'ca';
    if (persist) {
      try {
        localStorage.setItem(LANG_KEY, resolved);
      } catch (_) {}
    }
    if (el.langSelect) {
      el.langSelect.value = resolved;
    }

    // Actualitza noms per defecte de grups/classe buida sense sobreescriure noms personalitzats
    if (I18N) {
      const nextGroupA = getDefaultGroupA(resolved);
      const nextGroupB = getDefaultGroupB(resolved);
      const nextFirstClass = t('defaults.firstClass', {}, resolved);
      let mutated = false;
      for (const cls of state.classes) {
        if (!cls.groupAName || I18N.DEFAULT_GROUP_A_NAMES.has(cls.groupAName)) {
          if (cls.groupAName !== nextGroupA) {
            cls.groupAName = nextGroupA;
            mutated = true;
          }
        }
        if (!cls.groupBName || I18N.DEFAULT_GROUP_B_NAMES.has(cls.groupBName)) {
          if (cls.groupBName !== nextGroupB) {
            cls.groupBName = nextGroupB;
            mutated = true;
          }
        }
        if (
          cls.students.length === 0 &&
          cls.history.length === 0 &&
          I18N.DEFAULT_FIRST_CLASS_NAMES.has(cls.name) &&
          cls.name !== nextFirstClass
        ) {
          cls.name = nextFirstClass;
          mutated = true;
        }
      }
      if (mutated && persist) saveState();
    }

    applyStaticTranslations();
    renderAll();

    if (el.dialogSheets && el.dialogSheets.open) {
      const mode = document.querySelector('input[name="sheets-format"]:checked')?.value || 'columns';
      el.sheetsPreviewTextarea.value = formatGroupsForSheets(getActiveClass(), mode);
    }
  }

  function bindEvents() {
    el.tabStudents.addEventListener('click', () => setMobileView('students'));
    el.tabGroups.addEventListener('click', () => setMobileView('groups'));

    el.classSelect.addEventListener('change', () => {
      state.activeClassId = el.classSelect.value;
      selectedSwapId = null;
      saveState();
      renderAll();
    });

    el.btnNewClass.addEventListener('click', () => {
      classDialogMode = 'new';
      el.classDialogTitle.textContent = t('classDialog.newTitle');
      el.classNameInput.value = '';
      el.dialogClass.showModal();
    });

    el.btnRenameClass.addEventListener('click', () => {
      classDialogMode = 'rename';
      el.classDialogTitle.textContent = t('classDialog.renameTitle');
      el.classNameInput.value = getActiveClass().name;
      el.dialogClass.showModal();
    });

    el.classDialogForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const name = el.classNameInput.value.trim();
      if (!name) return;
      if (classDialogMode === 'new') {
        const cls = createEmptyClass(name);
        state.classes.push(cls);
        state.activeClassId = cls.id;
        showToast(t('toast.classCreated', { name }));
      } else {
        getActiveClass().name = name;
        showToast(t('toast.classRenamed', { name }));
      }
      selectedSwapId = null;
      saveState();
      el.dialogClass.close();
      renderAll();
    });

    el.btnDeleteClass.addEventListener('click', async () => {
      if (state.classes.length <= 1) return;
      const cls = getActiveClass();
      const ok = await askConfirm(
        t('confirm.deleteClassTitle'),
        t('confirm.deleteClassMsg', { name: cls.name }),
        t('confirm.deleteClassBtn')
      );
      if (!ok) return;
      state.classes = state.classes.filter((c) => c.id !== cls.id);
      state.activeClassId = state.classes[0].id;
      selectedSwapId = null;
      saveState();
      renderAll();
      showToast(t('toast.classDeleted', { name: cls.name }));
    });

    const loadDemoAction = () => {
      const demo = createDemoClass();
      state.classes.push(demo);
      state.activeClassId = demo.id;
      selectedSwapId = null;
      saveState();
      renderAll();
      runGeneration(1);
      showToast(t('toast.demoLoaded', { name: demo.name }));
    };

    el.btnLoadDemo.addEventListener('click', loadDemoAction);
    el.btnEmptyDemo.addEventListener('click', loadDemoAction);

    el.addForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const name = el.newName.value.trim();
      if (!name) {
        el.addError.textContent = t('toast.enterStudentName');
        el.addError.hidden = false;
        el.newName.focus();
        return;
      }
      el.addError.hidden = true;
      const cls = getActiveClass();
      cls.students.push({
        id: uid('stu'),
        name,
        gender: el.newGender.value,
        autonomy: el.newAutonomy.value,
        prevGroup: el.newPrev.value,
        tag: el.newTag.value,
        pin: ''
      });
      el.newName.value = '';
      el.newName.focus();
      saveState();
      renderAll();
    });

    const openPaste = () => {
      el.pasteTextarea.value = '';
      el.pasteReplace.checked = false;
      el.dialogPaste.showModal();
    };
    el.btnPasteImport.addEventListener('click', openPaste);
    el.btnEmptyPaste.addEventListener('click', openPaste);

    el.btnConfirmPaste.addEventListener('click', () => {
      const lines = el.pasteTextarea.value.split(/\r?\n/);
      const imported = lines.map(parsePastedLine).filter(Boolean);
      if (imported.length === 0) {
        showToast(t('toast.noValidNames'));
        return;
      }
      const cls = getActiveClass();
      if (el.pasteReplace.checked) {
        cls.students = [];
        cls.incompatibilities = [];
        cls.affinities = [];
        cls.lastResult = null;
      }
      for (const item of imported) {
        cls.students.push({
          id: uid('stu'),
          name: item.name,
          gender: item.gender,
          autonomy: item.autonomy,
          prevGroup: item.prevGroup,
          tag: item.tag || '',
          pin: ''
        });
      }
      saveState();
      el.dialogPaste.close();
      renderAll();
      showToast(t('toast.importedCount', { n: imported.length }));
    });

    // Importació en 2 blocs del trimestre anterior
    el.btnPrevBlocks.addEventListener('click', () => {
      el.prevBlockA.value = '';
      el.prevBlockB.value = '';
      el.prevBlocksFeedback.hidden = true;
      el.dialogPrevBlocks.showModal();
    });

    el.btnApplyPrevBlocks.addEventListener('click', () => {
      const cls = getActiveClass();
      const { assigned, unmatched } = matchPrevGroupBlocks(cls.students, el.prevBlockA.value, el.prevBlockB.value);
      if (assigned.size === 0) {
        el.prevBlocksFeedback.textContent = t('prevBlocks.noneMatched');
        el.prevBlocksFeedback.hidden = false;
        return;
      }
      for (const s of cls.students) {
        s.prevGroup = assigned.get(s.id) || '';
      }
      saveState();
      renderAll();
      if (unmatched.length > 0) {
        el.prevBlocksFeedback.textContent = t('prevBlocks.partialMatched', {
          assigned: assigned.size,
          count: unmatched.length,
          names: unmatched.join(', ')
        });
        el.prevBlocksFeedback.hidden = false;
      } else {
        el.dialogPrevBlocks.close();
        showToast(t('toast.prevAppliedCount', { n: assigned.size }));
      }
    });

    el.studentSearch.addEventListener('input', () => {
      searchQuery = el.studentSearch.value;
      renderStudentsTable(getActiveClass());
    });

    el.studentSort.addEventListener('change', () => {
      sortBy = el.studentSort.value;
      renderStudentsTable(getActiveClass());
    });

    el.btnClearStudents.addEventListener('click', async () => {
      const cls = getActiveClass();
      const ok = await askConfirm(
        t('confirm.clearStudentsTitle'),
        t('confirm.clearStudentsMsg', { n: cls.students.length, name: cls.name }),
        t('confirm.clearStudentsBtn')
      );
      if (!ok) return;
      cls.students = [];
      cls.incompatibilities = [];
      cls.affinities = [];
      cls.lastResult = null;
      selectedSwapId = null;
      saveState();
      renderAll();
      showToast(t('toast.listCleared'));
    });

    // Relacions (No junts / Anar junts)
    el.btnIncompatibilities.addEventListener('click', () => openIncompatModal());
    el.addIncompatForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const cls = getActiveClass();
      const a = el.incompatA.value;
      const b = el.incompatB.value;
      const type = el.relationType.value;
      if (!a || !b || a === b) {
        showToast(t('toast.selectTwoDifferent'));
        return;
      }
      const key = normalizePairString(a, b);
      const existsInc = cls.incompatibilities.some(([x, y]) => normalizePairString(x, y) === key);
      const existsAff = cls.affinities.some(([x, y]) => normalizePairString(x, y) === key);
      if (existsInc || existsAff) {
        showToast(t('toast.pairExists'));
        return;
      }
      if (type === 'incompat') cls.incompatibilities.push(makePairKey(a, b));
      else cls.affinities.push(makePairKey(a, b));

      saveState();
      renderIncompatList(cls);
      renderAll();
    });

    el.btnHistory.addEventListener('click', openHistoryModal);
    el.btnMatrix.addEventListener('click', openMatrixModal);

    el.btnSaveTerm.addEventListener('click', () => {
      const cls = getActiveClass();
      const nextNum = cls.history.length + 1;
      el.termLabelInput.value = I18N ? I18N.formatDefaultTermLabel(nextNum) : `Trimestre ${nextNum}`;
      el.applyAsPrevCheckbox.checked = true;
      el.dialogSaveTerm.showModal();
    });

    el.saveTermForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const cls = getActiveClass();
      if (!cls.lastResult) return;
      const label = el.termLabelInput.value.trim() || t('defaults.termFallback', { n: cls.history.length + 1 });
      cls.history.push({
        id: uid('term'),
        label,
        createdAt: new Date().toISOString(),
        groupAName: cls.groupAName || getDefaultGroupA(),
        groupBName: cls.groupBName || getDefaultGroupB(),
        groupAIds: cls.lastResult.groupAIds.slice(),
        groupBIds: cls.lastResult.groupBIds.slice()
      });

      if (el.applyAsPrevCheckbox.checked) {
        const setA = new Set(cls.lastResult.groupAIds);
        const setB = new Set(cls.lastResult.groupBIds);
        cls.students.forEach((s) => {
          s.prevGroup = setA.has(s.id) ? 'A' : setB.has(s.id) ? 'B' : '';
        });
      }

      saveState();
      el.dialogSaveTerm.close();
      renderAll();
      showToast(t('toast.termSaved', { label }));
    });

    // Mode pissarra / porta d'aula
    el.publicViewToggle.addEventListener('change', () => {
      const cls = getActiveClass();
      cls.publicView = el.publicViewToggle.checked;
      saveState();
      renderGeneratorControls(cls);
      renderResults(cls);
    });

    el.presetSelect.addEventListener('change', () => {
      const cls = getActiveClass();
      cls.preset = el.presetSelect.value;
      const p = PRESETS[cls.preset] || PRESETS.balanced;
      cls.weights = { ...cls.weights, ...p };
      saveState();
      renderGeneratorControls(cls);
      if (cls.lastResult) renderResults(cls);
    });

    const syncGroupNames = () => {
      const cls = getActiveClass();
      cls.groupAName = el.groupAName.value.trim() || getDefaultGroupA();
      cls.groupBName = el.groupBName.value.trim() || getDefaultGroupB();
      saveState();
      renderResults(cls);
    };
    el.groupAName.addEventListener('input', syncGroupNames);
    el.groupBName.addEventListener('input', syncGroupNames);

    const bindWeightSlider = (input, valEl, key) => {
      input.addEventListener('input', () => {
        const cls = getActiveClass();
        cls.weights[key] = Number(input.value);
        valEl.textContent = input.value;
        saveState();
        if (cls.lastResult) renderResults(cls);
      });
    };
    bindWeightSlider(el.wGender, el.wGenderVal, 'gender');
    bindWeightSlider(el.wAutonomy, el.wAutonomyVal, 'autonomy');
    bindWeightSlider(el.wHistory, el.wHistoryVal, 'history');

    el.useFullHistory.addEventListener('change', () => {
      const cls = getActiveClass();
      cls.weights.useFullHistory = el.useFullHistory.checked;
      saveState();
      if (cls.lastResult) renderResults(cls);
    });

    el.togetherVetlladora.addEventListener('change', () => {
      const cls = getActiveClass();
      cls.weights.togetherVetlladora = el.togetherVetlladora.checked;
      saveState();
      if (cls.lastResult) renderResults(cls);
    });

    let proposalCounter = 1;
    el.btnGenerate.addEventListener('click', () => {
      proposalCounter = 1;
      runGeneration(1);
    });

    el.btnAlternative.addEventListener('click', () => {
      proposalCounter++;
      runGeneration(proposalCounter);
    });

    el.btnUndo.addEventListener('click', () => {
      const cls = getActiveClass();
      const stack = undoByClass.get(cls.id) || [];
      if (stack.length === 0) return;
      cls.lastResult = stack.pop();
      selectedSwapId = null;
      saveState();
      renderResults(cls);
      showToast(t('toast.undone'));
    });

    // Google Sheets / TSV export modal
    const updateSheetsPreview = () => {
      const cls = getActiveClass();
      const mode = document.querySelector('input[name="sheets-format"]:checked')?.value || 'columns';
      el.sheetsPreviewTextarea.value = formatGroupsForSheets(cls, mode);
    };

    el.btnSheetsExport.addEventListener('click', () => {
      updateSheetsPreview();
      el.dialogSheets.showModal();
    });

    document.querySelectorAll('input[name="sheets-format"]').forEach((radio) => {
      radio.addEventListener('change', updateSheetsPreview);
    });

    el.btnCopySheets.addEventListener('click', () => {
      copyText(el.sheetsPreviewTextarea.value, t('toast.sheetsCopied'));
    });

    el.btnDownloadTsv.addEventListener('click', () => {
      const cls = getActiveClass();
      const blob = new Blob([el.sheetsPreviewTextarea.value], { type: 'text/tab-separated-values;charset=utf-8;' });
      triggerDownload(blob, `${slugify(cls.name)}_google_sheets.tsv`);
      showToast(t('toast.tsvDownloaded'));
    });

    el.btnCopyGroups.addEventListener('click', () => copyGroupsToClipboard(getActiveClass()));
    el.btnExportCsv.addEventListener('click', () => exportCsv(getActiveClass()));
    el.btnPrint.addEventListener('click', () => window.print());

    el.btnBackup.addEventListener('click', () => {
      el.backupFeedback.hidden = true;
      el.dialogBackup.showModal();
    });

    el.btnDownloadJson.addEventListener('click', () => {
      const json = JSON.stringify(state, null, 2);
      const blob = new Blob([json], { type: 'application/json;charset=utf-8;' });
      const dateStr = new Date().toISOString().slice(0, 10);
      triggerDownload(blob, `mitjos_grups_copia_${dateStr}.json`);
      el.backupFeedback.textContent = t('backup.downloaded');
      el.backupFeedback.hidden = false;
    });

    el.inputImportJson.addEventListener('change', () => {
      const file = el.inputImportJson.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(String(reader.result));
          if (!parsed || !Array.isArray(parsed.classes) || parsed.classes.length === 0) {
            throw new Error('Invalid format');
          }
          parsed.classes.forEach(normalizeClass);
          state = parsed;
          if (!state.activeClassId || !state.classes.some((c) => c.id === state.activeClassId)) {
            state.activeClassId = state.classes[0].id;
          }
          selectedSwapId = null;
          saveState();
          renderAll();
          el.backupFeedback.textContent = t('backup.restored', { n: state.classes.length });
          el.backupFeedback.hidden = false;
        } catch (_) {
          showToast(t('toast.invalidJson'));
        } finally {
          el.inputImportJson.value = '';
        }
      };
      reader.readAsText(file, 'utf-8');
    });

    el.btnHelp.addEventListener('click', () => el.dialogHelp.showModal());

    // Selector d'idioma (Català / Castellano / Euskara / Galego / English)
    if (el.langSelect) {
      el.langSelect.addEventListener('change', () => applyLanguage(el.langSelect.value, true));
    }

    // Selector de tema (Clar / Fosc / Dispositiu)
    const applyTheme = (theme) => {
      const valid = theme === 'light' || theme === 'dark' ? theme : 'system';
      document.documentElement.dataset.theme = valid;
      if (el.themeSelect) el.themeSelect.value = valid;
      try {
        localStorage.setItem(THEME_KEY, valid);
      } catch (_) {}
    };

    try {
      applyTheme(localStorage.getItem(THEME_KEY) || 'system');
    } catch (_) {
      applyTheme('system');
    }

    if (el.themeSelect) {
      el.themeSelect.addEventListener('change', () => applyTheme(el.themeSelect.value));
    }
  }

  /* =========================================================================
     INICIALITZACIÓ
     ========================================================================= */

  setupDialogFallbacks();
  setupDropZones();
  bindEvents();
  applyLanguage(initialLang, false);
})(typeof window !== 'undefined' ? window : globalThis);
