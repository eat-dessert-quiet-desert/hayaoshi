/**
 * 重い判断（新しい依存・新しいテーブル・新しい層）を含む PR を、設計メモへのリンク無しで作らせない。
 *
 * なぜ要るか: 重い判断は、設計メモを issue にコメントして人の承認を取ってから実装する（docs/design-memo.md）。
 * 止まって承認を待った跡は issue のコメントにしか残らないので、PR 本文にそのリンク（`#issuecomment-`）があるかだけを見る。
 * 画面・汎用処理など、機械で線を引けない対象は skill `start` の手順と PR テンプレートの節が持つ（ここでは見ない）。
 *
 * **重い判断の線はここの1箇所が持つ**（`heavyChanges`）。変えるときは docs/design-memo.md の表と tooling/tests/agent/design-memo.* を一緒に直す。
 *
 *   新しい依存 … `package.json` の依存の名前か、`go.mod` の直接の require（`// indirect` でないもの）が増えた
 *   新しいテーブル … `database/migrations/*.go` に `schema.Create(ctx, "<名前>"` が増えた（`*.sql` の `CREATE TABLE` も数える）
 *   新しい層 … リポジトリの根に、ドットで始まらないディレクトリが増えた（Laravel Go は根の直下で層を割る）
 *
 * 判定できないとき（git が無い・比べる先が無い・本文が読めない・package.json が壊れている）は素通りする。
 * `gh pr create` のときだけ git を起こす（他のコマンドでは何もしないので、Bash のたびに重くならない）。
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { verbOf, type SimpleCommand } from '../lib/shell.ts';
import type { Check } from '../lib/types.ts';

/** 設計メモ（issue のコメント）へのリンク。 */
const MEMO_LINK = /#issuecomment-\d+/;
/** 依存の名前を数える欄。 */
const DEP_FIELDS = ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies'] as const;
/** git を待つ上限。超えたら判定できないとして素通り。 */
const GIT_TIMEOUT_MS = 3_000;

export interface HeavyChanges {
    readonly dependencies: readonly string[];
    readonly tables: readonly string[];
    readonly layers: readonly string[];
}

/** `gh pr create` の読み取った中身。本文が読めなければ `body` は `undefined`。 */
export interface PrCreate {
    readonly dir: string;
    readonly base: string;
    readonly head: string | undefined;
    readonly body: string | undefined;
    /** `--fill` 系（本文をコミットのメッセージから作る）。 */
    readonly fill: boolean;
}

/** `head` にあって `base` に無い依存の名前。どちらかが読めなければ `undefined`。 */
export function addedDependencies(base: string | undefined, head: string | undefined): string[] | undefined {
    const before = depNames(base);
    const after = depNames(head);
    if (after === undefined) return undefined;
    if (before === undefined) return base === undefined ? [...after] : undefined;
    return [...after].filter((name) => !before.has(name)).sort();
}

function depNames(pkg: string | undefined): Set<string> | undefined {
    if (pkg === undefined) return undefined;
    let parsed: unknown;
    try {
        parsed = JSON.parse(pkg);
    } catch {
        return undefined;
    }
    if (!isObject(parsed)) return undefined;
    return new Set(DEP_FIELDS.flatMap((field) => Object.keys(isObject(parsed[field]) ? parsed[field] : {})));
}

