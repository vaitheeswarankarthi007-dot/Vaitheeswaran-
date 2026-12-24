import { relations } from 'drizzle-orm';
import { integer, pgTable, serial, text, timestamp } from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name').notNull().default(''),
  role: text('role').notNull().default('student'),
  collegeName: text('college_name').notNull().default(''),
  department: text('department').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const hostelProfiles = pgTable('hostel_profiles', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  registerNumber: text('register_number').notNull(),
  studentName: text('student_name').notNull(),
  category: text('category').notNull().default('Hostel'),
  hostelName: text('hostel_name').notNull().default(''),
  blockName: text('block_name').notNull().default(''),
  roomNumber: text('room_number').notNull().default(''),
  busRoute: text('bus_route').notNull().default(''),
  boardingPoint: text('boarding_point').notNull().default(''),
  guardianPhone: text('guardian_phone').notNull().default(''),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const hostelLeaveRequests = pgTable('hostel_leave_requests', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  registerNumber: text('register_number').notNull(),
  studentName: text('student_name').notNull(),
  leaveType: text('leave_type').notNull().default('Weekend Outpass'),
  fromDate: text('from_date').notNull(),
  toDate: text('to_date').notNull(),
  reason: text('reason').notNull(),
  destination: text('destination').notNull().default(''),
  status: text('status').notNull().default('pending'),
  reviewNote: text('review_note').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow(),
});

export const digitalIdCards = pgTable('digital_id_cards', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  registerNumber: text('register_number').notNull(),
  studentName: text('student_name').notNull(),
  department: text('department').notNull().default(''),
  yearLabel: text('year_label').notNull().default('III Year'),
  sectionName: text('section_name').notNull().default('A'),
  bloodGroup: text('blood_group').notNull().default('O+'),
  qrToken: text('qr_token').notNull(),
  verifiedCount: integer('verified_count').notNull().default(0),
  issuedAt: timestamp('issued_at').defaultNow(),
});

export const alumniProfiles = pgTable('alumni_profiles', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  fullName: text('full_name').notNull(),
  email: text('email').notNull(),
  graduationYear: integer('graduation_year').notNull(),
  departmentName: text('department_name').notNull(),
  company: text('company').notNull().default(''),
  designation: text('designation').notNull().default(''),
  city: text('city').notNull().default(''),
  bio: text('bio').notNull().default(''),
  createdAt: timestamp('created_at').defaultNow(),
});

export const alumniEvents = pgTable('alumni_events', {
  id: serial('id').primaryKey(),
  createdByUserId: integer('created_by_user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  title: text('title').notNull(),
  eventDate: text('event_date').notNull(),
  eventTime: text('event_time').notNull(),
  venue: text('venue').notNull(),
  batchFocus: text('batch_focus').notNull().default('All Batches'),
  description: text('description').notNull(),
  createdAt: timestamp('created_at').defaultNow(),
});

export const alumniEventRegistrations = pgTable('alumni_event_registrations', {
  id: serial('id').primaryKey(),
  eventId: integer('event_id')
    .references(() => alumniEvents.id, { onDelete: 'cascade' })
    .notNull(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  attendeeName: text('attendee_name').notNull(),
  attendeeEmail: text('attendee_email').notNull(),
  guests: integer('guests').notNull().default(0),
  registeredAt: timestamp('registered_at').defaultNow(),
});

export const smartTimetableSlots = pgTable('smart_timetable_slots', {
  id: serial('id').primaryKey(),
  createdByUserId: integer('created_by_user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  department: text('department').notNull().default('Computer Science'),
  semester: integer('semester').notNull().default(5),
  sectionName: text('section_name').notNull().default('A'),
  dayOfWeek: text('day_of_week').notNull(),
  periodNumber: integer('period_number').notNull(),
  timeSlot: text('time_slot').notNull(),
  subjectCode: text('subject_code').notNull(),
  subjectName: text('subject_name').notNull(),
  facultyName: text('faculty_name').notNull(),
  roomName: text('room_name').notNull(),
  roomType: text('room_type').notNull().default('Classroom'),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const collegeNotices = pgTable('college_notices', {
  id: serial('id').primaryKey(),
  userId: integer('user_id')
    .references(() => users.id, { onDelete: 'cascade' })
    .notNull(),
  title: text('title').notNull(),
  body: text('body').notNull(),
  category: text('category').notNull().default('General'),
  createdAt: timestamp('created_at').defaultNow(),
});

export const usersRelations = relations(users, ({ one, many }) => ({
  hostelProfile: one(hostelProfiles, {
    fields: [users.id],
    references: [hostelProfiles.userId],
  }),
  digitalIdCard: one(digitalIdCards, {
    fields: [users.id],
    references: [digitalIdCards.userId],
  }),
  alumniProfile: one(alumniProfiles, {
    fields: [users.id],
    references: [alumniProfiles.userId],
  }),
  hostelLeaves: many(hostelLeaveRequests),
  alumniEventsCreated: many(alumniEvents),
  alumniRegistrations: many(alumniEventRegistrations),
  timetableSlots: many(smartTimetableSlots),
  notices: many(collegeNotices),
}));

export const hostelProfilesRelations = relations(hostelProfiles, ({ one }) => ({
  user: one(users, {
    fields: [hostelProfiles.userId],
    references: [users.id],
  }),
}));

export const hostelLeaveRequestsRelations = relations(hostelLeaveRequests, ({ one }) => ({
  user: one(users, {
    fields: [hostelLeaveRequests.userId],
    references: [users.id],
  }),
}));

export const digitalIdCardsRelations = relations(digitalIdCards, ({ one }) => ({
  user: one(users, {
    fields: [digitalIdCards.userId],
    references: [users.id],
  }),
}));

export const alumniProfilesRelations = relations(alumniProfiles, ({ one }) => ({
  user: one(users, {
    fields: [alumniProfiles.userId],
    references: [users.id],
  }),
}));

export const alumniEventsRelations = relations(alumniEvents, ({ one, many }) => ({
  creator: one(users, {
    fields: [alumniEvents.createdByUserId],
    references: [users.id],
  }),
  registrations: many(alumniEventRegistrations),
}));

export const alumniEventRegistrationsRelations = relations(alumniEventRegistrations, ({ one }) => ({
  event: one(alumniEvents, {
    fields: [alumniEventRegistrations.eventId],
    references: [alumniEvents.id],
  }),
  user: one(users, {
    fields: [alumniEventRegistrations.userId],
    references: [users.id],
  }),
}));

export const smartTimetableSlotsRelations = relations(smartTimetableSlots, ({ one }) => ({
  creator: one(users, {
    fields: [smartTimetableSlots.createdByUserId],
    references: [users.id],
  }),
}));

export const collegeNoticesRelations = relations(collegeNotices, ({ one }) => ({
  author: one(users, {
    fields: [collegeNotices.userId],
    references: [users.id],
  }),
}));
