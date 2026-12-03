/* eslint-disable react-refresh/only-export-components -- Shared catalog of SVG components. */
import React from 'react';

// One outline family. Containers choose the 16px action or 20px navigation scale.
function Svg({ size = 16, children, ...props }) {
    return <svg {...props} width={size === 20 ? 20 : 16} height={size === 20 ? 20 : 16} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">{children}</svg>;
}

export const Icons = {
    PanelCollapse: props => <Svg {...props}><rect x="3" y="3" width="18" height="18" rx="3" /><path d="M9 3v18m7-12-3 3 3 3" /></Svg>,
    PanelExpand: props => <Svg {...props}><rect x="3" y="3" width="18" height="18" rx="3" /><path d="M9 3v18m4-12 3 3-3 3" /></Svg>,
    EyeOff: props => <Svg {...props}><path d="m3 3 18 18M10.6 10.6a2 2 0 0 0 2.8 2.8M9.9 5.2A11 11 0 0 1 12 5c7 0 10 7 10 7a17 17 0 0 1-3.2 4.3M6.2 6.2A17 17 0 0 0 2 12s3 7 10 7a11 11 0 0 0 5.2-1.2" /></Svg>,
    Trend: (props) => <Svg {...props}><path d="M3 17l6-6 4 4 8-8" /></Svg>,
    Spark: (props) => <Svg {...props}>
            <path d="m12 3 1.8 4.7L18 9.5l-4.2 1.8L12 16l-1.8-4.7L6 9.5l4.2-1.8L12 3Z" />
            <path d="m19 15 .8 2 .2.8.8.2 2 .8-2 .8-.8.2-.2.8-.8 2-.8-2-.2-.8-.8-.2-2-.8 2-.8.8-.2.2-.8.8-2Z" />
        </Svg>,
    Money: (props) => <Svg {...props}>
            <path d="M4 7.5A2.5 2.5 0 0 1 6.5 5h11A2.5 2.5 0 0 1 20 7.5v9A2.5 2.5 0 0 1 17.5 19h-11A2.5 2.5 0 0 1 4 16.5v-9Z" />
            <circle cx="12" cy="12" r="3" />
        </Svg>,
    Megaphone: (props) => <Svg {...props}>
            <path d="M3 11.5v1A2.5 2.5 0 0 0 5.5 15H8l4.8 3.2a1 1 0 0 0 1.55-.83V6.63a1 1 0 0 0-1.55-.83L8 9H5.5A2.5 2.5 0 0 0 3 11.5Z" />
            <path d="M15 9a5 5 0 0 1 0 6M17.5 7a8 8 0 0 1 0 10" />
        </Svg>,
    PortalLink: (props) => <Svg {...props}><path d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" /></Svg>,
    Help: (props) => <Svg {...props}><circle cx="12" cy="12" r="9" /><path d="M9.5 9a2.5 2.5 0 1 1 4 2c-1 .6-1.5 1-1.5 2M12 16h.01" /></Svg>,
    Home: (props) => <Svg {...props}><path d="M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6" /></Svg>,
    Dollar: (props) => <Svg {...props}><path d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></Svg>,
    Add: (props) => <Svg {...props}><path d="M12 4v16m8-8H4" /></Svg>,
    Trash: (props) => <Svg {...props}><path d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></Svg>,
    Check: (props) => <Svg {...props}><path d="M5 13l4 4L19 7" /></Svg>,
    Lock: (props) => <Svg {...props}><path d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" /></Svg>,
    Shirt: (props) => <Svg {...props}><path d="m8 3-6 4 3 5 3-2v11h8V10l3 2 3-5-6-4a4 4 0 0 1-8 0Z" /></Svg>,
    Edit: (props) => <Svg {...props}><path d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" /></Svg>,
    MapPin: (props) => <Svg {...props}><path d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z" /><path d="M15 11a3 3 0 11-6 0 3 3 0 016 0z" /></Svg>,
    List: (props) => <Svg {...props}><path d="M4 6h16M4 10h16M4 14h16M4 18h16" /></Svg>,
    Box: (props) => <Svg {...props}><path d="M20 7L12 3 4 7l8 4 8-4zM4 17l8 4 8-4M4 12l8 4 8-4" /></Svg>,
    Close: (props) => <Svg {...props}><path d="M6 18L18 6M6 6l12 12" /></Svg>,
    Palette: (props) => <Svg {...props}><path d="M7 21a4 4 0 01-4-4V5a2 2 0 012-2h4a2 2 0 012 2v12a4 4 0 01-4 4zm0 0h12a2 2 0 002-2v-4a2 2 0 00-2-2h-2.343M11 7.343l1.657-1.657a2 2 0 012.828 0l2.829 2.829a2 2 0 010 2.828l-8.486 8.485M7 17h.01" /></Svg>,
    Clock: (props) => <Svg {...props}><path d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" /></Svg>,
    ThumbsUp: (props) => <Svg {...props}><path d="M14 10h4.764a2 2 0 011.789 2.894l-3.5 7A2 2 0 0115.263 21h-4.017c-.163 0-.326-.02-.485-.06L7 20m7-10V5a2 2 0 00-2-2h-.095c-.5 0-.905.405-.905.905 0 .714-.211 1.412-.608 2.006L7 11v9m7-10h-2M7 20H5a2 2 0 01-2-2v-6a2 2 0 012-2h2.5" /></Svg>,
    Scissors: (props) => <Svg {...props}><path d="M14.121 14.121L19 19m-7-7l7-7m-7 7l-2-2m-2 2l-2-2m2 2l-2 2m2-2a2 2 0 100-4 2 2 0 000 4zm0 8a2 2 0 100-4 2 2 0 000 4z" /></Svg>,
    Printer: (props) => <Svg {...props}><path d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" /></Svg>,
    Layers: (props) => <Svg {...props}><path d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" /></Svg>,
    ShieldCheck: (props) => <Svg {...props}><path d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" /></Svg>,
    Package: (props) => <Svg {...props}><path d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" /></Svg>,
    Truck: (props) => <Svg {...props}><path d="M8 14H5a2 2 0 01-2-2V6a2 2 0 012-2h10a2 2 0 012 2v1m2 13a2 2 0 100-4 2 2 0 000 4zm-8 0a2 2 0 100-4 2 2 0 000 4zm8-4h-8m8 0v-4m0 4h2a2 2 0 002-2v-4a2 2 0 00-2-2h-4" /></Svg>,
    Wallet: (props) => <Svg {...props}><path d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" /></Svg>,
    SendPaperPlane: (props) => <Svg {...props}><line x1="22" y1="2" x2="11" y2="13"></line><polygon points="22 2 15 22 11 13 2 9 22 2"></polygon></Svg>,
    Dashboard: (props) => <Svg {...props}><path d="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z" /></Svg>,
    Users: (props) => <Svg {...props}><path d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" /></Svg>,
    Orders: (props) => <Svg {...props}><path d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01" /></Svg>,
    Quote: (props) => <Svg {...props}><path d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" /></Svg>,
    Statement: (props) => <Svg {...props}><path d="M9 14h6M9 10h6M7 21h10a2 2 0 002-2V5a2 2 0 00-2-2H7a2 2 0 00-2 2v14a2 2 0 002 2z" /></Svg>,
    Kanban: (props) => <Svg {...props}><path d="M9 17V7m0 10a2 2 0 01-2 2H5a2 2 0 01-2-2V7a2 2 0 012-2h2a2 2 0 012 2m0 10a2 2 0 002 2h2a2 2 0 002-2M9 7a2 2 0 012-2h2a2 2 0 012 2m0 10V7m0 10a2 2 0 002 2h2a2 2 0 002-2V7a2 2 0 00-2-2h-2a2 2 0 00-2 2" /></Svg>,
    Target: (props) => <Svg {...props}><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5" /><circle cx="12" cy="12" r="1" /></Svg>,
    Design: (props) => <Svg {...props}><path d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z" /></Svg>,
    Logout: (props) => <Svg {...props}><path d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" /></Svg>,
    Back: (props) => <Svg {...props}><path d="M10 19l-7-7m0 0l7-7m-7 7h18" /></Svg>,
    Settings: (props) => <Svg {...props}><path d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z" /><path d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /></Svg>,
    Chart: (props) => <Svg {...props}><path d="M11 3.055A9.001 9.001 0 1020.945 13H11V3.055z" /><path d="M20.488 9H15V3.512A9.025 9.025 0 0120.488 9z" /></Svg>,
    Marketing: (props) => <Svg {...props}><path d="M3 11.5v1A2.5 2.5 0 005.5 15H8l4.8 3.2a1 1 0 001.55-.83V6.63a1 1 0 00-1.55-.83L8 9H5.5A2.5 2.5 0 003 11.5z" /><path d="M15 9a5 5 0 010 6M17.5 7a8 8 0 010 10" /></Svg>,
    Whatsapp: (props) => <Svg {...props}><path d="M5 19l1.2-3.4A8 8 0 1 1 9 18.2L5 19Z" /><path d="M9.5 8.8c.3 3 2.1 4.8 5.2 5.7l1.1-1.4-2-1-1 1c-1.1-.5-1.9-1.3-2.4-2.4l1-1-1-2-1.4 1.1Z" /></Svg>,
    ExternalLink: (props) => <Svg {...props}><path d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" /></Svg>,
    Search: (props) => <Svg {...props}><path d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"/></Svg>,
    User: (props) => <Svg {...props}><path d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" /></Svg>,
    Alert: (props) => <Svg {...props}><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="8" x2="12" y2="12"></line><line x1="12" y1="16" x2="12.01" y2="16"></line></Svg>,
    ArrowRight: (props) => <Svg {...props}><path d="M13 7l5 5m0 0l-5 5m5-5H6" /></Svg>,
    Archive: (props) => <Svg {...props}><path d="M5 8h14M5 8a2 2 0 110-4h14a2 2 0 110 4M5 8v10a2 2 0 002 2h10a2 2 0 002-2V8m-9 4h4" /></Svg>,
    Link: (props) => <Svg {...props}><path d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1" /></Svg>,
    Info: (props) => <Svg {...props}><path d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></Svg>,
    Eye: (props) => <Svg {...props}><path d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"/><path d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"/></Svg>,
    Bell: (props) => <Svg {...props}><path d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" /></Svg>,
    Calendar: (props) => <Svg {...props}><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 11h18" /></Svg>,
    Refresh: (props) => <Svg {...props}><path d="M21 12a9 9 0 1 1-2.64-6.36M21 3v6h-6" /></Svg>,
    TrendingUp: (props) => <Svg {...props}><path d="m22 7-8.5 8.5-5-5L2 17" />
            <path d="M16 7h6v6" /></Svg>,
    TrendingDown: (props) => <Svg {...props}><path d="m22 17-8.5-8.5-5 5L2 7" />
            <path d="M16 17h6v-6" /></Svg>,
    Balance: (props) => <Svg {...props}><path d="M12 3v18M5 7h14M7 7l-4 6h8l-4-6Zm10 0-4 6h8l-4-6Z" /></Svg>,
    Filter: (props) => <Svg {...props}><path d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.5a1 1 0 01-.3.7L14 13.9V19l-4 2v-7.1L3.3 7.2A1 1 0 013 6.5V4z" /></Svg>,
    Download: (props) => <Svg {...props}><path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4" /></Svg>,
    Card: (props) => <Svg {...props}><path d="M3 10h18M7 15h1m4 0h5M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z" /></Svg>,
    ArrowDown: (props) => <Svg {...props}><path d="M19 14l-7 7m0 0l-7-7m7 7V3" /></Svg>,
    Sparkles: (props) => <Svg {...props}><path d="m12 3 1.8 4.7L18 9.5l-4.2 1.8L12 16l-1.8-4.7L6 9.5l4.2-1.8L12 3Z" />
            <path d="m19 15 .8 2 .2.8.8.2 2 .8-2 .8-.8.2-.2.8-.8 2-.8-2-.2-.8-.8-.2-2-.8 2-.8.8-.2.2-.8.8-2Z" /></Svg>,
    Bank: (props) => <Svg {...props}><path d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" /></Svg>,
    ArrowUp: (props) => <Svg {...props}><path d="M5 10l7-7m0 0l7 7m-7-7v18" /></Svg>,
    ChevronDown: (props) => <Svg {...props}><path d="M19 9l-7 7-7-7" /></Svg>,
    ChevronUp: (props) => <Svg {...props}><path d="M5 15l7-7 7 7" /></Svg>,
    History: (props) => <Svg {...props}><path d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" /></Svg>,
    Activity: (props) => <Svg {...props}><path d="M3 12h4l3-8 4 16 3-8h4" /></Svg>,
    Save: (props) => <Svg {...props}><path d="M8 7H5a2 2 0 00-2 2v9a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-3m-1 4l-3 3m0 0l-3-3m3 3V4" /></Svg>,
    ChevronRight: (props) => <Svg {...props}><path d="M9 18l6-6-6-6" /></Svg>,
    More: (props) => <Svg {...props}><circle cx="5" cy="12" r="1.5" />
            <circle cx="12" cy="12" r="1.5" />
            <circle cx="19" cy="12" r="1.5" /></Svg>,
    Car: (props) => <Svg {...props}><path d="M5 16l1.5-4.5A2 2 0 018.4 10h7.2a2 2 0 011.9 1.5L19 16" />
            <path d="M4 16h16v3H4zM7 19h.01M17 19h.01" /></Svg>,
    Tools: (props) => <Svg {...props}><path d="m14 6 4 4M3 21l7-7M14 3l7 7-4 4-7-7zM5 12l7 7" /></Svg>,
    Travel: (props) => <Svg {...props}><path d="M2 16l20-6-6 8-4-2-2 4-2-5-6 1z" /></Svg>,
    Medical: (props) => <Svg {...props}><path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6z" /></Svg>,
    Note: (props) => <Svg {...props}><path d="M7 3h7l5 5v13H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z" />
            <path d="M14 3v6h6" /></Svg>,
    Image: (props) => <Svg {...props}><path d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"/></Svg>,
    Share: (props) => <Svg {...props}><path d="M12 16V3m0 0L7 8m5-5l5 5M5 13v6a2 2 0 002 2h10a2 2 0 002-2v-6" /></Svg>,
    Return: (props) => <Svg {...props}><path d="M3 10h11a4 4 0 010 8H7m-4-8l4-4m-4 4l4 4" /></Svg>,
    Unlock: (props) => <Svg {...props}><path d="M8 11V7a4 4 0 118 0v2M5 11h14v10H5z" /></Svg>,
    Fabric: (props) => <Svg {...props}><path d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10"/></Svg>,
    Tag: (props) => <Svg {...props}><path d="M20 13.5 13.5 20a2.1 2.1 0 0 1-3 0L4 13.5V4h9.5L20 10.5a2.1 2.1 0 0 1 0 3Z" />
            <path d="M8 8h.01" /></Svg>,
    Qr: (props) => <Svg {...props}><path d="M4 4h6v6H4V4ZM14 4h6v6h-6V4ZM4 14h6v6H4v-6ZM14 14h2v2h-2v-2ZM18 14h2v6h-4v-2h2v-4ZM14 18h2v2h-2v-2Z" /></Svg>,
    Power: (props) => <Svg {...props}><path d="M12 3v8" />
            <path d="M7 6.75a8 8 0 1 0 10 0" /></Svg>,
    Phone: (props) => <Svg {...props}><path d="M6.5 4.75 8.4 3.6a1.8 1.8 0 0 1 2.45.6l1.05 1.78a1.8 1.8 0 0 1-.35 2.25l-1.15 1.06a11.7 11.7 0 0 0 4.31 4.31l1.06-1.15a1.8 1.8 0 0 1 2.25-.35l1.78 1.05a1.8 1.8 0 0 1 .6 2.45l-1.15 1.9a2.5 2.5 0 0 1-2.64 1.16C10.96 17.7 6.3 13.04 5.34 7.39A2.5 2.5 0 0 1 6.5 4.75Z" /></Svg>,
    Audio: (props) => <Svg {...props}><path d="M12 18.75a6 6 0 0 0 6-6v-1.5m-6 7.5a6 6 0 0 1-6-6v-1.5m6 7.5v3.75m-3.75 0h7.5M12 15.75a3 3 0 0 1-3-3V4.5a3 3 0 1 1 6 0v8.25a3 3 0 0 1-3 3Z" /></Svg>,
    Menu: (props) => <Svg {...props}><path d="M4 6h16M4 12h16M4 18h16" /></Svg>,
};
Icons.Plus = Icons.Add;
Icons.Pen = Icons.Design;
Icons.Cutter = Icons.Scissors;
Icons.Client = Icons.Users;
Icons.Finance = Icons.Wallet;
Icons.Money = Icons.Dollar;
Icons.TrendUp = Icons.TrendingUp;
Icons.Trend = Icons.TrendingUp;
Icons.TrendDown = Icons.TrendingDown;
Icons.Megaphone = Icons.Marketing;
Icons.ArrowLeft = Icons.Back;
Icons.MenuIcon = Icons.Menu;
Icons.CloseIcon = Icons.Close;
Icons.CalendarIcon = Icons.Calendar;
Icons.PortalLink = Icons.ExternalLink;
Icons.Deposit = Icons.Add;
Icons.Custom = Icons.Target;
Icons.Emergency = Icons.ShieldCheck;
Icons.House = Icons.Home;
Icons.Debt = Icons.Wallet;
Icons.Renovation = Icons.Tools;
Icons.Spark = Icons.Sparkles;
