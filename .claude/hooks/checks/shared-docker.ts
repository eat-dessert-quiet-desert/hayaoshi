/**
 * 自分の作業場所に絞れていない Docker の後片づけを止める。
 *
 * なぜ要るか: Docker のデーモンはマシンに1つで、全 worktree と人の作業が同じコンテナ・ボリュームを見る。
 * `docker stop $(docker ps -q)`・`docker rm -f <名前>`・`docker system prune` は、別の worktree で動いている
 * アプリや、人が画面を確かめているコンテナまで落とす（ボリュームの prune は手元のデータを消す）。
 *
 * 通すもの: compose のプロジェクトを作業場所の中から指す操作（`docker compose up/down/logs/ps …`）。
 * compose のプロジェクト名は既定でディレクトリ名なので、worktree の中で叩けばその worktree の分だけに効く。
 * 止めるもの:
 *   - コンテナ・ボリューム・ネットワーク・イメージを名前や ID で直に止める／消す／掃除するもの
 *   - `docker compose -p <名前>`・`--project-name`（別のプロジェクトを指せる）
 *   - 本体のクローンでの `docker compose down`（本体は全員の足場で、人が動かしているかもしれない）
 * 読むだけのもの（`docker ps`・`docker logs`・`docker compose ps` など）は通す。
 */
import { workTreeOf } from '../lib/repo.ts';
import { verbOf } from '../lib/shell.ts';
import type { Check } from '../lib/types.ts';

/** `docker <サブコマンド>` のうち、他人のものまで止める・消すもの。 */
const DIRECT = new Set(['stop', 'kill', 'rm', 'rmi', 'restart', 'pause']);
/** `docker <対象> <操作>` の形で、止める・消す・掃除するもの。 */
const MANAGED = new Set(['container', 'volume', 'network', 'image', 'system', 'builder', 'buildx']);
const DESTRUCTIVE_ACTIONS = new Set(['stop', 'kill', 'rm', 'remove', 'prune', 'restart', 'pause']);
/** 別のプロジェクトを指せる compose のオプション。 */
const PROJECT_FLAGS = new Set(['-p', '--project-name']);

const reason = (what: string) =>
    `${what} は、別の worktree や人が動かしているコンテナまで止める・消す。` +
    '止めるのは自分の worktree の中で叩く `docker compose down`（プロジェクト名は作業場所のディレクトリ名で分かれる）だけにする。' +
    'それ以外が要るなら、理由を書いて人に頼む。';

export const sharedDockerCheck: Check = ({ commands, cwd }) => {
    for (const command of commands ?? []) {
        if (verbOf(command) !== 'docker') continue;
        const args = command.argv.slice(1);
        const positional = args.filter((a) => !a.startsWith('-'));
        const [sub, action] = positional;
        if (sub === undefined) continue;
        if (DIRECT.has(sub)) return reason(`\`docker ${sub}\``);
        if (MANAGED.has(sub) && action !== undefined && DESTRUCTIVE_ACTIONS.has(action))
            return reason(`\`docker ${sub} ${action}\``);
        if (sub === 'compose') {
            if (args.some((a) => PROJECT_FLAGS.has(a) || a.startsWith('--project-name=')))
                return reason('`docker compose -p`（別のプロジェクトを指せる）');
            const verbs = positional.slice(1);
            if (verbs.includes('down') && workTreeOf(cwd)?.isMainClone !== false)
                return reason('本体のクローンでの `docker compose down`');
            if (verbs.includes('rm') || verbs.includes('kill')) return reason(`\`docker compose ${verbs.join(' ')}\``);
        }
    }
    return undefined;
};
