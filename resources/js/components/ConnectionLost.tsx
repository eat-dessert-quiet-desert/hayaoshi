import { router } from '@inertiajs/react';
import { echo, type ConnectionStatus } from '@laravel/echo-react';
import { useEffect, useState, useSyncExternalStore } from 'react';

function subscribeToConnection(notify: () => void) {
    return echo<'reverb'>().connector.onConnectionChange(notify);
}

const messages = {
    connecting: 'ライブ更新に接続中です。',
    reconnecting: 'ライブ更新が停止しています。再接続中です。',
    disconnected: 'ライブ更新が停止しています。',
    failed: 'ライブ更新に接続できません。',
} satisfies Record<Exclude<ConnectionStatus, 'connected'>, string>;

type RefreshState = 'idle' | 'loading' | 'failed' | 'updated';

export function useLobbyRefresh(role: 'host' | 'participant') {
    const [refreshState, setState] = useState<RefreshState>('idle');
    function reportFailure() {
        setState('failed');
        return false;
    }

    function refresh() {
        router.reload({
            only: role === 'host' ? ['questionNo', 'winner', 'nicknames'] : ['questionNo', 'winner'],
            onStart: () => setState('loading'),
            onSuccess: () => setState('updated'),
            onNetworkError: reportFailure,
            onHttpException: reportFailure,
            onCancel: () => setState('idle'),
        });
    }

    return { refreshState, refresh, reportFailure };
}

interface Props {
    refreshState: RefreshState;
    refresh: () => void;
}

export default function ConnectionLost({ refreshState, refresh }: Props) {
    const connection = useSyncExternalStore<ConnectionStatus>(
        subscribeToConnection,
        () => echo<'reverb'>().connectionStatus(),
        () => 'connecting',
    );
    const online = connection === 'connected';
    const [outage, setOutage] = useState<'initial' | 'waiting' | 'connected' | 'interrupted' | 'recovered'>('initial');

    useEffect(() => {
        if (online) {
            setOutage((previous) =>
                previous === 'interrupted' || previous === 'recovered' ? 'recovered' : 'connected',
            );
            return;
        }
        const timer = window.setTimeout(() => {
            setOutage((previous) => (previous === 'initial' || previous === 'waiting' ? 'waiting' : 'interrupted'));
        }, 1500);
        return () => window.clearTimeout(timer);
    }, [online]);

    const disconnected = !online && (outage === 'waiting' || outage === 'interrupted');
    const showAction = disconnected || refreshState === 'failed' || refreshState === 'loading';
    let connectionMessage = '';
    if (disconnected)
        connectionMessage =
            messages[connection === 'connecting' && outage === 'interrupted' ? 'reconnecting' : connection];
    else if (online && outage === 'recovered') connectionMessage = 'ライブ更新に再接続しました。';

    const refreshMessage = {
        idle: '',
        failed: '通信を確認し、最新の状態を確認してください。',
        loading: '最新の状態を確認中です。',
        updated: '最新の状態を取得しました。',
    }[refreshState];

    return (
        <div
            className={
                showAction
                    ? 'flex w-full shrink-0 flex-wrap items-center justify-center gap-x-3 bg-warning px-3 text-ink'
                    : 'sr-only'
            }
        >
            <p role="status" aria-atomic="true">
                {connectionMessage}
                {refreshMessage}
            </p>
            {showAction && (
                <button
                    type="button"
                    aria-busy={refreshState === 'loading'}
                    aria-disabled={refreshState === 'loading'}
                    onClick={refreshState === 'loading' ? undefined : refresh}
                    className="focus-control min-h-control font-bold underline"
                >
                    最新の状態を確認
                </button>
            )}
        </div>
    );
}
