/**
 * Tests for: CollectionImportController
 * Contract source: runs/run_20261005_212015/plan.md § Interface Contract (Controller: collection-import.controller.ts)
 *                   and runs/run_20261104_064643/plan.md § Interface Contract (API: CollectionImportController)
 *                   and runs/run_20261211_063437/plan.md § Approach 5 (Controller)
 *                   and runs/run_20261212_220243/plan.md § Interface Contract (API: POST /collection/import/confirm)
 * Covers criteria: #1, #10 (from runs/run_20261005_212015/prd.md); #8, #11 (from runs/run_20261104_064643/prd.md);
 *                  #7, #22 (from runs/run_20261211_063437/prd.md); #23 (from runs/run_20261212_220243/prd.md)
 *
 * run_20261212_220243: confirm is now called with a FIFTH argument, dto.details ?? [].
 *
 * CONTRACT_GAP: none.
 *
 * CollectionImportService is mocked entirely. No real network or DB.
 */

import { Reflector } from '@nestjs/core';
import { Test, TestingModule } from '@nestjs/testing';
import { CollectionImportController } from './collection-import.controller';
import { CollectionImportService, type UploadedCsvFile } from './collection-import.service';
import { ConfirmImportDto } from './dto/confirm-import.dto';
import { PreviewImportDto } from './dto/preview-import.dto';
import { IS_PUBLIC_KEY } from '../auth/decorators/public.decorator';
import type { AuthenticatedUser } from '../auth/strategies/jwt.strategy';

const limitOf = (fn: unknown): unknown => Reflect.getMetadata('THROTTLER:LIMITdefault', fn as object);
const ttlOf = (fn: unknown): unknown => Reflect.getMetadata('THROTTLER:TTLdefault', fn as object);

