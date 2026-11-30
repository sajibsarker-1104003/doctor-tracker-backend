import { fitsAvailability, validateSlots } from './availability.util.js';

const slots = [{ dayOfWeek: 1, startTime: '09:00', endTime: '13:00' }]; // Monday

describe('availability', () => {
  it('accepts an appointment inside a slot (Dhaka = UTC+6)', () => {
    // Monday 2026-11-30 10:00 Dhaka = 04:00Z
    const start = new Date('2026-11-30T04:00:00Z');
    const end = new Date('2026-11-30T04:30:00Z');
    expect(fitsAvailability(slots, start, end, 'Asia/Dhaka')).toBe(true);
  });

  it('rejects an appointment that runs past the slot end', () => {
    const start = new Date('2026-11-30T06:45:00Z'); // 12:45 Dhaka
    const end = new Date('2026-11-30T07:15:00Z'); // 13:15 Dhaka
    expect(fitsAvailability(slots, start, end, 'Asia/Dhaka')).toBe(false);
  });

  it('rejects a different weekday', () => {
    const start = new Date('2026-12-01T04:00:00Z'); // Tuesday
    expect(fitsAvailability(slots, start, new Date('2026-12-01T04:30:00Z'), 'Asia/Dhaka')).toBe(false);
  });

  it('validates overlapping and inverted slots', () => {
    expect(validateSlots([{ dayOfWeek: 1, startTime: '10:00', endTime: '09:00' }])).toMatch(/before/);
    expect(
      validateSlots([
        { dayOfWeek: 1, startTime: '09:00', endTime: '12:00' },
        { dayOfWeek: 1, startTime: '11:00', endTime: '14:00' },
      ]),
    ).toMatch(/Overlapping/);
    expect(validateSlots(slots)).toBeNull();
  });
});
