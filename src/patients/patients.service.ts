import { Injectable, NotFoundException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { toCsv } from '../common/utils/csv.util.js';
import { dateRange, paginationMeta, skipTake } from '../common/utils/query.util.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { ImportPatientsDto } from './dto/import-patients.dto.js';
import { QueryPatientsDto } from './dto/query-patients.dto.js';
import { UpdatePatientDto } from './dto/update-patient.dto.js';

const withDoctor = {
  doctor: { select: { id: true, name: true, specialization: true } },
} as const;

@Injectable()
export class PatientsService {
  constructor(private readonly prisma: PrismaService) {}

  private buildWhere(q: QueryPatientsDto): Prisma.PatientWhereInput {
    const search = q.search;
    return {
      doctorId: q.doctorId,
      condition: q.condition,
      gender: q.gender,
      createdAt: dateRange(q.dateFrom, q.dateTo),
      OR: search
        ? [
            { name: { contains: search, mode: 'insensitive' } },
            { phone: { contains: search } },
            { email: { contains: search, mode: 'insensitive' } },
            { condition: { contains: search, mode: 'insensitive' } },
          ]
        : undefined,
    };
  }

  async findAll(q: QueryPatientsDto) {
    const where = this.buildWhere(q);

    const [data, total] = await Promise.all([
      this.prisma.patient.findMany({
        where,
        // id tie-breaker: pagination stable thake
        orderBy: [{ [q.sortBy]: q.sortOrder }, { id: q.sortOrder }],
        ...skipTake(q.page, q.limit),
        include: withDoctor,
      }),
      this.prisma.patient.count({ where }),
    ]);

    return { data, meta: paginationMeta(total, q.page, q.limit) };
  }

  /** Frontend condition filter dropdown er jonno. */
  async filterOptions() {
    const rows = await this.prisma.patient.groupBy({
      by: ['condition'],
      orderBy: { condition: 'asc' },
    });
    return { conditions: rows.map((r) => r.condition) };
  }

  async findOne(id: string) {
    const patient = await this.prisma.patient.findUnique({ where: { id }, include: withDoctor });
    if (!patient) throw new NotFoundException('Patient not found');
    return patient;
  }

  async update(id: string, dto: UpdatePatientDto) {
    // record na thakle Prisma P2025 throw kore, PrismaExceptionFilter eke 404 banay
    return this.prisma.patient.update({ where: { id }, data: dto, include: withDoctor });
  }

  async remove(id: string) {
    await this.prisma.patient.delete({ where: { id } });
  }

  /** Moves a patient to another doctor. Appointments and prescriptions stay with the patient's history. */
  async transfer(id: string, doctorId: string) {
    const doctor = await this.prisma.doctor.findUnique({ where: { id: doctorId }, select: { id: true } });
    if (!doctor) throw new NotFoundException('Doctor not found');
    return this.prisma.patient.update({ where: { id }, data: { doctorId }, include: withDoctor });
  }

  async bulkRemove(ids: string[]) {
    const { count } = await this.prisma.patient.deleteMany({ where: { id: { in: ids } } });
    return { deleted: count };
  }

  /** Same filters as the list, no pagination (capped at 5000 rows). */
  async exportCsv(q: QueryPatientsDto) {
    const rows = await this.prisma.patient.findMany({
      where: this.buildWhere(q),
      orderBy: [{ [q.sortBy]: q.sortOrder }, { id: q.sortOrder }],
      take: 5000,
      include: withDoctor,
    });
    return toCsv(
      rows.map((r) => ({ ...r, doctorName: r.doctor.name, specialization: r.doctor.specialization })),
      [
        { key: 'name', header: 'Name' },
        { key: 'age', header: 'Age' },
        { key: 'gender', header: 'Gender' },
        { key: 'phone', header: 'Phone' },
        { key: 'email', header: 'Email' },
        { key: 'condition', header: 'Condition' },
        { key: 'doctorName', header: 'Doctor' },
        { key: 'specialization', header: 'Specialization' },
        { key: 'notes', header: 'Notes' },
        { key: 'createdAt', header: 'Created At' },
      ],
    );
  }

  /** Rows whose doctorEmail is unknown are skipped and reported back, the rest are created. */
  async importRows(dto: ImportPatientsDto) {
    const emails = [...new Set(dto.rows.map((r) => r.doctorEmail))];
    const doctors = await this.prisma.doctor.findMany({
      where: { email: { in: emails } },
      select: { id: true, email: true },
    });
    const byEmail = new Map(doctors.map((d) => [d.email, d.id]));

    const data: Prisma.PatientCreateManyInput[] = [];
    const skipped: { row: number; reason: string }[] = [];
    dto.rows.forEach((r, i) => {
      const doctorId = byEmail.get(r.doctorEmail);
      if (!doctorId) {
        skipped.push({ row: i + 1, reason: `No doctor with email ${r.doctorEmail}` });
        return;
      }
      const { doctorEmail: _ignored, ...patient } = r;
      data.push({ ...patient, doctorId });
    });

    if (data.length) await this.prisma.patient.createMany({ data });
    return { created: data.length, skipped };
  }
}
