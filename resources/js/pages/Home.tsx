import ActionButton from '../components/ActionButton';
import { Form } from '@inertiajs/react';
import EntryForm from '../components/EntryForm';

interface Props {
    joinCodeUrl: string;
    createRoomUrl: string;
}

export default function Home({ joinCodeUrl, createRoomUrl }: Props) {
    return (
        <main className="flex min-h-dvh flex-col items-center justify-between gap-10 bg-canvas px-6 py-8 text-on-canvas">
            <div className="flex w-full flex-1 flex-col items-center justify-center gap-10">
                <h1 className="entry-wordmark">
                    hayaoshi<span className="sr-only"> 参加コードで入る</span>
                </h1>

                <EntryForm action={joinCodeUrl} name="code" label="参加コード" submit="入る" maxLength={6} digits />
            </div>

            <Form action={createRoomUrl} method="post">
                {({ processing }) => (
                    <ActionButton variant="secondary" state={processing ? 'pending' : 'ready'}>
                        部屋を作る
                    </ActionButton>
                )}
            </Form>
        </main>
    );
}
