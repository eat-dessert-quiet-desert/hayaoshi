import { renderSVG } from 'uqr';
import ConnectionLost from '../../components/ConnectionLost';
import Crown from '../../components/Crown';
import NextQuestion from '../../components/NextQuestion';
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
    const qr = `data:image/svg+xml;utf8,${encodeURIComponent(renderSVG(joinUrl, { ecc: 'M', border: 2 }))}`;
    const site = new URL(joinUrl).host;
    const empty = nicknames.length === 0;

    return (
        <main className="flex min-h-dvh flex-col bg-slate-900 text-white">
            <ConnectionLost />
            <NextQuestion key={questionNo} action={nextUrl} questionNo={questionNo} />

            <header className="flex flex-wrap items-center justify-center gap-x-10 gap-y-4 bg-white px-6 py-6 text-slate-900">
                <span className="text-2xl font-bold text-slate-500 sm:text-3xl">{site}</span>
                <span
                    aria-label={joinCode.split('').join(' ')}
                    className="font-mono text-6xl font-black tracking-widest tabular-nums sm:text-8xl"
                >
                    {joinCode.slice(0, 3)}&nbsp;{joinCode.slice(3)}
                </span>
                <span
                    aria-label={`第 ${questionNo} 問`}
                    className="rounded-full bg-slate-900 px-6 py-2 font-mono text-3xl font-black text-white tabular-nums sm:text-5xl"
                >
                    {questionNo}
                </span>
            </header>

            {winner !== null && (
                <section
                    role="status"
                    aria-label={`${winner} の勝ち`}
                    className="flex flex-1 flex-col items-center justify-center gap-6 bg-emerald-600 p-8 pb-28 lg:pb-8"
                >
                    <Crown className="size-[min(30vw,30vh)] text-amber-300 drop-shadow-lg" />
                    <p className="max-w-full text-center text-6xl font-black break-all sm:text-8xl lg:text-9xl">
                        {winner}
                    </p>
                </section>
            )}

            {winner === null && (
                <section
                    className={`flex flex-1 flex-col items-center gap-8 p-8 pb-28 lg:pb-8 ${empty ? 'justify-center' : 'lg:flex-row lg:items-start'}`}
                >
                    <img
                        src={qr}
                        alt={joinUrl}
                        className={`aspect-square w-full rounded-3xl bg-white p-4 ${
                            empty ? 'max-w-[min(80vw,60vh)]' : 'max-w-[min(60vw,40vh)] lg:max-w-[min(35vw,60vh)]'
                        }`}
                    />

                    {!empty && (
                        <div className="flex w-full flex-1 flex-col gap-6">
                            <p
                                aria-label={`参加者 ${nicknames.length} 人`}
                                className="flex items-center gap-3 self-center rounded-full bg-slate-800 px-6 py-2 text-4xl font-black tabular-nums lg:self-start"
                            >
                                <svg viewBox="0 0 24 24" aria-hidden="true" className="size-9" fill="currentColor">
                                    <circle cx="12" cy="8" r="4.5" />
                                    <path d="M3.5 21a8.5 8.5 0 0 1 17 0z" />
                                </svg>
                                {nicknames.length}
                            </p>

                            <ul className="flex flex-wrap justify-center gap-3 lg:justify-start">
                                {nicknames.map((nickname) => (
                                    <li
                                        key={nickname}
                                        className="rounded-xl bg-slate-700 px-5 py-2 text-2xl font-bold break-all sm:text-3xl"
                                    >
                                        {nickname}
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )}
                </section>
            )}
        </main>
    );
}
