import { useEffect, useRef } from 'react';

export function playBeep() {
    try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        const ctx = new AudioCtx();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(1040, ctx.currentTime);
        gain.gain.setValueAtTime(0.08, ctx.currentTime);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.08);
        setTimeout(() => ctx.close().catch(() => {}), 150);
    } catch {
        // Ignore audio restrictions
    }
}

const useBarcodeScanner = (onScan, enabled = true) => {
    const barcodeBuffer = useRef('');
    const lastKeyTime = useRef(Date.now());

    useEffect(() => {
        if (!enabled) return;

        const handleKeyDown = (e) => {
            const activeEl = document.activeElement;
            const isInput = activeEl && (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA' || activeEl.tagName === 'SELECT');
            const isPosSearch = activeEl?.dataset?.posSearch === 'true';

            // If user is typing inside a modal/form input (NOT the main POS search bar), don't hijack unless very rapid scan burst
            const currentTime = Date.now();
            const gap = currentTime - lastKeyTime.current;
            if (gap > 50) {
                barcodeBuffer.current = '';
            }
            lastKeyTime.current = currentTime;

            if (isInput && !isPosSearch && gap > 35 && e.key !== 'Enter') {
                return;
            }

            if (e.key === 'Enter') {
                if (barcodeBuffer.current.length > 3 && !isPosSearch) {
                    e.preventDefault();
                    const scanned = barcodeBuffer.current;
                    barcodeBuffer.current = '';
                    onScan(scanned);
                } else {
                    barcodeBuffer.current = '';
                }
            } else if (e.key.length === 1 && !e.ctrlKey && !e.altKey && !e.metaKey) {
                barcodeBuffer.current += e.key;
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [onScan, enabled]);
};

export default useBarcodeScanner;
