import { HttpException } from '@nestjs/common';
import { hash } from 'bcrypt';
import { AuthService } from './auth.service.js';

async function build(userOverrides: Record<string, unknown> = {}) {
  const user = {
    id: '674d1f0e8b1c2a3d4e5f6a7b',
    name: 'Admin',
    email: 'admin@example.com',
    role: 'ADMIN',
    isActive: true,
    passwordHash: await hash('Correct@123', 4),
    failedLoginAttempts: 0,
    lockedUntil: null as Date | null,
    ...userOverrides,
  };
  const update = vi.fn().mockResolvedValue(user);
  const prisma = { user: { findUnique: vi.fn().mockResolvedValue(user), update } };
  const jwt = { signAsync: vi.fn().mockResolvedValue('token') };
  const config = { get: (_k: string, d?: unknown) => d, getOrThrow: () => 'secret' };
  const mail = { send: vi.fn(), clientUrl: () => 'http://localhost:3000' };
  const service = new AuthService(prisma as never, jwt as never, config as never, mail as never);
  return { service, update, mail };
}

describe('AuthService.login', () => {
  it('counts a failed attempt', async () => {
    const { service, update } = await build();
    await expect(service.login({ email: 'admin@example.com', password: 'wrong-pass' })).rejects.toThrow(
      'Invalid email or password',
    );
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { failedLoginAttempts: 1, lockedUntil: null } }),
    );
  });

  it('locks the account on the 5th failure', async () => {
    const { service, update } = await build({ failedLoginAttempts: 4 });
    await expect(service.login({ email: 'admin@example.com', password: 'wrong-pass' })).rejects.toThrow();
    const data = update.mock.calls[0][0].data;
    expect(data.lockedUntil).toBeInstanceOf(Date);
  });

  it('refuses a locked account even with the right password', async () => {
    const { service } = await build({ lockedUntil: new Date(Date.now() + 5 * 60_000) });
    await expect(service.login({ email: 'admin@example.com', password: 'Correct@123' })).rejects.toBeInstanceOf(
      HttpException,
    );
  });

  it('refuses a disabled account', async () => {
    const { service } = await build({ isActive: false });
    await expect(service.login({ email: 'admin@example.com', password: 'Correct@123' })).rejects.toThrow(
      'disabled',
    );
  });
});

describe('AuthService.forgotPassword', () => {
  it('sends a link for a known active user', async () => {
    const { service, mail } = await build();
    const res = await service.forgotPassword('admin@example.com');
    expect(mail.send).toHaveBeenCalledOnce();
    expect(mail.send.mock.calls[0][2]).toContain('/reset-password?token=');
    expect(res.message).toMatch(/If that email exists/);
  });
});
