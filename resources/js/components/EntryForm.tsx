import { Form } from '@inertiajs/react';
import { useRef, useState } from 'react';

interface Props {
    action: string;
    name: string;
    label: string;
    submit: string;
    maxLength: number;
    digits?: boolean;
}

export default function EntryForm({ action, name, label, submit, maxLength, digits = false }: Props) {
    const input = useRef<HTMLInputElement>(null);
    const [value, setValue] = useState('');
    const length = Array.from(value.trim()).length;
    const tooLong = length > maxLength;
    const ready = digits ? length === maxLength : length > 0 && !tooLong;
    const errorId = `${name}-error`;

    function clean(typed: string) {
        return digits ? typed.normalize('NFKC').replace(/\D/g, '').slice(0, maxLength) : typed;
    }

    return (
        <Form
            action={action}
            method="post"
            onError={() => input.current?.focus()}
            className="flex w-full max-w-sm flex-col gap-5"
        >
            {({ errors, processing, clearErrors }) => {
                const error = errors[name];
                const reason = tooLong ? `${maxLength}文字まで` : error;
                const invalid = reason !== undefined;

                return (
                    <>
                        <div className="flex flex-col">
                            <label
                                htmlFor={name}
                                className="mb-2 flex items-baseline justify-between gap-2 text-base font-bold text-slate-200"
                            >
                                {label}
                                <span className="sr-only">
                                    {maxLength}
                                    {digits ? '桁' : '文字まで'}
                                </span>
                                <span aria-hidden="true" className="text-sm font-medium text-slate-300 tabular-nums">
                                    {length} / {maxLength}
                                </span>
                            </label>
                            <input
                                ref={input}
                                readOnly={processing}
                                id={name}
                                name={name}
                                value={value}
                                onChange={(event) => {
                                    setValue(clean(event.target.value));
                                    clearErrors();
                                }}
                                aria-invalid={invalid}
                                aria-describedby={invalid ? errorId : undefined}
                                inputMode={digits ? 'numeric' : 'text'}
                                enterKeyHint="go"
                                autoComplete="off"
                                autoCapitalize="off"
                                autoCorrect="off"
                                spellCheck={false}
                                autoFocus
                                className={`w-full rounded-2xl border-4 px-4 py-3 text-center text-3xl font-bold text-slate-900 outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
                                    digits ? 'font-mono tracking-widest tabular-nums' : ''
                                } ${invalid ? 'border-red-400 bg-red-50' : 'border-white bg-white focus:border-amber-400'} ${
                                    error === undefined ? '' : 'motion-safe:animate-shake'
                                }`}
                            />
                            <p
                                id={errorId}
                                role="alert"
                                className="flex items-center gap-2 font-bold text-red-300 not-empty:pt-2"
                            >
                                {invalid && (
                                    <span
                                        aria-hidden="true"
                                        className="grid size-5 shrink-0 place-items-center rounded-full bg-red-300 text-sm text-slate-900"
                                    >
                                        !
                                    </span>
                                )}
                                {reason}
                            </p>
                        </div>
                        <button
                            type="submit"
                            aria-busy={processing}
                            disabled={processing || !ready}
                            className="flex w-full items-center justify-center gap-3 rounded-2xl bg-amber-400 py-4 text-2xl font-bold text-slate-900 shadow-[0_6px_0_0] shadow-amber-600 transition focus-visible:outline-4 focus-visible:outline-offset-4 focus-visible:outline-white active:translate-y-1.5 active:shadow-none disabled:translate-y-1.5 disabled:opacity-50 disabled:shadow-none"
                        >
                            {processing && <span aria-hidden="true" className="pending-mark" />}
                            {submit}
                        </button>
                    </>
                );
            }}
        </Form>
    );
}
