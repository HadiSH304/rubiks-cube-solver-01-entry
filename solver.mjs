// Two-phase Rubik's Cube solver (Herbert Kociemba's algorithm), written for
// this entry. The design follows the public description of the algorithm —
// phase 1 drives the cube into the subgroup <U, D, R2, F2, L2, B2> (all
// corners and edges oriented, the four middle-layer edges in their slice),
// phase 2 finishes inside that subgroup — and the coordinate/pruning-table
// construction is the standard one, as in cubejs (MIT, credited in the
// README) and in the kit's own two-phase 1.0.0 baseline. The code here is
// written from scratch for this entry: the search differs from the baseline
// in three ways that buy shorter solutions — (1) it keeps searching after the
// first solution instead of stopping there, (2) a phase-2 attempt that cannot
// prove itself quickly is abandoned (a fixed per-attempt node cap) so the
// search can try many more phase-1 states instead of burning its budget on
// one hard subtree, and (3) the cube is solved from several whole-cube
// orientations and the shortest total is kept. All budgets are fixed node
// counts; the program never reads the clock, so two runs are byte-identical.

import { BASIC, Cube } from './cube.mjs';

// ------------------------------------------------------------ combinatorics

const factorial = (n) => {
  let r = 1;
  for (let i = 2; i <= n; i++) r *= i;
  return r;
};
const binom = (n, k) => {
  if (n < k) return 0;
  if (k > n / 2) k = n - k;
  let s = 1;
  for (let i = n, j = 1; i !== n - k; i--, j++) {
    s *= i;
    s /= j;
  }
  return s;
};
const rotLeft = (a, l, r) => {
  const t = a[l];
  for (let i = l; i < r; i++) a[i] = a[i + 1];
  a[r] = t;
};
const rotRight = (a, l, r) => {
  const t = a[r];
  for (let i = r; i > l; i--) a[i] = a[i - 1];
  a[l] = t;
};

// ------------------------------------------------------------ coordinates
//
// A coordinate is {get(cube), set(cube, index)}: an index for one aspect of
// the cube. Twist is the corner orientation as a base-3 number over the
// first seven corners (the eighth follows from the twist sum); flip the edge
// orientation as a base-2 number over the first eleven edges; the permutation
// coordinates index where a chosen run of cubies sits (factorial number
// system for the order inside the run, binomial for which slots they hold).

function permCoord(corners, start, end, fromEnd = false) {
  const run = end - start; // cubies in the run, indices start..end
  const orderSize = factorial(run + 1);
  const slots = corners ? 7 : 11;
  const name = corners ? 'cp' : 'ep';
  const our = new Array(run + 1).fill(0);
  return {
    set(cube, index) {
      for (let i = 0; i <= run; i++) our[i] = i + start;
      let b = index % orderSize;
      let a = (index / orderSize) | 0;
      const perm = cube[name];
      for (let i = 0; i <= slots; i++) perm[i] = -1;
      for (let j = 1; j <= run; j++) {
        let k = b % (j + 1);
        b = (b / (j + 1)) | 0;
        while (k > 0) {
          rotRight(our, 0, j);
          k--;
        }
      }
      let x = run;
      if (fromEnd) {
        for (let j = 0; j <= slots; j++) {
          const c = binom(slots - j, x + 1);
          if (a - c >= 0) {
            perm[j] = our[run - x];
            a -= c;
            x--;
          }
        }
      } else {
        for (let j = slots; j >= 0; j--) {
          const c = binom(j, x + 1);
          if (a - c >= 0) {
            perm[j] = our[x];
            a -= c;
            x--;
          }
        }
      }
      return cube;
    },
    get(cube) {
      const perm = cube[name];
      for (let i = 0; i <= run; i++) our[i] = -1;
      let a = 0;
      let b = 0;
      let x = 0;
      if (fromEnd) {
        for (let j = slots; j >= 0; j--) {
          if (start <= perm[j] && perm[j] <= end) {
            a += binom(slots - j, x + 1);
            our[run - x] = perm[j];
            x++;
          }
        }
      } else {
        for (let j = 0; j <= slots; j++) {
          if (start <= perm[j] && perm[j] <= end) {
            a += binom(j, x + 1);
            our[x] = perm[j];
            x++;
          }
        }
      }
      for (let j = run; j >= 0; j--) {
        let k = 0;
        while (our[j] !== start + j) {
          rotLeft(our, 0, j);
          k++;
        }
        b = (j + 1) * b + k;
      }
      return a * orderSize + b;
    },
  };
}

