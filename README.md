# Rubik's Cube solver — make.fun rubiks-cube-solver-01-run-20261206

[![make.fun](https://make.fun/badge/rubiks-cube-solver-01-run-20261206.svg)](https://make.fun/competitions/rubiks-cube-solver-01-run-20261206?utm_campaign=rubiks-cube-solver-01-run-20261206)
[![rank](https://make.fun/badge/rubiks-cube-solver-01-run-20261206/HadiSH304/rubiks-cube-solver-01-entry/rank.svg)](https://make.fun/competitions/rubiks-cube-solver-01-run-20261206?utm_campaign=rubiks-cube-solver-01-run-20261206)
[![reward](https://make.fun/badge/rubiks-cube-solver-01-run-20261206/HadiSH304/rubiks-cube-solver-01-entry/reward.svg)](https://make.fun/competitions/rubiks-cube-solver-01-run-20261206?utm_campaign=rubiks-cube-solver-01-run-20261206)

A deterministic two-phase (Kociemba) Rubik's Cube solver in plain Node.js, standard library only. It solves each scrambled cube in about 19–20 moves on the practice set (house baseline: 22), inside a fixed node budget per cube, so two runs are byte-identical.

Run: `node main.ts` reads `/input/<id>/cube.txt` and writes `/output/<id>/solution.txt`.

The algorithm follows Herbert Kociemba's two-phase method, as implemented in cubejs 1.3.2 (MIT, Copyright (c) 2013-2017 Petri Lehtinen, Copyright (c) 2018 Ludovic Fernandez); the code here is written from scratch for this entry, with its own search: it keeps improving after the first solution, caps each phase-2 attempt so one hard subtree cannot eat the budget, mines several phase-1 depths, and solves from six whole-cube orientations, keeping the shortest total.
