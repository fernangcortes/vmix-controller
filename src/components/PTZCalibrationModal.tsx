import React, { useState } from 'react';
import { X, Check, Camera, RefreshCw, Sliders, Target, Eye, Download, ChevronRight, Layers } from 'lucide-react';
import { LensConfig } from '../utils/ptzMath';

export interface CalibrationSessionItem {
    id: string;
    timestamp: number;
    initialWideBase64?: string;
    selectionOverlayBase64?: string;
    expectedCropBase64?: string;
    finalCameraBase64?: string;
    panDeltaDeg?: number;
    tiltDeltaDeg?: number;
    scaleFactor?: number;
    panTicks?: number;
    tiltTicks?: number;
    targetZoomVisca?: number;
}

interface PTZCalibrationModalProps {
    isOpen: boolean;
    onClose: () => void;
    latestSession: CalibrationSessionItem | null;
    lensHfov: number;
    setLensHfov: (v: number) => void;
    lensMaxZoom: number;
    setLensMaxZoom: (v: number) => void;
    ticksPerDeg: number;
    setTicksPerDeg: (v: number) => void;
    panTrimPercent: number;
    setPanTrimPercent: (v: number) => void;
    tiltTrimPercent: number;
    setTiltTrimPercent: (v: number) => void;
    panFactor: number;
    setPanFactor: (v: number) => void;
    tiltFactor: number;
    setTiltFactor: (v: number) => void;
    onExportSession?: () => void;
}

