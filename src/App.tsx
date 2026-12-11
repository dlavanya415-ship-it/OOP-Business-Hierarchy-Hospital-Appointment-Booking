import { useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Copy,
  FileCode2,
  Play,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import {
  BookingErrorRecord,
  BookingException,
  BookingWorkflowEngine,
  ClinicSettings,
  ConsultationAppointment,
  DiagnosticAppointment,
  HospitalAppointment,
  TestCaseResult,
  runMirroredTestSuite,
} from './domain/hospitalBooking';
import {
  DEFAULT_CLINIC_PROPERTIES,
  PROJECT_FILES,
  ProjectFileEntry,
} from './data/javaSourceCatalog';

type ActiveSection = 'scheduling' | 'configuration' | 'benchmarks' | 'architecture';
type AppointmentKind = 'CONSULTATION' | 'DIAGNOSTIC';
type LedgerFilter = 'ALL' | 'CONSULTATION' | 'DIAGNOSTIC';

function getDefaultFutureIso(daysAhead = 3): string {
  const date = new Date(Date.now() + daysAhead * 86_400_000);
  date.setHours(10, 30, 0, 0);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function seedInitialEngine(propsText: string): BookingWorkflowEngine {
  const engine = new BookingWorkflowEngine(propsText);
  const slot1 = getDefaultFutureIso(3);
  const slot2 = getDefaultFutureIso(4);

  try {
    engine.scheduleConsultation({
      appointmentId: 'APT-1042',
      patientId: 'PAT-88210',
      patientName: 'Maria Gonzalez',
      department: 'CARDIOLOGY',
      scheduledAt: slot1,
      baseDurationMinutes: 30,
      clinicianName: 'Dr. Elena Rostova',
      followUpVisit: false,
      complexityLevel: 3,
    });
    engine.scheduleDiagnostic({
      appointmentId: 'APT-1043',
      patientId: 'PAT-88211',
      patientName: 'Aisha Patel',
      department: 'RADIOLOGY',
      scheduledAt: slot1,
      baseDurationMinutes: 40,
      modality: 'MRI',
      fastingRequired: true,
      contrastEnhanced: true,
    });
    engine.scheduleConsultation({
      appointmentId: 'APT-1044',
      patientId: 'PAT-88212',
      patientName: 'James Carter',
      department: 'NEUROLOGY',
      scheduledAt: slot2,
      baseDurationMinutes: 25,
      clinicianName: 'Dr. Priya Nair',
      followUpVisit: true,
      complexityLevel: 2,
    });
  } catch {
    // Seed failures are safely ignored during initialization
  }
  return engine;
}

export default function App() {
  const [activeSection, setActiveSection] = useState<ActiveSection>('scheduling');
  const [propertiesDraft, setPropertiesDraft] = useState<string>(DEFAULT_CLINIC_PROPERTIES);
  const [engine, setEngine] = useState<BookingWorkflowEngine>(() =>
    seedInitialEngine(DEFAULT_CLINIC_PROPERTIES)
  );
  const [version, setVersion] = useState<number>(0);

  // Booking form state
  const [appointmentKind, setAppointmentKind] = useState<AppointmentKind>('CONSULTATION');
  const [appointmentId, setAppointmentId] = useState<string>('APT-1045');
  const [patientId, setPatientId] = useState<string>('PAT-90124');
  const [patientName, setPatientName] = useState<string>('Noah Alvarez');
  const [department, setDepartment] = useState<string>('CARDIOLOGY');
  const [scheduledAt, setScheduledAt] = useState<string>(() => getDefaultFutureIso(3));
  const [baseDurationMinutes, setBaseDurationMinutes] = useState<string>('30');

  // Consultation fields
  const [clinicianName, setClinicianName] = useState<string>('Dr. Marcus Vance');
  const [followUpVisit, setFollowUpVisit] = useState<boolean>(false);
  const [complexityLevel, setComplexityLevel] = useState<string>('2');

  // Diagnostic fields
  const [modality, setModality] = useState<string>('MRI');
  const [fastingRequired, setFastingRequired] = useState<boolean>(true);
  const [contrastEnhanced, setContrastEnhanced] = useState<boolean>(false);

  // Feedback & selection state
  const [lastError, setLastError] = useState<BookingErrorRecord | null>(null);
  const [lastSuccessSummary, setLastSuccessSummary] = useState<string | null>(null);
  const [selectedAppointmentId, setSelectedAppointmentId] = useState<string>('APT-1042');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [ledgerFilter, setLedgerFilter] = useState<LedgerFilter>('ALL');

  // Test & benchmark state
  const [testResults, setTestResults] = useState<TestCaseResult[]>(() =>
    runMirroredTestSuite(DEFAULT_CLINIC_PROPERTIES)
  );
  const [benchmarkSummary, setBenchmarkSummary] = useState<string | null>(null);

  // Source viewer state
  const [selectedFilePath, setSelectedFilePath] = useState<string>(PROJECT_FILES[3].path);
  const [copiedPath, setCopiedPath] = useState<string | null>(null);

  const settings: ClinicSettings = engine.getSettings();
  const appointments = engine.getScheduledAppointments();
  const rejectedErrors = engine.getRejectedErrorHistory();
  const metrics = engine.getMetrics();

  // Keep dependency on version explicit so mutations re-render cleanly
  const totalRevenue = useMemo(() => {
    void version;
    return engine.calculateTotalScheduledRevenue();
  }, [engine, version]);

  const filteredAppointments = useMemo(() => {
    void version;
    const q = searchQuery.trim().toLowerCase();
    return appointments.filter((appt) => {
      if (ledgerFilter !== 'ALL' && appt.getAppointmentType() !== ledgerFilter) {
        return false;
      }
      if (!q) return true;
      return (
        appt.getAppointmentId().toLowerCase().includes(q) ||
        appt.getPatientName().toLowerCase().includes(q) ||
        appt.getPatientId().toLowerCase().includes(q) ||
        appt.getDepartment().toLowerCase().includes(q)
      );
    });
  }, [appointments, ledgerFilter, searchQuery, version]);

  const selectedAppointment: HospitalAppointment | null = useMemo(() => {
    void version;
    return (
      appointments.find((a) => a.getAppointmentId() === selectedAppointmentId) ??
      appointments[0] ??
      null
    );
  }, [appointments, selectedAppointmentId, version]);

  const selectedSourceFile: ProjectFileEntry =
    PROJECT_FILES.find((f) => f.path === selectedFilePath) ?? PROJECT_FILES[0];

  const activeDateKey = scheduledAt ? scheduledAt.slice(0, 10) : getDefaultFutureIso(3).slice(0, 10);
  const activeDaySlots = engine.getDailySlotUsage(activeDateKey);

  function handleScheduleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLastError(null);
    setLastSuccessSummary(null);

    const parsedDuration = Number(baseDurationMinutes);
    const parsedComplexity = Number(complexityLevel);

    try {
      let created: HospitalAppointment;
      if (appointmentKind === 'CONSULTATION') {
        created = engine.scheduleConsultation({
          appointmentId,
          patientId,
          patientName,
          department,
          scheduledAt: scheduledAt || null,
          baseDurationMinutes: parsedDuration,
          clinicianName,
          followUpVisit,
          complexityLevel: parsedComplexity,
        });
      } else {
        created = engine.scheduleDiagnostic({
          appointmentId,
          patientId,
          patientName,
          department,
          scheduledAt: scheduledAt || null,
          baseDurationMinutes: parsedDuration,
          modality,
          fastingRequired,
          contrastEnhanced,
        });
      }

      setSelectedAppointmentId(created.getAppointmentId());
      setLastSuccessSummary(created.formatBookingSummary(engine.getSettings()));
      // Increment next suggested ID
      const numericMatch = appointmentId.match(/\d+/);
      if (numericMatch) {
        const nextNum = Number(numericMatch[0]) + 1;
        setAppointmentId(`APT-${nextNum}`);
      }
      setVersion((v) => v + 1);
    } catch (err) {
      if (err instanceof BookingException) {
        setLastError(err.errorRecord);
      } else {
        setLastError({
          timestamp: new Date().toISOString(),
          errorCode: 'INVALID_FORMAT',
          field: 'unknown',
          message: err instanceof Error ? err.message : 'Unexpected validation error',
          rejectedValue: '<error>',
        });
      }
      setVersion((v) => v + 1);
    }
  }

  function applyEdgeCasePreset(preset: 'valid_mri' | 'blank_name' | 'bad_dept' | 'huge_duration') {
    setLastError(null);
    setLastSuccessSummary(null);
    if (preset === 'valid_mri') {
      setAppointmentKind('DIAGNOSTIC');
      setAppointmentId(`APT-${Math.floor(2000 + Math.random() * 7000)}`);
      setPatientId('PAT-55109');
      setPatientName('Claire Bennett');
      setDepartment('RADIOLOGY');
      setScheduledAt(getDefaultFutureIso(4));
      setBaseDurationMinutes('45');
      setModality('MRI');
      setFastingRequired(true);
      setContrastEnhanced(true);
    } else if (preset === 'blank_name') {
      setPatientName('   ');
    } else if (preset === 'bad_dept') {
      setDepartment('ASTROLOGY');
    } else if (preset === 'huge_duration') {
      setBaseDurationMinutes('99999');
    }
  }

  function handleReloadProperties() {
    engine.reloadFromPropertiesText(propertiesDraft);
    setVersion((v) => v + 1);
  }

  function handleTestOutOfBoundsProperties() {
    const extreme = `# Simulated Out-of-Bounds & Malformed Configuration Test
clinic.name=   
clinic.allowed.departments=CARDIOLOGY,RADIOLOGY,NEUROLOGY
clinic.consultation.base.fee=-450.00
clinic.consultation.complexity.step.fee=invalid_number
clinic.consultation.followup.discount.rate=0.95
clinic.diagnostic.base.fee=185.00
clinic.diagnostic.contrast.fee=65.00
clinic.diagnostic.mri.surcharge=140.00
clinic.diagnostic.ct.surcharge=110.00
clinic.min.duration.minutes=210
clinic.max.duration.minutes=45
clinic.diagnostic.fasting.buffer.minutes=15
clinic.diagnostic.contrast.observation.minutes=20
clinic.max.daily.capacity=99999
clinic.max.advance.booking.days=180`;
    setPropertiesDraft(extreme);
    engine.reloadFromPropertiesText(extreme);
    setVersion((v) => v + 1);
  }

  function handleResetProperties() {
    setPropertiesDraft(DEFAULT_CLINIC_PROPERTIES);
    engine.reloadFromPropertiesText(DEFAULT_CLINIC_PROPERTIES);
    setVersion((v) => v + 1);
  }

  function handleClearLedger() {
    const fresh = new BookingWorkflowEngine(propertiesDraft);
    setEngine(fresh);
    setSelectedAppointmentId('');
    setLastError(null);
    setLastSuccessSummary(null);
    setVersion((v) => v + 1);
  }

  function handleRunTestSuite() {
    const results = runMirroredTestSuite(DEFAULT_CLINIC_PROPERTIES);
    setTestResults(results);
    setActiveSection('benchmarks');
  }

  function handleRunMicroBenchmark() {
    const benchEngine = new BookingWorkflowEngine(
      `${DEFAULT_CLINIC_PROPERTIES}\nclinic.max.daily.capacity=500`
    );
    const futureSlot = getDefaultFutureIso(6);

    for (let i = 0; i < 25; i++) {
      benchEngine.reloadFromPropertiesText(DEFAULT_CLINIC_PROPERTIES);
    }
    benchEngine.reloadFromPropertiesText(
      `${DEFAULT_CLINIC_PROPERTIES}\nclinic.max.daily.capacity=500`
    );

    for (let i = 0; i < 250; i++) {
      if (i % 2 === 0) {
        benchEngine.scheduleConsultation({
          appointmentId: `APT-B${String(i).padStart(4, '0')}`,
          patientId: `PAT-${10000 + i}`,
          patientName: 'Benchmark Patient',
          department: 'CARDIOLOGY',
          scheduledAt: futureSlot,
          baseDurationMinutes: 30,
          clinicianName: 'Dr. Elena Rostova',
          followUpVisit: i % 4 === 0,
          complexityLevel: (i % 5) + 1,
        });
      } else {
        benchEngine.scheduleDiagnostic({
          appointmentId: `APT-B${String(i).padStart(4, '0')}`,
          patientId: `PAT-${20000 + i}`,
          patientName: 'Benchmark Patient',
          department: 'RADIOLOGY',
          scheduledAt: futureSlot,
          baseDurationMinutes: 40,
          modality: i % 3 === 0 ? 'MRI' : 'CT',
          fastingRequired: true,
          contrastEnhanced: i % 5 === 0,
        });
      }
    }

    for (let i = 0; i < 250; i++) {
      try {
        benchEngine.scheduleConsultation({
          appointmentId: 'BAD-ID',
          patientId: 'PAT-1001',
          patientName: '   ',
          department: 'ASTROLOGY',
          scheduledAt: futureSlot,
          baseDurationMinutes: -10,
          clinicianName: '',
          followUpVisit: false,
          complexityLevel: 99,
        });
      } catch {
        // Expected rejection benchmarked
      }
    }

    // Merge benchmark metrics into active engine telemetry display
    const bm = benchEngine.getMetrics();
    for (let i = 0; i < 25; i++) {
      engine.getMetrics().configLoad.record(bm.configLoad.getSummary().avgMicros);
    }
    for (let i = 0; i < 250; i++) {
      engine.getMetrics().bookingSchedule.record(bm.bookingSchedule.getSummary().avgMicros);
      engine.getMetrics().invalidRejection.record(bm.invalidRejection.getSummary().avgMicros);
    }

    setBenchmarkSummary(
      `Executed 25 config reloads, 250 polymorphic bookings ($${benchEngine.calculateTotalScheduledRevenue().toFixed(2)} simulated revenue), and 250 structured rejections.`
    );
    setVersion((v) => v + 1);
  }

  async function handleCopySource(file: ProjectFileEntry) {
    try {
      await navigator.clipboard.writeText(file.content);
      setCopiedPath(file.path);
      setTimeout(() => setCopiedPath(null), 1800);
    } catch {
      // Clipboard unavailable
    }
  }

  const configMetric = metrics.configLoad.getSummary();
  const scheduleMetric = metrics.bookingSchedule.getSummary();
  const rejectMetric = metrics.invalidRejection.getSummary();
  const passedCount = testResults.filter((t) => t.passed).length;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Navigation Bar — strict 3-zone contract */}
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-[1320px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#scheduling"
            onClick={(e) => {
              e.preventDefault();
              setActiveSection('scheduling');
            }}
            className="text-base font-semibold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            {settings.clinicName}
          </a>

          <nav className="flex items-center gap-6 overflow-x-auto">
            {(
              [
                ['scheduling', 'Scheduling'],
                ['configuration', 'Configuration'],
                ['benchmarks', 'Benchmarks & Tests'],
                ['architecture', 'Java Architecture'],
              ] as const
            ).map(([key, label]) => {
              const active = activeSection === key;
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setActiveSection(key)}
                  className={`py-2 text-sm font-medium whitespace-nowrap shrink-0 border-b-2 transition-colors ${
                    active
                      ? 'border-sky-800 text-sky-900'
                      : 'border-transparent text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={handleRunTestSuite}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-sky-800 hover:bg-sky-900 rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              <Play className="w-3.5 h-3.5" />
              Run Test Suite
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-[1320px] mx-auto px-6 py-8 space-y-8">
        {/* Page Heading + KPI Strip */}
        <section className="space-y-6">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div className="space-y-1 max-w-2xl">
              <h1 className="text-2xl font-semibold tracking-tight text-slate-900 [text-wrap:balance]">
                Hospital Appointment Booking & OOP Engine
              </h1>
              <p className="text-sm text-slate-600">
                Interactive clinical workbench mirroring the Java 17{' '}
                <span className="font-mono text-slate-800">HospitalAppointment</span> hierarchy,{' '}
                <span className="font-mono text-slate-800">clinic.properties</span> bounds loading,
                structured <span className="font-mono text-slate-800">BookingErrorRecord</span>{' '}
                validation, and timing instrumentation.
              </p>
            </div>
            <div className="text-xs text-slate-500 flex items-center gap-2 whitespace-nowrap">
              <span>Java 17 & JUnit 5</span>
              <span aria-hidden="true">·</span>
              <span>{settings.allowedDepartments.length} active departments</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {passedCount}/{testResults.length} tests passing
              </span>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
            <div className="p-4 space-y-1">
              <div className="text-xs font-medium text-slate-500">Scheduled Appointments</div>
              <div className="text-2xl font-semibold font-mono tabular-nums text-slate-900">
                {appointments.length}
              </div>
              <div className="text-xs text-slate-500">
                Consultation & Diagnostic subclasses
              </div>
            </div>
            <div className="p-4 space-y-1">
              <div className="text-xs font-medium text-slate-500">Polymorphic Revenue</div>
              <div className="text-2xl font-semibold font-mono tabular-nums text-slate-900">
                ${totalRevenue.toFixed(2)}
              </div>
              <div className="text-xs text-slate-500">
                Computed via BookableService dispatch
              </div>
            </div>
            <div className="p-4 space-y-1">
              <div className="text-xs font-medium text-slate-500">Selected Day Capacity</div>
              <div className="text-2xl font-semibold font-mono tabular-nums text-slate-900">
                {activeDaySlots} / {settings.maxDailyCapacity}
              </div>
              <div className="text-xs text-slate-500 font-mono tabular-nums">
                Date {activeDateKey}
              </div>
            </div>
            <div className="p-4 space-y-1">
              <div className="text-xs font-medium text-slate-500">Rejected Inputs Logged</div>
              <div className="text-2xl font-semibold font-mono tabular-nums text-slate-900">
                {rejectedErrors.length}
              </div>
              <div className="text-xs text-slate-500">
                Structured BookingErrorRecord failures
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 1: SCHEDULING */}
        {activeSection === 'scheduling' && (
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Left: Booking Form */}
            <div className="lg:col-span-5 bg-white border border-slate-200 rounded-lg p-6 space-y-5">
              <div className="flex items-center justify-between gap-4 border-b border-slate-200 pb-4">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    Schedule Appointment
                  </h2>
                  <p className="text-xs text-slate-500">
                    Instantiates a concrete subclass with invariant checks
                  </p>
                </div>
                <div className="inline-flex p-0.5 bg-slate-100 rounded-md border border-slate-200">
                  <button
                    type="button"
                    onClick={() => setAppointmentKind('CONSULTATION')}
                    className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                      appointmentKind === 'CONSULTATION'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Consultation
                  </button>
                  <button
                    type="button"
                    onClick={() => setAppointmentKind('DIAGNOSTIC')}
                    className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                      appointmentKind === 'DIAGNOSTIC'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Diagnostic
                  </button>
                </div>
              </div>

              {/* Quick edge-case preset triggers */}
              <div className="space-y-1.5">
                <div className="text-xs font-medium text-slate-500">
                  Quick Validation Presets
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => applyEdgeCasePreset('valid_mri')}
                    className="px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded transition-colors whitespace-nowrap"
                  >
                    Valid MRI Scan
                  </button>
                  <button
                    type="button"
                    onClick={() => applyEdgeCasePreset('blank_name')}
                    className="px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded transition-colors whitespace-nowrap"
                  >
                    Blank Name
                  </button>
                  <button
                    type="button"
                    onClick={() => applyEdgeCasePreset('bad_dept')}
                    className="px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded transition-colors whitespace-nowrap"
                  >
                    Invalid Dept
                  </button>
                  <button
                    type="button"
                    onClick={() => applyEdgeCasePreset('huge_duration')}
                    className="px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded transition-colors whitespace-nowrap"
                  >
                    Duration 99999
                  </button>
                </div>
              </div>

              <form onSubmit={handleScheduleSubmit} className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-slate-700">Appointment ID</span>
                    <input
                      type="text"
                      value={appointmentId}
                      onChange={(e) => setAppointmentId(e.target.value)}
                      placeholder="APT-1045"
                      className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-800/20 focus:border-sky-800"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-slate-700">Patient ID</span>
                    <input
                      type="text"
                      value={patientId}
                      onChange={(e) => setPatientId(e.target.value)}
                      placeholder="PAT-90124"
                      className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-800/20 focus:border-sky-800"
                    />
                  </label>
                </div>

                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">Patient Full Name</span>
                  <input
                    type="text"
                    value={patientName}
                    onChange={(e) => setPatientName(e.target.value)}
                    placeholder="Noah Alvarez"
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-800/20 focus:border-sky-800"
                  />
                </label>

                <div className="grid grid-cols-2 gap-4">
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-slate-700">Department</span>
                    <input
                      type="text"
                      list="allowed-depts"
                      value={department}
                      onChange={(e) => setDepartment(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-800/20 focus:border-sky-800"
                    />
                    <datalist id="allowed-depts">
                      {settings.allowedDepartments.map((dept) => (
                        <option key={dept} value={dept} />
                      ))}
                    </datalist>
                  </label>

                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-slate-700">
                      Base Duration (min)
                    </span>
                    <input
                      type="number"
                      value={baseDurationMinutes}
                      onChange={(e) => setBaseDurationMinutes(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-800/20 focus:border-sky-800"
                    />
                  </label>
                </div>

                <label className="block space-y-1">
                  <span className="text-xs font-medium text-slate-700">Scheduled Date & Time</span>
                  <input
                    type="datetime-local"
                    value={scheduledAt}
                    onChange={(e) => setScheduledAt(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-800/20 focus:border-sky-800"
                  />
                </label>

                {appointmentKind === 'CONSULTATION' ? (
                  <div className="pt-3 border-t border-slate-200 space-y-4">
                    <div className="grid grid-cols-2 gap-4">
                      <label className="block space-y-1">
                        <span className="text-xs font-medium text-slate-700">Clinician</span>
                        <input
                          type="text"
                          value={clinicianName}
                          onChange={(e) => setClinicianName(e.target.value)}
                          className="w-full px-3 py-2 text-sm bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-800/20 focus:border-sky-800"
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="text-xs font-medium text-slate-700">
                          Complexity (1–5)
                        </span>
                        <input
                          type="number"
                          min={1}
                          max={5}
                          value={complexityLevel}
                          onChange={(e) => setComplexityLevel(e.target.value)}
                          className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-800/20 focus:border-sky-800"
                        />
                      </label>
                    </div>
                    <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={followUpVisit}
                        onChange={(e) => setFollowUpVisit(e.target.checked)}
                        className="rounded border-slate-300 text-sky-800 focus:ring-sky-800"
                      />
                      <span>
                        Follow-up visit ({Math.round(settings.followUpDiscountRate * 100)}% base fee discount)
                      </span>
                    </label>
                  </div>
                ) : (
                  <div className="pt-3 border-t border-slate-200 space-y-4">
                    <label className="block space-y-1">
                      <span className="text-xs font-medium text-slate-700">
                        Diagnostic Modality
                      </span>
                      <select
                        value={modality}
                        onChange={(e) => setModality(e.target.value)}
                        className="w-full px-3 py-2 text-sm font-mono bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-sky-800/20 focus:border-sky-800"
                      >
                        <option value="MRI">MRI (+${settings.diagnosticMriSurcharge.toFixed(2)})</option>
                        <option value="CT">CT (+${settings.diagnosticCtSurcharge.toFixed(2)})</option>
                        <option value="ULTRASOUND">ULTRASOUND</option>
                        <option value="XRAY">XRAY</option>
                        <option value="LAB_PANEL">LAB_PANEL</option>
                      </select>
                    </label>
                    <div className="flex flex-wrap gap-5">
                      <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={fastingRequired}
                          onChange={(e) => setFastingRequired(e.target.checked)}
                          className="rounded border-slate-300 text-sky-800 focus:ring-sky-800"
                        />
                        <span>
                          Fasting prep (+{settings.diagnosticFastingBufferMinutes}m)
                        </span>
                      </label>
                      <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={contrastEnhanced}
                          onChange={(e) => setContrastEnhanced(e.target.checked)}
                          className="rounded border-slate-300 text-sky-800 focus:ring-sky-800"
                        />
                        <span>
                          Contrast (+${settings.diagnosticContrastFee.toFixed(2)}, +{settings.diagnosticContrastObservationMinutes}m)
                        </span>
                      </label>
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  className="w-full py-2.5 px-4 text-sm font-medium text-white bg-sky-800 hover:bg-sky-900 rounded-md transition-colors"
                >
                  Book {appointmentKind === 'CONSULTATION' ? 'Consultation' : 'Diagnostic'} Appointment
                </button>
              </form>

              {lastError && (
                <div
                  role="alert"
                  className="p-4 bg-red-50 border border-red-200 rounded-md space-y-1.5 text-xs text-red-900"
                >
                  <div className="flex items-center gap-2 font-semibold">
                    <AlertCircle className="w-4 h-4 text-red-700 shrink-0" />
                    <span>BookingException · {lastError.errorCode}</span>
                  </div>
                  <p>{lastError.message}</p>
                  <div className="font-mono text-[11px] text-red-800">
                    field={lastError.field} · rejected={lastError.rejectedValue}
                  </div>
                </div>
              )}

              {lastSuccessSummary && (
                <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-md space-y-1 text-xs text-emerald-950">
                  <div className="flex items-center gap-2 font-semibold">
                    <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                    <span>Scheduled via Polymorphic Dispatch</span>
                  </div>
                  <p className="font-mono text-[11px] leading-relaxed break-words">
                    {lastSuccessSummary}
                  </p>
                </div>
              )}
            </div>

            {/* Right: Ledger + Selected Audit Detail + Error History */}
            <div className="lg:col-span-7 space-y-6">
              <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h2 className="text-base font-semibold text-slate-900">
                      Scheduled Ledger
                    </h2>
                    <p className="text-xs text-slate-500">
                      Dispatched across <span className="font-mono">BookableService</span> &{' '}
                      <span className="font-mono">AuditableBooking</span>
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Filter patient or ID"
                        className="pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-md w-44 focus:outline-none focus:border-sky-800"
                      />
                    </div>
                    <div className="inline-flex p-0.5 bg-slate-100 rounded-md border border-slate-200">
                      {(['ALL', 'CONSULTATION', 'DIAGNOSTIC'] as const).map((tab) => (
                        <button
                          key={tab}
                          type="button"
                          onClick={() => setLedgerFilter(tab)}
                          className={`px-2.5 py-1 text-xs font-medium rounded transition-colors ${
                            ledgerFilter === tab
                              ? 'bg-white text-slate-900 shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {tab === 'ALL' ? 'All' : tab === 'CONSULTATION' ? 'Consult' : 'Diagnostic'}
                        </button>
                      ))}
                    </div>
                    {appointments.length > 0 && (
                      <button
                        type="button"
                        onClick={handleClearLedger}
                        title="Clear scheduled appointments"
                        className="p-1.5 text-slate-500 hover:text-red-700 border border-slate-200 rounded-md transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                {filteredAppointments.length === 0 ? (
                  <div className="p-10 text-center space-y-3">
                    <p className="text-sm font-medium text-slate-700">
                      No matching appointments in the ledger
                    </p>
                    <p className="text-xs text-slate-500 max-w-sm mx-auto">
                      Schedule a consultation or diagnostic booking using the form on the left, or
                      clear active search filters.
                    </p>
                    {appointments.length === 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setEngine(seedInitialEngine(propertiesDraft));
                          setSelectedAppointmentId('APT-1042');
                          setVersion((v) => v + 1);
                        }}
                        className="px-3.5 py-1.5 text-xs font-medium text-sky-800 border border-sky-200 hover:bg-sky-50 rounded-md transition-colors"
                      >
                        Restore Sample Bookings
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-medium text-slate-500">
                          <th className="py-2.5 px-4">Appointment</th>
                          <th className="py-2.5 px-4">Patient</th>
                          <th className="py-2.5 px-4">Service Type</th>
                          <th className="py-2.5 px-4 text-right">Duration</th>
                          <th className="py-2.5 px-4 text-right">Total Fee</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200 text-sm">
                        {filteredAppointments.map((appt) => {
                          const isSelected =
                            selectedAppointment?.getAppointmentId() === appt.getAppointmentId();
                          const fee = appt.calculateTotalFee(settings);
                          const mins = appt.calculateEstimatedDurationMinutes(settings);
                          return (
                            <tr
                              key={appt.getAppointmentId()}
                              onClick={() => setSelectedAppointmentId(appt.getAppointmentId())}
                              className={`cursor-pointer transition-colors ${
                                isSelected ? 'bg-sky-50/60' : 'hover:bg-slate-50'
                              }`}
                            >
                              <td className="py-3 px-4 font-mono text-xs text-slate-900 whitespace-nowrap">
                                <div className="font-medium">{appt.getAppointmentId()}</div>
                                <div className="text-[11px] text-slate-500">
                                  {appt.getScheduledDateKey()}
                                </div>
                              </td>
                              <td className="py-3 px-4">
                                <div className="font-medium text-slate-900">
                                  {appt.getPatientName()}
                                </div>
                                <div className="text-xs text-slate-500 font-mono">
                                  {appt.getPatientId()} · {appt.getDepartment()}
                                </div>
                              </td>
                              <td className="py-3 px-4 text-xs text-slate-700">
                                <div className="font-medium">{appt.getAppointmentType()}</div>
                                <div className="text-slate-500">
                                  {appt instanceof ConsultationAppointment
                                    ? `${appt.getClinicianName()} · L${appt.getComplexityLevel()}`
                                    : appt instanceof DiagnosticAppointment
                                      ? `${appt.getModality()}${appt.isContrastEnhanced() ? ' · Contrast' : ''}`
                                      : ''}
                                </div>
                              </td>
                              <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-slate-700 whitespace-nowrap">
                                {mins} min
                              </td>
                              <td className="py-3 px-4 text-right font-mono tabular-nums font-medium text-slate-900 whitespace-nowrap">
                                ${fee.toFixed(2)}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Selected Appointment Audit Trail & Summary */}
              {selectedAppointment && (
                <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 pb-3">
                    <div>
                      <h3 className="text-sm font-semibold text-slate-900">
                        Polymorphic Summary & Audit Trail —{' '}
                        <span className="font-mono">{selectedAppointment.getAppointmentId()}</span>
                      </h3>
                      <p className="text-xs text-slate-500 font-mono">
                        {selectedAppointment.getServiceCode()}
                      </p>
                    </div>
                    <span className="text-xs text-slate-500 font-mono tabular-nums">
                      {selectedAppointment.getAuditTrail().length} immutable audit events
                    </span>
                  </div>

                  <p className="text-xs font-mono text-slate-700 bg-slate-50 border border-slate-200 rounded p-3 leading-relaxed">
                    {selectedAppointment.formatBookingSummary(settings)}
                  </p>

                  <div className="divide-y divide-slate-100">
                    {selectedAppointment.getAuditTrail().map((entry, idx) => (
                      <div
                        key={`${entry.action}-${idx}`}
                        className="py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                      >
                        <div className="space-y-0.5">
                          <span className="font-mono font-medium text-slate-800">
                            {entry.action}
                          </span>
                          <span className="text-slate-400 mx-1.5">·</span>
                          <span className="text-slate-600">{entry.details}</span>
                        </div>
                        <div className="font-mono text-[11px] text-slate-500 whitespace-nowrap">
                          {entry.actor} · {entry.timestamp.slice(11, 19)}Z
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Structured Error History */}
              {rejectedErrors.length > 0 && (
                <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-slate-900">
                      Structured Rejection History
                    </h3>
                    <span className="text-xs text-slate-500 font-mono tabular-nums">
                      {rejectedErrors.length} recorded
                    </span>
                  </div>
                  <div className="divide-y divide-slate-200 max-h-56 overflow-y-auto">
                    {rejectedErrors.slice(0, 8).map((err, index) => (
                      <div key={`${err.timestamp}-${index}`} className="py-2.5 text-xs space-y-0.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono font-medium text-red-700">
                            {err.errorCode}
                          </span>
                          <span className="font-mono text-[11px] text-slate-500">
                            field={err.field} · rejected={err.rejectedValue}
                          </span>
                        </div>
                        <p className="text-slate-600">{err.message}</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </section>
        )}

        {/* SECTION 2: EXTERNALIZED CONFIGURATION */}
        {activeSection === 'configuration' && (
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-7 bg-white border border-slate-200 rounded-lg p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-4">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    Externalized Properties (clinic.properties)
                  </h2>
                  <p className="text-xs text-slate-500">
                    Loaded via <span className="font-mono">ClinicSettings</span> with bounds
                    checking and safe fallback defaults
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleTestOutOfBoundsProperties}
                    className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap"
                  >
                    Inject Out-of-Bounds
                  </button>
                  <button
                    type="button"
                    onClick={handleResetProperties}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-300 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Reset Defaults
                  </button>
                </div>
              </div>

              <textarea
                value={propertiesDraft}
                onChange={(e) => setPropertiesDraft(e.target.value)}
                rows={18}
                spellCheck={false}
                className="w-full p-4 text-xs font-mono leading-relaxed bg-slate-950 text-slate-100 rounded-md border border-slate-800 focus:outline-none focus:ring-2 focus:ring-sky-700"
              />

              <div className="flex items-center justify-between gap-4">
                <span className="text-xs text-slate-500 font-mono tabular-nums">
                  Last reload: {configMetric.lastMicros.toFixed(1)} µs
                </span>
                <button
                  type="button"
                  onClick={handleReloadProperties}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-sky-800 hover:bg-sky-900 rounded-md transition-colors"
                >
                  <SlidersHorizontal className="w-4 h-4" />
                  Reload ClinicSettings
                </button>
              </div>
            </div>

            <div className="lg:col-span-5 space-y-6">
              <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
                <h3 className="text-sm font-semibold text-slate-900 border-b border-slate-200 pb-3">
                  Active Bounds-Checked Settings
                </h3>
                <dl className="divide-y divide-slate-100 text-xs">
                  {[
                    ['Clinic Name', settings.clinicName],
                    ['Allowed Departments', settings.allowedDepartments.join(', ')],
                    ['Consultation Base Fee', `$${settings.consultationBaseFee.toFixed(2)}`],
                    [
                      'Complexity Step Fee',
                      `$${settings.consultationComplexityStepFee.toFixed(2)}`,
                    ],
                    [
                      'Follow-Up Discount',
                      `${Math.round(settings.followUpDiscountRate * 100)}%`,
                    ],
                    ['Diagnostic Base Fee', `$${settings.diagnosticBaseFee.toFixed(2)}`],
                    [
                      'MRI / CT Surcharge',
                      `$${settings.diagnosticMriSurcharge.toFixed(2)} / $${settings.diagnosticCtSurcharge.toFixed(2)}`,
                    ],
                    ['Contrast Fee', `$${settings.diagnosticContrastFee.toFixed(2)}`],
                    [
                      'Duration Window',
                      `${settings.minDurationMinutes} – ${settings.maxDurationMinutes} min`,
                    ],
                    ['Max Daily Capacity', `${settings.maxDailyCapacity} slots/day`],
                    ['Max Advance Window', `${settings.maxAdvanceBookingDays} days`],
                  ].map(([k, v]) => (
                    <div key={k} className="py-2.5 flex items-start justify-between gap-4">
                      <dt className="text-slate-500 shrink-0">{k}</dt>
                      <dd className="font-mono tabular-nums text-slate-900 text-right">{v}</dd>
                    </div>
                  ))}
                </dl>
              </div>

              <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-slate-900">
                    Bounds & Default Adjustments
                  </h3>
                  <span className="text-xs font-mono tabular-nums text-slate-500">
                    {settings.configurationAdjustments.length}
                  </span>
                </div>
                {settings.configurationAdjustments.length === 0 ? (
                  <p className="text-xs text-slate-600">
                    All properties in <span className="font-mono">clinic.properties</span> passed
                    bounds validation without clamping or fallback defaults.
                  </p>
                ) : (
                  <ul className="space-y-2 text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-md p-3">
                    {settings.configurationAdjustments.map((note, idx) => (
                      <li key={idx} className="font-mono text-[11px] leading-relaxed">
                        {note}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </section>
        )}

        {/* SECTION 3: BENCHMARKS & TESTS */}
        {activeSection === 'benchmarks' && (
          <section className="space-y-8">
            <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    ExecutionMetrics Telemetry
                  </h2>
                  <p className="text-xs text-slate-500">
                    Live browser <span className="font-mono">performance.now()</span> measurements
                    mirroring <span className="font-mono">System.nanoTime()</span> instrumentation
                    in <span className="font-mono">ExecutionMetrics.java</span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleRunMicroBenchmark}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-sky-800 hover:bg-sky-900 rounded-md transition-colors whitespace-nowrap"
                >
                  <Play className="w-3.5 h-3.5" />
                  Run 500-Iteration Benchmark
                </button>
              </div>

              {benchmarkSummary && (
                <div className="p-3 bg-sky-50 border border-sky-200 rounded-md text-xs text-sky-950">
                  {benchmarkSummary}
                </div>
              )}

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-medium text-slate-500">
                      <th className="py-2.5 px-4">Instrumented Operation</th>
                      <th className="py-2.5 px-4 text-right">Samples</th>
                      <th className="py-2.5 px-4 text-right">Avg (µs)</th>
                      <th className="py-2.5 px-4 text-right">Min (µs)</th>
                      <th className="py-2.5 px-4 text-right">Max (µs)</th>
                      <th className="py-2.5 px-4 text-right">JVM Reference (README.md)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-sm">
                    {[
                      {
                        label: 'Configuration Load (clinic.properties)',
                        summary: configMetric,
                        jvmRef: '142.80 µs (0.1428 ms)',
                      },
                      {
                        label: 'Polymorphic Booking Scheduling',
                        summary: scheduleMetric,
                        jvmRef: '18.45 µs (0.0185 ms)',
                      },
                      {
                        label: 'Invalid-Input Rejection (BookingException)',
                        summary: rejectMetric,
                        jvmRef: '11.20 µs (0.0112 ms)',
                      },
                    ].map((row) => (
                      <tr key={row.label} className="hover:bg-slate-50">
                        <td className="py-3 px-4 font-medium text-slate-900">{row.label}</td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                          {row.summary.count}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900">
                          {row.summary.avgMicros.toFixed(2)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600">
                          {row.summary.minMicros.toFixed(2)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-600">
                          {row.summary.maxMicros.toFixed(2)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-xs text-slate-500">
                          {row.jvmRef}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Automated Test Suite Results */}
            <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="p-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    BookingWorkflowEngineTest Coverage
                  </h2>
                  <p className="text-xs text-slate-500">
                    Mirrors all 7 JUnit 5 test suites executed by{' '}
                    <span className="font-mono">.github/workflows/ci.yml</span> on every push
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-xs font-mono tabular-nums text-emerald-700 font-medium">
                    {passedCount} / {testResults.length} passed
                  </span>
                  <button
                    type="button"
                    onClick={handleRunTestSuite}
                    className="px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-300 hover:bg-slate-50 rounded-md transition-colors"
                  >
                    Re-run Tests
                  </button>
                </div>
              </div>

              <div className="divide-y divide-slate-200">
                {testResults.map((tc) => (
                  <div
                    key={tc.id}
                    className="px-5 py-3.5 flex flex-col md:flex-row md:items-center justify-between gap-2 text-xs"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        {tc.passed ? (
                          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
                        ) : (
                          <AlertCircle className="w-4 h-4 text-red-700 shrink-0" />
                        )}
                        <span className="font-mono font-medium text-slate-900">{tc.name}</span>
                        <span className="text-slate-400">·</span>
                        <span className="text-slate-500">{tc.category}</span>
                      </div>
                      <p className="text-slate-600 pl-6">{tc.assertionSummary}</p>
                    </div>
                    <div className="font-mono tabular-nums text-slate-500 pl-6 md:pl-0 whitespace-nowrap">
                      {tc.durationMicros.toFixed(1)} µs · {tc.passed ? 'PASS' : 'FAIL'}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* SECTION 4: JAVA ARCHITECTURE & SOURCE VIEWER */}
        {activeSection === 'architecture' && (
          <section className="space-y-6">
            <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
              <h2 className="text-base font-semibold text-slate-900">
                OOP Business Hierarchy & Contracts
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-xs">
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-md space-y-1.5">
                  <div className="font-mono font-semibold text-slate-900">
                    Interfaces (Contracts)
                  </div>
                  <p className="text-slate-600 leading-relaxed">
                    <span className="font-mono text-slate-800">BookableService</span> defines
                    polymorphic fee, duration, and summary behavior.{' '}
                    <span className="font-mono text-slate-800">AuditableBooking</span> enforces
                    immutable <span className="font-mono">AuditTrailEntry</span> event logs.
                  </p>
                </div>
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-md space-y-1.5">
                  <div className="font-mono font-semibold text-slate-900">
                    HospitalAppointment (Abstract)
                  </div>
                  <p className="text-slate-600 leading-relaxed">
                    Encapsulates <span className="font-mono">private final</span> identity, patient,
                    department, and timing fields with constructor invariant checks throwing{' '}
                    <span className="font-mono">BookingException</span>.
                  </p>
                </div>
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-md space-y-1.5">
                  <div className="font-mono font-semibold text-slate-900">
                    Concrete Subclasses
                  </div>
                  <p className="text-slate-600 leading-relaxed">
                    <span className="font-mono text-slate-800">ConsultationAppointment</span> &{' '}
                    <span className="font-mono text-slate-800">DiagnosticAppointment</span> override
                    base rate, surcharge, prep duration, and summary templates.
                  </p>
                </div>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-lg grid grid-cols-1 lg:grid-cols-12 overflow-hidden">
              <aside className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-slate-200 p-4 space-y-4 max-h-[640px] overflow-y-auto">
                <div className="text-xs font-semibold text-slate-700 px-2">
                  Maven Project Files ({PROJECT_FILES.length})
                </div>
                {(['Domain OOP', 'Config & Metrics', 'Validation & Errors', 'Tests & CI'] as const).map(
                  (category) => (
                    <div key={category} className="space-y-1">
                      <div className="text-[11px] font-medium text-slate-500 px-2 pt-1">
                        {category}
                      </div>
                      {PROJECT_FILES.filter((f) => f.category === category).map((file) => {
                        const active = file.path === selectedSourceFile.path;
                        const fileName = file.path.split('/').pop() ?? file.path;
                        return (
                          <button
                            key={file.path}
                            type="button"
                            onClick={() => setSelectedFilePath(file.path)}
                            className={`w-full text-left px-2.5 py-2 rounded-md text-xs flex items-start gap-2 transition-colors ${
                              active
                                ? 'bg-sky-50 text-sky-900 font-medium'
                                : 'text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            <FileCode2 className="w-3.5 h-3.5 mt-0.5 shrink-0 text-slate-400" />
                            <div className="min-w-0">
                              <div className="font-mono truncate">{fileName}</div>
                              <div className="text-[11px] text-slate-500 truncate">{file.role}</div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )
                )}
              </aside>

              <div className="lg:col-span-8 flex flex-col max-h-[640px]">
                <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <div className="font-mono text-xs font-medium text-slate-900 truncate">
                      {selectedSourceFile.path}
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">
                      {selectedSourceFile.role}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopySource(selectedSourceFile)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors shrink-0"
                  >
                    {copiedPath === selectedSourceFile.path ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-700" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        Copy File
                      </>
                    )}
                  </button>
                </div>
                <pre className="flex-1 p-4 text-xs font-mono leading-relaxed bg-slate-950 text-slate-100 overflow-auto">
                  <code>{selectedSourceFile.content}</code>
                </pre>
              </div>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
