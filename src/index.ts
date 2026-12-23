export { diff } from './diff.ts';
export { resolve } from './resolve.ts';
export { generate } from './single-elimination.ts';
export { standings } from './standings.ts';
export type * from './types.ts';

/** The version of the structure and state shapes. Bumped when a stored shape changes. */
export const SCHEMA_VERSION = 1;
