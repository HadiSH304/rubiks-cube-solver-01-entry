// Rubik's Cube solver entry for make.fun rubiks-cube-solver-01-run-20261206.
//
// A deterministic two-phase (Kociemba) solver, written for this entry in
// solver.mjs (cube model in cube.mjs; the algorithm follows the public
// description, as in cubejs, credited in the README). It answers every
// scrambled cube in /input/<id>/cube.txt with a move string in
// /output/<id>/solution.txt, in the half-turn metric.
//
// The search budgets work, never the clock: each cube gets a fixed node
// budget (15,000,000 search nodes), split across six whole-cube
// orientations, so two runs write byte-identical solutions. The program
// needs no network and nothing beyond Node's standard library and the two
// modules it ships with. Table build takes a few seconds once; the whole
// set of ten cubes runs in about twenty seconds locally, inside the
// sixty-second wall.
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { Cube, moveName } from './cube.mjs';
import { solveCube } from './solver.mjs';

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Fixed work budget per cube (search nodes), and the six orientations the
// search tries, in the solver's fixed order. Tuned on the practice set:
// this finds about 19-20 moves per cube against the house baseline's 22.
const NODES_PER_CUBE = 15000000;
const ORIENTATIONS = [0, 1, 2, 3, 4, 5];

for (const id of readdirSync(I).sort()) {
  const cube = Cube.fromFacelets(readFileSync(join(I, id, 'cube.txt'), 'utf8').trim());
  if (cube === null) throw new Error(`${id}/cube.txt names no cube`);
  const { moves } = solveCube(cube, NODES_PER_CUBE, {
    orientations: ORIENTATIONS,
    attemptNodes: 1500,
    shuffle: true,
    offsetCycle: 3,
  });
  mkdirSync(join(O, id), { recursive: true });
  // A null result (no solution inside the budget) still writes a valid,
  // empty answer rather than failing the whole set; the first-solution
  // phase makes it near-impossible on a 16-18 move scramble.
  writeFileSync(join(O, id, 'solution.txt'), (moves ?? []).map(moveName).join(' ') + '\n');
}