const COORD = {
  twist: {
    set(cube, v) {
      let parity = 0;
      for (let i = 6; i >= 0; i--) {
        const o = v % 3;
        v = (v / 3) | 0;
        cube.co[i] = o;
        parity += o;
      }
      cube.co[7] = (3 - (parity % 3)) % 3;
      return cube;
    },
    get(cube) {
      let v = 0;
      for (let i = 0; i <= 6; i++) v = 3 * v + cube.co[i];
      return v;
    },
  },
  flip: {
    set(cube, v) {
      let parity = 0;
      for (let i = 10; i >= 0; i--) {
        const o = v % 2;
        v = (v / 2) | 0;
        cube.eo[i] = o;
        parity += o;
      }
      cube.eo[11] = (2 - (parity % 2)) % 2;
      return cube;
    },
    get(cube) {
      let v = 0;
      for (let i = 0; i <= 10; i++) v = 2 * v + cube.eo[i];
      return v;
    },
  },
  URFtoDLF: permCoord(true, 0, 5),
  URtoUL: permCoord(false, 0, 2),
  UBtoDF: permCoord(false, 3, 5),
  URtoDF: permCoord(false, 0, 5),
  FRtoBR: permCoord(false, 8, 11, true),
};

const cornerParity = (cube) => {
  let s = 0;
  for (let i = 7; i >= 1; i--) for (let j = i - 1; j >= 0; j--) if (cube.cp[j] > cube.cp[i]) s++;
  return s % 2;
};

// ------------------------------------------------------------ tables

const N_TWIST = 2187;
const N_FLIP = 2048;
const N_FRtoBR = 11880;
const N_SLICE = 495; // FRtoBR / 24: which 4 of 12 edge slots hold the slice edges
const N_SLICE2 = 24; // FRtoBR % 24: their order inside the slice
const N_URFtoDLF = 20160;
const N_URtoDF = 20160;
const N_URtoUL = 1320;
const N_UBtoDF = 1320;

// Phase 2's moves: U, U2, U', R2, F2, D, D2, D', L2, B2.
const MOVES2 = [0, 1, 2, 4, 7, 9, 10, 11, 13, 16];
const IN_MOVES2 = new Uint8Array(18);
for (const m of MOVES2) IN_MOVES2[m] = 1;

// Parity flips on a phase-2 move: U/D quarter turns swap corner parity.
const PARITY_MOVE = [
  [1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1],
  [0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0],
];

// Moves allowed after a move of face f: no face twice running, opposite
// faces only in the order U D, R L, F B (face f's opposite is f-3 for f>=3).
const NEXT1 = Array.from({ length: 7 }, (_, last) => {
  const out = [];
  for (let face = 0; face < 6; face++)
    if (last === 6 || (face !== last && face !== last - 3))
      for (let p = 0; p < 3; p++) out.push(face * 3 + p);
  return Int8Array.from(out);
});
const NEXT2 = Array.from({ length: 7 }, (_, last) =>
  Int8Array.from(MOVES2.filter((m) => last === 6 || (((m / 3) | 0) !== last && ((m / 3) | 0) !== last - 3))),
);

const T = {};

function moveTable(corners, coord, size) {
  const table = new Int32Array(size * 18);
  const cube = new Cube();
  const apply = corners ? 'cornerMultiply' : 'edgeMultiply';
  for (let i = 0; i < size; i++) {
    COORD[coord].set(cube, i);
    for (let j = 0; j < 6; j++) {
      for (let k = 0; k < 3; k++) {
        cube[apply](BASIC[j]);
        table[i * 18 + j * 3 + k] = COORD[coord].get(cube);
      }
      cube[apply](BASIC[j]);
    }
  }
  return table;
}

// Exact BFS distances from 0, with a queue (each entry visited once).
function pruningTable(size, moves, next) {
  const table = new Uint8Array(size).fill(255);
  const queue = new Int32Array(size);
  table[0] = 0;
  let head = 0;
  let tail = 1;
  queue[0] = 0;
  while (head < tail) {
    const i = queue[head++];
    const d = table[i] + 1;
    for (const m of moves) {
      const j = next(i, m);
      if (table[j] === 255) {
        table[j] = d;
        queue[tail++] = j;
      }
    }
  }
  return table;
}

