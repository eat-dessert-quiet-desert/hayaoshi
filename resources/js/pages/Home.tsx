import { Form } from '@inertiajs/react';

export default function Home() {
    return (
        <main className="flex min-h-dvh flex-col items-center justify-center gap-12 bg-slate-900 px-6 text-white">
            <h1 className="text-5xl font-black tracking-tight">hayaoshi</h1>

            <Form action="/rooms" method="post" className="w-full max-w-sm">
                {({ processing }) => (
                    <button
                        type="submit"
                        disabled={processing}
                        className="w-full rounded-2xl bg-amber-400 py-5 text-2xl font-bold text-slate-900 shadow-[0_6px_0_0] shadow-amber-600 transition active:translate-y-1.5 active:shadow-none disabled:opacity-60"
                    >
                        部屋を作る
                    </button>
                )}
            </Form>
        </main>
    );
}
