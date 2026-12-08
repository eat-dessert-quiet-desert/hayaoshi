import { Form } from '@inertiajs/react';
import ConnectionLost from '../../components/ConnectionLost';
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
    const won = winner === nickname;

    return (
        <main
            className={`flex min-h-dvh flex-col items-center gap-6 px-6 py-6 text-white motion-safe:transition-colors ${
                won ? 'bg-emerald-700' : 'bg-slate-900'
            }`}
        >
            <ConnectionLost />

            <header className="flex w-full items-center justify-between gap-4 border-b border-white/20 pb-4 text-xl font-bold">
                <QuestionNumber questionNo={questionNo} />
                <span className="min-w-0 text-right break-all">{nickname}</span>
            </header>

            <div className="flex w-full flex-1 flex-col items-center justify-center gap-8">
                {winner === null && (
                    <Form action={buzzUrl} method="post" className="relative flex items-center justify-center">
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
                                    type="submit"
                                    aria-label="押す"
                                    aria-busy={processing}
                                    disabled={processing}
                                    className="relative grid size-[min(78vw,50dvh)] touch-manipulation place-items-center rounded-full border-8 border-red-300 bg-red-500 text-[min(23vw,15dvh)] text-white shadow-[0_18px_0_0] shadow-red-800 outline-none select-none focus-visible:ring-8 focus-visible:ring-white active:translate-y-4 active:bg-red-600 active:shadow-none disabled:translate-y-4 disabled:bg-red-700 disabled:shadow-none motion-safe:transition"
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

                {won && (
                    <p
                        role="status"
                        aria-label="あなたの勝ち"
                        className="flex max-w-full flex-col items-center gap-4 motion-safe:animate-pop"
                    >
                        <Crown className="size-[min(60vw,38dvh)] text-amber-300 drop-shadow-lg" />
                        <span className="max-w-full text-center text-5xl font-black break-all">{nickname}</span>
                    </p>
                )}

                {winner !== null && !won && (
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
                        <p
                            role="status"
                            aria-label={`${winner} の勝ち`}
                            className="flex max-w-full items-center gap-3 rounded-2xl bg-slate-800 px-6 py-4 text-3xl font-black"
                        >
                            <Crown className="size-9 shrink-0 text-amber-300" />
                            <span className="min-w-0 break-all">{winner}</span>
                        </p>
                    </>
                )}
            </div>
        </main>
    );
}
