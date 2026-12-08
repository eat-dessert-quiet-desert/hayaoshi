import { Link } from '@inertiajs/react';

interface Props {
    error: { status: number };
}

function heading(status: number) {
    if (status === 404) return 'ページが見つかりません';
    if (status === 403) return 'このページを開けません';
    if (status >= 500) return 'サービスを利用できません';
    return 'リクエストを完了できません';
}

export default function Error({ error }: Props) {
    return (
        <main className="grid min-h-dvh place-content-center justify-items-center gap-5 bg-canvas p-6 text-center text-on-canvas">
            <p className="font-mono tabular-nums">{error.status}</p>
            <h1 className="text-3xl font-bold">{heading(error.status)}</h1>
            {error.status >= 500 && <p>少し時間をおいて、もう一度開いてください。</p>}
            <Link href="/" className="control-primary">
                参加コードの入力へ
            </Link>
        </main>
    );
}