function isObject(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * `head` の go.mod にあって `base` に無い、直接の require のモジュール。head が読めなければ `undefined`。
 * `// indirect` は数えない（直接の依存の版を上げただけで増えることがあり、選んだ依存ではない）。
 */
export function addedGoModules(base: string | undefined, head: string | undefined): string[] | undefined {
    if (head === undefined) return undefined;
    const before = goModules(base ?? '');
    return [...goModules(head)].filter((name) => !before.has(name)).sort();
}

function goModules(mod: string): Set<string> {
    const names = new Set<string>();
    let block = false;
    for (const raw of mod.split('\n')) {
        if (/\/\/\s*indirect\b/.test(raw)) continue;
        const line = raw.replace(/\/\/.*$/, '').trim();
        if (/^require\s*\($/.test(line)) block = true;
        else if (block && line === ')') block = false;
        else {
            const m = block ? /^(\S+)\s+v\S+/.exec(line) : /^require\s+(\S+)\s+v\S+/.exec(line);
            if (m?.[1]) names.add(m[1]);
        }
    }
    return names;
}

/** `git diff --unified=0` の出力から、足したテーブル（Go の `schema.Create` と SQL の `CREATE TABLE`）の名前。 */
export function addedTables(diff: string): string[] {
    const tables: string[] = [];
    for (const line of diff.split('\n')) {
        if (!line.startsWith('+') || line.startsWith('+++')) continue;
        const body = line.slice(1);
        if (/^\s*(\/\/|--)/.test(body)) continue;
        const go = /\bschema\.Create\(\s*\w+\s*,\s*"([^"]+)"/.exec(body);
        const sql = /^\s*create\s+(?:temp(?:orary)?\s+)?table\s+(?:if\s+not\s+exists\s+)?([`"[]?[\w.]+[`"\]]?)/i.exec(
            body,
        );
        const name = go?.[1] ?? sql?.[1];
        if (name) tables.push(name.replace(/[`"[\]]/g, ''));
    }
    return tables;
}

/** `head` にあって `base` に無い、根の直下のディレクトリ（ドットで始まるものは道具の置き場なので数えない）。 */
export function addedLayers(base: readonly string[], head: readonly string[]): string[] {
    const before = new Set(base);
    return head.filter((dir) => !dir.startsWith('.') && !before.has(dir)).sort();
}

export function isHeavy(changes: HeavyChanges): boolean {
    return changes.dependencies.length + changes.tables.length + changes.layers.length > 0;
}

/** コマンドの並びから `gh pr create` を探して読む。`cd <dir> &&` は追う。無ければ `undefined`。 */
export function readPrCreate(commands: readonly SimpleCommand[], cwd: string): PrCreate | undefined {
    let dir = cwd;
    for (const command of commands) {
        const verb = verbOf(command);
        if (verb === 'cd' && command.argv[1] !== undefined) dir = resolve(dir, command.argv[1]);
        if (verb !== 'gh') continue;
        const args = command.argv.slice(1);
        const positional = args.filter((a) => !a.startsWith('-'));
        if (positional[0] !== 'pr' || positional[1] !== 'create') continue;
        return parseCreate(command, args, dir);
    }
    return undefined;
}

function parseCreate(command: SimpleCommand, args: readonly string[], dir: string): PrCreate {
    let base = 'main';
    let head: string | undefined;
    let body: string | undefined;
    let fill = false;
    for (let i = 0; i < args.length; i += 1) {
        const arg = args[i] ?? '';
        const eq = arg.indexOf('=');
        const flag = arg.startsWith('--') && eq > 0 ? arg.slice(0, eq) : arg;
        const inline = flag === arg ? undefined : arg.slice(eq + 1);
        const value = (): string | undefined => inline ?? args[++i];
        if (flag === '--base' || flag === '-B') base = value() ?? base;
        else if (flag === '--head' || flag === '-H') head = value();
        else if (flag === '--body' || flag === '-b') body = value();
        else if (flag === '--body-file' || flag === '-F') body = readBodyFile(value(), command, dir);
        else if (flag.startsWith('--fill')) fill = true;
    }
    return { dir, base, head, body, fill };
}

function readBodyFile(path: string | undefined, command: SimpleCommand, dir: string): string | undefined {
    if (path === undefined) return undefined;
    if (path === '-') return command.stdinBodies.length > 0 ? command.stdinBodies.join('\n') : undefined;
    try {
        return readFileSync(resolve(dir, path), 'utf8');
    } catch {
        return undefined;
    }
}

function git(dir: string, ...args: string[]): string | undefined {
    try {
        return execFileSync('git', ['-C', dir, ...args], {
            encoding: 'utf8',
            stdio: ['ignore', 'pipe', 'ignore'],
            timeout: GIT_TIMEOUT_MS,
        });
    } catch {
        return undefined;
    }
}

/** 比べる先（`origin/<base>`、無ければ `<base>`）との分岐点から head までの重い判断。読めなければ `undefined`。 */
export function heavyChanges(pr: PrCreate): { changes: HeavyChanges; range: [string, string] } | undefined {
    const head = pr.head === undefined ? 'HEAD' : resolveRef(pr.dir, pr.head);
    const baseRef = resolveRef(pr.dir, pr.base);
    if (head === undefined || baseRef === undefined) return undefined;
    const mergeBase = git(pr.dir, 'merge-base', baseRef, head)?.trim();
    if (!mergeBase) return undefined;
    const npm = addedDependencies(
        git(pr.dir, 'show', `${mergeBase}:package.json`),
        git(pr.dir, 'show', `${head}:package.json`),
    );
    const goMods = addedGoModules(git(pr.dir, 'show', `${mergeBase}:go.mod`), git(pr.dir, 'show', `${head}:go.mod`));
    const diff = git(
        pr.dir,
        'diff',
        '--unified=0',
        '--no-color',
        mergeBase,
        head,
        '--',
        'database/migrations/*.go',
        '*.sql',
    );
    const layersBefore = git(pr.dir, 'ls-tree', '-d', '--name-only', mergeBase);
    const layersAfter = git(pr.dir, 'ls-tree', '-d', '--name-only', head);
    if (npm === undefined || diff === undefined || layersBefore === undefined || layersAfter === undefined)
        return undefined;
    const dependencies = [...npm, ...(goMods ?? [])];
    const lines = (s: string) => s.split('\n').filter((l) => l !== '');
    return {
        changes: {
            dependencies,
            tables: addedTables(diff),
            layers: addedLayers(lines(layersBefore), lines(layersAfter)),
        },
        range: [mergeBase, head],
    };
}

function resolveRef(dir: string, name: string): string | undefined {
    for (const ref of [`origin/${name}`, name]) {
        const sha = git(dir, 'rev-parse', '--verify', '--quiet', `${ref}^{commit}`)?.trim();
        if (sha) return sha;
    }
    return undefined;
}

function reason(changes: HeavyChanges): string {
    const found = [
        changes.dependencies.length > 0 ? `新しい依存（${changes.dependencies.join('・')}）` : '',
        changes.tables.length > 0 ? `新しいテーブル（${changes.tables.join('・')}）` : '',
        changes.layers.length > 0 ? `新しい層（${changes.layers.join('・')}）` : '',
    ].filter((s) => s !== '');
    return (
        `この PR は重い判断（${found.join('、')}）を含むのに、本文に設計メモへのリンク（issue コメントの URL。` +
        '`#issuecomment-` を含むもの）が無い。issue に `## 設計メモ` をコメントして「設計メモの承認待ちです」と書いて止まり、' +
        '人の承認を取ってから、PR 本文の「設計メモ」の節にそのリンクを書いて作り直す（手順は docs/design-memo.md）。'
    );
}

export const designMemoCheck: Check = ({ commands, cwd }) => {
    const pr = readPrCreate(commands ?? [], cwd);
    if (pr === undefined) return undefined;
    const found = heavyChanges(pr);
    if (found === undefined || !isHeavy(found.changes)) return undefined;
    const body =
        pr.body ?? (pr.fill ? git(pr.dir, 'log', '--format=%B', `${found.range[0]}..${found.range[1]}`) : undefined);
    if (body === undefined || MEMO_LINK.test(body)) return undefined;
    return reason(found.changes);
};
