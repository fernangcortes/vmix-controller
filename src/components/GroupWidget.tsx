import React from 'react';
import { Widget } from '../types';

interface GroupWidgetProps {
    w: Widget;
    editMode: boolean;
    updateWidget?: (id: string, updates: Partial<Widget>) => void;
}

export const GroupWidget: React.FC<GroupWidgetProps> = ({ w, editMode, updateWidget }) => {
    const layersCount = w.props.layers || 1;
    const currentLayer = w.props.currentLayer || 1;

    return (
        <div style={{
            width: '100%', height: '100%', position: 'relative',
            background: w.props.background || 'rgba(255, 255, 255, 0.05)',
            border: `${w.props.borderWidth || 2}px ${w.props.borderStyle || 'dashed'} ${w.props.borderColor || '#555'}`,
            borderRadius: '8px',
            color: w.props.color || '#fff',
            pointerEvents: 'none' // allow dragging if edit mode by letting it pass through
        }}>
            {w.props.label && (
                <div style={{
                    position: 'absolute',
                    top: '-10px',
                    left: '10px',
                    background: '#121212',
                    padding: '0 5px',
                    fontSize: '12px',
                    fontWeight: 'bold',
                    color: w.props.color || '#aaa'
                }}>
                    {w.props.label}
                </div>
            )}

            {/* Layer Tabs */}
            {layersCount > 1 && (
                <div style={{
                    position: 'absolute',
                    top: '4px', right: '4px',
                    display: 'flex', gap: '4px',
                    zIndex: 10,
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