export const PTZCalibrationModal: React.FC<PTZCalibrationModalProps> = ({
    isOpen,
    onClose,
    latestSession,
    lensHfov,
    setLensHfov,
    lensMaxZoom,
    setLensMaxZoom,
    ticksPerDeg,
    setTicksPerDeg,
    panTrimPercent,
    setPanTrimPercent,
    tiltTrimPercent,
    setTiltTrimPercent,
    panFactor,
    setPanFactor,
    tiltFactor,
    setTiltFactor,
    onExportSession
}) => {
    const [viewMode, setViewMode] = useState<'split' | 'expected_vs_actual' | 'overlay'>('split');
    const [overlayOpacity, setOverlayOpacity] = useState<number>(50);

    if (!isOpen) return null;

    return (
        <div style={{
            position: 'fixed',
            inset: 0,
            zIndex: 9999,
            background: 'rgba(0, 0, 0, 0.85)',
            backdropFilter: 'blur(8px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px'
        }}>
            <div style={{
                background: '#181b22',
                border: '1px solid #00e5ff',
                borderRadius: '8px',
                width: '100%',
                maxWidth: '960px',
                maxHeight: '90vh',
                display: 'flex',
                flexDirection: 'column',
                boxShadow: '0 0 30px rgba(0, 229, 255, 0.4)',
                color: '#fff',
                overflow: 'hidden'
            }}>
                {/* Modal Header */}
                <div style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    padding: '10px 16px',
                    background: '#12141a',
                    borderBottom: '1px solid #333'
                }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <Target size={18} color="#00e5ff" />
                        <span style={{ fontWeight: 'bold', fontSize: '13px', color: '#00e5ff' }}>
                            FERRAMENTA DE CALIBRAÇÃO VISUAL PTZ ROI
                        </span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        {onExportSession && latestSession && (
                            <button
                                onClick={onExportSession}
                                style={{
                                    background: '#2e7d32',
                                    color: '#fff',
                                    border: 'none',
                                    padding: '4px 10px',
                                    borderRadius: '4px',
                                    fontSize: '11px',
                                    fontWeight: 'bold',
                                    cursor: 'pointer',
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: '4px'
                                }}
                                title="Salvar sessão de prints em disco para diagnóstico"
                            >
                                <Download size={12} /> Salvar Prints em Disco
                            </button>
                        )}
                        <button
                            onClick={onClose}
                            style={{
                                background: '#d32f2f',
                                color: '#fff',
                                border: 'none',
                                padding: '4px 8px',
                                borderRadius: '4px',
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center'
                            }}
                        >
                            <X size={14} />
                        </button>
                    </div>
                </div>

                {/* Modal Body */}
                <div style={{ flex: 1, overflowY: 'auto', padding: '12px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    {/* Visual Comparison Grid */}
                    <div style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
                        gap: '10px',
                        background: '#0d1015',
                        padding: '10px',
                        borderRadius: '6px',
                        border: '1px solid #222'
                    }}>
                        {/* 1. Print Inicial com Seleção */}
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                            <div style={{ fontSize: '11px', fontWeight: 'bold', color: '#00e5ff', display: 'flex', alignItems: 'center', gap: '4px' }}>
                                <Camera size={13} /> 1. Print Inicial & Seleção do Operador
                            </div>
                            <div style={{
                                width: '100%',
                                aspectRatio: '16/9',
                                background: '#000',
                                borderRadius: '4px',
                                overflow: 'hidden',
                                position: 'relative',
                                border: '1px solid #333'
                            }}>
                                {latestSession?.selectionOverlayBase64 || latestSession?.initialWideBase64 ? (
                                    <img
                                        src={latestSession.selectionOverlayBase64 || latestSession.initialWideBase64}
                                        alt="Seleção do Operador"
                                        style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                                    />
                                ) : (
                                    <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#666', fontSize: '11px' }}>
                                        Nenhum enquadramento capturado ainda. Selecione uma área no vídeo.
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* 2. Imagem Esperada (Crop 16:9 Alvo) */}
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                            <div style={{ fontSize: '11px', fontWeight: 'bold', color: '#ffca28', display: 'flex', alignItems: 'center', gap: '4px' }}>
                                <Target size={13} /> 2. Resultado Esperado (Alvo 16:9)
                            </div>
                            <div style={{
                                width: '100%',
                                aspectRatio: '16/9',
                                background: '#000',
                                borderRadius: '4px',
                                overflow: 'hidden',
                                position: 'relative',
                                border: '1px solid #333'
                            }}>
                                {latestSession?.expectedCropBase64 ? (
                                    <img
                                        src={latestSession.expectedCropBase64}
                                        alt="Crop Esperado"
                                        style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                                    />
                                ) : (
                                    <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#666', fontSize: '11px' }}>
                                        Aguardando seleção...
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* 3. Imagem Final Real da Câmera */}
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                            <div style={{ fontSize: '11px', fontWeight: 'bold', color: '#4caf50', display: 'flex', alignItems: 'center', gap: '4px' }}>
                                <Eye size={13} /> 3. Posição Final Real da Câmera
                            </div>
                            <div style={{
                                width: '100%',
                                aspectRatio: '16/9',
                                background: '#000',
                                borderRadius: '4px',
                                overflow: 'hidden',
                                position: 'relative',
                                border: '1px solid #333'
                            }}>
                                {latestSession?.finalCameraBase64 ? (
                                    <img
                                        src={latestSession.finalCameraBase64}
                                        alt="Resultado Final da Câmera"
                                        style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                                    />
                                ) : (
                                    <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#666', fontSize: '11px' }}>
                                        Aguardando término do movimento...
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* Metadata & Calculation Diagnostics Pill */}
                    {latestSession && (
                        <div style={{
                            background: '#12141a',
                            border: '1px solid #333',
                            borderRadius: '4px',
                            padding: '8px 12px',
                            display: 'flex',
                            flexWrap: 'wrap',
                            gap: '12px',
                            fontSize: '11px'
                        }}>
                            <div><span style={{ color: '#888' }}>ΔPan:</span> <strong style={{ color: '#ffca28' }}>{latestSession.panDeltaDeg?.toFixed(2)}° ({latestSession.panTicks} ticks)</strong></div>
                            <div><span style={{ color: '#888' }}>ΔTilt:</span> <strong style={{ color: '#ffca28' }}>{latestSession.tiltDeltaDeg?.toFixed(2)}° ({latestSession.tiltTicks} ticks)</strong></div>
                            <div><span style={{ color: '#888' }}>Zoom Pedido:</span> <strong style={{ color: '#00e5ff' }}>{latestSession.scaleFactor?.toFixed(1)}x</strong></div>
                            <div><span style={{ color: '#888' }}>VISCA Zoom:</span> <strong style={{ color: '#00e5ff' }}>0x{latestSession.targetZoomVisca?.toString(16).toUpperCase()}</strong></div>
                        </div>
                    )}

                    {/* Micro-Adjustment & Fine-Tuning Calibration Controls */}
                    <div style={{
                        background: '#12141a',
                        border: '1px solid #333',
                        borderRadius: '6px',
                        padding: '12px',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '10px'
                    }}>
                        <div style={{ fontSize: '12px', fontWeight: 'bold', color: '#64b5f6', display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <Sliders size={14} /> AJUSTES FINOS DE COMPENSAÇÃO & TRIM DE CALIBRAÇÃO
                        </div>

                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
                            {/* Pan Trim Slider */}
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', background: '#1c202a', padding: '8px', borderRadius: '4px' }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10px' }}>
                                    <span style={{ color: '#bbb' }}>↔️ Compensação Pan (Esquerda/Direita):</span>
                                    <strong style={{ color: panTrimPercent === 0 ? '#aaa' : '#00e5ff' }}>
                                        {panTrimPercent > 0 ? `+${panTrimPercent}% (Mais Direita)` : panTrimPercent < 0 ? `${panTrimPercent}% (Mais Esquerda)` : '0%'}
                                    </strong>
                                </div>
                                <input
                                    type="range"
                                    min="-30"
                                    max="30"
                                    step="1"
                                    value={panTrimPercent}
                                    onChange={e => setPanTrimPercent(parseInt(e.target.value, 10))}
                                    style={{ width: '100%', accentColor: '#00e5ff', cursor: 'pointer' }}
                                />
                                <div style={{ display: 'flex', gap: '4px', marginTop: '2px' }}>
                                    <button onClick={() => setPanTrimPercent(panTrimPercent - 5)} style={{ flex: 1, padding: '2px', fontSize: '9px', background: '#333', color: '#fff', border: 'none', borderRadius: '2px', cursor: 'pointer' }}>-5% Esq</button>
                                    <button onClick={() => setPanTrimPercent(0)} style={{ flex: 1, padding: '2px', fontSize: '9px', background: '#444', color: '#fff', border: 'none', borderRadius: '2px', cursor: 'pointer' }}>0%</button>
                                    <button onClick={() => setPanTrimPercent(panTrimPercent + 5)} style={{ flex: 1, padding: '2px', fontSize: '9px', background: '#333', color: '#fff', border: 'none', borderRadius: '2px', cursor: 'pointer' }}>+5% Dir</button>
                                </div>
                            </div>

                            {/* Tilt Trim Slider */}
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', background: '#1c202a', padding: '8px', borderRadius: '4px' }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10px' }}>
                                    <span style={{ color: '#bbb' }}>↕️ Compensação Tilt (Cima/Baixo):</span>
                                    <strong style={{ color: tiltTrimPercent === 0 ? '#aaa' : '#ffca28' }}>
                                        {tiltTrimPercent > 0 ? `+${tiltTrimPercent}% (Mais Cima)` : tiltTrimPercent < 0 ? `${tiltTrimPercent}% (Mais Baixo)` : '0%'}
                                    </strong>
                                </div>
                                <input
                                    type="range"
                                    min="-30"
                                    max="30"
                                    step="1"
                                    value={tiltTrimPercent}
                                    onChange={e => setTiltTrimPercent(parseInt(e.target.value, 10))}
                                    style={{ width: '100%', accentColor: '#ffca28', cursor: 'pointer' }}
                                />
                                <div style={{ display: 'flex', gap: '4px', marginTop: '2px' }}>
                                    <button onClick={() => setTiltTrimPercent(tiltTrimPercent - 5)} style={{ flex: 1, padding: '2px', fontSize: '9px', background: '#333', color: '#fff', border: 'none', borderRadius: '2px', cursor: 'pointer' }}>-5% Baixo</button>
                                    <button onClick={() => setTiltTrimPercent(0)} style={{ flex: 1, padding: '2px', fontSize: '9px', background: '#444', color: '#fff', border: 'none', borderRadius: '2px', cursor: 'pointer' }}>0%</button>
                                    <button onClick={() => setTiltTrimPercent(tiltTrimPercent + 5)} style={{ flex: 1, padding: '2px', fontSize: '9px', background: '#333', color: '#fff', border: 'none', borderRadius: '2px', cursor: 'pointer' }}>+5% Cima</button>
                                </div>
                            </div>

                            {/* Ticks per Degree Calibration */}
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', background: '#1c202a', padding: '8px', borderRadius: '4px' }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10px' }}>
                                    <span style={{ color: '#bbb' }}>⚙️ Resolução Base (Ticks/Grau):</span>
                                    <strong style={{ color: '#4caf50' }}>{ticksPerDeg.toFixed(1)}</strong>
                                </div>
                                <input
                                    type="range"
                                    min="6"
                                    max="60"
                                    step="0.2"
                                    value={ticksPerDeg}
                                    onChange={e => setTicksPerDeg(parseFloat(e.target.value))}
                                    style={{ width: '100%', accentColor: '#4caf50', cursor: 'pointer' }}
                                />
                                <div style={{ display: 'flex', gap: '4px', marginTop: '2px' }}>
                                    <button onClick={() => setTicksPerDeg(14.4)} style={{ flex: 1, padding: '2px', fontSize: '9px', background: '#333', color: '#fff', border: 'none', borderRadius: '2px', cursor: 'pointer' }}>14.4</button>
                                    <button onClick={() => setTicksPerDeg(20.0)} style={{ flex: 1, padding: '2px', fontSize: '9px', background: '#333', color: '#fff', border: 'none', borderRadius: '2px', cursor: 'pointer' }}>20.0</button>
                                    <button onClick={() => setTicksPerDeg(28.0)} style={{ flex: 1, padding: '2px', fontSize: '9px', background: '#333', color: '#fff', border: 'none', borderRadius: '2px', cursor: 'pointer' }}>28.0</button>
                                </div>
                            </div>
                        </div>

                        <div style={{ fontSize: '10px', color: '#888', fontStyle: 'italic', marginTop: '4px' }}>
                            💡 Dica: Se a câmera estiver parando um pouco para a esquerda e para cima, reduza a compensação do Tilt (para baixo) e aumente a compensação do Pan (para a direita).
                        </div>
                    </div>
                </div>

                {/* Modal Footer */}
                <div style={{
                    padding: '8px 16px',
                    background: '#12141a',
                    borderTop: '1px solid #333',
                    display: 'flex',
                    justifyContent: 'flex-end',
                    gap: '8px'
                }}>
                    <button
                        onClick={onClose}
                        style={{
                            background: '#00e5ff',
                            color: '#000',
                            border: 'none',
                            padding: '6px 16px',
                            borderRadius: '4px',
                            fontWeight: 'bold',
                            fontSize: '11px',
                            cursor: 'pointer'
                        }}
                    >
                        ✓ CONCLUIR E APLICAR AJUSTES
                    </button>
                </div>
            </div>
        </div>
    );
};
