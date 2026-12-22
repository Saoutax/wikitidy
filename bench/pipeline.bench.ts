import { type Bench, type BenchRunOptions, describe, test } from 'vitest';
import Parser from 'wikiparser-node';
import { createTidier } from '../dist/index.js';
import { LARGE_DOC, MEDIUM_DOC, SMALL_DOC } from './fixtures.js';

const defaultTidier = createTidier();
const styleOnlyTidier = createTidier({
    categories: { style: 'on', lint: 'off', hygiene: 'off' },
});
const hygieneOnlyTidier = createTidier({
    categories: { style: 'off', lint: 'off', hygiene: 'on' },
});
const lintOnlyTidier = createTidier({
    categories: { style: 'off', lint: 'on', hygiene: 'off' },
});
const allSafeTidier = createTidier({
    categories: { style: 'on', lint: 'on', hygiene: 'on' },
});

const runPipelineSuite = async (
    bench: Bench,
    source: string,
    runOptions: BenchRunOptions,
): Promise<void> => {
    const alreadyTidyDefault = defaultTidier.tidy(source).code;
    const alreadyTidyAllSafe = allSafeTidier.tidy(source).code;
    const parsedCleanRoot = Parser.parse(alreadyTidyDefault);

    await bench.compare(
        bench('Parser.parse() baseline', () => {
            Parser.parse(source);
        }),
        bench('tidy() default (dirty)', () => {
            defaultTidier.tidy(source);
        }),
        bench('tidy() default (already tidy)', () => {
            defaultTidier.tidy(alreadyTidyDefault);
        }),
        bench('tidy() all safe (dirty, incl. lint + hygiene)', () => {
            allSafeTidier.tidy(source);
        }),
        bench('tidy() all safe (already tidy)', () => {
            allSafeTidier.tidy(alreadyTidyAllSafe);
        }),
        bench('tidyAst() default (already tidy AST, excl. parse)', () => {
            defaultTidier.tidyAst(parsedCleanRoot);
        }),
        runOptions,
    );
};

describe('wikitidy pipeline benchmarks', () => {
    test('small (~2 KB)', async ({ bench }) => {
        await runPipelineSuite(bench, SMALL_DOC, {
            time: 500,
            iterations: 20,
            warmupTime: 100,
            warmupIterations: 3,
        });
    });

    test('medium (~17 KB)', async ({ bench }) => {
        await runPipelineSuite(bench, MEDIUM_DOC, {
            time: 500,
            iterations: 10,
            warmupTime: 100,
            warmupIterations: 2,
        });
    });

    test('large (~94 KB)', async ({ bench }) => {
        await runPipelineSuite(bench, LARGE_DOC, {
            time: 800,
            iterations: 5,
            warmupTime: 100,
            warmupIterations: 1,
        });
    });
});

describe('wikitidy category breakdown (medium ~17 KB)', () => {
    test('categories on dirty document', async ({ bench }) => {
        await bench.compare(
            bench('Parser.parse() baseline', () => {
                Parser.parse(MEDIUM_DOC);
            }),
            bench('style only', () => {
                styleOnlyTidier.tidy(MEDIUM_DOC);
            }),
            bench('hygiene only', () => {
                hygieneOnlyTidier.tidy(MEDIUM_DOC);
            }),
            bench('lint only', () => {
                lintOnlyTidier.tidy(MEDIUM_DOC);
            }),
            bench('all safe (style + lint + hygiene)', () => {
                allSafeTidier.tidy(MEDIUM_DOC);
            }),
            {
                time: 500,
                iterations: 10,
                warmupTime: 100,
                warmupIterations: 2,
            },
        );
    });
});
