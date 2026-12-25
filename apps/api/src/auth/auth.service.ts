import { BadRequestException, ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { AccountSignInMethods } from '@coin-collector/shared';
import { Prisma, Role } from '../generated/prisma/client';
import * as bcrypt from 'bcrypt';
import { PublicCacheService } from '../public-cache/public-cache.service';
import { PrismaService } from '../prisma/prisma.service';
import { ChangePasswordDto } from './dto/change-password.dto';
import { DeleteAccountDto } from './dto/delete-account.dto';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { TokenService } from './token.service';

export const BCRYPT_COST = 10;

export interface RegisteredUser {
  id: string;
  email: string;
  createdAt: Date;
}

// GET /auth/me shape: the registered user plus their role, so the web app can decide
// whether to show admin-only navigation. Authorization itself never trusts this value;
// RolesGuard re-reads the role from the database on every admin request. hasPassword and
// providers tell the web app how the account can sign in (Settings' "Set a password" mode).
export interface CurrentUserResponse extends RegisteredUser, AccountSignInMethods {
  role: Role;
}

export interface LoginResponse {
  accessToken: string;
}

// Internal to the auth module — carries the raw refresh token the controller needs to set
// as a cookie, without it ever reaching the public LoginResponse JSON shape.
export interface LoginResult extends LoginResponse {
  refreshToken: string;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly tokenService: TokenService,
    private readonly cache: PublicCacheService,
  ) {}

  async register(dto: RegisterDto): Promise<RegisteredUser> {
    const passwordHash = await bcrypt.hash(dto.password, BCRYPT_COST);

    try {
      return await this.prisma.user.create({
        data: { email: dto.email, passwordHash },
        select: { id: true, email: true, createdAt: true },
      });
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        throw new ConflictException('Email is already registered');
      }
      throw err;
    }
  }

  async login(dto: LoginDto): Promise<LoginResult> {
    const user = await this.prisma.user.findUnique({ where: { email: dto.email } });
    // A Google-only account (null passwordHash) gets the same generic error as a wrong password,
    // so the endpoint can't be used to tell such accounts apart; bcrypt never sees a null hash.
    if (!user || user.passwordHash === null || !(await bcrypt.compare(dto.password, user.passwordHash))) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const accessToken = await this.jwtService.signAsync({ sub: user.id, email: user.email });
    const { rawToken: refreshToken } = await this.tokenService.issue(user.id);
    return { accessToken, refreshToken };
  }

  // POST /auth/refresh (backlog_password-management.md Step 2, task 2.5). The "missing
  // cookie" 401 is checked here, before ever calling TokenService.rotate — mirrors how
  // changePassword's validation already lives in the service, not the controller.
  async refresh(rawRefreshToken?: string): Promise<LoginResult> {
    if (!rawRefreshToken) {
      throw new UnauthorizedException('No refresh token cookie');
    }

    const rotated = await this.tokenService.rotate(rawRefreshToken);
    const accessToken = await this.jwtService.signAsync({ sub: rotated.userId, email: rotated.email });
    return { accessToken, refreshToken: rotated.rawToken };
  }

  // POST /auth/logout (backlog_password-management.md Step 2, task 2.6). Never throws —
  // a missing/unknown cookie is a silent no-op, which is what makes logout idempotent.
  async logout(rawRefreshToken?: string): Promise<void> {
    if (rawRefreshToken) {
      await this.tokenService.revokeOne(rawRefreshToken);
    }
  }

  // GET /auth/me (backlog_password-management.md Step 0, decision 10). `select` excludes
  // passwordHash at the query level — same defense-in-depth reasoning CatalogService's
  // submittedByUserId omission follows — never rely on the controller alone to keep a
  // sensitive field out of the response.
  // hasPassword comes from a separate count query, so the hash itself is never selected.
  async me(userId: string): Promise<CurrentUserResponse> {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { id: true, email: true, createdAt: true, role: true, identities: { select: { provider: true } } },
    });
    const withPassword = await this.prisma.user.count({ where: { id: userId, passwordHash: { not: null } } });
    return {
      id: user.id,
      email: user.email,
      createdAt: user.createdAt,
      role: user.role,
      hasPassword: withPassword > 0,
      providers: [...new Set(user.identities.map((identity) => identity.provider))],
    };
  }

  // PATCH /auth/password (backlog_password-management.md Step 1, task 1.1). Retrofitted in
  // Step 2 (task 2.7) to also revoke every other active session on a successful change,
  // now that the refresh-token table this needs actually exists — Step 1 shipped without it
  // on purpose (decision 3).
  async changePassword(userId: string, dto: ChangePasswordDto): Promise<void> {
    // A Google-only account (null passwordHash) sets its first password without a current one.
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    if (user.passwordHash !== null) {
      if (dto.currentPassword === undefined) {
        throw new BadRequestException('currentPassword must be a string');
      }
      const isCurrentPasswordValid = await bcrypt.compare(dto.currentPassword, user.passwordHash);
      if (!isCurrentPasswordValid) {
        throw new UnauthorizedException('Current password is incorrect');
      }
    }

    const passwordHash = await bcrypt.hash(dto.newPassword, BCRYPT_COST);
    await this.prisma.user.update({ where: { id: userId }, data: { passwordHash } });
    await this.tokenService.revokeAllForUser(userId);
  }

  // DELETE /auth/account. The password check runs before the transaction opens, so a wrong
  // password changes nothing. UserSet.user and Ownership.user have no onDelete rule
  // (Restrict), so those rows are deleted explicitly first. Everything else is handled by the
  // schema: UserSetCoin, RefreshToken, PasswordResetToken, UserIdentity and Feedback cascade;
  // Coin.submittedByUserId and other users' UserSet.clonedFromUserSetId are SetNull.
  // A Google-only account (null passwordHash) confirms with its email instead of a password.
  async deleteAccount(userId: string, dto: DeleteAccountDto): Promise<void> {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    if (user.passwordHash === null) {
      const matches =
        typeof dto.confirmEmail === 'string' && dto.confirmEmail.trim().toLowerCase() === user.email.toLowerCase();
      if (!matches) {
        throw new UnauthorizedException('Email does not match');
      }
    } else {
      if (!dto.password) {
        throw new UnauthorizedException('Password is incorrect');
      }
      const isPasswordValid = await bcrypt.compare(dto.password, user.passwordHash);
      if (!isPasswordValid) {
        throw new UnauthorizedException('Password is incorrect');
      }
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.ownership.deleteMany({ where: { userId } });
      await tx.userSet.deleteMany({ where: { userId } });
      await tx.user.delete({ where: { id: userId } });
    });
    // The user's sets are gone, and their clones' origin changed (SetNull).
    this.cache.invalidate('user-sets');
  }
}
