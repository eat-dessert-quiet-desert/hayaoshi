interface Props {
    nickname: string;
}

export default function Lobby({ nickname }: Props) {
    return (
        <main className="flex min-h-dvh flex-col items-center justify-center gap-8 bg-slate-900 px-6 text-white">
            <svg
                viewBox="0 0 24 24"
                aria-hidden="true"
                className="size-20 rounded-full bg-emerald-500 p-4 text-white"
                fill="none"
                stroke="currentColor"
                strokeWidth="3.5"
                strokeLinecap="round"
                strokeLinejoin="round"
            >
                <path d="M5 12.5l4.5 4.5L19 7.5" />
            </svg>

            <p className="max-w-full text-center text-4xl font-black break-words">{nickname}</p>

            <div role="status" aria-label="待機中" className="flex gap-3">
                <span className="size-3 animate-bounce rounded-full bg-slate-500" />
                <span className="size-3 animate-bounce rounded-full bg-slate-500 [animation-delay:150ms]" />
                <span className="size-3 animate-bounce rounded-full bg-slate-500 [animation-delay:300ms]" />
            </div>
        </main>
    );
}
