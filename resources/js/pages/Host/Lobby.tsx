import { renderSVG } from 'uqr';

interface Props {
    joinCode: string;
    joinUrl: string;
}

export default function Lobby({ joinCode, joinUrl }: Props) {
    const qr = `data:image/svg+xml;utf8,${encodeURIComponent(renderSVG(joinUrl, { ecc: 'M', border: 2 }))}`;
    const site = new URL(joinUrl).host;

    return (
        <main className="flex min-h-dvh flex-col bg-slate-900 text-white">
            <header className="flex flex-wrap items-center justify-center gap-x-10 gap-y-4 bg-white px-6 py-6 text-slate-900">
                <span className="text-2xl font-bold text-slate-500 sm:text-3xl">{site}</span>
                <span
                    aria-label={joinCode.split('').join(' ')}
                    className="font-mono text-6xl font-black tracking-widest tabular-nums sm:text-8xl"
                >
                    {joinCode.slice(0, 3)}&nbsp;{joinCode.slice(3)}
                </span>
            </header>

            <section className="flex flex-1 items-center justify-center p-8">
                <img
                    src={qr}
                    alt={joinUrl}
                    className="aspect-square w-full max-w-[min(80vw,60vh)] rounded-3xl bg-white p-4"
                />
            </section>
        </main>
    );
}
