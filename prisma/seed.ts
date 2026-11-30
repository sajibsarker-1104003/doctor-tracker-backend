import 'dotenv/config';
import { AppointmentStatus, Gender, PrismaClient, Role } from '@prisma/client';
import { hash } from 'bcrypt';

const prisma = new PrismaClient();
const rounds = Number(process.env.BCRYPT_SALT_ROUNDS ?? 10);

const pick = <T>(arr: T[]) => arr[Math.floor(Math.random() * arr.length)];
const daysAgo = (n: number) => new Date(Date.now() - n * 24 * 60 * 60 * 1000);
const rand = (min: number, max: number) => Math.floor(Math.random() * (max - min + 1)) + min;

const specializations = [
  'Cardiology',
  'Neurology',
  'Orthopedics',
  'Pediatrics',
  'Dermatology',
  'Oncology',
];
const hospitals = [
  'Square Hospital',
  'United Hospital',
  'Evercare Hospital',
  'Labaid Hospital',
  'Popular Medical',
];
const conditions = [
  'Hypertension',
  'Diabetes',
  'Asthma',
  'Migraine',
  'Fracture',
  'Allergy',
  'Anxiety',
  'Arthritis',
  'Fever',
];
const doctorNames = [
  'Rahim Uddin',
  'Nusrat Jahan',
  'Tanvir Ahmed',
  'Farhana Akter',
  'Kamal Hossain',
  'Sadia Islam',
];
const patientFirst = [
  'Abir',
  'Mitu',
  'Sakib',
  'Lamia',
  'Rafi',
  'Jui',
  'Hasan',
  'Tuba',
  'Nabil',
  'Priya',
  'Fahim',
  'Sumaiya',
];
const patientLast = [
  'Rahman',
  'Islam',
  'Hossain',
  'Akter',
  'Khan',
  'Chowdhury',
  'Sultana',
  'Ahmed',
];

/** Wipe all collections (Mongo order does not need FK, but we clear children first for clarity). */
async function wipeAll() {
  await prisma.prescription.deleteMany();
  await prisma.appointment.deleteMany();
  await prisma.doctorAvailability.deleteMany();
  await prisma.patient.deleteMany();
  await prisma.doctor.deleteMany();
  await prisma.auditLog.deleteMany().catch(() => undefined);
  await prisma.user.deleteMany();
  console.log('All previous data deleted.');
}

async function seedUsers(firstDoctorId: string | null) {
  const adminEmail = (process.env.ADMIN_EMAIL ?? 'admin@example.com').toLowerCase();
  const userEmail = (process.env.SEED_USER_EMAIL ?? 'user@example.com').toLowerCase();
  const doctorEmail = (process.env.SEED_DOCTOR_EMAIL ?? 'doctor@example.com').toLowerCase();

  await prisma.user.create({
    data: {
      name: 'Admin',
      email: adminEmail,
      passwordHash: await hash(process.env.ADMIN_PASSWORD ?? 'Admin@12345', rounds),
      role: Role.ADMIN,
    },
  });

  await prisma.user.create({
    data: {
      name: 'Demo User',
      email: userEmail,
      passwordHash: await hash(process.env.SEED_USER_PASSWORD ?? 'User@12345', rounds),
      role: Role.USER,
    },
  });

  if (firstDoctorId) {
    const doc = await prisma.doctor.findUnique({ where: { id: firstDoctorId } });
    await prisma.user.create({
      data: {
        name: doc?.name ?? 'Dr. Rahim Uddin',
        email: doctorEmail,
        passwordHash: await hash(process.env.SEED_DOCTOR_PASSWORD ?? 'Doctor@12345', rounds),
        role: Role.DOCTOR,
        doctorId: firstDoctorId,
      },
    });
  }

  console.log('Users seeded:');
  console.log(`  ADMIN  ${adminEmail} / ${process.env.ADMIN_PASSWORD ?? 'Admin@12345'}`);
  console.log(`  USER   ${userEmail} / ${process.env.SEED_USER_PASSWORD ?? 'User@12345'}`);
  if (firstDoctorId) {
    console.log(
      `  DOCTOR ${doctorEmail} / ${process.env.SEED_DOCTOR_PASSWORD ?? 'Doctor@12345'}`,
    );
  }
}

