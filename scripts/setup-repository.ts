/**
 * @license
 * Copyright 2026 - 2027 Materia Technologies, Inc.
 *
 * SPDX-License-Identifier: MIT
 */

/*
 *  2026-12-28  Mark Stega & Claude
 *              Created
 */

/**
 * @fileoverview This repository's own setup, which startup.ps1 and startup.sh run once the machine is ready.
 */

import process from 'node:process';

process.exit(Bun.spawnSync(['pnpm', 'install', '--frozen-lockfile'], { stdio: ['inherit', 'inherit', 'inherit'] }).exitCode);
