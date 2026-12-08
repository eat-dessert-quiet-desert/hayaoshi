import inertia from '@inertiajs/vite';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import laravel from 'laravel-vite-plugin';
import { defineConfig, lazyPlugins } from 'vite-plus';
import { heavyLock } from './scripts/lib/heavy-lock.ts';

/**
 * テストの層は拡張子だけで決める（置き場で迷わせない。docs/testing.md）。
 *
 *   `*.test.ts`        … node（道具のロジックと走査テスト）。`pnpm test`
 *   `*.shell.test.ts`  … フック・ゲート・worktree のスクリプトをシェルごと起こすもの。`pnpm test:shell`
 *   `*_test.go`        … アプリ（Go）。`pnpm test:go`（vitest は拾わない）
 */
const SHELL = Boolean(process.env.VITEST_SHELL);

/**
 * どの層からも外すもの。vitest の glob は `.` で始まるディレクトリにも入るので、
 * タスクごとの worktree（別ブランチの丸ごとの写し）を外さないと他人のテストまで走る。
 */
const TEST_EXCLUDE = [
    '**/node_modules/**',
    '.claude/worktrees/**',
    'scratch/**',
    '.playwright-mcp/**',
    'public/**',
    'storage/**',
];

export default defineConfig({
    lint: {
        ignorePatterns: [
            'public/**',
            'bootstrap/ssr/**',
            'storage/**',
            'scratch/**',
            '.claude/worktrees/**',
            '.playwright-mcp/**',
        ],
        options: { denyWarnings: true, typeAware: true, typeCheck: true },
    },
    fmt: {
        printWidth: 120,
        tabWidth: 4,
        singleQuote: true,
        ignorePatterns: ['**/*.md', 'resources/views/**', 'scratch/**', '.claude/worktrees/**', '.playwright-mcp/**'],
    },
    plugins: lazyPlugins(() => [
        // laravel-vite-plugin は CI で dev サーバーを起こすと止める。vitest も dev サーバーを起こすが、道具のテストには要らないので外す。
        ...(process.env.VITEST
            ? []
            : [
                  laravel({
                      input: ['resources/css/app.css', 'resources/js/app.tsx'],
                      refresh: false,
                      detectTls: false,
                  }),
              ]),
        inertia(),
        react(),
        tailwindcss(),
        // 手元では、走らせるテストが1本でもあれば品質ゲートと同じ列に並ぶ（scripts/lib/heavy-lock.ts）。
        heavyLock(),
    ]),
    server: {
        host: 'localhost',
        // worktree の除外はこの作業場所から見た位置で書く。`**/.claude/worktrees/**` だと、worktree の中で起こした
        // dev サーバーが自分のファイル全部を見なくなり、直しても画面に反映されない。
        watch: { ignored: ['**/storage/**', `${import.meta.dirname}/.claude/worktrees/**`] },
    },
    test: {
        // 日付の不具合を手元の時刻帯で見逃さない。
        env: { TZ: 'UTC' },
        // 手元は本数で絞る（ゲートの中で他のレーンと同時に走るため）。CI は絞らない。
        maxWorkers: process.env.CI ? '100%' : 4,
        projects: [
            {
                extends: true,
                test: { name: 'node', include: ['**/*.test.ts'], exclude: [...TEST_EXCLUDE, '**/*.shell.test.ts'] },
            },
            ...(process.env.BROWSER_TEST_URL
                ? [{ extends: true, test: { name: 'browser', include: ['**/*.test.tsx'], exclude: TEST_EXCLUDE } }]
                : []),
            ...(SHELL
                ? [{ extends: true, test: { name: 'shell', include: ['**/*.shell.test.ts'], exclude: TEST_EXCLUDE } }]
                : []),
        ],
    },
});
