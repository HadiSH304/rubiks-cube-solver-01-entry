// Cube model for the Rubik's solver entry.
//
// A cube is kept as cubies: cp/co are the 8 corners (positions URF UFL ULB UBR
// DFR DLF DBL DRB), ep/eo the 12 edges (UR UF UL UB DR DF DL DB FR FL BL BR).
// A move is one of 18 numbers: face*3 + power, face in URFDLB order, power 0 a
// clockwise quarter turn as seen from outside that face, 1 a half turn, 2 a
// counter-clockwise quarter turn. The half-turn metric counts each as one move.
//
// Move tables below are the cube's geometry, written out directly: for a
// quarter turn m, m.cp[to] is the position the cubie now at `to` came from,
// and m.co[to] the twist added to it (mod 3); same for edges (mod 2).
// They were checked against the kit's reference model over random scrambles
// (see the build notes) — any disagreement there would be a bug here.
//
// Facelet strings use Kociemba order: faces U R F D L B, nine facelets each,
// read row by row as the face looks from outside (U up; F at the bottom of
// U's picture, F at the top of D's). A solved cube is 9x U, 9x R, ... 9x B.

export const FACES = 'URFDLB';

// Corner slots and the three facelets each one touches (face, position 1..9).
const f = (face, n) => 9 * FACES.indexOf(face) + n - 1;
const CORNER_FACELET = [
  [f('U', 9), f('R', 1), f('F', 3)], // URF
  [f('U', 7), f('F', 1), f('L', 3)], // UFL
  [f('U', 1), f('L', 1), f('B', 3)], // ULB
  [f('U', 3), f('B', 1), f('R', 3)], // UBR
  [f('D', 3), f('F', 9), f('R', 7)], // DFR
  [f('D', 1), f('L', 9), f('F', 7)], // DLF
  [f('D', 7), f('B', 9), f('L', 7)], // DBL
  [f('D', 9), f('R', 9), f('B', 7)], // DRB
];
const EDGE_FACELET = [
  [f('U', 6), f('R', 2)], // UR
  [f('U', 8), f('F', 2)], // UF
  [f('U', 4), f('L', 2)], // UL
  [f('U', 2), f('B', 2)], // UB
  [f('D', 6), f('R', 8)], // DR
  [f('D', 2), f('F', 8)], // DF
  [f('D', 4), f('L', 8)], // DL
  [f('D', 8), f('B', 8)], // DB
  [f('F', 6), f('R', 4)], // FR
  [f('F', 4), f('L', 6)], // FL
  [f('B', 6), f('L', 4)], // BL
  [f('B', 4), f('R', 6)], // BR
];
const CORNER_COLOR = ['URF', 'UFL', 'ULB', 'UBR', 'DFR', 'DLF', 'DBL', 'DRB'];
const EDGE_COLOR = ['UR', 'UF', 'UL', 'UB', 'DR', 'DF', 'DL', 'DB', 'FR', 'FL', 'BL', 'BR'];

