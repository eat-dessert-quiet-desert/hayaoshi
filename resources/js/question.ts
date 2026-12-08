import { useState } from 'react';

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

export function useNewestQuestion(questionNo: number, winner: string | null): Question {
    const [shown, setShown] = useState<Question>({ questionNo, winner });
    const next = newest(shown, { questionNo, winner });
    if (next !== shown) setShown(next);
    return next;
}
