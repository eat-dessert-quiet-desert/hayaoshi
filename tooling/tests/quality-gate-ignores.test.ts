/**
 * 品質ゲートの道具（tsc・Vite Plus の lint と fmt・vitest・go）が、使い捨ての作業ディレクトリを揃って無視することを固定する。
 *
 * 真実源は `.gitignore` の「根から・末尾 / 付き」のディレクトリ。そこに1行足したら全部の道具が無視すべき、という規約にして、
 * 書き漏らしをここで落とす。tsc は exclude、Vite Plus は `lint` / `fmt` の ignorePatterns、vitest は exclude で持つ。
 * go のツールはドットで始まるディレクトリを自分で飛ばすが、`scratch/` のような名前は飛ばさないので、Go のファイルを置かない場所に限る。
 * 漏れると、手元の使い捨てのスクリプトや別の worktree の写しで、手元のゲートだけが落ちる。
 */
import { describe, expect, it } from 'vite-plus/test';
import viteConfig from '../../vite.config.ts';
import { readSource, WORKTREES_DIR } from '../testing/sources.ts';

/**
 * 道具ごとに個別に扱うと確かめた生成物。ここへ入れたものはこのテストの対象にしない。
 * 「生成物だから」で足さない（どの道具も自力では無視しないものを入れると、そこで黙って漏れる）。
 */
const BUILD_OUTPUT_DIRS: Record<string, string> = {
    node_modules: '全部の道具が既定で無視する',
    '.vite': 'Vite の作業用。中に検査対象の拡張子を置かない',
    'public/build': 'vp build の出力。public/ ごと lint・fmt・テストから外してある',
    'bootstrap/ssr': 'SSR のビルド出力。lint から外し、tsconfig の exclude にある',
    'storage/framework/air': 'air の作業用。storage/ ごと外してある',
    'storage/framework/air-queue': 'air の作業用。storage/ ごと外してある',
};

const gitignoreDirs = () =>
    readSource('.gitignore')
        .split('\n')
        .map((line) => line.trim())
        .filter((line) => line.startsWith('/') && line.endsWith('/') && !line.includes('*'))
        .map((line) => line.replace(/^\/+/, '').replace(/\/+$/, ''))
        .filter((dir) => !(dir in BUILD_OUTPUT_DIRS));

const DIRS = [...new Set(gitignoreDirs())];

const stripGlob = (pattern: string) =>
    pattern
        .replace(/^\.\//, '')
        .replace(/\/(\*\*\/\*|\*\*|\*)$/, '')
        .replace(/\/+$/, '');

describe('品質ゲートの除外（使い捨ての作業ディレクトリ）', () => {
    it('.gitignore から対象を拾えている', () => {
        expect(DIRS).toContain('scratch');
        expect(DIRS).toContain(WORKTREES_DIR);
    });

    it.each(DIRS)('tsc が %s を型検査しない', (dir) => {
        const exclude = (JSON.parse(readSource('tsconfig.json')) as { exclude?: string[] }).exclude ?? [];
        expect(
            exclude.map(stripGlob),
            `tsconfig.json の exclude に "${dir}" が無い（tsc は .gitignore を読まない）`,
        ).toContain(dir);
    });

    it.each(DIRS)('Vite Plus の lint と fmt が %s を見ない', (dir) => {
        const lint = (viteConfig.lint?.ignorePatterns ?? []).map(stripGlob);
        const fmt = (viteConfig.fmt?.ignorePatterns ?? []).map(stripGlob);
        expect(lint, `vite.config.ts の lint.ignorePatterns に "${dir}/**" が無い`).toContain(dir);
        expect(fmt, `vite.config.ts の fmt.ignorePatterns に "${dir}/**" が無い`).toContain(dir);
    });

    it.each(DIRS)('vitest の全部の層が %s のテストを拾わない', (dir) => {
        const projects = (viteConfig.test?.projects ?? []) as { test?: { name?: string; exclude?: string[] } }[];
        expect(projects).not.toEqual([]);
        for (const project of projects) {
            expect(
                (project.test?.exclude ?? []).map(stripGlob),
                `vite.config.ts の test の ${project.test?.name} の exclude に "${dir}" が無い（vitest の glob は . で始まるディレクトリにも入る）`,
            ).toContain(dir);
        }
    });
});
