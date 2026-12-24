import { desc, eq } from 'drizzle-orm';
import { db } from './index.ts';
import {
  alumniEvents,
  alumniEventRegistrations,
  alumniProfiles,
  collegeNotices,
  digitalIdCards,
  hostelLeaveRequests,
  hostelProfiles,
  smartTimetableSlots,
  users,
} from './schema.ts';

export async function getOrCreateUser(
  uid: string,
  email: string,
  displayName = '',
) {
  try {
    const cleanName = displayName.trim();
    const result = await db
      .insert(users)
      .values({
        uid,
        email,
        displayName: cleanName,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email,
          ...(cleanName ? { displayName: cleanName } : {}),
          updatedAt: new Date(),
        },
      })
      .returning();
    return result[0];
  } catch (error) {
    console.error('Database user upsert failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function updateUserWorkspaceProfile(
  uid: string,
  input: {
    displayName?: string;
    role?: string;
    collegeName?: string;
    department?: string;
  },
) {
  try {
    const updateFields: Partial<typeof users.$inferInsert> = {
      updatedAt: new Date(),
    };
    if (input.displayName !== undefined) updateFields.displayName = input.displayName.trim();
    if (input.role !== undefined) updateFields.role = input.role.trim();
    if (input.collegeName !== undefined) updateFields.collegeName = input.collegeName.trim();
    if (input.department !== undefined) updateFields.department = input.department.trim();

    const result = await db
      .update(users)
      .set(updateFields)
      .where(eq(users.uid, uid))
      .returning();
    return result[0] ?? null;
  } catch (error) {
    console.error('Database user update failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function getHostelDataForFirebaseUid(uid: string) {
  try {
    const [profile] = await db
      .select({
        id: hostelProfiles.id,
        registerNumber: hostelProfiles.registerNumber,
        studentName: hostelProfiles.studentName,
        category: hostelProfiles.category,
        hostelName: hostelProfiles.hostelName,
        blockName: hostelProfiles.blockName,
        roomNumber: hostelProfiles.roomNumber,
        busRoute: hostelProfiles.busRoute,
        boardingPoint: hostelProfiles.boardingPoint,
        guardianPhone: hostelProfiles.guardianPhone,
        updatedAt: hostelProfiles.updatedAt,
      })
      .from(hostelProfiles)
      .innerJoin(users, eq(hostelProfiles.userId, users.id))
      .where(eq(users.uid, uid));

    const leaves = await db
      .select({
        id: hostelLeaveRequests.id,
        registerNumber: hostelLeaveRequests.registerNumber,
        studentName: hostelLeaveRequests.studentName,
        leaveType: hostelLeaveRequests.leaveType,
        fromDate: hostelLeaveRequests.fromDate,
        toDate: hostelLeaveRequests.toDate,
        reason: hostelLeaveRequests.reason,
        destination: hostelLeaveRequests.destination,
        status: hostelLeaveRequests.status,
        reviewNote: hostelLeaveRequests.reviewNote,
        createdAt: hostelLeaveRequests.createdAt,
      })
      .from(hostelLeaveRequests)
      .innerJoin(users, eq(hostelLeaveRequests.userId, users.id))
      .where(eq(users.uid, uid))
      .orderBy(desc(hostelLeaveRequests.id));

    return { profile: profile ?? null, leaves };
  } catch (error) {
    console.error('Database hostel query failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function upsertHostelProfileForUser(
  userId: number,
  input: {
    registerNumber: string;
    studentName: string;
    category: 'Hostel' | 'Day Scholar';
    hostelName: string;
    blockName: string;
    roomNumber: string;
    busRoute: string;
    boardingPoint: string;
    guardianPhone: string;
  },
) {
  try {
    const result = await db
      .insert(hostelProfiles)
      .values({
        userId,
        registerNumber: input.registerNumber.trim().toUpperCase(),
        studentName: input.studentName.trim(),
        category: input.category,
        hostelName: input.hostelName.trim(),
        blockName: input.blockName.trim(),
        roomNumber: input.roomNumber.trim(),
        busRoute: input.busRoute.trim(),
        boardingPoint: input.boardingPoint.trim(),
        guardianPhone: input.guardianPhone.trim(),
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: hostelProfiles.userId,
        set: {
          registerNumber: input.registerNumber.trim().toUpperCase(),
          studentName: input.studentName.trim(),
          category: input.category,
          hostelName: input.hostelName.trim(),
          blockName: input.blockName.trim(),
          roomNumber: input.roomNumber.trim(),
          busRoute: input.busRoute.trim(),
          boardingPoint: input.boardingPoint.trim(),
          guardianPhone: input.guardianPhone.trim(),
          updatedAt: new Date(),
        },
      })
      .returning();
    return result[0];
  } catch (error) {
    console.error('Database hostel profile upsert failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function createHostelLeaveForUser(
  userId: number,
  input: {
    registerNumber: string;
    studentName: string;
    leaveType: string;
    fromDate: string;
    toDate: string;
    reason: string;
    destination: string;
  },
) {
  try {
    const result = await db
      .insert(hostelLeaveRequests)
      .values({
        userId,
        registerNumber: input.registerNumber.trim().toUpperCase(),
        studentName: input.studentName.trim(),
        leaveType: input.leaveType.trim() || 'Weekend Outpass',
        fromDate: input.fromDate.trim(),
        toDate: input.toDate.trim(),
        reason: input.reason.trim(),
        destination: input.destination.trim(),
        status: 'pending',
      })
      .returning();
    return result[0];
  } catch (error) {
    console.error('Database hostel leave insert failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function getDigitalIdForFirebaseUid(uid: string) {
  try {
    const [card] = await db
      .select({
        id: digitalIdCards.id,
        registerNumber: digitalIdCards.registerNumber,
        studentName: digitalIdCards.studentName,
        department: digitalIdCards.department,
        yearLabel: digitalIdCards.yearLabel,
        sectionName: digitalIdCards.sectionName,
        bloodGroup: digitalIdCards.bloodGroup,
        qrToken: digitalIdCards.qrToken,
        verifiedCount: digitalIdCards.verifiedCount,
        issuedAt: digitalIdCards.issuedAt,
      })
      .from(digitalIdCards)
      .innerJoin(users, eq(digitalIdCards.userId, users.id))
      .where(eq(users.uid, uid));
    return card ?? null;
  } catch (error) {
    console.error('Database digital ID query failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function upsertDigitalIdForUser(
  userId: number,
  input: {
    registerNumber: string;
    studentName: string;
    department: string;
    yearLabel: string;
    sectionName: string;
    bloodGroup: string;
    qrToken: string;
  },
) {
  try {
    const result = await db
      .insert(digitalIdCards)
      .values({
        userId,
        registerNumber: input.registerNumber.trim().toUpperCase(),
        studentName: input.studentName.trim(),
        department: input.department.trim(),
        yearLabel: input.yearLabel.trim() || 'III Year',
        sectionName: input.sectionName.trim() || 'A',
        bloodGroup: input.bloodGroup.trim() || 'O+',
        qrToken: input.qrToken.trim(),
      })
      .onConflictDoUpdate({
        target: digitalIdCards.userId,
        set: {
          registerNumber: input.registerNumber.trim().toUpperCase(),
          studentName: input.studentName.trim(),
          department: input.department.trim(),
          yearLabel: input.yearLabel.trim() || 'III Year',
          sectionName: input.sectionName.trim() || 'A',
          bloodGroup: input.bloodGroup.trim() || 'O+',
          qrToken: input.qrToken.trim(),
        },
      })
      .returning();
    return result[0];
  } catch (error) {
    console.error('Database digital ID upsert failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function listAlumniFeedForUser(uid: string) {
  try {
    const [profile] = await db
      .select({
        id: alumniProfiles.id,
        fullName: alumniProfiles.fullName,
        email: alumniProfiles.email,
        graduationYear: alumniProfiles.graduationYear,
        departmentName: alumniProfiles.departmentName,
        company: alumniProfiles.company,
        designation: alumniProfiles.designation,
        city: alumniProfiles.city,
        bio: alumniProfiles.bio,
      })
      .from(alumniProfiles)
      .innerJoin(users, eq(alumniProfiles.userId, users.id))
      .where(eq(users.uid, uid));

    const events = await db
      .select()
      .from(alumniEvents)
      .orderBy(desc(alumniEvents.id));

    const myRegistrations = await db
      .select({
        id: alumniEventRegistrations.id,
        eventId: alumniEventRegistrations.eventId,
        guests: alumniEventRegistrations.guests,
        registeredAt: alumniEventRegistrations.registeredAt,
      })
      .from(alumniEventRegistrations)
      .innerJoin(users, eq(alumniEventRegistrations.userId, users.id))
      .where(eq(users.uid, uid));

    return { profile: profile ?? null, events, myRegistrations };
  } catch (error) {
    console.error('Database alumni feed query failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function upsertAlumniProfileForUser(
  userId: number,
  input: {
    fullName: string;
    email: string;
    graduationYear: number;
    departmentName: string;
    company: string;
    designation: string;
    city: string;
    bio: string;
  },
) {
  try {
    const result = await db
      .insert(alumniProfiles)
      .values({
        userId,
        fullName: input.fullName.trim(),
        email: input.email.trim(),
        graduationYear: input.graduationYear,
        departmentName: input.departmentName.trim(),
        company: input.company.trim(),
        designation: input.designation.trim(),
        city: input.city.trim(),
        bio: input.bio.trim(),
      })
      .onConflictDoUpdate({
        target: alumniProfiles.userId,
        set: {
          fullName: input.fullName.trim(),
          email: input.email.trim(),
          graduationYear: input.graduationYear,
          departmentName: input.departmentName.trim(),
          company: input.company.trim(),
          designation: input.designation.trim(),
          city: input.city.trim(),
          bio: input.bio.trim(),
        },
      })
      .returning();
    return result[0];
  } catch (error) {
    console.error('Database alumni profile upsert failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function listSmartTimetableSlots() {
  try {
    return await db
      .select()
      .from(smartTimetableSlots)
      .orderBy(smartTimetableSlots.semester, smartTimetableSlots.periodNumber);
  } catch (error) {
    console.error('Database timetable query failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function createSmartTimetableSlot(
  userId: number,
  input: {
    department: string;
    semester: number;
    sectionName: string;
    dayOfWeek: string;
    periodNumber: number;
    timeSlot: string;
    subjectCode: string;
    subjectName: string;
    facultyName: string;
    roomName: string;
    roomType: string;
  },
) {
  try {
    const result = await db
      .insert(smartTimetableSlots)
      .values({
        createdByUserId: userId,
        department: input.department.trim() || 'Computer Science',
        semester: input.semester,
        sectionName: input.sectionName.trim() || 'A',
        dayOfWeek: input.dayOfWeek.trim(),
        periodNumber: input.periodNumber,
        timeSlot: input.timeSlot.trim(),
        subjectCode: input.subjectCode.trim().toUpperCase(),
        subjectName: input.subjectName.trim(),
        facultyName: input.facultyName.trim(),
        roomName: input.roomName.trim(),
        roomType: input.roomType === 'Laboratory' ? 'Laboratory' : 'Classroom',
      })
      .returning();
    return result[0];
  } catch (error) {
    console.error('Database timetable insert failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function listNoticesForUser(uid: string) {
  try {
    return await db
      .select({
        id: collegeNotices.id,
        title: collegeNotices.title,
        body: collegeNotices.body,
        category: collegeNotices.category,
        createdAt: collegeNotices.createdAt,
      })
      .from(collegeNotices)
      .innerJoin(users, eq(collegeNotices.userId, users.id))
      .where(eq(users.uid, uid))
      .orderBy(desc(collegeNotices.id));
  } catch (error) {
    console.error('Database notice query failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function createNoticeForUser(
  userId: number,
  input: { title: string; body: string; category?: string },
) {
  try {
    const result = await db
      .insert(collegeNotices)
      .values({
        userId,
        title: input.title.trim(),
        body: input.body.trim(),
        category: (input.category || 'General').trim(),
      })
      .returning();
    return result[0];
  } catch (error) {
    console.error('Database notice insert failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}
