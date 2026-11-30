export interface Slot {
  dayOfWeek: number; // 0 = Sunday
  startTime: string; // HH:mm
  endTime: string; // HH:mm
}

export const toMinutes = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** Weekday and minutes-since-midnight of an instant in the given IANA timezone. */
export function localParts(date: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '0';
  return {
    dayOfWeek: DAYS.indexOf(get('weekday')),
    minutes: Number(get('hour')) * 60 + Number(get('minute')),
  };
}

/** True when [start, end] sits fully inside one slot on the same local day. */
export function fitsAvailability(slots: Slot[], start: Date, end: Date, timeZone: string) {
  const s = localParts(start, timeZone);
  const e = localParts(end, timeZone);
  if (s.dayOfWeek !== e.dayOfWeek) return false; // crosses midnight
  return slots.some(
    (slot) =>
      slot.dayOfWeek === s.dayOfWeek && s.minutes >= toMinutes(slot.startTime) && e.minutes <= toMinutes(slot.endTime),
  );
}

/** Returns an error message when slots are invalid or overlap on the same day, otherwise null. */
export function validateSlots(slots: Slot[]): string | null {
  for (const s of slots) {
    if (toMinutes(s.startTime) >= toMinutes(s.endTime)) {
      return `Start time must be before end time (${s.startTime}-${s.endTime})`;
    }
  }
  for (let day = 0; day < 7; day++) {
    const list = slots
      .filter((s) => s.dayOfWeek === day)
      .sort((a, b) => toMinutes(a.startTime) - toMinutes(b.startTime));
    for (let i = 1; i < list.length; i++) {
      if (toMinutes(list[i].startTime) < toMinutes(list[i - 1].endTime)) {
        return `Overlapping time ranges on ${DAYS[day]}`;
      }
    }
  }
  return null;
}