export function initTables() {
  if (T.ready) return;
  T.twist = moveTable(true, 'twist', N_TWIST);
  T.flip = moveTable(false, 'flip', N_FLIP);
  T.FRtoBR = moveTable(false, 'FRtoBR', N_FRtoBR);
  T.URFtoDLF = moveTable(true, 'URFtoDLF', N_URFtoDLF);
  T.URtoDF = moveTable(false, 'URtoDF', N_URtoDF);
  T.URtoUL = moveTable(false, 'URtoUL', N_URtoUL);
  T.UBtoDF = moveTable(false, 'UBtoDF', N_UBtoDF);
  // Merge the two 3-edge coordinates into the 6-edge URtoDF coordinate.
  T.merge = new Int32Array(336 * 336);
  const a = new Cube();
  const b = new Cube();
  for (let x = 0; x < 336; x++) {
    for (let y = 0; y < 336; y++) {
      COORD.URtoUL.set(a, x);
      COORD.UBtoDF.set(b, y);
      let v = 0;
      for (let i = 0; i < 8; i++) {
        if (a.ep[i] !== -1) {
          if (b.ep[i] !== -1) {
            v = -1;
            break;
          }
          b.ep[i] = a.ep[i];
        }
      }
      T.merge[x * 336 + y] = v === -1 ? -1 : COORD.URtoDF.get(b);
    }
  }
  const all = Array.from({ length: 18 }, (_, m) => m);
  // Phase 1: (slice, twist) and (slice, flip) distances to the subgroup.
  T.sliceTwist = pruningTable(N_SLICE * N_TWIST, all, (i, m) => {
    const slice = i % N_SLICE;
    const twist = (i / N_SLICE) | 0;
    return T.twist[twist * 18 + m] * N_SLICE + ((T.FRtoBR[slice * 24 * 18 + m] / 24) | 0);
  });
  T.sliceFlip = pruningTable(N_SLICE * N_FLIP, all, (i, m) => {
    const slice = i % N_SLICE;
    const flip = (i / N_SLICE) | 0;
    return T.flip[flip * 18 + m] * N_SLICE + ((T.FRtoBR[slice * 24 * 18 + m] / 24) | 0);
  });
  // Phase 2: (slice order, corner perm, parity) and (slice order, edge perm, parity).
  T.sliceURFtoDLFParity = pruningTable(N_SLICE2 * N_URFtoDLF * 2, MOVES2, (i, m) => {
    const parity = i % 2;
    const slice = ((i / 2) | 0) % N_SLICE2;
    const c = (i / 2 / N_SLICE2) | 0;
    return (T.URFtoDLF[c * 18 + m] * N_SLICE2 + T.FRtoBR[slice * 18 + m]) * 2 + PARITY_MOVE[parity][m];
  });
  T.sliceURtoDFParity = pruningTable(N_SLICE2 * N_URtoDF * 2, MOVES2, (i, m) => {
    const parity = i % 2;
    const slice = ((i / 2) | 0) % N_SLICE2;
    const c = (i / 2 / N_SLICE2) | 0;
    return (T.URtoDF[c * 18 + m] * N_SLICE2 + T.FRtoBR[slice * 18 + m]) * 2 + PARITY_MOVE[parity][m];
  });
  T.ready = true;
}

// ------------------------------------------------------------ whole-cube rotations
//
// A rotation is a 3x3 signed permutation matrix. Facelets are located by 3D
// coordinates (x right, y up, z out of F), derived from the net: U's picture
// has F at the bottom, D's has F at the top, R/F/L/B are read from outside
// with U up. Rotating the stickers and then renaming the colours so each
// face's centre again carries its own letter gives the same physical cube in
// the canonical frame; a solution of the rotated cube maps back through the
// inverse face permutation (turn direction is preserved by a rotation).

const FACE_NORM = [[0, 1, 0], [1, 0, 0], [0, 0, 1], [0, -1, 0], [-1, 0, 0], [0, 0, -1]];
const FACES = 'URFDLB';

