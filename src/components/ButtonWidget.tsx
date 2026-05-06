import React from 'react';
import { Widget } from '../types';
import { VmixInput, VmixController } from '../lib/vmix';
import { getPositionStyle } from '../utils/styles';

interface ButtonWidgetProps {
    w: Widget;
    editMode: boolean;
    onAction: (cmd: string, p: any, o?: any) => void;
    inputs: VmixInput[];
    atemState: { connected: boolean, program: number | null, preview: number | null };
    vmix: VmixController;
}

export const ButtonWidget: React.FC<ButtonWidgetProps> = ({ w, editMode, onAction, inputs, atemState, vmix }) => {
    // Determine Tally State
    let tallyColor = w.props.background || '#444';
    let overlayState = [false, false, false, false];
    let previewOverlayState = [false, false, false, false];
    let isProgram = false;
    let isPreview = false;

    // A. Global Overlay Button Check (OverlayInput1..4)
    let globalOvlIdx = -1;
    if (w.props.command && w.props.command.startsWith('OverlayInput')) {
        // Extract ID
        const ovlIdx = parseInt(w.props.command.replace('OverlayInput', ''));
        if (!isNaN(ovlIdx) && ovlIdx >= 1 && ovlIdx <= 4) {
            globalOvlIdx = ovlIdx;
            // Check if ANY input is active on this overlay (Program)
            const activeInput = inputs.find(i => i.overlays[ovlIdx - 1]);
            // Check if ANY input is active on this overlay (Preview)
            const previewInput = inputs.find(i => i.previewOverlays && i.previewOverlays[ovlIdx - 1]);

            if (activeInput) {
                tallyColor = '#d32f2f'; // Red (Active)
            } else if (previewInput) {
                tallyColor = '#388e3c'; // Green (Preview)
            } else {
                // Logic for Global Buttons: Default Grey
                if (!w.props.params?.Input) {
                    tallyColor = '#444'; // Grey Default
                }
            }
        }
    }

    if (w.props.params?.Input) {
        const inputId = parseInt(w.props.params.Input);
        const command = w.props.command || '';
        const isAtemCommand = command === 'AtemCut' || command === 'AtemPreview' || command === 'HybridCut';

        // For ATEM commands, check ATEM state FIRST
        if (isAtemCommand && atemState.connected) {
            // Coerce to string for safe comparison
            const pgmStr = String(atemState.program);
            const pvwStr = String(atemState.preview);
            const inputStr = String(inputId);

            // ATEM Program Check (Red)
            if ((command === 'AtemCut' || command === 'HybridCut') && pgmStr === inputStr) {
                tallyColor = '#d32f2f'; isProgram = true;
            }
            // ATEM Preview Check (Green)
            else if (pvwStr === inputStr) {
                tallyColor = '#388e3c'; isPreview = true;
            }
        } else {
            // For non-ATEM commands, try vMix
            const vmixInput = inputs.find(i => i.key === w.props.params.Input);

            if (vmixInput) {
                if (vmixInput.active) { tallyColor = '#d32f2f'; isProgram = true; } // Program = Red
                else if (vmixInput.preview) { tallyColor = '#388e3c'; isPreview = true; } // Preview = Green
                overlayState = vmixInput.overlays;
                previewOverlayState = vmixInput.previewOverlays || [false, false, false, false];
            }
        }
    }

    const handleMouseDown = (e: React.MouseEvent, type: 'main' | 'overlay', overlayIdx?: number) => {
        if (editMode) return;

        // Right Click (2)
        if (e.button === 2) {
            e.preventDefault();
            if (type === 'main') {
                if (w.props.params?.Input) {
                    const cmd = w.props.command || '';
                    if (cmd.startsWith('Atem')) {
                        if (onAction) onAction('AtemPreview', { Input: w.props.params.Input });
                    } else {
                        vmix.send('PreviewInput', { Input: w.props.params.Input });
                        if (cmd === 'HybridCut') {
                            // Use AtemInput if defined, else fallback to Input
                            const atemInput = w.props.params?.AtemInput || w.props.params?.Input;
                            if (onAction) onAction('AtemPreview', { Input: atemInput });
                        }
                    }
                } else if (globalOvlIdx !== -1) {
                    // Global Overlay Button Right Click -> Remove from Preview
                    const previewInput = inputs.find(i => i.previewOverlays && i.previewOverlays[globalOvlIdx - 1]);
                    if (previewInput) {
                        vmix.send(`PreviewOverlayInput${globalOvlIdx}`, { Input: previewInput.key });
                    }
                }
            }
            else if (type === 'overlay' && typeof overlayIdx === 'number' && w.props.params?.Input) {
                // Overlay Strip Right Click -> Try to toggle Preview Overlay
                vmix.send(`PreviewOverlayInput${overlayIdx}`, { Input: w.props.params.Input });
            }
            return;
        }

        // Left Click (0) -> Action
        if (e.button === 0) {
            if (type === 'overlay' && typeof overlayIdx === 'number') {
                if (w.props.params?.Input) {
                    vmix.send(`OverlayInput${overlayIdx}`, { Input: w.props.params.Input });
                }
            } else {
                // Main Button Action (or Global Overlay Toggle)
                onAction(w.props.command, w.props.params, w.props.options);
            }
        }
    };

    // Calculate borderRadius based on shape prop
    const getBorderRadius = () => {
        switch (w.props.shape) {
            case 'rectangle': return '0px';
            case 'circle': return '50%';
            case 'rounded':
            default: return '8px';
        }
    };

    return (
        <div
            style={{
                width: '100%', height: '100%', position: 'relative', display: 'flex', flexDirection: 'column',
                background: '#111', borderRadius: getBorderRadius(), overflow: 'hidden', boxShadow: '0 2px 4px rgba(0,0,0,0.5)'
            }}
            onContextMenu={(e) => e.preventDefault()}
        >
            {/* MAIN BUTTON */}
            <button
                style={{
                    flex: 1, width: '100%',
                    position: 'relative',
                    background: w.props.backgroundImage ? 'transparent' : tallyColor,
                    color: w.props.color || '#fff',
                    // Border from image editor OR tally indicator
                    border: (w.props.borderWidth || 0) > 0
                        ? `${w.props.borderWidth}px ${w.props.borderStyle || 'solid'} ${w.props.borderColor || '#fff'}`
                        : 'none',
                    // BoxShadow: tally indicator OR custom effects
                    boxShadow: [
                        isProgram ? 'inset 0 0 0 3px #ff5252' : (isPreview ? 'inset 0 0 0 3px #69f0ae' : ''),
                        (w.props.glowSize || 0) > 0 ? `0 0 ${w.props.glowSize}px ${w.props.glowColor || '#0ff'}` : '',
                        (w.props.shadowX || w.props.shadowY || w.props.shadowBlur) ? `${w.props.shadowX || 0}px ${w.props.shadowY || 0}px ${w.props.shadowBlur || 0}px ${w.props.shadowColor || 'rgba(0,0,0,0.5)'}` : ''
                    ].filter(Boolean).join(', ') || 'none',
                    fontSize: (w.props.fontSize || 12) + 'px', fontWeight: 'bold', letterSpacing: '0.5px',
                    cursor: editMode ? 'grab' : 'pointer',
                    pointerEvents: editMode ? 'none' : 'auto',
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    padding: '2px', whiteSpace: 'nowrap', textShadow: '0 1px 2px rgba(0,0,0,0.8)',
                    transition: 'background 0.1s',
                    overflow: 'hidden',
                    borderRadius: w.props.shape === 'circle' ? '50%' : (w.props.shape === 'rectangle' ? '4px' : '8px')
                }}
                onMouseDown={(e) => handleMouseDown(e, 'main')}
                title={w.props.label}
            >
                {/* Background Image Layer */}
                {w.props.backgroundImage && (
                    <div style={{
                        position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
                        backgroundImage: `url(${w.props.backgroundImage})`,
                        backgroundSize: w.props.imageSize || 'cover',
                        backgroundPosition: w.props.imagePosition || 'center',
                        backgroundRepeat: 'no-repeat',
                        transform: `rotate(${w.props.rotation || 0}deg) scaleX(${w.props.flipH ? -1 : 1}) scaleY(${w.props.flipV ? -1 : 1})`,
                        filter: [
                            w.props.imageGrayscale ? 'grayscale(100%)' : '',
                            w.props.imageBlur ? `blur(${w.props.imageBlur}px)` : '',
                            w.props.imageBrightness && w.props.imageBrightness !== 100 ? `brightness(${w.props.imageBrightness}%)` : '',
                            w.props.imageContrast && w.props.imageContrast !== 100 ? `contrast(${w.props.imageContrast}%)` : '',
                            w.props.saturation && w.props.saturation !== 100 ? `saturate(${w.props.saturation}%)` : '',
                            w.props.hueRotate ? `hue-rotate(${w.props.hueRotate}deg)` : ''
                        ].filter(Boolean).join(' ') || 'none',
                        opacity: (w.props.opacity ?? 100) / 100
                    }} />
                )}
                {/* Color Overlay Layer */}
                {w.props.backgroundImage && w.props.imageOverlayColor && (w.props.imageOverlayOpacity ?? 0) > 0 && (
                    <div style={{
                        position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
                        background: w.props.imageOverlayColor,
                        opacity: (w.props.imageOverlayOpacity ?? 0) / 100
                    }} />
                )}
                {/* Icon Overlay */}
                {w.props.iconOverlay && (
                    <div style={{
                        position: 'absolute',
                        ...getPositionStyle(w.props.iconPosition || 'top-right'),
                        fontSize: (w.props.iconSize || 16) + 'px',
                        textShadow: '0 1px 2px rgba(0,0,0,0.8)',
                        zIndex: 2
                    }}>
                        {w.props.iconOverlay}
                    </div>
                )}
                {/* Text Overlay (from editor) */}
                {w.props.textOverlay && (
                    <div style={{
                        position: 'absolute',
                        ...getPositionStyle(w.props.textPosition || 'bottom-center'),
                        color: w.props.textOverlayColor || '#fff',
                        fontSize: (w.props.textOverlaySize || 10) + 'px',
                        fontWeight: 'bold',
                        textShadow: '0 1px 2px rgba(0,0,0,0.9)',
                        zIndex: 2
                    }}>
                        {w.props.textOverlay}
                    </div>
                )}
                {/* Tally Overlay (when image is set) */}
                {w.props.backgroundImage && (isProgram || isPreview) && (
                    <div style={{
                        position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
                        background: isProgram ? '#d32f2f' : '#388e3c',
                        opacity: 0.5
                    }} />
                )}
                {/* Label */}
                <span style={{ position: 'relative', zIndex: 1 }}>{w.props.label}</span>
            </button>

            {/* OVERLAY STRIP (1-4) - Fixed Height */}
            {(w.props.showOverlays !== false) && (
                <div style={{
                    height: '24px', display: 'flex', borderTop: '1px solid #222', background: '#1a1a1a',
                    pointerEvents: editMode ? 'none' : 'auto'
                }}>
                    {[1, 2, 3, 4].map((idx) => {
                        const isPgm = overlayState[idx - 1];
                        const isPvw = previewOverlayState[idx - 1];

                        // Color Logic
                        let bg = '#2a2a2a';
                        let fg = '#666';
                        if (isPgm) { bg = '#d32f2f'; fg = '#fff'; } // Active Red
                        else if (isPvw) { bg = '#388e3c'; fg = '#fff'; } // Preview Green

                        return (
                            <div
                                key={idx}
                                onMouseDown={(e) => { e.stopPropagation(); handleMouseDown(e, 'overlay', idx); }}
                                style={{
                                    flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center',
                                    fontSize: '10px', fontWeight: 'bold', borderRight: idx < 4 ? '1px solid #333' : 'none',
                                    background: bg, color: fg, cursor: 'pointer', transition: 'background 0.1s'
                                }}
                                title={`Overlay ${idx} (Left: Toggle PGM, Right: Toggle PVW)`}
                            >
                                {idx}
                            </div>
                        );
                    })}
                </div>
            )}

            {/* PREVIEW STRIP (PREV) - Fixed Height */}
            {w.props.showPreview && (
                <div style={{
                    height: '24px', display: 'flex', borderTop: '1px solid #222', background: '#1a1a1a',
                    pointerEvents: editMode ? 'none' : 'auto'
                }}>
                    <button
                        onMouseDown={(e) => {
                            e.stopPropagation();
                            // Force Preview logic: behave like Right Click on Main but explicitly
                            if (w.props.params?.Input) {
                                // Check ATEM or vMix
                                if (w.props.command?.startsWith('Atem')) {
                                    if (onAction) onAction('AtemPreview', { Input: w.props.params.Input });
                                } else {
                                    vmix.send('PreviewInput', { Input: w.props.params.Input });
                                    if (w.props.command === 'HybridCut') {
                                        const atemInput = w.props.params?.AtemInput || w.props.params?.Input;
                                        if (onAction) onAction('AtemPreview', { Input: atemInput });
                                    }
                                }
                            }
                        }}
                        style={{
                            flex: 1, background: isPreview ? '#388e3c' : '#2a2a2a', color: '#fff', border: 'none',
                            fontSize: '10px', fontWeight: 'bold', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center'
                        }}
                    >
                        PREV
                    </button>
                </div>
            )}

        </div>
    );
};
