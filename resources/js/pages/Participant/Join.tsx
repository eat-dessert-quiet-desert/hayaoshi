import EntryForm from '../../components/EntryForm';

interface Props {
    joinCode: string;
    nicknameMaxLength: number;
}

export default function Join({ joinCode, nicknameMaxLength }: Props) {
    return (
        <main className="flex min-h-dvh flex-col items-center justify-center gap-10 bg-slate-900 px-6 text-white">
            <h1 className="text-5xl font-black tracking-tight">hayaoshi</h1>

            <EntryForm
                action={`/join/${joinCode}`}
                name="nickname"
                label="ニックネーム"
                submit="入る"
                maxLength={nicknameMaxLength}
            />
        </main>
    );
}
