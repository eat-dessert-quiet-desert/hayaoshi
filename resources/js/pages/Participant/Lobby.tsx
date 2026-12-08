import { Form } from '@inertiajs/react';
import { useEffect, useRef, useState } from 'react';
import ConnectionLost, { useLobbyRefresh } from '../../components/ConnectionLost';
import Crown from '../../components/Crown';
import QuestionNumber from '../../components/QuestionNumber';
import { useNewestQuestion } from '../../question';

interface Props {
    nickname: string;
    buzzUrl: string;
    questionNo: number;
    winner: string | null;
}

export default function Lobby({ nickname, buzzUrl, ...props }: Props) {
    const { questionNo, winner } = useNewestQuestion(props.questionNo, props.winner);
    // ニックネームは部屋の中で重複しないので、勝者が自分かどうかは名前で分かる。
    const [sendingQuestion, setSendingQuestion] = useState<number | null>(null);
    const phase =
        winner === null
            ? sendingQuestion === questionNo
                ? 'pending'
                : 'ready'
            : winner === nickname
              ? 'won'
              : 'closed';
    const connection = useLobbyRefresh('participant');
    const buzzButton = useRef<HTMLButtonElement>(null);
    const returnToBuzz = useRef(false);

    useEffect(() => {
        if (winner === null && returnToBuzz.current && document.activeElement === document.body) {
            buzzButton.current?.focus();
        }
    }, [questionNo, winner]);

    const message = {
        ready: '受付中',
        pending: '送信中',
        won: 'あなたの勝ち',
        closed: `${winner}の勝ち`,
    }[phase];

    return (
        <main
            className={`flex min-h-dvh flex-col items-center gap-6 px-6 py-6 text-on-canvas motion-safe:transition-colors ${
                phase === 'won' ? 'bg-win' : 'bg-canvas'
            }`}
        >
            <h1 className="sr-only">参加者の早押し</h1>
            <ConnectionLost {...connection} />
            <p role="status" aria-atomic="true" className="sr-only">{`第${questionNo}問、${message}`}</p>

            <header className="flex w-full flex-wrap items-baseline justify-between gap-4 border-b border-white/20 pb-4 text-xl font-bold">
                <QuestionNumber questionNo={questionNo} />
                <span className="ml-auto min-w-0 max-w-full text-right wrap-anywhere">{nickname}</span>
            </header>

            <div className="flex w-full flex-1 flex-col items-center justify-center gap-8">
                {(phase === 'ready' || phase === 'pending') && (
                    <Form
                        action={buzzUrl}
                        method="post"
                        className="relative flex items-center justify-center"
                        onStart={() => setSendingQuestion(questionNo)}
                        onFinish={() => setSendingQuestion((sent) => (sent === questionNo ? null : sent))}
                        onNetworkError={connection.reportFailure}
                        onHttpException={connection.reportFailure}
                    >
                        {({ processing }) => (
                            <>
                                <input type="hidden" name="question_no" value={questionNo} />
                                {!processing && (
                                    <span
                                        aria-hidden="true"
                                        className="pointer-events-none absolute inset-0 hidden rounded-full bg-red-500/40 motion-safe:block motion-safe:animate-buzz-ring"
                                    />
                                )}
                                <button
                                    ref={buzzButton}
                                    onFocus={() => {
                                        returnToBuzz.current = true;
                                    }}
                                    onBlur={(event) => {
                                        if (!event.currentTarget.disabled) returnToBuzz.current = false;
                                    }}
                                    type="submit"
                                    aria-label="押す"
                                    aria-busy={processing}
                                    disabled={processing}
                                    className="relative grid size-[min(78vw,50dvh)] touch-manipulation place-items-center rounded-full border-8 border-red-300 bg-buzz text-[min(23vw,15dvh)] text-on-canvas shadow-[0_18px_0_0] shadow-red-800 focus-control select-none active:translate-y-4 active:bg-red-600 active:shadow-none disabled:translate-y-4 disabled:bg-red-700 disabled:shadow-none motion-safe:transition"
                                >
                                    {processing ? (
                                        <span aria-hidden="true" className="pending-mark" />
                                    ) : (
                                        <svg
                                            viewBox="0 0 24 24"
                                            aria-hidden="true"
                                            className="size-[1em]"
                                            fill="currentColor"
                                        >
                                            <path d="m14 2-11 12h8l-1 8 11-13h-8z" />
                                        </svg>
                                    )}
                                </button>
                            </>
                        )}
                    </Form>
                )}

                {phase === 'won' && (
                    <p className="flex max-w-full flex-col items-center gap-4 motion-safe:animate-pop">
                        <Crown className="size-[min(60vw,38dvh)] text-amber-300 drop-shadow-lg" />
                        <span className="max-w-full text-center text-5xl font-black break-all">{nickname}</span>
                    </p>
                )}

                {phase === 'closed' && (
                    <>
                        <span
                            aria-hidden="true"
                            className="grid size-[min(50vw,30dvh)] place-items-center rounded-full border-8 border-slate-600 bg-slate-700 text-slate-400"
                        >
                            <svg
                                viewBox="0 0 24 24"
                                className="size-1/3"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2.5"
                            >
                                <rect x="4" y="10" width="16" height="12" rx="3" />
                                <path d="M8 10V7a4 4 0 0 1 8 0v3" />
                            </svg>
                        </span>
                        <p className="flex max-w-full items-center gap-3 rounded-2xl bg-panel px-6 py-4 text-3xl font-black">
                            <Crown className="size-9 shrink-0 text-amber-300" />
                            <span className="min-w-0 break-all">{winner}</span>
                        </p>
                    </>
                )}
            </div>
        </main>
    );
}
