import { Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { toCsv } from '../common/utils/csv.util.js';
import { dateRange, paginationMeta, skipTake } from '../common/utils/query.util.js';
import { CreatePatientDto } from '../patients/dto/create-patient.dto.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateDoctorDto } from './dto/create-doctor.dto.js';
import type { ImportDoctorsDto } from './dto/import-doctors.dto.js';
import { QueryDoctorPatientsDto } from './dto/query-doctor-patients.dto.js';
import { QueryDoctorsDto } from './dto/query-doctors.dto.js';

const withCount = { _count: { select: { patients: true } } } as const;

function toResponse<T extends { _count: { patients: number } }>(doctor: T) {
  const { _count, ...rest } = doctor;
  return { ...rest, patientCount: _count.patients };
}

@Injectable()
export class DoctorsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateDoctorDto) {
    const doctor = await this.prisma.doctor.create({ data: dto, include: withCount });
    return toResponse(doctor);
  }

  // NEW: Update Doctor
  async update(id: string, dto: Partial<CreateDoctorDto>) {
    await this.ensureExists(id);
    const doctor = await this.prisma.doctor.update({
      where: { id },
      data: dto,
      include: withCount,
    });
    return toResponse(doctor);
  }

  // NEW: Delete Doctor
  async remove(id: string) {
    await this.ensureExists(id);
    // Prisma schema has onDelete: Cascade for patients, so this deletes the doctor and their patients safely.
    await this.prisma.doctor.delete({ where: { id } });
    // appointments and availability reference the doctor too
    await Promise.all([
      this.prisma.appointment.deleteMany({ where: { doctorId: id } }),
      this.prisma.doctorAvailability.deleteMany({ where: { doctorId: id } }),
    ]);
  }

  private buildWhere(q: QueryDoctorsDto): Prisma.DoctorWhereInput {
    const search = q.search;
    return {
      specialization: q.specialization,
      hospital: q.hospital,
      createdAt: dateRange(q.dateFrom, q.dateTo),
      OR: search
        ? [
            { name: { contains: search, mode: 'insensitive' } },
            { email: { contains: search, mode: 'insensitive' } },
            { hospital: { contains: search, mode: 'insensitive' } },
            { specialization: { contains: search, mode: 'insensitive' } },
          ]
        : undefined,
    };
  }

  async findAll(q: QueryDoctorsDto) {
    const where = this.buildWhere(q);

    const [items, total] = await Promise.all([
      this.prisma.doctor.findMany({
        where,
        orderBy: [{ [q.sortBy]: q.sortOrder }, { id: q.sortOrder }],
        ...skipTake(q.page, q.limit),
        include: withCount,
      }),
      this.prisma.doctor.count({ where }),
    ]);

    return { data: items.map(toResponse), meta: paginationMeta(total, q.page, q.limit) };
  }

  async bulkRemove(ids: string[]) {
    const { count } = await this.prisma.doctor.deleteMany({ where: { id: { in: ids } } });
    // Prisma + MongoDB does not cascade deleteMany, so remove the doctors' dependants explicitly
    await Promise.all([
      this.prisma.patient.deleteMany({ where: { doctorId: { in: ids } } }),
      this.prisma.appointment.deleteMany({ where: { doctorId: { in: ids } } }),
      this.prisma.doctorAvailability.deleteMany({ where: { doctorId: { in: ids } } }),
    ]);
    return { deleted: count };
  }

  async exportCsv(q: QueryDoctorsDto) {
    const rows = await this.prisma.doctor.findMany({
      where: this.buildWhere(q),
      orderBy: [{ [q.sortBy]: q.sortOrder }, { id: q.sortOrder }],
      take: 5000,
      include: withCount,
    });
    return toCsv(rows.map(toResponse), [
      { key: 'name', header: 'Name' },
      { key: 'specialization', header: 'Specialization' },
      { key: 'hospital', header: 'Hospital' },
      { key: 'phone', header: 'Phone' },
      { key: 'email', header: 'Email' },
      { key: 'patientCount', header: 'Patients' },
      { key: 'createdAt', header: 'Created At' },
    ]);
  }

  /** Doctors whose email already exists (or repeats inside the file) are skipped and reported. */
  async importRows(dto: ImportDoctorsDto) {
    const seen = new Set<string>();
    const unique = dto.rows.filter((r) => !seen.has(r.email) && seen.add(r.email));
    const existing = await this.prisma.doctor.findMany({
      where: { email: { in: unique.map((r) => r.email) } },
      select: { email: true },
    });
    const taken = new Set(existing.map((d) => d.email));
    const fresh = unique.filter((r) => !taken.has(r.email));

    if (fresh.length) await this.prisma.doctor.createMany({ data: fresh });
    return {
      created: fresh.length,
      skipped: dto.rows.length - fresh.length,
      skippedEmails: dto.rows.filter((r) => taken.has(r.email)).map((r) => r.email),
    };
  }

  async filterOptions() {
    const [specs, hospitals] = await Promise.all([
      this.prisma.doctor.groupBy({ by: ['specialization'], orderBy: { specialization: 'asc' } }),
      this.prisma.doctor.groupBy({ by: ['hospital'], orderBy: { hospital: 'asc' } }),
    ]);
    return {
      specializations: specs.map((s) => s.specialization),
      hospitals: hospitals.map((h) => h.hospital),
    };
  }

  async findOne(id: string) {
    const doctor = await this.prisma.doctor.findUnique({ where: { id }, include: withCount });
    if (!doctor) throw new NotFoundException('Doctor not found');
    return toResponse(doctor);
  }

  async findPatients(doctorId: string, q: QueryDoctorPatientsDto) {
    await this.ensureExists(doctorId);

    const search = q.search;
    const where: Prisma.PatientWhereInput = {
      doctorId,
      condition: q.condition,
      createdAt: dateRange(q.dateFrom, q.dateTo),
      OR: search
        ? [
            { name: { contains: search, mode: 'insensitive' } },
            { phone: { contains: search } },
            { email: { contains: search, mode: 'insensitive' } },
          ]
        : undefined,
    };

    const [data, total] = await Promise.all([
      this.prisma.patient.findMany({
        where,
        orderBy: [{ createdAt: q.sortOrder }, { id: q.sortOrder }],
        ...skipTake(q.page, q.limit),
      }),
      this.prisma.patient.count({ where }),
    ]);

    return { data, meta: paginationMeta(total, q.page, q.limit) };
  }

  async addPatient(doctorId: string, dto: CreatePatientDto) {
    await this.ensureExists(doctorId);
    return this.prisma.patient.create({ data: { ...dto, doctorId } });
  }

  async removePatient(doctorId: string, patientId: string) {
    const { count } = await this.prisma.patient.deleteMany({
      where: { id: patientId, doctorId },
    });
    if (count === 0) throw new NotFoundException('Patient not found for this doctor');
  }

  private async ensureExists(id: string) {
    const doctor = await this.prisma.doctor.findUnique({ where: { id }, select: { id: true } });
    if (!doctor) throw new NotFoundException('Doctor not found');
  }
}