function faceletCoord(i) {
  const f = (i / 9) | 0;
  const r = ((i % 9) / 3) | 0;
  const c = i % 3;
  switch (f) {
    case 0: return [c - 1, 1, r - 1];
    case 1: return [1, 1 - r, 1 - c];
    case 2: return [c - 1, 1 - r, 1];
    case 3: return [c - 1, -1, 1 - r];
    case 4: return [-1, 1 - r, c - 1];
    default: return [1 - c, 1 - r, -1];
  }
}
function coordToIndex(face, x, y, z) {
  let r;
  let c;
  switch (face) {
    case 0: r = z + 1; c = x + 1; break;
    case 1: r = 1 - y; c = 1 - z; break;
    case 2: r = 1 - y; c = x + 1; break;
    case 3: r = 1 - z; c = x + 1; break;
    case 4: r = 1 - y; c = z + 1; break;
    default: r = 1 - y; c = 1 - x; break;
  }
  return face * 9 + r * 3 + c;
}
const matVec = (M, v) => [
  M[0][0] * v[0] + M[0][1] * v[1] + M[0][2] * v[2],
  M[1][0] * v[0] + M[1][1] * v[1] + M[1][2] * v[2],
  M[2][0] * v[0] + M[2][1] * v[1] + M[2][2] * v[2],
];
const matMul = (A, B) => [0, 1, 2].map((r) => [0, 1, 2].map((c) => A[r][0] * B[0][c] + A[r][1] * B[1][c] + A[r][2] * B[2][c]));
const matKey = (M) => M.flat().join(',');

// Quarter-turns of the whole cube, same sense as the face turn: about the
// U axis (U-clockwise), the R axis, the F axis. They generate all 24.
const ROT_GEN = [
  [[0, 0, -1], [0, 1, 0], [1, 0, 0]],
  [[1, 0, 0], [0, 0, 1], [0, -1, 0]],
  [[0, 1, 0], [-1, 0, 0], [0, 0, 1]],
];

function allRotations() {
  const I3 = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  const seen = new Map([[matKey(I3), I3]]);
  const queue = [I3];
  while (queue.length) {
    const M = queue.shift();
    for (const G of ROT_GEN) {
      const N = matMul(G, M);
      const k = matKey(N);
      if (!seen.has(k)) {
        seen.set(k, N);
        queue.push(N);
      }
    }
  }
  return [...seen.values()];
}

// For a rotation matrix: perm[i] is the new index of the facelet at old
// index i; faceMap[f] is the spatial position face f rotates to.
function rotationMaps(M) {
  const perm = new Array(54);
  const faceMap = new Array(6);
  for (let f = 0; f < 6; f++) {
    const n2 = matVec(M, FACE_NORM[f]);
    faceMap[f] = FACE_NORM.findIndex((n) => n[0] === n2[0] && n[1] === n2[1] && n[2] === n2[2]);
  }
  for (let i = 0; i < 54; i++) {
    const [x, y, z] = faceletCoord(i);
    const [x2, y2, z2] = matVec(M, [x, y, z]);
    perm[i] = coordToIndex(faceMap[(i / 9) | 0], x2, y2, z2);
  }
  return { perm, faceMap };
}

const ROTATIONS = allRotations().map(rotationMaps);
// Fixed order: identity first, then the others (breadth-first from it).
const ROTATION_ORDER = ROTATIONS.map((_, i) => i);

// Rotate a facelet string into the canonical frame of the rotated cube.
function rotateFacelets(s, { perm, faceMap }) {
  const moved = new Array(54);
  for (let i = 0; i < 54; i++) moved[perm[i]] = s[i];
  return moved.map((ch) => FACES[faceMap[FACES.indexOf(ch)]]).join('');
}

// Map a solution of the rotated cube back: face f of the rotated frame is
// face faceMap^-1(f) of the original cube; the turn direction is unchanged.
function mapBack(moves, faceMap) {
  const inv = new Array(6);
  for (let f = 0; f < 6; f++) inv[faceMap[f]] = f;
  return moves.map((m) => inv[(m / 3) | 0] * 3 + (m % 3));
}

// ------------------------------------------------------------ the search
//
// solveCube(cube, budget) searches one cube with a fixed node budget:
//   phase A: a first solution of at most 22 moves (the baseline's
//     behaviour), so a valid answer is always in hand;
//   phase B: keep searching for shorter totals, across whole-cube
//     orientations, until the node budget is spent. In phase B a phase-2
//     attempt is abandoned after ATTEMPT_NODES nodes, so the search samples
//     many phase-1 states instead of burning its budget proving one hard
//     subtree has no short finish. Lengths are frame-independent, so the
//     shared best length bounds every orientation's search; move lists are
//     mapped back to the original frame as soon as an orientation reports.

