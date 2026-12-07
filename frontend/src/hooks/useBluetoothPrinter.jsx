import React, { createContext, useContext, useState, useRef, useCallback } from 'react';
import { buildInvoiceEscPos, buildTestPrintEscPos, buildKotEscPos, buildRawBtUrl } from '../utils/escpos';

// Standard BLE Thermal Printer GATT Services (Rugtek, Everycom, Shreyans, Gprinter, Hoin, EPSON, etc.)
const KNOWN_PRINTER_SERVICES = [
    '000018f0-0000-1000-8000-00805f9b34fb',
    'e7810a71-73ae-499d-8c15-faa9aef0c3f2',
    '49535343-fe7d-4ae5-8fa9-9fafd205e455',
    '0000ff00-0000-1000-8000-00805f9b34fb',
    '0000ffe0-0000-1000-8000-00805f9b34fb',
    '0000ae30-0000-1000-8000-00805f9b34fb',
    '00001800-0000-1000-8000-00805f9b34fb',
];

const BluetoothPrinterContext = createContext(null);

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export function BluetoothPrinterProvider({ children }) {
    const isBluetoothSupported = typeof navigator !== 'undefined' && 'bluetooth' in navigator;

    const [connected, setConnected] = useState(false);
    const [printerName, setPrinterName] = useState('');
    const [printing, setPrinting] = useState(false);
    const [printerError, setPrinterError] = useState('');

    const deviceRef = useRef(null);
    const charRef = useRef(null);

    const clearPrinterError = useCallback(() => setPrinterError(''), []);

    const findWritableCharacteristic = async (server) => {
        const services = await server.getPrimaryServices();
        for (const service of services) {
            try {
                const chars = await service.getCharacteristics();
                const writable = chars.find(
                    (c) => c.properties?.writeWithoutResponse || c.properties?.write
                );
                if (writable) return writable;
            } catch {
                // Skip unreadable GATT service
            }
        }
        return null;
    };

    const connectPrinter = useCallback(async () => {
        setPrinterError('');
        if (!isBluetoothSupported) {
            const msg = 'Web Bluetooth is supported on Android Chrome / Desktop Chrome. On iOS or Classic BT printers, use RawBT or System Print.';
            setPrinterError(msg);
            return false;
        }
        try {
            const device = await navigator.bluetooth.requestDevice({
                acceptAllDevices: true,
                optionalServices: KNOWN_PRINTER_SERVICES,
            });

            device.addEventListener('gattserverdisconnected', () => {
                setConnected(false);
                charRef.current = null;
            });

            const server = await device.gatt.connect();
            const writable = await findWritableCharacteristic(server);
            if (!writable) {
                throw new Error('Connected device does not expose a writable thermal printer characteristic.');
            }

            deviceRef.current = device;
            charRef.current = writable;
            setPrinterName(device.name || 'Bluetooth Thermal Printer');
            setConnected(true);
            return true;
        } catch (err) {
            if (err?.name !== 'NotFoundError') {
                setPrinterError(err?.message || 'Could not pair Bluetooth printer.');
            }
            return false;
        }
    }, [isBluetoothSupported]);

    const disconnectPrinter = useCallback(() => {
        try {
            if (deviceRef.current?.gatt?.connected) {
                deviceRef.current.gatt.disconnect();
            }
        } catch {
            // ignore
        }
        deviceRef.current = null;
        charRef.current = null;
        setConnected(false);
        setPrinterName('');
    }, []);

    const ensureConnected = useCallback(async () => {
        if (charRef.current && deviceRef.current?.gatt?.connected) {
            return true;
        }
        if (deviceRef.current?.gatt && !deviceRef.current.gatt.connected) {
            try {
                const server = await deviceRef.current.gatt.connect();
                const writable = await findWritableCharacteristic(server);
                if (writable) {
                    charRef.current = writable;
                    setConnected(true);
                    return true;
                }
            } catch {
                // Fall through to full picker
            }
        }
        return connectPrinter();
    }, [connectPrinter]);

    const writeBytesChunked = useCallback(async (bytes) => {
        const ch = charRef.current;
        if (!ch) throw new Error('Printer not connected.');

        const writeSlice = async (chunk) => {
            if (ch.properties?.writeWithoutResponse && typeof ch.writeValueWithoutResponse === 'function') {
                await ch.writeValueWithoutResponse(chunk);
            } else {
                await ch.writeValue(chunk);
            }
        };

        let chunkSize = 80;
        for (let offset = 0; offset < bytes.length; ) {
            const slice = bytes.subarray(offset, offset + chunkSize);
            try {
                await writeSlice(slice);
                offset += chunkSize;
                await sleep(20);
            } catch (err) {
                // Some BLE printers restrict MTU payload to 20 bytes
                if (chunkSize > 20) {
                    chunkSize = 20;
                } else {
                    throw err;
                }
            }
        }
    }, []);

    const printInvoiceBluetooth = useCallback(
        async (sale, shopProfile, paperWidth = '80', includeTokenSlip = null) => {
            setPrinterError('');
            setPrinting(true);
            try {
                const ok = await ensureConnected();
                if (!ok) return false;
                const bytes = buildInvoiceEscPos(sale, shopProfile, paperWidth, includeTokenSlip);
                await writeBytesChunked(bytes);
                return true;
            } catch (err) {
                setPrinterError(err?.message || 'Bluetooth print failed. Try RawBT fallback on Classic BT printers.');
                return false;
            } finally {
                setPrinting(false);
            }
        },
        [ensureConnected, writeBytesChunked]
    );

    const printTestReceipt = useCallback(
        async (shopProfile, paperWidth = '80') => {
            setPrinterError('');
            setPrinting(true);
            try {
                const ok = await ensureConnected();
                if (!ok) return false;
                const bytes = buildTestPrintEscPos(shopProfile, paperWidth);
                await writeBytesChunked(bytes);
                return true;
            } catch (err) {
                setPrinterError(err?.message || 'Bluetooth test print failed.');
                return false;
            } finally {
                setPrinting(false);
            }
        },
        [ensureConnected, writeBytesChunked]
    );

    const printViaRawBt = useCallback((sale, shopProfile, paperWidth = '80', includeTokenSlip = null) => {
        try {
            const bytes = buildInvoiceEscPos(sale, shopProfile, paperWidth, includeTokenSlip);
            const url = buildRawBtUrl(bytes);
            window.location.href = url;
            return true;
        } catch (err) {
            setPrinterError(err?.message || 'Failed to launch RawBT.');
            return false;
        }
    }, []);

    const printKotBluetooth = useCallback(
        async (kot, shopProfile, paperWidth = '58') => {
            setPrinterError('');
            setPrinting(true);
            try {
                const ok = await ensureConnected();
                if (!ok) return false;
                const bytes = buildKotEscPos({ kot, shopProfile, paperWidth });
                await writeBytesChunked(bytes);
                return true;
            } catch (err) {
                setPrinterError(err?.message || 'Bluetooth KOT print failed.');
                return false;
            } finally {
                setPrinting(false);
            }
        },
        [ensureConnected, writeBytesChunked]
    );

    const printKotRawBt = useCallback((kot, shopProfile, paperWidth = '58') => {
        try {
            const bytes = buildKotEscPos({ kot, shopProfile, paperWidth });
            const url = buildRawBtUrl(bytes);
            window.location.href = url;
            return true;
        } catch (err) {
            setPrinterError(err?.message || 'Failed to launch RawBT for KOT.');
            return false;
        }
    }, []);

    return (
        <BluetoothPrinterContext.Provider
            value={{
                isBluetoothSupported,
                connected,
                printerName,
                printing,
                printerError,
                clearPrinterError,
                connectPrinter,
                disconnectPrinter,
                printInvoiceBluetooth,
                printTestReceipt,
                printViaRawBt,
                printKotBluetooth,
                printKotRawBt,
            }}
        >
            {children}
        </BluetoothPrinterContext.Provider>
    );
}

export function useBluetoothPrinter() {
    const ctx = useContext(BluetoothPrinterContext);
    if (!ctx) {
        return {
            isBluetoothSupported: false,
            connected: false,
            printerName: '',
            printing: false,
            printerError: '',
            clearPrinterError: () => {},
            connectPrinter: async () => false,
            disconnectPrinter: () => {},
            printInvoiceBluetooth: async () => false,
            printTestReceipt: async () => false,
            printViaRawBt: () => false,
            printKotBluetooth: async () => false,
            printKotRawBt: () => false,
        };
    }
    return ctx;
}
