// Generated from watch.cts by TypeScript 6.0.2; source-lf-sha256=05da5b5fbb925f6b56d749d8b85029a9bda8175ffeb6b355aaf90b02128466ea
declare function install(lifetime: number): (stop: boolean) => {
    stopped: boolean;
    expired?: undefined;
    started?: undefined;
    steps?: undefined;
    trigger?: undefined;
} | {
    expired: boolean;
    stopped?: undefined;
    started?: undefined;
    steps?: undefined;
    trigger?: undefined;
} | {
    started: number;
    steps: {
        kind: string;
        at: number;
        trusted: boolean;
        tag: string;
        path: number[];
    }[];
    trigger: {
        kind: string;
        at: number;
        stack: {
            line: number;
            column: number;
        }[];
    } | undefined;
    stopped?: undefined;
    expired?: undefined;
};
declare const watch: {
    install: typeof install;
};
export = watch;
