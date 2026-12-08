import { Form } from '@inertiajs/react';
import { useRef, useState } from 'react';
import ActionButton from './ActionButton';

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
                                className="mb-2 flex flex-wrap items-baseline justify-between gap-2 text-base font-bold text-slate-200"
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
                                className={`w-full focus-control rounded-control border-4 px-4 py-3 text-center text-3xl font-bold text-ink ${
                                    digits ? 'font-mono tracking-widest tabular-nums' : ''
                                } ${invalid ? 'border-error-on-paper bg-red-50' : 'border-paper bg-paper focus:border-action'} ${
                                    error === undefined ? '' : 'motion-safe:animate-shake'
                                }`}
                            />
                            <p
                                id={errorId}
                                role="alert"
                                className="flex items-center gap-2 font-bold text-error-on-dark not-empty:pt-2"
                            >
                                {invalid && (
                                    <span
                                        aria-hidden="true"
                                        className="grid size-5 shrink-0 place-items-center rounded-full bg-error-on-dark text-sm text-slate-900"
                                    >
                                        !
                                    </span>
                                )}
                                {reason}
                            </p>
                        </div>
                        <ActionButton
                            variant="primary"
                            state={processing ? 'pending' : ready ? 'ready' : 'unavailable'}
                        >
                            {submit}
                        </ActionButton>
                    </>
                );
            }}
        </Form>
    );
}
