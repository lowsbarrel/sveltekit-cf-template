import { $, spawn, spawnSync } from 'bun';

declare const input: string;
declare const branch: string;
const SCRIPT = 'echo ready';

// ruleid: bun-spawn-shell-injection
Bun.spawn(['sh', '-c', `git log ${branch}`]);
// ruleid: bun-spawn-shell-injection
Bun.spawnSync(['/bin/bash', '-c', 'echo ' + input]);
// ruleid: bun-spawn-shell-injection
Bun.spawn({ cmd: ['bash', '-lc', input], stdout: 'pipe' });
// ruleid: bun-spawn-shell-injection
spawn(['sh', '-c', input]);
// ruleid: bun-spawn-shell-injection
spawnSync({ cmd: ['sh', '-c', input] });

// ruleid: bun-spawn-shell
Bun.spawn(['sh', '-c', 'echo ready']);
// ruleid: bun-spawn-shell
Bun.spawnSync({ cmd: ['bash', '-c', SCRIPT] });

// ruleid: bun-spawn-command-string
Bun.spawn(`git log ${branch}`.split(' '));
// ruleid: bun-spawn-command-string
Bun.spawnSync(('git log ' + branch).split(' '));
// ruleid: bun-spawn-command-string
Bun.spawn([`${input}/bin/tool`, 'run']);
// ruleid: bun-spawn-command-string
spawn({ cmd: [input + '/bin/tool', 'run'] });

// ok: bun-spawn-shell-injection
Bun.spawn(['git', 'log', branch]);
// ok: bun-spawn-command-string
Bun.spawnSync(['git', 'log', `--format=${input}`]);
// ok: bun-spawn-shell
Bun.spawn(['python3', '-c', 'print(1)']);

// ruleid: bun-shell-raw
await $`echo ${{ raw: input }}`;
// ruleid: bun-shell-raw
await Bun.$`git log ${{ raw: `--author=${input}` }}`.quiet();
// ok: bun-shell-raw
await $`echo ${{ raw: '$HOME' }}`;
// ok: bun-shell-raw
await $`echo ${input}`;
