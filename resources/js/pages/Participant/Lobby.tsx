import { Form } from '@inertiajs/react';
import ConnectionLost from '../../components/ConnectionLost';
import Crown from '../../components/Crown';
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
            className={`flex min-h-dvh flex-col items-center gap-6 px-6 py-6 text-white transition-colors ${
                won ? 'bg-emerald-600' : 'bg-slate-900'
            }`}
        >
            <ConnectionLost />

            <header className="flex w-full items-center justify-between gap-4 text-xl font-bold">
                <span
                    aria-label={`第 ${questionNo} 問`}
                    className="rounded-full bg-black/30 px-4 py-1 font-mono tabular-nums"
                >
                    {questionNo}
                </span>
                <span className="min-w-0 truncate">{nickname}</span>
            </header>

            <div className="flex w-full flex-1 flex-col items-center justify-center gap-8">
                {winner === null && (
                    <Form action={buzzUrl} method="post" className="relative flex items-center justify-center">
                        {({ processing }) => (
                            <>
                                <input type="hidden" name="question_no" value={questionNo} />
                                {!processing && (
                                    <span className="absolute size-[min(70vw,45dvh)] animate-ping rounded-full bg-red-500/40 [animation-duration:1.6s]" />
                                )}
                                <button
                                    type="submit"
                                    aria-label="押す"
                                    disabled={processing}
                                    className="relative size-[min(78vw,50dvh)] touch-manipulation rounded-full border-8 border-red-300 bg-red-500 shadow-[0_18px_0_0] shadow-red-800 transition outline-none select-none focus-visible:ring-8 focus-visible:ring-white active:translate-y-4 active:bg-red-600 active:shadow-none disabled:translate-y-4 disabled:bg-red-700 disabled:shadow-none"
                                />
                            </>
                        )}
                    </Form>
                )}

                {won && (
                    <p role="status" aria-label="あなたの勝ち" className="flex animate-pop flex-col items-center gap-4">
                        <Crown className="size-[min(60vw,38dvh)] text-amber-300 drop-shadow-lg" />
                        <span className="max-w-full text-center text-5xl font-black break-all">{nickname}</span>
                    </p>
                )}

                {winner !== null && !won && (
                    <>
                        <span
                            aria-hidden="true"
                            className="size-[min(50vw,30dvh)] translate-y-4 rounded-full border-8 border-slate-600 bg-slate-700"
                        />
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
