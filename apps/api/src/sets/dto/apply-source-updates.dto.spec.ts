/**
 * Tests for: ApplySourceUpdatesDto
 * Contract source: runs/run_20261207_224401/plan.md § Interface Contract (API DTO: apply-source-updates.dto.ts)
 * Covers criteria: #10 (DTO half: each present field is an array of UUIDs; the "at least one non-empty
 *                  array" rule lives in the service and is covered in sets.service.spec.ts)
 *
 * CONTRACT_GAP: none.
 *
 * Mirrors patch-set-coins.dto.spec.ts: plainToInstance + validate run the real class-validator
 * decorators, the same way Nest's global ValidationPipe processes the request body.
 */

import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { ApplySourceUpdatesDto } from './apply-source-updates.dto';

async function validateBody(body: unknown) {
  const instance = plainToInstance(ApplySourceUpdatesDto, body);
  return validate(instance);
}

describe('ApplySourceUpdatesDto (criterion #10)', () => {
  // Real RFC 4122 v4 UUIDs (version nibble 4, variant nibble 8/9/a/b), per .claude/rules/api.md.
  const uuidA = '3fa85f64-5717-4562-b3fc-2c963f66afa6';
  const uuidB = '7c9e6679-7425-40de-944b-e07fc1f90ae7';

  it('passes with an empty body (the non-empty rule is the service’s job)', async () => {
    const errors = await validateBody({});
    expect(errors).toHaveLength(0);
  });

  it('passes with a valid add array', async () => {
    const errors = await validateBody({ add: [uuidA, uuidB] });
    expect(errors).toHaveLength(0);
  });

  it('passes with a valid dismiss array', async () => {
    const errors = await validateBody({ dismiss: [uuidB] });
    expect(errors).toHaveLength(0);
  });

  it('passes with both add and dismiss present', async () => {
    const errors = await validateBody({ add: [uuidA], dismiss: [uuidB] });
    expect(errors).toHaveLength(0);
  });

  it('passes with empty arrays (the service rejects them, not the DTO)', async () => {
    const errors = await validateBody({ add: [], dismiss: [] });
    expect(errors).toHaveLength(0);
  });

  it('fails when add contains a non-UUID string', async () => {
    const errors = await validateBody({ add: [uuidA, 'not-a-uuid'] });
    expect(errors.find((e) => e.property === 'add')).toBeDefined();
    expect(errors.find((e) => e.property === 'dismiss')).toBeUndefined();
  });

  it('fails when dismiss contains a non-UUID string', async () => {
    const errors = await validateBody({ dismiss: ['not-a-uuid'] });
    expect(errors.find((e) => e.property === 'dismiss')).toBeDefined();
    expect(errors.find((e) => e.property === 'add')).toBeUndefined();
  });

  it('fails when add is not an array', async () => {
    const errors = await validateBody({ add: uuidA });
    expect(errors.find((e) => e.property === 'add')).toBeDefined();
  });

  it('fails when dismiss is not an array', async () => {
    const errors = await validateBody({ dismiss: 'not-an-array' });
    expect(errors.find((e) => e.property === 'dismiss')).toBeDefined();
  });

  it('fails for a UUID that is not version 4 (v1 style)', async () => {
    const errors = await validateBody({ add: ['6ba7b810-9dad-11d1-80b4-00c04fd430c8'] });
    expect(errors.find((e) => e.property === 'add')).toBeDefined();
  });

  it('fails for a UUID-shaped id with a bad variant nibble', async () => {
    const errors = await validateBody({ dismiss: ['11111111-1111-1111-1111-111111111111'] });
    expect(errors.find((e) => e.property === 'dismiss')).toBeDefined();
  });
});
