import { useState, useEffect, useRef, Component } from 'react'
import { Rnd } from 'react-rnd'
import './grid-layout.css'
import { VmixController, VmixInput } from './lib/vmix'
import { VMIX_COMMANDS, getCommandCategories, getCommandsByCategory } from './lib/vmixCommands'
import { Settings, Plus, Layout, Type, MousePointer2, Save, Upload, Edit, Trash2, Video, Eye, EyeOff } from 'lucide-react';
import { PreviewWidget } from './components/PreviewWidget';
import PTZWidget from './components/PTZWidget';
import { ButtonWidget } from './components/ButtonWidget';
import { TitleListWidget } from './components/TitleListWidget';
import { LabelWidget } from './components/LabelWidget';
import { GroupWidget, HalfEyeIcon } from './components/GroupWidget';
import { TimelineWidget } from './components/TimelineWidget';
import Sidebar from './components/Sidebar';
import { Widget, WidgetType } from './types';
import { getPositionStyle } from './utils/styles';
import Xarrow from 'react-xarrows';


// --- Error Boundary ---
class ErrorBoundary extends Component<{ children: React.ReactNode }, { hasError: boolean, error: any }> {
  constructor(props: any) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: any) {
    return { hasError: true, error };
  }

  componentDidCatch(error: any, errorInfo: any) {
    console.error("App Crash:", error, errorInfo);
  }

  resetApp = () => {
    localStorage.removeItem('canvas_layout_v1');
    window.location.reload();
  }

  render() {
    if (this.state.hasError) {
      return (
        <div style={{ padding: '40px', background: '#111', color: '#fff', height: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
          <h2>Algo deu errado (Tela Preta Resolvida)</h2>
          <p style={{ color: '#f44336' }}>Erro: {this.state.error?.toString()}</p>
          <button
            onClick={this.resetApp}
            style={{ marginTop: '20px', padding: '10px 20px', fontSize: '1.2rem', background: '#f44336', color: '#fff', border: 'none', borderRadius: '4px', cursor: 'pointer' }}
          >
            RESETAR APP (LIMPAR CACHE)
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

// Initialize controller logic
export const vmix = new VmixController();

function AppContent() {
  // --- Popout Mode Check ---
  const searchParams = new URLSearchParams(window.location.search);
  const popoutId = searchParams.get('popout');

  // --- State Definitions ---
  const [status, setStatus] = useState('Checking...');
  const [editMode, setEditMode] = useState(false);

  // Keyboard State
  const [isShiftDown, setIsShiftDown] = useState(false);
  const [isCtrlDown, setIsCtrlDown] = useState(false);

  // Canvas State
  const [widgets, setWidgets] = useState<Widget[]>([]);
  const [selectedWidgetIds, setSelectedWidgetIds] = useState<string[]>([]);
  const [selectionBox, setSelectionBox] = useState<{ x: number, y: number, w: number, h: number, startX: number, startY: number } | null>(null);

  // Connection Drawing State -> Timeline Phase 1.7
  const [drawingArrowFrom, setDrawingArrowFrom] = useState<string | null>(null);
  const [arrowMousePos, setArrowMousePos] = useState({ x: 0, y: 0 });
  const [showNodes, setShowNodes] = useState(true);
  const [hoveredNode, setHoveredNode] = useState<string | null>(null);

  // History State
  const [history, setHistory] = useState<Widget[][]>([]);
  const [historyIndex, setHistoryIndex] = useState(-1);

  // External State
  const [vmixIp] = useState('http://localhost:3001/api');
  const [inputs, setInputs] = useState<VmixInput[]>([]);
  const [atemState, setAtemState] = useState<{ connected: boolean, program: number | null, preview: number | null }>({ connected: false, program: null, preview: null });
  const [atemInputs, setAtemInputs] = useState<{ id: number, name: string }[]>([]);

  // Builder State
  const [showBuilder, setShowBuilder] = useState(false);
  const [builderProps, setBuilderProps] = useState<any>({});

  // Custom Spacing for Distribution
  const [customSpacing, setCustomSpacing] = useState<number>(0);

  // Window Width for Responsive Scaling
  const [windowWidth, setWindowWidth] = useState<number>(window.innerWidth);

  // Transition Editing State
  const [editingTransitionFor, setEditingTransitionFor] = useState<{ sourceId: string, targetId: string } | null>(null);

  // Image Editor State
  const [showImageEditor, setShowImageEditor] = useState(false);
  const [imageEditorData, setImageEditorData] = useState<{
    image: string;
    offsetX: number;
    offsetY: number;
    scale: number;
    grayscale: boolean;
    overlayColor: string;
    overlayOpacity: number;
    blur: number;
    brightness: number;
    contrast: number;
    widgetW: number;
    widgetH: number;
    shape: string;
    // New v2 properties
    borderWidth: number;
    borderColor: string;
    borderStyle: 'solid' | 'dashed' | 'dotted' | 'none';
    glowColor: string;
    glowSize: number;
    shadowX: number;
    shadowY: number;
    shadowBlur: number;
    shadowColor: string;
    rotation: number;
    flipH: boolean;
    flipV: boolean;
    saturation: number;
    hueRotate: number;
    iconOverlay: string;
    iconPosition: string;
    iconSize: number;
    textOverlay: string;
    textOverlayColor: string;
    textOverlaySize: number;
    textPosition: string;
    opacity: number;
  }>({
    image: '',
    offsetX: 50,
    offsetY: 50,
    scale: 100,
    grayscale: false,
    overlayColor: '#000000',
    overlayOpacity: 0,
    blur: 0,
    brightness: 100,
    contrast: 100,
    widgetW: 100,
    widgetH: 60,
    shape: 'rounded',
    // New v2 defaults
    borderWidth: 0,
    borderColor: '#ffffff',
    borderStyle: 'solid',
    glowColor: '#00ffff',
    glowSize: 0,
    shadowX: 0,
    shadowY: 4,
    shadowBlur: 8,
    shadowColor: 'rgba(0,0,0,0.5)',
    rotation: 0,
    flipH: false,
    flipV: false,
    saturation: 100,
    hueRotate: 0,
    iconOverlay: '',
    iconPosition: 'top-right',
    iconSize: 24,
    textOverlay: '',
    textOverlayColor: '#ffffff',
    textOverlaySize: 12,
    textPosition: 'bottom-center',
    opacity: 100
  });

  // Debug Logging System
  const [debugLogs, setDebugLogs] = useState<{ type: string; message: string; timestamp: string }[]>([]);
  const [showDebugPanel, setShowDebugPanel] = useState(false);

  // Add log entry (local + server)
  const addDebugLog = (type: string, message: string) => {
    const entry = { type, message, timestamp: new Date().toISOString() };
    setDebugLogs(prev => [...prev.slice(-99), entry]); // Keep last 100 logs

    // Also send to server
    fetch('http://localhost:3001/api/log', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: `FRONTEND_${type}`, details: { message }, timestamp: entry.timestamp })
    }).catch(() => { }); // Silent fail
  };

  // Capture global errors
  useEffect(() => {
    if (popoutId) return; // Don't sync or handle global errors in popout mode yet
    const originalError = console.error;
    console.error = (...args) => {
      addDebugLog('ERROR', args.map(a => typeof a === 'object' ? JSON.stringify(a) : String(a)).join(' '));
      originalError.apply(console, args);
    };

    // Global error handler
    const handleError = (event: ErrorEvent) => {
      addDebugLog('EXCEPTION', `${event.message} at ${event.filename}:${event.lineno}`);
    };

    // Unhandled promise rejections
    const handleRejection = (event: PromiseRejectionEvent) => {
      addDebugLog('PROMISE_REJECTION', String(event.reason));
    };

    window.addEventListener('error', handleError);
    window.addEventListener('unhandledrejection', handleRejection);

    addDebugLog('INFO', 'Debug logging system initialized');

    return () => {
      console.error = originalError;
      window.removeEventListener('error', handleError);
      window.removeEventListener('unhandledrejection', handleRejection);
    };
  }, []);

  // Window resize listener for responsive scaling
  useEffect(() => {
    const handleResize = () => setWindowWidth(window.innerWidth);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // --- Handlers ---

  // Logging Helper
  const logUserAction = (action: string, details: any = {}) => {
    addDebugLog('ACTION', `${action}: ${JSON.stringify(details)}`);
  };

  const undo = () => {
    if (historyIndex > 0) {
      logUserAction('UNDO', { fromIndex: historyIndex, toIndex: historyIndex - 1 });
      const newIndex = historyIndex - 1;
      setHistoryIndex(newIndex);
      setWidgets(history[newIndex]);
    }
  };

  const redo = () => {
    if (historyIndex < history.length - 1) {
      logUserAction('REDO', { fromIndex: historyIndex, toIndex: historyIndex + 1 });
      const newIndex = historyIndex + 1;
      setHistoryIndex(newIndex);
      setWidgets(history[newIndex]);
    }
  };

  const handleExport = () => {
    logUserAction('EXPORT_LAYOUT', { widgetCount: widgets.length });
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(widgets));
    const downloadAnchorNode = document.createElement('a');
    downloadAnchorNode.setAttribute("href", dataStr);
    downloadAnchorNode.setAttribute("download", "omnimix_layout.json");
    document.body.appendChild(downloadAnchorNode); // required for firefox
    downloadAnchorNode.click();
    downloadAnchorNode.remove();
  };




  // --- Handlers ---
  const handleImport = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json';
    input.onchange = (e: any) => {
      const file = e.target.files[0];
      if (!file) return;

      logUserAction('IMPORT_LAYOUT_ATTEMPT', { filename: file.name, size: file.size });

      const reader = new FileReader();
      reader.onload = (ev) => {
        try {
          const json = JSON.parse(ev.target?.result as string);
          if (Array.isArray(json)) {
            saveLayout(json);
            logUserAction('IMPORT_LAYOUT_SUCCESS', { widgetCount: json.length });
            alert('Layout Loaded!');
          }
        } catch (err) {
          logUserAction('IMPORT_LAYOUT_ERROR', { error: 'Invalid JSON' });
          alert('Invalid JSON');
        }
      };
      reader.readAsText(file);
    };
    input.click();
  };

  const saveLayout = (newWidgets: Widget[], addToHistory = true) => {
    setWidgets(newWidgets);
    localStorage.setItem('canvas_layout_v1', JSON.stringify(newWidgets));

    if (addToHistory) {
      const newHistory = history.slice(0, historyIndex + 1);
      newHistory.push(newWidgets);
      // Limit history size
      if (newHistory.length > 50) newHistory.shift();

      setHistory(newHistory);
      setHistoryIndex(newHistory.length - 1);

      // We don't log every saveLayout call here as it might be too frequent (e.g. during drag if implemented wrong, but usually onDragStop calls it).
      // Instead, we log specific high-level actions that call saveLayout, OR we log here if we want everything.
      // Let's rely on specific callers logging actions for semantic clarity (e.g. "Resize", "Move", "Add").
    }
  };

  // Step Scaling for Keyboard Shortcuts and Toolbar Buttons
  const scaleSelectedWidgets = (scaleMultiplier: number) => {
    if (selectedWidgetIds.length === 0) return;

    if (selectedWidgetIds.length === 1) {
      const targetId = selectedWidgetIds[0];
      const target = widgets.find(w => w.i === targetId);
      if (!target) return;

      const newW = Math.max(20, Math.round(target.w * scaleMultiplier));
      const newH = Math.max(20, Math.round(target.h * scaleMultiplier));
      logUserAction('SCALE_WIDGET_SINGLE', { id: targetId, scaleMultiplier, newW, newH });
      const updated = widgets.map(w => w.i === targetId ? { ...w, w: newW, h: newH } : w);
      saveLayout(updated);
      return;
    }

    // Multiple widgets: Scale proportionally keeping relative positions, gaps, and order
    const selected = widgets.filter(w => selectedWidgetIds.includes(w.i));
    if (selected.length === 0) return;

    const minX = Math.min(...selected.map(w => w.x));
    const minY = Math.min(...selected.map(w => w.y));

    const updated = widgets.map(w => {
      if (!selectedWidgetIds.includes(w.i)) return w;

      const newX = Math.round(minX + (w.x - minX) * scaleMultiplier);
      const newY = Math.round(minY + (w.y - minY) * scaleMultiplier);
      const newW = Math.max(20, Math.round(w.w * scaleMultiplier));
      const newH = Math.max(20, Math.round(w.h * scaleMultiplier));

      return { ...w, x: newX, y: newY, w: newW, h: newH };
    });

    logUserAction('SCALE_WIDGETS_MULTI', { count: selectedWidgetIds.length, scaleMultiplier });
    saveLayout(updated);
  };

  // --- Effects ---

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Shift') setIsShiftDown(true);
      if (e.key === 'Control') setIsCtrlDown(true);

      const activeTag = document.activeElement?.tagName.toLowerCase();
      const isInput = activeTag === 'input' || activeTag === 'textarea';

      // Undo: Ctrl+Z
      if (e.ctrlKey && e.key === 'z' && !e.shiftKey) {
        e.preventDefault();
        undo();
      }
      // Redo: Ctrl+Shift+Z or Ctrl+Y
      if ((e.ctrlKey && e.shiftKey && e.key === 'z') || (e.ctrlKey && e.key === 'y')) {
        e.preventDefault();
        redo();
      }

      // Keyboard Shortcuts to Increase / Decrease selected widget(s)
      // '+' or '=' or ']' or NumpadAdd -> Increase (1.1x)
      // '-' or '_' or '[' or NumpadSubtract -> Decrease (0.9x)
      if (!isInput && selectedWidgetIds.length > 0) {
        if (e.key === '+' || e.key === '=' || e.key === ']' || e.code === 'NumpadAdd') {
          e.preventDefault();
          scaleSelectedWidgets(1.1);
        } else if (e.key === '-' || e.key === '_' || e.key === '[' || e.code === 'NumpadSubtract') {
          e.preventDefault();
          scaleSelectedWidgets(0.9);
        }
      }

      // Delete selected
      if (e.key === 'Delete') {
        if (!isInput) {
          if (selectedWidgetIds.length > 0) {
            if (confirm(`Delete ${selectedWidgetIds.length} widgets?`)) {
              const newWidgets = widgets.filter(w => !selectedWidgetIds.includes(w.i));
              logUserAction('REMOVE_WIDGET_BULK', { ids: selectedWidgetIds });
              saveLayout(newWidgets);
              setSelectedWidgetIds([]);
            }
          }
        }
      }
    };
    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'Shift') setIsShiftDown(false);
      if (e.key === 'Control') setIsCtrlDown(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [historyIndex, history, selectedWidgetIds, widgets]);

  // Load Layout Safely
  useEffect(() => {
    try {
      const stored = localStorage.getItem('canvas_layout_v1');
      if (stored) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed)) {
          setWidgets(parsed);
          // Init History
          setHistory([parsed]);
          setHistoryIndex(0);
        }
      } else {
        const initial: Widget[] = [
          { i: '1', type: 'label', x: 20, y: 20, w: 200, h: 40, props: { text: 'My Control Panel', fontSize: 20, background: '#333' } }
        ];
        setWidgets(initial);
        setHistory([initial]);
        setHistoryIndex(0);
      }
    } catch (e) {
      console.error("Layout Corrupt", e);
      localStorage.removeItem('canvas_layout_v1');
    }
  }, []);

  const getColorForInput = (input: VmixInput): string => {
    // Modern Palette
    switch (input.type) {
      case 'Video':
      case 'VideoList':
        return '#1e88e5'; // Blue 600
      case 'Image':
      case 'Photos':
        return '#00897b'; // Teal 600
      case 'Title':
      case 'GT':
      case 'Xaml':
        return '#fb8c00'; // Orange 600
      case 'Audio':
      case 'AudioFile':
        return '#8e24aa'; // Purple 600
      case 'VirtualSet':
        return '#43a047'; // Green 600
      case 'Colour':
        return '#546e7a'; // BlueGrey 600
      case 'ptz':
        return '#424242'; // Grey 800
      default:
        return '#424242'; // Grey 800
    }
  };



  // Connection Loop
  useEffect(() => {
    vmix.baseUrl = vmixIp;
    const check = async () => {
      try {
        const state = await vmix.getState();
        if (state) {
          setStatus('Connected');
          setInputs(state.inputs);
        } else {
          setStatus('Disconnected');
        }
      } catch (e) {
        setStatus('Disconnected');
      }
    };

    const checkAtem = async () => {
      try {
        // Use proxy to talk to Python Server
        const res = await fetch('http://localhost:3001/api/atem/state');
        const data = await res.json();
        setAtemState(data);
      } catch (e) {
        console.error("ATEM Poll Failed", e);
      }
    };

    const fetchAtemInputs = async () => {
      try {
        const res = await fetch('http://localhost:3001/api/atem/inputs');
        const data = await res.json();
        if (data.inputs) setAtemInputs(data.inputs);
      } catch (e) { console.error("ATEM Inputs Fetch Failed", e); }
    };

    fetchAtemInputs();

    check();
    const interval = setInterval(() => {
      check();
      checkAtem();
    }, 1000);
    return () => clearInterval(interval);
  }, [vmixIp]);


  const handleAction = async (func: string, params: any = {}, options: { forcePlay?: boolean, restart?: boolean } = {}) => {
    if (editMode) return;
    logUserAction('EXECUTE_ACTION', { func, params, options });

    // --- AUTO PLAY LOGIC ---
    if (func === 'ActiveInput' && params.Input) {
      // Optional: Check if we need to force Play
      const vidInput = inputs.find(i => i.key === params.Input && (i.type === 'Video' || i.type === 'VideoList'));
      if (vidInput) {
        // vmix.send('Play', { Input: params.Input }).catch(() => {});
      }
    }

    // --- ATEM CONTROL ---
    if (func === 'AtemCut') {
      const inputId = parseInt(params.Input);
      if (!isNaN(inputId)) {
        try {
          console.log("ATEM Direct Cut", params);
          await fetch(`http://localhost:3001/api/atem/cut`, {
            method: 'POST', body: JSON.stringify({ input: inputId }), headers: { 'Content-Type': 'application/json' }
          });
        } catch (e) { console.error("ATEM Cut Failed", e); }
      }
      return;
    }

    if (func === 'AtemPreview') {
      const inputId = parseInt(params.Input);
      if (!isNaN(inputId)) {
        try {
          console.log("ATEM Set Preview", params);
          await fetch(`http://localhost:3001/api/atem/preview`, {
            method: 'POST', body: JSON.stringify({ input: inputId }), headers: { 'Content-Type': 'application/json' }
          });
        } catch (e) { console.error("ATEM Preview Failed", e); }
      }
      return;
    }

    if (func === 'AtemCutTransition' || (func === 'Cut' && atemState?.connected)) {
      try {
        console.log("ATEM Cut Transition (Swap PGM/PVW)");
        await fetch(`http://localhost:3001/api/atem/cut`, {
          method: 'POST', body: JSON.stringify({}), headers: { 'Content-Type': 'application/json' }
        });
      } catch (e) { console.error("ATEM Cut Transition Failed", e); }
      if (func === 'AtemCutTransition') return;
    }

    if (func === 'AtemAuto' || (func === 'Fade' && atemState?.connected)) {
      try {
        console.log("ATEM Auto/Fade Transition");
        await fetch(`http://localhost:3001/api/atem/auto`, {
          method: 'POST', body: JSON.stringify({}), headers: { 'Content-Type': 'application/json' }
        });
      } catch (e) { console.error("ATEM Auto/Fade Transition Failed", e); }
      if (func === 'AtemAuto') return;
    }

    // --- HYBRID CUT ---
    if (func === 'HybridCut') {
      try {
        console.log("Hybrid Cut Triggered", params);
        const vmixIn = params.Input;
        const atemIn = params.AtemInput || params.Input;

        // vMix Action
        if (vmixIn) {
          vmix.send('Play', { Input: vmixIn }).catch(e => { }); // Ensure Play
          vmix.send('ActiveInput', { Input: vmixIn });
        }

        // ATEM Action
        if (atemIn) {
          await fetch(`http://localhost:3001/api/atem/cut`, {
            method: 'POST', body: JSON.stringify({ input: atemIn }), headers: { 'Content-Type': 'application/json' }
          });
        }
      } catch (e) {
        console.error("Hybrid Cut Failed", e);
      }
      return;
    }

    // --- PLAY TIMELINE ---
    if (func === 'PlayTimeline') {
      const { timelineId } = params;
      const tl = widgets.find(w => w.i === timelineId);
      if (!tl) return;

      const children = widgets.filter(w => w.props.attachedTo === timelineId);
      if (children.length === 0) return;

      // Find root (no prev or prev is not in this timeline)
      let current = children.find(w => !w.props.prevWidgetId || !children.some(c => c.i === w.props.prevWidgetId));
      if (!current) current = children[0];

      const runChain = async (node: Widget) => {
        // Highlight current step visually
        setWidgets(prev => prev.map(w => ({
            ...w, 
            props: { ...w.props, isExecuting: w.i === node.i }
        })));

        // Execute node's specific action
        if (node.props.func) {
            await handleAction(node.props.func, node.props.params || {});
        }

        // Wait for delay if any
        const delay = node.props.delay || 1000;
        await new Promise(r => setTimeout(r, delay));

        // Next?
        const nextId = node.props.nextWidgetId;
        const nextNode = children.find(c => c.i === nextId);
        
        if (nextNode) {
            await runChain(nextNode);
        } else {
            // End of timeline
            setWidgets(prev => prev.map(w => ({
                ...w, 
                props: { ...w.props, isExecuting: false }
            })));
        }
      };

      runChain(current);
      return;
    }

    // --- GENERIC VMIX COMMAND ---
    try {
      // Map Input GUID to Number if possible (Robustness)
      let finalParams = { ...params };
      if (params.Input && inputs.length > 0) {
        const inp = inputs.find(i => i.key === params.Input);
        if (inp) finalParams.Input = inp.number;
      }

      // Force Restart Logic
      if (options.restart && finalParams.Input) {
        console.log("Force Restarting Input:", finalParams.Input);
        vmix.send('Restart', { Input: finalParams.Input }).catch(console.error);
        // Small delay? vMix usually handles sequential commands fine.
      }

      await vmix.send(func, finalParams);

      // Force Play Logic
      if (options.forcePlay && finalParams.Input) {
        // If we just cut to it, ensure it plays.
        console.log("Force Playing Input:", finalParams.Input);
        vmix.send('Play', { Input: finalParams.Input }).catch(console.error);
      }

    } catch (e: any) {
      console.error('vMix Send Error: ' + e);
    }
  };

  // Sync Logic (SMART - Preserves existing layout)
  const syncFromVmix = () => {
    const hasExistingLayout = widgets.length > 0;
    const mode = hasExistingLayout
      ? confirm('Você tem um layout existente.\n\nOK = Atualizar (preserva posições)\nCancelar = Substituir tudo')
        ? 'update'
        : confirm('Tem certeza que quer SUBSTITUIR TUDO?') ? 'replace' : null
      : 'replace';

    if (!mode) return;

    logUserAction('SYNC_VMIX_START', { mode, inputCount: inputs.length, existingWidgets: widgets.length });
    addDebugLog('INFO', `Sync vMix: mode=${mode}, ${inputs.length} inputs, ${widgets.length} existing widgets`);

    if (mode === 'replace') {
      // Old behavior - create fresh layout
      const newWidgets: Widget[] = [];
      let yPos = 10;
      let xPos = 10;

      // Master controls
      newWidgets.push({
        i: 'master-cut', type: 'button', x: 10, y: 10, w: 100, h: 50,
        props: { label: 'CUT', command: 'Cut', background: '#d32f2f', color: 'white', fontSize: 14 }
      });
      newWidgets.push({
        i: 'master-fade', type: 'button', x: 120, y: 10, w: 100, h: 50,
        props: { label: 'FADE', command: 'Fade', params: { Duration: 500 }, background: '#1976d2', color: 'white', fontSize: 14 }
      });

      yPos = 80;

      inputs.forEach((input) => {
        const btnId = `btn-${input.key}`;
        newWidgets.push({
          i: btnId, type: 'button', x: xPos, y: yPos, w: 90, h: 50,
          props: {
            label: input.shortTitle || input.title,
            command: 'ActiveInput',
            params: { Input: input.key },
            zIndex: 1,
            background: getColorForInput(input),
            color: '#fff',
            fontSize: 11,
            showOverlays: true
          }
        });

        xPos += 100;
        if (xPos >= 1800) {
          xPos = 10;
          yPos += 100;
        }
      });

      // Overlay buttons
      const ovlColors = ['#e91e63', '#9c27b0', '#673ab7', '#3f51b5'];
      for (let i = 1; i <= 4; i++) {
        newWidgets.push({
          i: `ovl-${i}`, type: 'button', x: 300 + (i * 60), y: 10, w: 50, h: 50,
          props: { label: `OVL ${i}`, command: `OverlayInput${i}`, background: ovlColors[i - 1], fontSize: 10 }
        });
      }

      saveLayout(newWidgets);
      addDebugLog('INFO', `Sync vMix REPLACE: created ${newWidgets.length} widgets`);
    } else {
      // SMART UPDATE - preserve existing, add new, remove stale
      const existingVmixKeys = new Set(widgets.filter(w => w.i.startsWith('btn-')).map(w => w.i.replace('btn-', '')));
      const currentInputKeys = new Set(inputs.map(inp => inp.key));

      let updatedWidgets = [...widgets];
      let added = 0, removed = 0, updated = 0;

      // Remove widgets for inputs that no longer exist
      const staleKeys = [...existingVmixKeys].filter(key => !currentInputKeys.has(key));
      if (staleKeys.length > 0) {
        const removeStale = confirm(`${staleKeys.length} inputs não existem mais no vMix.\nRemover esses botões?`);
        if (removeStale) {
          updatedWidgets = updatedWidgets.filter(w => !staleKeys.includes(w.i.replace('btn-', '')));
          removed = staleKeys.length;
        }
      }

      // Add new inputs that don't have widgets yet
      const existingIds = new Set(updatedWidgets.map(w => w.i));
      let maxY = updatedWidgets.length > 0 ? Math.max(...updatedWidgets.map(w => w.y + w.h)) : 80;
      let xPos = 10;
      let yPos = Math.ceil((maxY + 20) / 20) * 20;

      inputs.forEach((input) => {
        const btnId = `btn-${input.key}`;
        if (!existingIds.has(btnId)) {
          // New input - add with default style
          updatedWidgets.push({
            i: btnId, type: 'button', x: xPos, y: yPos, w: 90, h: 50,
            props: {
              label: input.shortTitle || input.title,
              command: 'ActiveInput',
              params: { Input: input.key },
              zIndex: 1,
              background: getColorForInput(input),
              color: '#fff',
              fontSize: 11,
              showOverlays: true
            }
          });
          added++;
          xPos += 100;
          if (xPos >= 1800) {
            xPos = 10;
            yPos += 100;
          }
        } else {
          // Existing widget - update label only (keep position/style)
          updatedWidgets = updatedWidgets.map(w => {
            if (w.i === btnId) {
              updated++;
              return { ...w, props: { ...w.props, label: input.shortTitle || input.title } };
            }
            return w;
          });
        }
      });

      saveLayout(updatedWidgets);
      addDebugLog('INFO', `Sync vMix UPDATE: +${added} added, -${removed} removed, ~${updated} updated labels`);
      alert(`Sync completo!\n+${added} novos\n-${removed} removidos\n~${updated} atualizados`);
    }
  };

  const syncFromAtem = async () => {
    logUserAction('SYNC_ATEM_START');
    addDebugLog('INFO', 'Starting ATEM sync...');

    try {
      const res = await fetch('http://localhost:3001/api/atem/inputs');
      const data = await res.json();

      if (!data.inputs) {
        addDebugLog('ERROR', 'Could not fetch ATEM inputs');
        return alert("Could not fetch ATEM inputs");
      }

      // Check for existing ATEM widgets
      const existingAtemIds = new Set(widgets.filter(w => w.i.startsWith('atem-')).map(w => {
        const match = w.i.match(/atem-(pgm|pvw)-(\d+)/);
        return match ? match[2] : null;
      }).filter(Boolean));

      const currentAtemIds = new Set(data.inputs.map((inp: any) => String(inp.id)));
      const hasExistingAtem = existingAtemIds.size > 0;

      let mode = 'append';
      if (hasExistingAtem) {
        mode = confirm('Você já tem botões ATEM.\n\nOK = Atualizar (preserva posições)\nCancelar = Adicionar novos ao final')
          ? 'update'
          : 'append';
      }

      addDebugLog('INFO', `ATEM sync mode: ${mode}, ${data.inputs.length} inputs, ${existingAtemIds.size} existing`);

      let updatedWidgets = [...widgets];
      let added = 0, removed = 0, updated = 0;

      if (mode === 'update') {
        // Remove stale ATEM buttons
        const staleIds = [...existingAtemIds].filter(id => !currentAtemIds.has(id));
        if (staleIds.length > 0) {
          const removeStale = confirm(`${staleIds.length} inputs ATEM não existem mais.\nRemover esses botões?`);
          if (removeStale) {
            updatedWidgets = updatedWidgets.filter(w => {
              const match = w.i.match(/atem-(pgm|pvw)-(\d+)/);
              if (match && staleIds.includes(match[2])) {
                removed++;
                return false;
              }
              return true;
            });
          }
        }

        // Update existing and add new
        const existingWidgetIds = new Set(updatedWidgets.map(w => w.i));
        let maxY = updatedWidgets.length > 0 ? Math.max(...updatedWidgets.map(w => w.y + w.h)) : 100;
        let yPos = Math.ceil((maxY + 40) / 20) * 20;
        let xPos = 10;

        data.inputs.forEach((input: any) => {
          const pgmId = `atem-pgm-${input.id}`;
          const pvwId = `atem-pvw-${input.id}`;

          if (!existingWidgetIds.has(pgmId)) {
            // Add new ATEM buttons
            updatedWidgets.push({
              i: pgmId, type: 'button', x: xPos, y: yPos, w: 100, h: 60,
              props: { label: input.name, command: 'AtemCut', params: { Input: String(input.id) }, zIndex: 1, background: '#444', _atemInputId: input.id }
            });
            updatedWidgets.push({
              i: pvwId, type: 'button', x: xPos, y: yPos + 65, w: 100, h: 40,
              props: { label: 'PREVIEW', command: 'AtemPreview', params: { Input: String(input.id) }, zIndex: 1, background: '#222', fontSize: 11, _atemInputId: input.id }
            });
            added++;
            xPos += 120;
            if (xPos >= 1600) { xPos = 10; yPos += 140; }
          } else {
            // Update label only
            updatedWidgets = updatedWidgets.map(w => {
              if (w.i === pgmId) {
                updated++;
                return { ...w, props: { ...w.props, label: input.name } };
              }
              return w;
            });
          }
        });

        saveLayout(updatedWidgets);
        addDebugLog('INFO', `ATEM UPDATE: +${added} added, -${removed} removed, ~${updated} updated`);
        alert(`ATEM Sync completo!\n+${added} novos\n-${removed} removidos\n~${updated} atualizados`);
      } else {
        // Append mode (original behavior)
        const GRID = 20;
        let maxY = widgets.length > 0 ? Math.max(...widgets.map(w => w.y + w.h)) : 100;
        let yPos = Math.ceil((maxY + 40) / GRID) * GRID;
        let xPos = 10;

        // Only add label if it doesn't exist
        if (!widgets.find(w => w.i === 'label-atem')) {
          updatedWidgets.push({
            i: 'label-atem', type: 'label', x: 10, y: yPos, w: 200, h: 40,
            props: { text: 'ATEM CONTROL', fontSize: 18, background: 'transparent' }
          });
          yPos += 40;
        }

        data.inputs.forEach((input: any) => {
          const pgmId = `atem-pgm-${input.id}`;
          if (!updatedWidgets.find(w => w.i === pgmId)) {
            updatedWidgets.push({
              i: pgmId, type: 'button', x: xPos, y: yPos, w: 100, h: 60,
              props: { label: input.name, command: 'AtemCut', params: { Input: String(input.id) }, zIndex: 1, background: '#444', _atemInputId: input.id }
            });
            updatedWidgets.push({
              i: `atem-pvw-${input.id}`, type: 'button', x: xPos, y: yPos + 65, w: 100, h: 40,
              props: { label: 'PREVIEW', command: 'AtemPreview', params: { Input: String(input.id) }, zIndex: 1, background: '#222', fontSize: 11, _atemInputId: input.id }
            });
            added++;
            xPos += 120;
            if (xPos >= 1600) { xPos = 10; yPos += 120; }
          }
        });

        saveLayout(updatedWidgets);
        addDebugLog('INFO', `ATEM APPEND: +${added} new buttons added`);
      }

    } catch (err) {
      addDebugLog('ERROR', `ATEM sync failed: ${err}`);
      alert("Failed to sync from ATEM");
    }
  };

  const setWidgetDate = (id: string, key: string, val: any) => {
    const newWidgets = widgets.map(w => w.i === id ? { ...w, props: { ...w.props, [key]: val } } : w);
    saveLayout(newWidgets);
  };

  const bringToFront = (id: string) => {
    const maxZ = Math.max(...widgets.map(w => w.props.zIndex || 1));
    setWidgetDate(id, 'zIndex', maxZ + 1);
  };

  const sendToBack = (id: string) => {
    const minZ = Math.min(...widgets.map(w => w.props.zIndex || 1));
    setWidgetDate(id, 'zIndex', minZ - 1);
  };

  // --- Widget Management ---
  const updateWidget = (id: string, data: Partial<Widget>) => {
    // We log only significant updates if needed, but updateWidget is high freq if used during drag? 
    // No, onDragStop uses it.
    // Let's log if it's not a generic update? onDragStop handles its own log.
    const newWidgets = widgets.map(w => w.i === id ? { ...w, ...data } : w);
    saveLayout(newWidgets);
  };

  // Resizing Snapshot Ref for Multi-Selection Proportional Scaling
  const resizingSnapshotRef = useRef<{
    widgets: Widget[];
    activeId: string;
    selectedIds: string[];
    boundingBox: { minX: number; maxX: number; minY: number; maxY: number };
  } | null>(null);

  const handleResizeStart = (widgetId: string) => {
    const isMulti = selectedWidgetIds.includes(widgetId) && selectedWidgetIds.length > 1;
    const targetIds = isMulti ? selectedWidgetIds : [widgetId];
    const selected = widgets.filter(w => targetIds.includes(w.i));

    if (selected.length === 0) return;

    const minX = Math.min(...selected.map(w => w.x));
    const maxX = Math.max(...selected.map(w => w.x + w.w));
    const minY = Math.min(...selected.map(w => w.y));
    const maxY = Math.max(...selected.map(w => w.y + w.h));

    resizingSnapshotRef.current = {
      widgets: JSON.parse(JSON.stringify(widgets)),
      activeId: widgetId,
      selectedIds: targetIds,
      boundingBox: { minX, maxX, minY, maxY }
    };
  };

  const handleResize = (widgetId: string, direction: string, ref: HTMLElement, delta: { width: number; height: number }, position: { x: number; y: number }) => {
    if (!resizingSnapshotRef.current || resizingSnapshotRef.current.activeId !== widgetId) {
      handleResizeStart(widgetId);
    }
    const snapshot = resizingSnapshotRef.current;
    if (!snapshot) return;

    const isMulti = snapshot.selectedIds.length > 1;
    if (!isMulti) return; // Single widget is handled natively by react-rnd DOM

    const initActive = snapshot.widgets.find(w => w.i === widgetId);
    if (!initActive) return;

    const hasLeft = direction.toLowerCase().includes('left');
    const hasRight = direction.toLowerCase().includes('right');
    const hasTop = direction.toLowerCase().includes('top');
    const hasBottom = direction.toLowerCase().includes('bottom');

    const scaleX = (hasLeft || hasRight) && initActive.w > 0 
      ? Math.max(0.1, (initActive.w + delta.width) / initActive.w) 
      : 1;
    const scaleY = (hasTop || hasBottom) && initActive.h > 0 
      ? Math.max(0.1, (initActive.h + delta.height) / initActive.h) 
      : 1;

    const { minX, maxX, minY, maxY } = snapshot.boundingBox;

    const updated = snapshot.widgets.map(w => {
      if (!snapshot.selectedIds.includes(w.i)) return w;

      let newX = w.x;
      let newW = w.w;
      if (hasRight) {
        newX = Math.round(minX + (w.x - minX) * scaleX);
        newW = Math.max(20, Math.round(w.w * scaleX));
      } else if (hasLeft) {
        newW = Math.max(20, Math.round(w.w * scaleX));
        newX = Math.round(maxX - (maxX - w.x) * scaleX);
      }

      let newY = w.y;
      let newH = w.h;
      if (hasBottom) {
        newY = Math.round(minY + (w.y - minY) * scaleY);
        newH = Math.max(20, Math.round(w.h * scaleY));
      } else if (hasTop) {
        newH = Math.max(20, Math.round(w.h * scaleY));
        newY = Math.round(maxY - (maxY - w.y) * scaleY);
      }

      // For the active widget being dragged by the mouse, keep its React prop base size
      // constant during the drag so re-resizable does not enter a feedback loop!
      if (w.i === widgetId) {
        return { ...w, x: initActive.x, y: initActive.y, w: initActive.w, h: initActive.h };
      }

      return { ...w, x: newX, y: newY, w: newW, h: newH };
    });

    setWidgets(updated);
  };

  const handleResizeStop = (widgetId: string, direction: string, ref: HTMLElement, delta: { width: number; height: number }, position: { x: number; y: number }) => {
    const snapshot = resizingSnapshotRef.current;
    const isMulti = snapshot ? snapshot.selectedIds.length > 1 : (selectedWidgetIds.includes(widgetId) && selectedWidgetIds.length > 1);

    if (isMulti && snapshot) {
      const initActive = snapshot.widgets.find(w => w.i === widgetId);
      if (initActive) {
        const hasLeft = direction.toLowerCase().includes('left');
        const hasRight = direction.toLowerCase().includes('right');
        const hasTop = direction.toLowerCase().includes('top');
        const hasBottom = direction.toLowerCase().includes('bottom');

        const scaleX = (hasLeft || hasRight) && initActive.w > 0 
          ? Math.max(0.1, (initActive.w + delta.width) / initActive.w) 
          : 1;
        const scaleY = (hasTop || hasBottom) && initActive.h > 0 
          ? Math.max(0.1, (initActive.h + delta.height) / initActive.h) 
          : 1;

        const { minX, maxX, minY, maxY } = snapshot.boundingBox;

        const updated = snapshot.widgets.map(w => {
          if (!snapshot.selectedIds.includes(w.i)) return w;

          let newX = w.x;
          let newW = w.w;
          if (hasRight) {
            newX = Math.round(minX + (w.x - minX) * scaleX);
            newW = Math.max(20, Math.round(w.w * scaleX));
          } else if (hasLeft) {
            newW = Math.max(20, Math.round(w.w * scaleX));
            newX = Math.round(maxX - (maxX - w.x) * scaleX);
          }

          let newY = w.y;
          let newH = w.h;
          if (hasBottom) {
            newY = Math.round(minY + (w.y - minY) * scaleY);
            newH = Math.max(20, Math.round(w.h * scaleY));
          } else if (hasTop) {
            newH = Math.max(20, Math.round(w.h * scaleY));
            newY = Math.round(maxY - (maxY - w.y) * scaleY);
          }

          return { ...w, x: newX, y: newY, w: newW, h: newH };
        });

        logUserAction('RESIZE_WIDGET_MULTI', { count: snapshot.selectedIds.length, scaleX, scaleY, direction });
        saveLayout(updated);
      }
    } else {
      const finalW = parseInt(ref.style.width) || ref.offsetWidth;
      const finalH = parseInt(ref.style.height) || ref.offsetHeight;
      logUserAction('RESIZE_WIDGET', { id: widgetId, w: finalW, h: finalH, direction });
      updateWidget(widgetId, {
        w: finalW,
        h: finalH,
        ...position,
      });
    }

    resizingSnapshotRef.current = null;
  };

  const addWidget = (type: WidgetType) => {
    const id = Date.now().toString();
    const grid = 20;

    let newWidget: Widget = { i: id, type, x: 0, y: 0, w: 80, h: 40, props: {} };

    if (type === 'button') {
      newWidget.props = { label: 'BUTTON', command: 'ActiveInput', background: '#444', zIndex: 1, showOverlays: false };
      newWidget.w = 80; newWidget.h = 40;
    } else if (type === 'titleList') {
      newWidget.props = { inputKey: inputs[0]?.key || '', zIndex: 1 };
      newWidget.w = 200; newWidget.h = 120;
    } else if (type === 'label') {
      newWidget.props = { text: 'Label', fontSize: 16, background: 'transparent', zIndex: 1 };
      newWidget.w = 120; newWidget.h = 40;
    } else if (type === 'preview') {
      newWidget.props = { inputKey: inputs[0]?.key || '', refreshRate: 1000, zIndex: 1 };
      newWidget.w = 160; newWidget.h = 90; // 16:9 ratio
    } else if (type === 'group') {
      newWidget.props = { label: 'AREA', background: 'rgba(255, 255, 255, 0.05)', borderWidth: 2, borderColor: '#555', borderStyle: 'dashed', zIndex: 0, visibilityMode: 'open' };
      newWidget.w = 400; newWidget.h = 300;
    } else if (type === 'timeline') {
      newWidget.props = { label: 'TIMELINE', background: 'rgba(0, 0, 0, 0.4)', borderWidth: 2, borderColor: '#ff9800', borderStyle: 'solid', zIndex: 0, currentStep: 0 };
      newWidget.w = 300; newWidget.h = 400;
    } else if (type === 'ptz') {
      newWidget.props = { zIndex: 1 };
      newWidget.w = 340; newWidget.h = 420;
    }

    // Stack below
    const maxY = widgets.reduce((max, w) => Math.max(max, w.y + w.h), 0);
    // Snap Y to grid
    newWidget.y = Math.ceil((maxY + 20) / grid) * grid;
    newWidget.x = 20;

    logUserAction('ADD_WIDGET', { type, id: newWidget.i });
    saveLayout([...widgets, newWidget]);

    // Auto-open settings
    if (type === 'button' || type === 'label' || type === 'titleList' || type === 'preview') {
      openWidgetSettings(newWidget);
    }
  };

  const removeWidget = (id: string) => {
    if (!confirm('Delete widget?')) return;
    logUserAction('REMOVE_WIDGET', { id });
    saveLayout(widgets.filter(w => w.i !== id));
    setSelectedWidgetIds(prev => prev.filter(i => i !== id));
  };

  // --- Node Management (Sidebar) ---
  const clearAllNodes = () => {
    if (!confirm('Clear ALL node connections?')) return;
    logUserAction('CLEAR_ALL_NODES');
    const cleared = widgets.map(w => ({
      ...w,
      props: { ...w.props, prevWidgetId: null, nextWidgetId: null }
    }));
    saveLayout(cleared);
  };

  const clearWidgetNodes = (id: string) => {
    logUserAction('CLEAR_WIDGET_NODES', { id });
    const updated = widgets.map(w => {
      if (w.i === id) return { ...w, props: { ...w.props, prevWidgetId: null, nextWidgetId: null, attachedTo: '' } };
      if (w.props.prevWidgetId === id) return { ...w, props: { ...w.props, prevWidgetId: null } };
      if (w.props.nextWidgetId === id) return { ...w, props: { ...w.props, nextWidgetId: null } };
      return w;
    });
    saveLayout(updated);
  };

  const reorderTimelineStep = (timelineId: string, fromIndex: number, toIndex: number) => {
    logUserAction('REORDER_TIMELINE', { timelineId, fromIndex, toIndex });
    const attached = widgets.filter(w => w.props.attachedTo === timelineId);
    // Build ordered list
    let ordered = [...attached].sort((a, b) => a.y - b.y);
    // Try chain-based order if available
    let root = ordered.find(w => !w.props.prevWidgetId || !attached.some(aw => aw.i === w.props.prevWidgetId));
    if (root) {
      const chain: typeof ordered = [];
      let curr: typeof root | undefined = root;
      const visited = new Set<string>();
      while (curr && !visited.has(curr.i)) {
        chain.push(curr);
        visited.add(curr.i);
        curr = attached.find(w => w.i === curr!.props.nextWidgetId);
      }
      attached.forEach(w => { if (!visited.has(w.i)) chain.push(w); });
      if (chain.length === attached.length) ordered = chain;
    }

    // Swap
    const [moved] = ordered.splice(fromIndex, 1);
    ordered.splice(toIndex, 0, moved);

    // Rebuild chain
    const newWidgets = widgets.map(w => {
      if (w.props.attachedTo !== timelineId) return w;
      const idx = ordered.findIndex(o => o.i === w.i);
      return {
        ...w,
        props: {
          ...w.props,
          prevWidgetId: idx > 0 ? ordered[idx - 1].i : null,
          nextWidgetId: idx < ordered.length - 1 ? ordered[idx + 1].i : null
        }
      };
    });
    saveLayout(newWidgets);
  };

  const openWidgetSettings = (w: Widget) => {
    setSelectedWidgetIds([w.i]); // Select only this one for editing
    setBuilderProps({ ...w.props });
    setShowBuilder(true);
  };

  const saveWidgetSettings = () => {
    if (selectedWidgetIds.length !== 1) return; // Safety check
    const targetId = selectedWidgetIds[0];
    const newWidgets = widgets.map(w => {
      if (w.i === targetId) {
        return { ...w, props: builderProps };
      }
      return w;
    });
    saveLayout(newWidgets);
    setShowBuilder(false);
  };


  // --- Widget Components ---

  // --- Widget Renderers ---


  // --- Widget Renderers ---

  // --- Marquee Logic ---
  const handleMouseDown = (e: React.MouseEvent) => {
    // Start Marquee if Shift + Background Click
    if (editMode && e.shiftKey && e.target === e.currentTarget) {
      const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
      const x = e.clientX - rect.left + (e.currentTarget as HTMLElement).scrollLeft;
      const y = e.clientY - rect.top + (e.currentTarget as HTMLElement).scrollTop;
      setSelectionBox({ x, y, w: 0, h: 0, startX: x, startY: y });
      setSelectedWidgetIds([]);
    } else if (editMode && !e.shiftKey && e.target === e.currentTarget) {
      setSelectedWidgetIds([]);
    }
  };





  const handleMouseUp = (e?: React.MouseEvent) => {
    if (drawingArrowFrom) {
      if (hoveredNode && hoveredNode !== drawingArrowFrom) {
        // Batch both updates into a single saveLayout to prevent race condition
        const updated = widgets.map(w => {
          if (w.i === drawingArrowFrom) return { ...w, props: { ...w.props, nextWidgetId: hoveredNode } };
          if (w.i === hoveredNode) return { ...w, props: { ...w.props, prevWidgetId: drawingArrowFrom } };
          return w;
        });
        saveLayout(updated);
      }
      setDrawingArrowFrom(null);
    }

    if (selectionBox) {
      const selected = widgets.filter(w => {
        return (
          w.x < selectionBox.x + selectionBox.w &&
          w.x + w.w > selectionBox.x &&
          w.y < selectionBox.y + selectionBox.h &&
          w.y + w.h > selectionBox.y
        );
      }).map(w => w.i);

      setSelectedWidgetIds(selected);
      setSelectionBox(null);
    }
  };

  // --- Widget Renderers ---


  const handleMouseMove = (e: React.MouseEvent) => {
    const parent = e.currentTarget as HTMLElement;
    const rect = parent.getBoundingClientRect();
    const currentX = e.clientX - rect.left + parent.scrollLeft;
    const currentY = e.clientY - rect.top + parent.scrollTop;

    if (drawingArrowFrom) {
      setArrowMousePos({ x: currentX, y: currentY });
    }

    if (selectionBox) {

      setSelectionBox(prev => {
        if (!prev) return null;
        const width = currentX - prev.startX;
        const height = currentY - prev.startY;

        return {
          ...prev,
          x: width > 0 ? prev.startX : currentX,
          y: height > 0 ? prev.startY : currentY,
          w: Math.abs(width),
          h: Math.abs(height)
        };
      });
    }
  };





  // --- Widget Rendering ---
  const renderWidget = (w: Widget) => {
    if (w.type === 'button') return <ButtonWidget w={w} editMode={editMode} onAction={handleAction} inputs={inputs} atemState={atemState} vmix={vmix} />;
    if (w.type === 'titleList') return <TitleListWidget w={w} editMode={editMode} inputs={inputs} onAction={handleAction} vmix={vmix} />;
    if (w.type === 'label') return <LabelWidget w={w} editMode={editMode} />;
    if (w.type === 'ptz') return <div style={{ width: '100%', height: '100%', overflow: 'hidden' }}><PTZWidget id={w.i} /></div>;
    if (w.type === 'preview') return <PreviewWidget w={w} vmix={vmix} onAction={handleAction} inputs={inputs} atemState={atemState} />;
    if (w.type === 'group') return <GroupWidget w={w} editMode={editMode} updateWidget={updateWidget} />;
    if (w.type === 'timeline') return <TimelineWidget w={w} allWidgets={widgets} editMode={editMode} updateWidget={updateWidget} onAction={handleAction} />;
    return null;
  };


  // --- POP-OUT RENDERING ---
  if (popoutId) {
    const target = widgets.find(w => w.i === popoutId);
    if (target) {
      return (
        <div style={{ width: '100vw', height: '100vh', background: 'var(--bg-app)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div style={{ width: target.w, height: target.h }}>
            {renderWidget(target)}
          </div>
        </div>
      );
    }
    return <div style={{ color: '#fff', padding: '20px' }}>Widget [{popoutId}] not found.</div>;
  }

  return (
    <div style={{
      width: '100vw', minHeight: '100vh', background: 'var(--bg-app)', color: 'var(--text-primary)', overflow: 'hidden',
      display: 'flex', flexDirection: 'column', fontFamily: 'var(--font-base)'
    }}>
      {/* Top Toolbar — compact */}
      <div style={{
        height: '32px', background: 'var(--bg-panel)', borderBottom: '1px solid rgba(255,255,255,0.06)',
        display: 'flex', alignItems: 'center', padding: '0 8px', gap: '6px', zIndex: 600, position: 'relative'
      }}>
        <div style={{ fontWeight: 700, fontSize: '10px', color: 'var(--text-muted)', letterSpacing: '1px', textTransform: 'uppercase', marginRight: '12px' }}>OMNIMIX</div>

        <button
          onClick={() => setEditMode(!editMode)}
          style={{
            background: editMode ? 'var(--accent-warning)' : 'var(--bg-surface)', color: editMode ? '#000' : 'var(--text-primary)',
            border: '1px solid rgba(255,255,255,0.08)', padding: '2px 10px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '4px', fontSize: '10px', fontWeight: 600
          }}
        >
          {editMode ? <Edit size={12} /> : <MousePointer2 size={12} />}
          {editMode ? 'Done' : 'Edit'}
        </button>
        {/* Label/NDI shortcuts removed — use Sidebar instead */}

        {editMode && (
          <>
            <div style={{ width: '1px', height: '20px', background: '#444', margin: '0 10px' }} />
            <button className="tool-btn" onClick={() => setShowNodes(!showNodes)} style={{ color: showNodes ? '#ff9800' : '#888' }}>
              Nodes {showNodes ? 'ON' : 'OFF'}
            </button>
            <div style={{ width: '1px', height: '20px', background: '#444', margin: '0 10px' }} />
            <select
              title="Add a new Widget to the canvas"
              style={{
                background: '#333', color: '#fff', border: '1px solid #555', padding: '4px 8px', borderRadius: '4px', cursor: 'pointer', outline: 'none'
              }}
              value=""
              onChange={(e) => {
                if (e.target.value) {
                  addWidget(e.target.value as any);
                  e.target.value = ''; // Reset selection
                }
              }}
            >
              <option value="" disabled>+ Add Widget...</option>
              <option value="button">🕹️ Button</option>
              <option value="label">📝 Label</option>
              <option value="group">🗂️ Group Area</option>
              <option value="timeline">⏱️ Timeline</option>
              <option value="timer">⏳ Timer</option>
              <option value="ptz">🎥 PTZ Camera</option>
              <option value="preview">📺 Preview</option>
              <option value="titleList">📋 Title List</option>
            </select>
            <div style={{ width: '1px', height: '20px', background: '#444', margin: '0 10px' }} />

            {/* History Tools */}
            <button className="tool-btn" onClick={undo} disabled={historyIndex <= 0} style={{ opacity: historyIndex <= 0 ? 0.3 : 1 }}>Undo</button>
            <button className="tool-btn" onClick={redo} disabled={historyIndex >= history.length - 1} style={{ opacity: historyIndex >= history.length - 1 ? 0.3 : 1 }}>Redo</button>
            <div style={{ width: '1px', height: '20px', background: '#444', margin: '0 10px' }} />

            {/* File Tools */}
            <button className="tool-btn" onClick={handleExport}>Save</button>
            <button className="tool-btn" onClick={handleImport}>Load</button>

            {/* Scale Tools for selection */}
            {selectedWidgetIds.length > 0 && (
              <>
                <button className="tool-btn" title="Aumentar selecionado(s) (+ ou ])" onClick={() => scaleSelectedWidgets(1.1)}>🔍+</button>
                <button className="tool-btn" title="Diminuir selecionado(s) (- ou [)" onClick={() => scaleSelectedWidgets(0.9)}>🔍−</button>
              </>
            )}

            {/* Alignment Tools */}
            {selectedWidgetIds.length > 1 && (
              <>
                <button className="tool-btn" title="Align Left" onClick={() => {
                  const selected = widgets.filter(w => selectedWidgetIds.includes(w.i));
                  const minX = Math.min(...selected.map(w => w.x));
                  const updated = widgets.map(w => selectedWidgetIds.includes(w.i) ? { ...w, x: minX } : w);
                  saveLayout(updated);
                }}>|←</button>
                <button className="tool-btn" title="Align Top" onClick={() => {
                  const selected = widgets.filter(w => selectedWidgetIds.includes(w.i));
                  const minY = Math.min(...selected.map(w => w.y));
                  const updated = widgets.map(w => selectedWidgetIds.includes(w.i) ? { ...w, y: minY } : w);
                  saveLayout(updated);
                }}>↑</button>
                <button className="tool-btn" title="Same Width" onClick={() => {
                  const selected = widgets.filter(w => selectedWidgetIds.includes(w.i));
                  const maxW = Math.max(...selected.map(w => w.w));
                  const updated = widgets.map(w => selectedWidgetIds.includes(w.i) ? { ...w, w: maxW } : w);
                  saveLayout(updated);
                }}>↔</button>
                <button className="tool-btn" title="Same Height" onClick={() => {
                  const selected = widgets.filter(w => selectedWidgetIds.includes(w.i));
                  const maxH = Math.max(...selected.map(w => w.h));
                  const updated = widgets.map(w => selectedWidgetIds.includes(w.i) ? { ...w, h: maxH } : w);
                  saveLayout(updated);
                }}>↕</button>
                <button className="tool-btn" title="Distribute Horizontally" onClick={() => {
                  const selectedIndices = widgets.map((w, i) => selectedWidgetIds.includes(w.i) ? i : -1).filter(i => i !== -1);
                  if (selectedIndices.length < 3) return; // Need at least 3 to distribute

                  // Sort by X position
                  const sorted = [...selectedIndices].sort((a, b) => widgets[a].x - widgets[b].x);

                  const first = widgets[sorted[0]];
                  const last = widgets[sorted[sorted.length - 1]];

                  const totalSpan = (last.x) - (first.x + first.w); // Distance between First Right and Last Left? 
                  // No, simple distribution of *Centers* or *Lefts* is easier, but *Equal Spacing* is best.
                  // Let's do Equal Spacing (Gaps).

                  const totalWidth = sorted.slice(1, -1).reduce((sum, idx) => sum + widgets[idx].w, 0);
                  // Span available for gaps = (Last.x) - (First.x + First.w) - (Widths of intermediates) -> No.
                  // Let's calculated the total distance from First.Left to Last.Right?
                  // Range = (Last.x) - (First.x);
                  // Taking First.x as start, Last.x as end.

                  // Simple approach: Distribute Left Edges Equidistantly? (Like Figma "Distribute Horizontal Centers" but for Left alignment usually implies spacing if different widths? No.)
                  // Let's implement EQUAL SPACING between items.
                  // 1. Min X (First) and Max X (Last) are anchors.
                  // 2. Total Space = (Last.x) - (First.x + First.w).
                  // 3. Sum of widths of *intermediate* items?
                  // 4. Gap = (Total Space - Sum(Intermediate Widths)) / (N - 1)

                  const totalGapSpace = (last.x - (first.x + first.w)) - sorted.slice(1, -1).reduce((acc, idx) => acc + widgets[idx].w, 0);
                  const gap = customSpacing > 0 ? customSpacing : totalGapSpace / (sorted.length - 1);

                  let currentX = first.x + first.w + gap;

                  // Create updates
                  const changes: Record<string, number> = {};
                  // Skip first and last
                  for (let i = 1; i < sorted.length - 1; i++) {
                    changes[widgets[sorted[i]].i] = currentX;
                    currentX += widgets[sorted[i]].w + gap;
                  }

                  // Also update last if using custom spacing
                  if (customSpacing > 0) {
                    changes[last.i] = currentX;
                  }

                  const updated = widgets.map(w => changes[w.i] !== undefined ? { ...w, x: changes[w.i] } : w);
                  saveLayout(updated);
                }}>|=|</button>
                <button className="tool-btn" title="Distribute Vertically" onClick={() => {
                  const selectedIndices = widgets.map((w, i) => selectedWidgetIds.includes(w.i) ? i : -1).filter(i => i !== -1);
                  if (selectedIndices.length < 3) return;

                  const sorted = [...selectedIndices].sort((a, b) => widgets[a].y - widgets[b].y);

                  const first = widgets[sorted[0]];
                  const last = widgets[sorted[sorted.length - 1]];

                  const totalGapSpace = (last.y - (first.y + first.h)) - sorted.slice(1, -1).reduce((acc, idx) => acc + widgets[idx].h, 0);
                  const gap = customSpacing > 0 ? customSpacing : totalGapSpace / (sorted.length - 1);

                  let currentY = first.y + first.h + gap;

                  const changes: Record<string, number> = {};
                  for (let i = 1; i < sorted.length - 1; i++) {
                    changes[widgets[sorted[i]].i] = currentY;
                    currentY += widgets[sorted[i]].h + gap;
                  }

                  // Also update last if using custom spacing
                  if (customSpacing > 0) {
                    changes[last.i] = currentY;
                  }

                  const updated = widgets.map(w => changes[w.i] !== undefined ? { ...w, y: changes[w.i] } : w);
                  saveLayout(updated);
                }}>≡</button>
                <input
                  type="number"
                  value={customSpacing}
                  onChange={e => setCustomSpacing(Math.max(0, parseInt(e.target.value) || 0))}
                  placeholder="Gap"
                  title="Custom spacing (0 = auto)"
                  style={{ width: '50px', marginLeft: '5px', background: '#333', color: '#fff', border: '1px solid #555', borderRadius: '3px', padding: '2px 5px', fontSize: '11px' }}
                />
                <div style={{ width: '1px', height: '20px', background: '#444', margin: '0 10px' }} />
              </>
            )}

            <button className="tool-btn red" onClick={syncFromVmix} style={{ borderColor: 'var(--accent-danger)', color: 'var(--accent-danger)' }}>Sync vMix</button>
            <button className="tool-btn blue" onClick={syncFromAtem} style={{ borderColor: '#2196f3', color: '#2196f3' }}>Sync ATEM</button>
            <button className="tool-btn red" onClick={function () { if (confirm('Clear ALL widgets?')) { saveLayout([]); } }} style={{ marginLeft: 'auto' }}>Reset</button>
            <button
              className="tool-btn"
              onClick={() => setShowDebugPanel(!showDebugPanel)}
              style={{ borderColor: showDebugPanel ? '#4caf50' : '#ff9800', color: showDebugPanel ? '#4caf50' : '#ff9800' }}
            >
              🐛 Debug {debugLogs.filter(l => l.type === 'ERROR' || l.type === 'EXCEPTION').length > 0 && `(${debugLogs.filter(l => l.type === 'ERROR' || l.type === 'EXCEPTION').length})`}
            </button>
          </>
        )}

        <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: '6px' }}>
          <span style={{ fontSize: '9px', color: 'var(--text-muted)' }}>{widgets.length} widgets</span>
          <span style={{ width: 6, height: 6, borderRadius: '50%', background: status === 'Connected' ? 'var(--accent-success)' : 'var(--accent-danger)' }} />
          <span style={{ fontSize: '9px', color: status === 'Connected' ? 'var(--accent-success)' : 'var(--accent-danger)' }}>{status}</span>
        </div>
      </div>

      {/* Sidebars */}
      <Sidebar
        side="left"
        widgets={widgets}
        editMode={editMode}
        onAddWidget={addWidget}
        onUpdateWidget={(id, updates) => updateWidget(id, updates)}
        onRemoveWidget={removeWidget}
        onClearAllNodes={clearAllNodes}
        onClearWidgetNodes={clearWidgetNodes}
        onReorderTimelineStep={reorderTimelineStep}
        onAction={handleAction}
        showDebugPanel={showDebugPanel}
        onToggleDebugPanel={() => setShowDebugPanel(!showDebugPanel)}
        debugLogs={debugLogs}
        onClearDebugLogs={() => setDebugLogs([])}
      />
      <Sidebar
        side="right"
        widgets={widgets}
        editMode={editMode}
        onAddWidget={addWidget}
        onUpdateWidget={(id, updates) => updateWidget(id, updates)}
        onRemoveWidget={removeWidget}
        onClearAllNodes={clearAllNodes}
        onClearWidgetNodes={clearWidgetNodes}
        onReorderTimelineStep={reorderTimelineStep}
        onAction={handleAction}
        showDebugPanel={showDebugPanel}
        onToggleDebugPanel={() => setShowDebugPanel(!showDebugPanel)}
        debugLogs={debugLogs}
        onClearDebugLogs={() => setDebugLogs([])}
      />

      {/* Outer wrapper to catch MouseUp/Leave globally for Marquee */}


      {/* Outer wrapper to catch MouseUp/Leave globally for Marquee */}
      <div
        className="canvas-scroll-container"
        style={{
          flex: 1, display: 'flex', flexDirection: 'column',
          width: '100%', minHeight: 'calc(100vh - 32px)', position: 'relative',
          overflowY: 'auto', overflowX: 'auto'
        }}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
      >


        {/* EDIT MODE: Absolute positioning with Rnd for drag/resize */}
        {editMode && widgets.filter(w => {
          if (w.props.attachedTo) {
            const parentGroup = widgets.find(g => g.i === w.props.attachedTo && g.type === 'group');
            if (parentGroup && (w.props.layer || 1) !== (parentGroup.props.currentLayer || 1)) return false;
          }
          return true;
        }).map(w => {
          const isSelected = selectedWidgetIds.includes(w.i);
          return (
            <Rnd
              key={w.i}
              id={w.i}
              size={{ width: w.w, height: w.h }}
              position={{ x: w.x, y: w.y }}
              lockAspectRatio={!isCtrlDown}
              cancel=".node-target"
              onDrag={(_e, d) => {
                const dx = d.deltaX;
                const dy = d.deltaY;
                if (isSelected && selectedWidgetIds.length > 1) {
                  setWidgets(prevWidgets => prevWidgets.map(widget => {
                    if (selectedWidgetIds.includes(widget.i) || prevWidgets.some(p => selectedWidgetIds.includes(p.i) && widget.props?.attachedTo === p.i)) {
                      return { ...widget, x: widget.x + dx, y: widget.y + dy };
                    }
                    return widget;
                  }));
                } else {
                  setWidgets(prevWidgets => prevWidgets.map(widget => {
                    if (widget.i === w.i) {
                      return { ...widget, x: d.x, y: d.y };
                    }
                    if (widget.props?.attachedTo === w.i) {
                      return { ...widget, x: widget.x + dx, y: widget.y + dy };
                    }
                    return widget;
                  }));
                }
              }}
              onDragStop={(_e, d) => {
                logUserAction('DRAG_WIDGET', { id: w.i, finalX: d.x, finalY: d.y });
                setWidgets(prev => {
                  let next = prev;
                  const isMulti = isSelected && selectedWidgetIds.length > 1;

                  if (!isMulti) {
                    next = prev.map(widget => {
                      if (widget.i === w.i) return { ...widget, x: d.x, y: d.y };
                      return widget;
                    });
                  }

                  // Auto-attach logic for all dragged widgets
                  const draggedIds = isMulti ? selectedWidgetIds : [w.i];

                  draggedIds.forEach(id => {
                    const draggedW = next.find(x => x.i === id);
                    if (draggedW && draggedW.type !== 'group') {
                      const centerX = draggedW.x + (draggedW.w / 2);
                      const centerY = draggedW.y + (draggedW.h / 2);
                      const intersectingGroup = next.find(g =>
                        (g.type === 'group' || g.type === 'timeline') &&
                        centerX >= g.x && centerX <= g.x + g.w &&
                        centerY >= g.y && centerY <= g.y + g.h
                      );

                      if (intersectingGroup) {
                        if (draggedW.props?.attachedTo !== intersectingGroup.i) {
                          next = next.map(x => x.i === id ? { ...x, props: { ...x.props, attachedTo: intersectingGroup.i, layer: intersectingGroup.props.currentLayer || 1 } } : x);
                        }
                      } else if (draggedW.props?.attachedTo) {
                        const wasAttachedToGroup = next.find(g => (g.type === 'group' || g.type === 'timeline') && g.i === draggedW.props.attachedTo);
                        if (wasAttachedToGroup) {
                          next = next.map(x => x.i === id ? { ...x, props: { ...x.props, attachedTo: '' } } : x);
                        }
                      }
                    }
                  });

                  saveLayout(next);
                  return next;
                });
              }}
              onResizeStart={(_e, _direction, _ref) => {
                handleResizeStart(w.i);
              }}
              onResize={(_e, direction, ref, delta, position) => {
                handleResize(w.i, direction, ref, delta, position);
              }}
              onResizeStop={(_e, direction, ref, delta, position) => {
                handleResizeStop(w.i, direction, ref, delta, position);
              }}
              minWidth={20}
              minHeight={20}
              /* bounds removed — infinite canvas */
              disableDragging={false}
              enableResizing={true}
              dragGrid={isShiftDown ? [1, 1] : [20, 20]}
              resizeGrid={isShiftDown ? [1, 1] : [20, 20]}
              style={{ zIndex: (w.type === 'group' || w.type === 'timeline') ? (w.props.zIndex ?? 0) : (w.props.zIndex || 10) }}
              onMouseDown={(e) => {
                e.stopPropagation();
                if (isShiftDown) {
                  if (isSelected) {
                    setSelectedWidgetIds(prev => prev.filter(id => id !== w.i));
                  } else {
                    setSelectedWidgetIds(prev => [...prev, w.i]);
                  }
                } else {
                  if (!isSelected) {
                    setSelectedWidgetIds([w.i]);
                  }
                }
              }}
              className={isSelected ? 'selected-widget' : ''}
            >
              <div style={{ width: '100%', height: '100%', position: 'relative' }}>
                {renderWidget(w)}
                <div style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', cursor: 'grab', zIndex: 99 }} />
                {isSelected && (
                  <div style={{ position: 'absolute', top: -24, right: 0, display: 'flex', gap: '2px', zIndex: 100 }}>
                    {w.type === 'group' && (
                      <button
                        title={
                          (w.props.visibilityMode || 'open') === 'open'
                            ? 'Aberto: Box e botões visíveis no Done (Clique para alternar: Meio-fechado)'
                            : w.props.visibilityMode === 'half'
                            ? 'Meio-fechado: Fundo invisível, apenas botões no Done (Clique para alternar: Fechado)'
                            : 'Fechado: Box e botões ocultos no Done (Clique para alternar: Aberto)'
                        }
                        onClick={(e) => {
                          e.stopPropagation();
                          const cur = w.props.visibilityMode || 'open';
                          const next = cur === 'open' ? 'half' : cur === 'half' ? 'closed' : 'open';
                          updateWidget(w.i, { props: { ...w.props, visibilityMode: next } });
                        }}
                        style={{
                          background: w.props.visibilityMode === 'closed' ? '#d32f2f' : w.props.visibilityMode === 'half' ? '#ff9800' : '#222',
                          border: '1px solid rgba(255,255,255,0.2)',
                          color: '#fff',
                          width: '20px',
                          height: '20px',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          padding: 0
                        }}
                      >
                        {(w.props.visibilityMode || 'open') === 'open' && <Eye size={12} />}
                        {w.props.visibilityMode === 'half' && <HalfEyeIcon size={12} color="#fff" />}
                        {w.props.visibilityMode === 'closed' && <EyeOff size={12} />}
                      </button>
                    )}
                    <button title="Pop-out to New Window" onClick={() => window.open(`${window.location.origin}${window.location.pathname}?popout=${w.i}`, '_blank', 'width=800,height=600')} style={{ background: '#673ab7', border: 'none', color: '#fff', width: '20px', height: '20px', cursor: 'pointer', fontSize: '10px' }}>⇗</button>
                    <button title="Bring to Front" onClick={() => bringToFront(w.i)} style={{ background: '#444', border: 'none', color: '#fff', width: '20px', height: '20px', cursor: 'pointer', fontSize: '9px' }}>▲</button>
                    <button title="Send to Back" onClick={() => sendToBack(w.i)} style={{ background: '#444', border: 'none', color: '#fff', width: '20px', height: '20px', cursor: 'pointer', fontSize: '9px' }}>▼</button>
                    <button onClick={() => openWidgetSettings(w)} style={{ background: '#2196f3', border: 'none', color: '#fff', width: '20px', height: '20px', cursor: 'pointer' }}>E</button>
                    <button onClick={() => removeWidget(w.i)} style={{ background: '#f44336', border: 'none', color: '#fff', width: '20px', height: '20px', cursor: 'pointer' }}>X</button>
                  </div>
                )}

                {/* Connection Nodes (Xarrows targets) */}
                {editMode && showNodes && w.type !== 'group' && w.type !== 'timeline' && (
                  <>
                    <div
                      id={`node-left-${w.i}`}
                      className="node-target"
                      style={{ position: 'absolute', top: '50%', left: -8, width: 16, height: 16, borderRadius: '50%', background: '#ff9800', transform: 'translateY(-50%)', zIndex: 101, cursor: 'crosshair', pointerEvents: 'auto', border: '2px solid #222', boxShadow: hoveredNode === w.i ? '0 0 10px #ff9800' : 'none' }}
                      onMouseEnter={() => setHoveredNode(w.i)}
                      onMouseLeave={() => setHoveredNode(null)}
                      onMouseDown={(e) => {
                        e.stopPropagation();
                        if (w.props.prevWidgetId) {
                          // Sever connection: batch both updates
                          const sourceId = w.props.prevWidgetId;
                          const updated = widgets.map(x => {
                            if (x.i === w.i) return { ...x, props: { ...x.props, prevWidgetId: null } };
                            if (x.i === sourceId) return { ...x, props: { ...x.props, nextWidgetId: null } };
                            return x;
                          });
                          saveLayout(updated);
                        } else {
                          setDrawingArrowFrom(w.i);
                        }
                      }}
                    />
                    <div
                      id={`node-right-${w.i}`}
                      className="node-target"
                      style={{ position: 'absolute', top: '50%', right: -8, width: 16, height: 16, borderRadius: '50%', background: '#2196f3', transform: 'translateY(-50%)', zIndex: 101, cursor: 'crosshair', pointerEvents: 'auto', border: '2px solid #222', boxShadow: hoveredNode === w.i ? '0 0 10px #2196f3' : 'none' }}
                      onMouseEnter={() => setHoveredNode(w.i)}
                      onMouseLeave={() => setHoveredNode(null)}
                      onMouseDown={(e) => {
                        e.stopPropagation();
                        setDrawingArrowFrom(w.i);
                      }}
                    />
                  </>
                )}
              </div>
            </Rnd>
          );
        })}

        {/* RUN MODE: Same layout as edit, but with CSS scale for responsiveness */}
        {!editMode && (() => {
          const visibleWidgets = widgets.filter(w => {
            if (w.type === 'group' && w.props.visibilityMode === 'closed') return false;
            if (w.props.attachedTo) {
              const parentGroup = widgets.find(g => g.i === w.props.attachedTo && g.type === 'group');
              if (parentGroup) {
                if (parentGroup.props.visibilityMode === 'closed') return false;
                if ((w.props.layer || 1) !== (parentGroup.props.currentLayer || 1)) return false;
              }
            }
            return true;
          });

          // Calculate max extent of visible widgets
          const maxX = visibleWidgets.length > 0
            ? Math.max(...visibleWidgets.map(w => w.x + w.w)) + 20 // +20 for padding
            : windowWidth;

          // Calculate scale factor (min 0.5, max 1.0)
          const scaleFactor = Math.min(1, Math.max(0.5, (windowWidth - 30) / maxX));

          return (
            <div
              style={{
                position: 'relative',
                width: maxX,
                minHeight: 'calc(100vh - 40px)',
                transformOrigin: 'top left',
                transform: `scale(${scaleFactor})`,
                marginBottom: scaleFactor < 1 ? `-${(1 - scaleFactor) * 100}%` : 0
              }}
            >
              {visibleWidgets.map(w => (
                <div
                  key={w.i}
                  id={w.i}
                  style={{
                    position: 'absolute',
                    left: w.x,
                    top: w.y,
                    width: w.w,
                    height: w.h,
                    zIndex: w.props.zIndex || 1,
                    pointerEvents: (w.type === 'group' || w.type === 'timeline') ? 'none' : 'auto'
                  }}
                  title={w.props.tooltip || ''}
                >
                  {renderWidget(w)}
                </div>
              ))}
            </div>
          );
        })()}

      </div>

      {/* Dummy element for drawing arrow to mouse */}
      {drawingArrowFrom && (
        <div id="arrow-mouse-target" style={{ position: 'absolute', left: arrowMousePos.x, top: arrowMousePos.y, width: 1, height: 1, pointerEvents: 'none', zIndex: -1 }}></div>
      )}

      {/* Draw established connections */}
      {showNodes && widgets.map(w => {
        if (w.props.nextWidgetId) {
          return (
            <Xarrow
              key={`arrow-${w.i}-${w.props.nextWidgetId}`}
              start={`node-right-${w.i}`}
              end={`node-left-${w.props.nextWidgetId}`}
              color="#3b82f6"
              strokeWidth={2}
              path="smooth"
              headSize={4}
              showHead={true}
              passProps={{ 
                  style: { cursor: 'pointer', pointerEvents: 'auto' },
                  onClick: () => setEditingTransitionFor({ sourceId: w.i, targetId: w.props.nextWidgetId })
              }}
            />
          );
        }
        return null;
      })}

      {/* Draw active arrow when connecting */}
      {drawingArrowFrom && (
        <Xarrow
          start={`node-right-${drawingArrowFrom}`}
          end="arrow-mouse-target"
          color="#2196f3"
          strokeWidth={3}
          dashness={{ strokeLen: 10, nonStrokeLen: 5, animation: -2 }}
          path="smooth"
          headSize={5}
          showHead={true}
          passProps={{ style: { pointerEvents: 'none' } }}
          divContainerStyle={{ pointerEvents: 'none' }}
          SVGcanvasStyle={{ pointerEvents: 'none' }}
        />
      )}

      {/* Transition Editing Popover */}
      {editingTransitionFor && (
        <div className="modal-overlay" onClick={() => setEditingTransitionFor(null)}>
          <div className="modal-content" onClick={e => e.stopPropagation()} style={{ width: '300px' }}>
            <h3 className="modal-title">Configure Transition</h3>
            {(() => {
              const sourceWidget = widgets.find(w => w.i === editingTransitionFor.sourceId);
              if (!sourceWidget) return null;

              return (
                <>
                  <div className="field-group">
                    <label>Transition Type</label>
                    <select
                      className="input-lg"
                      value={sourceWidget.props.transitionType || 'Cut'}
                      onChange={e => setWidgetDate(sourceWidget.i, 'transitionType', e.target.value)}
                    >
                      <option value="Cut">Cut</option>
                      <option value="Fade">Fade</option>
                      <option value="Zoom">Zoom</option>
                      <option value="Wipe">Wipe</option>
                      <option value="Slide">Slide</option>
                      <option value="Fly">Fly</option>
                      <option value="CrossZoom">CrossZoom</option>
                      <option value="FlyRotate">FlyRotate</option>
                      <option value="Cube">Cube</option>
                      <option value="CubeZoom">CubeZoom</option>
                      <option value="VerticalWipe">VerticalWipe</option>
                      <option value="VerticalSlide">VerticalSlide</option>
                      <option value="Merge">Merge</option>
                      <option value="WipeReverse">WipeReverse</option>
                      <option value="SlideReverse">SlideReverse</option>
                    </select>
                  </div>
                  <div className="field-group">
                    <label>Duration (ms)</label>
                    <input
                      type="number"
                      className="input-lg"
                      value={sourceWidget.props.transitionTime || 0}
                      onChange={e => setWidgetDate(sourceWidget.i, 'transitionTime', parseInt(e.target.value) || 0)}
                      placeholder="0 for default"
                    />
                  </div>

                  <div style={{ marginTop: '20px', display: 'flex', gap: '10px' }}>
                    <button className="tool-btn" onClick={() => setEditingTransitionFor(null)} style={{ flex: 1, justifyContent: 'center' }}>Done</button>
                    <button className="tool-btn red" onClick={() => {
                      if (confirm('Delete transition link?')) {
                        const updated = widgets.map(x => {
                          if (x.i === editingTransitionFor.sourceId) return { ...x, props: { ...x.props, nextWidgetId: null } };
                          if (x.i === editingTransitionFor.targetId) return { ...x, props: { ...x.props, prevWidgetId: null } };
                          return x;
                        });
                        saveLayout(updated);
                        setEditingTransitionFor(null);
                      }
                    }}>Delete Link</button>
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      )}

      {/* Selection Box */}
      {selectionBox && (
        <div style={{
          position: 'absolute',
          left: selectionBox.x,
          top: selectionBox.y,
          width: selectionBox.w,
          height: selectionBox.h,
          border: '1px solid #2196f3',
          background: 'rgba(33, 150, 243, 0.2)',
          pointerEvents: 'none',
          zIndex: 9999
        }} />
      )}

      {/* Transition Editing Popover */}
      {editingTransitionFor && (
        <div className="modal-overlay" onClick={() => setEditingTransitionFor(null)}>
          <div className="modal-content" onClick={e => e.stopPropagation()} style={{ width: '300px' }}>
            <h3 className="modal-title">Configure Transition</h3>
            {(() => {
              const sourceWidget = widgets.find(w => w.i === editingTransitionFor.sourceId);
              if (!sourceWidget) return null;

              return (
                <>
                  <div className="field-group">
                    <label>Transition Type</label>
                    <select
                      className="input-lg"
                      value={sourceWidget.props.transitionType || 'Cut'}
                      onChange={e => setWidgetDate(sourceWidget.i, 'transitionType', e.target.value)}
                    >
                      <option value="Cut">Cut</option>
                      <option value="Fade">Fade</option>
                      <option value="Zoom">Zoom</option>
                      <option value="Wipe">Wipe</option>
                      <option value="Slide">Slide</option>
                      <option value="Fly">Fly</option>
                      <option value="CrossZoom">CrossZoom</option>
                      <option value="FlyRotate">FlyRotate</option>
                      <option value="Cube">Cube</option>
                      <option value="CubeZoom">CubeZoom</option>
                      <option value="VerticalWipe">VerticalWipe</option>
                      <option value="VerticalSlide">VerticalSlide</option>
                      <option value="Merge">Merge</option>
                      <option value="WipeReverse">WipeReverse</option>
                      <option value="SlideReverse">SlideReverse</option>
                    </select>
                  </div>
                  <div className="field-group">
                    <label>Duration (ms)</label>
                    <input
                      type="number"
                      className="input-lg"
                      value={sourceWidget.props.transitionTime || 0}
                      onChange={e => setWidgetDate(sourceWidget.i, 'transitionTime', parseInt(e.target.value) || 0)}
                      placeholder="0 for default"
                    />
                  </div>

                  <div style={{ marginTop: '20px', display: 'flex', gap: '10px' }}>
                    <button className="tool-btn" onClick={() => setEditingTransitionFor(null)} style={{ flex: 1, justifyContent: 'center' }}>Done</button>
                    <button className="tool-btn red" onClick={() => {
                      if (confirm('Delete transition link?')) {
                        const updated = widgets.map(x => {
                          if (x.i === editingTransitionFor.sourceId) return { ...x, props: { ...x.props, nextWidgetId: null } };
                          if (x.i === editingTransitionFor.targetId) return { ...x, props: { ...x.props, prevWidgetId: null } };
                          return x;
                        });
                        saveLayout(updated);
                        setEditingTransitionFor(null);
                      }
                    }}>Delete Link</button>
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      )}

      {/* Settings Modal */}
      {
        showBuilder && (
          <div className="modal-overlay">
            <div className="modal-content" style={{ width: '450px', maxWidth: '95vw' }}>
              <h3 className="modal-title">Widget Settings</h3>

              <div style={{ maxHeight: '75vh', overflowY: 'auto', paddingRight: '6px' }}>

                {/* --- APPEARANCE --- */}
                <div className="section-title">Appearance</div>

                {/* Preview Specific Settings */}
                {selectedWidgetIds.length === 1 && widgets.find(w => w.i === selectedWidgetIds[0])?.type === 'preview' && (
                  <div style={{ background: 'var(--bg-surface)', padding: '6px 8px', marginBottom: '8px', border: '1px solid rgba(255,255,255,0.06)' }}>
                    <div className="field-group">
                      <label>vMix Input to Preview</label>
                      <select
                        className="input-lg"
                        value={builderProps.inputKey || ''}
                        onChange={e => setBuilderProps({ ...builderProps, inputKey: e.target.value })}
                      >
                        <option value="">Select Input</option>
                        {inputs.map(inp => (
                          <option key={inp.key} value={inp.key}>{inp.number}. {inp.shortTitle || inp.title}</option>
                        ))}
                      </select>
                    </div>
                    <div className="field-group">
                      <label>Refresh Rate: {builderProps.refreshRate || 1000}ms</label>
                      <input
                        type="range"
                        min="500"
                        max="5000"
                        step="500"
                        style={{ width: '100%' }}
                        value={builderProps.refreshRate || 1000}
                        onChange={e => setBuilderProps({ ...builderProps, refreshRate: parseInt(e.target.value) })}
                      />
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '9px', color: 'var(--text-muted)' }}>
                        <span>Fast (0.5s)</span>
                        <span>Slow (5s)</span>
                      </div>
                    </div>
                  </div>
                )}

                {selectedWidgetIds.length === 1 && widgets.find(w => w.i === selectedWidgetIds[0])?.type === 'label' ? (
                  <>
                    <div className="field-group">
                      <label>Text Content</label>
                      <textarea
                        className="input-lg"
                        value={builderProps.text || ''}
                        onChange={e => setBuilderProps({ ...builderProps, text: e.target.value })}
                        placeholder="Your text here..."
                        rows={3}
                        style={{ fontFamily: 'inherit' }}
                      />
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px', marginBottom: '8px' }}>
                      <div>
                        <label style={{ fontSize: '10px', color: 'var(--text-muted)', display: 'block', marginBottom: '2px' }}>Font Size</label>
                        <input type="number" className="input-lg" value={builderProps.fontSize || 16} onChange={e => setBuilderProps({ ...builderProps, fontSize: parseInt(e.target.value) })} />
                      </div>
                      <div>
                        <label style={{ fontSize: '10px', color: 'var(--text-muted)', display: 'block', marginBottom: '2px' }}>Alignment</label>
                        <select className="input-lg" value={builderProps.textAlign || 'center'} onChange={e => setBuilderProps({ ...builderProps, textAlign: e.target.value })}>
                          <option value="left">Left</option>
                          <option value="center">Center</option>
                          <option value="right">Right</option>
                        </select>
                      </div>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px', marginBottom: '8px' }}>
                      <div>
                        <label style={{ fontSize: '10px', color: 'var(--text-muted)', display: 'block', marginBottom: '2px' }}>Weight</label>
                        <select className="input-lg" value={builderProps.fontWeight || 'normal'} onChange={e => setBuilderProps({ ...builderProps, fontWeight: e.target.value })}>
                          <option value="normal">Normal</option>
                          <option value="bold">Bold</option>
                        </select>
                      </div>
                      <div>
                        <label style={{ fontSize: '10px', color: 'var(--text-muted)', display: 'block', marginBottom: '2px' }}>Style</label>
                        <select className="input-lg" value={builderProps.fontStyle || 'normal'} onChange={e => setBuilderProps({ ...builderProps, fontStyle: e.target.value })}>
                          <option value="normal">Normal</option>
                          <option value="italic">Italic</option>
                        </select>
                      </div>
                    </div>
                    <div className="field-group">
                      <label>Font Family</label>
                      <select className="input-lg" value={builderProps.fontFamily || 'inherit'} onChange={e => setBuilderProps({ ...builderProps, fontFamily: e.target.value })}>
                        <option value="inherit">Default (Inter)</option>
                        <option value="Arial, sans-serif">Arial</option>
                        <option value="'Courier New', Courier, monospace">Courier New</option>
                        <option value="'Times New Roman', Times, serif">Times New Roman</option>
                        <option value="'Trebuchet MS', sans-serif">Trebuchet MS</option>
                        <option value="'Comic Sans MS', cursive">Comic Sans MS</option>
                      </select>
                    </div>
                  </>
                ) : (
                  <div className="field-group">
                    <label>Label</label>
                    <input className="input-lg" value={builderProps.label || ''} onChange={e => setBuilderProps({ ...builderProps, label: e.target.value })} placeholder="Button Label" />
                  </div>
                )}

                {/* --- GROUPING AND LAYERS --- */}
                {(() => {
                  const selW = widgets.find(w => selectedWidgetIds.length === 1 && w.i === selectedWidgetIds[0]);
                  if (!selW) return null;
                  if (selW.type === 'group') {
                    const curVis = builderProps.visibilityMode || 'open';
                    return (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '8px' }}>
                        <div className="field-group" style={{ background: 'var(--bg-surface)', padding: '6px 8px', border: '1px solid rgba(255,255,255,0.06)' }}>
                          <label>Modo de Exibição no Done (Operação)</label>
                          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '6px', marginTop: '4px' }}>
                            <button
                              type="button"
                              onClick={() => setBuilderProps({ ...builderProps, visibilityMode: 'open' })}
                              style={{
                                display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '3px',
                                padding: '6px 2px', fontSize: '10px', fontWeight: 'bold',
                                background: curVis === 'open' ? '#00e5ff22' : '#222',
                                color: curVis === 'open' ? '#00e5ff' : '#888',
                                border: `1px solid ${curVis === 'open' ? '#00e5ff' : '#444'}`,
                                borderRadius: '4px', cursor: 'pointer'
                              }}
                            >
                              <Eye size={14} />
                              <span>Aberto</span>
                              <span style={{ fontSize: '8px', opacity: 0.7, fontWeight: 'normal' }}>Box + Botões</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setBuilderProps({ ...builderProps, visibilityMode: 'half' })}
                              style={{
                                display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '3px',
                                padding: '6px 2px', fontSize: '10px', fontWeight: 'bold',
                                background: curVis === 'half' ? '#ff980022' : '#222',
                                color: curVis === 'half' ? '#ff9800' : '#888',
                                border: `1px solid ${curVis === 'half' ? '#ff9800' : '#444'}`,
                                borderRadius: '4px', cursor: 'pointer'
                              }}
                            >
                              <HalfEyeIcon size={14} color={curVis === 'half' ? '#ff9800' : '#888'} />
                              <span>Meio-fechado</span>
                              <span style={{ fontSize: '8px', opacity: 0.7, fontWeight: 'normal' }}>Sem fundo</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setBuilderProps({ ...builderProps, visibilityMode: 'closed' })}
                              style={{
                                display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '3px',
                                padding: '6px 2px', fontSize: '10px', fontWeight: 'bold',
                                background: curVis === 'closed' ? '#d32f2f22' : '#222',
                                color: curVis === 'closed' ? '#f44336' : '#888',
                                border: `1px solid ${curVis === 'closed' ? '#d32f2f' : '#444'}`,
                                borderRadius: '4px', cursor: 'pointer'
                              }}
                            >
                              <EyeOff size={14} />
                              <span>Fechado</span>
                              <span style={{ fontSize: '8px', opacity: 0.7, fontWeight: 'normal' }}>Oculto</span>
                            </button>
                          </div>
                        </div>
                        <div className="field-group" style={{ background: 'var(--bg-surface)', padding: '6px 8px', border: '1px solid rgba(255,255,255,0.06)' }}>
                          <label>Number of Layers (Pages)</label>
                          <input type="number" className="input-lg" value={builderProps.layers || 1} onChange={e => setBuilderProps({ ...builderProps, layers: parseInt(e.target.value) })} min={1} max={10} />
                        </div>
                      </div>
                    );
                  } else {
                    return (
                      <div style={{ background: 'var(--bg-surface)', padding: '6px 8px', border: '1px solid rgba(255,255,255,0.06)', marginBottom: '8px' }}>
                        <div className="field-group" style={{ marginBottom: builderProps.attachedTo ? '10px' : '0' }}>
                          <label style={{ color: '#00e5ff' }}>Attach to Area / Group</label>
                          <select className="input-lg" value={builderProps.attachedTo || ''} onChange={e => setBuilderProps({ ...builderProps, attachedTo: e.target.value })}>
                            <option value="">None</option>
                            {widgets.filter(w => w.type === 'button' || w.type === 'group' || w.type === 'timeline').map(b => (
                              <option key={b.i} value={b.i}>[{b.type.toUpperCase()}] {b.props.label || b.i}</option>
                            ))}
                          </select>
                        </div>
                        {builderProps.attachedTo && widgets.find(g => g.i === builderProps.attachedTo)?.type === 'group' && (
                          <div className="field-group" style={{ marginBottom: 0 }}>
                            <label style={{ color: '#ffeb3b' }}>Visible on Layer</label>
                            <select className="input-lg" value={builderProps.layer || 1} onChange={e => setBuilderProps({ ...builderProps, layer: parseInt(e.target.value) })}>
                              {Array.from({ length: widgets.find(g => g.i === builderProps.attachedTo)?.props.layers || 1 }).map((_, idx) => (
                                <option key={idx + 1} value={idx + 1}>Layer {idx + 1}</option>
                              ))}
                            </select>
                          </div>
                        )}
                      </div>
                    );
                  }
                })()}

                <div className="field-group">
                  <label>Background Color</label>
                  <div style={{ display: 'flex', gap: '6px' }}>
                    <input type="color" value={builderProps.background} onChange={e => setBuilderProps({ ...builderProps, background: e.target.value })} style={{ height: '28px', width: '60px', cursor: 'pointer', padding: 0, border: 'none', background: 'none' }} />
                    <div style={{ flex: 1, display: 'flex', alignItems: 'center', background: 'var(--bg-surface)', padding: '0 8px', color: 'var(--text-muted)', fontSize: '10px' }}>
                      {builderProps.background}
                    </div>
                  </div>
                </div>

                {!(selectedWidgetIds.length === 1 && widgets.find(w => w.i === selectedWidgetIds[0])?.type === 'label') && (
                  <>
                    {/* --- ACTION --- */}
                    <div className="section-title">Action</div>
                    <div className="field-group">
                      <label>Command Category</label>
                      <select
                        className="input-lg"
                        onChange={e => setBuilderProps({ ...builderProps, _category: e.target.value, command: '' })}
                        value={builderProps._category || VMIX_COMMANDS.find(c => c.name === builderProps.command)?.category || ''}
                      >
                        <option value="">Select Category</option>
                        {getCommandCategories().map(cat => (
                          <option key={cat} value={cat}>{cat}</option>
                        ))}
                      </select>
                    </div>

                    <div className="field-group">
                      <label>Command</label>
                      <select
                        className="input-lg"
                        value={builderProps.command}
                        onChange={e => setBuilderProps({ ...builderProps, command: e.target.value, params: {} })}
                      >
                        <option value="">Select Command</option>
                        {getCommandsByCategory(builderProps._category || VMIX_COMMANDS.find(c => c.name === builderProps.command)?.category || '').map(cmd => (
                          <option key={cmd.name} value={cmd.name}>{cmd.name}</option>
                        ))}
                      </select>
                    </div>

                    {/* Command Params */}
                    {(() => {
                      const isAtemCmd = builderProps.command?.startsWith('Atem') || builderProps.command === 'HybridCut';
                      const cmd = VMIX_COMMANDS.find(c => c.name === builderProps.command);
                      if (cmd && cmd.params.length) {
                        return (
                          <div style={{ background: 'var(--bg-surface)', padding: '6px 8px', border: '1px solid rgba(255,255,255,0.06)', marginBottom: '8px' }}>
                            {cmd.params.map(p => (
                              <div key={p.name} className="field-group" style={{ marginBottom: '6px' }}>
                                <label style={{ color: 'var(--text-muted)', fontSize: '10px' }}>
                                  {(isAtemCmd && p.name === 'Input') ? 'ATEM Camera / Input' : p.name}
                                </label>
                                {(isAtemCmd && p.name === 'Input') || p.name === 'AtemInput' ? (
                                  <select
                                    className="input-lg"
                                    style={{ fontSize: '11px', padding: '5px 8px' }}
                                    value={builderProps.params?.[p.name] !== undefined ? String(builderProps.params[p.name]) : ''}
                                    onChange={e => setBuilderProps({
                                      ...builderProps,
                                      params: { ...builderProps.params, [p.name]: e.target.value }
                                    })}
                                  >
                                    <option value="">Select ATEM Camera</option>
                                    {atemInputs.map(i => (
                                      <option key={i.id} value={String(i.id)}>Camera {i.id}: {i.name}</option>
                                    ))}
                                    <option value="0">0: Black</option>
                                    <option value="1000">1000: Color Bars</option>
                                    <option value="2001">2001: Color 1</option>
                                    <option value="2002">2002: Color 2</option>
                                    <option value="3010">3010: Media Player 1</option>
                                    <option value="3020">3020: Media Player 2</option>
                                  </select>
                                ) : p.name === 'Input' ? (
                                  <select
                                    className="input-lg"
                                    style={{ fontSize: '11px', padding: '5px 8px' }}
                                    value={builderProps.params?.[p.name] || ''}
                                    onChange={e => setBuilderProps({
                                      ...builderProps,
                                      params: { ...builderProps.params, [p.name]: e.target.value }
                                    })}
                                  >
                                    <option value="">Select vMix Input</option>
                                    {inputs.map(i => (
                                      <option key={i.key} value={i.key}>{i.number} - {i.shortTitle || i.title}</option>
                                    ))}
                                  </select>
                                ) : (
                                  <input
                                    className="input-lg"
                                    style={{ fontSize: '11px', padding: '5px 8px' }}
                                    type={p.type === 'number' ? 'number' : 'text'}
                                    value={builderProps.params?.[p.name] || ''}
                                    onChange={e => setBuilderProps({
                                      ...builderProps,
                                      params: { ...builderProps.params, [p.name]: e.target.value }
                                    })}
                                  />
                                )}
                              </div>
                            ))}
                          </div>
                        );
                      }
                      return null;
                    })()}

                    {/* --- OPTIONS --- */}
                    <div className="section-title">Behaviors</div>

                    <label className="toggle-row">
                      <span>Show Overlay Strip (1-4)</span>
                      <input
                        type="checkbox"
                        style={{ width: '14px', height: '14px' }}
                        checked={builderProps.showOverlays || false}
                        onChange={e => setBuilderProps({ ...builderProps, showOverlays: e.target.checked })}
                      />
                    </label>

                    <label className="toggle-row">
                      <span>Show Preview Row (PREV)</span>
                      <input
                        type="checkbox"
                        style={{ width: '14px', height: '14px' }}
                        checked={builderProps.showPreview || false}
                        onChange={e => setBuilderProps({ ...builderProps, showPreview: e.target.checked })}
                      />
                    </label>

                    <label className="toggle-row">
                      <span>Force Auto Play</span>
                      <input
                        type="checkbox"
                        style={{ width: '14px', height: '14px' }}
                        checked={builderProps.options?.forcePlay || false}
                        onChange={e => setBuilderProps({
                          ...builderProps,
                          options: { ...builderProps.options, forcePlay: e.target.checked }
                        })}
                      />
                    </label>

                    <label className="toggle-row">
                      <span>Force Restart</span>
                      <input
                        type="checkbox"
                        style={{ width: '14px', height: '14px' }}
                        checked={builderProps.options?.restart || false}
                        onChange={e => setBuilderProps({
                          ...builderProps,
                          options: { ...builderProps.options, restart: e.target.checked }
                        })}
                      />
                    </label>
                  </>
                )}

                {/* --- APPEARANCE --- */}
                <div className="section-title">Appearance</div>

                <div className="field-group">
                  <label>Shape</label>
                  <select
                    className="input-lg"
                    value={builderProps.shape || 'rounded'}
                    onChange={e => setBuilderProps({ ...builderProps, shape: e.target.value })}
                    style={{ fontSize: '11px', padding: '5px 8px', background: 'var(--bg-surface)', color: 'var(--text-primary)', border: '1px solid rgba(255,255,255,0.08)', width: '100%' }}
                  >
                    <option value="rectangle">Rectangle (Sharp)</option>
                    <option value="rounded">Rounded</option>
                    <option value="circle">Circle / Pill</option>
                  </select>
                </div>

                <div className="field-group">
                  <label>Background Image</label>
                  <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={e => {
                        const file = e.target.files?.[0];
                        if (file) {
                          const reader = new FileReader();
                          reader.onload = (ev) => {
                            setBuilderProps({ ...builderProps, backgroundImage: ev.target?.result });
                          };
                          reader.readAsDataURL(file);
                        }
                      }}
                      style={{ flex: 1, fontSize: '10px', color: 'var(--text-muted)' }}
                    />
                    {builderProps.backgroundImage && (
                      <button
                        onClick={() => setBuilderProps({ ...builderProps, backgroundImage: '', imageOverlayColor: '', imageOverlayOpacity: 0, imageGrayscale: false })}
                        style={{ background: 'var(--accent-danger)', color: '#fff', border: 'none', padding: '2px 6px', cursor: 'pointer', fontSize: '10px' }}
                      >
                        Clear
                      </button>
                    )}
                  </div>
                  <button
                    onClick={() => {
                      // Get the actual selected widget dimensions
                      const selectedWidget = widgets.find(w => w.i === selectedWidgetIds[0]);
                      const ww = selectedWidget?.w || 100;
                      const wh = selectedWidget?.h || 60;

                      // Initialize editor with current props and actual dimensions
                      setImageEditorData({
                        image: builderProps.backgroundImage || '',
                        offsetX: parseInt(builderProps.imagePosition?.split(' ')[0]) || 50,
                        offsetY: parseInt(builderProps.imagePosition?.split(' ')[1]) || 50,
                        scale: parseInt(builderProps.imageSize) || 100,
                        grayscale: builderProps.imageGrayscale || false,
                        overlayColor: builderProps.imageOverlayColor || '#000000',
                        overlayOpacity: builderProps.imageOverlayOpacity ?? 0,
                        blur: builderProps.imageBlur || 0,
                        brightness: builderProps.imageBrightness || 100,
                        contrast: builderProps.imageContrast || 100,
                        widgetW: ww,
                        widgetH: wh,
                        shape: builderProps.shape || 'rounded',
                        // New v2 properties
                        borderWidth: builderProps.borderWidth || 0,
                        borderColor: builderProps.borderColor || '#ffffff',
                        borderStyle: builderProps.borderStyle || 'solid',
                        glowColor: builderProps.glowColor || '#00ffff',
                        glowSize: builderProps.glowSize || 0,
                        shadowX: builderProps.shadowX || 0,
                        shadowY: builderProps.shadowY || 4,
                        shadowBlur: builderProps.shadowBlur || 8,
                        shadowColor: builderProps.shadowColor || 'rgba(0,0,0,0.5)',
                        rotation: builderProps.rotation || 0,
                        flipH: builderProps.flipH || false,
                        flipV: builderProps.flipV || false,
                        saturation: builderProps.saturation ?? 100,
                        hueRotate: builderProps.hueRotate || 0,
                        iconOverlay: builderProps.iconOverlay || '',
                        iconPosition: builderProps.iconPosition || 'top-right',
                        iconSize: builderProps.iconSize || 24,
                        textOverlay: builderProps.textOverlay || '',
                        textOverlayColor: builderProps.textOverlayColor || '#ffffff',
                        textOverlaySize: builderProps.textOverlaySize || 12,
                        textPosition: builderProps.textPosition || 'bottom-center',
                        opacity: builderProps.opacity ?? 100
                      });
                      setShowImageEditor(true);
                    }}
                    style={{ marginTop: '6px', width: '100%', background: 'var(--accent-primary)', color: '#fff', border: 'none', padding: '5px', cursor: 'pointer', fontSize: '10px', fontWeight: 700, textTransform: 'uppercase' as const, letterSpacing: '0.5px' }}
                  >
                    🖼️ Open Advanced Image Editor
                  </button>
                  {builderProps.backgroundImage && (
                    <div style={{ marginTop: '6px', padding: '6px', background: 'var(--bg-surface)', border: '1px solid rgba(255,255,255,0.06)' }}>
                      <div style={{ position: 'relative', width: '100%', height: '60px', overflow: 'hidden', marginBottom: '6px' }}>
                        <img
                          src={builderProps.backgroundImage}
                          alt="Preview"
                          style={{
                            width: '100%',
                            height: '100%',
                            objectFit: builderProps.imageSize || 'cover',
                            objectPosition: builderProps.imagePosition || 'center',
                            filter: builderProps.imageGrayscale ? 'grayscale(100%)' : 'none'
                          }}
                        />
                        {builderProps.imageOverlayColor && (
                          <div style={{
                            position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
                            background: builderProps.imageOverlayColor,
                            opacity: (builderProps.imageOverlayOpacity ?? 50) / 100
                          }} />
                        )}
                      </div>

                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
                        <div>
                          <label style={{ fontSize: '9px', color: 'var(--text-muted)' }}>Size</label>
                          <select
                            value={builderProps.imageSize || 'cover'}
                            onChange={e => setBuilderProps({ ...builderProps, imageSize: e.target.value })}
                            style={{ width: '100%', padding: '3px', background: 'var(--bg-app)', color: 'var(--text-primary)', border: '1px solid rgba(255,255,255,0.08)', fontSize: '10px' }}
                          >
                            <option value="cover">Cover (Fill)</option>
                            <option value="contain">Contain (Fit)</option>
                            <option value="100% 100%">Stretch</option>
                            <option value="50%">50%</option>
                            <option value="75%">75%</option>
                            <option value="150%">150%</option>
                          </select>
                        </div>
                        <div>
                          <label style={{ fontSize: '9px', color: 'var(--text-muted)' }}>Position</label>
                          <select
                            value={builderProps.imagePosition || 'center'}
                            onChange={e => setBuilderProps({ ...builderProps, imagePosition: e.target.value })}
                            style={{ width: '100%', padding: '3px', background: 'var(--bg-app)', color: 'var(--text-primary)', border: '1px solid rgba(255,255,255,0.08)', fontSize: '10px' }}
                          >
                            <option value="center">Center</option>
                            <option value="top">Top</option>
                            <option value="bottom">Bottom</option>
                            <option value="left">Left</option>
                            <option value="right">Right</option>
                            <option value="top left">Top Left</option>
                            <option value="top right">Top Right</option>
                            <option value="bottom left">Bottom Left</option>
                            <option value="bottom right">Bottom Right</option>
                          </select>
                        </div>
                      </div>

                      <div style={{ marginTop: '6px' }}>
                        <label style={{ fontSize: '9px', color: 'var(--text-muted)' }}>Color Overlay</label>
                        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                          <input
                            type="color"
                            value={builderProps.imageOverlayColor || '#000000'}
                            onChange={e => setBuilderProps({ ...builderProps, imageOverlayColor: e.target.value })}
                            style={{ width: '28px', height: '20px', border: 'none', cursor: 'pointer' }}
                          />
                          <input
                            type="range"
                            min="0"
                            max="100"
                            value={builderProps.imageOverlayOpacity ?? 0}
                            onChange={e => setBuilderProps({ ...builderProps, imageOverlayOpacity: parseInt(e.target.value) })}
                            style={{ flex: 1 }}
                          />
                          <span style={{ fontSize: '10px', color: 'var(--text-muted)', width: '30px' }}>{builderProps.imageOverlayOpacity ?? 0}%</span>
                        </div>
                      </div>

                      <label style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '6px', fontSize: '10px', color: 'var(--text-secondary)' }}>
                        <input
                          type="checkbox"
                          checked={builderProps.imageGrayscale || false}
                          onChange={e => setBuilderProps({ ...builderProps, imageGrayscale: e.target.checked })}
                          style={{ width: '12px', height: '12px' }}
                        />
                        Black & White
                      </label>
                    </div>
                  )}
                </div>

                {/* --- STYLE PRESETS --- */}
                <div className="section-title">Style Presets</div>
                <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                  {[
                    { name: 'Red Alert', bg: '#d32f2f', color: '#fff', shape: 'rounded' },
                    { name: 'Green Go', bg: '#388e3c', color: '#fff', shape: 'rounded' },
                    { name: 'Blue Pro', bg: '#1976d2', color: '#fff', shape: 'rounded' },
                    { name: 'Dark', bg: '#212121', color: '#fff', shape: 'rectangle' },
                    { name: 'Orange', bg: '#f57c00', color: '#fff', shape: 'rounded' },
                    { name: 'Purple', bg: '#7b1fa2', color: '#fff', shape: 'rounded' },
                    { name: 'Teal', bg: '#00897b', color: '#fff', shape: 'rounded' },
                    { name: 'Pill', bg: '#333', color: '#fff', shape: 'circle' },
                  ].map(preset => (
                    <button
                      key={preset.name}
                      onClick={() => setBuilderProps({
                        ...builderProps,
                        background: preset.bg,
                        color: preset.color,
                        shape: preset.shape
                      })}
                      style={{
                        background: preset.bg,
                        color: preset.color,
                        border: 'none',
                        padding: '3px 8px',
                        cursor: 'pointer',
                        fontSize: '9px',
                        fontWeight: 700
                      }}
                    >
                      {preset.name}
                    </button>
                  ))}
                </div>

              </div>

              <div className="modal-actions">
                <button onClick={() => setShowBuilder(false)} className="btn-lg btn-secondary">Close</button>
                <button onClick={saveWidgetSettings} className="btn-lg btn-primary">Save Changes</button>
              </div>
            </div>
          </div>
        )
      }
      {/* === IMAGE EDITOR POPUP === */}
      {
        showImageEditor && (
          <div className="modal-overlay" onClick={() => setShowImageEditor(false)}>
            <div className="modal-content" style={{ width: '900px', maxWidth: '95vw', maxHeight: '90vh', overflow: 'auto' }} onClick={e => e.stopPropagation()}>
              <h3 className="modal-title">🖼️ Image Editor</h3>

              {/* Preview on top, centered */}
              <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '16px' }}>
                {/* Preview Area - Shows actual button shape */}
                <div
                  style={{
                    position: 'relative',
                    // Scale to fit preview area (max 300px wide) while keeping aspect ratio
                    width: Math.min(300, imageEditorData.widgetW * 2) + 'px',
                    height: Math.min(300, imageEditorData.widgetW * 2) * (imageEditorData.widgetH / imageEditorData.widgetW) + 'px',
                    margin: '0 auto',
                    background: '#1a1a1a',
                    borderRadius: imageEditorData.shape === 'circle' ? '50%' : (imageEditorData.shape === 'rectangle' ? '4px' : '12px'),
                    overflow: 'hidden',
                    cursor: 'move',
                    // Dynamic border from editor or default preview border
                    border: imageEditorData.borderWidth > 0
                      ? `${imageEditorData.borderWidth}px ${imageEditorData.borderStyle} ${imageEditorData.borderColor}`
                      : '3px solid #555',
                    // Dynamic shadow/glow from editor
                    boxShadow: [
                      imageEditorData.glowSize > 0 ? `0 0 ${imageEditorData.glowSize}px ${imageEditorData.glowColor}` : '',
                      (imageEditorData.shadowX || imageEditorData.shadowY || imageEditorData.shadowBlur)
                        ? `${imageEditorData.shadowX}px ${imageEditorData.shadowY}px ${imageEditorData.shadowBlur}px ${imageEditorData.shadowColor}`
                        : '',
                      '0 4px 12px rgba(0,0,0,0.5)' // base shadow for visibility
                    ].filter(Boolean).join(', ')
                  }}
                  onMouseDown={(e) => {
                    const startX = e.clientX;
                    const startY = e.clientY;
                    const startOffsetX = imageEditorData.offsetX;
                    const startOffsetY = imageEditorData.offsetY;

                    const handleMove = (moveE: MouseEvent) => {
                      const dx = (moveE.clientX - startX) * 0.5;
                      const dy = (moveE.clientY - startY) * 0.5;
                      setImageEditorData(prev => ({
                        ...prev,
                        offsetX: Math.max(0, Math.min(100, startOffsetX + dx)),
                        offsetY: Math.max(0, Math.min(100, startOffsetY + dy))
                      }));
                    };

                    const handleUp = () => {
                      document.removeEventListener('mousemove', handleMove);
                      document.removeEventListener('mouseup', handleUp);
                    };

                    document.addEventListener('mousemove', handleMove);
                    document.addEventListener('mouseup', handleUp);
                  }}
                >
                  {imageEditorData.image && (
                    <>
                      <img
                        src={imageEditorData.image}
                        alt="Edit Preview"
                        draggable={false}
                        style={{
                          position: 'absolute',
                          width: `${imageEditorData.scale}%`,
                          height: `${imageEditorData.scale}%`,
                          objectFit: 'cover',
                          left: `${imageEditorData.offsetX}%`,
                          top: `${imageEditorData.offsetY}%`,
                          transform: `translate(-50%, -50%) rotate(${imageEditorData.rotation}deg) scaleX(${imageEditorData.flipH ? -1 : 1}) scaleY(${imageEditorData.flipV ? -1 : 1})`,
                          filter: [
                            imageEditorData.grayscale ? 'grayscale(100%)' : '',
                            imageEditorData.blur ? `blur(${imageEditorData.blur}px)` : '',
                            imageEditorData.brightness !== 100 ? `brightness(${imageEditorData.brightness}%)` : '',
                            imageEditorData.contrast !== 100 ? `contrast(${imageEditorData.contrast}%)` : '',
                            imageEditorData.saturation !== 100 ? `saturate(${imageEditorData.saturation}%)` : '',
                            imageEditorData.hueRotate ? `hue-rotate(${imageEditorData.hueRotate}deg)` : ''
                          ].filter(Boolean).join(' ') || 'none',
                          opacity: imageEditorData.opacity / 100,
                          border: imageEditorData.borderWidth > 0 ? `${imageEditorData.borderWidth}px ${imageEditorData.borderStyle} ${imageEditorData.borderColor}` : 'none',
                          boxShadow: [
                            imageEditorData.glowSize > 0 ? `0 0 ${imageEditorData.glowSize}px ${imageEditorData.glowColor}` : '',
                            (imageEditorData.shadowX || imageEditorData.shadowY || imageEditorData.shadowBlur) ? `${imageEditorData.shadowX}px ${imageEditorData.shadowY}px ${imageEditorData.shadowBlur}px ${imageEditorData.shadowColor}` : ''
                          ].filter(Boolean).join(', ') || 'none'
                        }}
                      />
                      {imageEditorData.overlayOpacity > 0 && (
                        <div style={{
                          position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
                          background: imageEditorData.overlayColor,
                          opacity: imageEditorData.overlayOpacity / 100,
                          pointerEvents: 'none'
                        }} />
                      )}
                      {/* Icon Overlay - with dynamic position and size */}
                      {imageEditorData.iconOverlay && (
                        <div style={{
                          position: 'absolute',
                          ...getPositionStyle(imageEditorData.iconPosition),
                          fontSize: imageEditorData.iconSize + 'px',
                          textShadow: '0 2px 4px rgba(0,0,0,0.8)',
                          pointerEvents: 'none',
                          zIndex: 11
                        }}>
                          {imageEditorData.iconOverlay}
                        </div>
                      )}
                      {/* Text Overlay - with dynamic position */}
                      {imageEditorData.textOverlay && (
                        <div style={{
                          position: 'absolute',
                          ...getPositionStyle(imageEditorData.textPosition),
                          color: imageEditorData.textOverlayColor,
                          fontSize: imageEditorData.textOverlaySize + 'px',
                          fontWeight: 'bold',
                          textShadow: '0 1px 3px rgba(0,0,0,0.9)',
                          pointerEvents: 'none',
                          zIndex: 11
                        }}>
                          {imageEditorData.textOverlay}
                        </div>
                      )}
                      {/* Button Label Overlay - only if label is set */}
                      {builderProps.label && (
                        <div style={{
                          position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                          color: builderProps.color || '#fff',
                          fontSize: (builderProps.fontSize || 14) + 'px',
                          fontWeight: 'bold',
                          textShadow: '0 2px 4px rgba(0,0,0,0.9)',
                          pointerEvents: 'none',
                          zIndex: 10
                        }}>
                          {builderProps.label}
                        </div>
                      )}
                    </>
                  )}
                  {!imageEditorData.image && (
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', color: '#666' }}>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={e => {
                          const file = e.target.files?.[0];
                          if (file) {
                            const reader = new FileReader();
                            reader.onload = (ev) => {
                              setImageEditorData(prev => ({ ...prev, image: ev.target?.result as string }));
                            };
                            reader.readAsDataURL(file);
                          }
                        }}
                        style={{ color: '#aaa' }}
                      />
                    </div>
                  )}
                  <div style={{ position: 'absolute', bottom: '5px', left: '5px', fontSize: '0.7rem', color: '#888', background: 'rgba(0,0,0,0.7)', padding: '2px 6px', borderRadius: '4px' }}>
                    Drag to position
                  </div>
                </div>
              </div>

              {/* Controls Panel - TWO COLUMNS */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
                {/* LEFT COLUMN - Basic Controls */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {/* Scale */}
                  <div>
                    <label style={{ fontSize: '0.8rem', color: '#aaa' }}>Scale: {imageEditorData.scale}%</label>
                    <input
                      type="range"
                      min="50"
                      max="300"
                      value={imageEditorData.scale}
                      onChange={e => setImageEditorData(prev => ({ ...prev, scale: parseInt(e.target.value) }))}
                      style={{ width: '100%' }}
                    />
                  </div>

                  {/* Position X */}
                  <div>
                    <label style={{ fontSize: '0.8rem', color: '#aaa' }}>Position X: {Math.round(imageEditorData.offsetX)}%</label>
                    <input
                      type="range"
                      min="0"
                      max="100"
                      value={imageEditorData.offsetX}
                      onChange={e => setImageEditorData(prev => ({ ...prev, offsetX: parseInt(e.target.value) }))}
                      style={{ width: '100%' }}
                    />
                  </div>

                  {/* Position Y */}
                  <div>
                    <label style={{ fontSize: '0.8rem', color: '#aaa' }}>Position Y: {Math.round(imageEditorData.offsetY)}%</label>
                    <input
                      type="range"
                      min="0"
                      max="100"
                      value={imageEditorData.offsetY}
                      onChange={e => setImageEditorData(prev => ({ ...prev, offsetY: parseInt(e.target.value) }))}
                      style={{ width: '100%' }}
                    />
                  </div>

                  <hr style={{ border: 'none', borderTop: '1px solid #333', margin: '5px 0' }} />

                  {/* Color Overlay */}
                  <div>
                    <label style={{ fontSize: '0.8rem', color: '#aaa' }}>Color Overlay</label>
                    <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                      <input
                        type="color"
                        value={imageEditorData.overlayColor}
                        onChange={e => setImageEditorData(prev => ({ ...prev, overlayColor: e.target.value }))}
                        style={{ width: '35px', height: '25px', border: 'none', cursor: 'pointer' }}
                      />
                      <input
                        type="range"
                        min="0"
                        max="100"
                        value={imageEditorData.overlayOpacity}
                        onChange={e => setImageEditorData(prev => ({ ...prev, overlayOpacity: parseInt(e.target.value) }))}
                        style={{ flex: 1 }}
                      />
                      <span style={{ fontSize: '0.75rem', color: '#888', width: '30px' }}>{imageEditorData.overlayOpacity}%</span>
                    </div>
                  </div>

                  {/* Brightness */}
                  <div>
                    <label style={{ fontSize: '0.8rem', color: '#aaa' }}>Brightness: {imageEditorData.brightness}%</label>
                    <input
                      type="range"
                      min="0"
                      max="200"
                      value={imageEditorData.brightness}
                      onChange={e => setImageEditorData(prev => ({ ...prev, brightness: parseInt(e.target.value) }))}
                      style={{ width: '100%' }}
                    />
                  </div>

                  {/* Contrast */}
                  <div>
                    <label style={{ fontSize: '0.8rem', color: '#aaa' }}>Contrast: {imageEditorData.contrast}%</label>
                    <input
                      type="range"
                      min="0"
                      max="200"
                      value={imageEditorData.contrast}
                      onChange={e => setImageEditorData(prev => ({ ...prev, contrast: parseInt(e.target.value) }))}
                      style={{ width: '100%' }}
                    />
                  </div>

                  {/* Blur */}
                  <div>
                    <label style={{ fontSize: '0.8rem', color: '#aaa' }}>Blur: {imageEditorData.blur}px</label>
                    <input
                      type="range"
                      min="0"
                      max="20"
                      value={imageEditorData.blur}
                      onChange={e => setImageEditorData(prev => ({ ...prev, blur: parseInt(e.target.value) }))}
                      style={{ width: '100%' }}
                    />
                  </div>

                  {/* B&W Toggle */}
                  <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.85rem', color: '#ccc' }}>
                    <input
                      type="checkbox"
                      checked={imageEditorData.grayscale}
                      onChange={e => setImageEditorData(prev => ({ ...prev, grayscale: e.target.checked }))}
                      style={{ width: '16px', height: '16px' }}
                    />
                    Black & White
                  </label>
                </div>

                {/* RIGHT COLUMN - Advanced Controls */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <div style={{ fontSize: '0.75rem', color: '#888', fontWeight: 'bold', marginBottom: '4px' }}>🎨 ADVANCED FILTERS</div>

                  {/* Saturation */}
                  <div>
                    <label style={{ fontSize: '0.8rem', color: '#aaa' }}>Saturation: {imageEditorData.saturation}%</label>
                    <input
                      type="range"
                      min="0"
                      max="200"
                      value={imageEditorData.saturation}
                      onChange={e => setImageEditorData(prev => ({ ...prev, saturation: parseInt(e.target.value) }))}
                      style={{ width: '100%' }}
                    />
                  </div>

                  {/* Hue Rotate */}
                  <div>
                    <label style={{ fontSize: '0.8rem', color: '#aaa' }}>Hue Rotate: {imageEditorData.hueRotate}°</label>
                    <input
                      type="range"
                      min="0"
                      max="360"
                      value={imageEditorData.hueRotate}
                      onChange={e => setImageEditorData(prev => ({ ...prev, hueRotate: parseInt(e.target.value) }))}
                      style={{ width: '100%' }}
                    />
                  </div>

                  {/* Opacity */}
                  <div>
                    <label style={{ fontSize: '0.8rem', color: '#aaa' }}>Opacity: {imageEditorData.opacity}%</label>
                    <input
                      type="range"
                      min="0"
                      max="100"
                      value={imageEditorData.opacity}
                      onChange={e => setImageEditorData(prev => ({ ...prev, opacity: parseInt(e.target.value) }))}
                      style={{ width: '100%' }}
                    />
                  </div>

                  <hr style={{ border: 'none', borderTop: '1px solid #444', margin: '10px 0' }} />
                  <div style={{ fontSize: '0.75rem', color: '#888', fontWeight: 'bold', marginBottom: '8px' }}>🔲 BORDER & EFFECTS</div>

                  {/* Border Width */}
                  <div>
                    <label style={{ fontSize: '0.8rem', color: '#aaa' }}>Border: {imageEditorData.borderWidth}px</label>
                    <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                      <input
                        type="range"
                        min="0"
                        max="20"
                        value={imageEditorData.borderWidth}
                        onChange={e => setImageEditorData(prev => ({ ...prev, borderWidth: parseInt(e.target.value) }))}
                        style={{ flex: 1 }}
                      />
                      <input
                        type="color"
                        value={imageEditorData.borderColor}
                        onChange={e => setImageEditorData(prev => ({ ...prev, borderColor: e.target.value }))}
                        style={{ width: '30px', height: '22px', border: 'none', cursor: 'pointer' }}
                      />
                    </div>
                  </div>

                  {/* Border Style */}
                  <div>
                    <label style={{ fontSize: '0.8rem', color: '#aaa' }}>Border Style</label>
                    <select
                      value={imageEditorData.borderStyle}
                      onChange={e => setImageEditorData(prev => ({ ...prev, borderStyle: e.target.value as any }))}
                      style={{ width: '100%', padding: '4px', background: '#333', color: '#fff', border: '1px solid #555', borderRadius: '4px' }}
                    >
                      <option value="solid">Solid</option>
                      <option value="dashed">Dashed</option>
                      <option value="dotted">Dotted</option>
                      <option value="none">None</option>
                    </select>
                  </div>

                  {/* Glow Effect */}
                  <div>
                    <label style={{ fontSize: '0.8rem', color: '#aaa' }}>Glow: {imageEditorData.glowSize}px</label>
                    <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                      <input
                        type="range"
                        min="0"
                        max="30"
                        value={imageEditorData.glowSize}
                        onChange={e => setImageEditorData(prev => ({ ...prev, glowSize: parseInt(e.target.value) }))}
                        style={{ flex: 1 }}
                      />
                      <input
                        type="color"
                        value={imageEditorData.glowColor}
                        onChange={e => setImageEditorData(prev => ({ ...prev, glowColor: e.target.value }))}
                        style={{ width: '30px', height: '22px', border: 'none', cursor: 'pointer' }}
                      />
                    </div>
                  </div>

                  {/* Drop Shadow */}
                  <div>
                    <label style={{ fontSize: '0.8rem', color: '#aaa' }}>Shadow</label>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px', fontSize: '0.7rem' }}>
                      <div>
                        <span style={{ color: '#888' }}>X: {imageEditorData.shadowX}</span>
                        <input type="range" min="-20" max="20" value={imageEditorData.shadowX}
                          onChange={e => setImageEditorData(prev => ({ ...prev, shadowX: parseInt(e.target.value) }))}
                          style={{ width: '100%' }} />
                      </div>
                      <div>
                        <span style={{ color: '#888' }}>Y: {imageEditorData.shadowY}</span>
                        <input type="range" min="-20" max="20" value={imageEditorData.shadowY}
                          onChange={e => setImageEditorData(prev => ({ ...prev, shadowY: parseInt(e.target.value) }))}
                          style={{ width: '100%' }} />
                      </div>
                      <div>
                        <span style={{ color: '#888' }}>Blur: {imageEditorData.shadowBlur}</span>
                        <input type="range" min="0" max="30" value={imageEditorData.shadowBlur}
                          onChange={e => setImageEditorData(prev => ({ ...prev, shadowBlur: parseInt(e.target.value) }))}
                          style={{ width: '100%' }} />
                      </div>
                      <div>
                        <span style={{ color: '#888' }}>Color</span>
                        <input type="color" value={imageEditorData.shadowColor.startsWith('rgba') ? '#000000' : imageEditorData.shadowColor}
                          onChange={e => setImageEditorData(prev => ({ ...prev, shadowColor: e.target.value }))}
                          style={{ width: '100%', height: '20px', border: 'none', cursor: 'pointer' }} />
                      </div>
                    </div>
                  </div>

                  <hr style={{ border: 'none', borderTop: '1px solid #444', margin: '10px 0' }} />
                  <div style={{ fontSize: '0.75rem', color: '#888', fontWeight: 'bold', marginBottom: '8px' }}>🔄 TRANSFORM</div>

                  {/* Rotation */}
                  <div>
                    <label style={{ fontSize: '0.8rem', color: '#aaa' }}>Rotation: {imageEditorData.rotation}°</label>
                    <input
                      type="range"
                      min="0"
                      max="360"
                      value={imageEditorData.rotation}
                      onChange={e => setImageEditorData(prev => ({ ...prev, rotation: parseInt(e.target.value) }))}
                      style={{ width: '100%' }}
                    />
                  </div>

                  {/* Flip Toggles */}
                  <div style={{ display: 'flex', gap: '15px' }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.8rem', color: '#ccc' }}>
                      <input
                        type="checkbox"
                        checked={imageEditorData.flipH}
                        onChange={e => setImageEditorData(prev => ({ ...prev, flipH: e.target.checked }))}
                      />
                      Flip H
                    </label>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.8rem', color: '#ccc' }}>
                      <input
                        type="checkbox"
                        checked={imageEditorData.flipV}
                        onChange={e => setImageEditorData(prev => ({ ...prev, flipV: e.target.checked }))}
                      />
                      Flip V
                    </label>
                  </div>

                  <hr style={{ border: 'none', borderTop: '1px solid #444', margin: '10px 0' }} />
                  <div style={{ fontSize: '0.75rem', color: '#888', fontWeight: 'bold', marginBottom: '8px' }}>✏️ TEXT OVERLAY</div>

                  {/* Text Overlay */}
                  <div>
                    <input
                      type="text"
                      placeholder="Extra text on image..."
                      value={imageEditorData.textOverlay}
                      onChange={e => setImageEditorData(prev => ({ ...prev, textOverlay: e.target.value }))}
                      style={{ width: '100%', padding: '6px', background: '#333', color: '#fff', border: '1px solid #555', borderRadius: '4px', fontSize: '0.85rem' }}
                    />
                    <div style={{ display: 'flex', gap: '6px', marginTop: '6px', alignItems: 'center' }}>
                      <input
                        type="color"
                        value={imageEditorData.textOverlayColor}
                        onChange={e => setImageEditorData(prev => ({ ...prev, textOverlayColor: e.target.value }))}
                        style={{ width: '30px', height: '22px', border: 'none', cursor: 'pointer' }}
                      />
                      <input
                        type="range"
                        min="8"
                        max="32"
                        value={imageEditorData.textOverlaySize}
                        onChange={e => setImageEditorData(prev => ({ ...prev, textOverlaySize: parseInt(e.target.value) }))}
                        style={{ flex: 1 }}
                      />
                      <span style={{ fontSize: '0.7rem', color: '#888' }}>{imageEditorData.textOverlaySize}px</span>
                    </div>
                    <div style={{ marginTop: '6px' }}>
                      <label style={{ fontSize: '0.7rem', color: '#888' }}>Position:</label>
                      <select
                        value={imageEditorData.textPosition}
                        onChange={e => setImageEditorData(prev => ({ ...prev, textPosition: e.target.value }))}
                        style={{ width: '100%', padding: '3px', background: '#333', color: '#fff', border: '1px solid #555', borderRadius: '4px', fontSize: '0.8rem' }}
                      >
                        <option value="top-left">↖ Top Left</option>
                        <option value="top-center">↑ Top Center</option>
                        <option value="top-right">↗ Top Right</option>
                        <option value="center-left">← Center Left</option>
                        <option value="center">⊙ Center</option>
                        <option value="center-right">→ Center Right</option>
                        <option value="bottom-left">↙ Bottom Left</option>
                        <option value="bottom-center">↓ Bottom Center</option>
                        <option value="bottom-right">↘ Bottom Right</option>
                      </select>
                    </div>
                  </div>

                  {/* Icon Overlay */}
                  <div>
                    <label style={{ fontSize: '0.8rem', color: '#aaa' }}>Icon Overlay</label>
                    <select
                      value={imageEditorData.iconOverlay}
                      onChange={e => setImageEditorData(prev => ({ ...prev, iconOverlay: e.target.value }))}
                      style={{ width: '100%', padding: '4px', background: '#333', color: '#fff', border: '1px solid #555', borderRadius: '4px' }}
                    >
                      <option value="">None</option>
                      <option value="▶️">▶️ Play</option>
                      <option value="⏸️">⏸️ Pause</option>
                      <option value="⏹️">⏹️ Stop</option>
                      <option value="🔴">🔴 Record</option>
                      <option value="🎤">🎤 Mic</option>
                      <option value="🎬">🎬 Clapper</option>
                      <option value="📹">📹 Camera</option>
                      <option value="🖥️">🖥️ Monitor</option>
                      <option value="⚡">⚡ Power</option>
                      <option value="🔊">🔊 Audio</option>
                    </select>
                    <div style={{ marginTop: '6px' }}>
                      <label style={{ fontSize: '0.7rem', color: '#888' }}>Position:</label>
                      <select
                        value={imageEditorData.iconPosition}
                        onChange={e => setImageEditorData(prev => ({ ...prev, iconPosition: e.target.value }))}
                        style={{ width: '100%', padding: '3px', background: '#333', color: '#fff', border: '1px solid #555', borderRadius: '4px', fontSize: '0.8rem' }}
                      >
                        <option value="top-left">↖ Top Left</option>
                        <option value="top-center">↑ Top Center</option>
                        <option value="top-right">↗ Top Right</option>
                        <option value="center-left">← Center Left</option>
                        <option value="center">⊙ Center</option>
                        <option value="center-right">→ Center Right</option>
                        <option value="bottom-left">↙ Bottom Left</option>
                        <option value="bottom-center">↓ Bottom Center</option>
                        <option value="bottom-right">↘ Bottom Right</option>
                      </select>
                    </div>
                    <div style={{ marginTop: '6px' }}>
                      <label style={{ fontSize: '0.7rem', color: '#888' }}>Size: {imageEditorData.iconSize}px</label>
                      <input
                        type="range"
                        min="12"
                        max="64"
                        value={imageEditorData.iconSize}
                        onChange={e => setImageEditorData(prev => ({ ...prev, iconSize: parseInt(e.target.value) }))}
                        style={{ width: '100%' }}
                      />
                    </div>
                  </div>

                </div>
              </div>

              <div className="modal-actions" style={{ marginTop: '20px' }}>
                <button
                  onClick={() => {
                    setImageEditorData(prev => ({
                      ...prev,
                      image: '',
                      offsetX: 50,
                      offsetY: 50,
                      scale: 100,
                      grayscale: false,
                      overlayColor: '#000000',
                      overlayOpacity: 0,
                      blur: 0,
                      brightness: 100,
                      contrast: 100
                    }));
                  }}
                  className="btn-lg btn-secondary"
                >
                  Reset
                </button>
                <button onClick={() => setShowImageEditor(false)} className="btn-lg btn-secondary">Cancel</button>
                <button
                  onClick={() => {
                    // Apply to builderProps
                    setBuilderProps({
                      ...builderProps,
                      backgroundImage: imageEditorData.image,
                      imagePosition: `${imageEditorData.offsetX}% ${imageEditorData.offsetY}%`,
                      imageSize: `${imageEditorData.scale}%`,
                      imageGrayscale: imageEditorData.grayscale,
                      imageOverlayColor: imageEditorData.overlayColor,
                      imageOverlayOpacity: imageEditorData.overlayOpacity,
                      imageBlur: imageEditorData.blur,
                      imageBrightness: imageEditorData.brightness,
                      imageContrast: imageEditorData.contrast,
                      // New v2 properties
                      borderWidth: imageEditorData.borderWidth,
                      borderColor: imageEditorData.borderColor,
                      borderStyle: imageEditorData.borderStyle,
                      glowColor: imageEditorData.glowColor,
                      glowSize: imageEditorData.glowSize,
                      shadowX: imageEditorData.shadowX,
                      shadowY: imageEditorData.shadowY,
                      shadowBlur: imageEditorData.shadowBlur,
                      shadowColor: imageEditorData.shadowColor,
                      rotation: imageEditorData.rotation,
                      flipH: imageEditorData.flipH,
                      flipV: imageEditorData.flipV,
                      saturation: imageEditorData.saturation,
                      hueRotate: imageEditorData.hueRotate,
                      iconOverlay: imageEditorData.iconOverlay,
                      iconPosition: imageEditorData.iconPosition,
                      iconSize: imageEditorData.iconSize,
                      textOverlay: imageEditorData.textOverlay,
                      textOverlayColor: imageEditorData.textOverlayColor,
                      textOverlaySize: imageEditorData.textOverlaySize,
                      textPosition: imageEditorData.textPosition,
                      opacity: imageEditorData.opacity
                    });
                    setShowImageEditor(false);
                  }}
                  className="btn-lg btn-primary"
                >
                  Apply
                </button>
              </div>
            </div>
          </div>
        )
      }

      {/* === DEBUG PANEL === */}
      {
        showDebugPanel && (
          <div style={{
            position: 'fixed',
            bottom: 0,
            left: 0,
            right: 0,
            height: '250px',
            background: 'rgba(0, 0, 0, 0.95)',
            borderTop: '2px solid #ff9800',
            zIndex: 10000,
            display: 'flex',
            flexDirection: 'column',
            fontFamily: 'monospace',
            fontSize: '11px'
          }}>
            {/* Header */}
            <div style={{
              display: 'flex',
              alignItems: 'center',
              padding: '8px 12px',
              background: '#1a1a1a',
              borderBottom: '1px solid #333',
              gap: '10px'
            }}>
              <span style={{ color: '#ff9800', fontWeight: 'bold' }}>🐛 Debug Console</span>
              <span style={{ color: '#666' }}>|</span>
              <span style={{ color: '#4caf50' }}>INFO: {debugLogs.filter(l => l.type === 'INFO' || l.type === 'ACTION').length}</span>
              <span style={{ color: '#f44336' }}>ERRORS: {debugLogs.filter(l => l.type === 'ERROR' || l.type === 'EXCEPTION' || l.type === 'PROMISE_REJECTION').length}</span>
              <button
                onClick={() => setDebugLogs([])}
                style={{ marginLeft: 'auto', padding: '4px 8px', background: '#333', border: '1px solid #555', color: '#ccc', borderRadius: '4px', cursor: 'pointer' }}
              >
                🗑️ Clear
              </button>
              <button
                onClick={() => setShowDebugPanel(false)}
                style={{ padding: '4px 8px', background: '#333', border: '1px solid #555', color: '#ccc', borderRadius: '4px', cursor: 'pointer' }}
              >
                ✕ Close
              </button>
            </div>
            {/* Log List */}
            <div style={{ flex: 1, overflow: 'auto', padding: '8px' }}>
              {debugLogs.length === 0 && (
                <div style={{ color: '#666', textAlign: 'center', marginTop: '20px' }}>Nenhum log ainda...</div>
              )}
              {debugLogs.slice().reverse().map((log, i) => (
                <div key={i} style={{
                  padding: '3px 6px',
                  borderBottom: '1px solid #222',
                  color: log.type === 'ERROR' || log.type === 'EXCEPTION' || log.type === 'PROMISE_REJECTION' ? '#f44336'
                    : log.type === 'ACTION' ? '#2196f3'
                      : '#8bc34a'
                }}>
                  <span style={{ color: '#666', marginRight: '8px' }}>{log.timestamp.split('T')[1].split('.')[0]}</span>
                  <span style={{
                    background: log.type === 'ERROR' || log.type === 'EXCEPTION' ? '#5c1111' : '#222',
                    padding: '1px 4px',
                    borderRadius: '3px',
                    marginRight: '8px',
                    fontSize: '10px'
                  }}>{log.type}</span>
                  <span>{log.message}</span>
                </div>
              ))}
            </div>
          </div>
        )
      }

      <style>{`
        .tool-btn { 
            background: var(--bg-surface); color: var(--text-secondary); border: 1px solid rgba(255,255,255,0.08); 
            padding: 2px 6px; cursor: pointer; display: flex; align-items: center; gap: 3px; font-size: 10px; font-weight: 600;
        }
        .tool-btn:hover { background: var(--bg-surface-hover); color: var(--text-primary); }
        .tool-btn.red:hover { background: rgba(239,68,68,0.2); color: var(--accent-danger); }
        .selected-widget { outline: 1px dashed var(--accent-warning); }
        .modal-overlay {
            position: fixed; top: 0; left: 0; right: 0; bottom: 0;
            background: rgba(0,0,0,0.85); z-index: 1000;
            display: flex; align-items: center; justify-content: center;
        }
        .modal-content {
            background: var(--bg-panel); padding: 12px 16px; width: 420px; max-width: 90vw; border: 1px solid rgba(255,255,255,0.08);
            box-shadow: 0 4px 24px rgba(0,0,0,0.6); display: flex; flex-direction: column; max-height: 90vh;
        }
        .modal-title { margin: 0 0 8px 0; font-size: 11px; color: var(--text-primary); font-weight: 700; padding-bottom: 6px; border-bottom: 1px solid rgba(255,255,255,0.06); text-transform: uppercase; letter-spacing: 1px; }
        .section-title { font-size: 9px; text-transform: uppercase; color: var(--text-muted); margin: 10px 0 6px 0; letter-spacing: 1px; font-weight: 700; }
        .field-group { margin-bottom: 8px; }
        .field-group label { display: block; color: var(--text-secondary); font-size: 10px; margin-bottom: 3px; font-weight: 600; }
        
        .input-lg { 
            width: 100%; padding: 5px 8px; font-size: 11px; 
            background: var(--bg-app); border: 1px solid rgba(255,255,255,0.08); color: var(--text-primary); transition: all 0.15s;
        }
        .input-lg:focus { border-color: var(--accent-primary); outline: none; background: var(--bg-surface); }

        .toggle-row { 
            display: flex; align-items: center; justify-content: space-between; 
            background: var(--bg-surface); padding: 5px 8px; margin-bottom: 3px; 
            cursor: pointer; border: 1px solid rgba(255,255,255,0.04); transition: background 0.15s; font-size: 10px;
        }
        .toggle-row:hover { background: var(--bg-surface-hover); }
        .toggle-row span { font-weight: 500; color: var(--text-primary); font-size: 10px; }

        .modal-actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 10px; padding-top: 8px; border-top: 1px solid rgba(255,255,255,0.06); }
        .btn-lg { padding: 5px 14px; font-size: 10px; cursor: pointer; font-weight: 700; border: none; transition: background 0.15s; text-transform: uppercase; letter-spacing: 0.5px; }
        .btn-lg:active { transform: scale(0.98); }
        .btn-primary { background: var(--accent-primary); color: white; }
        .btn-primary:hover { background: var(--accent-primary-hover); }
        .btn-secondary { background: var(--bg-surface); color: var(--text-secondary); border: 1px solid rgba(255,255,255,0.08); }
        .btn-secondary:hover { background: var(--bg-surface-hover); color: var(--text-primary); }
      `}</style>
    </div >
  )
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppContent />
    </ErrorBoundary>
  );
}
