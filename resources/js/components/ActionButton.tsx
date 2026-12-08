import type { ReactNode } from 'react';

interface Props {
    variant: 'primary' | 'secondary';
    state: 'ready' | 'pending' | 'unavailable';
    children: ReactNode;
}

export default function ActionButton({ variant, state, children }: Props) {
    const pending = state === 'pending';
    return (
        <button
            type="submit"
            disabled={state !== 'ready'}
            aria-busy={pending}
            className={variant === 'primary' ? 'control-primary' : 'control-secondary'}
        >
            {pending && <span aria-hidden="true" className="pending-mark" />}
            {children}
        </button>
    );
}
