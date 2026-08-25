
export interface VmixCommandParam {
    name: string;
    type: 'text' | 'number' | 'boolean' | 'select';
    options?: string[];
    default?: any;
    description?: string;
}

export interface VmixCommand {
    name: string;
    description: string;
    category: string;
    params: VmixCommandParam[];
}

export const VMIX_COMMANDS: VmixCommand[] = [
    // --- TRANSITIONS ---
    { name: 'Cut', category: 'Transition', description: 'Cut to input', params: [] },
    { name: 'Fade', category: 'Transition', description: 'Fade to input', params: [{ name: 'Duration', type: 'number', default: 500 }] },
    { name: 'Merge', category: 'Transition', description: 'Merge transition', params: [{ name: 'Duration', type: 'number', default: 1000 }] },
    { name: 'Wipe', category: 'Transition', description: 'Wipe transition', params: [{ name: 'Duration', type: 'number', default: 1000 }] },
    { name: 'CubeZoom', category: 'Transition', description: 'Cube Zoom transition', params: [{ name: 'Duration', type: 'number', default: 1000 }] },
    { name: 'Fly', category: 'Transition', description: 'Fly transition', params: [{ name: 'Duration', type: 'number', default: 1000 }] },
    { name: 'CrossZoom', category: 'Transition', description: 'Cross Zoom transition', params: [{ name: 'Duration', type: 'number', default: 1000 }] },
    { name: 'VerticalSlide', category: 'Transition', description: 'Vertical Slide transition', params: [{ name: 'Duration', type: 'number', default: 1000 }] },
    { name: 'VerticalWipe', category: 'Transition', description: 'Vertical Wipe transition', params: [{ name: 'Duration', type: 'number', default: 1000 }] },
    { name: 'Stinger1', category: 'Transition', description: 'Stinger 1 transition', params: [] },
    { name: 'Stinger2', category: 'Transition', description: 'Stinger 2 transition', params: [] },

    // --- ATEM CONTROL ---
    { name: 'AtemCut', category: 'ATEM', description: 'ATEM Direct Cut to Input', params: [{ name: 'Input', type: 'select', description: 'ATEM Camera Input' }] },
    { name: 'AtemPreview', category: 'ATEM', description: 'ATEM Send to Preview', params: [{ name: 'Input', type: 'select', description: 'ATEM Camera Input' }] },
    { name: 'AtemCutTransition', category: 'ATEM', description: 'ATEM Cut Transition (Swap PGM/PVW)', params: [] },
    { name: 'AtemAuto', category: 'ATEM', description: 'ATEM Auto Transition', params: [] },
    { name: 'HybridCut', category: 'ATEM', description: 'Cut on both ATEM & vMix', params: [{ name: 'Input', type: 'text', description: 'vMix Input' }, { name: 'AtemInput', type: 'select', description: 'ATEM Camera ID' }] },


    // --- INPUT CONTROL ---
    { name: 'PreviewInput', category: 'Input', description: 'Send input to Preview', params: [{ name: 'Input', type: 'text' }] },
    { name: 'ActiveInput', category: 'Input', description: 'Send input to Program', params: [{ name: 'Input', type: 'text' }] },
    { name: 'videoPlay', category: 'Input', description: 'Play video', params: [{ name: 'Input', type: 'text' }] },
    { name: 'videoPause', category: 'Input', description: 'Pause video', params: [{ name: 'Input', type: 'text' }] },
    { name: 'Restart', category: 'Input', description: 'Restart video', params: [{ name: 'Input', type: 'text' }] },
    { name: 'LoopOn', category: 'Input', description: 'Enable Loop', params: [{ name: 'Input', type: 'text' }] },
    { name: 'LoopOff', category: 'Input', description: 'Disable Loop', params: [{ name: 'Input', type: 'text' }] },
    { name: 'SetPosition', category: 'Input', description: 'Seek to position (ms)', params: [{ name: 'Input', type: 'text' }, { name: 'Value', type: 'number' }] },
    { name: 'MoveInput', category: 'Input', description: 'Move Input to new number', params: [{ name: 'Input', type: 'text' }, { name: 'Value', type: 'number' }] },
    { name: 'RemoveInput', category: 'Input', description: 'Remove Input', params: [{ name: 'Input', type: 'text' }] },

    // --- OVERLAYS ---
    { name: 'OverlayInput1', category: 'Overlay', description: 'Toggle Overlay 1', params: [{ name: 'Input', type: 'text' }] },
    { name: 'OverlayInput2', category: 'Overlay', description: 'Toggle Overlay 2', params: [{ name: 'Input', type: 'text' }] },
    { name: 'OverlayInput3', category: 'Overlay', description: 'Toggle Overlay 3', params: [{ name: 'Input', type: 'text' }] },
    { name: 'OverlayInput4', category: 'Overlay', description: 'Toggle Overlay 4', params: [{ name: 'Input', type: 'text' }] },
    { name: 'OverlayInput1In', category: 'Overlay', description: 'Transition Overlay 1 In', params: [{ name: 'Input', type: 'text' }] },
    { name: 'OverlayInput1Out', category: 'Overlay', description: 'Transition Overlay 1 Out', params: [{ name: 'Input', type: 'text' }] },
    { name: 'OverlayInputAllOff', category: 'Overlay', description: 'Turn off all overlays', params: [] },

    // --- TITLE / DATA ---
    { name: 'SetText', category: 'Title', description: 'Set text of a title field', params: [{ name: 'Input', type: 'text' }, { name: 'SelectedName', type: 'text', description: 'Field Name (e.g. Headline)' }, { name: 'Value', type: 'text' }] },
    { name: 'SetImage', category: 'Title', description: 'Set image source', params: [{ name: 'Input', type: 'text' }, { name: 'SelectedName', type: 'text' }, { name: 'Value', type: 'text' }] },
    { name: 'SetColor', category: 'Title', description: 'Set color (Hex)', params: [{ name: 'Input', type: 'text' }, { name: 'SelectedName', type: 'text' }, { name: 'Value', type: 'text' }] },
    { name: 'SetTextVisibleOn', category: 'Title', description: 'Show text field', params: [{ name: 'Input', type: 'text' }, { name: 'SelectedName', type: 'text' }] },
    { name: 'SetTextVisibleOff', category: 'Title', description: 'Hide text field', params: [{ name: 'Input', type: 'text' }, { name: 'SelectedName', type: 'text' }] },
    { name: 'DataSourceSelectRow', category: 'Title', description: 'Select row in data source', params: [{ name: 'Input', type: 'text' }, { name: 'Value', type: 'text', description: 'Row Index (0-based) or Name' }, { name: 'Table', type: 'text' }] },
    { name: 'DataSourceNextRow', category: 'Title', description: 'Go to next row', params: [{ name: 'Input', type: 'text' }, { name: 'Table', type: 'text' }] },
    { name: 'DataSourcePreviousRow', category: 'Title', description: 'Go to previous row', params: [{ name: 'Input', type: 'text' }, { name: 'Table', type: 'text' }] },
    { name: 'SelectIndex', category: 'Title', description: 'Select item by list index', params: [{ name: 'Input', type: 'text' }, { name: 'Value', type: 'number' }] },
    { name: 'TitleBeginAnimation', category: 'Title', description: 'Start Page Animation', params: [{ name: 'Input', type: 'text' }, { name: 'Value', type: 'text', description: 'TransitionIn, TransitionOut, Page1...' }] },

    // --- AUDIO ---
    { name: 'AudioOn', category: 'Audio', description: 'Unmute audio', params: [{ name: 'Input', type: 'text' }] },
    { name: 'AudioOff', category: 'Audio', description: 'Mute audio', params: [{ name: 'Input', type: 'text' }] },
    { name: 'AudioAuto', category: 'Audio', description: 'Toggle Audio Auto', params: [{ name: 'Input', type: 'text' }] },
    { name: 'SoloOn', category: 'Audio', description: 'Solo On', params: [{ name: 'Input', type: 'text' }] },
    { name: 'SoloOff', category: 'Audio', description: 'Solo Off', params: [{ name: 'Input', type: 'text' }] },
    { name: 'SetVolume', category: 'Audio', description: 'Set Volume (0-100)', params: [{ name: 'Input', type: 'text' }, { name: 'Value', type: 'number' }] },
    { name: 'SetVolumeFade', category: 'Audio', description: 'Fade Volume', params: [{ name: 'Input', type: 'text' }, { name: 'Value', type: 'number', description: 'Target Vol,Duration' }] },
    { name: 'BusAAudioOn', category: 'Audio', description: 'Enable Bus A', params: [{ name: 'Input', type: 'text' }] },
    { name: 'BusAAudioOff', category: 'Audio', description: 'Disable Bus A', params: [{ name: 'Input', type: 'text' }] },

    // --- OUTPUT / STREAMING ---
    { name: 'StartStreaming', category: 'Output', description: 'Start Stream 0', params: [] },
    { name: 'StopStreaming', category: 'Output', description: 'Stop Stream 0', params: [] },
    { name: 'StartRecording', category: 'Output', description: 'Start Recording', params: [] },
    { name: 'StopRecording', category: 'Output', description: 'Stop Recording', params: [] },
    { name: 'StartExternal', category: 'Output', description: 'Start External Output', params: [] },
    { name: 'StopExternal', category: 'Output', description: 'Stop External Output', params: [] },
    { name: 'Snapshot', category: 'Output', description: 'Take Snapshot', params: [{ name: 'Input', type: 'text' }] },
    { name: 'Fullscreen', category: 'Output', description: 'Toggle Fullscreen', params: [] },

    // --- REPLAY ---
    { name: 'ReplayMarkIn', category: 'Replay', description: 'Mark In Point', params: [] },
    { name: 'ReplayMarkOut', category: 'Replay', description: 'Mark Out Point', params: [] },
    { name: 'ReplayPlayLastEventToOutput', category: 'Replay', description: 'Play last event', params: [] },
    { name: 'ReplaySelectChannel', category: 'Replay', description: 'Select Channel A/B', params: [{ name: 'Value', type: 'text' }] },

    // --- SCRIPTING / UTILITY ---
    { name: 'ScriptStart', category: 'Scripting', description: 'Start a script', params: [{ name: 'Value', type: 'text', description: 'Script Name' }] },
    { name: 'ScriptStop', category: 'Scripting', description: 'Stop a script', params: [{ name: 'Value', type: 'text', description: 'Script Name' }] },
    { name: 'ScriptStopAll', category: 'Scripting', description: 'Stop all scripts', params: [] },
    { name: 'SetOutputFullscreen', category: 'Utility', description: 'Set Fullscreen Source', params: [{ name: 'Value', type: 'text', description: 'Input Number or Output' }] },
    { name: 'SetDynamicInput1', category: 'Utility', description: 'Set Dynamic Input 1', params: [{ name: 'Value', type: 'text' }] },
    { name: 'SetDynamicValue1', category: 'Utility', description: 'Set Dynamic Value 1', params: [{ name: 'Value', type: 'text' }] },
];

export const getCommandCategories = () => {
    return Array.from(new Set(VMIX_COMMANDS.map(c => c.category)));
};

export const getCommandsByCategory = (category: string) => {
    return VMIX_COMMANDS.filter(c => c.category === category);
};
