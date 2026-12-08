# 何をどれで確かめるか

規約は文章ではなく「破ったら落ちる検査」で持ち、PR と merge queue の CI で必ず回す。ここは層の分け方・ゲートの工程・手で流す確認の時機をまとめた1枚。

## テストの層（拡張子だけで決める）

| 拡張子            | 層         | 回し方            | 中身                                                                                 |
| ----------------- | ---------- | ----------------- | ------------------------------------------------------------------------------------ |
| `*_test.go`       | アプリ     | `pnpm test:go`    | Laravel Go のハンドラー・モデル・早押しの受付（`tests/feature/` に `laraveltest`）   |
| `*.test.ts`       | node       | `pnpm test`       | 道具のロジックと走査テスト（ソースを読んで規約違反を落とすもの）。`tooling/tests/` |
| `*.shell.test.ts` | shell      | `pnpm test:shell` | フック・ゲート・worktree のスクリプトをシェルごと起こすもの                          |
| `*.test.tsx`      | 実ブラウザ | まだ無い          | 最初の画面と一緒に入れる（Playwright の Chromium・headless）                         |

- アプリのテストは `go test` で、DB は SQLite のメモリ上（`tests/tests.go` の `DATABASE_URL=sqlite::memory:`）。テストごとに `RefreshDatabase` で作り直す。
- 道具（TypeScript）のテストは Vite Plus の `vp test`（中身は vitest）。全層 `TZ=UTC`。設定は `vite.config.ts` の `test`。
- 走査テストのファイルの集め方は `tooling/testing/sources.ts`、子プロセスの env と打ち切りは `tooling/testing/child-env.ts` の1箇所に寄せる（自前で書くと走査テストが落とす）。
- 各走査テストには「空振りしていない」it（件数の下限と、陽性・陰性の見本）を置く。報告は `相対パス:行（理由）` の配列で、直し方は失敗の文に書く。

## 早押しの受付のテスト

このサービスの中心なので、次の場合を `tests/feature/` で固定する（置き場と理由は `architecture.md`）。

- 二台がほぼ同時に押した → 勝者はちょうど1人
- 前の問題への押下が、次の問題に進んだ後に届いた → 受け付けない
- 再読み込み → いまの問題番号と勝者が返る

同時の押下はゴルーチンで本当に並べて送り、待ち合わせ（`sync.WaitGroup` など）で揃える。`time.Sleep` で順番を作らない（揃わずに通ることがある）。

- 同時の押下のテストは `tests.NewWithoutSharedTransaction` で起こす。`tests.New` はテスト全体を1本のトランザクションに入れ、文を1つずつ流すので、同時に送っても DB の上では競わない（`laravel-go.md`）。
- 同時の押下は2通りで固定する。端末ごとのブラウザから同時に `POST` するもの（部屋ごとのロックと確定の1文の両方を通る）と、押下ごとに別の `buzz.Desk` を使うもの（ロックを共有しないので、確定の1文だけで勝者が1人になることを確かめる。複数プロセスになった場合の形）。
- どちらも問題を進めながら繰り返す。確定を「読んでから書く」に書き換えると落ちることを、実装のときに確かめた。

## 型と lint で落とす書き方

1ファイルで決まる規約は走査テストではなく、型（`tsconfig.json`）と lint（Vite Plus の `vp check`。型情報つき）で落とす。Go は `go vet` と `gofmt`。

- TypeScript の厳格オプション（`noUncheckedIndexedAccess`・`verbatimModuleSyntax` など）は最初から入れた。後から足すオプションで違反が出るなら、ファイルごとの件数を台帳にし、減る一方にする。

## 品質ゲート（`scripts/gate.sh`）

`main` 向けの PR と merge queue で、必須チェック `quality-gate`（CI）が全工程を回す。手元で同じ工程を確かめたいときは `pnpm gate` を叩く（任意。push の前には回さない）。

| レーン | 工程（直列）                         | 分けた理由                                          |
| ------ | ------------------------------------ | --------------------------------------------------- |
| A      | types:check → check → build          | 画面（TypeScript）。check は型情報つきの lint と fmt |
| B      | test → test:shell                    | 道具のテストの層                                    |
| C      | lockfile → go:fmt → go:vet → test:go | アプリ（Go）。lockfile は誰とも競合しない           |
| D      | docker:build                         | `Dockerfile` がイメージを作れること。起こして確かめるところまではしない |

- 最初に Node のメジャー版を `.nvmrc` と比べ、違えば工程を起こす前に落ちる。Go の版は `go.mod` の `go` 行で、足りなければ `GOTOOLCHAIN=auto` が取ってくる。
- `docker:build` は Docker のデーモンが要る。手元で起きていなければその工程だけ落ちる（CI のランナーには入っている）。イメージに名前を付けないので、残るのはビルドのキャッシュだけ。
- 手元ではゲート全体を、ほかの worktree の重い工程と同じ列に並ばせる（理由は `worktree.md`）。
- 先に落ちた工程で打ち切らず、落ちた工程のログだけをまとめて出す。
- テストのワーカーは手元 4 本・CI は絞らない。

## 手で流す確認

画面を変えた回は、headless のブラウザでスマホの縦画面（390×844 と、小さい 390×600）を開き、PR テンプレートの「画面」の項目を見る。見終えたらブラウザを閉じる。スクショはコミットしない。

## 決めたこと

- **commit の前のフックは置かない。** 整形の自動修正（lint-staged）は退避を `git stash` に積むが、stash は全 worktree で共有している（別の場所の pop が他人の退避を当てる）。整形は `pnpm check:fix` と `gofmt -w` を手で叩き、CI の `quality-gate` で落とす。
- **道具のテストは `tooling/tests/` に置く。** Go の `tests/` パッケージ（雛形の置き場）と混ぜると、どちらの道具が拾うかで迷う。
- **走査テストを別の層（`isolate: false`）に分けない。** 本数が少なく、分けても速くならない。数百本になって遅くなったら分ける。
- **shell の層はゲートで毎回全部回す。** 本数が少ない。
- **push の前にゲートを回さない。** 必須の検査は CI の `quality-gate` が持ち、手元で同じ工程を回し直しても PR で同じ工程がもう一度走るだけになる。push のフックで回すと、SSH の接続を開いたまま待たせて push が届かないことがあり、それを避ける通過の記録も要った。手元で先に確かめたいときは `pnpm gate` か1工程（`pnpm test:go` など）を叩く。
