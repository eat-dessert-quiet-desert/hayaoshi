import { Form } from '@inertiajs/react';
import EntryForm from '../components/EntryForm';

export default function Home() {
    return (
        <main className="flex min-h-dvh flex-col items-center justify-between gap-10 bg-slate-900 px-6 py-8 text-white">
            <div className="flex w-full flex-1 flex-col items-center justify-center gap-10">
                <h1 className="text-5xl font-black tracking-tight">hayaoshi</h1>

                <EntryForm action="/join" name="code" label="参加コード" submit="入る" maxLength={6} digits />
            </div>

            <Form action="/rooms" method="post">
                {({ processing }) => (
                    <button
                        type="submit"
                        disabled={processing}
                        className="rounded-xl border-2 border-slate-600 px-6 py-3 text-base font-bold text-slate-300 transition active:scale-95 active:bg-slate-800 disabled:opacity-60"
                    >
                        部屋を作る
                    </button>
                )}
            </Form>
        </main>
    );
}
