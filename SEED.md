# Database seed

```bash
yarn db:generate
yarn db:push
yarn db:seed
```

`yarn db:seed` **deletes all existing data** and inserts defaults.

## Default logins

| Role   | Email                 | Password      |
|--------|-----------------------|---------------|
| ADMIN  | admin@example.com     | Admin@12345   |
| USER   | user@example.com      | User@12345    |
| DOCTOR | doctor@example.com    | Doctor@12345  |

Doctor user is linked to the first seeded doctor (`Dr. Rahim Uddin`).

## What gets created

- 6 doctors (different specializations)
- ~6–10 patients per doctor
- Weekly availability (Sun–Thu 10:00–14:00)
- 4 appointments per doctor (BOOKED / COMPLETED / CANCELLED mix)
- 1 sample prescription per doctor
- 3 users (admin, staff user, doctor login)
