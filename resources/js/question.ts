import { router, usePage, usePoll } from '@inertiajs/react';
import { useLayoutEffect, useState } from 'react';

export interface Question {
    questionNo: number;
    winner: string | null;
}

/**
 * 画面に出すのは、これまでに見た中でいちばん新しい状態。
 *
 * 配信は届く順が保証されない（勝者の配信が「次の問題へ」の配信より後に届くことがある）。部屋の状態は
 * 「問題番号は増えるだけ・同じ問題の勝者は決まったら変わらない」ので、古い問題番号と、同じ問題で勝者を
 * 消す・替えるものは捨てる。
 */
export function newest(shown: Question, incoming: Question): Question {
    if (incoming.questionNo > shown.questionNo) return incoming;
    if (incoming.questionNo === shown.questionNo && shown.winner === null && incoming.winner !== null) return incoming;
    return shown;
}

function questionIn(payload: unknown): Question | undefined {
    if (typeof payload !== 'object' || payload === null || !('question_no' in payload) || !('winner' in payload))
        return;
    const { question_no: questionNo, winner } = payload;
    if (
        typeof questionNo === 'number' &&
        Number.isSafeInteger(questionNo) &&
        questionNo > 0 &&
        (winner === null || typeof winner === 'string')
    ) {
        return { questionNo, winner };
    }
    return undefined;
}

export function useNewestQuestion(questionNo: number, winner: string | null): Question {
    const { roomChannel } = usePage<{ roomChannel: string }>().props;
    const [shown, setShown] = useState({ roomChannel, question: { questionNo, winner } });
    const incoming = { questionNo, winner };
    const next = shown.roomChannel === roomChannel ? newest(shown.question, incoming) : incoming;
    if (next !== shown.question) setShown({ roomChannel, question: next });

    useLayoutEffect(() => {
        // Compare each delivery before Inertia combines writes to the same props.
        let latest = next;
        return router.on('live', ({ detail }) => {
            if (detail.channel.name !== roomChannel || detail.event !== 'QuestionChanged') return;
            const change = questionIn(detail.payload);
            if (!change || newest(latest, change) === latest) return false;
            latest = change;
            setShown({ roomChannel, question: change });
            return;
        });
    }, [roomChannel, next]);

    usePoll(10_000, {
        only: ['questionNo', 'winner'],
        preserveErrors: true,
        onNetworkError: () => false,
        onHttpException: () => false,
    });
    return next;
}
