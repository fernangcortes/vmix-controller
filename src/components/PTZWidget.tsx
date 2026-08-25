import { useState, useEffect, useCallback, useRef } from 'react';
import { ChevronUp, ChevronDown, ChevronLeft, ChevronRight, ZoomIn, ZoomOut, Save, Menu, Activity, Crosshair, Sun, Eye, Settings, Aperture, Video, Clock } from 'lucide-react';

declare const Wfs: any; // Loaded globally from /wfs.js

const getBackendUrl = () => `http://${window.location.hostname}:3001`;
const getSnapshotUrl = (host: string, port: string, key: string) => `http://${host}:${port}/api/v1/image?key=${key}`;
const DEFAULT_CAMERA_IP = '192.168.5.163';

interface PTZWidgetProps { id: string; }

const RAMP_MS = 1000;
const RAMP_STEPS = 12;
const STEP_MS = RAMP_MS / RAMP_STEPS;

const PTZWidget = ({ id }: PTZWidgetProps) => {
    const [activeTab, setActiveTab] = useState('move');
    const [saveMode, setSaveMode] = useState(false);
    const [menuMode, setMenuMode] = useState(false);
    const [speed, setSpeed] = useState(12);
    const [presetSpeed, setPresetSpeed] = useState(8);
    const [imageUrl, setImageUrl] = useState<string | null>(null);
    const [cameraIp, setCameraIp] = useState<string>(localStorage.getItem(`ptz_camera_ip_${id}`) || DEFAULT_CAMERA_IP);
    const [videoFit, setVideoFit] = useState<string>(localStorage.getItem(`ptz_video_fit_${id}`) || 'contain');
    const [vmixInputKey, setVmixInputKey] = useState<string | null>(localStorage.getItem(`ptz_vmix_key_${id}`));
    const [connected, setConnected] = useState(true);
    const [activeBtn, setActiveBtn] = useState<string | null>(null);

    const backendUrl = getBackendUrl();
    const videoRef = useRef<HTMLVideoElement>(null);
    const wfsRef = useRef<any>(null);

    // Ramp state ref (not React state — no re-renders needed)
    const rampRef = useRef<{ interval: ReturnType<typeof setInterval> | null; dir: string | null; curSpeed: number }>({
        interval: null, dir: null, curSpeed: 0
    });
    const zoomRampRef = useRef<{ interval: ReturnType<typeof setInterval> | null; dir: string | null; curSpeed: number }>({
        interval: null, dir: null, curSpeed: 0
    });

    useEffect(() => {
        if (vmixInputKey) localStorage.setItem(`ptz_vmix_key_${id}`, vmixInputKey);
    }, [vmixInputKey, id]);

    useEffect(() => {
        if (cameraIp) localStorage.setItem(`ptz_camera_ip_${id}`, cameraIp);
    }, [cameraIp, id]);

    useEffect(() => {
        if (videoFit) localStorage.setItem(`ptz_video_fit_${id}`, videoFit);
    }, [videoFit, id]);

    // Preview: WebSocket H.264 (default) or vMix snapshot (if key set)
    useEffect(() => {
        if (vmixInputKey) {
            // vMix snapshot polling mode
            if (wfsRef.current) { wfsRef.current.destroy(); wfsRef.current = null; }
            const interval = setInterval(() => {
                setImageUrl(`${getSnapshotUrl('127.0.0.1', '8088', vmixInputKey)}&_=${Date.now()}`);
            }, 500);
            return () => clearInterval(interval);
        } else {
            // WebSocket H.264 live preview (direct from camera)
            setImageUrl(null);
            const cameraWsUrl = `ws://${cameraIp}:8088/live/av0`;
            const initWfs = () => {
                if (typeof Wfs === 'undefined' || !videoRef.current) return;
                if (wfsRef.current) { wfsRef.current.destroy(); wfsRef.current = null; }
                const wfs = new Wfs();
                wfs.attachMedia(videoRef.current, cameraWsUrl);
                videoRef.current.muted = true;
                wfsRef.current = wfs;
                console.log('[PTZ] WebSocket preview started:', cameraWsUrl);
            };
            // Small delay to ensure video element is mounted
            const t = setTimeout(initWfs, 200);
            return () => {
                clearTimeout(t);
                if (wfsRef.current) { wfsRef.current.destroy(); wfsRef.current = null; }
            };
        }
    }, [vmixInputKey, cameraIp]);

    const sendPtz = useCallback(async (endpoint: string, body: any = {}) => {
        try {
            await fetch(`${backendUrl}/api/ptz/${endpoint}`, {
                method: 'POST', headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ ...body, ip: cameraIp })
            });
            setConnected(true);
        } catch { setConnected(false); }
    }, [backendUrl, cameraIp]);

    // ========== EASE-IN / EASE-OUT RAMP for PAN/TILT ==========
    const clearRamp = () => {
        if (rampRef.current.interval) { clearInterval(rampRef.current.interval); rampRef.current.interval = null; }
    };

    const handleMoveDown = (dir: string) => {
        clearRamp();
        setActiveBtn(dir);
        const target = menuMode ? 1 : speed;
        rampRef.current.dir = dir;
        let step = 0;
        // Send first command immediately at speed 1
        sendPtz('move', { direction: dir, speed: 1 });
        rampRef.current.curSpeed = 1;

        rampRef.current.interval = setInterval(() => {
            step++;
            const t = Math.min(step / RAMP_STEPS, 1);
            const eased = t * t; // quadratic ease-in: slow start, fast end
            const s = Math.max(1, Math.round(1 + eased * (target - 1)));
            rampRef.current.curSpeed = s;
            sendPtz('move', { direction: dir, speed: s });
            if (step >= RAMP_STEPS) {
                clearRamp();
                // Final at exact target
                sendPtz('move', { direction: dir, speed: target });
                rampRef.current.curSpeed = target;
            }
        }, STEP_MS);
    };

    const handleMoveUp = () => {
        clearRamp();
        const fromSpeed = rampRef.current.curSpeed || 1;
        const dir = rampRef.current.dir;
        if (!dir) { sendPtz('move', { direction: 'stop' }); setActiveBtn(null); return; }
        let step = 0;

        rampRef.current.interval = setInterval(() => {
            step++;
            const t = Math.min(step / RAMP_STEPS, 1);
            const eased = t * (2 - t); // quadratic ease-out: fast start, slow end
            const s = Math.max(1, Math.round(fromSpeed * (1 - eased)));
            rampRef.current.curSpeed = s;
            if (s <= 1 || step >= RAMP_STEPS) {
                clearRamp();
                sendPtz('move', { direction: 'stop' });
                rampRef.current.dir = null;
                rampRef.current.curSpeed = 0;
                setActiveBtn(null);
            } else {
                sendPtz('move', { direction: dir, speed: s });
            }
        }, STEP_MS);
    };

    // ========== EASE-IN / EASE-OUT for ZOOM ==========
    const clearZoomRamp = () => {
        if (zoomRampRef.current.interval) { clearInterval(zoomRampRef.current.interval); zoomRampRef.current.interval = null; }
    };

    const handleZoomDown = (dir: string) => {
        clearZoomRamp();
        setActiveBtn(`zoom-${dir}`);
        const target = Math.min(7, Math.ceil(speed / 3));
        zoomRampRef.current.dir = dir;
        let step = 0;
        sendPtz('zoom', { direction: dir, speed: 1 });
        zoomRampRef.current.curSpeed = 1;

        zoomRampRef.current.interval = setInterval(() => {
            step++;
            const t = Math.min(step / RAMP_STEPS, 1);
            const s = Math.max(1, Math.round(1 + t * t * (target - 1)));
            zoomRampRef.current.curSpeed = s;
            sendPtz('zoom', { direction: dir, speed: s });
            if (step >= RAMP_STEPS) { clearZoomRamp(); zoomRampRef.current.curSpeed = target; }
        }, STEP_MS);
    };

    const handleZoomUp = () => {
        clearZoomRamp();
        const fromSpeed = zoomRampRef.current.curSpeed || 1;
        const dir = zoomRampRef.current.dir;
        if (!dir) { sendPtz('zoom', { direction: 'stop' }); setActiveBtn(null); return; }
        let step = 0;

        zoomRampRef.current.interval = setInterval(() => {
            step++;
            const t = Math.min(step / RAMP_STEPS, 1);
            const s = Math.max(0, Math.round(fromSpeed * (1 - t * (2 - t))));
            if (s <= 0 || step >= RAMP_STEPS) {
                clearZoomRamp();
                sendPtz('zoom', { direction: 'stop' });
                zoomRampRef.current.dir = null;
                zoomRampRef.current.curSpeed = 0;
                setActiveBtn(null);
            } else {
                sendPtz('zoom', { direction: dir, speed: s });
            }
        }, STEP_MS);
    };

    const handlePreset = (i: number) => {
        if (saveMode) {
            if (window.confirm(`SALVAR (Sobrescrever) Posição ${i}?`)) {
                sendPtz('store-preset', { id: i });
                setSaveMode(false);
            }
        } else {
            sendPtz('preset', { id: i, speed: presetSpeed });
        }
    };

    const handleMenu = (action: string) => sendPtz('menu', { action });
    const handleFocus = (mode: string, direction?: string) => sendPtz('focus', { mode, direction, speed: Math.min(7, Math.ceil(speed / 3)) });
    const handleExposure = (mode: string, action?: string) => sendPtz('exposure', { mode, action });
    const handleWB = (mode: string, action?: string) => sendPtz('wb', { mode, action });
    const handleReset = () => { if (confirm("Resetar conexão VISCA?")) sendPtz('reset'); };

    const ptzStyle = (btnId: string, base: any = {}): React.CSSProperties => ({
        ...base,
        background: activeBtn === btnId ? '#2196f3' : (base.background || '#2a2a2a'),
        color: activeBtn === btnId ? '#fff' : '#eee',
        border: activeBtn === btnId ? '1px solid #64b5f6' : '1px solid #333',
        borderRadius: '6px', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer',
        boxShadow: activeBtn === btnId ? '0 0 14px rgba(33,150,243,0.6)' : '0 2px 4px rgba(0,0,0,0.2)',
        transition: 'background 0.15s ease, box-shadow 0.3s ease, transform 0.15s ease',
        transform: activeBtn === btnId ? 'scale(0.95)' : 'scale(1)',
    });

    return (
        <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', background: '#111', color: '#fff', position: 'relative', overflow: 'hidden' }}>
            {/* Live Video Preview (WebSocket H.264) */}
            {!vmixInputKey && (
                <video ref={videoRef} autoPlay muted playsInline
                    style={{
                        position: 'absolute', top: 0, left: 0, width: '100%', height: '100%',
                        objectFit: videoFit as any, opacity: 0.45, zIndex: 0
                    }}
                />
            )}
            {/* vMix Snapshot Preview */}
            {imageUrl && <div style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundImage: `url(${imageUrl})`, backgroundSize: 'cover', backgroundPosition: 'center', opacity: 0.25, zIndex: 0 }} />}

            {/* Top Bar */}
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '4px', background: 'rgba(0,0,0,0.6)', zIndex: 5, borderBottom: '1px solid #333' }}>
                <div style={{ fontSize: '10px', display: 'flex', alignItems: 'center', gap: '4px', color: connected ? '#4caf50' : '#f44336' }}>
                    <Activity size={10} /> {connected ? 'ONLINE' : 'OFFLINE'}
                </div>
                <button onClick={handleReset} style={{ background: '#d32f2f', border: 'none', color: '#fff', fontSize: '9px', padding: '2px 6px', borderRadius: '3px', cursor: 'pointer', opacity: 0.8 }} title="Fix frozen connection">RESET VISCA</button>
            </div>

            {/* Tabs */}
            <div style={{ display: 'flex', borderBottom: '1px solid #333', background: '#1a1a1a', zIndex: 5 }}>
                <TabButton active={activeTab === 'move'} onClick={() => setActiveTab('move')} icon={<Crosshair size={16} />} label="PTZ" />
                <TabButton active={activeTab === 'image'} onClick={() => setActiveTab('image')} icon={<Aperture size={16} />} label="IMG" />
                <TabButton active={activeTab === 'settings'} onClick={() => setActiveTab('settings')} icon={<Settings size={16} />} label="CFG" />
            </div>

            {/* === MOVE TAB === */}
            {activeTab === 'move' && (
                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', padding: '5px', zIndex: 1, gap: '5px' }}>
                    <div style={{ flex: 1, display: 'flex' }}>
                        <div style={{ flex: 2, display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gridTemplateRows: '1fr 1fr 1fr', gap: '5px' }}>
                            <div />
                            <button style={ptzStyle('up')} onMouseDown={() => handleMoveDown('up')} onMouseUp={handleMoveUp} onMouseLeave={handleMoveUp}><ChevronUp /></button>
                            <div />
                            <button style={ptzStyle('left')} onMouseDown={() => handleMoveDown('left')} onMouseUp={handleMoveUp} onMouseLeave={handleMoveUp}><ChevronLeft /></button>
                            {menuMode ? (
                                <button style={ptzStyle('enter', { background: '#1565c0' })} onClick={() => handleMenu('enter')}>OK</button>
                            ) : (
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#333' }}><Crosshair size={24} /></div>
                            )}
                            <button style={ptzStyle('right')} onMouseDown={() => handleMoveDown('right')} onMouseUp={handleMoveUp} onMouseLeave={handleMoveUp}><ChevronRight /></button>
                            <div />
                            <button style={ptzStyle('down')} onMouseDown={() => handleMoveDown('down')} onMouseUp={handleMoveUp} onMouseLeave={handleMoveUp}><ChevronDown /></button>
                            <div />
                        </div>
                        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', padding: '0 5px', gap: '5px' }}>
                            <button style={{ ...ptzStyle('zoom-in'), flex: 1 }} onMouseDown={() => handleZoomDown('in')} onMouseUp={handleZoomUp} onMouseLeave={handleZoomUp}><ZoomIn size={16} /> In</button>
                            <button style={{ ...ptzStyle('zoom-out'), flex: 1 }} onMouseDown={() => handleZoomDown('out')} onMouseUp={handleZoomUp} onMouseLeave={handleZoomUp}><ZoomOut size={16} /> Out</button>
                        </div>
                    </div>

                    {/* Speed Slider */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '5px', padding: '4px 8px', background: 'rgba(0,0,0,0.3)', borderRadius: '4px' }}>
                        <span style={{ fontSize: '9px', color: '#aaa', width: '38px', fontWeight: 'bold' }}>🏃 {speed}</span>
                        <input type="range" min="1" max="24" step="1" title={`Velocidade Máx: ${speed}`} value={speed} onChange={e => setSpeed(parseInt(e.target.value))} style={{ flex: 1, height: '4px', accentColor: '#2196f3', cursor: 'pointer' }} />
                    </div>

                    {/* Presets + Preset Speed */}
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', background: 'rgba(0,0,0,0.5)', padding: '6px', borderRadius: '4px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                            <Clock size={10} style={{ color: '#ff9800' }} />
                            <span style={{ fontSize: '9px', color: '#ff9800', width: '32px', fontWeight: 'bold' }}>{presetSpeed}</span>
                            <input type="range" min="1" max="24" step="1" title={`Velocidade Preset: ${presetSpeed}`} value={presetSpeed} onChange={e => setPresetSpeed(parseInt(e.target.value))} style={{ flex: 1, height: '3px', accentColor: '#ff9800', cursor: 'pointer' }} />
                        </div>
                        <div style={{ display: 'flex', gap: '5px', alignItems: 'center' }}>
                            <button onClick={() => setSaveMode(!saveMode)} style={{ background: saveMode ? '#e53935' : '#444', color: '#fff', border: 'none', padding: '8px', borderRadius: '4px', display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'all 0.2s ease', boxShadow: saveMode ? '0 0 10px rgba(229,57,53,0.5)' : 'none', animation: saveMode ? 'pulse 1s infinite' : 'none' }} title={saveMode ? "SALVAR Ativo!" : "Salvar"}>
                                <Save size={16} />
                            </button>
                            <div style={{ flex: 1, display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '4px' }}>
                                {[1, 2, 3, 4].map(i => <PresetBtn key={i} num={i} saveMode={saveMode} onClick={() => handlePreset(i)} />)}
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* === IMAGE TAB === */}
            {activeTab === 'image' && (
                <div style={{ flex: 1, display: 'flex', flexDirection: 'column', padding: '10px', gap: '15px', overflowY: 'auto', zIndex: 1, background: 'rgba(5,5,5,0.95)' }}>
                    <ControlGroup label="FOCO" icon={<Eye size={12} />}>
                        <div className="ccu-row">
                            <OptionBtn label="Auto" onClick={() => handleFocus('auto')} tooltip="Foco Automático" />
                            <OptionBtn label="Manual" onClick={() => handleFocus('manual')} tooltip="Controle Manual" />
                            <OptionBtn label="Push" onClick={() => handleFocus('onePush')} tooltip="Focar uma vez" />
                        </div>
                        <div className="ccu-row">
                            <DriveBtn label="◀ NEAR" onDown={() => handleFocus('', 'near')} onUp={() => handleFocus('', 'stop')} color="#1565c0" />
                            <DriveBtn label="FAR ▶" onDown={() => handleFocus('', 'far')} onUp={() => handleFocus('', 'stop')} color="#1565c0" />
                        </div>
                    </ControlGroup>
                    <ControlGroup label="EXPOSIÇÃO" icon={<Sun size={12} />}>
                        <div className="ccu-row">
                            <OptionBtn label="Auto" onClick={() => handleExposure('auto')} tooltip="Auto" />
                            <OptionBtn label="Manual" onClick={() => handleExposure('manual')} tooltip="Manual" />
                            <OptionBtn label="Shutter" onClick={() => handleExposure('shutter')} tooltip="Prioridade Shutter" />
                        </div>
                        <div style={{ display: 'flex', gap: '8px', marginTop: '5px' }}>
                            <StepControl label="IRIS" onUp={() => handleExposure('', 'irisUp')} onDown={() => handleExposure('', 'irisDown')} />
                            <StepControl label="GAIN" onUp={() => handleExposure('', 'gainUp')} onDown={() => handleExposure('', 'gainDown')} />
                        </div>
                    </ControlGroup>
                    <ControlGroup label="WHITE BALANCE" icon={<Aperture size={12} />}>
                        <div className="ccu-row">
                            <OptionBtn label="Auto" onClick={() => handleWB('auto')} />
                            <OptionBtn label="Indoor 💡" onClick={() => handleWB('indoor')} />
                            <OptionBtn label="Outdoor ☀️" onClick={() => handleWB('outdoor')} />
                        </div>
                        <div className="ccu-row" style={{ marginTop: '5px' }}>
                            <OptionBtn label="Set Manual" onClick={() => handleWB('onePush')} />
                            <OptionBtn label="⚡ TRIGGER WB" onClick={() => handleWB('', 'trigger')} />
                        </div>
                    </ControlGroup>
                </div>
            )}

            {/* === SETTINGS TAB === */}
            {activeTab === 'settings' && (
                <div style={{ flex: 1, padding: '10px', zIndex: 1, background: 'rgba(5,5,5,0.95)', display: 'flex', flexDirection: 'column', gap: '15px' }}>
                    <ControlGroup label="CAMERA IP (VISCA / WS)" icon={<Crosshair size={12} />}>
                        <input type="text" placeholder="IP da Câmera (ex: 192.168.5.163)" value={cameraIp} onChange={e => setCameraIp(e.target.value)} style={{ padding: '8px', background: '#333', color: '#fff', border: '1px solid #555', borderRadius: '4px' }} />
                    </ControlGroup>
                    <ControlGroup label="PROPORÇÃO DO VÍDEO (ASPECT RATIO)" icon={<Aperture size={12} />}>
                        <div className="ccu-row">
                            <OptionBtn label="16:9 Real (Contain)" onClick={() => setVideoFit('contain')} tooltip="Exibe imagem 16:9 completa sem cortes" />
                            <OptionBtn label="Preencher (Cover)" onClick={() => setVideoFit('cover')} tooltip="Preenche todo o widget cortando bordas" />
                            <OptionBtn label="Esticar (Fill)" onClick={() => setVideoFit('fill')} tooltip="Força esticar 16:9 em todo o espaço" />
                        </div>
                    </ControlGroup>
                    <ControlGroup label="VMIX" icon={<Video size={12} />}>
                        <input type="text" placeholder="Input Key" value={vmixInputKey || ''} onChange={e => setVmixInputKey(e.target.value)} style={{ padding: '8px', background: '#333', color: '#fff', border: '1px solid #555', borderRadius: '4px' }} />
                    </ControlGroup>
                    <ControlGroup label="CAMERA OSD" icon={<Menu size={12} />}>
                        <button onClick={() => setMenuMode(!menuMode)} style={{ padding: '10px', background: menuMode ? '#2196f3' : '#333', color: '#fff', border: 'none', borderRadius: '4px', cursor: 'pointer', transition: 'all 0.2s ease' }}>
                            {menuMode ? '🟢 CONTROLE REMOTO ATIVO' : 'ATIVAR CONTROLE REMOTO'}
                        </button>
                        {menuMode && <div className="ccu-row"><OptionBtn label="Toggle Menu" onClick={() => handleMenu('toggle')} /><OptionBtn label="Back" onClick={() => handleMenu('back')} /></div>}
                    </ControlGroup>
                </div>
            )}

            <style>{`
                @keyframes pulse { 0%,100%{opacity:1} 50%{opacity:0.6} }
                .ccu-row { display: flex; gap: 8px; width: 100%; }
            `}</style>
        </div>
    );
};

