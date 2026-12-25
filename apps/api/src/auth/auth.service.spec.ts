/**
 * Tests for: AuthService.me, AuthService.changePassword
 * Contract source: runs/run_20260802_172836/plan.md § Interface Contract → Service: AuthService (MODIFY)
 *                   runs/run_20260802_183303/plan.md § Interface Contract → Service: AuthService (MODIFY)
 *                   runs/run_20260802_221803/plan.md § Interface Contract → Module: apps/api/src/auth/auth.service.ts (MODIFY)
 *                   runs/run_20261001_214421/plan.md § Interface Contract → Service: AuthService.deleteAccount (MODIFY)
 *                   runs/run_20261001_224939/plan.md § Interface Contract → Service: AuthService.me (MODIFY)
 *                   runs/run_20261202_211025/plan.md § Interface Contract → Service changes: AuthService (MODIFY)
 * Covers criteria: #2, #3 (from run_20260802_172836's prd.md), #2, #3, #4 (from run_20260802_183303's prd.md),
 *                  #4, #5, #6, #7, #8 (from run_20260802_221803's prd.md),
 *                  #2, #3, #16 (from run_20261001_214421's prd.md),
 *                  #5 (from run_20261001_224939's prd.md),
 *                  #6, #16, #17 (from run_20261202_211025's prd.md)
 *
 * CONTRACT_GAP: none.
 *
 * PrismaService is mocked entirely (user.findUniqueOrThrow, user.update, user.findUnique,
 * user.count) — no real DB or network call, following catalog.service.spec.ts's established
 * `useValue` mock convention.
 *
 * run_20260802_183303: adds a file-level `jest.mock('bcrypt')` (not needed by the existing
 * `me` tests, which never call bcrypt, so this addition is safe/inert for them) to control
 * `bcrypt.compare`/`bcrypt.hash` deterministically without a real hash computation, plus
 * `changePassword` coverage (new describe block below). The `me` describe block above is
 * carried over byte-identical from run_20260802_172836.
 *
 * run_20260802_221803: adds `TokenService` as a third mocked provider (needed by `login`,
 * `refresh`, `logout`, and the retrofitted `changePassword`) and `user.findUnique` to the
 * Prisma mock (needed by `login`, which looks up by email rather than id) — neither is used
 * by the existing `me` tests, safe/inert for them. New describe blocks for `login`, `refresh`,
 * `logout`, and an extended `changePassword` revocation assertion are added below. Every
 * existing `me`/`changePassword` `it` block is carried over byte-identical.
 *
 * run_20261001_214421: adds `$transaction` to the Prisma mock (interactive form: invokes the
 * callback with `mockTx`, a SEPARATE object from `mockPrismaService`, so the tests prove the
 * deletes run on `tx`) and a new `deleteAccount` describe block. Existing blocks are untouched.
 *
 * run_20261001_224939: `me` now also selects `role` (criterion #5). The two `me` tests below are
 * updated for the new select/shape (an expected change, not a regression) and a role-specific
 * test is added. Every other block is untouched.
 *
 * run_20261202_211025: `me` now also selects `identities` and counts rows with a non-null
 * passwordHash (a separate `user.count`, so the hash is never selected), returning `hasPassword`
 * and `providers`. The `me` tests are updated for that (an expected change). New describe blocks
 * cover the null-passwordHash branches of login, changePassword and deleteAccount; every other
 * existing test is carried over unchanged. `user.count` is added to the Prisma mock.
 */

import { PublicCacheService } from '../public-cache/public-cache.service';
import { publicCacheForTests } from '../public-cache/testing';
import { Test, TestingModule } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import { BadRequestException, UnauthorizedException } from '@nestjs/common';
import * as bcrypt from 'bcrypt';
import { AuthService } from './auth.service';
import { PrismaService } from '../prisma/prisma.service';
import { TokenService } from './token.service';
import type { ChangePasswordDto } from './dto/change-password.dto';
import type { DeleteAccountDto } from './dto/delete-account.dto';
import type { LoginDto } from './dto/login.dto';

jest.mock('bcrypt');
const mockedBcrypt = bcrypt as jest.Mocked<typeof bcrypt>;

