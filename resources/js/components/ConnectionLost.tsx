import { echo } from '@laravel/echo-react';
import { useSyncExternalStore } from 'react';

function subscribeToConnection(notify: () => void) {
    return echo<'reverb'>().connector.onConnectionChange(notify);
}

/**
 * WebSocket が繋がっていない間だけ出す帯。繋ぎ直した後の取り直しは Inertia の live props がやる。
 * 高さは司会者・参加者の画面の上の余白（24px）に収め、参加コードや問題番号に重ねない。
 */
export default function ConnectionLost() {
    const disconnected = useSyncExternalStore(
        subscribeToConnection,
        () => echo<'reverb'>().connectionStatus() !== 'connected',
        () => false,
    );
    if (!disconnected) return null;

    return (
        <span
            role="status"
            aria-label="接続が切れています"
            className="fixed inset-x-0 top-0 z-10 flex h-6 animate-late items-center justify-center bg-amber-400 text-slate-900"
        >
            <svg
                viewBox="0 0 24 24"
                aria-hidden="true"
                className="size-5 motion-safe:animate-pulse"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
            >
                <path d="M2.5 9.5a14 14 0 0 1 19 0" />
                <path d="M6 13a9 9 0 0 1 12 0" />
                <path d="M9.5 16.5a4 4 0 0 1 5 0" />
                <path d="M12 20h.01" />
                <path d="M4 3l16 18" />
            </svg>
        </span>
    );
}
