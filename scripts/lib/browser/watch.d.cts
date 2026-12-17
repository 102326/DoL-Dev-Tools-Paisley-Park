// Generated from watch.cts by TypeScript 6.0.2; source-lf-sha256=e3960595619be6d850e0f352baa2d5370365c30a190499dc98f869883587320d
declare function install(lifetime: number): (stop: boolean) => {
    stopped: boolean;
    expired?: undefined;
    started?: undefined;
    steps?: undefined;
    trigger?: undefined;
    scene?: undefined;
} | {
    expired: boolean;
    stopped?: undefined;
    started?: undefined;
    steps?: undefined;
    trigger?: undefined;
    scene?: undefined;
} | {
    started: number;
    steps: {
        kind: string;
        at: number;
        trusted: boolean;
        tag: string;
        path: number[];
        focus: number;
        passage: number;
        center?: string;
    }[];
    trigger: {
        kind: string;
        at: number;
        stack: {
            line: number;
            column: number;
        }[];
    } | undefined;
    scene: {
        at: number;
        navigation: string;
        passage: number;
        focus: {
            id: number;
            tag: string;
        };
        mutations: boolean;
        windows: {
            slot: number;
            styles: number;
            children: number;
            targets: number[];
            limited: boolean;
        }[];
    };
    stopped?: undefined;
    expired?: undefined;
};
declare const watch: {
    install: typeof install;
};
export = watch;
