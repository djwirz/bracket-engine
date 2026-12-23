import * as fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { SCHEMA_VERSION } from './index.ts';

describe('scaffold', () => {
  it('exports the schema version', () => {
    expect(SCHEMA_VERSION).toBe(1);
  });

  it('runs property tests', async () => {
    await fc.assert(
      fc.property(fc.array(fc.integer()), (xs) => [...xs].reverse().reverse().length === xs.length),
    );
  });
});
