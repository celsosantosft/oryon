import React from 'react';
import { useFinancePreview } from '../utils/financePreview';
import { Drawer, Modal } from './oryon/ui';

export default function FinanceOverlay({ title, onClose, children, legacyStyle, drawer = false }) {
    const preview = useFinancePreview();
    if (!preview) return <div style={legacyStyle}>{children}</div>;
    const Overlay = drawer ? Drawer : Modal;
    return <Overlay isOpen onClose={onClose} title={title} manageFocus>{children}</Overlay>;
}
