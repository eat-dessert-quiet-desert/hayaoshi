/**
 * 品質ゲートの入口が1本で、CI と手で叩くとき（`pnpm gate`）が同じ工程を回し、git のフックからは回さないことを固定する
 * （docs/testing.md）。
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vite-plus/test';
import { readSource, REPO_ROOT, trackedTextFiles } from '../testing/sources.ts';

/** ゲートが回す工程。CI と手元で同じ。足すときは scripts/gate.sh とここを一緒に直す。 */
const STEPS = [
    'types:check',
    'check',
    'build',
    'test',
    'test:shell',
    'lockfile',
    'go:fmt',
    'test:go',
    'go:vuln',
    'test:browser',
];

const commandLines = (rel: string) =>
    readSource(rel)
        .split('\n')
        .map((l) => l.trim())
        .filter((l) => l !== '' && !l.startsWith('#'));

/** フックの1行が品質ゲートを起こすか。 */
const callsGate = (line: string) => /\bgate\.sh\b|\bpnpm (run )?gate\b/.test(line);

describe('品質ゲートの入口', () => {
    const gate = readSource('scripts/gate.sh');

    it('gate.sh が決めた工程を全部回す', () => {
        expect([...gate.matchAll(/^\s*step (\S+) /gm)].map((m) => m[1])).toEqual(STEPS);
    });

    it('Go テストは全項目の vet も回す', () => {
        const pkg = JSON.parse(readSource('package.json')) as { scripts: Record<string, string> };
        expect(pkg.scripts['test:go']).toContain('go test -vet=all ./...');
    });

    it('gate.sh は工程を回す部品を読み、自前の step を持たない', () => {
        expect(gate).toContain('. scripts/lib/gate-step.sh');
        expect(gate).not.toMatch(/^\s*step\s*\(\)/m);
    });

    it('Node の版を、最初の工程より前に見る', () => {
        const check = gate.indexOf('check_node_version .nvmrc');
        expect(check).toBeGreaterThan(-1);
        expect(check).toBeLessThan(gate.search(/^\s*step /m));
    });

    it('Docker と pnpm が .nvmrc と同じ Node のパッチ版を使う', () => {
        const version = readSource('.nvmrc').trim();
        const pkg = JSON.parse(readSource('package.json')) as { devEngines: { runtime: { version: string } } };
        const dockerVersion = readSource('Dockerfile').match(/^FROM node:([\d.]+)-\S+ AS assets$/m)?.[1];
        expect(version).toMatch(/^\d+\.\d+\.\d+$/);
        expect(dockerVersion).toBe(version);
        expect(pkg.devEngines.runtime.version).toBe(version);
    });

    it('手元では、最初の工程より前にマシン全体の列に並ぶ（docs/worktree.md）', () => {
        const lock = gate.indexOf('single_run_lock "$SINGLE_RUN_HEAVY"');
        const trap = gate.search(/^trap 'stop_lanes/m);
        expect(lock).toBeGreaterThan(-1);
        // レーンの trap より前に取る（取った後の INT / TERM は stop_lanes が抜け、抜けるときにロックが外れる）。
        expect(lock).toBeLessThan(trap);
    });

    it('push と commit の前のフックは置かず、どの git のフックもゲートを回さない', () => {
        expect(
            existsSync(join(REPO_ROOT, '.husky/pre-push')),
            'push の前にゲートを回さない。必須の検査は CI の quality-gate が持つ（docs/testing.md）',
        ).toBe(false);
        expect(
            existsSync(join(REPO_ROOT, '.husky/pre-commit')),
            'commit のたびに整形を走らせない（docs/testing.md）',
        ).toBe(false);
        // 空振りしていない: 見本に当てて、検査関数が陽性と陰性を分けることを先に確かめる。
        expect(['bash scripts/gate.sh --hook "$@"', 'pnpm gate', 'pnpm run gate'].every(callsGate)).toBe(true);
        expect(['bash scripts/worktree/prune.sh', 'pnpm gateway'].some(callsGate)).toBe(false);
        const hooks = trackedTextFiles().filter((f) => f.rel.startsWith('.husky/'));
        expect(hooks.length, '.husky/ のフックを1件も拾えていない（走査が素通りしていないか）').toBeGreaterThan(0);
        const callers = hooks.filter(({ rel }) => commandLines(rel).some(callsGate)).map(({ rel }) => rel);
        expect(callers, 'git のフックから品質ゲートを呼ばない（手元では `pnpm gate` を任意に叩く）').toEqual([]);
    });

    it('pnpm gate と CI も同じ gate.sh を回す', () => {
        const pkg = JSON.parse(readSource('package.json')) as { scripts: Record<string, string> };
        expect(pkg.scripts['gate']).toBe('bash scripts/gate.sh');
        expect(readSource('.github/workflows/ci.yml')).toMatch(/^\s*run: pnpm gate\s*$/m);
    });

    it('ゲートの工程は package.json の scripts にある', () => {
        const pkg = JSON.parse(readSource('package.json')) as { scripts: Record<string, string> };
        const missing = STEPS.filter((s) => s !== 'lockfile' && !(s in pkg.scripts));
        expect(missing, 'scripts/gate.sh が pnpm run で呼ぶ名前を package.json に足す').toEqual([]);
    });
});
