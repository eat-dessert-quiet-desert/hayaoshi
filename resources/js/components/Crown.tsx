export default function Crown({ className }: { className: string }) {
    return (
        <svg viewBox="0 0 24 24" aria-hidden="true" className={className} fill="currentColor">
            <path d="M2.5 7.5l5 4L12 4l4.5 7.5 5-4L19.5 18h-15z" />
            <rect x="4.5" y="19.5" width="15" height="2" rx="1" />
        </svg>
    );
}
