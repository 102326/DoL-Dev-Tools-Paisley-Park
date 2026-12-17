// Generated from capsule.cts by TypeScript 6.0.2; source-lf-sha256=c125a3727141b6aa959c3ed4aeb70a1cda6d9b9c76573103cc1334d3aec9500b
declare function handle(): (input: {
    mode: "freeze" | "inspect" | "restore" | "verify" | "finish" | "arm" | "stage";
    scene?: {
        passage: string;
        assignments: {
            tokens: string[];
            value: string | number | boolean;
        }[];
    };
    keys: string[];
    receiptKey: string;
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
    index: number;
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
