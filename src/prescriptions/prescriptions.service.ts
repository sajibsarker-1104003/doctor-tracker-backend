import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CreatePrescriptionDto } from './dto/create-prescription.dto.js';

@Injectable()
export class PrescriptionsService {
  constructor(private readonly prisma: PrismaService) {}

  async listForPatient(patientId: string) {
    await this.ensurePatient(patientId);
    return this.prisma.prescription.findMany({
      where: { patientId },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 100,
    });
  }

  /** Includes patient and doctor so the print view needs one request. */
  async findOne(id: string) {
    const rx = await this.prisma.prescription.findUnique({
      where: { id },
      include: { patient: { select: { id: true, name: true, age: true, gender: true, phone: true } } },
    });
    if (!rx) throw new NotFoundException('Prescription not found');
    const doctor = await this.prisma.doctor.findUnique({
      where: { id: rx.doctorId },
      select: { id: true, name: true, specialization: true, hospital: true, phone: true },
    });
    return { ...rx, doctor };
  }

  async create(patientId: string, dto: CreatePrescriptionDto) {
    const patient = await this.prisma.patient.findUnique({
      where: { id: patientId },
      select: { id: true, doctorId: true },
    });
    if (!patient) throw new NotFoundException('Patient not found');
    // written by the patient's current doctor
    return this.prisma.prescription.create({
      data: {
        patientId,
        doctorId: patient.doctorId,
        diagnosis: dto.diagnosis,
        notes: dto.notes,
        items: dto.items,
      },
    });
  }

  async remove(id: string) {
    const { count } = await this.prisma.prescription.deleteMany({ where: { id } });
    if (count === 0) throw new NotFoundException('Prescription not found');
  }

  private async ensurePatient(id: string) {
    const p = await this.prisma.patient.findUnique({ where: { id }, select: { id: true } });
    if (!p) throw new NotFoundException('Patient not found');
  }
}
