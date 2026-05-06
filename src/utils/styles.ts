import React from 'react';

// Helper function to convert position names to CSS styles
export const getPositionStyle = (position: string): React.CSSProperties => {
    const styles: Record<string, React.CSSProperties> = {
        'top-left': { top: '4px', left: '4px' },
        'top-center': { top: '4px', left: '50%', transform: 'translateX(-50%)' },
        'top-right': { top: '4px', right: '4px' },
        'center-left': { top: '50%', left: '4px', transform: 'translateY(-50%)' },
        'center': { top: '50%', left: '50%', transform: 'translate(-50%, -50%)' },
        'center-right': { top: '50%', right: '4px', transform: 'translateY(-50%)' },
        'bottom-left': { bottom: '4px', left: '4px' },
        'bottom-center': { bottom: '4px', left: '50%', transform: 'translateX(-50%)' },
        'bottom-right': { bottom: '4px', right: '4px' }
    };
    return styles[position] || styles['center'];
};
