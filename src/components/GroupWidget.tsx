import React from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { Widget } from '../types';

export const HalfEyeIcon: React.FC<{ size?: number; color?: string; style?: React.CSSProperties }> = ({
    size = 14,
    color = 'currentColor',
    style
}) => (
    <svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke={color}
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        style={style}
    >
        {/* Bottom eyelid curve */}
        <path d="M2 12s3.6 7 10 7 10-7 10-7" />
        {/* Lowered top eyelid */}
        <path d="M2 12c3.6-2 6.5-3 10-3s6.4 1 10 3" />
        {/* Pupil peeking out from underneath */}
        <path d="M9.5 13.5a2.5 2.5 0 0 0 5 0" fill={color} />
        {/* Eyelash accents */}
        <line x1="12" y1="9" x2="12" y2="6.5" />
        <line x1="6.5" y1="10.5" x2="5" y2="8" />
        <line x1="17.5" y1="10.5" x2="19" y2="8" />
    </svg>
);

interface GroupWidgetProps {
    w: Widget;
    editMode: boolean;
    updateWidget?: (id: string, updates: Partial<Widget>) => void;
}

export const GroupWidget: React.FC<GroupWidgetProps> = ({ w, editMode, updateWidget }) => {
    const layersCount = w.props.layers || 1;
    const currentLayer = w.props.currentLayer || 1;
    const visibilityMode: 'open' | 'half' | 'closed' = w.props.visibilityMode || 'open';

    // In done/operation mode (!editMode):
    // - 'closed': hidden completely
    // - 'half': container background/border/label are hidden, but child widgets continue appearing
    // - 'open': everything visible
    if (!editMode && visibilityMode === 'closed') {
        return null;
    }

    const isHalfInDone = !editMode && visibilityMode === 'half';

    const handleCycleVisibility = (e: React.MouseEvent) => {
        e.stopPropagation();
        e.preventDefault();
        if (!updateWidget) return;
        const nextMode: 'open' | 'half' | 'closed' =
            visibilityMode === 'open' ? 'half' :
            visibilityMode === 'half' ? 'closed' : 'open';
        updateWidget(w.i, { props: { ...w.props, visibilityMode: nextMode } });
    };

    return (
        <div style={{
            width: '100%', height: '100%', position: 'relative',
            background: isHalfInDone ? 'transparent' : (w.props.background || 'rgba(255, 255, 255, 0.05)'),
            border: isHalfInDone ? 'none' : `${w.props.borderWidth || 2}px ${w.props.borderStyle || 'dashed'} ${w.props.borderColor || '#555'}`,
            borderRadius: '8px',
            color: w.props.color || '#fff',
            pointerEvents: 'none' // allow dragging if edit mode by letting it pass through
        }}>
            {/* Header Badge: Label & Eye Toggle in Edit Mode */}
            {(w.props.label || editMode) && (
                <div style={{
                    position: 'absolute',
                    top: '-12px',
                    left: '8px',
                    background: '#121212',
                    padding: '1px 6px',
                    borderRadius: '4px',
                    border: editMode ? '1px solid rgba(255, 255, 255, 0.18)' : 'none',
                    fontSize: '11px',
                    fontWeight: 'bold',
                    color: w.props.color || '#aaa',
                    display: isHalfInDone ? 'none' : 'flex',
                    alignItems: 'center',
                    gap: '5px',
                    zIndex: 100,
                    pointerEvents: editMode ? 'auto' : 'none'
                }}>
                    {editMode && (
                        <button
                            type="button"
                            onMouseDown={(e) => e.stopPropagation()}
                            onClick={handleCycleVisibility}
                            title={
                                visibilityMode === 'open'
                                    ? 'Aberto: Box e botões visíveis no Done (Clique para mudar para Meio-fechado)'
                                    : visibilityMode === 'half'
                                    ? 'Meio-fechado: Fundo invisível, apenas botões visíveis no Done (Clique para mudar para Fechado)'
                                    : 'Fechado: Box e botões ocultos no Done (Clique para mudar para Aberto)'
                            }
                            style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                width: '18px',
                                height: '18px',
                                background: visibilityMode === 'closed' ? '#d32f2f33' : visibilityMode === 'half' ? '#ff980033' : '#00e5ff33',
                                border: `1px solid ${visibilityMode === 'closed' ? '#d32f2f' : visibilityMode === 'half' ? '#ff9800' : '#00e5ff'}`,
                                borderRadius: '3px',
                                cursor: 'pointer',
                                padding: 0,
                                color: visibilityMode === 'closed' ? '#f44336' : visibilityMode === 'half' ? '#ffb74d' : '#00e5ff'
                            }}
                        >
                            {visibilityMode === 'open' && <Eye size={12} />}
                            {visibilityMode === 'half' && <HalfEyeIcon size={12} color="#ffb74d" />}
                            {visibilityMode === 'closed' && <EyeOff size={12} />}
                        </button>
                    )}

                    {w.props.label ? (
                        <span>{w.props.label}</span>
                    ) : editMode ? (
                        <span style={{ fontStyle: 'italic', opacity: 0.6, fontSize: '10px' }}>BOX</span>
                    ) : null}

                    {editMode && (
                        <span style={{
                            fontSize: '9px',
                            fontWeight: 'normal',
                            padding: '0 4px',
                            borderRadius: '3px',
                            background: visibilityMode === 'closed' ? '#d32f2f' : visibilityMode === 'half' ? '#ff9800' : '#333',
                            color: '#fff'
                        }}>
                            {visibilityMode === 'open' ? 'Done: Visível' : visibilityMode === 'half' ? 'Done: Sem fundo' : 'Done: Oculto'}
                        </span>
                    )}
                </div>
            )}

            {/* Layer Tabs */}
            {layersCount > 1 && (
                <div style={{
                    position: 'absolute',
                    top: '4px', right: '4px',
                    display: 'flex', gap: '4px',
                    zIndex: 100,
                    pointerEvents: 'auto' // ensure tabs area captures clicks
                }}>
                    {Array.from({ length: layersCount }).map((_, i) => {
                        const layerNum = i + 1;
                        const isActive = currentLayer === layerNum;
                        return (
                            <button
                                key={layerNum}
                                onMouseDown={(e) => {
                                    e.stopPropagation(); // prevent drag in editMode
                                }}
                                onClick={(e) => {
                                    e.stopPropagation();
                                    if (updateWidget && !isActive) {
                                        updateWidget(w.i, { props: { ...w.props, currentLayer: layerNum } });
                                    }
                                }}
                                style={{
                                    background: isActive ? '#2196f3' : '#333',
                                    color: isActive ? '#fff' : '#aaa',
                                    border: '1px solid #444',
                                    borderRadius: '4px',
                                    padding: '2px 8px',
                                    fontSize: '10px',
                                    fontWeight: 'bold',
                                    cursor: 'pointer',
                                    boxShadow: isActive ? '0 0 5px rgba(33, 150, 243, 0.5)' : 'none'
                                }}
                            >
                                L{layerNum}
                            </button>
                        );
                    })}
                </div>
            )}
        </div>
    );
};
