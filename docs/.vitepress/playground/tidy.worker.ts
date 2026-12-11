/// <reference lib="webworker" />

import { buildDiffRows } from './diff.js';
import { runPlayground } from './run.js';
import type { PlaygroundRequest, PlaygroundResponse } from './run.js';

const worker = self as unknown as DedicatedWorkerGlobalScope;
worker.onmessage = ({ data }: MessageEvent<PlaygroundRequest>): void => {
    let response: PlaygroundResponse;
    try {
        const result = runPlayground(data);
        response = { result, diff: buildDiffRows(data.input, result.code) };
    } catch (error) {
        response = { error: error instanceof Error ? error.message : String(error) };
    }
    worker.postMessage(response);
};
