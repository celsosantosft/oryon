export function setBoardDragPreview(event) {
    const { currentTarget: card, dataTransfer, clientX, clientY } = event;
    const bounds = card.getBoundingClientRect();
    const preview = card.cloneNode(true);
    preview.setAttribute('aria-hidden', 'true');
    preview.inert = true;

    // Keep the snapshot opaque and bounded to the card on every browser.
    Object.assign(preview.style, {
        position: 'fixed',
        top: `${Math.max(0, bounds.top)}px`,
        left: `${Math.max(0, bounds.left)}px`,
        zIndex: '1000',
        pointerEvents: 'none',
        width: `${bounds.width}px`,
        height: `${bounds.height}px`,
        margin: '0',
        backgroundColor: 'var(--oryon-surface, #fff)',
        opacity: '1',
        borderRadius: '0',
        boxShadow: 'none',
        transform: 'none',
        transition: 'none',
        overflow: 'hidden'
    });
    const actions = preview.querySelector('.card-actions-container');
    if (actions) actions.style.visibility = 'hidden';

    document.body.appendChild(preview);
    try {
        const offsetX = Math.max(0, Math.min(bounds.width, clientX - bounds.left));
        const offsetY = Math.max(0, Math.min(bounds.height, clientY - bounds.top));
        dataTransfer.effectAllowed = 'move';
        dataTransfer.setDragImage(preview, offsetX, offsetY);
    } finally {
        setTimeout(() => preview.remove(), 0);
    }
}
