import { Icons } from './Icons';
import { useTheme } from '../context/useTheme';

export default function ThemeToggle({ className = '', style, shortLabel = false }) {
    const { theme, toggleTheme } = useTheme();
    const dark = theme === 'dark';
    const fullLabel = dark ? 'Modo Claro' : 'Modo Escuro';
    const visibleLabel = shortLabel ? (dark ? 'Claro' : 'Escuro') : fullLabel;
    return (
        <button type="button" onClick={toggleTheme} title={fullLabel} aria-label={fullLabel}
            style={style} className={`theme-toggle ${className}`}>
            <span className="shell-nav-icon">{dark ? <Icons.Sun /> : <Icons.Moon />}</span><span className="shell-nav-label">{visibleLabel}</span>
        </button>
    );
}
