import Parser from 'wikiparser-node';
import { tidy, type TidyResult } from '../../../src/index.js';
import type { DiffRow } from './diff.js';
import type { PlaygroundRuleOptions } from './option-fields.js';
import { getPlaygroundOptions } from './rules.js';

export interface PlaygroundRequest {
    readonly input: string;
    readonly ruleIds: readonly string[];
    readonly ruleOptions?: PlaygroundRuleOptions;
}

export interface PlaygroundOutput {
    readonly result: TidyResult;
    readonly diff: readonly DiffRow[] | undefined;
}

export type PlaygroundResponse = PlaygroundOutput | { readonly error: string };

export const runPlayground = ({ input, ruleIds, ruleOptions }: PlaygroundRequest): TidyResult =>
    tidy(input, {
        ...getPlaygroundOptions(ruleIds, ruleOptions),
        parserConfig: Parser.getConfig(),
    });