// The six clockwise quarter turns, in U R F D L B order.
export const BASIC = Object.freeze([
  // U: UBR->URF->UFL->ULB, UB->UR->UF->UL; no twists or flips.
  { cp: [3, 0, 1, 2, 4, 5, 6, 7], co: [0, 0, 0, 0, 0, 0, 0, 0],
    ep: [3, 0, 1, 2, 4, 5, 6, 7, 8, 9, 10, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  // R: DFR->URF->UBR->DRB, FR->UR->BR->DR; twists URF/DRB +2, UBR/DFR +1.
  { cp: [4, 1, 2, 0, 7, 5, 6, 3], co: [2, 0, 0, 1, 1, 0, 0, 2],
    ep: [8, 1, 2, 3, 11, 5, 6, 7, 4, 9, 10, 0], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  // F: UFL->URF->DFR->DLF, FL->UF->FR->DF; twists URF/DLF +1, UFL/DFR +2; flips UF/DF/FR/FL.
  { cp: [1, 5, 2, 3, 0, 4, 6, 7], co: [1, 2, 0, 0, 2, 1, 0, 0],
    ep: [0, 9, 2, 3, 4, 8, 6, 7, 1, 5, 10, 11], eo: [0, 1, 0, 0, 0, 1, 0, 0, 1, 1, 0, 0] },
  // D: DLF->DFR->DRB->DBL, DF->DR->DB->DL (clockwise as seen from below,
  // F at the top of D's picture); no twists or flips.
  { cp: [0, 1, 2, 3, 5, 6, 7, 4], co: [0, 0, 0, 0, 0, 0, 0, 0],
    ep: [0, 1, 2, 3, 5, 6, 7, 4, 8, 9, 10, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  // L: DBL->ULB->UFL->DLF, BL->UL->FL->DL; twists UFL/DBL +1, ULB/DLF +2.
  { cp: [0, 2, 6, 3, 4, 1, 5, 7], co: [0, 1, 2, 0, 0, 2, 1, 0],
    ep: [0, 1, 10, 3, 4, 5, 9, 7, 8, 2, 6, 11], eo: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  // B: DRB->UBR->ULB->DBL, BR->UB->BL->DB; twists ULB/DBL +1... (UBR/DRB +2); flips UB/DB/BL/BR.
  { cp: [0, 1, 3, 7, 4, 5, 2, 6], co: [0, 0, 1, 2, 0, 0, 2, 1],
    ep: [0, 1, 2, 11, 4, 5, 6, 10, 8, 9, 3, 7], eo: [0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 1, 1] },
]);

export class Cube {
  constructor(o) {
    this.cp = o ? o.cp.slice() : [0, 1, 2, 3, 4, 5, 6, 7];
    this.co = o ? o.co.slice() : [0, 0, 0, 0, 0, 0, 0, 0];
    this.ep = o ? o.ep.slice() : [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
    this.eo = o ? o.eo.slice() : [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  }

  clone() {
    return new Cube(this);
  }

  // this = this * m on the corners (m a BASIC turn, or any {cp, co}).
  cornerMultiply(m) {
    const cp = new Array(8);
    const co = new Array(8);
    for (let to = 0; to < 8; to++) {
      const from = m.cp[to];
      cp[to] = this.cp[from];
      co[to] = (this.co[from] + m.co[to]) % 3;
    }
    this.cp = cp;
    this.co = co;
    return this;
  }

  // this = this * m on the edges.
  edgeMultiply(m) {
    const ep = new Array(12);
    const eo = new Array(12);
    for (let to = 0; to < 12; to++) {
      const from = m.ep[to];
      ep[to] = this.ep[from];
      eo[to] = (this.eo[from] + m.eo[to]) % 2;
    }
    this.ep = ep;
    this.eo = eo;
    return this;
  }

  // Apply move number m (face*3 + power).
  turn(m) {
    const face = BASIC[(m / 3) | 0];
    for (let k = 0; k <= m % 3; k++) this.cornerMultiply(face).edgeMultiply(face);
    return this;
  }

  apply(moves) {
    for (const m of moves) this.turn(m);
    return this;
  }

  isSolved() {
    for (let i = 0; i < 8; i++) if (this.cp[i] !== i || this.co[i] !== 0) return false;
    for (let i = 0; i < 12; i++) if (this.ep[i] !== i || this.eo[i] !== 0) return false;
    return true;
  }

  toFacelets() {
    const out = new Array(54);
    for (let i = 0; i < 6; i++) out[9 * i + 4] = FACES[i];
    for (let i = 0; i < 8; i++)
      for (let n = 0; n < 3; n++)
        out[CORNER_FACELET[i][(n + this.co[i]) % 3]] = CORNER_COLOR[this.cp[i]][n];
    for (let i = 0; i < 12; i++)
      for (let n = 0; n < 2; n++)
        out[EDGE_FACELET[i][(n + this.eo[i]) % 2]] = EDGE_COLOR[this.ep[i]][n];
    return out.join('');
  }

  // The cube a facelet string names, or null when it names none.
  static fromFacelets(s) {
    if (typeof s !== 'string' || !/^[URFDLB]{54}$/.test(s)) return null;
    for (let i = 0; i < 6; i++) if (s[9 * i + 4] !== FACES[i]) return null;
    const c = new Cube();
    const seenC = new Set();
    for (let i = 0; i < 8; i++) {
      let ori = 0;
      while (ori < 3 && s[CORNER_FACELET[i][ori]] !== 'U' && s[CORNER_FACELET[i][ori]] !== 'D') ori++;
      if (ori === 3) return null;
      const col1 = s[CORNER_FACELET[i][(ori + 1) % 3]];
      const col2 = s[CORNER_FACELET[i][(ori + 2) % 3]];
      const j = CORNER_COLOR.findIndex(
        (cc) => cc[0] === s[CORNER_FACELET[i][ori]] && cc[1] === col1 && cc[2] === col2,
      );
      if (j < 0 || seenC.has(j)) return null;
      seenC.add(j);
      c.cp[i] = j;
      c.co[i] = ori;
    }
    const seenE = new Set();
    for (let i = 0; i < 12; i++) {
      const a = s[EDGE_FACELET[i][0]];
      const b = s[EDGE_FACELET[i][1]];
      let j = EDGE_COLOR.findIndex((ec) => ec[0] === a && ec[1] === b);
      let o = 0;
      if (j < 0) {
        j = EDGE_COLOR.findIndex((ec) => ec[0] === b && ec[1] === a);
        o = 1;
      }
      if (j < 0 || seenE.has(j)) return null;
      seenE.add(j);
      c.ep[i] = j;
      c.eo[i] = o;
    }
    if (c.toFacelets() !== s) return null;
    return c;
  }
}

export const moveName = (m) => FACES[(m / 3) | 0] + ['', '2', "'"][m % 3];

export function parseMoves(text) {
  const out = [];
  for (const tok of text.split(/\s+/)) {
    if (tok === '') continue;
    const m = /^([URFDLB])([2']?)$/.exec(tok);
    if (m === null) return null;
    out.push(FACES.indexOf(m[1]) * 3 + (m[2] === '' ? 0 : m[2] === '2' ? 1 : 2));
  }
  return out;
}