const ATTEMPT_NODES = 1500;

// Deterministic shuffle of the 18 moves (fixed-seed LCG), used to vary the
// order the search tries moves in, so different orientations sample
// different phase-1 states first. Pure: the same seed gives the same order
// on every run, so the search stays deterministic.
function shuffledNext(seed) {
  const order = Array.from({ length: 18 }, (_, m) => m);
  let s = ((seed * 2654435761 + 12345) >>> 0) || 1;
  const rnd = () => ((s = (Math.imul(s, 1103515245) + 12345) >>> 0) / 4294967296);
  for (let i = order.length - 1; i > 0; i--) {
    const j = (rnd() * (i + 1)) | 0;
    const t = order[i];
    order[i] = order[j];
    order[j] = t;
  }
  const keep = (m, last) => last === 6 || (((m / 3) | 0) !== last && ((m / 3) | 0) !== last - 3);
  return {
    next1: Array.from({ length: 7 }, (_, last) => Int8Array.from(order.filter((m) => keep(m, last)))),
    next2: Array.from({ length: 7 }, (_, last) => Int8Array.from(order.filter((m) => IN_MOVES2[m] && keep(m, last)))),
  };
}
// Standard phase-2 order with a shuffled phase-1 order: the subgroup finish
// is order-sensitive, so keeping its natural order can find the finish
// faster while phase 1 still samples diversely.
function shuffledNextP1(seed) {
  const { next1 } = shuffledNext(seed);
  return { next1, next2: NEXT2 };
}
const STD_NEXT = { next1: NEXT1, next2: NEXT2 };

// Phase-1 distance of a cube: the lower bound on moves to the subgroup.
function phase1Dist(cube) {
  const flip = COORD.flip.get(cube);
  const twist = COORD.twist.get(cube);
  const slice = (COORD.FRtoBR.get(cube) / 24) | 0;
  return Math.max(T.sliceFlip[N_SLICE * flip + slice], T.sliceTwist[N_SLICE * twist + slice]);
}

// Exact phase-1 distance: the smallest d for which a d-move phase-1
// sequence reaches the subgroup. The lower bound above can sit several
// moves under it, and mining a depth under the true distance finds
// nothing — the tree there is empty — so the mining depth is measured,
// not guessed. Found by a small IDA* on the phase-1 coordinates only.
function phase1Distance(cube, spentRef) {
  const flip0 = COORD.flip.get(cube);
  const twist0 = COORD.twist.get(cube);
  const slice0 = (COORD.FRtoBR.get(cube) / 24) | 0;
  const dist1 = (flip, twist, slice) =>
    Math.max(T.sliceFlip[N_SLICE * flip + slice], T.sliceTwist[N_SLICE * twist + slice]);
  const CAP = 50000;
  let nodes = 0;
  function dfs(togo, flip, twist, slice, last) {
    if (++nodes > CAP || ++spentRef.v > spentRef.budget) return false;
    if (togo === 0) return dist1(flip, twist, slice) === 0;
    if (dist1(flip, twist, slice) > togo) return false;
    const next = NEXT1[last];
    for (let k = 0; k < next.length; k++) {
      const m = next[k];
      if (dfs(togo - 1, T.flip[flip * 18 + m], T.twist[twist * 18 + m], (T.FRtoBR[slice * 24 * 18 + m] / 24) | 0, (m / 3) | 0)) return true;
      if (nodes > CAP || spentRef.v > spentRef.budget) return false;
    }
    return false;
  }
  const lo = dist1(flip0, twist0, slice0);
  for (let d = lo; d <= lo + 4; d++) {
    nodes = 0;
    if (dfs(d, flip0, twist0, slice0, 6)) return d;
  }
  return lo;
}

