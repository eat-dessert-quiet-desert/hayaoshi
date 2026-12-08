import { Form } from '@inertiajs/react';
import { useEffect, useRef, useState } from 'react';

const round =
    'focus-control flex size-[min(4rem,20vw)] shrink-0 touch-manipulation items-center justify-center rounded-full select-none motion-safe:transition-transform lg:size-24';

interface Props {
    action: string;
    onFailure: () => boolean;
    questionNo: number;
}

/**
 * 司会者が次の問題へ進めるボタン。進めると勝者の表示と受付中の問題が消えて戻せないので、2 段階にする。
 *
 * 1 回目で確定のボタンが別の位置（左）に出て、元の位置は「やめる」に変わる。同じ位置の 2 度押しは
 * 「確認に入る → やめる」になり、進まない。2 問進む誤操作（二重送信・別のタブ）は、見ていた問題番号を
 * 一緒に送ってサーバーが止める。確認は、それを開いた問題番号だけに有効。
 */
export default function NextQuestion({ action, questionNo, onFailure }: Props) {
    const [armedQuestion, setArmedQuestion] = useState<number | null>(null);
    const trigger = useRef<HTMLButtonElement>(null);
    const restoreFocus = useRef(false);
    const confirming = armedQuestion === questionNo;

    function focusTrigger() {
        if (restoreFocus.current && !trigger.current?.disabled) {
            trigger.current?.focus();
            restoreFocus.current = false;
        }
    }

    useEffect(() => {
        if (!confirming) focusTrigger();
    }, [confirming]);

    return (
        <Form
            action={action}
            method="post"
            onNetworkError={onFailure}
            onHttpException={onFailure}
            onFinish={() => requestAnimationFrame(focusTrigger)}
            className="ml-auto flex flex-row-reverse items-center gap-[min(1rem,4vw)]"
            onKeyDown={(event) => {
                if (confirming && event.key === 'Escape') {
                    restoreFocus.current = true;
                    setArmedQuestion(null);
                }
            }}
        >
            {({ processing }) => (
                <>
                    <input type="hidden" name="question_no" value={questionNo} />

                    <button
                        ref={trigger}
                        type="button"
                        aria-label={confirming ? 'やめる' : '次の問題へ'}
                        aria-expanded={confirming}
                        disabled={processing}
                        onClick={() => {
                            restoreFocus.current = confirming;
                            setArmedQuestion(confirming ? null : questionNo);
                        }}
                        className={`${round} shadow-[0_6px_0_0] active:translate-y-1.5 active:shadow-none disabled:translate-y-1.5 disabled:opacity-40 disabled:shadow-none ${
                            confirming
                                ? 'bg-slate-600 text-white shadow-slate-950'
                                : 'bg-paper text-ink shadow-slate-400'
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
                            aria-busy={processing}
                            onFocus={() => {
                                restoreFocus.current = true;
                            }}
                            onBlur={(event) => {
                                if (event.relatedTarget) restoreFocus.current = false;
                            }}
                            className={`${round} relative motion-safe:animate-pop bg-action text-ink shadow-[0_6px_0_0] shadow-amber-700 active:translate-y-1.5 active:bg-amber-500 active:shadow-none disabled:translate-y-1.5 disabled:bg-amber-500 disabled:shadow-none`}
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
                        </button>
                    )}
                </>
            )}
        </Form>
    );
}
