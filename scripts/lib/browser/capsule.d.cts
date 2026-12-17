// Generated from capsule.cts by TypeScript 6.0.2; source-lf-sha256=cf01d951d3a17f2894978bb4c38ee31d6d0602d681224efa9d7498801aac1814
declare function handle(): (input: {
    mode: "freeze" | "inspect" | "restore" | "verify" | "finish";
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