describe('AuthService', () => {
  let service: AuthService;
  let mockPrismaService: {
    user: {
      findUniqueOrThrow: jest.Mock;
      update: jest.Mock;
      findUnique: jest.Mock;
      count: jest.Mock;
    };
    $transaction: jest.Mock;
  };
  let mockTx: {
    ownership: { deleteMany: jest.Mock };
    userSet: { deleteMany: jest.Mock };
    user: { delete: jest.Mock };
    coin: { updateMany: jest.Mock; update: jest.Mock; deleteMany: jest.Mock };
  };
  let mockJwtService: {
    signAsync: jest.Mock;
  };
  let mockTokenService: {
    issue: jest.Mock;
    rotate: jest.Mock;
    revokeAllForUser: jest.Mock;
    revokeOne: jest.Mock;
  };

  beforeEach(async () => {
    mockTx = {
      ownership: { deleteMany: jest.fn().mockResolvedValue({ count: 0 }) },
      userSet: { deleteMany: jest.fn().mockResolvedValue({ count: 0 }) },
      user: { delete: jest.fn().mockResolvedValue({}) },
      coin: { updateMany: jest.fn(), update: jest.fn(), deleteMany: jest.fn() },
    };
    mockPrismaService = {
      user: {
        findUniqueOrThrow: jest.fn(),
        update: jest.fn(),
        findUnique: jest.fn(),
        count: jest.fn().mockResolvedValue(1),
      },
      $transaction: jest.fn((cb: (tx: typeof mockTx) => Promise<unknown>) => cb(mockTx)),
    };
    mockJwtService = {
      signAsync: jest.fn(),
    };
    mockTokenService = {
      issue: jest.fn(),
      rotate: jest.fn(),
      revokeAllForUser: jest.fn(),
      revokeOne: jest.fn(),
    };
    mockedBcrypt.compare.mockReset();
    mockedBcrypt.hash.mockReset();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: PrismaService, useValue: mockPrismaService },
        { provide: PublicCacheService, useValue: publicCacheForTests(mockPrismaService) },
        { provide: JwtService, useValue: mockJwtService },
        { provide: TokenService, useValue: mockTokenService },
      ],
    }).compile();

    service = module.get(AuthService);
  });

  describe('me (criteria #2, #3 from run_20260802_172836; #5 from run_20261001_224939; #6, #16 from run_20261202_211025)', () => {
    it('looks up the user by id and selects id/email/createdAt/role/identities (never passwordHash)', async () => {
      const userId = '3fa85f64-5717-4562-b3fc-2c963f66afa6';
      mockPrismaService.user.findUniqueOrThrow.mockResolvedValue({
        id: userId,
        email: 'collector@example.com',
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
        role: 'user',
        identities: [],
      });

      await service.me(userId);

      expect(mockPrismaService.user.findUniqueOrThrow).toHaveBeenCalledWith({
        where: { id: userId },
        select: { id: true, email: true, createdAt: true, role: true, identities: { select: { provider: true } } },
      });
      const callArgs = mockPrismaService.user.findUniqueOrThrow.mock.calls[0][0];
      expect(callArgs.select).not.toHaveProperty('passwordHash');
    });

    it('computes hasPassword with a count query that never selects the hash', async () => {
      const userId = '3fa85f64-5717-4562-b3fc-2c963f66afa6';
      mockPrismaService.user.findUniqueOrThrow.mockResolvedValue({
        id: userId,
        email: 'collector@example.com',
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
        role: 'user',
        identities: [],
      });

      await service.me(userId);

      expect(mockPrismaService.user.count).toHaveBeenCalledWith({ where: { id: userId, passwordHash: { not: null } } });
    });

    it('returns the resolved user with hasPassword, providers, and no passwordHash or identities key', async () => {
      const userId = '3fa85f64-5717-4562-b3fc-2c963f66afa6';
      const createdAt = new Date('2026-01-01T00:00:00.000Z');
      mockPrismaService.user.findUniqueOrThrow.mockResolvedValue({
        id: userId,
        email: 'collector@example.com',
        createdAt,
        role: 'user',
        identities: [],
      });
      mockPrismaService.user.count.mockResolvedValue(1);

      const result = await service.me(userId);

      expect(result).toEqual({
        id: userId,
        email: 'collector@example.com',
        createdAt,
        role: 'user',
        hasPassword: true,
        providers: [],
      });
      expect(result).not.toHaveProperty('passwordHash');
      expect(result).not.toHaveProperty('identities');
    });

    it('returns hasPassword false and providers ["google"] for a Google-only account', async () => {
      const userId = '3fa85f64-5717-4562-b3fc-2c963f66afa6';
      mockPrismaService.user.findUniqueOrThrow.mockResolvedValue({
        id: userId,
        email: 'collector@example.com',
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
        role: 'user',
        identities: [{ provider: 'google' }],
      });
      mockPrismaService.user.count.mockResolvedValue(0);

      const result = await service.me(userId);

      expect(result.hasPassword).toBe(false);
      expect(result.providers).toEqual(['google']);
    });

    it('returns hasPassword true with providers ["google"] once a Google user has set a password, and de-duplicates providers', async () => {
      const userId = '3fa85f64-5717-4562-b3fc-2c963f66afa6';
      mockPrismaService.user.findUniqueOrThrow.mockResolvedValue({
        id: userId,
        email: 'collector@example.com',
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
        role: 'user',
        identities: [{ provider: 'google' }, { provider: 'google' }],
      });
      mockPrismaService.user.count.mockResolvedValue(1);

      const result = await service.me(userId);

      expect(result.hasPassword).toBe(true);
      expect(result.providers).toEqual(['google']);
    });

    it('returns the role as stored: "admin" for an admin and "user" for a plain user', async () => {
      const userId = '3fa85f64-5717-4562-b3fc-2c963f66afa6';
      const base = {
        id: userId,
        email: 'collector@example.com',
        createdAt: new Date('2026-01-01T00:00:00.000Z'),
        identities: [],
      };

      mockPrismaService.user.findUniqueOrThrow.mockResolvedValueOnce({ ...base, role: 'admin' });
      const admin = await service.me(userId);

      mockPrismaService.user.findUniqueOrThrow.mockResolvedValueOnce({ ...base, role: 'user' });
      const plain = await service.me(userId);

      expect(admin.role).toBe('admin');
      expect(plain.role).toBe('user');
    });
  });

  describe('changePassword (criteria #2, #3, #4 from run_20260802_183303)', () => {
    const userId = '3fa85f64-5717-4562-b3fc-2c963f66afa6';
    const dto: ChangePasswordDto = { currentPassword: 'oldpassword123', newPassword: 'newpassword123' } as ChangePasswordDto;

    it('rejects with UnauthorizedException and performs no write when currentPassword is wrong', async () => {
      mockPrismaService.user.findUniqueOrThrow.mockResolvedValue({
        id: userId,
        email: 'collector@example.com',
        passwordHash: 'stored-hash',
      });
      mockedBcrypt.compare.mockResolvedValue(false as never);

      await expect(service.changePassword(userId, dto)).rejects.toThrow(UnauthorizedException);

      expect(mockedBcrypt.compare).toHaveBeenCalledWith(dto.currentPassword, 'stored-hash');
      expect(mockPrismaService.user.update).not.toHaveBeenCalled();
    });

    it('hashes and persists the new password when currentPassword is correct', async () => {
      mockPrismaService.user.findUniqueOrThrow.mockResolvedValue({
        id: userId,
        email: 'collector@example.com',
        passwordHash: 'stored-hash',
      });
      mockedBcrypt.compare.mockResolvedValue(true as never);
      mockedBcrypt.hash.mockResolvedValue('new-hashed-password' as never);

      await service.changePassword(userId, dto);

      expect(mockedBcrypt.hash).toHaveBeenCalledWith(dto.newPassword, 10);
      expect(mockPrismaService.user.update).toHaveBeenCalledWith({
        where: { id: userId },
        data: { passwordHash: 'new-hashed-password' },
      });
    });

    it('looks up the user by id before comparing the current password', async () => {
      mockPrismaService.user.findUniqueOrThrow.mockResolvedValue({
        id: userId,
        email: 'collector@example.com',
        passwordHash: 'stored-hash',
      });
      mockedBcrypt.compare.mockResolvedValue(true as never);
      mockedBcrypt.hash.mockResolvedValue('new-hashed-password' as never);

      await service.changePassword(userId, dto);

      expect(mockPrismaService.user.findUniqueOrThrow).toHaveBeenCalledWith({ where: { id: userId } });
    });
  });

  describe('changePassword — session revocation retrofit (criterion #7 from run_20260802_221803)', () => {
    const userId = '3fa85f64-5717-4562-b3fc-2c963f66afa6';
    const dto: ChangePasswordDto = { currentPassword: 'oldpassword123', newPassword: 'newpassword123' } as ChangePasswordDto;

    it('calls tokenService.revokeAllForUser after a successful password change', async () => {
      mockPrismaService.user.findUniqueOrThrow.mockResolvedValue({
        id: userId,
        email: 'collector@example.com',
        passwordHash: 'stored-hash',
      });
      mockedBcrypt.compare.mockResolvedValue(true as never);
      mockedBcrypt.hash.mockResolvedValue('new-hashed-password' as never);

      await service.changePassword(userId, dto);

      expect(mockTokenService.revokeAllForUser).toHaveBeenCalledWith(userId);
    });

    it('does NOT call tokenService.revokeAllForUser when currentPassword is wrong', async () => {
      mockPrismaService.user.findUniqueOrThrow.mockResolvedValue({
        id: userId,
        email: 'collector@example.com',
        passwordHash: 'stored-hash',
      });
      mockedBcrypt.compare.mockResolvedValue(false as never);

      await expect(service.changePassword(userId, dto)).rejects.toThrow(UnauthorizedException);

      expect(mockTokenService.revokeAllForUser).not.toHaveBeenCalled();
    });
  });

  describe('changePassword — accounts with and without a password (criterion #17 from run_20261202_211025)', () => {
    const userId = '3fa85f64-5717-4562-b3fc-2c963f66afa6';

    it('lets a null-passwordHash user set a first password without currentPassword and never calls bcrypt.compare', async () => {
      mockPrismaService.user.findUniqueOrThrow.mockResolvedValue({
        id: userId,
        email: 'collector@example.com',
        passwordHash: null,
      });
      mockedBcrypt.hash.mockResolvedValue('first-hash' as never);

      await service.changePassword(userId, { newPassword: 'newpassword123' } as ChangePasswordDto);

      expect(mockedBcrypt.compare).not.toHaveBeenCalled();
      expect(mockedBcrypt.hash).toHaveBeenCalledWith('newpassword123', 10);
      expect(mockPrismaService.user.update).toHaveBeenCalledWith({
        where: { id: userId },
        data: { passwordHash: 'first-hash' },
      });
      expect(mockTokenService.revokeAllForUser).toHaveBeenCalledWith(userId);
    });

    it('ignores a currentPassword supplied by a null-passwordHash user (no compare against null)', async () => {
      mockPrismaService.user.findUniqueOrThrow.mockResolvedValue({
        id: userId,
        email: 'collector@example.com',
        passwordHash: null,
      });
      mockedBcrypt.hash.mockResolvedValue('first-hash' as never);

      await service.changePassword(userId, {
        currentPassword: 'anything',
        newPassword: 'newpassword123',
      } as ChangePasswordDto);

      expect(mockedBcrypt.compare).not.toHaveBeenCalled();
      expect(mockPrismaService.user.update).toHaveBeenCalledTimes(1);
    });

    it('still requires currentPassword when a password hash exists: 400, no compare, no write', async () => {
      mockPrismaService.user.findUniqueOrThrow.mockResolvedValue({
        id: userId,
        email: 'collector@example.com',
        passwordHash: 'stored-hash',
      });

      await expect(service.changePassword(userId, { newPassword: 'newpassword123' } as ChangePasswordDto)).rejects.toThrow(
        BadRequestException,
      );

      expect(mockedBcrypt.compare).not.toHaveBeenCalled();
      expect(mockPrismaService.user.update).not.toHaveBeenCalled();
      expect(mockTokenService.revokeAllForUser).not.toHaveBeenCalled();
    });
  });

  describe('login (criteria #4, #8 from run_20260802_221803)', () => {
    const dto: LoginDto = { email: 'collector@example.com', password: 'correct-horse' } as LoginDto;

    it('returns accessToken + refreshToken on valid credentials', async () => {
      mockPrismaService.user.findUnique.mockResolvedValue({
        id: 'user-1',
        email: 'collector@example.com',
        passwordHash: 'stored-hash',
      });
      mockedBcrypt.compare.mockResolvedValue(true as never);
      mockJwtService.signAsync.mockResolvedValue('signed-access-token');
      mockTokenService.issue.mockResolvedValue({
        rawToken: 'raw-refresh-token',
        familyId: 'family-1',
        expiresAt: new Date('2026-08-22T00:00:00.000Z'),
      });

      const result = await service.login(dto);

      expect(result).toEqual({ accessToken: 'signed-access-token', refreshToken: 'raw-refresh-token' });
    });

    it('calls tokenService.issue with the authenticated user id', async () => {
      mockPrismaService.user.findUnique.mockResolvedValue({
        id: 'user-1',
        email: 'collector@example.com',
        passwordHash: 'stored-hash',
      });
      mockedBcrypt.compare.mockResolvedValue(true as never);
      mockJwtService.signAsync.mockResolvedValue('signed-access-token');
      mockTokenService.issue.mockResolvedValue({
        rawToken: 'raw-refresh-token',
        familyId: 'family-1',
        expiresAt: new Date('2026-08-22T00:00:00.000Z'),
      });

      await service.login(dto);

      expect(mockTokenService.issue).toHaveBeenCalledWith('user-1');
    });

    it('rejects with UnauthorizedException and never calls tokenService.issue on wrong credentials', async () => {
      mockPrismaService.user.findUnique.mockResolvedValue({
        id: 'user-1',
        email: 'collector@example.com',
        passwordHash: 'stored-hash',
      });
      mockedBcrypt.compare.mockResolvedValue(false as never);

      await expect(service.login(dto)).rejects.toThrow(UnauthorizedException);

      expect(mockTokenService.issue).not.toHaveBeenCalled();
    });

    it('rejects with UnauthorizedException when the user does not exist', async () => {
      mockPrismaService.user.findUnique.mockResolvedValue(null);

      await expect(service.login(dto)).rejects.toThrow(UnauthorizedException);

      expect(mockTokenService.issue).not.toHaveBeenCalled();
    });

    it('rejects a Google-only user (null passwordHash) with the same generic error as a wrong password, never calling bcrypt.compare', async () => {
      mockPrismaService.user.findUnique.mockResolvedValueOnce({
        id: 'user-2',
        email: 'collector@example.com',
        passwordHash: null,
      });
      const googleOnly = await service.login(dto).then(
        () => null,
        (e: unknown) => e,
      );

      mockPrismaService.user.findUnique.mockResolvedValueOnce({
        id: 'user-1',
        email: 'collector@example.com',
        passwordHash: 'stored-hash',
      });
      mockedBcrypt.compare.mockResolvedValueOnce(false as never);
      const wrongPassword = await service.login(dto).then(
        () => null,
        (e: unknown) => e,
      );

      expect(googleOnly).toBeInstanceOf(UnauthorizedException);
      expect(wrongPassword).toBeInstanceOf(UnauthorizedException);
      expect((googleOnly as UnauthorizedException).message).toBe('Invalid credentials');
      expect((googleOnly as UnauthorizedException).getResponse()).toEqual(
        (wrongPassword as UnauthorizedException).getResponse(),
      );
      // Only the wrong-password call reached bcrypt: the null-hash call must not have.
      expect(mockedBcrypt.compare).toHaveBeenCalledTimes(1);
      expect(mockTokenService.issue).not.toHaveBeenCalled();
    });
  });

  describe('refresh (criteria #5, #8 from run_20260802_221803)', () => {
    it('rejects with UnauthorizedException immediately when no cookie value is given, without calling tokenService.rotate', async () => {
      await expect(service.refresh(undefined)).rejects.toThrow(UnauthorizedException);

      expect(mockTokenService.rotate).not.toHaveBeenCalled();
    });

    it('rotates the token and mints a new access token from the rotated userId/email', async () => {
      mockTokenService.rotate.mockResolvedValue({
        userId: 'user-1',
        email: 'collector@example.com',
        rawToken: 'new-raw-refresh-token',
        familyId: 'family-1',
        expiresAt: new Date('2026-08-22T00:00:00.000Z'),
      });
      mockJwtService.signAsync.mockResolvedValue('new-signed-access-token');

      const result = await service.refresh('old-raw-refresh-token');

      expect(mockTokenService.rotate).toHaveBeenCalledWith('old-raw-refresh-token');
      expect(mockJwtService.signAsync).toHaveBeenCalledWith({ sub: 'user-1', email: 'collector@example.com' });
      expect(result).toEqual({ accessToken: 'new-signed-access-token', refreshToken: 'new-raw-refresh-token' });
    });

    it('propagates a rejection from tokenService.rotate (e.g. invalid/expired/reused token)', async () => {
      mockTokenService.rotate.mockRejectedValue(new UnauthorizedException('Invalid or expired refresh token'));

      await expect(service.refresh('bad-token')).rejects.toThrow(UnauthorizedException);
    });
  });

  describe('logout (criterion #6 from run_20260802_221803)', () => {
    it('calls tokenService.revokeOne when a refresh token is given', async () => {
      mockTokenService.revokeOne.mockResolvedValue(undefined);

      await service.logout('raw-refresh-token');

      expect(mockTokenService.revokeOne).toHaveBeenCalledWith('raw-refresh-token');
    });

    it('is a no-op and does not throw when no refresh token is given', async () => {
      await expect(service.logout(undefined)).resolves.toBeUndefined();

      expect(mockTokenService.revokeOne).not.toHaveBeenCalled();
    });
  });

  describe('deleteAccount (criteria #2, #3, #16 from run_20261001_214421)', () => {
    const userId = '3fa85f64-5717-4562-b3fc-2c963f66afa6';
    const otherUserId = '9b2f1c3e-6a47-4d8e-8f10-2c5d7e9a1b34';
    const dto: DeleteAccountDto = { password: 'correct-horse-battery' } as DeleteAccountDto;

    function stubUser(id: string = userId) {
      mockPrismaService.user.findUniqueOrThrow.mockResolvedValue({
        id,
        email: 'collector@example.com',
        passwordHash: 'stored-hash',
      });
    }

    it('looks up the user by id and compares the supplied password with the stored hash', async () => {
      stubUser();
      mockedBcrypt.compare.mockResolvedValue(true as never);

      await service.deleteAccount(userId, dto);

      expect(mockPrismaService.user.findUniqueOrThrow).toHaveBeenCalledWith({ where: { id: userId } });
      expect(mockedBcrypt.compare).toHaveBeenCalledWith(dto.password, 'stored-hash');
    });

    it('rejects with UnauthorizedException and never opens the transaction on a wrong password', async () => {
      stubUser();
      mockedBcrypt.compare.mockResolvedValue(false as never);

      await expect(service.deleteAccount(userId, { password: 'wrong-password' } as DeleteAccountDto)).rejects.toThrow(
        UnauthorizedException,
      );

      expect(mockPrismaService.$transaction).not.toHaveBeenCalled();
      expect(mockTx.ownership.deleteMany).not.toHaveBeenCalled();
      expect(mockTx.userSet.deleteMany).not.toHaveBeenCalled();
      expect(mockTx.user.delete).not.toHaveBeenCalled();
    });

    it('opens exactly one transaction on a correct password', async () => {
      stubUser();
      mockedBcrypt.compare.mockResolvedValue(true as never);

      await service.deleteAccount(userId, dto);

      expect(mockPrismaService.$transaction).toHaveBeenCalledTimes(1);
      expect(typeof mockPrismaService.$transaction.mock.calls[0][0]).toBe('function');
    });

    it('deletes ownerships, then user sets, then the user, all on the tx client', async () => {
      stubUser();
      mockedBcrypt.compare.mockResolvedValue(true as never);

      await service.deleteAccount(userId, dto);

      expect(mockTx.ownership.deleteMany).toHaveBeenCalledWith({ where: { userId } });
      expect(mockTx.userSet.deleteMany).toHaveBeenCalledWith({ where: { userId } });
      expect(mockTx.user.delete).toHaveBeenCalledWith({ where: { id: userId } });

      const ownershipOrder = mockTx.ownership.deleteMany.mock.invocationCallOrder[0];
      const userSetOrder = mockTx.userSet.deleteMany.mock.invocationCallOrder[0];
      const userOrder = mockTx.user.delete.mock.invocationCallOrder[0];
      expect(ownershipOrder).toBeLessThan(userSetOrder);
      expect(userSetOrder).toBeLessThan(userOrder);
    });

    it('scopes every delete to the id passed in (a different user id yields different where clauses)', async () => {
      stubUser(otherUserId);
      mockedBcrypt.compare.mockResolvedValue(true as never);

      await service.deleteAccount(otherUserId, dto);

      expect(mockTx.ownership.deleteMany).toHaveBeenCalledWith({ where: { userId: otherUserId } });
      expect(mockTx.userSet.deleteMany).toHaveBeenCalledWith({ where: { userId: otherUserId } });
      expect(mockTx.user.delete).toHaveBeenCalledWith({ where: { id: otherUserId } });
      expect(mockTx.user.delete).not.toHaveBeenCalledWith({ where: { id: userId } });
    });

    it('never touches tokenService and never writes coins', async () => {
      stubUser();
      mockedBcrypt.compare.mockResolvedValue(true as never);

      await service.deleteAccount(userId, dto);

      expect(mockTokenService.issue).not.toHaveBeenCalled();
      expect(mockTokenService.rotate).not.toHaveBeenCalled();
      expect(mockTokenService.revokeAllForUser).not.toHaveBeenCalled();
      expect(mockTokenService.revokeOne).not.toHaveBeenCalled();
      expect(mockTx.coin.updateMany).not.toHaveBeenCalled();
      expect(mockTx.coin.update).not.toHaveBeenCalled();
      expect(mockTx.coin.deleteMany).not.toHaveBeenCalled();
    });

    it('propagates a failure inside the transaction', async () => {
      stubUser();
      mockedBcrypt.compare.mockResolvedValue(true as never);
      mockTx.userSet.deleteMany.mockRejectedValue(new Error('db failure'));

      await expect(service.deleteAccount(userId, dto)).rejects.toThrow('db failure');

      expect(mockTx.user.delete).not.toHaveBeenCalled();
    });

    it('rejects a password account that sends no password with 401 "Password is incorrect" and never compares', async () => {
      stubUser();

      await expect(service.deleteAccount(userId, { confirmEmail: 'collector@example.com' } as DeleteAccountDto)).rejects.toThrow(
        'Password is incorrect',
      );

      expect(mockedBcrypt.compare).not.toHaveBeenCalled();
      expect(mockPrismaService.$transaction).not.toHaveBeenCalled();
    });
  });

  describe('deleteAccount — Google-only account, null passwordHash (criterion #17 from run_20261202_211025)', () => {
    const userId = '3fa85f64-5717-4562-b3fc-2c963f66afa6';
    const otherUserId = '9b2f1c3e-6a47-4d8e-8f10-2c5d7e9a1b34';

    function stubGoogleUser(id: string = userId, email = 'collector@example.com') {
      mockPrismaService.user.findUniqueOrThrow.mockResolvedValue({ id, email, passwordHash: null });
    }

    it('deletes when confirmEmail matches the account email, without ever calling bcrypt.compare', async () => {
      stubGoogleUser();

      await service.deleteAccount(userId, { confirmEmail: 'collector@example.com' } as DeleteAccountDto);

      expect(mockedBcrypt.compare).not.toHaveBeenCalled();
      expect(mockPrismaService.$transaction).toHaveBeenCalledTimes(1);
      expect(mockTx.user.delete).toHaveBeenCalledWith({ where: { id: userId } });
    });

    it('matches case-insensitively and ignores surrounding whitespace', async () => {
      stubGoogleUser();

      await service.deleteAccount(userId, { confirmEmail: '  Collector@EXAMPLE.com ' } as DeleteAccountDto);

      expect(mockTx.user.delete).toHaveBeenCalledWith({ where: { id: userId } });
    });

    it('rejects a different email with 401 "Email does not match" and deletes nothing', async () => {
      stubGoogleUser();

      await expect(
        service.deleteAccount(userId, { confirmEmail: 'someone-else@example.com' } as DeleteAccountDto),
      ).rejects.toThrow(UnauthorizedException);

      expect(mockPrismaService.$transaction).not.toHaveBeenCalled();
      expect(mockTx.user.delete).not.toHaveBeenCalled();
      expect(mockedBcrypt.compare).not.toHaveBeenCalled();
    });

    it('rejects a missing confirmEmail, and a password sent instead, with "Email does not match"', async () => {
      stubGoogleUser();

      await expect(service.deleteAccount(userId, {} as DeleteAccountDto)).rejects.toThrow('Email does not match');
      await expect(service.deleteAccount(userId, { password: 'anything-at-all' } as DeleteAccountDto)).rejects.toThrow(
        'Email does not match',
      );

      expect(mockedBcrypt.compare).not.toHaveBeenCalled();
      expect(mockPrismaService.$transaction).not.toHaveBeenCalled();
    });

    it('compares against the account email of the user in question (a different user needs a different email)', async () => {
      stubGoogleUser(otherUserId, 'other@example.com');

      await expect(
        service.deleteAccount(otherUserId, { confirmEmail: 'collector@example.com' } as DeleteAccountDto),
      ).rejects.toThrow(UnauthorizedException);

      await service.deleteAccount(otherUserId, { confirmEmail: 'other@example.com' } as DeleteAccountDto);
      expect(mockTx.user.delete).toHaveBeenCalledWith({ where: { id: otherUserId } });
    });
  });
});
