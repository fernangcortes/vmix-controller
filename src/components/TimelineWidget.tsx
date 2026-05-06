import React from 'react';
import { Widget } from '../types';

interface TimelineWidgetProps {
    w: Widget;
    allWidgets: Widget[];
    editMode: boolean;
    updateWidget?: (id: string, updates: Partial<Widget>) => void;
    onAction?: (func: string, params?: any, options?: any) => void;
}

export const TimelineWidget: React.FC<TimelineWidgetProps> = ({ w, allWidgets, editMode, updateWidget, onAction }) => {
    // Get all widgets attached to this timeline
    const groupWidgets = allWidgets.filter(cw => cw.props.attachedTo === w.i);

    // Sort them by following the arrow graph (prevWidgetId -> nextWidgetId)
    // 1. Find the root node(s) (has no prevWidgetId that is ALSO in this group)
    let root = groupWidgets.find(cw => {
        if (!cw.props.prevWidgetId) return true;
        const parentExistsInGroup = groupWidgets.some(gw => gw.i === cw.props.prevWidgetId);
        return !parentExistsInGroup;
    });

    // Fallback: If no clear root (e.g. circle or just disconnected items), sort by Y as before
    if (!root && groupWidgets.length > 0) {
        root = [...groupWidgets].sort((a, b) => a.y - b.y)[0];
    }

    const children: Widget[] = [];
    let curr = root;
    let fallbackSorted = [...groupWidgets].sort((a, b) => a.y - b.y);

    if (curr && curr.props.nextWidgetId) {
        // Follow the chain
        const visited = new Set<string>();
        while (curr && !visited.has(curr.i)) {
            children.push(curr);
            visited.add(curr.i);
            const nextId: string = curr.props.nextWidgetId;
            curr = groupWidgets.find(gw => gw.i === nextId);
        }
        // Append any disconnected items at the end sorted by Y
        fallbackSorted.forEach(fw => {
            if (!visited.has(fw.i)) children.push(fw);
        });
    } else {
        // Fallback to purely vertical if no arrows are used
        children.push(...fallbackSorted);
    }

    const currentStep = w.props.currentStep || 0;

    const handleNext = (e: React.MouseEvent) => {
        e.stopPropagation();
        if (currentStep < children.length) {
            const child = children[currentStep];
            if (onAction && child.props.command) {
                onAction(child.props.command, child.props.params, child.props.options);
            }
            if (updateWidget) updateWidget(w.i, { props: { ...w.props, currentStep: currentStep + 1 } });
        }
    };

    const handleReset = (e: React.MouseEvent) => {
        e.stopPropagation();
        if (updateWidget) updateWidget(w.i, { props: { ...w.props, currentStep: 0 } });
    };

    const handleStepClick = (e: React.MouseEvent, index: number) => {
        e.stopPropagation();
        if (updateWidget) updateWidget(w.i, { props: { ...w.props, currentStep: index } });
    };

    return (
        <div style={{
            width: '100%', height: '100%', position: 'relative',
            background: w.props.background || 'rgba(0, 0, 0, 0.2)',
            border: `${w.props.borderWidth || 2}px ${w.props.borderStyle || 'solid'} ${w.props.borderColor || '#ff9800'}`,
            borderRadius: '8px',
            color: w.props.color || '#fff',
            pointerEvents: 'none',
            display: 'flex',
            flexDirection: 'column'
        }}>
            {/* Header/Controls */}
            <div style={{
                display: 'flex',
                gap: '4px',
                padding: '4px',
                background: '#1a1a1a',
                borderTopLeftRadius: '6px',
                borderTopRightRadius: '6px',
                borderBottom: '1px solid #333',
                pointerEvents: 'auto'
            }}>
                <button
                    onClick={handleNext}
                    disabled={currentStep >= children.length}
                    style={{
                        flex: 1,
                        background: currentStep >= children.length ? '#333' : '#ff9800',
                        color: currentStep >= children.length ? '#777' : '#000',
                        fontWeight: 'bold',
                        border: 'none',
                        borderRadius: '4px',
                        padding: '4px 0',
                        cursor: currentStep >= children.length ? 'not-allowed' : 'pointer',
                        fontSize: '12px'
                    }}
                >
                    {currentStep >= children.length ? 'DONE' : 'NEXT'}
                </button>
                <button
                    onClick={handleReset}
                    style={{
                        background: '#333',
                        color: '#fff',
                        border: 'none',
                        borderRadius: '4px',
                        padding: '0 8px',
                        cursor: 'pointer',
                        fontSize: '10px'
                    }}
                >
                    RESET
                </button>
            </div>

            {w.props.label && (
                <div style={{
                    position: 'absolute',
                    bottom: '-20px',
                    left: '50%',
                    transform: 'translateX(-50%)',
                    background: '#121212',
                    padding: '0 5px',
                    fontSize: '10px',
                    color: w.props.color || '#aaa'
                }}>
                    {w.props.label}
                </div>
            )}

            {/* Render a highlight indicator for the active step */}
            {!editMode && children[currentStep] && (
                <div style={{
                    position: 'absolute',
                    top: children[currentStep].y - w.y,
                    left: 0,
                    width: '6px',
                    height: children[currentStep].h,
                    background: '#ff9800',
                    borderTopRightRadius: '4px',
                    borderBottomRightRadius: '4px',
                    pointerEvents: 'none',
                    transition: 'top 0.2s ease, height 0.2s ease'
                }} />
            )}

            {/* List of steps in edit mode or small dots in run mode */}
            <div style={{
                position: 'absolute',
                top: '40px',
                right: '4px',
                display: 'flex',
                flexDirection: 'column',
                gap: '2px',
                pointerEvents: 'auto'
            }}>
                {children.map((child, index) => (
                    <div
                        key={child.i}
                        onClick={(e) => handleStepClick(e, index)}
                        style={{
                            width: '12px',
                            height: '12px',
                            borderRadius: '50%',
                            background: index === currentStep ? '#ff9800' : (index < currentStep ? '#4caf50' : '#444'),
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontSize: '8px',
                            color: '#000',
                            fontWeight: 'bold'
                        }}
                    >
                        {index === currentStep && '>'}
                    </div>
                ))}
            </div>

        </div>
    );
};
