import { describe, expect, it } from 'vite-plus/test';
import { newest, type Question } from './question.ts';

const open = (questionNo: number): Question => ({ questionNo, winner: null });
const won = (questionNo: number, winner: string): Question => ({ questionNo, winner });

describe('newest（画面に出す問題番号と勝者）', () => {
    it('同じ問題で勝者が決まったら、勝者を出す', () => {
        expect(newest(open(1), won(1, 'たろう'))).toEqual(won(1, 'たろう'));
    });

    it('次の問題に進んだら、勝者なしに戻る', () => {
        expect(newest(won(1, 'たろう'), open(2))).toEqual(open(2));
    });

    it('前の問題の勝者が、次の問題に進んだ後に届いても捨てる', () => {
        expect(newest(open(2), won(1, 'たろう'))).toEqual(open(2));
        expect(newest(won(2, 'じろう'), won(1, 'たろう'))).toEqual(won(2, 'じろう'));
    });

    it('同じ問題で、勝者を消すもの・別の勝者に替えるものは捨てる', () => {
        expect(newest(won(1, 'たろう'), open(1))).toEqual(won(1, 'たろう'));
        expect(newest(won(1, 'たろう'), won(1, 'じろう'))).toEqual(won(1, 'たろう'));
    });

    it('変わらないときは同じオブジェクトを返す（描き直しを繰り返さない）', () => {
        const shown = open(1);
        expect(newest(shown, open(1))).toBe(shown);
    });

    it('飛んだ問題番号（間の配信を取りこぼした）にも進む', () => {
        expect(newest(open(1), won(3, 'たろう'))).toEqual(won(3, 'たろう'));
    });
});