describe('CollectionImportController', () => {
  let controller: CollectionImportController;
  let mockService: { preview: jest.Mock; confirm: jest.Mock };

  const user: AuthenticatedUser = { userId: 'user-1', email: 'a@example.com' };
  const file: UploadedCsvFile = {
    buffer: Buffer.from('Year,Country,Denomination\n1950,USA,Cent\n'),
    size: 41,
    originalname: 'coins.csv',
    mimetype: 'text/csv',
  };

  beforeEach(async () => {
    mockService = { preview: jest.fn(), confirm: jest.fn() };
    const module: TestingModule = await Test.createTestingModule({
      controllers: [CollectionImportController],
      providers: [{ provide: CollectionImportService, useValue: mockService }],
    }).compile();
    controller = module.get(CollectionImportController);
  });

  describe('routing metadata', () => {
    it('is mounted at collection/import with POST preview and POST confirm', () => {
      expect(Reflect.getMetadata('path', CollectionImportController)).toBe('collection/import');
      expect(Reflect.getMetadata('path', CollectionImportController.prototype.preview)).toBe('preview');
      expect(Reflect.getMetadata('path', CollectionImportController.prototype.confirm)).toBe('confirm');
      // RequestMethod.POST === 1
      expect(Reflect.getMetadata('method', CollectionImportController.prototype.preview)).toBe(1);
      expect(Reflect.getMetadata('method', CollectionImportController.prototype.confirm)).toBe(1);
    });

    it('answers both routes with HTTP 200', () => {
      expect(Reflect.getMetadata('__httpCode__', CollectionImportController.prototype.preview)).toBe(200);
      expect(Reflect.getMetadata('__httpCode__', CollectionImportController.prototype.confirm)).toBe(200);
    });

    it('attaches an interceptor (the file upload) to preview but not to confirm', () => {
      const previewInterceptors = Reflect.getMetadata('__interceptors__', CollectionImportController.prototype.preview);
      expect(Array.isArray(previewInterceptors)).toBe(true);
      expect(previewInterceptors).toHaveLength(1);
      expect(Reflect.getMetadata('__interceptors__', CollectionImportController.prototype.confirm)).toBeUndefined();
    });
  });

  describe('auth (criterion #1)', () => {
    const reflector = new Reflector();

    it('does not mark preview or confirm as public, on the handler or the class', () => {
      for (const handler of [controller.preview, controller.confirm]) {
        expect(reflector.get<boolean>(IS_PUBLIC_KEY, handler)).toBeFalsy();
      }
      expect(reflector.get<boolean>(IS_PUBLIC_KEY, CollectionImportController)).toBeFalsy();
    });
  });

  describe('throttle metadata (criterion #10)', () => {
    it.each([
      ['preview', CollectionImportController.prototype.preview, 10, 60_000],
      ['confirm', CollectionImportController.prototype.confirm, 5, 60_000],
    ])('%s has limit %d per %d ms', (_name, handler, limit, ttl) => {
      expect(limitOf(handler)).toBe(limit);
      expect(ttlOf(handler)).toBe(ttl);
    });
  });

  describe('preview', () => {
    it('delegates the caller userId, the uploaded file and the mapping string, returning the result unchanged', async () => {
      const serviceResult = { headers: ['Year'], delimiter: ',', mapping: {}, rows: [], summary: {}, warnings: [] };
      mockService.preview.mockResolvedValue(serviceResult);
      const body = Object.assign(new PreviewImportDto(), { mapping: '{"year":0}' });

      const result = await controller.preview(user, file, body);

      expect(mockService.preview).toHaveBeenCalledTimes(1);
      expect(mockService.preview).toHaveBeenCalledWith('user-1', file, '{"year":0}', undefined);
      expect(result).toBe(serviceResult);
    });

    it.each(['colnect', 'openNumismat', 'something-else'])(
      'passes body.source (%s) on as the fourth argument, unchanged',
      async (source) => {
        mockService.preview.mockResolvedValue({});
        const body = Object.assign(new PreviewImportDto(), { source });

        await controller.preview(user, file, body);

        expect(mockService.preview).toHaveBeenCalledWith('user-1', file, undefined, source);
      },
    );

    it('passes undefined for a missing file, mapping and source (service decides the error)', async () => {
      mockService.preview.mockResolvedValue({});
      await controller.preview({ userId: 'user-2', email: 'b@example.com' }, undefined, new PreviewImportDto());
      expect(mockService.preview).toHaveBeenCalledWith('user-2', undefined, undefined, undefined);
    });

    it('propagates service errors', async () => {
      mockService.preview.mockRejectedValue(new Error('boom'));
      await expect(controller.preview(user, file, new PreviewImportDto())).rejects.toThrow('boom');
    });
  });

  describe('confirm', () => {
    const UUID_A = '3fa85f64-5717-4562-b3fc-2c963f66afa6';
    const UUID_B = '7c9e6679-7425-40de-944b-e07fc1f90ae7';

    it('delegates the caller userId and dto.coinIds with empty grades, submissions and details when absent', async () => {
      const serviceResult = { requested: 2, created: 1, alreadyOwned: 1, submitted: 0, ownedExisting: 0, skipped: [] };
      mockService.confirm.mockResolvedValue(serviceResult);
      const dto = Object.assign(new ConfirmImportDto(), {
        coinIds: [UUID_A, UUID_B],
      });

      const result = await controller.confirm(user, dto);

      expect(mockService.confirm).toHaveBeenCalledTimes(1);
      expect(mockService.confirm).toHaveBeenCalledWith('user-1', dto.coinIds, [], [], []);
      expect(result).toBe(serviceResult);
    });

    it('passes dto.grades through to the service', async () => {
      mockService.confirm.mockResolvedValue({ requested: 2, created: 2, alreadyOwned: 0 });
      const grades = [
        { coinId: UUID_A, grade: 'VF' as const },
        { coinId: UUID_B, grade: 'UNC' as const },
      ];
      const dto = Object.assign(new ConfirmImportDto(), { coinIds: [UUID_A, UUID_B], grades });

      await controller.confirm(user, dto);

      expect(mockService.confirm).toHaveBeenCalledWith('user-1', [UUID_A, UUID_B], grades, [], []);
    });

    it('passes an explicit empty grades array as an empty array', async () => {
      mockService.confirm.mockResolvedValue({ requested: 1, created: 1, alreadyOwned: 0 });
      const dto = Object.assign(new ConfirmImportDto(), { coinIds: [UUID_A], grades: [] });
      await controller.confirm(user, dto);
      expect(mockService.confirm).toHaveBeenCalledWith('user-1', [UUID_A], [], [], []);
    });

    it('passes dto.submissions through to the service, also with an empty coinIds list', async () => {
      mockService.confirm.mockResolvedValue({ requested: 0, created: 0, alreadyOwned: 0 });
      const submissions = [
        { line: 2, country: 'France', denomination: '1 Franc', year: 1960, mintMark: '', variety: '' },
        { line: 3, country: 'Germany', denomination: '1 Mark', year: 1950, mintMark: 'J', variety: '', grade: 'VF' as const },
      ];
      const dto = Object.assign(new ConfirmImportDto(), { coinIds: [], submissions });

      await controller.confirm(user, dto);

      expect(mockService.confirm).toHaveBeenCalledWith('user-1', [], [], submissions, []);
    });

    it('passes dto.details as the fifth argument', async () => {
      mockService.confirm.mockResolvedValue({ requested: 2, created: 2, alreadyOwned: 0 });
      const details = [
        { coinId: UUID_A, quantity: 3 },
        { coinId: UUID_B, pricePaid: '5.00', currency: 'EUR' as const, note: 'x' },
      ];
      const dto = Object.assign(new ConfirmImportDto(), { coinIds: [UUID_A, UUID_B], details });

      await controller.confirm(user, dto);

      expect(mockService.confirm).toHaveBeenCalledWith('user-1', [UUID_A, UUID_B], [], [], details);
    });

    it('passes a different details list when the dto carries a different one', async () => {
      mockService.confirm.mockResolvedValue({});
      const dto = Object.assign(new ConfirmImportDto(), { coinIds: [UUID_B], details: [{ coinId: UUID_B, quantity: 9 }] });

      await controller.confirm(user, dto);

      expect(mockService.confirm.mock.calls[0][4]).toEqual([{ coinId: UUID_B, quantity: 9 }]);
    });

    it('uses the userId of the authenticated user, not a value from the body', async () => {
      mockService.confirm.mockResolvedValue({ requested: 1, created: 1, alreadyOwned: 0 });
      const dto = Object.assign(new ConfirmImportDto(), { coinIds: [UUID_A] });
      await controller.confirm({ userId: 'user-77', email: 'c@example.com' }, dto);
      expect(mockService.confirm).toHaveBeenCalledWith('user-77', dto.coinIds, [], [], []);
    });

    it('propagates service errors such as IMPORT_INVALID_GRADES', async () => {
      mockService.confirm.mockRejectedValue(new Error('IMPORT_INVALID_GRADES'));
      const dto = Object.assign(new ConfirmImportDto(), { coinIds: [UUID_A] });
      await expect(controller.confirm(user, dto)).rejects.toThrow('IMPORT_INVALID_GRADES');
    });
  });
});