async function seedDoctorsAndPatients() {
  const createdDoctorIds: string[] = [];

  for (const [i, name] of doctorNames.entries()) {
    const doctor = await prisma.doctor.create({
      data: {
        name: `Dr. ${name}`,
        specialization: specializations[i % specializations.length],
        hospital: hospitals[i % hospitals.length],
        phone: `+8801711${String(100000 + i).slice(-6)}`,
        email: `doctor${i + 1}@clinic.example.com`,
        createdAt: daysAgo(rand(20, 90)),
      },
    });
    createdDoctorIds.push(doctor.id);

    // 6–10 patients each
    const count = 6 + (i % 5);
    for (let j = 0; j < count; j++) {
      await prisma.patient.create({
        data: {
          name: `${pick(patientFirst)} ${pick(patientLast)}`,
          age: rand(5, 80),
          gender: pick([Gender.MALE, Gender.FEMALE, Gender.OTHER]),
          phone: `+8801811${String(200000 + i * 20 + j).slice(-6)}`,
          email: `patient${i + 1}_${j + 1}@example.com`,
          condition: pick(conditions),
          notes: j % 3 === 0 ? 'Needs follow-up' : null,
          doctorId: doctor.id,
          createdAt: daysAgo(rand(0, 60)),
        },
      });
    }
  }

  console.log(`Doctors: ${createdDoctorIds.length}`);
  return createdDoctorIds;
}

async function seedAvailabilityAndAppointments(doctorIds: string[]) {
  let apptCount = 0;

  for (const doctorId of doctorIds) {
    // Sun–Thu 10:00–14:00
    await prisma.doctorAvailability.createMany({
      data: [0, 1, 2, 3, 4].map((dayOfWeek) => ({
        doctorId,
        dayOfWeek,
        startTime: '10:00',
        endTime: '14:00',
      })),
    });

    const patients = await prisma.patient.findMany({
      where: { doctorId },
      take: 4,
      orderBy: { createdAt: 'asc' },
    });

    // Tomorrow 10:00 Asia/Dhaka ≈ 04:00 UTC
    const base = new Date();
    base.setUTCDate(base.getUTCDate() + 1);
    base.setUTCHours(4, 0, 0, 0);

    for (const [i, patient] of patients.entries()) {
      const startsAt = new Date(base.getTime() + i * 30 * 60_000);
      const status =
        i === 0
          ? AppointmentStatus.COMPLETED
          : i === 3
            ? AppointmentStatus.CANCELLED
            : AppointmentStatus.BOOKED;

      await prisma.appointment.create({
        data: {
          doctorId,
          patientId: patient.id,
          startsAt,
          endsAt: new Date(startsAt.getTime() + 30 * 60_000),
          status,
          reason: i % 2 === 0 ? 'Follow-up' : 'Consultation',
        },
      });
      apptCount += 1;
    }

    // one prescription for first patient
    const first = patients[0];
    if (first) {
      await prisma.prescription.create({
        data: {
          patientId: first.id,
          doctorId,
          diagnosis: first.condition,
          notes: 'Take after meals',
          items: [
            {
              medicine: 'Napa 500mg',
              dose: '1 tablet',
              frequency: '3 times a day',
              durationDays: 5,
              instructions: 'After food',
            },
            {
              medicine: 'Omeprazole 20mg',
              dose: '1 capsule',
              frequency: 'Once daily',
              durationDays: 7,
            },
          ],
        },
      });
    }
  }

  console.log(`Appointments: ${apptCount}`);
  console.log('Availability + prescriptions seeded.');
}

async function main() {
  await wipeAll();

  const doctorIds = await seedDoctorsAndPatients();
  await seedAvailabilityAndAppointments(doctorIds);
  await seedUsers(doctorIds[0] ?? null);

  const [d, p, a, u] = await Promise.all([
    prisma.doctor.count(),
    prisma.patient.count(),
    prisma.appointment.count(),
    prisma.user.count(),
  ]);
  console.log('--- Seed complete ---');
  console.log({ doctors: d, patients: p, appointments: a, users: u });
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
