import React from 'react';

const sizes = { sm: 'h-4 w-4', md: 'h-8 w-8', lg: 'h-12 w-12' };

export default function LoadingSpinner({ fullScreen = true, size = 'md', label, className }) {
    const height = fullScreen
        ? 'min-h-screen bg-[var(--oryon-background)]'
        : className ?? 'min-h-[60vh]';

    return (
        <div className={`flex w-full flex-col items-center justify-center gap-2 ${height}`} role="status" aria-live="polite">
            <svg
                className={`${sizes[size]} animate-spin motion-reduce:animate-none text-brandLink`}
                viewBox="0 0 24 24"
                fill="none"
                strokeWidth="2"
                aria-hidden="true"
            >
                <circle cx="12" cy="12" r="9" stroke="var(--oryon-border)" />
                <path d="M12 3a9 9 0 0 1 9 9" stroke="currentColor" strokeLinecap="round" />
            </svg>
            <span className={label ? 'text-sm text-slate-500 dark:text-slate-400' : 'sr-only'}>
                {label || 'Carregando…'}
            </span>
        </div>
    );
}
