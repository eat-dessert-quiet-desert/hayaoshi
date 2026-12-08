# hayaoshi

集まりで、各自のスマホを早押しボタンにするサービス。

- 司会者が部屋を作り、画面に QR コードを映す
- 参加者は QR コードを読み、ニックネームだけで入る
- 司会者が口頭で出題し、最初に押した1人が全員の画面に出る。司会者が次の問題へ進める

二台がほぼ同時に押した場合や、前の問題への押下が遅れて届いた場合でも、1つの問題の勝者はちょうど1人になるように受け付ける（[構成](docs/architecture.md#早押しの受付)）。

## 技術

- サーバー: Laravel Go（Go）。DB は SQLite、全員の画面への通知は同梱の WebSocket（Reverb 互換）
- 画面: Inertia ＋ React ＋ TypeScript ＋ Tailwind CSS（Vite Plus）

## 手元で動かす

要るもの: Go 1.27 以上（`go.mod`）、Node 26（`.nvmrc`）、pnpm（`package.json` の `packageManager`）。

```bash
pnpm install
pnpm env:init          # .env を .env.example から作り、APP_KEY を入れる
go run . migrate       # storage/database.sqlite を作る
pnpm dev               # アプリ・キュー・Vite（http://localhost:8000）
```

手元で全工程を確かめるなら `pnpm gate`（型・lint・ビルド・テスト・`go vet`・`gofmt`・Docker のイメージのビルドを CI と同じ順で回す。任意で、PR では CI が必ず回す）。

## Docker で動かす

要るもの: Docker（Compose 付き）だけ。

```bash
docker compose up --build     # http://localhost:8000
docker compose down           # 止める。部屋のデータは残る
docker compose down -v        # データごと消す
```

アプリ・キューのワーカー・WebSocket のサーバーが起き、SQLite のファイルはボリュームに残る。アプリの鍵は最初の起動で作られるので、`.env` は無くても動く。

- **ポートを変える。** `.env` の `SERVER_PORT`（アプリ）と `REVERB_SERVER_PORT`（WebSocket）が公開ポートになる。無ければ 8000 と 8080。
- **スマホから入る。** `.env` の `APP_URL` を、このマシンの LAN のアドレス（例 `http://192.168.0.10:8000`）にして起こし直し、司会者もそのアドレスで開く。QR コードは開いたアドレスで作られる。`APP_URL` に書いたホスト以外からの要求には応えない。

## 開発の決まり

- 進め方とエージェント向けの決まりは [CLAUDE.md](CLAUDE.md)、理由と仕組みは [docs/](docs/README.md)
- 雛形は Laravel Go の公式の雛形から取り込んだ（[ライセンス](docs/licenses/laravel-go-skeleton.md)）
