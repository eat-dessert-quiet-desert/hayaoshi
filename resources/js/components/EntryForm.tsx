import { Form } from '@inertiajs/react';
import { useState } from 'react';

interface Props {
    action: string;
    name: string;
    label: string;
    submit: string;
    maxLength: number;
    digits?: boolean;
}

export default function EntryForm({ action, name, label, submit, maxLength, digits = false }: Props) {
    const [value, setValue] = useState('');
    const length = Array.from(value.trim()).length;
    const tooLong = length > maxLength;
    const ready = digits ? length === maxLength : length > 0 && !tooLong;
    const errorId = `${name}-error`;

    function clean(typed: string) {
        return digits ? typed.normalize('NFKC').replace(/\D/g, '').slice(0, maxLength) : typed;
    }

    return (
        <Form action={action} method="post" disableWhileProcessing className="flex w-full max-w-sm flex-col gap-4">
            {({ errors, processing, clearErrors }) => {
                const error = errors[name];
                const reason = tooLong ? `${maxLength}文字まで` : error;
                const invalid = reason !== undefined;

                return (
                    <>
                        <input
                            name={name}
                            value={value}
                            onChange={(event) => {
                                setValue(clean(event.target.value));
                                clearErrors();
                            }}
                            placeholder={label}
                            aria-label={label}
                            aria-invalid={invalid}
                            aria-describedby={errorId}
                            inputMode={digits ? 'numeric' : 'text'}
                            enterKeyHint="go"
                            autoComplete="off"
                            autoCapitalize="off"
                            autoCorrect="off"
                            spellCheck={false}
                            autoFocus
                            className={`w-full rounded-2xl border-4 bg-white py-4 text-center text-2xl font-bold text-slate-900 outline-none placeholder:font-bold placeholder:text-slate-400 focus:border-amber-400 ${
                                digits ? 'font-mono tracking-widest tabular-nums' : ''
                            } ${invalid ? 'border-red-500 bg-red-50 focus:border-red-500' : 'border-white'} ${
                                error === undefined ? '' : 'animate-shake'
                            }`}
                        />
                        <p
                            id={errorId}
                            role="alert"
                            className="-mt-2 min-h-6 text-center text-base font-bold text-red-400"
                        >
                            {reason}
                        </p>
                        <button
                            type="submit"
                            disabled={processing || !ready}
                            className="w-full rounded-2xl bg-amber-400 py-5 text-2xl font-bold text-slate-900 shadow-[0_6px_0_0] shadow-amber-600 transition active:translate-y-1.5 active:shadow-none disabled:translate-y-1.5 disabled:opacity-40 disabled:shadow-none"
                        >
                            {submit}
                        </button>
                    </>
                );
            }}
        </Form>
    );
}
