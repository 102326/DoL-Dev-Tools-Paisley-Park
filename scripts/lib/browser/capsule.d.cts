// Generated from capsule.cts by TypeScript 6.0.2; source-lf-sha256=f5086303234442bc49a87f8d9f8393d05a7d5ec248ff8e08581cd52d189ac9ac
declare function handle(): (input: {
    mode: "freeze" | "inspect" | "restore" | "verify" | "finish";
    keys: string[];
    linked?: boolean;
    attempt?: string;
    expected?: {
        state: {
            index: number;
            history: {
                title: string;
                variables: Record<string, unknown>;
            }[];
        };
        preferences: Record<string, string | null>;
        passage: string;
    };
}) => Promise<{
    status: "diagnostic";
    reason: string;
    environment: {
        url: string;
        viewport: {
            width: number;
            height: number;
            ratio: number;
        };
        language: string;
        dark: boolean;
    };
} | {
    status: string;
    snapshot?: undefined;
    visible?: undefined;
    secret?: undefined;
} | {
    status: string;
    snapshot: {
        passage: string;
        story: string;
        engine: string;
        environment: {
            url: string;
            viewport: {
                width: number;
                height: number;
                ratio: number;
            };
            language: string;
            dark: boolean;
        };
        state: {
            index: number;
            history: {
                title: string;
                variables: Record<string, unknown>;
            }[];
        };
        active: Record<string, unknown>;
        preferences: Record<string, string | null>;
    };
    visible: string;
    secret: string;
}>;
declare const capsule: {
    handle: typeof handle;
};
export = capsule;
