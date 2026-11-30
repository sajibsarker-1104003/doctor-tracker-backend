import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AppointmentStatus, type Prisma } from '@prisma/client';
import { dateRange, paginationMeta, skipTake } from '../common/utils/query.util.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { fitsAvailability, validateSlots } from './availability.util.js';
import type { CreateAppointmentDto } from './dto/create-appointment.dto.js';
import type { QueryAppointmentsDto } from './dto/query-appointments.dto.js';
import type { SetAvailabilityDto } from './dto/set-availability.dto.js';
import type { UpdateAppointmentDto } from './dto/update-appointment.dto.js';

const include = {
  doctor: { select: { id: true, name: true, specialization: true } },
  patient: { select: { id: true, name: true, phone: true } },
} as const;

const DEFAULT_MINUTES = 30;

@Injectable()
export class AppointmentsService {
  private readonly tz: string;

  constructor(
    private readonly prisma: PrismaService,
    config: ConfigService,
  ) {
    this.tz = config.get<string>('DASHBOARD_TIMEZONE', 'Asia/Dhaka');
  }

  async findAll(q: QueryAppointmentsDto, scopeDoctorId?: string | null) {
    // DOCTOR accounts are locked to their own schedule
    const doctorId = scopeDoctorId || q.doctorId;
    const where: Prisma.AppointmentWhereInput = {
      doctorId,
      patientId: q.patientId,
      status: q.status,
      startsAt: dateRange(q.dateFrom, q.dateTo),
    };
    const [data, total] = await Promise.all([
      this.prisma.appointment.findMany({
        where,
        include,
        orderBy: [{ startsAt: q.sortOrder }, { id: q.sortOrder }],
        ...skipTake(q.page, q.limit),
      }),
      this.prisma.appointment.count({ where }),
    ]);
    return { data, meta: paginationMeta(total, q.page, q.limit) };
  }

  async findOne(id: string) {
    const appt = await this.prisma.appointment.findUnique({ where: { id }, include });
    if (!appt) throw new NotFoundException('Appointment not found');
    return appt;
  }

  async create(dto: CreateAppointmentDto) {
    const [doctor, patient] = await Promise.all([
      this.prisma.doctor.findUnique({ where: { id: dto.doctorId }, select: { id: true } }),
      this.prisma.patient.findUnique({ where: { id: dto.patientId }, select: { id: true } }),
    ]);
    if (!doctor) throw new NotFoundException('Doctor not found');
    if (!patient) throw new NotFoundException('Patient not found');

    const startsAt = new Date(dto.startsAt);
    const endsAt = this.endFrom(startsAt, dto.durationMinutes ?? DEFAULT_MINUTES);
    await this.assertSlotFree(dto.doctorId, startsAt, endsAt);

    return this.prisma.appointment.create({
      data: {
        doctorId: dto.doctorId,
        patientId: dto.patientId,
        startsAt,
        endsAt,
        reason: dto.reason,
        notes: dto.notes,
      },
      include,
    });
  }

  async update(id: string, dto: UpdateAppointmentDto, actor?: { role: string; doctorId?: string | null }) {
    const current = await this.findOne(id);

    if (actor?.role === 'DOCTOR') {
      if (!actor.doctorId || current.doctorId !== actor.doctorId) {
        throw new ForbiddenException('You can only update your own appointments');
      }
      // doctors may only change status / notes / reason — not reschedule
      if (dto.startsAt !== undefined || dto.durationMinutes !== undefined) {
        throw new ForbiddenException('Doctors cannot reschedule; ask an admin');
      }
    }

    const data: Prisma.AppointmentUpdateInput = {
      status: dto.status,
      reason: dto.reason,
      notes: dto.notes,
    };

    const reschedules = dto.startsAt !== undefined || dto.durationMinutes !== undefined;
    if (reschedules) {
      const minutes =
        dto.durationMinutes ?? Math.round((current.endsAt.getTime() - current.startsAt.getTime()) / 60_000);
      const startsAt = dto.startsAt ? new Date(dto.startsAt) : current.startsAt;
      const endsAt = this.endFrom(startsAt, minutes);
      const stillActive = (dto.status ?? current.status) === AppointmentStatus.BOOKED;
      if (stillActive) await this.assertSlotFree(current.doctorId, startsAt, endsAt, id);
      data.startsAt = startsAt;
      data.endsAt = endsAt;
    } else if (dto.status === AppointmentStatus.BOOKED && current.status !== AppointmentStatus.BOOKED) {
      // re-opening a cancelled/completed appointment must not double-book the doctor
      await this.assertSlotFree(current.doctorId, current.startsAt, current.endsAt, id);
    }

    return this.prisma.appointment.update({ where: { id }, data, include });
  }

  async remove(id: string) {
    await this.findOne(id);
    await this.prisma.appointment.delete({ where: { id } });
  }

  // ---------- availability ----------

  async getAvailability(doctorId: string) {
    await this.ensureDoctor(doctorId);
    const slots = await this.prisma.doctorAvailability.findMany({
      where: { doctorId },
      select: { id: true, dayOfWeek: true, startTime: true, endTime: true },
      orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }],
    });
    return { timezone: this.tz, slots };
  }

  async setAvailability(doctorId: string, dto: SetAvailabilityDto) {
    await this.ensureDoctor(doctorId);
    const error = validateSlots(dto.slots);
    if (error) throw new BadRequestException(error);

    await this.prisma.$transaction([
      this.prisma.doctorAvailability.deleteMany({ where: { doctorId } }),
      this.prisma.doctorAvailability.createMany({
        data: dto.slots.map((s) => ({ ...s, doctorId })),
      }),
    ]);
    return this.getAvailability(doctorId);
  }

  // ---------- helpers ----------

  private endFrom(start: Date, minutes: number) {
    return new Date(start.getTime() + minutes * 60_000);
  }

  private async ensureDoctor(id: string) {
    const d = await this.prisma.doctor.findUnique({ where: { id }, select: { id: true } });
    if (!d) throw new NotFoundException('Doctor not found');
  }

  /** Inside the doctor's working hours (if any are set) and not overlapping another booked appointment. */
  private async assertSlotFree(doctorId: string, start: Date, end: Date, ignoreId?: string) {
    const slots = await this.prisma.doctorAvailability.findMany({ where: { doctorId } });
    if (slots.length > 0 && !fitsAvailability(slots, start, end, this.tz)) {
      throw new BadRequestException("Outside the doctor's available hours");
    }

    const clash = await this.prisma.appointment.findFirst({
      where: {
        doctorId,
        status: AppointmentStatus.BOOKED,
        id: ignoreId ? { not: ignoreId } : undefined,
        startsAt: { lt: end },
        endsAt: { gt: start },
      },
      select: { id: true },
    });
    if (clash) throw new ConflictException('The doctor already has an appointment in this time slot');
  }
}
