import { renderSVG } from 'uqr';
import ConnectionLost, { useLobbyRefresh } from '../../components/ConnectionLost';
import Crown from '../../components/Crown';
import NextQuestion from '../../components/NextQuestion';
import QuestionNumber from '../../components/QuestionNumber';
import { useNewestQuestion } from '../../question';

interface Props {
    joinCode: string;
    joinUrl: string;
    nextUrl: string;
    nicknames: string[];
    questionNo: number;
    winner: string | null;
}

export default function Lobby({ joinCode, joinUrl, nextUrl, nicknames, ...props }: Props) {
    const { questionNo, winner } = useNewestQuestion(props.questionNo, props.winner);
    const connection = useLobbyRefresh('host');
    const qr = `data:image/svg+xml;utf8,${encodeURIComponent(renderSVG(joinUrl, { ecc: 'M', border: 4 }))}`;
    const site = new URL(joinUrl).host;
    const inviting = nicknames.length === 0 && winner === null;

    return (
        <main className="flex h-dvh flex-col bg-canvas text-on-canvas">
            <h1 className="sr-only">司会者の部屋</h1>
            <ConnectionLost {...connection} />
            <p
                role="status"
                aria-atomic="true"
                className="sr-only"
            >{`第${questionNo}問、${winner === null ? '受付中' : winner + 'の勝ち'}`}</p>
            <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
                <section
                    aria-label="参加方法"
                    className={`flex shrink-0 items-center justify-center gap-x-8 gap-y-3 bg-paper px-5 pt-6 pb-4 text-ink sm:flex-row lg:gap-16 ${
                        inviting ? 'flex-1 flex-col' : 'flex-wrap'
                    }`}
                >
                    {winner === null && (
                        <img
                            src={qr}
                            alt="参加用QRコード"
                            className={`aspect-square shrink-0 ${inviting ? 'w-[min(72vw,46dvh)]' : 'w-[min(34vw,26dvh)] lg:w-[min(22vw,32dvh)]'}`}
                        />
                    )}
                    <div className="flex min-w-0 max-w-full flex-col items-center gap-1">
                        <span className="max-w-full text-center text-lg font-bold break-all text-on-paper-muted lg:text-3xl">
                            {site}
                        </span>
                        <p
                            className={`flex max-w-full flex-wrap justify-center gap-x-[0.25em] font-mono leading-none font-black tabular-nums ${inviting || winner !== null ? 'text-[clamp(2.25rem,13vw,6rem)]' : 'text-[clamp(2rem,8vw,6rem)]'}`}
                        >
                            <span className="sr-only">参加コード {joinCode.split('').join(' ')}</span>
                            <span aria-hidden="true">{joinCode.slice(0, 3)}</span>
                            <span aria-hidden="true">{joinCode.slice(3)}</span>
                        </p>
                    </div>
                </section>

                {winner !== null && (
                    <section
                        aria-label="勝者"
                        className="flex flex-1 flex-col items-center justify-center gap-4 bg-win p-6"
                    >
                        <Crown className="size-[min(28vw,24dvh)] shrink-0 text-amber-300 drop-shadow-lg" />
                        <p className="max-w-full text-center text-projection font-black break-all">{winner}</p>
                    </section>
                )}

                {winner === null && !inviting && (
                    <section
                        aria-label="参加者"
                        className="mx-auto flex w-full max-w-6xl flex-1 flex-col items-start gap-5 p-6 lg:p-10"
                    >
                        <p className="flex items-center gap-2 text-3xl font-black text-slate-200 tabular-nums lg:text-4xl">
                            <svg
                                viewBox="0 0 24 24"
                                aria-hidden="true"
                                className="size-7 lg:size-9"
                                fill="currentColor"
                            >
                                <circle cx="12" cy="8" r="4.5" />
                                <path d="M3.5 21a8.5 8.5 0 0 1 17 0z" />
                            </svg>
                            {nicknames.length}
                            <span className="sr-only">人</span>
                        </p>
                        <ul className="flex w-full flex-wrap gap-3">
                            {nicknames.map((nickname) => (
                                <li
                                    key={nickname}
                                    className="max-w-full rounded-xl bg-slate-700 px-5 py-2 text-2xl font-bold break-all sm:text-3xl"
                                >
                                    {nickname}
                                </li>
                            ))}
                        </ul>
                    </section>
                )}
            </div>

            <section
                aria-label="問題の進行"
                className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-slate-700 bg-canvas px-[min(1.25rem,5vw)] py-3 lg:px-10 lg:py-4"
            >
                <QuestionNumber questionNo={questionNo} />
                <NextQuestion onFailure={connection.reportFailure} action={nextUrl} questionNo={questionNo} />
            </section>
        </main>
    );
}
