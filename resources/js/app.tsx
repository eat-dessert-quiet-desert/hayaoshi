import '../css/app.css';
import { createInertiaApp } from '@inertiajs/react';
import { echo } from '@inertiajs/react/echo';
import { configureEcho } from '@laravel/echo-react';

if (!import.meta.env.SSR) {
    // WebSocket は、画面を開いたのと同じホストに繋ぐ（スマホから見た localhost は自分自身で、サーバーに届かない）。
    // 別のホストに置くときだけ VITE_REVERB_HOST を入れる。
    const reverbHost: unknown = import.meta.env.VITE_REVERB_HOST;

    configureEcho({
        broadcaster: 'reverb',
        namespace: false,
        wsHost: typeof reverbHost === 'string' && reverbHost !== '' ? reverbHost : window.location.hostname,
        // 黙って切れた接続に気づくまでの時間（既定は 30 秒 ＋ 30 秒）。押す前に「切れている」と分かるように縮める。
        activityTimeout: 10_000,
        pongTimeout: 5_000,
    });
}

void createInertiaApp({
    serverHead: true,
    // 配信を受けた props の差し替えと、繋ぎ直した後の取り直しは Inertia の live props に任せる。
    live: echo(),
    progress: {
        color: 'var(--color-action)',
    },
});
