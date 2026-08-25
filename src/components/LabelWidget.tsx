import React from 'react';
import { Widget } from '../types';

interface LabelWidgetProps {
    w: Widget;
    editMode: boolean;
}

export const LabelWidget: React.FC<LabelWidgetProps> = ({ w, editMode }) => (
    <div style={{
        width: '100%', height: '100%', position: 'relative', display: 'flex',
        alignItems: 'center',
        justifyContent: w.props.justifyContent || 'center',
        background: w.props.background !== undefined ? w.props.background : 'transparent',
        color: w.props.color || '#ffffff',
        fontSize: `${w.props.fontSize || 12}px`,
        fontFamily: w.props.fontFamily || 'inherit',
        fontWeight: w.props.fontWeight || 'normal',
        fontStyle: w.props.fontStyle || 'normal',
        textAlign: w.props.textAlign || 'center',
        whiteSpace: 'pre-wrap',
        overflow: 'hidden',
        pointerEvents: editMode ? 'none' : 'auto',
        padding: '2px 4px'
    }}>
        {w.props.text || 'Text Label'}
    </div>
);
