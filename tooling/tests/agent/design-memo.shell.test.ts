/**
 * 設計メモのフック（.claude/hooks/checks/design-memo.ts）を、一時リポジトリで「重い判断 × リンクあり／なし」の行列で回す。
 * このリポジトリ自身の差分には当てない（ブランチの中身で結果が変わるため）。読み取りの細部は design-memo.test.ts。
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vite-plus/test';
import { designMemoCheck } from '../../../.claude/hooks/checks/design-memo.ts';
import { commandsOf } from '../../../.claude/hooks/lib/shell.ts';
import { CHILD_TIMEOUT_MS, childEnv } from '../../testing/child-env.ts';
import { hookOutput, runHook } from './helpers.ts';

const REPO = realpathSync(mkdtempSync(join(tmpdir(), 'hayaoshi-design-memo-')));
afterAll(() => rmSync(REPO, { recursive: true, force: true }));

function git(...args: string[]): string {
    return execFileSync('git', ['-C', REPO, '-c', 'user.name=t', '-c', 'user.email=t@example.com', ...args], {
        env: childEnv(),
        encoding: 'utf8',
        timeout: CHILD_TIMEOUT_MS,
    }).trim();
}

function put(rel: string, text: string): void {
    mkdirSync(join(REPO, rel, '..'), { recursive: true });
    writeFileSync(join(REPO, rel), text);
}

const pkg = (deps: Record<string, string>) => JSON.stringify({ name: 'x', dependencies: deps }, null, 2) + '\n';
const goMod = (...requires: string[]) =>
    ['module app', '', 'go 1.27', '', 'require (', ...requires, ')', ''].join('\n');
const migration = (fn: string, body: string) =>
    `package migrations\n\nfunc ${fn}(ctx context.Context) error {\n\t${body}\n}\n`;

beforeAll(() => {
    execFileSync('git', ['init', '-q', '-b', 'main', REPO], { env: childEnv(), timeout: CHILD_TIMEOUT_MS });
    put('package.json', pkg({ a: '1.0.0' }));
    put('go.mod', goMod('\tgo.laravel.com v0.2.0'));
    put(
        'database/migrations/0001_create_items_table.go',
        migration('createItemsTable', 'return schema.Create(ctx, "items", func(t *schema.Blueprint) { t.ID() })'),
    );
    put('main.go', 'package main\n');
    put('handlers/items.go', 'package handlers\n');
    git('add', '.');
    git('commit', '-q', '-m', 'init');
    // 向け先は origin/main を見る。bare を立てずに ref だけ作る。
    git('update-ref', 'refs/remotes/origin/main', 'main');
});

/** `main` から切ったブランチに1つ変更を積む。 */
function branch(name: string, change: () => void, message = name): void {
    git('switch', '-q', '-C', name, 'main');
    change();
    git('add', '.');
    git('commit', '-q', '-m', message);
}

const LINK = 'https://github.com/o/r/issues/1#issuecomment-123';

function denial(command: string): string | undefined {
    return designMemoCheck({ tool: 'Bash', toolInput: { command }, cwd: REPO, commands: commandsOf(command) });
}

const HEAVY: readonly (readonly [string, () => void])[] = [
    ['新しい依存', () => put('package.json', pkg({ a: '1.0.0', b: '2.0.0' }))],
    ['新しい依存', () => put('go.mod', goMod('\tgo.laravel.com v0.2.0', '\texample.com/x v1.0.0'))],
    [
        '新しいテーブル',
        () =>
            put(
                'database/migrations/0002_create_rooms_table.go',
                migration(
                    'createRoomsTable',
                    'return schema.Create(ctx, "rooms", func(t *schema.Blueprint) { t.ID() })',
                ),
            ),
    ],
    ['新しい層', () => put('buzz/accept.go', 'package buzz\n')],
];

const LIGHT: readonly (readonly [string, () => void])[] = [
    ['依存の版を上げただけ', () => put('package.json', pkg({ a: '1.1.0' }))],
    [
        'Go の依存の版を上げ、indirect が増えた',
        () => put('go.mod', goMod('\tgo.laravel.com v0.3.0', '\texample.com/y v1.0.0 // indirect')),
    ],
    ['既存の層にファイルを足した', () => put('handlers/rooms.go', 'package handlers\n')],
    ['ドットで始まるディレクトリを足した', () => put('.github/x.yml', 'x: 1\n')],
    [
        'テーブルを変えただけ',
        () =>
            put(
                'database/migrations/0002_add_n_to_items.go',
                migration(
                    'addNToItems',
                    'return schema.Table(ctx, "items", func(t *schema.Blueprint) { t.Integer("n") })',
                ),
            ),
    ],
];

describe('重い判断を含む PR', () => {
    it.each(HEAVY.map(([name, change], i) => [name, change, i] as const))(
        '%s: リンクが無ければ止め、あれば通す',
        (name, change, i) => {
            branch(`heavy-${String(i)}`, change);
            expect(denial('gh pr create --title t --body "Closes #1"')).toContain(name);
            expect(denial(`gh pr create --title t --body "設計メモ: ${LINK}"`)).toBeUndefined();
        },
    );

    it('--fill はコミットのメッセージを本文として読む', () => {
        branch('fill-without', HEAVY[0]?.[1] ?? (() => undefined));
        expect(denial('gh pr create --fill')).toBeTypeOf('string');
        branch('fill-with', HEAVY[0]?.[1] ?? (() => undefined), `依存を足す\n\n${LINK}`);
        expect(denial('gh pr create --fill')).toBeUndefined();
    });
});

describe('黙って通すもの', () => {
    it.each(LIGHT.map(([name, change], i) => [name, change, i] as const))('%s', (_name, change, i) => {
        branch(`light-${String(i)}`, change);
        expect(denial('gh pr create --title t --body "Closes #1"')).toBeUndefined();
    });

    it('比べる先が無い・本文が読めないときは素通り', () => {
        branch('unknown', HEAVY[0]?.[1] ?? (() => undefined));
        expect(denial('gh pr create --base nothing --body "x"')).toBeUndefined();
        expect(denial('gh pr create --body-file missing.md')).toBeUndefined();
    });

    it('gh pr create でなければ git を見ない', () => {
        branch('other', HEAVY[0]?.[1] ?? (() => undefined));
        expect(denial('gh pr view 1')).toBeUndefined();
    });
});

describe('入口（run.sh → pre-tool-use.ts）', () => {
    it('一時リポジトリの cwd で止める', () => {
        branch('entry', HEAVY[3]?.[1] ?? (() => undefined));
        const { stdout, status } = runHook({
            tool_name: 'Bash',
            tool_input: { command: 'gh pr create --title t --body "Closes #1"' },
            cwd: REPO,
        });
        expect(status).toBe(0);
        expect(hookOutput(stdout).hookSpecificOutput?.permissionDecisionReason).toContain('buzz');
    });
});
