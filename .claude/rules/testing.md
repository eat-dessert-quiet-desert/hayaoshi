---
paths:
  - "**/*.test.ts"
  - "**/*_test.go"
  - "tooling/testing/**"
  - "vite.config.ts"
  - "scripts/gate.sh"
  - "scripts/lib/**"
  - ".husky/**"
---

# テストと品質ゲート

- 層は拡張子だけで決める（`*.test.ts`＝node・`*.shell.test.ts`＝シェルを起こすもの・`*_test.go`＝アプリ）。置き場で分けない。
- アプリ（Go）のテストは `tests/feature/` に `laraveltest` で書く（skill `testing-laravel-go-apps`）。道具（TypeScript）のテストは `tooling/tests/` に置き、Go の `tests/` と混ぜない。
- 早押しの受付は、二台がほぼ同時に押した場合・前の問題の送信が遅れて届いた場合をテストで固定する（`docs/architecture.md`）。
- ファイルを集めるなら `tooling/testing/sources.ts`（`sourceFiles`・`sourceTexts`・`trackedTextFiles`）、コメントを除くなら `stripComments`。自前で `readdirSync` しない。
- 子プロセスは `childEnv()` で env を作り、同期なら `timeout: CHILD_TIMEOUT_MS` を付ける。
- 走査テストには「空振りしていない」it（件数の下限と、陽性・陰性の見本を検査関数そのものに当てる）を置く。見本を持つテスト自身だけを `SELF` で外す。
- 報告は `相対パス:行（理由）` の配列を `[]` と比べ、直し方を失敗の文に書く。許可リストは理由を値に持たせる。
- ゲートの工程を足すときは `scripts/gate.sh` と `tooling/tests/gate.test.ts` の `STEPS` を一緒に直す。CI のジョブは増やさない。
- 理由と層の表は `docs/testing.md`。
