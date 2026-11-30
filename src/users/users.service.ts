import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { Role, type Prisma } from '@prisma/client';
import { AuthService } from '../auth/auth.service.js';
import { paginationMeta, skipTake } from '../common/utils/query.util.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CreateUserDto } from './dto/create-user.dto.js';
import type { QueryUsersDto } from './dto/query-users.dto.js';
import type { UpdateUserDto } from './dto/update-user.dto.js';

// never expose hashes
const safe = {
  id: true,
  name: true,
  email: true,
  role: true,
  isActive: true,
  doctorId: true,
  lockedUntil: true,
  createdAt: true,
  updatedAt: true,
} as const;

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auth: AuthService,
  ) {}

  async findAll(q: QueryUsersDto) {
    const where: Prisma.UserWhereInput = {
      role: q.role,
      OR: q.search
        ? [
            { name: { contains: q.search, mode: 'insensitive' } },
            { email: { contains: q.search, mode: 'insensitive' } },
          ]
        : undefined,
    };
    const [data, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        select: safe,
        orderBy: [{ createdAt: q.sortOrder }, { id: q.sortOrder }],
        ...skipTake(q.page, q.limit),
      }),
      this.prisma.user.count({ where }),
    ]);
    return { data, meta: paginationMeta(total, q.page, q.limit) };
  }

  async create(dto: CreateUserDto) {
    const exists = await this.prisma.user.findUnique({ where: { email: dto.email }, select: { id: true } });
    if (exists) throw new ConflictException('A user with this email already exists');

    const role = dto.role ?? Role.USER;
    let doctorId = dto.doctorId ?? null;
    if (role === Role.DOCTOR) {
      if (!doctorId) throw new BadRequestException('doctorId is required when role is DOCTOR');
      const doc = await this.prisma.doctor.findUnique({ where: { id: doctorId }, select: { id: true } });
      if (!doc) throw new BadRequestException('Doctor not found');
    } else if (doctorId) {
      // non-doctor accounts should not stay linked
      doctorId = null;
    }

    return this.prisma.user.create({
      data: {
        name: dto.name,
        email: dto.email,
        role,
        doctorId,
        passwordHash: await this.auth.hashPassword(dto.password),
      },
      select: safe,
    });
  }

  async update(actorId: string, id: string, dto: UpdateUserDto) {
    const target = await this.prisma.user.findUnique({
      where: { id },
      select: { id: true, role: true, doctorId: true },
    });
    if (!target) throw new NotFoundException('User not found');

    const losesAdmin =
      target.role === Role.ADMIN &&
      ((dto.role !== undefined && dto.role !== Role.ADMIN) || dto.isActive === false);
    if (losesAdmin) {
      if (id === actorId) throw new BadRequestException('You cannot demote or disable your own account');
      await this.ensureAnotherAdmin(id);
    }

    const nextRole = dto.role ?? target.role;
    let nextDoctorId = dto.doctorId !== undefined ? dto.doctorId : target.doctorId;

    if (nextRole === Role.DOCTOR) {
      if (!nextDoctorId) throw new BadRequestException('doctorId is required when role is DOCTOR');
      const doc = await this.prisma.doctor.findUnique({ where: { id: nextDoctorId }, select: { id: true } });
      if (!doc) throw new BadRequestException('Doctor not found');
    } else {
      nextDoctorId = null;
    }

    return this.prisma.user.update({
      where: { id },
      data: {
        name: dto.name,
        role: dto.role,
        isActive: dto.isActive,
        doctorId: nextDoctorId,
        ...(dto.isActive === false ? { refreshTokenHash: null } : {}),
      },
      select: safe,
    });
  }

  async resetPassword(id: string, newPassword: string) {
    await this.getOrThrow(id);
    await this.prisma.user.update({
      where: { id },
      data: {
        passwordHash: await this.auth.hashPassword(newPassword),
        refreshTokenHash: null,
        failedLoginAttempts: 0,
        lockedUntil: null,
      },
    });
  }

  async unlock(id: string) {
    await this.getOrThrow(id);
    await this.prisma.user.update({ where: { id }, data: { failedLoginAttempts: 0, lockedUntil: null } });
  }

  async remove(actorId: string, id: string) {
    const target = await this.getOrThrow(id);
    if (id === actorId) throw new BadRequestException('You cannot delete your own account');
    if (target.role === Role.ADMIN) await this.ensureAnotherAdmin(id);
    await this.prisma.user.delete({ where: { id } });
  }

  private async getOrThrow(id: string) {
    const user = await this.prisma.user.findUnique({ where: { id }, select: { id: true, role: true } });
    if (!user) throw new NotFoundException('User not found');
    return user;
  }

  private async ensureAnotherAdmin(excludeId: string) {
    const others = await this.prisma.user.count({
      where: { role: Role.ADMIN, isActive: true, id: { not: excludeId } },
    });
    if (others === 0) throw new BadRequestException('At least one active admin must remain');
  }
}
