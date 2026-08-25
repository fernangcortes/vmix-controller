import React, { useState, useRef, useCallback } from 'react';
import { Widget, WidgetType } from '../types';
import { ChevronLeft, ChevronRight, Plus, Layout, GitBranch, Settings, Trash2, ArrowUp, ArrowDown, X, Unlink } from 'lucide-react';

interface SidebarProps {
    side: 'left' | 'right';
    widgets: Widget[];
    editMode: boolean;
    onAddWidget: (type: WidgetType) => void;
    onUpdateWidget: (id: string, updates: Partial<Widget>) => void;
    onRemoveWidget: (id: string) => void;
    onClearAllNodes: () => void;
    onClearWidgetNodes: (id: string) => void;
    onReorderTimelineStep: (timelineId: string, fromIndex: number, toIndex: number) => void;
    onAction?: (func: string, params?: any) => void;
    showDebugPanel: boolean;
    onToggleDebugPanel: () => void;
    debugLogs: { type: string; message: string; timestamp: string }[];
    onClearDebugLogs: () => void;
}

const Sidebar: React.FC<SidebarProps> = ({
    side,
    widgets,
    editMode,
    onAddWidget,
    onUpdateWidget,
    onRemoveWidget,
    onClearAllNodes,
    onClearWidgetNodes,
    onReorderTimelineStep,
    onAction,
    showDebugPanel,
    onToggleDebugPanel,
    debugLogs,
    onClearDebugLogs,
}) => {
    const [collapsed, setCollapsed] = useState(false);
    const [activeTab, setActiveTab] = useState<'widgets' | 'timeline' | 'config' | 'debug'>(
        side === 'left' ? 'widgets' : 'debug'
    );

    // Drag-and-drop state for timeline reordering
    const [draggedStep, setDraggedStep] = useState<{ timelineId: string; index: number } | null>(null);

    const handleDragStart = (timelineId: string, index: number) => {
        setDraggedStep({ timelineId, index });
    };

    const handleDragOver = (e: React.DragEvent, timelineId: string, index: number) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
    };

    const handleDrop = (e: React.DragEvent, timelineId: string, targetIndex: number) => {
        e.preventDefault();
        if (draggedStep && draggedStep.timelineId === timelineId && draggedStep.index !== targetIndex) {
            onReorderTimelineStep(timelineId, draggedStep.index, targetIndex);
        }
        setDraggedStep(null);
    };

    // Get timelines and their attached children
    const timelines = widgets.filter(w => w.type === 'timeline');

    const getTimelineChildren = (timelineId: string): Widget[] => {
        const groupWidgets = widgets.filter(w => w.props.attachedTo === timelineId);
        
        // Sort by following the chain
        let root = groupWidgets.find(w => {
            if (!w.props.prevWidgetId) return true;
            return !groupWidgets.some(gw => gw.i === w.props.prevWidgetId);
        });
        if (!root && groupWidgets.length > 0) {
            root = [...groupWidgets].sort((a, b) => a.y - b.y)[0];
        }

        const children: Widget[] = [];
        let curr = root;
        const visited = new Set<string>();

        if (curr && curr.props.nextWidgetId) {
            while (curr && !visited.has(curr.i)) {
                children.push(curr);
                visited.add(curr.i);
                curr = groupWidgets.find(gw => gw.i === curr!.props.nextWidgetId);
            }
            groupWidgets.forEach(fw => {
                if (!visited.has(fw.i)) children.push(fw);
            });
        } else {
            children.push(...[...groupWidgets].sort((a, b) => a.y - b.y));
        }

        return children;
    };

    // Count nodes (connections)
    const nodeCount = widgets.filter(w => w.props.nextWidgetId || w.props.prevWidgetId).length;

    if (collapsed) {
        return (
            <div className={`sidebar ${side} collapsed`}>
                <button className="sidebar-toggle" onClick={() => setCollapsed(false)} title={side === 'left' ? 'Expand Left Panel' : 'Expand Right Panel'}>
                    {side === 'left' ? <ChevronRight size={14} /> : <ChevronLeft size={14} />}
                </button>
            </div>
        );
    }

    const leftTabs = (
        <div className="sidebar-tabs">
            <button className={`sidebar-tab ${activeTab === 'widgets' ? 'active' : ''}`} onClick={() => setActiveTab('widgets')}>
                Widgets
            </button>
            <button className={`sidebar-tab ${activeTab === 'timeline' ? 'active' : ''}`} onClick={() => setActiveTab('timeline')}>
                Timeline / Logic
            </button>
            <button className={`sidebar-tab ${activeTab === 'config' ? 'active' : ''}`} onClick={() => setActiveTab('config')}>
                Config
            </button>
        </div>
    );

    const rightTabs = (
        <div className="sidebar-tabs">
            <button className={`sidebar-tab ${activeTab === 'debug' ? 'active' : ''}`} onClick={() => setActiveTab('debug')}>
                Debug
            </button>
        </div>
    );

    return (
        <div className={`sidebar ${side}`}>
            <button className="sidebar-toggle" onClick={() => setCollapsed(true)}>
                {side === 'left' ? <ChevronLeft size={12} /> : <ChevronRight size={12} />}
                <span>{side === 'left' ? 'PANEL' : 'DEBUG'}</span>
            </button>

            {side === 'left' ? leftTabs : rightTabs}

            <div className="sidebar-content">
                {/* === WIDGETS TAB === */}
                {activeTab === 'widgets' && (
                    <>
                        <div className="sidebar-section">
                            <div className="sidebar-section-title">Add Widget</div>
                            {([
                                { type: 'button' as WidgetType, icon: '⬜', label: 'Button' },
                                { type: 'label' as WidgetType, icon: 'Aa', label: 'Label' },
                                { type: 'preview' as WidgetType, icon: '📺', label: 'Preview' },
                                { type: 'titleList' as WidgetType, icon: '☰', label: 'Title List' },
                                { type: 'group' as WidgetType, icon: '▢', label: 'Group Area' },
                                { type: 'timeline' as WidgetType, icon: '▶', label: 'Timeline' },
                                { type: 'ptz' as WidgetType, icon: '🎥', label: 'PTZ Camera' },
                            ]).map(item => (
                                <button key={item.type} className="widget-creator-btn" onClick={() => onAddWidget(item.type)}>
                                    <span className="icon">{item.icon}</span>
                                    {item.label}
                                </button>
                            ))}
                        </div>

                        <div className="sidebar-section">
                            <div className="sidebar-section-title">Canvas ({widgets.length} widgets)</div>
                            <div style={{ maxHeight: '300px', overflowY: 'auto' }}>
                                {widgets.filter(w => w.type !== 'group' && w.type !== 'timeline').slice(0, 50).map(w => (
                                    <div key={w.i} style={{
                                        display: 'flex', alignItems: 'center', gap: '4px',
                                        padding: '3px 6px', fontSize: '9px', color: '#999',
                                        borderBottom: '1px solid rgba(255,255,255,0.03)'
                                    }}>
                                        <span style={{ color: '#555', width: '40px', flexShrink: 0 }}>{w.type}</span>
                                        <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: '#bbb' }}>
                                            {w.props.label || w.props.text || w.i}
                                        </span>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </>
                )}

                {/* === TIMELINE TAB === */}
                {activeTab === 'timeline' && (
                    <>
                        <div className="sidebar-header" style={{ padding: '6px' }}>
                            <div className="sidebar-title">Automation Logic</div>
                            <button 
                                className="tool-btn" 
                                title="Clear All Connections"
                                onClick={onClearAllNodes}
                                style={{ display: 'flex', alignItems: 'center', gap: '4px', color: 'var(--accent-danger)' }}
                            >
                                <Unlink size={10} /> CLEAR
                            </button>
                        </div>
                        <div className="sidebar-scroll">
                            {timelines.length === 0 && (
                                <div style={{ padding: '20px', textAlign: 'center', color: '#555' }}>
                                    No timelines yet.
                                </div>
                            )}
                            {timelines.map(tl => {
                                const children = getTimelineChildren(tl.i);
                                const currentStep = tl.props.currentStep || 0;

                                return (
                                    <div key={tl.i} style={{ marginBottom: '12px' }}>
                                        <div style={{
                                            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                                            padding: '4px 6px', background: 'rgba(255,152,0,0.1)',
                                            borderLeft: '2px solid #ff9800', marginBottom: '4px',
                                            fontSize: '10px', fontWeight: 700, color: '#ff9800'
                                        }}>
                                            <span>{tl.props.label || tl.i}</span>
                                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                                <button 
                                                    className="vmix-btn green" 
                                                    style={{ height: '18px', padding: '0 6px', minHeight: 'auto', fontSize: '9px' }}
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        // We'll call onAction with a special command
                                                        onAction?.('PlayTimeline', { timelineId: tl.i });
                                                    }}
                                                >
                                                    PLAY
                                                </button>
                                                <span style={{ color: '#666', fontSize: '9px' }}>{children.length} steps</span>
                                            </div>
                                        </div>

                                        {children.length === 0 && (
                                            <div style={{ fontSize: '9px', color: '#555', padding: '4px 8px' }}>
                                                Drag widgets into this timeline on the canvas.
                                            </div>
                                        )}

                                        {children.map((child, index) => (
                                            <div
                                                key={child.i}
                                                className={`timeline-step-item ${index === currentStep ? 'active' : ''}`}
                                                draggable
                                                onDragStart={() => handleDragStart(tl.i, index)}
                                                onDragOver={(e) => handleDragOver(e, tl.i, index)}
                                                onDrop={(e) => handleDrop(e, tl.i, index)}
                                            >
                                                <span className="step-index">{index + 1}</span>
                                                <div style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
                                                    <span className="step-label" style={{ fontSize: '10px', fontWeight: 600 }}>{child.props.label || child.props.text || child.i}</span>
                                                    {(child.props.nodeDelay > 0 || child.props.nodeAction) && (
                                                        <div style={{ display: 'flex', gap: '6px', fontSize: '8px', color: '#888' }}>
                                                            {child.props.nodeDelay > 0 && <span>{child.props.nodeDelay}ms</span>}
                                                            {child.props.nodeAction && <span style={{ color: 'var(--accent-primary)' }}>{child.props.nodeAction}</span>}
                                                        </div>
                                                    )}
                                                </div>
                                                <div className="step-actions">
                                                    {index > 0 && (
                                                        <button className="step-action-btn" title="Move Up"
                                                            onClick={() => onReorderTimelineStep(tl.i, index, index - 1)}>
                                                            <ArrowUp size={9} />
                                                        </button>
                                                    )}
                                                    {index < children.length - 1 && (
                                                        <button className="step-action-btn" title="Move Down"
                                                            onClick={() => onReorderTimelineStep(tl.i, index, index + 1)}>
                                                            <ArrowDown size={9} />
                                                        </button>
                                                    )}
                                                    <button className="step-action-btn" title="Remove from timeline"
                                                        onClick={() => onClearWidgetNodes(child.i)}>
                                                        <X size={9} />
                                                    </button>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                );
                            })}
                        </div>
                    </>
                )}

                {/* === CONFIG TAB === */}
                {activeTab === 'config' && (
                    <div className="sidebar-section">
                        <div className="sidebar-section-title">Connections</div>
                        <div style={{ fontSize: '10px', color: '#888', padding: '4px' }}>
                            vMix IP: localhost:3001<br />
                            ATEM: via backend proxy
                        </div>
                    </div>
                )}

                {/* === DEBUG TAB (Right sidebar) === */}
                {activeTab === 'debug' && (
                    <div className="sidebar-section">
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                            <div className="sidebar-section-title" style={{ margin: 0 }}>Debug Console</div>
                            <button className="node-action-btn" onClick={onClearDebugLogs} style={{ fontSize: '8px' }}>
                                Clear
                            </button>
                        </div>
                        <div style={{ display: 'flex', gap: '8px', marginBottom: '8px', fontSize: '9px' }}>
                            <span style={{ color: '#4caf50' }}>
                                INFO: {debugLogs.filter(l => l.type === 'INFO' || l.type === 'ACTION').length}
                            </span>
                            <span style={{ color: '#f44336' }}>
                                ERR: {debugLogs.filter(l => l.type === 'ERROR' || l.type === 'EXCEPTION' || l.type === 'PROMISE_REJECTION').length}
                            </span>
                        </div>
                        <div style={{ fontFamily: 'monospace', fontSize: '9px' }}>
                            {debugLogs.length === 0 && (
                                <div style={{ color: '#555', textAlign: 'center', padding: '12px' }}>No logs.</div>
                            )}
                            {debugLogs.slice().reverse().slice(0, 100).map((log, i) => (
                                <div key={i} style={{
                                    padding: '2px 4px', borderBottom: '1px solid rgba(255,255,255,0.03)',
                                    color: log.type === 'ERROR' || log.type === 'EXCEPTION' ? '#f44336'
                                        : log.type === 'ACTION' ? '#64b5f6' : '#8bc34a',
                                    wordBreak: 'break-all'
                                }}>
                                    <span style={{ color: '#444', marginRight: '4px' }}>{log.timestamp.split('T')[1]?.split('.')[0]}</span>
                                    <span style={{ fontSize: '8px', background: '#222', padding: '0 3px', marginRight: '4px' }}>{log.type}</span>
                                    {log.message}
                                </div>
                            ))}
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
};

export default Sidebar;