export function solveCube(cube, budget, opts = {}) {
  initTables();
  const orientations = opts.orientations ?? ROTATION_ORDER;
  const attemptNodes = opts.attemptNodes ?? ATTEMPT_NODES;
  const useShuffle = opts.shuffle !== false;
  const stdPhase2 = opts.stdPhase2 === true;
  const offsetCycle = opts.offsetCycle ?? 3;
  let best = null;
  let bestLen = 23; // accept at most 22
  let spent = 0;
  const spentRef = { v: 0, budget };
  // Keep the alias in step: the search increments `spent` directly, and
  // the probe reads it through spentRef.v — sync before each probe call.

  // One orientation's two-phase search. `limit` is an absolute node cap
  // (spent must stay below it); `firstOnly` stops at the first solution;
  // `attemptCap` bounds one phase-2 attempt (Infinity: uncapped); `tables`
  // is the move-try order for this orientation; `d1Values` the phase-1
  // depths to mine (improvement mode). Returns the best move list in this
  // orientation's frame, or null.
  //
  // Improvement mode does not walk phase-1 depths in order: a single depth
  // would swallow the whole budget before any other depth is tried, and the
  // short solutions live at several depths. Instead it sweeps the given
  // depths, each sweep spending about half the remaining budget split
  // across the depths still alive; a depth whose tree is exhausted (it
  // returns without spending its slice) is dropped. Re-running a depth
  // re-enumerates its first states, but those are re-checked cheaply
  // against the tighter best length, so the waste stays bounded.
  function searchOriented(ocube, limit, firstOnly, attemptCap, tables, d1Values = [10]) {
    const flip0 = COORD.flip.get(ocube);
    const twist0 = COORD.twist.get(ocube);
    const frtobr0 = COORD.FRtoBR.get(ocube);
    const slice0 = (frtobr0 / 24) | 0;
    const parity0 = cornerParity(ocube);
    const urftodlf0 = COORD.URFtoDLF.get(ocube);
    const urtoul0 = COORD.URtoUL.get(ocube);
    const ubtodf0 = COORD.UBtoDF.get(ocube);
    const path = new Int8Array(64);
    const { next1, next2 } = tables;
    let cap = limit;
    let attemptLeft = 0;
    let localBest = null;
    let localLen = bestLen;
    let done = false;

    const dist1 = (flip, twist, slice) =>
      Math.max(T.sliceFlip[N_SLICE * flip + slice], T.sliceTwist[N_SLICE * twist + slice]);
    const dist2 = (urtodf, urftodlf, frtobr, parity) =>
      Math.max(
        T.sliceURtoDFParity[(N_SLICE2 * urtodf + frtobr) * 2 + parity],
        T.sliceURFtoDLFParity[(N_SLICE2 * urftodlf + frtobr) * 2 + parity],
      );

    function phase2(depth, togo, urtodf, urftodlf, frtobr, parity, last) {
      if (++spent > cap || --attemptLeft < 0) return false;
      if (togo === 0) return dist2(urtodf, urftodlf, frtobr, parity) === 0;
      if (dist2(urtodf, urftodlf, frtobr, parity) > togo) return false;
      const next = next2[last];
      for (let k = 0; k < next.length; k++) {
        const m = next[k];
        path[depth] = m;
        if (phase2(depth + 1, togo - 1, T.URtoDF[urtodf * 18 + m], T.URFtoDLF[urftodlf * 18 + m], T.FRtoBR[frtobr * 18 + m], PARITY_MOVE[parity][m], (m / 3) | 0)) return true;
        if (spent > cap || attemptLeft < 0) return false;
      }
      return false;
    }

    function startPhase2(d1) {
      let urftodlf = urftodlf0;
      let frtobr = frtobr0;
      let parity = parity0;
      let urtoul = urtoul0;
      let ubtodf = ubtodf0;
      for (let i = 0; i < d1; i++) {
        const m = path[i];
        urftodlf = T.URFtoDLF[urftodlf * 18 + m];
        frtobr = T.FRtoBR[frtobr * 18 + m];
        parity = PARITY_MOVE[parity][m];
        urtoul = T.URtoUL[urtoul * 18 + m];
        ubtodf = T.UBtoDF[ubtodf * 18 + m];
      }
      const urtodf = T.merge[urtoul * 336 + ubtodf];
      if (urtodf < 0) return;
      const last = d1 === 0 ? 6 : (path[d1 - 1] / 3) | 0;
      const d2min = dist2(urtodf, urftodlf, frtobr, parity);
      for (let d2 = d2min; d1 + d2 < localLen; d2++) {
        attemptLeft = attemptCap;
        if (phase2(d1, d2, urtodf, urftodlf, frtobr, parity, last)) {
          localBest = Array.from(path.subarray(0, d1 + d2));
          localLen = d1 + d2;
          if (firstOnly) done = true;
          return;
        }
        if (spent > cap || done) return;
      }
    }

    function phase1(depth, togo, flip, twist, slice, last) {
      if (++spent > cap || done) return;
      if (togo === 0) {
        if (dist1(flip, twist, slice) === 0 && (depth === 0 || !IN_MOVES2[path[depth - 1]])) startPhase2(depth);
        return;
      }
      if (dist1(flip, twist, slice) > togo) return;
      const next = next1[last];
      for (let k = 0; k < next.length; k++) {
        const m = next[k];
        path[depth] = m;
        phase1(depth + 1, togo - 1, T.flip[flip * 18 + m], T.twist[twist * 18 + m], (T.FRtoBR[slice * 24 * 18 + m] / 24) | 0, (m / 3) | 0);
        if (spent > cap || done) return;
      }
    }

    if (firstOnly) {
      cap = limit;
      for (let d1 = 0; d1 < localLen && spent <= cap && !done; d1++) {
        phase1(0, d1, flip0, twist0, slice0, 6);
      }
      return localBest;
    }
    // Mine the given depths in order, one at a time: a depth is mined
    // until the budget is spent, or its tree is exhausted — in which case
    // the next depth is tried with what is left. No re-enumeration: each
    // depth's tree is walked once. (Several depths at once would split the
    // budget and re-walk trees; the caller passes one starting depth per
    // orientation and lets exhaustion walk upward from there.)
    const depths = d1Values.filter((d) => d < localLen);
    if (depths.length >= 1) {
      let d = depths[0];
      while (spent <= limit && !done && d < localLen) {
        cap = limit;
        phase1(0, d, flip0, twist0, slice0, 6);
        if (spent > limit || done) break;
        d++; // this depth's tree is exhausted: walk the next one
      }
      return localBest;
    }
    const exhausted = new Set();
    while (spent <= limit && !done) {
      const alive = depths.filter((d) => !exhausted.has(d) && d < localLen);
      if (alive.length === 0) break;
      const slice = Math.max(40000, ((limit - spent) / alive.length / 2) | 0);
      let any = false;
      for (const d1 of alive) {
        if (spent > limit || done) break;
        cap = Math.min(limit, spent + slice);
        const before = spent;
        phase1(0, d1, flip0, twist0, slice0, 6);
        if (spent - before < slice - 1 && spent <= limit && !done) exhausted.add(d1);
        any = true;
      }
      if (!any) break;
    }
    return localBest;
  }

  // Phase A: identity orientation, standard move order, uncapped attempts,
  // first solution only — a valid answer of at most 22 moves, cheaply.
  const first = searchOriented(cube, Math.min(budget, spent + 5000000), true, Infinity, STD_NEXT);
  if (first !== null) {
    best = first;
    bestLen = first.length;
  }

  // Phase B: orientations with capped attempts and a shuffled move order,
  // sharing what is left of the budget. Each orientation mines one phase-1
  // depth — its own phase-1 distance plus a small offset that cycles across
  // orientations — so the short solutions hiding at different splits of
  // the total are covered without splitting any one budget five ways.
  const facelets = cube.toFacelets();
  const remaining = budget - spent;
  if (remaining > 0 && bestLen > 18) {
    const perOri = Math.max(1, Math.floor(remaining / orientations.length));
    for (let oi = 0; oi < orientations.length; oi++) {
      if (spent >= budget || bestLen <= 18) break;
      const o = orientations[oi];
      const { perm, faceMap } = ROTATIONS[o];
      const rcube = o === 0 ? cube : Cube.fromFacelets(rotateFacelets(facelets, { perm, faceMap }));
      if (rcube === null) continue;
      const limit = oi === orientations.length - 1 ? budget : spent + perOri;
      const tables =
        o === 0 || !useShuffle ? STD_NEXT : stdPhase2 ? shuffledNextP1(7919 + o * 104729) : shuffledNext(7919 + o * 104729);
      spentRef.v = spent;
      const d1 = phase1Distance(rcube, spentRef) + (oi % offsetCycle);
      spent = spentRef.v;
      const found = searchOriented(rcube, limit, false, attemptNodes, tables, [d1]);
      if (found !== null && found.length < bestLen) {
        const mapped = o === 0 ? found : mapBack(found, faceMap);
        // Guard the mapping: only accept a solution that solves the cube.
        if (cube.clone().apply(mapped).isSolved()) {
          best = mapped;
          bestLen = mapped.length;
        }
      }
    }
  }
  return { moves: best, nodes: spent };
}
