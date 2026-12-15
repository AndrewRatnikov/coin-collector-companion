/**
 * Tests for: ReportsController and AdminReportsController
 * Contract source: runs/run_20261215_071823/plan.md § Approach › API and § Interface Contract → API module
 * Covers criteria: #2, #3, #4, #5, #6 (from prd.md): route, guard and throttle metadata, and delegation
 *
 * CONTRACT_GAP: none.
 *
 * ReportsService is mocked; RolesGuard is overridden with an allow-all stub so delegation can be tested without a
 * database. The class-level @Roles('admin') + @UseGuards(RolesGuard) wiring and the route paths and methods are
 * asserted through Nest's reflected metadata. Throttle metadata is read with the same keys as rate-limits.spec.ts.
 */

import { GUARDS_METADATA } from '@nestjs/common/constants';
import { Reflector } from '@nestjs/core';
import { Test, TestingModule } from '@nestjs/testing';
import { IS_PUBLIC_KEY } from '../auth/decorators/public.decorator';
import { ROLES_KEY } from '../auth/decorators/roles.decorator';
import { RolesGuard } from '../auth/guards/roles.guard';
import type { AuthenticatedUser } from '../auth/strategies/jwt.strategy';
import { AdminReportsController } from './admin-reports.controller';
import { CreateDataReportDto } from './dto/create-data-report.dto';
import { FindAdminReportsQueryDto } from './dto/find-admin-reports-query.dto';
import { FindMyReportsQueryDto } from './dto/find-my-reports-query.dto';
import { ResolveDataReportDto } from './dto/resolve-data-report.dto';
import { ReportsController } from './reports.controller';
import { ReportsService } from './reports.service';

const COIN_ID = '3fa85f64-5717-4562-b3fc-2c963f66afa6';
const OTHER_COIN_ID = '9b2f1c3e-6a47-4d8e-8f10-2c5d7e9a1b34';
const REPORT_ID = '7e57ca70-0000-4000-8000-000000000001';

// RequestMethod: GET 0, POST 1, PUT 2, DELETE 3, PATCH 4
const GET = 0;
const POST = 1;
const PATCH = 4;

const user: AuthenticatedUser = { userId: 'user-1', email: 'a@example.com' };
const admin: AuthenticatedUser = { userId: 'admin-1', email: 'admin@example.com' };

describe('ReportsController', () => {
  let controller: ReportsController;
  let mockService: { create: jest.Mock; findMine: jest.Mock };

  beforeEach(async () => {
    mockService = { create: jest.fn(), findMine: jest.fn() };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [ReportsController],
      providers: [{ provide: ReportsService, useValue: mockService }],
    }).compile();

    controller = module.get(ReportsController);
  });

  describe('routes', () => {
    it('serves POST catalog/:id/reports', () => {
      expect(Reflect.getMetadata('path', ReportsController.prototype.create)).toBe('catalog/:id/reports');
      expect(Reflect.getMetadata('method', ReportsController.prototype.create)).toBe(POST);
    });

    it('serves GET reports/mine', () => {
      expect(Reflect.getMetadata('path', ReportsController.prototype.findMine)).toBe('reports/mine');
      expect(Reflect.getMetadata('method', ReportsController.prototype.findMine)).toBe(GET);
    });

    it('leaves the default 201 for create (no @HttpCode override)', () => {
      expect(Reflect.getMetadata('__httpCode__', ReportsController.prototype.create)).toBeUndefined();
    });

    it('requires a signed-in user on both routes (neither is @Public)', () => {
      const reflector = new Reflector();
      expect(reflector.get<boolean>(IS_PUBLIC_KEY, ReportsController.prototype.create)).toBeFalsy();
      expect(reflector.get<boolean>(IS_PUBLIC_KEY, ReportsController.prototype.findMine)).toBeFalsy();
    });
  });

  describe('throttle (R12)', () => {
    it('allows 5 creates per hour', () => {
      expect(Reflect.getMetadata('THROTTLER:LIMITdefault', ReportsController.prototype.create)).toBe(5);
      expect(Reflect.getMetadata('THROTTLER:TTLdefault', ReportsController.prototype.create)).toBe(3_600_000);
    });

    it('does not throttle reading your reports', () => {
      expect(Reflect.getMetadata('THROTTLER:LIMITdefault', ReportsController.prototype.findMine)).toBeUndefined();
      expect(Reflect.getMetadata('THROTTLER:TTLdefault', ReportsController.prototype.findMine)).toBeUndefined();
    });
  });

  describe('create', () => {
    it('passes user.userId, the coin id and the dto to the service and returns its result unchanged', async () => {
      const dto = Object.assign(new CreateDataReportDto(), { category: 'mintage' as const, suggestedValue: '1000' });
      const expected = { id: REPORT_ID, status: 'open' };
      mockService.create.mockResolvedValue(expected);

      const result = await controller.create(user, COIN_ID, dto);

      expect(mockService.create).toHaveBeenCalledWith('user-1', COIN_ID, dto);
      expect(result).toBe(expected);
    });

    it('forwards a different coin id and user (not fixed arguments)', async () => {
      const dto = Object.assign(new CreateDataReportDto(), { category: 'photo' as const });
      mockService.create.mockResolvedValue({});

      await controller.create({ userId: 'user-2', email: 'b@example.com' }, OTHER_COIN_ID, dto);

      expect(mockService.create).toHaveBeenCalledWith('user-2', OTHER_COIN_ID, dto);
      expect(mockService.create).not.toHaveBeenCalledWith('user-1', COIN_ID, dto);
    });

    it('propagates a rejection from the service', async () => {
      mockService.create.mockRejectedValue(new Error('boom'));

      await expect(
        controller.create(user, COIN_ID, Object.assign(new CreateDataReportDto(), { category: 'year' as const })),
      ).rejects.toThrow('boom');
    });
  });

  describe('findMine', () => {
    it('lists the caller reports, narrowed by coinId when given', async () => {
      const rows = [{ id: REPORT_ID }];
      mockService.findMine.mockResolvedValue(rows);

      const narrowed = await controller.findMine(
        user,
        Object.assign(new FindMyReportsQueryDto(), { coinId: COIN_ID }),
      );
      const all = await controller.findMine(user, new FindMyReportsQueryDto());

      expect(narrowed).toBe(rows);
      expect(all).toBe(rows);
      expect(mockService.findMine).toHaveBeenNthCalledWith(1, 'user-1', COIN_ID);
      expect(mockService.findMine).toHaveBeenNthCalledWith(2, 'user-1', undefined);
    });
  });
});

