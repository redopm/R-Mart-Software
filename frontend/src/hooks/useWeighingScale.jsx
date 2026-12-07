import React, { createContext, useContext, useState, useRef, useCallback, useEffect } from 'react';

const WeighingScaleContext = createContext();

export const useWeighingScale = () => useContext(WeighingScaleContext);

export function parseScaleWeightKg(line) {
    if (!line) return null;
    const text = String(line).trim();
    const match = text.match(/([+-]?\d+(?:\.\d+)?)\s*(kg|g|gm|gms|grams)?/i);
    if (!match) return null;
    const val = parseFloat(match[1]);
    if (Number.isNaN(val) || val < 0) return null;
    const unit = (match[2] || 'kg').toLowerCase();
    if (unit.startsWith('g')) {
        return Math.round((val / 1000) * 1000) / 1000;
    }
    return Math.round(val * 1000) / 1000;
}

export const WeighingScaleProvider = ({ children }) => {
    const isSerialSupported = typeof navigator !== 'undefined' && 'serial' in navigator;

    const [connected, setConnected] = useState(false);
    const [baudRate, setBaudRate] = useState(() => parseInt(localStorage.getItem('chhotashop_scale_baud') || '9600', 10));
    const [rawWeightKg, setRawWeightKg] = useState(0);
    const [tareOffsetKg, setTareOffsetKg] = useState(0);
    const [lastRawLine, setLastRawLine] = useState('');
    const [scaleError, setScaleError] = useState('');

    // Built-in Demo / Manual Scale mode for testing without physical USB hardware
    const [demoEnabled, setDemoEnabled] = useState(false);
    const [demoWeightKg, setDemoWeightKg] = useState(0.5);

    const portRef = useRef(null);
    const readerRef = useRef(null);
    const keepReadingRef = useRef(false);

    useEffect(() => {
        localStorage.setItem('chhotashop_scale_baud', String(baudRate));
    }, [baudRate]);

    const disconnectScale = useCallback(async () => {
        keepReadingRef.current = false;
        try {
            if (readerRef.current) {
                await readerRef.current.cancel();
                readerRef.current.releaseLock();
                readerRef.current = null;
            }
        } catch {}
        try {
            if (portRef.current) {
                await portRef.current.close();
                portRef.current = null;
            }
        } catch {}
        setConnected(false);
        setRawWeightKg(0);
        setTareOffsetKg(0);
    }, []);

    const connectScale = useCallback(
        async (customBaud) => {
            setScaleError('');
            if (!isSerialSupported) {
                setScaleError('Web Serial API is only supported in Chrome / Edge desktop browsers. You can use Test Scale Mode instead.');
                return false;
            }

            try {
                await disconnectScale();
                const port = await navigator.serial.requestPort();
                const rate = Number(customBaud || baudRate || 9600);
                await port.open({ baudRate: rate });
                portRef.current = port;
                keepReadingRef.current = true;
                setConnected(true);
                setDemoEnabled(false);

                const decoder = new TextDecoderStream();
                port.readable.pipeTo(decoder.writable).catch(() => {});
                const reader = decoder.readable.getReader();
                readerRef.current = reader;

                let buffer = '';
                (async () => {
                    try {
                        while (keepReadingRef.current) {
                            const { value, done } = await reader.read();
                            if (done) break;
                            if (value) {
                                buffer += value;
                                const lines = buffer.split(/[\r\n]+/);
                                buffer = lines.pop() || '';
                                for (const line of lines) {
                                    const parsed = parseScaleWeightKg(line);
                                    if (parsed !== null) {
                                        setRawWeightKg(parsed);
                                        setLastRawLine(line.trim());
                                    }
                                }
                            }
                        }
                    } catch (err) {
                        if (keepReadingRef.current) {
                            setScaleError(err.message || 'Scale disconnected');
                            setConnected(false);
                        }
                    }
                })();

                return true;
            } catch (err) {
                setScaleError(err.message || 'Could not connect to USB scale');
                setConnected(false);
                return false;
            }
        },
        [baudRate, disconnectScale, isSerialSupported]
    );

    const tareScale = useCallback(() => {
        if (demoEnabled) {
            setDemoWeightKg(0);
        } else {
            setTareOffsetKg(rawWeightKg);
        }
    }, [demoEnabled, rawWeightKg]);

    useEffect(() => {
        return () => {
            disconnectScale();
        };
    }, [disconnectScale]);

    const active = connected || demoEnabled;
    const liveWeightKg = demoEnabled
        ? Math.max(0, Math.round(Number(demoWeightKg || 0) * 1000) / 1000)
        : Math.max(0, Math.round((rawWeightKg - tareOffsetKg) * 1000) / 1000);

    return (
        <WeighingScaleContext.Provider
            value={{
                isSerialSupported,
                connected,
                active,
                baudRate,
                setBaudRate,
                liveWeightKg,
                lastRawLine,
                scaleError,
                connectScale,
                disconnectScale,
                tareScale,
                demoEnabled,
                setDemoEnabled,
                demoWeightKg,
                setDemoWeightKg,
            }}
        >
            {children}
        </WeighingScaleContext.Provider>
    );
};
