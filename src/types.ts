export type WidgetType = 'button' | 'fader' | 'label' | 'timer' | 'video-input' | 'ptz' | 'preview' | 'titleList' | 'group' | 'timeline';

export interface Widget {
    i: string;
    type: WidgetType;
    x: number;
    y: number;
    w: number;
    h: number;
    props: any;
}