describe('AdminReportsController', () => {
  let controller: AdminReportsController;
  let mockService: { findForAdmin: jest.Mock; openCount: jest.Mock; resolve: jest.Mock };

  beforeEach(async () => {
    mockService = { findForAdmin: jest.fn(), openCount: jest.fn(), resolve: jest.fn() };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [AdminReportsController],
      providers: [{ provide: ReportsService, useValue: mockService }],
    })
      .overrideGuard(RolesGuard)
      .useValue({ canActivate: () => true })
      .compile();

    controller = module.get(AdminReportsController);
  });

  describe('access control wiring', () => {
    it('declares @Roles("admin") at class level', () => {
      expect(Reflect.getMetadata(ROLES_KEY, AdminReportsController)).toEqual(['admin']);
    });

    it('applies RolesGuard at class level', () => {
      const guards = Reflect.getMetadata(GUARDS_METADATA, AdminReportsController) as unknown[];
      expect(guards).toContain(RolesGuard);
    });

    it('lives under admin/reports', () => {
      expect(Reflect.getMetadata('path', AdminReportsController)).toBe('admin/reports');
    });

    it('is not public', () => {
      const reflector = new Reflector();
      expect(reflector.get<boolean>(IS_PUBLIC_KEY, AdminReportsController)).toBeFalsy();
    });
  });

  describe('routes', () => {
    it('serves GET admin/reports, GET open-count and PATCH :id', () => {
      expect(Reflect.getMetadata('method', AdminReportsController.prototype.findAll)).toBe(GET);
      expect(Reflect.getMetadata('method', AdminReportsController.prototype.openCount)).toBe(GET);
      expect(Reflect.getMetadata('path', AdminReportsController.prototype.openCount)).toBe('open-count');
      expect(Reflect.getMetadata('method', AdminReportsController.prototype.resolve)).toBe(PATCH);
      expect(Reflect.getMetadata('path', AdminReportsController.prototype.resolve)).toBe(':id');
    });

    it('answers PATCH with the default 200 (no @HttpCode override)', () => {
      expect(Reflect.getMetadata('__httpCode__', AdminReportsController.prototype.resolve)).toBeUndefined();
    });

    it('does not throttle any admin route (R12)', () => {
      for (const handler of [
        AdminReportsController.prototype.findAll,
        AdminReportsController.prototype.openCount,
        AdminReportsController.prototype.resolve,
      ]) {
        expect(Reflect.getMetadata('THROTTLER:LIMITdefault', handler)).toBeUndefined();
      }
    });
  });

  describe('delegation', () => {
    it('findAll passes the query through and returns the result unchanged', async () => {
      const query = Object.assign(new FindAdminReportsQueryDto(), { status: 'fixed' as const, category: 'year' as const });
      const expected = { openCount: 1, total: 2, truncated: false, groups: [] };
      mockService.findForAdmin.mockResolvedValue(expected);

      const result = await controller.findAll(query);

      expect(mockService.findForAdmin).toHaveBeenCalledWith(query);
      expect(result).toBe(expected);
    });

    it('openCount returns the service result', async () => {
      mockService.openCount.mockResolvedValue({ open: 4 });

      await expect(controller.openCount()).resolves.toEqual({ open: 4 });
    });

    it('resolve passes the report id, the admin user id and the dto', async () => {
      const dto = Object.assign(new ResolveDataReportDto(), { status: 'fixed' as const, reply: 'Done' });
      const expected = { id: REPORT_ID, status: 'fixed' };
      mockService.resolve.mockResolvedValue(expected);

      const result = await controller.resolve(admin, REPORT_ID, dto);

      expect(mockService.resolve).toHaveBeenCalledWith(REPORT_ID, 'admin-1', dto);
      expect(result).toBe(expected);
    });

    it('resolve forwards a different id and admin (not fixed arguments)', async () => {
      const dto = Object.assign(new ResolveDataReportDto(), { status: 'open' as const });
      mockService.resolve.mockResolvedValue({});

      await controller.resolve({ userId: 'admin-2', email: 'two@example.com' }, 'other-id', dto);

      expect(mockService.resolve).toHaveBeenCalledWith('other-id', 'admin-2', dto);
      expect(mockService.resolve).not.toHaveBeenCalledWith(REPORT_ID, 'admin-1', dto);
    });

    it('resolve propagates a rejection from the service', async () => {
      mockService.resolve.mockRejectedValue(new Error('boom'));

      await expect(
        controller.resolve(admin, REPORT_ID, Object.assign(new ResolveDataReportDto(), { status: 'fixed' as const })),
      ).rejects.toThrow('boom');
    });
  });
});
