import React, { useState, useEffect } from 'react';

// Types (should be imported from a shared types file in future refactor)
interface Widget {
    i: string;
    type: string;
    x: number;
    y: number;
    w: number;
    h: number;
    props: any;
}

interface PreviewWidgetProps {
    w: Widget;
    vmix?: any; // vMix client
    onAction?: (cmd: string, p: any) => void;
    inputs?: any[]; // vMix inputs list
    atemState?: any;
}

export const PreviewWidget: React.FC<PreviewWidgetProps> = ({ w, vmix, onAction, inputs, atemState }) => {
    const inputKey = w.props.inputKey || '';
    const refreshRate = w.props.refreshRate || 1000;

    // --- NDI / Stream Mode ---
    if (inputKey === 'NDI' || inputKey.startsWith('http')) {
        const streamUrl = inputKey.startsWith('http') ? inputKey : 'http://localhost:8001/stream';

        // Determine Tally Border (Future Logic)
        // For now, if inputKey is 'NDI', we assume it's Program/Output 1
        const isProgram = true;
        const borderStyle = isProgram ? '2px solid #ff5252' : '2px solid #444';

        return (
            <div
                style={{
                    width: '100%',
                    height: '100%',
                    position: 'relative',
                    background: '#000',
                    borderRadius: '1px',
                    overflow: 'hidden',
                    border: borderStyle,
                    boxSizing: 'border-box'
                }}
                onClick={() => {
                    // Touch-to-Cut: Cut to Program
                    // If we are viewing Program, maybe this acts as a 'Cut' button for Preview?
                    // Or if we are viewing a specific input, we cut TO it.
                    // For now, since we only see Program, maybe we just flash to confirm click?
                    console.log("NDI Widget Clicked");
                    // if (onAction) onAction('Cut', {}); // Todo: Define what 'Cut' means here
                }}
            >
                <img
                    src={streamUrl}
                    style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                    alt="NDI Stream"
                />
                <div style={{
                    position: 'absolute', bottom: 4, left: 4, padding: '2px 6px',
                    background: 'rgba(200, 0, 0, 0.8)', color: '#fff', fontSize: '10px',
                    fontWeight: 'bold', borderRadius: '4px', pointerEvents: 'none'
                }}>
                    LIVE NDI
                </div>
            </div>
        );
    }

    // --- Snapshot Mode (Double Buffering) ---
    const [layerA, setLayerA] = useState<{ url: string, z: number, loaded: boolean }>({ url: '', z: 1, loaded: false });
    const [layerB, setLayerB] = useState<{ url: string, z: number, loaded: boolean }>({ url: '', z: 0, loaded: false });
    const [activeLayer, setActiveLayer] = useState<'A' | 'B'>('A');

    // Initial load
    useEffect(() => {
        if (inputKey) {
            const initial = `http://localhost:3001/media/${inputKey}?t=${Date.now()}`;
            setLayerA({ url: initial, z: 2, loaded: false });
            setActiveLayer('A');
        }
    }, [inputKey]);

    // Refresh Loop
    useEffect(() => {
        if (!inputKey) return;

        const interval = setInterval(() => {
            const nextUrl = `http://localhost:3001/media/${inputKey}?t=${Date.now()}`;
            // Load into the INACTIVE layer
            if (activeLayer === 'A') {
                setLayerB({ url: nextUrl, z: 1, loaded: false });
            } else {
                setLayerA({ url: nextUrl, z: 1, loaded: false });
            }
        }, refreshRate);

        return () => clearInterval(interval);
    }, [inputKey, refreshRate, activeLayer]);

    const handleLoad = (layer: 'A' | 'B') => {
        setActiveLayer(layer);
    };

    return (
        <div style={{
            width: '100%', height: '100%', position: 'relative',
            background: '#000', borderRadius: '1px', overflow: 'hidden'
        }}>
            {/* Layer B */}
            <img
                src={layerB.url}
                style={{
                    position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', objectFit: 'cover',
                    opacity: activeLayer === 'B' ? 1 : 0, transition: 'none', zIndex: 1
                }}
                onLoad={() => handleLoad('B')}
                alt=""
            />
            {/* Layer A */}
            <img
                src={layerA.url}
                style={{
                    position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', objectFit: 'cover',
                    opacity: activeLayer === 'A' ? 1 : 0, transition: 'none', zIndex: 1
                }}
                onLoad={() => handleLoad('A')}
                alt=""
            />
            <div style={{
                position: 'absolute', bottom: 4, right: 4, padding: '2px 4px',
                background: 'rgba(0,0,0,0.6)', color: '#fff', fontSize: '10px',
                borderRadius: '2px'
            }}>
                {inputKey}
            </div>
        </div>
    );
};
