import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService, JwtSignOptions } from '@nestjs/jwt';
import type { Role } from '@prisma/client';
import { compare, hash } from 'bcrypt';
import { createHash, randomBytes } from 'node:crypto';
import { MailService } from '../mail/mail.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { JwtPayload } from './auth.types.js';
import type { ChangePasswordDto } from './dto/change-password.dto.js';
import type { LoginDto } from './dto/login.dto.js';

// bcrypt 72 byte porjonto dekhe, JWT er shuru shob token e same. tai refresh token e sha256 use kora hoyeche
const sha256 = (v: string) => createHash('sha256').update(v).digest('hex');

const MAX_FAILED_ATTEMPTS = 5;
const LOCK_MINUTES = 15;
const RESET_TOKEN_MINUTES = 30;

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly mail: MailService,
  ) {}

  async login(dto: LoginDto) {
    const user = await this.prisma.user.findUnique({ where: { email: dto.email.toLowerCase() } });

    if (user?.lockedUntil && user.lockedUntil > new Date()) {
      const mins = Math.ceil((user.lockedUntil.getTime() - Date.now()) / 60_000);
      throw new HttpException(
        `Account temporarily locked after too many failed attempts. Try again in ${mins} minute(s).`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const ok = !!user && (await compare(dto.password, user.passwordHash));
    if (!user || !ok) {
      if (user) await this.registerFailure(user.id, user.failedLoginAttempts);
      throw new UnauthorizedException('Invalid email or password');
    }
    if (!user.isActive) throw new UnauthorizedException('This account has been disabled');

    if (user.failedLoginAttempts > 0 || user.lockedUntil) {
      await this.prisma.user.update({
        where: { id: user.id },
        data: { failedLoginAttempts: 0, lockedUntil: null },
      });
    }

    const tokens = await this.issueTokens(user.id, user.email, user.role);
    return { ...tokens, user: this.publicUser(user) };
  }

  async refresh(refreshToken: string) {
    let payload: JwtPayload;
    try {
      payload = await this.jwt.verifyAsync<JwtPayload>(refreshToken, {
        secret: this.config.getOrThrow<string>('JWT_REFRESH_SECRET'),
      });
    } catch {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }

    const user = await this.prisma.user.findUnique({ where: { id: payload.sub } });
    if (!user?.refreshTokenHash || user.refreshTokenHash !== sha256(refreshToken)) {
      throw new UnauthorizedException('Refresh token revoked');
    }
    if (!user.isActive) throw new UnauthorizedException('This account has been disabled');
    return this.issueTokens(user.id, user.email, user.role);
  }

  async logout(userId: string) {
    await this.prisma.user.update({ where: { id: userId }, data: { refreshTokenHash: null } });
  }

  async me(userId: string) {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    return this.publicUser(user);
  }

  async changePassword(userId: string, dto: ChangePasswordDto) {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id: userId } });
    if (!(await compare(dto.currentPassword, user.passwordHash))) {
      throw new BadRequestException('Current password is incorrect');
    }
    if (dto.currentPassword === dto.newPassword) {
      throw new BadRequestException('New password must be different from the current one');
    }
    await this.prisma.user.update({
      where: { id: userId },
      data: { passwordHash: await this.hashPassword(dto.newPassword), refreshTokenHash: null },
    });
    return { message: 'Password changed. Please log in again.' };
  }

  /** Always answers the same way so the endpoint can't be used to discover which emails exist. */
  async forgotPassword(email: string) {
    const user = await this.prisma.user.findUnique({ where: { email } });
    if (user?.isActive) {
      const token = randomBytes(32).toString('hex');
      await this.prisma.user.update({
        where: { id: user.id },
        data: {
          passwordResetHash: sha256(token),
          passwordResetExpires: new Date(Date.now() + RESET_TOKEN_MINUTES * 60_000),
        },
      });
      const link = `${this.mail.clientUrl()}/reset-password?token=${token}`;
      this.mail.send(
        user.email,
        'Reset your Doctor Tracker password',
        `Open this link within ${RESET_TOKEN_MINUTES} minutes to choose a new password:\n${link}`,
      );
    }
    return { message: 'If that email exists, a reset link has been sent.' };
  }

  async resetPassword(token: string, newPassword: string) {
    const user = await this.prisma.user.findFirst({
      where: { passwordResetHash: sha256(token), passwordResetExpires: { gt: new Date() } },
    });
    if (!user) throw new BadRequestException('Reset link is invalid or has expired');

    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        passwordHash: await this.hashPassword(newPassword),
        passwordResetHash: null,
        passwordResetExpires: null,
        refreshTokenHash: null,
        failedLoginAttempts: 0,
        lockedUntil: null,
      },
    });
    return { message: 'Password updated. You can log in now.' };
  }

  hashPassword(plain: string) {
    return hash(plain, Number(this.config.get('BCRYPT_SALT_ROUNDS', 10)));
  }

  private async registerFailure(userId: string, current: number) {
    const attempts = current + 1;
    const lock = attempts >= MAX_FAILED_ATTEMPTS;
    await this.prisma.user.update({
      where: { id: userId },
      data: {
        failedLoginAttempts: lock ? 0 : attempts,
        lockedUntil: lock ? new Date(Date.now() + LOCK_MINUTES * 60_000) : null,
      },
    });
  }

  private async issueTokens(id: string, email: string, role: Role) {
    const payload: JwtPayload = { sub: id, email, role };
    const [accessToken, refreshToken] = await Promise.all([
      this.jwt.signAsync(payload, {
        secret: this.config.getOrThrow<string>('JWT_ACCESS_SECRET'),
        expiresIn: this.config.get<string>('JWT_ACCESS_EXPIRES_IN', '15m') as JwtSignOptions['expiresIn'],
      }),
      this.jwt.signAsync(payload, {
        secret: this.config.getOrThrow<string>('JWT_REFRESH_SECRET'),
        expiresIn: this.config.get<string>('JWT_REFRESH_EXPIRES_IN', '7d') as JwtSignOptions['expiresIn'],
      }),
    ]);
    await this.prisma.user.update({
      where: { id },
      data: { refreshTokenHash: sha256(refreshToken) },
    });
    return { accessToken, refreshToken };
  }

  private publicUser(u: {
    id: string;
    name: string;
    email: string;
    role: Role;
    doctorId?: string | null;
  }) {
    return {
      id: u.id,
      name: u.name,
      email: u.email,
      role: u.role,
      doctorId: u.doctorId ?? null,
    };
  }
}
