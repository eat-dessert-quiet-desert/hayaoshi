import { Form } from '@inertiajs/react';
import { useEffect, useState } from 'react';

/** 確定を待つ時間。過ぎたら元に戻す（確定のボタンの縁が同じ時間で減っていく）。 */
const CONFIRM_MS = 4000;

const round =
    'flex size-16 touch-manipulation items-center justify-center rounded-full transition outline-none select-none focus-visible:ring-8 focus-visible:ring-sky-400 lg:size-24';

interface Props {
    action: string;
    questionNo: number;
}

/**
 * 司会者が次の問題へ進めるボタン。進めると勝者の表示と受付中の問題が消えて戻せないので、2 段階にする。
 *
 * 1 回目で確定のボタンが別の位置（上）に出て、元の位置は「やめる」に変わる。同じ位置の 2 度押しは
 * 「確認に入る → やめる」になり、進まない。2 問進む誤操作（二重送信・別のタブ）は、見ていた問題番号を
 * 一緒に送ってサーバーが止める。問題番号が変わったら確認を解くので、呼ぶ側は key に問題番号を渡す。
 */
export default function NextQuestion({ action, questionNo }: Props) {
    const [confirming, setConfirming] = useState(false);

    useEffect(() => {
        if (!confirming) return;

        const timer = window.setTimeout(() => setConfirming(false), CONFIRM_MS);
        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') setConfirming(false);
        };
        document.addEventListener('keydown', onKeyDown);

        return () => {
            window.clearTimeout(timer);
            document.removeEventListener('keydown', onKeyDown);
        };
    }, [confirming]);

    return (
        <Form
            action={action}
            method="post"
            className="fixed right-4 bottom-4 z-10 flex flex-col-reverse items-center gap-4 lg:right-8 lg:bottom-8"
        >
            {({ processing }) => (
                <>
                    <input type="hidden" name="question_no" value={questionNo} />

                    <button
                        type="button"
                        aria-label={confirming ? 'やめる' : '次の問題へ'}
                        aria-expanded={confirming}
                        disabled={processing}
                        onClick={() => setConfirming(!confirming)}
                        className={`${round} shadow-[0_6px_0_0] active:translate-y-1.5 active:shadow-none disabled:translate-y-1.5 disabled:opacity-40 disabled:shadow-none ${
                            confirming
                                ? 'bg-slate-600 text-white shadow-slate-950'
                                : 'bg-white text-slate-900 shadow-slate-400'
                        }`}
                    >
                        <svg
                            viewBox="0 0 24 24"
                            aria-hidden="true"
                            className="size-9 lg:size-14"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="3"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                        >
                            {confirming ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M5 5l7 7-7 7M13 5l7 7-7 7" />}
                        </svg>
                    </button>

                    {confirming && (
                        <button
                            type="submit"
                            aria-label={`第 ${questionNo + 1} 問へ進む`}
                            disabled={processing}
                            className={`${round} relative animate-pop bg-amber-400 text-slate-900 shadow-[0_6px_0_0] shadow-amber-700 active:translate-y-1.5 active:bg-amber-500 active:shadow-none disabled:translate-y-1.5 disabled:bg-amber-500 disabled:shadow-none`}
                        >
                            <svg
                                viewBox="0 0 24 24"
                                aria-hidden="true"
                                className="size-9 lg:size-14"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="3.5"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                            >
                                <path d="M4.5 12.5l5 5 10-11" />
                            </svg>
                            <svg viewBox="0 0 100 100" aria-hidden="true" className="absolute inset-0 -rotate-90">
                                <circle
                                    cx="50"
                                    cy="50"
                                    r="46"
                                    fill="none"
                                    stroke="currentColor"
                                    strokeWidth="8"
                                    pathLength="1"
                                    strokeDasharray="1"
                                    className="animate-drain"
                                    style={{ animationDuration: `${CONFIRM_MS}ms` }}
                                />
                            </svg>
                        </button>
                    )}
                </>
            )}
        </Form>
    );
}
