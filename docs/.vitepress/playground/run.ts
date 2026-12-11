import { tidy } from '../../../src/index.js';
import type { TidyResult } from '../../../src/index.js';
import type { DiffRow } from './diff.js';
import { getRuleSwitches } from './rules.js';

export interface PlaygroundRequest {
    readonly input: string;
    readonly ruleIds: readonly string[];
}

export interface PlaygroundOutput {
    readonly result: TidyResult;
    readonly diff: readonly DiffRow[] | undefined;
}

export type PlaygroundResponse = PlaygroundOutput | { readonly error: string };

export const runPlayground = ({ input, ruleIds }: PlaygroundRequest): TidyResult =>
    tidy(input, {
        categories: { style: 'off', lint: 'off', hygiene: 'off' },
        rules: getRuleSwitches(ruleIds),
    });
