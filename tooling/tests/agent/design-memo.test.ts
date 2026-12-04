/**
 * 設計メモのフック（.claude/hooks/checks/design-memo.ts）の、git を起こさない部分。
 * 「重い判断 × リンクあり／なし」を一時リポジトリで回すのは design-memo.shell.test.ts。
 */
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vite-plus/test';
import {
    addedDependencies,
    addedGoModules,
    addedLayers,
    addedTables,
    readPrCreate,
} from '../../../.claude/hooks/checks/design-memo.ts';
import { commandsOf } from '../../../.claude/hooks/lib/shell.ts';

const DIR = mkdtempSync(join(tmpdir(), 'hayaoshi-design-memo-'));
writeFileSync(join(DIR, 'body.md'), '## 設計メモ\n\nhttps://github.com/o/r/issues/1#issuecomment-9\n');
afterAll(() => rmSync(DIR, { recursive: true, force: true }));

const read = (command: string, cwd = DIR) => readPrCreate(commandsOf(command) ?? [], cwd);

describe('本文の渡し方を全部読む', () => {
    it.each([
        ['直書き', 'gh pr create --title t --body "x #issuecomment-1"', 'x #issuecomment-1'],
        ['直書き（=）', 'gh pr create --body=y', 'y'],
        ['短いフラグ', 'gh pr create -b z', 'z'],
        ['ファイル', 'gh pr create --body-file body.md', '#issuecomment-9'],
        ['ファイル（cd の後）', `cd ${DIR} && gh pr create -F body.md`, '#issuecomment-9'],
        ['ヒアドキュメント', "gh pr create --body-file - <<'EOF'\nh #issuecomment-2\nEOF", 'h #issuecomment-2'],
        ['コマンド置換', `gh pr create --body "$(cat <<'EOF'\nc #issuecomment-3\nEOF\n)"`, 'c #issuecomment-3'],
    ])('%s', (_, command, expected) => {
        expect(read(command, _ === 'ファイル（cd の後）' ? tmpdir() : DIR)?.body).toContain(expected);
    });

    it('読めない本文は undefined（素通りの合図）', () => {
        expect(read('gh pr create --body-file missing.md')?.body).toBeUndefined();
        expect(read('cat b.md | gh pr create --body-file -')?.body).toBeUndefined();
    });

    it('向け先と --fill を読む', () => {
        expect(read('gh pr create --base release --fill')).toMatchObject({ base: 'release', fill: true });
        expect(read('gh pr create -B dev -H feat/1-x --body x')).toMatchObject({ base: 'dev', head: 'feat/1-x' });
    });

    it('gh pr create でなければ undefined', () => {
        expect(read('gh pr view 1')).toBeUndefined();
        expect(read('echo "gh pr create --body x"')).toBeUndefined();
    });
});

describe('重い判断の線', () => {
    const pkg = (deps: Record<string, string>, dev: Record<string, string> = {}) =>
        JSON.stringify({ dependencies: deps, devDependencies: dev });

    it('依存の名前が増えたときだけ数える（版の上げ下げは数えない）', () => {
        expect(addedDependencies(pkg({ a: '1' }), pkg({ a: '2' }))).toEqual([]);
        expect(addedDependencies(pkg({ a: '1' }), pkg({ a: '1' }, { b: '1' }))).toEqual(['b']);
        expect(addedDependencies(pkg({ a: '1', b: '1' }), pkg({ a: '1' }))).toEqual([]);
    });

    it('package.json が壊れていれば undefined（素通り）', () => {
        expect(addedDependencies(pkg({}), '{')).toBeUndefined();
        expect(addedDependencies('{', pkg({}))).toBeUndefined();
    });

    it('go.mod の直接の require が増えたときだけ数える（版の上げ下げと indirect は数えない）', () => {
        const mod = (...lines: string[]) =>
            ['module app', '', 'go 1.27', '', 'require (', ...lines, ')', ''].join('\n');
        const base = mod('\tgo.laravel.com v0.2.0');
        expect(addedGoModules(base, mod('\tgo.laravel.com v0.3.0'))).toEqual([]);
        expect(addedGoModules(base, mod('\tgo.laravel.com v0.2.0', '\texample.com/x v1.0.0'))).toEqual([
            'example.com/x',
        ]);
        expect(addedGoModules(base, mod('\tgo.laravel.com v0.2.0', '\texample.com/y v1.0.0 // indirect'))).toEqual([]);
        expect(addedGoModules(base, `${base}\nrequire example.com/z v0.1.0\n`)).toEqual(['example.com/z']);
        expect(addedGoModules(undefined, base)).toEqual(['go.laravel.com']);
        expect(addedGoModules(base, undefined)).toBeUndefined();
    });

    it('足した schema.Create だけを拾う（Go のマイグレーション）', () => {
        const diff = [
            '+++ b/database/migrations/0002_create_rooms_table.go',
            '+\terr := schema.Create(ctx, "rooms", func(table *schema.Blueprint) {',
            '+\treturn schema.Create(ctx,"buzzes", func(table *schema.Blueprint) {',
            '-\terr := schema.Create(ctx, "old", func(table *schema.Blueprint) {',
            '+\treturn schema.Table(ctx, "rooms", func(table *schema.Blueprint) {',
            '+\t// schema.Create(ctx, "in_comment", nil)',
        ].join('\n');
        expect(addedTables(diff)).toEqual(['rooms', 'buzzes']);
    });

    it('足した CREATE TABLE だけを拾う', () => {
        const diff = [
            '+++ b/migrations/0002.sql',
            '+CREATE TABLE IF NOT EXISTS items (id TEXT);',
            '+create table `answers` (id text);',
            '-CREATE TABLE old (id TEXT);',
            '+ALTER TABLE items ADD COLUMN n INTEGER;',
            '+-- CREATE TABLE in a comment',
        ].join('\n');
        expect(addedTables(diff)).toEqual(['items', 'answers']);
    });

    it('根の直下に増えたディレクトリを拾う（ドットで始まるものは数えない）', () => {
        expect(addedLayers(['handlers', 'models'], ['buzz', 'handlers', 'models'])).toEqual(['buzz']);
        expect(addedLayers(['handlers'], ['.github', 'handlers'])).toEqual([]);
        expect(addedLayers(['handlers'], ['handlers'])).toEqual([]);
    });
});
