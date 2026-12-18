import "server-only";

import { prisma } from "@/lib/database/prisma";
import { ValidationError } from "@/lib/errors";
import { addDays, daysBetween, zonedTimeToUtc } from "@/lib/local-time";
import { parseInput } from "@/lib/validation";
import { requireBookableLocation } from "@/modules/catalog/catalog.service";
import {
  requireTeacher,
  type OrganizationContext,
} from "@/modules/organizations/organization.service";
import { requireStudents } from "@/modules/students/student.service";

import { findScheduleConflicts, type ScheduleConflict } from "./lesson-scheduling";
import { findBusyIntervals } from "./lesson.repository";
import { availabilitySchema, freeSlotsSchema } from "./lesson.schemas";

const MINUTE = 60_000;
const MAX_FREE_SLOT_DAYS = 14;

/**
 * Read-only check of a candidate time (teacher, optional location and
 * students). Booking still re-validates under locks; this answers "is it
 * free now?" for the agenda and future channels such as WhatsApp.
 */
export async function checkAvailability(
  context: OrganizationContext,
  input: unknown,
): Promise<{ available: boolean; conflicts: ScheduleConflict[] }> {
  const data = parseInput(availabilitySchema, input, "Revise os dados do horário.");
  await requireTeacher(context, data.teacherMembershipId);
  const location = data.locationId ? await requireBookableLocation(context, data.locationId) : null;
  await requireStudents(context, data.studentIds);

  const startsAt = zonedTimeToUtc(data.date, data.startTime, context.organization.timezone);
  const conflicts = await findScheduleConflicts(prisma, context, {
    startsAt,
    endsAt: new Date(startsAt.getTime() + data.durationMinutes * MINUTE),
    teacherMembershipId: data.teacherMembershipId,
    location: location ?? { id: "", allowsConcurrentLessons: true },
    studentIds: data.studentIds,
    excludeLessonIds: data.excludeLessonId ? [data.excludeLessonId] : [],
  });
  return { available: conflicts.length === 0, conflicts };
}

/**
 * Free start times of a teacher (and location) inside a daily window, e.g.
 * 07:00–21:00 every 30 minutes. Past times are never offered.
 */
export async function findFreeSlots(context: OrganizationContext, input: unknown) {
  const data = parseInput(freeSlotsSchema, input, "Revise o período da busca.");
  if (daysBetween(data.from, data.to) >= MAX_FREE_SLOT_DAYS) {
    throw new ValidationError("Período muito longo.", {
      to: [`Busque no máximo ${MAX_FREE_SLOT_DAYS} dias por vez.`],
    });
  }
  await requireTeacher(context, data.teacherMembershipId);
  const location = data.locationId ? await requireBookableLocation(context, data.locationId) : null;
  const timeZone = context.organization.timezone;

  const busy = await findBusyIntervals(context.organization.id, {
    start: zonedTimeToUtc(data.from, 0, timeZone),
    end: zonedTimeToUtc(addDays(data.to, 1), 0, timeZone),
    teacherMembershipId: data.teacherMembershipId,
    locationId: location && !location.allowsConcurrentLessons ? location.id : null,
  });

  const now = Date.now();
  const slots: { startsAt: Date; endsAt: Date }[] = [];
  for (let day = data.from; day <= data.to; day = addDays(day, 1)) {
    for (
      let minute = data.dayStart;
      minute + data.durationMinutes <= data.dayEnd;
      minute += data.stepMinutes
    ) {
      const startsAt = zonedTimeToUtc(day, minute, timeZone);
      const endsAt = new Date(startsAt.getTime() + data.durationMinutes * MINUTE);
      if (startsAt.getTime() < now) continue;
      const overlaps = busy.some(
        (interval) => interval.startsAt < endsAt && interval.endsAt > startsAt,
      );
      if (!overlaps) slots.push({ startsAt, endsAt });
    }
  }
  return slots;
}
