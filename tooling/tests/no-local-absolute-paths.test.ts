/**
 * 手元のマシンの絶対パス（ユーザー名の入ったホームディレクトリ）と、ホームの下のフォルダ構成をコミットしない。
 *
 * 書いた本人の PC でしか意味を持たず、public なリポジトリではユーザー名や手元のフォルダ名まで出る。
 * リポジトリの中は頂点からの相対パスで書く。ホームの下は道具の標準の置き場（`~/.claude` などドットで始まるもの・
 * `~/Library`）だけ書き、手元のフォルダ構成（`~/` の直後が英数字のもの）は書かない。手元の置き場そのものはエージェントのメモリへ。
 * ユーザー名の位置を `...` にした説明文（`/Users/...`）と、省略の `~/…` は許す。
 */
import { describe, expect, it } from 'vite-plus/test';
import { lineOf, trackedTextFiles } from '../testing/sources.ts';

const LOCAL_ABS_PATH = /(?<![\w./~-])\/(?:Users|home)\/[A-Za-z0-9_-][A-Za-z0-9._-]*|(?<!\w)[A-Za-z]:\\Users\\/;

/** ホームの下の手元のフォルダ。`~/` の直後が英数字のもの。`~/Library`（OS の標準の置き場）だけは許す。 */
const HOME_FOLDER = /(?<![\w/~.-])~\/(?!Library(?![\w.-]))[A-Za-z0-9][A-Za-z0-9._-]*/;

/** 見本を持つこのテスト自身だけを外す。ほかを足さない。 */
const SELF = 'tooling/tests/no-local-absolute-paths.test.ts';

export function localPathOffenders(files: readonly { rel: string; text: string }[]): string[] {
    return files.flatMap(({ rel, text }) =>
        [LOCAL_ABS_PATH, HOME_FOLDER].flatMap((re) => {
            const found = re.exec(text);
            return found ? [`${rel}:${lineOf(text, found.index)}（${found[0]}）`] : [];
        }),
    );
}

const one = (text: string) => localPathOffenders([{ rel: 'x', text }]);

describe('手元の絶対パスとフォルダ構成をコミットしない', () => {
    const files = trackedTextFiles({ exclude: [SELF] });

    it('走査が空振りしていない', () => {
        expect(files.length).toBeGreaterThan(50);
        expect(localPathOffenders([{ rel: 'a.md', text: 'x\n/Users/someone/dev/app' }])).toEqual([
            'a.md:2（/Users/someone）',
        ]);
        expect(localPathOffenders([{ rel: 'a.md', text: 'x\n`~/dev/app` に置く' }])).toEqual(['a.md:2（~/dev）']);
        for (const sample of ['/home/someone/work', 'C:\\Users\\someone', '~/work/app', '~/src', 'cd ~/Projects2/x']) {
            expect(one(sample), sample).toHaveLength(1);
        }
        // 許すもの: 語中のパス・説明文・道具の標準の置き場・`~/Library`・省略。
        for (const allowed of [
            'Admin/Users/Edit',
            '`/Users/...` のように書かない',
            '~/.claude/settings.json',
            '~/.codex/sessions/',
            '~/Library/Caches',
            '`~/…` と省く',
            '`~/<フォルダ>/` の形',
            'https://example.com/~/app',
            '[\\w.@~/-]',
        ]) {
            expect(one(allowed), allowed).toEqual([]);
        }
    });

    it('コード・コメント・ドキュメントに手元の絶対パスとフォルダ構成が無い', () => {
        expect(
            localPathOffenders(files),
            '手元の絶対パスかホームの下のフォルダ構成が入っている。リポジトリの中は頂点からの相対パスで書く。ホームの下は道具の標準の置き場（`~/.claude` など）だけ書き、手元のフォルダ構成は書かない',
        ).toEqual([]);
    });
});
