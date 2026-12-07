import React, { useEffect, useId, useRef, useState } from 'react';
import { Html5Qrcode, Html5QrcodeSupportedFormats } from 'html5-qrcode';
import { Camera, X, RefreshCw, Flashlight, Keyboard, CheckCircle2 } from 'lucide-react';
import { playBeep } from '../hooks/useBarcodeScanner';

const SUPPORTED_FORMATS = [
    Html5QrcodeSupportedFormats.EAN_13,
    Html5QrcodeSupportedFormats.EAN_8,
    Html5QrcodeSupportedFormats.UPC_A,
    Html5QrcodeSupportedFormats.UPC_E,
    Html5QrcodeSupportedFormats.CODE_128,
    Html5QrcodeSupportedFormats.CODE_39,
    Html5QrcodeSupportedFormats.ITF,
    Html5QrcodeSupportedFormats.QR_CODE,
];

const CameraBarcodeScannerModal = ({
    onScan,
    onClose,
    continuous = false,
    title = 'Scan Barcode with Camera',
    lastScanMessage = '',
}) => {
    const rawId = useId();
    const containerId = `chhotashop-qr-${rawId.replace(/[^a-zA-Z0-9]/g, '')}`;

    const [cameras, setCameras] = useState([]);
    const [activeCameraIdx, setActiveCameraIdx] = useState(0);
    const [torchOn, setTorchOn] = useState(false);
    const [torchSupported, setTorchSupported] = useState(false);
    const [cameraError, setCameraError] = useState('');
    const [starting, setStarting] = useState(true);
    const [manualCode, setManualCode] = useState('');
    const [recentBanner, setRecentBanner] = useState('');

    const qrRef = useRef(null);
    const isRunningRef = useRef(false);
    const mountedRef = useRef(true);
    const lastScanRef = useRef({ code: '', ts: 0 });
    const onScanRef = useRef(onScan);
    const onCloseRef = useRef(onClose);

    useEffect(() => {
        onScanRef.current = onScan;
        onCloseRef.current = onClose;
    }, [onScan, onClose]);

    const stopScannerSafely = async () => {
        const scanner = qrRef.current;
        if (!scanner) return;
        if (isRunningRef.current) {
            isRunningRef.current = false;
            try {
                await scanner.stop();
            } catch {
                // ignore stop errors on rapid close
            }
        }
        try {
            await scanner.clear();
        } catch {
            // ignore clear errors
        }
    };

    const startWithTarget = async (cameraConfig) => {
        setStarting(true);
        setCameraError('');
        setTorchOn(false);
        setTorchSupported(false);

        await stopScannerSafely();
        if (!mountedRef.current) return;

        const scanner = new Html5Qrcode(containerId, {
            formatsToSupport: SUPPORTED_FORMATS,
            verbose: false,
        });
        qrRef.current = scanner;

        try {
            await scanner.start(
                cameraConfig,
                {
                    fps: 12,
                    qrbox: (vw, vh) => {
                        const width = Math.min(300, Math.max(180, Math.floor(vw * 0.78)));
                        const height = Math.min(180, Math.max(110, Math.floor(vh * 0.42)));
                        return { width, height };
                    },
                    aspectRatio: 1.333,
                },
                async (decodedText) => {
                    const clean = (decodedText || '').trim();
                    if (!clean) return;
                    const now = Date.now();
                    if (
                        lastScanRef.current.code === clean &&
                        now - lastScanRef.current.ts < 1500
                    ) {
                        return;
                    }
                    lastScanRef.current = { code: clean, ts: now };
                    playBeep();
                    if (mountedRef.current) {
                        setRecentBanner(`Scanned: ${clean}`);
                    }

                    if (!continuous) {
                        await stopScannerSafely();
                        onScanRef.current?.(clean);
                        onCloseRef.current?.();
                    } else {
                        onScanRef.current?.(clean);
                    }
                },
                () => {
                    // Per-frame decode misses are normal; ignore cleanly
                }
            );

            if (!mountedRef.current) {
                await stopScannerSafely();
                return;
            }
            isRunningRef.current = true;

            try {
                const caps = scanner.getRunningTrackCameraCapabilities();
                if (caps?.torchFeature?.()?.isSupported()) {
                    setTorchSupported(true);
                }
            } catch {
                setTorchSupported(false);
            }
        } catch (err) {
            if (mountedRef.current) {
                setCameraError(
                    err?.message ||
                        'Could not access camera. Allow camera permission in browser or enter barcode manually below.'
                );
            }
        } finally {
            if (mountedRef.current) setStarting(false);
        }
    };

    useEffect(() => {
        mountedRef.current = true;
        let cancelled = false;

        const init = async () => {
            try {
                const devs = await Html5Qrcode.getCameras();
                if (cancelled || !mountedRef.current) return;
                if (devs && devs.length > 0) {
                    setCameras(devs);
                    const backIdx = devs.findIndex((d) => /back|rear|environment/i.test(d.label || ''));
                    const chosenIdx = backIdx >= 0 ? backIdx : devs.length - 1;
                    setActiveCameraIdx(chosenIdx);
                    await startWithTarget(devs[chosenIdx].id);
                    return;
                }
            } catch {
                // Fall back to facingMode environment
            }
            if (!cancelled && mountedRef.current) {
                await startWithTarget({ facingMode: 'environment' });
            }
        };

        init();

        return () => {
            cancelled = true;
            mountedRef.current = false;
            stopScannerSafely();
        };
    }, []);

    const handleSwitchCamera = async () => {
        if (cameras.length < 2) return;
        const nextIdx = (activeCameraIdx + 1) % cameras.length;
        setActiveCameraIdx(nextIdx);
        await startWithTarget(cameras[nextIdx].id);
    };

    const handleToggleTorch = async () => {
        const scanner = qrRef.current;
        if (!scanner || !isRunningRef.current) return;
        try {
            const caps = scanner.getRunningTrackCameraCapabilities();
            const torch = caps?.torchFeature?.();
            if (torch && torch.isSupported()) {
                const next = !torchOn;
                await torch.apply(next);
                setTorchOn(next);
            }
        } catch {
            // ignore torch error
        }
    };

    const handleManualSubmit = async (e) => {
        e.preventDefault();
        const clean = manualCode.trim();
        if (!clean) return;
        playBeep();
        if (!continuous) {
            await stopScannerSafely();
            onScanRef.current?.(clean);
            onCloseRef.current?.();
        } else {
            onScanRef.current?.(clean);
            setRecentBanner(`Added: ${clean}`);
            setManualCode('');
        }
    };

    const handleClose = async () => {
        await stopScannerSafely();
        onClose();
    };

    return (
        <div className="fixed inset-0 bg-black/75 backdrop-blur-sm z-[60] flex items-center justify-center p-3">
            <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden flex flex-col">
                {/* Header */}
                <div className="px-4 py-3 bg-gray-900 text-white flex items-center justify-between">
                    <div className="flex items-center gap-2">
                        <Camera size={18} className="text-orange-400" />
                        <h3 className="font-bold text-sm">{title}</h3>
                    </div>
                    <div className="flex items-center gap-1.5">
                        {torchSupported && (
                            <button
                                type="button"
                                onClick={handleToggleTorch}
                                className={`p-1.5 rounded-lg text-xs font-bold transition ${
                                    torchOn ? 'bg-amber-400 text-gray-900' : 'bg-gray-800 text-gray-200 hover:bg-gray-700'
                                }`}
                                title="Toggle Flashlight"
                            >
                                <Flashlight size={16} />
                            </button>
                        )}
                        {cameras.length > 1 && (
                            <button
                                type="button"
                                onClick={handleSwitchCamera}
                                className="p-1.5 rounded-lg bg-gray-800 hover:bg-gray-700 text-gray-200 transition"
                                title="Switch Camera"
                            >
                                <RefreshCw size={16} />
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={handleClose}
                            className="p-1.5 rounded-lg bg-gray-800 hover:bg-red-600 text-gray-200 transition"
                            title="Close"
                        >
                            <X size={16} />
                        </button>
                    </div>
                </div>

                {/* Live Camera Preview */}
                <div className="p-3 bg-black relative min-h-[260px] flex items-center justify-center">
                    <div id={containerId} className="w-full overflow-hidden rounded-lg" />
                    {starting && !cameraError && (
                        <div className="absolute inset-0 flex items-center justify-center bg-black/60 text-white text-xs font-bold">
                            Starting camera...
                        </div>
                    )}
                    {cameraError && (
                        <div className="p-4 text-center text-red-200 text-xs space-y-2">
                            <p className="font-bold text-red-400">Camera Unavailable</p>
                            <p>{cameraError}</p>
                        </div>
                    )}
                </div>

                {/* Continuous Scan Feedback */}
                {(lastScanMessage || recentBanner) && (
                    <div className="px-4 py-2 bg-emerald-50 border-y border-emerald-200 text-emerald-800 text-xs font-bold flex items-center gap-2">
                        <CheckCircle2 size={15} className="shrink-0" />
                        <span className="truncate">{lastScanMessage || recentBanner}</span>
                    </div>
                )}

                {/* Manual Barcode Fallback */}
                <form onSubmit={handleManualSubmit} className="p-3.5 bg-gray-50 border-t flex items-center gap-2">
                    <div className="relative flex-1">
                        <Keyboard size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
                        <input
                            type="text"
                            value={manualCode}
                            onChange={(e) => setManualCode(e.target.value)}
                            placeholder="Or type barcode manually..."
                            className="w-full pl-8 pr-3 py-2 text-xs bg-white border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-orange-500"
                        />
                    </div>
                    <button
                        type="submit"
                        className="px-3.5 py-2 bg-orange-600 hover:bg-orange-700 text-white text-xs font-bold rounded-lg shrink-0"
                    >
                        {continuous ? 'Add' : 'Use'}
                    </button>
                    {continuous && (
                        <button
                            type="button"
                            onClick={handleClose}
                            className="px-3 py-2 bg-gray-200 hover:bg-gray-300 text-gray-800 text-xs font-bold rounded-lg shrink-0"
                        >
                            Done
                        </button>
                    )}
                </form>
            </div>
        </div>
    );
};

export default CameraBarcodeScannerModal;
