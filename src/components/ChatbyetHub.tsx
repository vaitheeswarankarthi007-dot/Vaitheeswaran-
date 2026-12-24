import React, { useEffect, useMemo, useState } from 'react';
import {
  BadgeCheck,
  Bell,
  Building2,
  Bus,
  CalendarDays,
  CheckCircle2,
  Download,
  GraduationCap,
  IdCard,
  LayoutGrid,
  Printer,
  QrCode,
  Search,
  Shield,
  Users,
  XCircle,
} from 'lucide-react';
import { apiFetch, type Session } from '../lib/api';
import { APP_ZIP_DOWNLOAD_PATH, APP_ZIP_FILENAME } from './AndroidInstallControl';
import {
  CHATBYET_DAYS,
  CHATBYET_ROLES,
  generateQrMatrix,
  getChatbyetRolePermissions,
  qrMatrixToSvgString,
  sortSmartTimetableSlots,
  type ChatbyetRole,
  type SmartTimetableEntry,
} from '../lib/chatbyetLogic';

interface ChatbyetHubProps {
  session: Session;
  onDataMutated?: () => void;
}

type ModuleTab = 'overview' | 'hostel' | 'digital_id' | 'alumni' | 'timetable';

export function ChatbyetHub({ session, onDataMutated }: ChatbyetHubProps) {
  const defaultRole: ChatbyetRole =
    session.role === 'admin' ? 'super_admin' : session.role === 'faculty' ? 'staff' : 'student';

  const [activeTab, setActiveTab] = useState<ModuleTab>('overview');
  const [roleView, setRoleView] = useState<ChatbyetRole>(defaultRole);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Hostel / Day Scholar state
  const [hostelProfiles, setHostelProfiles] = useState<any[]>([]);
  const [hostelLeaves, setHostelLeaves] = useState<any[]>([]);
  const [hostelFilter, setHostelFilter] = useState<'all' | 'Hostel' | 'Day Scholar'>('all');
  const [selectedHostelStudentId, setSelectedHostelStudentId] = useState<number>(0);
  const [hCategory, setHCategory] = useState<'Hostel' | 'Day Scholar'>('Hostel');
  const [hHostelName, setHHostelName] = useState('Kaveri Men/Women Hostel');
  const [hBlockName, setHBlockName] = useState('Block A');
  const [hRoomNumber, setHRoomNumber] = useState('204');
  const [hBusRoute, setHBusRoute] = useState('Route 11 · Tambaram Shuttle');
  const [hBoardingPoint, setHBoardingPoint] = useState('Chromepet Bus Stop');
  const [hGuardianPhone, setHGuardianPhone] = useState('');

  const [leaveType, setLeaveType] = useState('Weekend Outpass');
  const [leaveFrom, setLeaveFrom] = useState(() => new Date().toISOString().slice(0, 10));
  const [leaveTo, setLeaveTo] = useState(() => new Date().toISOString().slice(0, 10));
  const [leaveDest, setLeaveDest] = useState('');
  const [leaveReason, setLeaveReason] = useState('');

  // Digital ID Card state
  const [idCards, setIdCards] = useState<any[]>([]);
  const [selectedCardStudentId, setSelectedCardStudentId] = useState<number>(0);
  const [idYearLabel, setIdYearLabel] = useState('III Year');
  const [idSection, setIdSection] = useState('A');
  const [idBlood, setIdBlood] = useState('O+');
  const [idPhotoDataUrl, setIdPhotoDataUrl] = useState('');
  const [verifyInput, setVerifyInput] = useState('');
  const [verifyResult, setVerifyResult] = useState<{
    valid: boolean;
    reason: string;
    student?: any;
  } | null>(null);

  // Alumni Meet state
  const [alumniData, setAlumniData] = useState<{
    profiles: any[];
    events: any[];
    registrations: any[];
    announcements: any[];
    gallery: any[];
  }>({ profiles: [], events: [], registrations: [], announcements: [], gallery: [] });
  const [alumniAuthTab, setAlumniAuthTab] = useState<'register' | 'login'>('register');
  const [alFullName, setAlFullName] = useState('');
  const [alEmail, setAlEmail] = useState('');
  const [alGradYear, setAlGradYear] = useState('2021');
  const [alDept, setAlDept] = useState('Computer Science');
  const [alCompany, setAlCompany] = useState('');
  const [alRoleTitle, setAlRoleTitle] = useState('');
  const [alCity, setAlCity] = useState('');
  const [alPassword, setAlPassword] = useState('');
  const [signedAlumni, setSignedAlumni] = useState<any | null>(null);

  const [evTitle, setEvTitle] = useState('');
  const [evDate, setEvDate] = useState('');
  const [evTime, setEvTime] = useState('10:00 AM');
  const [evVenue, setEvVenue] = useState('Main Auditorium');
  const [evBatch, setEvBatch] = useState('2015 – 2025 Batches');
  const [evDesc, setEvDesc] = useState('');

  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [galTitle, setGalTitle] = useState('');
  const [galYear, setGalYear] = useState('Batch 2022');
  const [galCaption, setGalCaption] = useState('');

  // Smart Timetable state
  const [ttSlots, setTtSlots] = useState<SmartTimetableEntry[]>([]);
  const [ttUpdates, setTtUpdates] = useState<any[]>([]);
  const [ttDay, setTtDay] = useState<string>('Monday');
  const [ttViewMode, setTtViewMode] = useState<'student' | 'faculty'>('student');
  const [ttFacultyFilter, setTtFacultyFilter] = useState<string>('all');
  const [ttSectionFilter, setTtSectionFilter] = useState<string>('all');

  const [newDay, setNewDay] = useState<string>('Saturday');
  const [newPeriod, setNewPeriod] = useState<string>('3');
  const [newTime, setNewTime] = useState('01:15 - 02:45');
  const [newCode, setNewCode] = useState('CS3596');
  const [newSubName, setNewSubName] = useState('Full-Stack Cloud Studio');
  const [newFaculty, setNewFaculty] = useState('Prof. A. Lakshmi');
  const [newRoom, setNewRoom] = useState('Innovation Lab 2');
  const [newRoomType, setNewRoomType] = useState<'Classroom' | 'Laboratory'>('Laboratory');
  const [newSem, setNewSem] = useState('5');
  const [newSec, setNewSec] = useState('A');

  const isActualStaff = session.role === 'faculty' || session.role === 'admin';
  const roleInfo = useMemo(() => getChatbyetRolePermissions(roleView), [roleView]);

  async function loadAll() {
    setError(null);
    try {
      const [hRes, idRes, alRes, ttRes] = await Promise.all([
        apiFetch<{ profiles: any[]; leaves: any[] }>('/api/chatbyet/hostel'),
        apiFetch<{ cards: any[] }>('/api/chatbyet/digital-id'),
        apiFetch<any>('/api/chatbyet/alumni'),
        apiFetch<{ slots: SmartTimetableEntry[]; updates: any[] }>('/api/chatbyet/timetable'),
      ]);
      setHostelProfiles(hRes.profiles ?? []);
      setHostelLeaves(hRes.leaves ?? []);
      if (hRes.profiles?.length && !selectedHostelStudentId) {
        const first = hRes.profiles[0];
        setSelectedHostelStudentId(first.studentId);
        setHCategory(first.category === 'Day Scholar' ? 'Day Scholar' : 'Hostel');
        if (first.hostelName) setHHostelName(first.hostelName);
        if (first.blockName) setHBlockName(first.blockName);
        if (first.roomNumber) setHRoomNumber(first.roomNumber);
        if (first.busRoute) setHBusRoute(first.busRoute);
        if (first.boardingPoint) setHBoardingPoint(first.boardingPoint);
        if (first.guardianPhone) setHGuardianPhone(first.guardianPhone);
      }

      setIdCards(idRes.cards ?? []);
      if (idRes.cards?.length && !selectedCardStudentId) {
        const firstCard = idRes.cards[0];
        setSelectedCardStudentId(firstCard.studentId);
        setIdYearLabel(firstCard.yearLabel || 'III Year');
        setIdSection(firstCard.sectionName || 'A');
        setIdBlood(firstCard.bloodGroup || 'O+');
        setVerifyInput(firstCard.qrToken || '');
      }

      setAlumniData(alRes);
      setTtSlots(ttRes.slots ?? []);
      setTtUpdates(ttRes.updates ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load CHATBYET workspace.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
  }, [session.userId]);

  const activeHostelStudent = useMemo(
    () => hostelProfiles.find((p) => p.studentId === selectedHostelStudentId) ?? hostelProfiles[0] ?? null,
    [hostelProfiles, selectedHostelStudentId]
  );

  const activeDigitalCard = useMemo(
    () => idCards.find((c) => c.studentId === selectedCardStudentId) ?? idCards[0] ?? null,
    [idCards, selectedCardStudentId]
  );

  const qrSvg = useMemo(() => {
    if (!activeDigitalCard?.qrToken) return '';
    return qrMatrixToSvgString(generateQrMatrix(activeDigitalCard.qrToken), 160);
  }, [activeDigitalCard?.qrToken]);

  const filteredHostelProfiles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return hostelProfiles.filter((p) => {
      if (hostelFilter !== 'all' && p.category !== hostelFilter) return false;
      if (!q) return true;
      return `${p.name} ${p.registerNumber} ${p.departmentCode} ${p.hostelName} ${p.roomNumber} ${p.busRoute} ${p.boardingPoint}`
        .toLowerCase()
        .includes(q);
    });
  }, [hostelProfiles, hostelFilter, searchQuery]);

  const distinctFaculties = useMemo(
    () => Array.from(new Set(ttSlots.map((s) => s.facultyName))).sort(),
    [ttSlots]
  );
  const distinctSections = useMemo(
    () => Array.from(new Set(ttSlots.map((s) => `${s.semester}-${s.sectionName}`))).sort(),
    [ttSlots]
  );

  const visibleTimetableSlots = useMemo(
    () =>
      sortSmartTimetableSlots(ttSlots, {
        day: ttDay,
        mode: ttViewMode,
        facultyFilter: ttFacultyFilter,
        sectionFilter: ttSectionFilter,
        search: searchQuery,
      }),
    [ttSlots, ttDay, ttViewMode, ttFacultyFilter, ttSectionFilter, searchQuery]
  );

  function selectHostelStudent(studentId: number) {
    setSelectedHostelStudentId(studentId);
    const found = hostelProfiles.find((p) => p.studentId === studentId);
    if (!found) return;
    setHCategory(found.category === 'Day Scholar' ? 'Day Scholar' : 'Hostel');
    setHHostelName(found.hostelName || 'Kaveri Men/Women Hostel');
    setHBlockName(found.blockName || 'Block A');
    setHRoomNumber(found.roomNumber || '204');
    setHBusRoute(found.busRoute || 'Route 11 · Tambaram Shuttle');
    setHBoardingPoint(found.boardingPoint || 'Chromepet Bus Stop');
    setHGuardianPhone(found.guardianPhone || '');
  }

  function selectDigitalCardStudent(studentId: number) {
    setSelectedCardStudentId(studentId);
    const found = idCards.find((c) => c.studentId === studentId);
    if (!found) return;
    setIdYearLabel(found.yearLabel || 'III Year');
    setIdSection(found.sectionName || 'A');
    setIdBlood(found.bloodGroup || 'O+');
    setIdPhotoDataUrl(found.photoDataUrl || '');
    setVerifyInput(found.qrToken || '');
    setVerifyResult(null);
  }

  async function handleSaveHostelProfile(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await apiFetch('/api/chatbyet/hostel/profile', {
        method: 'PUT',
        body: JSON.stringify({
          studentId: activeHostelStudent?.studentId,
          category: hCategory,
          hostelName: hHostelName,
          blockName: hBlockName,
          roomNumber: hRoomNumber,
          busRoute: hBusRoute,
          boardingPoint: hBoardingPoint,
          guardianPhone: hGuardianPhone,
        }),
      });
      setNotice(`Saved ${hCategory} record for ${activeHostelStudent?.name ?? 'student'}.`);
      await loadAll();
      onDataMutated?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save hostel allocation.');
    }
  }

  async function handleSubmitHostelLeave(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await apiFetch('/api/chatbyet/hostel/leaves', {
        method: 'POST',
        body: JSON.stringify({
          studentId: activeHostelStudent?.studentId,
          leaveType,
          fromDate: leaveFrom,
          toDate: leaveTo,
          destination: leaveDest,
          reason: leaveReason,
        }),
      });
      setLeaveReason('');
      setLeaveDest('');
      setNotice('Hostel leave request submitted.');
      await loadAll();
      onDataMutated?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not submit hostel leave.');
    }
  }

  async function handleReviewHostelLeave(id: number, status: 'approved' | 'rejected') {
    setError(null);
    setNotice(null);
    try {
      await apiFetch(`/api/chatbyet/hostel/leaves/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      setNotice(`Hostel leave #${id} ${status}.`);
      await loadAll();
      onDataMutated?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to review leave.');
    }
  }

  function handlePhotoFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 280_000) {
      setError('Select a photo smaller than 280 KB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setIdPhotoDataUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  }

  async function handleSaveDigitalId(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await apiFetch('/api/chatbyet/digital-id', {
        method: 'PUT',
        body: JSON.stringify({
          studentId: activeDigitalCard?.studentId,
          yearLabel: idYearLabel,
          sectionName: idSection,
          bloodGroup: idBlood,
          photoDataUrl: idPhotoDataUrl || undefined,
        }),
      });
      setNotice(`Digital ID card updated & QR token synced for ${activeDigitalCard?.registerNumber}.`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update Digital ID card.');
    }
  }

  async function handleVerifyQr(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      const res = await apiFetch<{ valid: boolean; reason: string; student?: any }>('/api/chatbyet/digital-id/verify', {
        method: 'POST',
        body: JSON.stringify({ qrPayload: verifyInput }),
      });
      setVerifyResult(res);
      if (res.valid) await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification request failed.');
    }
  }

  function handleDownloadIdSvg() {
    if (!activeDigitalCard) return;
    const escXml = (v: unknown) =>
      String(v ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    const svg = qrMatrixToSvgString(generateQrMatrix(activeDigitalCard.qrToken), 320);
    const cardSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="540" height="320" viewBox="0 0 540 320">
      <rect width="540" height="320" rx="20" fill="#ffffff" stroke="#cbd5e1" stroke-width="2"/>
      <rect width="540" height="72" rx="20" fill="#102A43"/>
      <rect y="52" width="540" height="20" fill="#102A43"/>
      <text x="24" y="34" fill="#ffffff" font-family="sans-serif" font-size="18" font-weight="800">${escXml(activeDigitalCard.collegeName)}</text>
      <text x="24" y="54" fill="#bfdbfe" font-family="sans-serif" font-size="11" font-weight="600">CHATBYET VERIFIED STUDENT DIGITAL ID</text>
      <text x="24" y="114" fill="#0f172a" font-family="sans-serif" font-size="20" font-weight="800">${escXml(activeDigitalCard.name)}</text>
      <text x="24" y="140" fill="#2563eb" font-family="sans-serif" font-size="14" font-weight="700">${escXml(activeDigitalCard.registerNumber)}</text>
      <text x="24" y="170" fill="#334155" font-family="sans-serif" font-size="13">${escXml(activeDigitalCard.departmentName)}</text>
      <text x="24" y="196" fill="#334155" font-family="sans-serif" font-size="13">${escXml(activeDigitalCard.yearLabel)} · Section ${escXml(activeDigitalCard.sectionName)} · Blood ${escXml(activeDigitalCard.bloodGroup)}</text>
      <text x="24" y="224" fill="#334155" font-family="sans-serif" font-size="13">Category: ${escXml(activeDigitalCard.scholarCategory)}</text>
      <text x="24" y="286" fill="#64748b" font-family="monospace" font-size="10">${escXml(activeDigitalCard.qrToken)}</text>
      <g transform="translate(360, 100) scale(0.48)">${svg}</g>
    </svg>`;
    const blob = new Blob([cardSvg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `CHATBYET-ID-${activeDigitalCard.registerNumber}.svg`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  async function handleAlumniAuthSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      if (alumniAuthTab === 'register') {
        const res = await apiFetch<{ profile: any }>('/api/chatbyet/alumni/register', {
          method: 'POST',
          body: JSON.stringify({
            collegeId: session.collegeId,
            fullName: alFullName,
            email: alEmail,
            graduationYear: Number(alGradYear),
            departmentName: alDept,
            company: alCompany,
            designation: alRoleTitle,
            city: alCity,
            password: alPassword || 'alumni123',
          }),
        });
        setSignedAlumni(res.profile);
        setNotice(`Alumni profile saved for ${res.profile.fullName}.`);
      } else {
        const res = await apiFetch<{ profile: any }>('/api/chatbyet/alumni/login', {
          method: 'POST',
          body: JSON.stringify({
            collegeId: session.collegeId,
            email: alEmail,
            password: alPassword,
          }),
        });
        setSignedAlumni(res.profile);
        setNotice(`Signed in as Alumni: ${res.profile.fullName} (Batch ${res.profile.graduationYear}).`);
      }
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Alumni authentication error.');
    }
  }

  async function handleCreateAlumniEvent(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await apiFetch('/api/chatbyet/alumni/events', {
        method: 'POST',
        body: JSON.stringify({
          title: evTitle,
          eventDate: evDate,
          eventTime: evTime,
          venue: evVenue,
          batchFocus: evBatch,
          description: evDesc,
        }),
      });
      setEvTitle('');
      setEvDesc('');
      setNotice('Alumni Meet event published & reunion announcement broadcasted.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create alumni event.');
    }
  }

  async function handleRsvpEvent(eventId: number) {
    setError(null);
    setNotice(null);
    try {
      const attendeeName = signedAlumni?.fullName || session.name;
      const attendeeEmail =
        signedAlumni?.email || `${session.name.toLowerCase().replace(/[^a-z0-9]/g, '.')}@campus.chatbyet.edu`;
      await apiFetch(`/api/chatbyet/alumni/events/${eventId}/rsvp`, {
        method: 'POST',
        body: JSON.stringify({
          collegeId: session.collegeId,
          attendeeName,
          attendeeEmail,
          graduationYear: signedAlumni?.graduationYear || 2025,
          departmentName: signedAlumni?.departmentName || 'Computer Science',
          guests: 0,
        }),
      });
      setNotice(`RSVP confirmed for ${attendeeName}.`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not complete event RSVP.');
    }
  }

  async function handleAddAnnouncement(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await apiFetch('/api/chatbyet/alumni/announcements', {
        method: 'POST',
        body: JSON.stringify({ title: annTitle, body: annBody }),
      });
      setAnnTitle('');
      setAnnBody('');
      setNotice('Reunion announcement posted.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to post announcement.');
    }
  }

  async function handleAddGallery(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await apiFetch('/api/chatbyet/alumni/gallery', {
        method: 'POST',
        body: JSON.stringify({ title: galTitle, yearLabel: galYear, caption: galCaption, paletteKey: 'teal' }),
      });
      setGalTitle('');
      setGalCaption('');
      setNotice('Added reunion highlight to Alumni Photo Gallery.');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add gallery item.');
    }
  }

  async function handleAddTimetableSlot(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    try {
      await apiFetch('/api/chatbyet/timetable', {
        method: 'POST',
        body: JSON.stringify({
          semester: Number(newSem),
          sectionName: newSec,
          dayOfWeek: newDay,
          periodNumber: Number(newPeriod),
          timeSlot: newTime,
          subjectCode: newCode,
          subjectName: newSubName,
          facultyName: newFaculty,
          roomName: newRoom,
          roomType: newRoomType,
        }),
      });
      setTtDay(newDay);
      setNotice(`Saved ${newDay} Period ${newPeriod} (${newCode}) and sent update notification.`);
      await loadAll();
      onDataMutated?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save timetable slot.');
    }
  }

  const tabs: Array<{ id: ModuleTab; label: string; icon: React.ReactNode }> = [
    { id: 'overview', label: 'Overview', icon: <LayoutGrid className="w-4 h-4" /> },
    { id: 'hostel', label: 'Hostel / Day Scholar', icon: <Building2 className="w-4 h-4" /> },
    { id: 'digital_id', label: 'Digital ID Card', icon: <IdCard className="w-4 h-4" /> },
    { id: 'alumni', label: 'Alumni Meet', icon: <Users className="w-4 h-4" /> },
    { id: 'timetable', label: 'Smart Timetable', icon: <CalendarDays className="w-4 h-4" /> },
  ];

  const hostelCount = hostelProfiles.filter((p) => p.category === 'Hostel').length;
  const dayCount = hostelProfiles.filter((p) => p.category === 'Day Scholar').length;
  const pendingHostelLeaves = hostelLeaves.filter((l) => l.status === 'pending').length;

  return (
    <div className="space-y-5">
      {/* Header & Role/Search Toolbar */}
      <div className="sb-card p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="min-w-0">
            <div className="text-xs font-semibold uppercase tracking-wider text-[#2563EB] dark:text-blue-400">
              CHATBYET · Smart College Management Platform
            </div>
            <h2 className="text-xl font-extrabold text-[#102A43] dark:text-white tracking-tight mt-0.5">
              Unified Campus Operations Suite
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
              {roleInfo.label} view · {roleInfo.scopeSummary}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative min-w-[200px] flex-1 sm:flex-initial">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search CHATBYET..."
                className="w-full pl-9 pr-3 py-2 text-xs rounded-xl"
              />
            </div>

            <select
              aria-label="Preview institutional role"
              value={roleView}
              onChange={(e) => setRoleView(e.target.value as ChatbyetRole)}
              className="px-3 py-2 text-xs font-semibold rounded-xl"
            >
              {CHATBYET_ROLES.map((r) => (
                <option key={r.id} value={r.id}>
                  Role: {r.label}
                </option>
              ))}
            </select>

            <a
              href={APP_ZIP_DOWNLOAD_PATH}
              download={APP_ZIP_FILENAME}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-[#0B57D0] hover:bg-[#083B96] text-white shadow-xs transition-colors whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>Download App .ZIP</span>
            </a>
          </div>
        </div>

        {/* Module Navigation Strip */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {tabs.map((t) => {
            const active = activeTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setActiveTab(t.id)}
                className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#102A43] dark:bg-blue-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {t.icon}
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {error && (
        <div className="rounded-xl bg-red-50 dark:bg-red-950/50 border border-red-200 dark:border-red-800 px-4 py-3 text-xs font-medium text-red-700 dark:text-red-300">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 px-4 py-3 text-xs font-medium text-emerald-700 dark:text-emerald-300 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{notice}</span>
        </div>
      )}

      {loading ? (
        <div className="sb-card p-8 text-center text-sm text-slate-500 dark:text-slate-400">
          Loading CHATBYET campus workspace...
        </div>
      ) : (
        <>
          {/* OVERVIEW */}
          {activeTab === 'overview' && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <button
                  type="button"
                  onClick={() => setActiveTab('hostel')}
                  className="sb-card sb-interactive-card p-5 text-left cursor-pointer"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">Hostel / Day Scholar</span>
                    <Building2 className="w-4 h-4 text-[#2563EB]" aria-hidden="true" />
                  </div>
                  <div className="mt-2 text-2xl font-extrabold text-[#102A43] dark:text-white tabular-nums">
                    {hostelProfiles.length} Students
                  </div>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                    {hostelCount} Hostel · {dayCount} Day Scholar · {pendingHostelLeaves} Pending Leaves
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('digital_id')}
                  className="sb-card sb-interactive-card p-5 text-left cursor-pointer"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">Digital ID Card</span>
                    <QrCode className="w-4 h-4 text-[#0D9488]" aria-hidden="true" />
                  </div>
                  <div className="mt-2 text-2xl font-extrabold text-[#102A43] dark:text-white tabular-nums">
                    {idCards.length} Issued
                  </div>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                    Cryptographic QR · Print &amp; SVG export · Live gate check
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('alumni')}
                  className="sb-card sb-interactive-card p-5 text-left cursor-pointer"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">Alumni Meet</span>
                    <GraduationCap className="w-4 h-4 text-[#2563EB]" aria-hidden="true" />
                  </div>
                  <div className="mt-2 text-2xl font-extrabold text-[#102A43] dark:text-white tabular-nums">
                    {alumniData.events.length} Events
                  </div>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                    {alumniData.profiles.length} Verified Alumni · {alumniData.gallery.length} Gallery Highlights
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setActiveTab('timetable')}
                  className="sb-card sb-interactive-card p-5 text-left cursor-pointer"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">Smart Timetable</span>
                    <CalendarDays className="w-4 h-4 text-[#0D9488]" aria-hidden="true" />
                  </div>
                  <div className="mt-2 text-2xl font-extrabold text-[#102A43] dark:text-white tabular-nums">
                    {ttSlots.length} Periods
                  </div>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                    Monday – Saturday · Classroom &amp; Laboratory scheduling
                  </p>
                </button>
              </div>

              {/* 6-Role Institutional Access Matrix */}
              <div className="sb-card p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Shield className="w-4 h-4 text-[#2563EB]" aria-hidden="true" />
                    <h3 className="text-sm font-bold text-[#102A43] dark:text-white">
                      Role-Based Access Governance (6 Institutional Roles)
                    </h3>
                  </div>
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    Authenticated session: {session.role}
                  </span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                  {CHATBYET_ROLES.map((r) => (
                    <div
                      key={r.id}
                      className={`rounded-xl border p-3.5 transition-colors ${
                        roleView === r.id
                          ? 'border-[#2563EB] bg-blue-50/70 dark:bg-blue-950/30'
                          : 'border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-800/50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#102A43] dark:text-white">{r.label}</span>
                        <button
                          type="button"
                          onClick={() => setRoleView(r.id)}
                          className="text-[11px] font-semibold text-[#2563EB] dark:text-blue-400 hover:underline cursor-pointer"
                        >
                          {roleView === r.id ? 'Active Preview' : 'Preview'}
                        </button>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 leading-relaxed">
                        {r.scopeSummary}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* HOSTEL / DAY SCHOLAR */}
          {activeTab === 'hostel' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              <div className="lg:col-span-2 space-y-5">
                <div className="sb-card p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-base font-bold text-[#102A43] dark:text-white">
                      Student-Wise Hostel &amp; Day Scholar Directory
                    </h3>
                    <div className="flex items-center gap-1.5">
                      {(['all', 'Hostel', 'Day Scholar'] as const).map((cat) => (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setHostelFilter(cat)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                            hostelFilter === cat
                              ? 'bg-[#2563EB] text-white'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                          }`}
                        >
                          {cat === 'all' ? 'All' : cat}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    {filteredHostelProfiles.map((p) => (
                      <div
                        key={p.studentId}
                        className="rounded-xl border border-slate-200 dark:border-slate-700 p-3.5 flex flex-wrap items-center justify-between gap-3 bg-slate-50/60 dark:bg-slate-800/40"
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-bold text-[#102A43] dark:text-white">
                            {p.name} · <span className="tabular-nums text-[#2563EB] dark:text-blue-400">{p.registerNumber}</span>
                          </div>
                          <div className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                            {p.category === 'Hostel' ? (
                              <span className="inline-flex items-center gap-1.5">
                                <Building2 className="w-3.5 h-3.5 text-[#2563EB]" aria-hidden="true" />
                                Hostel · {p.hostelName} · {p.blockName} · Room {p.roomNumber}
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1.5">
                                <Bus className="w-3.5 h-3.5 text-[#0D9488]" aria-hidden="true" />
                                Day Scholar · {p.busRoute} · Stop: {p.boardingPoint}
                              </span>
                            )}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => selectHostelStudent(p.studentId)}
                          className="px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-[#102A43] dark:text-slate-100 hover:border-[#2563EB] cursor-pointer"
                        >
                          Select
                        </button>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Hostel Leave Requests */}
                <div className="sb-card p-5 space-y-3">
                  <h3 className="text-base font-bold text-[#102A43] dark:text-white">
                    Hostel Leave &amp; Outpass Approvals
                  </h3>
                  {hostelLeaves.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400">No hostel leave requests yet.</p>
                  ) : (
                    <div className="space-y-2.5">
                      {hostelLeaves.map((lv) => (
                        <div
                          key={lv.id}
                          className="rounded-xl border border-slate-200 dark:border-slate-700 p-3.5 flex flex-wrap items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <div className="text-sm font-bold text-[#102A43] dark:text-white">
                              {lv.studentName} ({lv.registerNumber}) · {lv.leaveType}
                            </div>
                            <div className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 tabular-nums">
                              {lv.from_date} to {lv.to_date} · {lv.destination || 'Local'} · {lv.reason}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                              Status: <strong className="uppercase">{lv.status}</strong>
                              {lv.reviewed_by_name ? ` · Reviewed by ${lv.reviewed_by_name}` : ''}
                            </div>
                          </div>
                          {isActualStaff && lv.status === 'pending' && (
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => handleReviewHostelLeave(lv.id, 'approved')}
                                className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                              >
                                Approve
                              </button>
                              <button
                                type="button"
                                onClick={() => handleReviewHostelLeave(lv.id, 'rejected')}
                                className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer"
                              >
                                Reject
                              </button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Right Column: Allocation Editor + Leave Form */}
              <div className="space-y-5">
                <form onSubmit={handleSaveHostelProfile} className="sb-card p-5 space-y-3">
                  <h3 className="text-sm font-bold text-[#102A43] dark:text-white">
                    Category &amp; Transport / Room Allocation
                  </h3>
                  {hostelProfiles.length > 1 && (
                    <select
                      aria-label="Select student for hostel allocation"
                      value={activeHostelStudent?.studentId ?? ''}
                      onChange={(e) => selectHostelStudent(Number(e.target.value))}
                      className="w-full px-3 py-2 text-xs rounded-xl"
                    >
                      {hostelProfiles.map((p) => (
                        <option key={p.studentId} value={p.studentId}>
                          {p.registerNumber} — {p.name}
                        </option>
                      ))}
                    </select>
                  )}

                  <div className="grid grid-cols-2 gap-2">
                    {(['Hostel', 'Day Scholar'] as const).map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setHCategory(c)}
                        className={`py-2 px-3 rounded-xl text-xs font-bold border cursor-pointer ${
                          hCategory === c
                            ? 'bg-[#2563EB] text-white border-[#2563EB]'
                            : 'bg-slate-50 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        {c}
                      </button>
                    ))}
                  </div>

                  {hCategory === 'Hostel' ? (
                    <>
                      <input
                        type="text"
                        value={hHostelName}
                        onChange={(e) => setHHostelName(e.target.value)}
                        placeholder="Hostel Name"
                        className="w-full px-3 py-2 text-xs rounded-xl"
                      />
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={hBlockName}
                          onChange={(e) => setHBlockName(e.target.value)}
                          placeholder="Block (e.g. Block A)"
                          className="w-full px-3 py-2 text-xs rounded-xl"
                        />
                        <input
                          type="text"
                          value={hRoomNumber}
                          onChange={(e) => setHRoomNumber(e.target.value)}
                          placeholder="Room No"
                          className="w-full px-3 py-2 text-xs rounded-xl"
                        />
                      </div>
                    </>
                  ) : (
                    <>
                      <input
                        type="text"
                        value={hBusRoute}
                        onChange={(e) => setHBusRoute(e.target.value)}
                        placeholder="Bus Route (e.g. Route 11 · Tambaram)"
                        className="w-full px-3 py-2 text-xs rounded-xl"
                      />
                      <input
                        type="text"
                        value={hBoardingPoint}
                        onChange={(e) => setHBoardingPoint(e.target.value)}
                        placeholder="Boarding Stop"
                        className="w-full px-3 py-2 text-xs rounded-xl"
                      />
                    </>
                  )}
                  <input
                    type="tel"
                    value={hGuardianPhone}
                    onChange={(e) => setHGuardianPhone(e.target.value)}
                    placeholder="Guardian Phone (10 digits)"
                    className="w-full px-3 py-2 text-xs rounded-xl"
                  />
                  <button
                    type="submit"
                    className="w-full py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-bold cursor-pointer"
                  >
                    Save Category Allocation
                  </button>
                </form>

                <form onSubmit={handleSubmitHostelLeave} className="sb-card p-5 space-y-3">
                  <h3 className="text-sm font-bold text-[#102A43] dark:text-white">Apply Hostel Outpass</h3>
                  <select
                    value={leaveType}
                    onChange={(e) => setLeaveType(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-xl"
                  >
                    <option>Weekend Outpass</option>
                    <option>Medical Leave</option>
                    <option>Home Visit</option>
                    <option>Emergency</option>
                  </select>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="date"
                      value={leaveFrom}
                      onChange={(e) => setLeaveFrom(e.target.value)}
                      className="w-full px-2.5 py-2 text-xs rounded-xl"
                    />
                    <input
                      type="date"
                      value={leaveTo}
                      onChange={(e) => setLeaveTo(e.target.value)}
                      className="w-full px-2.5 py-2 text-xs rounded-xl"
                    />
                  </div>
                  <input
                    type="text"
                    value={leaveDest}
                    onChange={(e) => setLeaveDest(e.target.value)}
                    placeholder="Destination city"
                    className="w-full px-3 py-2 text-xs rounded-xl"
                  />
                  <textarea
                    rows={2}
                    value={leaveReason}
                    onChange={(e) => setLeaveReason(e.target.value)}
                    placeholder="Outpass reason..."
                    className="w-full px-3 py-2 text-xs rounded-xl"
                  />
                  <button
                    type="submit"
                    className="w-full py-2.5 rounded-xl bg-[#102A43] hover:bg-[#1E3A5F] text-white text-xs font-bold cursor-pointer"
                  >
                    Submit Leave Request
                  </button>
                </form>
              </div>
            </div>
          )}

          {/* DIGITAL ID CARD */}
          {activeTab === 'digital_id' && activeDigitalCard && (
            <div className="grid grid-cols-1 lg:grid-cols-5 gap-5">
              <div className="lg:col-span-3 space-y-4">
                <div className="sb-card overflow-hidden">
                  <div className="bg-brand-gradient px-6 py-4 text-white flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-white/15 border border-white/25 flex items-center justify-center">
                        <GraduationCap className="w-5 h-5 text-white" aria-hidden="true" />
                      </div>
                      <div>
                        <div className="text-sm font-extrabold tracking-tight">{activeDigitalCard.collegeName}</div>
                        <div className="text-[11px] text-blue-100">
                          CHATBYET Verified Digital Identity · {activeDigitalCard.academicYear}
                        </div>
                      </div>
                    </div>
                    <BadgeCheck className="w-6 h-6 text-emerald-300 shrink-0" aria-hidden="true" />
                  </div>

                  <div className="p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
                    <div className="flex items-start gap-4">
                      {activeDigitalCard.photoDataUrl ? (
                        <img
                          src={activeDigitalCard.photoDataUrl}
                          alt={activeDigitalCard.name}
                          className="w-20 h-24 rounded-2xl object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                        />
                      ) : (
                        <div className="w-20 h-24 rounded-2xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-xl font-extrabold text-[#102A43] dark:text-blue-300 shrink-0">
                          {activeDigitalCard.name
                            .split(' ')
                            .map((w: string) => w[0])
                            .slice(0, 2)
                            .join('')
                            .toUpperCase()}
                        </div>
                      )}
                      <div className="space-y-1">
                        <h3 className="text-lg font-extrabold text-[#102A43] dark:text-white">
                          {activeDigitalCard.name}
                        </h3>
                        <div className="text-xs font-bold text-[#2563EB] dark:text-blue-400 tabular-nums">
                          Reg No: {activeDigitalCard.registerNumber}
                        </div>
                        <div className="text-xs text-slate-600 dark:text-slate-300">
                          {activeDigitalCard.departmentName} ({activeDigitalCard.departmentCode})
                        </div>
                        <div className="text-xs text-slate-600 dark:text-slate-300">
                          {activeDigitalCard.yearLabel} · Section {activeDigitalCard.sectionName} · Blood{' '}
                          {activeDigitalCard.bloodGroup}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400">
                          Category: {activeDigitalCard.scholarCategory} · Scans: {activeDigitalCard.verifiedCount}
                        </div>
                      </div>
                    </div>

                    <div className="rounded-2xl bg-white p-2.5 border border-slate-200 shadow-xs shrink-0 self-center sm:self-auto">
                      <div
                        aria-label="Digital ID QR Code"
                        dangerouslySetInnerHTML={{ __html: qrSvg }}
                      />
                    </div>
                  </div>

                  <div className="px-6 pb-5 pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
                    <code className="text-[11px] font-mono text-slate-500 dark:text-slate-400 break-all">
                      {activeDigitalCard.qrToken}
                    </code>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleDownloadIdSvg}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Download Card</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => window.print()}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Print</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-2 space-y-4">
                <form onSubmit={handleSaveDigitalId} className="sb-card p-5 space-y-3">
                  <h3 className="text-sm font-bold text-[#102A43] dark:text-white">
                    Customize Digital ID &amp; Photo
                  </h3>
                  {idCards.length > 1 && (
                    <select
                      aria-label="Select student Digital ID"
                      value={activeDigitalCard.studentId}
                      onChange={(e) => selectDigitalCardStudent(Number(e.target.value))}
                      className="w-full px-3 py-2 text-xs rounded-xl"
                    >
                      {idCards.map((c) => (
                        <option key={c.studentId} value={c.studentId}>
                          {c.registerNumber} — {c.name}
                        </option>
                      ))}
                    </select>
                  )}
                  <div className="grid grid-cols-3 gap-2">
                    <input
                      type="text"
                      value={idYearLabel}
                      onChange={(e) => setIdYearLabel(e.target.value)}
                      placeholder="III Year"
                      className="px-2.5 py-2 text-xs rounded-xl"
                    />
                    <input
                      type="text"
                      value={idSection}
                      onChange={(e) => setIdSection(e.target.value)}
                      placeholder="Sec A"
                      className="px-2.5 py-2 text-xs rounded-xl"
                    />
                    <input
                      type="text"
                      value={idBlood}
                      onChange={(e) => setIdBlood(e.target.value)}
                      placeholder="O+"
                      className="px-2.5 py-2 text-xs rounded-xl"
                    />
                  </div>
                  <label className="block text-xs text-slate-600 dark:text-slate-300">
                    <span className="font-semibold">Student Photograph (optional, max 280 KB)</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handlePhotoFileChange}
                      className="mt-1 block w-full text-xs"
                    />
                  </label>
                  <button
                    type="submit"
                    className="w-full py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-bold cursor-pointer"
                  >
                    Update &amp; Regenerate QR
                  </button>
                </form>

                <form onSubmit={handleVerifyQr} className="sb-card p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-[#102A43] dark:text-white">Live QR Verification</h3>
                    <button
                      type="button"
                      onClick={() => setVerifyInput(activeDigitalCard.qrToken)}
                      className="text-[11px] font-semibold text-[#2563EB] dark:text-blue-400 hover:underline cursor-pointer"
                    >
                      Use Active Token
                    </button>
                  </div>
                  <input
                    type="text"
                    value={verifyInput}
                    onChange={(e) => setVerifyInput(e.target.value)}
                    placeholder="CHATBYET-ID|SB01|21CS001|..."
                    className="w-full px-3 py-2 text-xs font-mono rounded-xl"
                  />
                  <button
                    type="submit"
                    className="w-full py-2.5 rounded-xl bg-[#0D9488] hover:bg-[#0F766E] text-white text-xs font-bold cursor-pointer"
                  >
                    Verify Digital ID QR
                  </button>
                  {verifyResult && (
                    <div
                      className={`rounded-xl p-3 text-xs flex items-start gap-2 ${
                        verifyResult.valid
                          ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                          : 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800'
                      }`}
                    >
                      {verifyResult.valid ? (
                        <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                      ) : (
                        <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      )}
                      <span>{verifyResult.reason}</span>
                    </div>
                  )}
                </form>
              </div>
            </div>
          )}

          {/* ALUMNI MEET */}
          {activeTab === 'alumni' && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                {/* Alumni Events + Announcements */}
                <div className="lg:col-span-2 space-y-5">
                  <div className="sb-card p-5 space-y-3">
                    <h3 className="text-base font-bold text-[#102A43] dark:text-white">
                      Upcoming Alumni Meets &amp; Reunion Events
                    </h3>
                    <div className="space-y-3">
                      {alumniData.events.map((ev) => (
                        <div
                          key={ev.id}
                          className="rounded-xl border border-slate-200 dark:border-slate-700 p-4 flex flex-wrap items-center justify-between gap-3"
                        >
                          <div className="min-w-0 flex-1">
                            <div className="text-sm font-bold text-[#102A43] dark:text-white">{ev.title}</div>
                            <div className="text-xs text-[#2563EB] dark:text-blue-400 font-semibold mt-0.5 tabular-nums">
                              {ev.eventDate} · {ev.eventTime} · {ev.venue} · {ev.batchFocus}
                            </div>
                            <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">{ev.description}</p>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                              {ev.attendeeCount} registered · Hosted by {ev.createdByName}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleRsvpEvent(ev.id)}
                            className="px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-bold cursor-pointer shrink-0"
                          >
                            Register / RSVP
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Alumni Directory */}
                  <div className="sb-card p-5 space-y-3">
                    <h3 className="text-base font-bold text-[#102A43] dark:text-white">
                      Verified Alumni Directory
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {alumniData.profiles
                        .filter((p) =>
                          `${p.fullName} ${p.departmentName} ${p.company} ${p.graduationYear}`
                            .toLowerCase()
                            .includes(searchQuery.trim().toLowerCase())
                        )
                        .map((p) => (
                          <div
                            key={p.id}
                            className="rounded-xl border border-slate-200 dark:border-slate-700 p-3.5 bg-slate-50/70 dark:bg-slate-800/40"
                          >
                            <div className="text-sm font-bold text-[#102A43] dark:text-white">{p.fullName}</div>
                            <div className="text-xs text-[#0D9488] dark:text-teal-400 font-semibold tabular-nums">
                              Batch {p.graduationYear} · {p.departmentName}
                            </div>
                            <div className="text-xs text-slate-600 dark:text-slate-300 mt-1">
                              {p.designation || 'Alumnus'} {p.company ? `@ ${p.company}` : ''} {p.city ? `· ${p.city}` : ''}
                            </div>
                          </div>
                        ))}
                    </div>
                  </div>

                  {/* Reunion Announcements & Photo Gallery */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                    <div className="sb-card p-5 space-y-3">
                      <h3 className="text-sm font-bold text-[#102A43] dark:text-white">Reunion Announcements</h3>
                      <div className="space-y-2.5">
                        {alumniData.announcements.map((a) => (
                          <div key={a.id} className="rounded-xl border border-slate-200 dark:border-slate-700 p-3">
                            <div className="text-xs font-bold text-[#102A43] dark:text-white">{a.title}</div>
                            <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">{a.body}</p>
                            <div className="text-[11px] text-slate-400 mt-1">{a.authorName}</div>
                          </div>
                        ))}
                      </div>
                      {isActualStaff && (
                        <form onSubmit={handleAddAnnouncement} className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-700">
                          <input
                            type="text"
                            value={annTitle}
                            onChange={(e) => setAnnTitle(e.target.value)}
                            placeholder="Announcement title"
                            className="w-full px-3 py-2 text-xs rounded-xl"
                          />
                          <input
                            type="text"
                            value={annBody}
                            onChange={(e) => setAnnBody(e.target.value)}
                            placeholder="Reunion message..."
                            className="w-full px-3 py-2 text-xs rounded-xl"
                          />
                          <button
                            type="submit"
                            className="w-full py-2 rounded-xl bg-[#102A43] text-white text-xs font-semibold cursor-pointer"
                          >
                            Post Announcement
                          </button>
                        </form>
                      )}
                    </div>

                    <div className="sb-card p-5 space-y-3">
                      <h3 className="text-sm font-bold text-[#102A43] dark:text-white">Alumni Photo Gallery</h3>
                      <div className="space-y-2.5">
                        {alumniData.gallery.map((g) => (
                          <div
                            key={g.id}
                            className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700"
                          >
                            <div className="bg-brand-gradient px-3.5 py-2.5 text-white flex items-center justify-between">
                              <span className="text-xs font-bold">{g.title}</span>
                              <span className="text-[11px] text-blue-100">{g.yearLabel}</span>
                            </div>
                            <div className="p-3 text-xs text-slate-600 dark:text-slate-300">{g.caption}</div>
                          </div>
                        ))}
                      </div>
                      <form onSubmit={handleAddGallery} className="space-y-2 pt-2 border-t border-slate-200 dark:border-slate-700">
                        <div className="grid grid-cols-2 gap-2">
                          <input
                            type="text"
                            value={galTitle}
                            onChange={(e) => setGalTitle(e.target.value)}
                            placeholder="Memory title"
                            className="px-2.5 py-2 text-xs rounded-xl"
                          />
                          <input
                            type="text"
                            value={galYear}
                            onChange={(e) => setGalYear(e.target.value)}
                            placeholder="Batch 2022"
                            className="px-2.5 py-2 text-xs rounded-xl"
                          />
                        </div>
                        <input
                          type="text"
                          value={galCaption}
                          onChange={(e) => setGalCaption(e.target.value)}
                          placeholder="Moment caption..."
                          className="w-full px-3 py-2 text-xs rounded-xl"
                        />
                        <button
                          type="submit"
                          className="w-full py-2 rounded-xl bg-[#0D9488] text-white text-xs font-semibold cursor-pointer"
                        >
                          Add Gallery Memory
                        </button>
                      </form>
                    </div>
                  </div>
                </div>

                {/* Right Column: Alumni Register/Login & Event Creation */}
                <div className="space-y-5">
                  <form onSubmit={handleAlumniAuthSubmit} className="sb-card p-5 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-bold text-[#102A43] dark:text-white">
                        Alumni Registration &amp; Login
                      </h3>
                      <div className="flex gap-1">
                        <button
                          type="button"
                          onClick={() => setAlumniAuthTab('register')}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                            alumniAuthTab === 'register'
                              ? 'bg-[#2563EB] text-white'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          Register
                        </button>
                        <button
                          type="button"
                          onClick={() => setAlumniAuthTab('login')}
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                            alumniAuthTab === 'login'
                              ? 'bg-[#2563EB] text-white'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          Login
                        </button>
                      </div>
                    </div>

                    {signedAlumni && (
                      <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 p-2.5 text-xs text-emerald-700 dark:text-emerald-300">
                        Active Alumni: <strong>{signedAlumni.fullName}</strong> (Batch {signedAlumni.graduationYear})
                      </div>
                    )}

                    {alumniAuthTab === 'register' && (
                      <>
                        <input
                          type="text"
                          value={alFullName}
                          onChange={(e) => setAlFullName(e.target.value)}
                          placeholder="Full Name"
                          className="w-full px-3 py-2 text-xs rounded-xl"
                        />
                        <div className="grid grid-cols-2 gap-2">
                          <input
                            type="number"
                            value={alGradYear}
                            onChange={(e) => setAlGradYear(e.target.value)}
                            placeholder="Graduation Year"
                            className="px-3 py-2 text-xs rounded-xl"
                          />
                          <input
                            type="text"
                            value={alDept}
                            onChange={(e) => setAlDept(e.target.value)}
                            placeholder="Department"
                            className="px-3 py-2 text-xs rounded-xl"
                          />
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <input
                            type="text"
                            value={alCompany}
                            onChange={(e) => setAlCompany(e.target.value)}
                            placeholder="Company"
                            className="px-3 py-2 text-xs rounded-xl"
                          />
                          <input
                            type="text"
                            value={alRoleTitle}
                            onChange={(e) => setAlRoleTitle(e.target.value)}
                            placeholder="Role / Title"
                            className="px-3 py-2 text-xs rounded-xl"
                          />
                        </div>
                        <input
                          type="text"
                          value={alCity}
                          onChange={(e) => setAlCity(e.target.value)}
                          placeholder="City"
                          className="w-full px-3 py-2 text-xs rounded-xl"
                        />
                      </>
                    )}
                    <input
                      type="email"
                      value={alEmail}
                      onChange={(e) => setAlEmail(e.target.value)}
                      placeholder="Alumni Email"
                      className="w-full px-3 py-2 text-xs rounded-xl"
                    />
                    <input
                      type="password"
                      value={alPassword}
                      onChange={(e) => setAlPassword(e.target.value)}
                      placeholder={alumniAuthTab === 'login' ? 'Password' : 'Set Alumni Password'}
                      className="w-full px-3 py-2 text-xs rounded-xl"
                    />
                    <button
                      type="submit"
                      className="w-full py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-bold cursor-pointer"
                    >
                      {alumniAuthTab === 'register' ? 'Save Alumni Profile' : 'Sign In as Alumni'}
                    </button>
                  </form>

                  {isActualStaff && (
                    <form onSubmit={handleCreateAlumniEvent} className="sb-card p-5 space-y-3">
                      <h3 className="text-sm font-bold text-[#102A43] dark:text-white">
                        Schedule Alumni Meet Event
                      </h3>
                      <input
                        type="text"
                        value={evTitle}
                        onChange={(e) => setEvTitle(e.target.value)}
                        placeholder="Event Title"
                        className="w-full px-3 py-2 text-xs rounded-xl"
                      />
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="date"
                          value={evDate}
                          onChange={(e) => setEvDate(e.target.value)}
                          className="px-2.5 py-2 text-xs rounded-xl"
                        />
                        <input
                          type="text"
                          value={evTime}
                          onChange={(e) => setEvTime(e.target.value)}
                          placeholder="10:00 AM"
                          className="px-2.5 py-2 text-xs rounded-xl"
                        />
                      </div>
                      <input
                        type="text"
                        value={evVenue}
                        onChange={(e) => setEvVenue(e.target.value)}
                        placeholder="Venue"
                        className="w-full px-3 py-2 text-xs rounded-xl"
                      />
                      <input
                        type="text"
                        value={evBatch}
                        onChange={(e) => setEvBatch(e.target.value)}
                        placeholder="Target Batches"
                        className="w-full px-3 py-2 text-xs rounded-xl"
                      />
                      <textarea
                        rows={2}
                        value={evDesc}
                        onChange={(e) => setEvDesc(e.target.value)}
                        placeholder="Event agenda & details..."
                        className="w-full px-3 py-2 text-xs rounded-xl"
                      />
                      <button
                        type="submit"
                        className="w-full py-2.5 rounded-xl bg-[#102A43] hover:bg-[#1E3A5F] text-white text-xs font-bold cursor-pointer"
                      >
                        Publish Alumni Event
                      </button>
                    </form>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* SMART TIMETABLE */}
          {activeTab === 'timetable' && (
            <div className="space-y-5">
              <div className="sb-card p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {[...CHATBYET_DAYS, 'all'].map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => setTtDay(d)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer ${
                          ttDay === d
                            ? 'bg-[#2563EB] text-white'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                        }`}
                      >
                        {d === 'all' ? 'Mon–Sat All' : d.slice(0, 3)}
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1">
                      <button
                        type="button"
                        onClick={() => setTtViewMode('student')}
                        className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                          ttViewMode === 'student'
                            ? 'bg-white dark:bg-slate-900 text-[#102A43] dark:text-white shadow-xs'
                            : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        Student-Wise
                      </button>
                      <button
                        type="button"
                        onClick={() => setTtViewMode('faculty')}
                        className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                          ttViewMode === 'faculty'
                            ? 'bg-white dark:bg-slate-900 text-[#102A43] dark:text-white shadow-xs'
                            : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        Faculty-Wise
                      </button>
                    </div>

                    {ttViewMode === 'faculty' ? (
                      <select
                        aria-label="Filter by faculty"
                        value={ttFacultyFilter}
                        onChange={(e) => setTtFacultyFilter(e.target.value)}
                        className="px-3 py-1.5 text-xs rounded-xl"
                      >
                        <option value="all">All Faculty</option>
                        {distinctFaculties.map((f) => (
                          <option key={f} value={f}>
                            {f}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <select
                        aria-label="Filter by class section"
                        value={ttSectionFilter}
                        onChange={(e) => setTtSectionFilter(e.target.value)}
                        className="px-3 py-1.5 text-xs rounded-xl"
                      >
                        <option value="all">All Semesters &amp; Sections</option>
                        {distinctSections.map((sec) => (
                          <option key={sec} value={sec}>
                            Sem {sec}
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                  {visibleTimetableSlots.length === 0 ? (
                    <div className="md:col-span-2 xl:col-span-3 rounded-xl border border-dashed border-slate-200 dark:border-slate-700 p-6 text-center text-xs text-slate-500 dark:text-slate-400">
                      No timetable periods match the current day or filter.
                    </div>
                  ) : (
                    visibleTimetableSlots.map((slot, idx) => (
                      <div
                        key={`${slot.dayOfWeek}-${slot.periodNumber}-${idx}`}
                        className="rounded-xl border border-slate-200 dark:border-slate-700 p-4 bg-slate-50/70 dark:bg-slate-800/40 space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-bold text-[#2563EB] dark:text-blue-400 tabular-nums">
                            {slot.dayOfWeek} · Period {slot.periodNumber}
                          </span>
                          <span className="font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                            {slot.timeSlot}
                          </span>
                        </div>
                        <div className="text-sm font-bold text-[#102A43] dark:text-white">
                          {slot.subjectCode} · {slot.subjectName}
                        </div>
                        <div className="text-xs text-slate-600 dark:text-slate-300">
                          Faculty: <strong>{slot.facultyName}</strong>
                        </div>
                        <div className="text-xs text-slate-600 dark:text-slate-300">
                          {slot.roomName} · {slot.roomType} · Sem {slot.semester} Sec {slot.sectionName}
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                {/* Live Timetable Notifications */}
                <div className="sb-card p-5 space-y-3">
                  <div className="flex items-center gap-2">
                    <Bell className="w-4 h-4 text-[#2563EB]" aria-hidden="true" />
                    <h3 className="text-sm font-bold text-[#102A43] dark:text-white">
                      Timetable Update Notifications
                    </h3>
                  </div>
                  {ttUpdates.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Schedule edits automatically push real-time notifications here.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {ttUpdates.map((u) => (
                        <div key={u.id} className="rounded-xl border border-slate-200 dark:border-slate-700 p-3">
                          <div className="text-xs font-bold text-[#102A43] dark:text-white">{u.title}</div>
                          <div className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">{u.body}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Staff / Leader Timetable Slot Editor */}
                {isActualStaff && (
                  <form onSubmit={handleAddTimetableSlot} className="sb-card p-5 space-y-3">
                    <h3 className="text-sm font-bold text-[#102A43] dark:text-white">
                      Update or Add Period (Monday – Saturday)
                    </h3>
                    <div className="grid grid-cols-3 gap-2">
                      <select value={newDay} onChange={(e) => setNewDay(e.target.value)} className="px-2.5 py-2 text-xs rounded-xl">
                        {CHATBYET_DAYS.map((d) => (
                          <option key={d} value={d}>{d}</option>
                        ))}
                      </select>
                      <input
                        type="number"
                        min={1}
                        max={8}
                        value={newPeriod}
                        onChange={(e) => setNewPeriod(e.target.value)}
                        placeholder="Period"
                        className="px-2.5 py-2 text-xs rounded-xl"
                      />
                      <input
                        type="text"
                        value={newTime}
                        onChange={(e) => setNewTime(e.target.value)}
                        placeholder="09:00 - 09:50"
                        className="px-2.5 py-2 text-xs rounded-xl"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={newCode}
                        onChange={(e) => setNewCode(e.target.value)}
                        placeholder="Subject Code"
                        className="px-3 py-2 text-xs rounded-xl"
                      />
                      <input
                        type="text"
                        value={newSubName}
                        onChange={(e) => setNewSubName(e.target.value)}
                        placeholder="Subject Name"
                        className="px-3 py-2 text-xs rounded-xl"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={newFaculty}
                        onChange={(e) => setNewFaculty(e.target.value)}
                        placeholder="Faculty Name"
                        className="px-3 py-2 text-xs rounded-xl"
                      />
                      <input
                        type="text"
                        value={newRoom}
                        onChange={(e) => setNewRoom(e.target.value)}
                        placeholder="Room / Lab Name"
                        className="px-3 py-2 text-xs rounded-xl"
                      />
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <select
                        value={newRoomType}
                        onChange={(e) => setNewRoomType(e.target.value === 'Laboratory' ? 'Laboratory' : 'Classroom')}
                        className="px-2.5 py-2 text-xs rounded-xl"
                      >
                        <option value="Classroom">Classroom</option>
                        <option value="Laboratory">Laboratory</option>
                      </select>
                      <input
                        type="number"
                        min={1}
                        max={8}
                        value={newSem}
                        onChange={(e) => setNewSem(e.target.value)}
                        placeholder="Sem"
                        className="px-2.5 py-2 text-xs rounded-xl"
                      />
                      <input
                        type="text"
                        value={newSec}
                        onChange={(e) => setNewSec(e.target.value)}
                        placeholder="Sec"
                        className="px-2.5 py-2 text-xs rounded-xl"
                      />
                    </div>
                    <button
                      type="submit"
                      className="w-full py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-bold cursor-pointer"
                    >
                      Save Timetable Slot &amp; Notify
                    </button>
                  </form>
                )}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
