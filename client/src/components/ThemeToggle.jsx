import { Icons } from './Icons';
import { useTheme } from '../context/useTheme';

export default function ThemeToggle({ className = '', style }) {
    const { theme, toggleTheme } = useTheme();
    const dark = theme === 'dark';
    const label = dark ? 'Modo Claro' : 'Modo Escuro';
    return (
        <button type="button" onClick={toggleTheme} title={label} aria-label={label}
            style={style} className={`theme-toggle ${className}`}>
            <span className="shell-nav-icon">{dark ? <Icons.Sun /> : <Icons.Moon />}</span><span className="shell-nav-label">{label}</span>
        </button>
    );
}