// --- Sub-components ---
const TabButton = ({ active, onClick, icon, label }: any) => (
    <button onClick={onClick} style={{ flex: 1, padding: '10px 0', background: active ? '#222' : 'transparent', border: 'none', borderBottom: active ? '2px solid #2196f3' : '2px solid transparent', color: active ? '#fff' : '#666', cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '2px', fontSize: '9px', transition: 'all 0.2s ease' }}>
        {icon} {label}
    </button>
);

const ControlGroup = ({ label, icon, children }: any) => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', paddingBottom: '10px', borderBottom: '1px solid #222' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '10px', fontWeight: 'bold', color: '#888', textTransform: 'uppercase' as const }}>{icon} {label}</div>
        {children}
    </div>
);

const OptionBtn = ({ label, onClick, tooltip }: any) => {
    const [p, setP] = useState(false);
    return (
        <button onClick={onClick} onMouseDown={() => setP(true)} onMouseUp={() => setTimeout(() => setP(false), 250)} onMouseLeave={() => setP(false)} title={tooltip}
            style={{ flex: 1, padding: '8px 4px', background: p ? '#2196f3' : '#333', color: p ? '#fff' : '#ccc', border: 'none', borderRadius: '4px', fontSize: '10px', cursor: 'pointer', transition: 'all 0.15s ease', transform: p ? 'scale(0.95)' : 'scale(1)', boxShadow: p ? '0 0 8px rgba(33,150,243,0.5)' : 'none' }}>
            {label}
        </button>
    );
};

