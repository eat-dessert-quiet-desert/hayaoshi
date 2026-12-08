import EntryForm from '../../components/EntryForm';

interface Props {
    joinUrl: string;
    nicknameMaxLength: number;
}

export default function Join({ joinUrl, nicknameMaxLength }: Props) {
    return (
        <main className="flex min-h-dvh flex-col items-center justify-center gap-10 bg-canvas px-6 text-on-canvas">
            <h1 className="entry-wordmark">
                hayaoshi<span className="sr-only"> ニックネームで参加</span>
            </h1>

            <EntryForm
                action={joinUrl}
                name="nickname"
                label="ニックネーム"
                submit="入る"
                maxLength={nicknameMaxLength}
            />
        </main>
    );
}
