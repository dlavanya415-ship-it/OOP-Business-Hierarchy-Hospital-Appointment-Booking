import pomXml from '../../pom.xml?raw';
import clinicProperties from '../main/resources/clinic.properties?raw';
import bookableServiceJava from '../main/java/com/clinic/booking/BookableService.java?raw';
import auditableBookingJava from '../main/java/com/clinic/booking/AuditableBooking.java?raw';
import auditTrailEntryJava from '../main/java/com/clinic/booking/AuditTrailEntry.java?raw';
import hospitalAppointmentJava from '../main/java/com/clinic/booking/HospitalAppointment.java?raw';
import consultationAppointmentJava from '../main/java/com/clinic/booking/ConsultationAppointment.java?raw';
import diagnosticAppointmentJava from '../main/java/com/clinic/booking/DiagnosticAppointment.java?raw';
import clinicSettingsJava from '../main/java/com/clinic/booking/ClinicSettings.java?raw';
import bookingErrorCodeJava from '../main/java/com/clinic/booking/BookingErrorCode.java?raw';
import bookingErrorRecordJava from '../main/java/com/clinic/booking/BookingErrorRecord.java?raw';
import bookingExceptionJava from '../main/java/com/clinic/booking/BookingException.java?raw';
import executionMetricsJava from '../main/java/com/clinic/booking/ExecutionMetrics.java?raw';
import bookingWorkflowEngineJava from '../main/java/com/clinic/booking/BookingWorkflowEngine.java?raw';
import bookingBenchmarkRunnerJava from '../main/java/com/clinic/booking/BookingBenchmarkRunner.java?raw';
import bookingWorkflowEngineTestJava from '../test/java/com/clinic/booking/BookingWorkflowEngineTest.java?raw';
import ciWorkflowYml from '../../.github/workflows/ci.yml?raw';
import readmeMd from '../../README.md?raw';

export interface ProjectFileEntry {
  path: string;
  category: 'Domain OOP' | 'Config & Metrics' | 'Validation & Errors' | 'Tests & CI';
  role: string;
  content: string;
}

export const DEFAULT_CLINIC_PROPERTIES = clinicProperties;

export const PROJECT_FILES: ProjectFileEntry[] = [
  {
    path: 'src/main/java/com/clinic/booking/BookableService.java',
    category: 'Domain OOP',
    role: 'Primary polymorphic service contract',
    content: bookableServiceJava,
  },
  {
    path: 'src/main/java/com/clinic/booking/AuditableBooking.java',
    category: 'Domain OOP',
    role: 'Audit tracking contract interface',
    content: auditableBookingJava,
  },
  {
    path: 'src/main/java/com/clinic/booking/AuditTrailEntry.java',
    category: 'Domain OOP',
    role: 'Immutable Java 17 audit record',
    content: auditTrailEntryJava,
  },
  {
    path: 'src/main/java/com/clinic/booking/HospitalAppointment.java',
    category: 'Domain OOP',
    role: 'Abstract base class with encapsulated fields & invariant validation',
    content: hospitalAppointmentJava,
  },
  {
    path: 'src/main/java/com/clinic/booking/ConsultationAppointment.java',
    category: 'Domain OOP',
    role: 'Polymorphic clinician consultation subclass',
    content: consultationAppointmentJava,
  },
  {
    path: 'src/main/java/com/clinic/booking/DiagnosticAppointment.java',
    category: 'Domain OOP',
    role: 'Polymorphic imaging & lab diagnostic subclass',
    content: diagnosticAppointmentJava,
  },
  {
    path: 'src/main/resources/clinic.properties',
    category: 'Config & Metrics',
    role: 'Externalized fees, limits, and department allowlist',
    content: clinicProperties,
  },
  {
    path: 'src/main/java/com/clinic/booking/ClinicSettings.java',
    category: 'Config & Metrics',
    role: 'Properties loader with bounds checking and safe defaults',
    content: clinicSettingsJava,
  },
  {
    path: 'src/main/java/com/clinic/booking/ExecutionMetrics.java',
    category: 'Config & Metrics',
    role: 'System.nanoTime() timing instrumentation',
    content: executionMetricsJava,
  },
  {
    path: 'src/main/java/com/clinic/booking/BookingWorkflowEngine.java',
    category: 'Config & Metrics',
    role: 'Scheduling orchestrator & capacity enforcement',
    content: bookingWorkflowEngineJava,
  },
  {
    path: 'src/main/java/com/clinic/booking/BookingBenchmarkRunner.java',
    category: 'Config & Metrics',
    role: 'CLI benchmark runner printing System.nanoTime() metrics',
    content: bookingBenchmarkRunnerJava,
  },
  {
    path: 'src/main/java/com/clinic/booking/BookingErrorCode.java',
    category: 'Validation & Errors',
    role: 'Structured domain error classification enum',
    content: bookingErrorCodeJava,
  },
  {
    path: 'src/main/java/com/clinic/booking/BookingErrorRecord.java',
    category: 'Validation & Errors',
    role: 'Immutable error payload record',
    content: bookingErrorRecordJava,
  },
  {
    path: 'src/main/java/com/clinic/booking/BookingException.java',
    category: 'Validation & Errors',
    role: 'Checked exception carrying BookingErrorRecord',
    content: bookingExceptionJava,
  },
  {
    path: 'src/test/java/com/clinic/booking/BookingWorkflowEngineTest.java',
    category: 'Tests & CI',
    role: 'JUnit 5 normal, polymorphic, and edge-case test suite',
    content: bookingWorkflowEngineTestJava,
  },
  {
    path: 'pom.xml',
    category: 'Tests & CI',
    role: 'Maven build & JUnit 5 Surefire configuration',
    content: pomXml,
  },
  {
    path: '.github/workflows/ci.yml',
    category: 'Tests & CI',
    role: 'GitHub Actions workflow running mvn test on push',
    content: ciWorkflowYml,
  },
  {
    path: 'README.md',
    category: 'Tests & CI',
    role: 'Architecture design notes, timing benchmarks, and run guide',
    content: readmeMd,
  },
];
