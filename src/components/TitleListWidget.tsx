import React from 'react';
import { Widget } from '../types';
import { VmixInput, VmixController } from '../lib/vmix';

interface TitleListWidgetProps {
    w: Widget;
    editMode: boolean;
    inputs: VmixInput[];
    onAction: (cmd: string, p: any, o?: any) => void;
    vmix: VmixController;
}

export const TitleListWidget: React.FC<TitleListWidgetProps> = ({ w, editMode, inputs, onAction, vmix }) => {
    const input = inputs.find(i => i.key === w.props.inputKey);

    return (
        <div style={{
            width: '100%', height: '100%', position: 'relative', background: '#1a1a1a',
            borderRadius: '1px', border: '1px solid #444', overflow: 'hidden', display: 'flex', flexDirection: 'column',
            pointerEvents: editMode ? 'none' : 'auto'
        }}>
            <div style={{ padding: '2px 4px', background: '#333', fontSize: '9px', color: '#ccc', whiteSpace: 'nowrap', overflow: 'hidden', fontWeight: 700 }}>
                {input?.shortTitle || 'Select Input'}
            </div>
            <div style={{ flex: 1, overflowY: 'auto', padding: '2px', display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(80px, 1fr))', gap: '2px' }}>
                {[...Array(10)].map((_, i) => (
                    <button
                        key={i}
                        className="vmix-btn"
                        style={{ fontSize: '9px', background: '#222', color: '#fff', border: '1px solid #444', height: '18px' }}
                        onMouseDown={(e) => {
                            if (!editMode && input) {
                                e.stopPropagation();
                                vmix.send('DataSourceSelectRow', { Input: input.key, Value: i });
                                vmix.send('SelectIndex', { Input: input.key, Value: i + 1 });
                            }
                        }}
                    >
                        {w.props.labels?.[i] || `Row ${i + 1}`}
                    </button>
                ))}
            </div>
        </div>
    );
};
