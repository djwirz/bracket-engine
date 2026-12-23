export { diff } from './diff.ts';
export { resolve } from './resolve.ts';
export { generate } from './generate.ts';
export { standings } from './standings.ts';
export { contractFixtures, type ContractFixture } from './fixtures.ts';
export type * from './types.ts';

/** The version of the structure and state shapes. Bumped when a stored shape changes. */
export const SCHEMA_VERSION = 1;
