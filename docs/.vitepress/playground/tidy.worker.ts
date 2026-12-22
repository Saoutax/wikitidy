/// <reference lib="webworker" />

import { buildDiffRows } from './diff.js';
import { type PlaygroundRequest, type PlaygroundResponse, runPlayground } from './run.js';

declare const self: DedicatedWorkerGlobalScope;
self.onmessage = ({ data }: MessageEvent<PlaygroundRequest>): void => {
    let response: PlaygroundResponse;
    try {
        const result = runPlayground(data);
        response = { result, diff: buildDiffRows(data.input, result.code) };
    } catch (error) {
        response = { error: error instanceof Error ? error.message : String(error) };
    }
    self.postMessage(response);
};
