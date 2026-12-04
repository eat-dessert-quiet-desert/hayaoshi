/**
 * 品質ゲートの入口が1本で、CI・push の前・手で叩くときが同じ工程を回すことを固定する（docs/testing.md）。
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vite-plus/test';
import { readSource, REPO_ROOT } from '../testing/sources.ts';

/** ゲートが回す工程。CI と手元で同じ。足すときは scripts/gate.sh とここを一緒に直す。 */
const STEPS = ['types:check', 'check', 'build', 'test', 'test:shell', 'lockfile', 'go:fmt', 'go:vet', 'test:go'];

const commandLines = (rel: string) =>
    readSource(rel)
        .split('\n')
        .map((l) => l.trim())
        .filter((l) => l !== '' && !l.startsWith('#'));

describe('品質ゲートの入口', () => {
    const gate = readSource('scripts/gate.sh');

    it('gate.sh が決めた工程を全部回す', () => {
        expect([...gate.matchAll(/^\s*step (\S+) /gm)].map((m) => m[1])).toEqual(STEPS);
    });

    it('gate.sh は工程を回す部品を読み、自前の step を持たない', () => {
        expect(gate).toContain('. scripts/lib/gate-step.sh');
        expect(gate).not.toMatch(/^\s*step\s*\(\)/m);
    });

    it('Node の版を、最初の工程より前に見る', () => {
        const check = gate.indexOf('check_node_major .nvmrc');
        expect(check).toBeGreaterThan(-1);
        expect(check).toBeLessThan(gate.search(/^\s*step /m));
    });

    it('手元では、最初の工程より前にマシン全体の列に並び、通過したら記録する（docs/worktree.md）', () => {
        const lock = gate.indexOf('single_run_lock "$SINGLE_RUN_HEAVY"');
        const trap = gate.search(/^trap 'stop_lanes/m);
        expect(lock).toBeGreaterThan(-1);
        // レーンの trap より前に取る（取った後の INT / TERM は stop_lanes が抜け、抜けるときにロックが外れる）。
        expect(lock).toBeLessThan(trap);
        expect(gate.indexOf('gate_pass_covers')).toBeLessThan(lock);
        expect(gate.indexOf('gate_pass_record')).toBeGreaterThan(gate.search(/^\s*step /m));
    });

    it('push の前のフックは gate.sh を呼ぶ1行だけで、commit の前のフックは置かない', () => {
        expect(commandLines('.husky/pre-push')).toEqual(['bash scripts/gate.sh --hook "$@"']);
        expect(
            existsSync(join(REPO_ROOT, '.husky/pre-commit')),
            'commit のたびに整形を走らせない（docs/testing.md）',
        ).toBe(false);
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