const DriveBtn = ({ label, onDown, onUp, color }: any) => {
    const [p, setP] = useState(false);
    return (
        <button onMouseDown={() => { setP(true); onDown(); }} onMouseUp={() => { setP(false); onUp(); }} onMouseLeave={() => { setP(false); onUp(); }}
            style={{ flex: 1, padding: '10px', background: p ? (color || '#2196f3') : '#444', color: '#fff', border: p ? '1px solid #64b5f6' : '1px solid #555', borderRadius: '4px', fontSize: '10px', cursor: 'pointer', fontWeight: 'bold', transition: 'all 0.15s ease', transform: p ? 'scale(0.97)' : 'scale(1)', boxShadow: p ? `0 0 10px ${color || '#2196f3'}60` : 'none' }}>
            {label}
        </button>
    );
};

const StepControl = ({ label, onUp, onDown }: any) => {
    const [a, setA] = useState<string | null>(null);
    const flash = (d: string, fn: () => void) => { setA(d); fn(); setTimeout(() => setA(null), 250); };
    return (
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', background: '#222', padding: '6px', borderRadius: '4px', gap: '4px' }}>
            <span style={{ fontSize: '8px', textAlign: 'center', color: '#888', fontWeight: 'bold' }}>{label}</span>
            <div style={{ display: 'flex', gap: '4px' }}>
                <button onClick={() => flash('d', onDown)} style={{ flex: 1, padding: '8px 0', background: a === 'd' ? '#f44336' : '#333', border: 'none', color: '#fff', cursor: 'pointer', borderRadius: '3px', fontSize: '14px', fontWeight: 'bold', transition: 'all 0.15s ease', transform: a === 'd' ? 'scale(0.93)' : 'scale(1)' }}>−</button>
                <button onClick={() => flash('u', onUp)} style={{ flex: 1, padding: '8px 0', background: a === 'u' ? '#4caf50' : '#333', border: 'none', color: '#fff', cursor: 'pointer', borderRadius: '3px', fontSize: '14px', fontWeight: 'bold', transition: 'all 0.15s ease', transform: a === 'u' ? 'scale(0.93)' : 'scale(1)' }}>+</button>
            </div>
        </div>
    );
};

const PresetBtn = ({ num, saveMode, onClick }: any) => {
    const [p, setP] = useState(false);
    return (
        <button onClick={() => { setP(true); onClick(); setTimeout(() => setP(false), 400); }}
            style={{ background: p ? '#fff' : (saveMode ? '#b71c1c' : '#333'), color: p ? '#000' : '#fff', border: p ? '1px solid #fff' : '1px solid #555', borderRadius: '3px', padding: '8px 0', fontSize: '11px', cursor: 'pointer', fontWeight: 'bold', transition: 'all 0.15s ease', transform: p ? 'scale(0.93)' : 'scale(1)', boxShadow: p ? '0 0 12px rgba(255,255,255,0.5)' : 'none' }}
            title={saveMode ? `GRAVAR ${num}` : `Preset ${num}`}>
            {num}
        </button>
    );
};

export default PTZWidget;
