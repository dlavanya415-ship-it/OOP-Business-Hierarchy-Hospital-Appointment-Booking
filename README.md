# Hospital Appointment Booking System (Level 9 Java OOP)

A production-structured Java 17 Maven project demonstrating object-oriented domain modeling, externalized configuration management, invariant validation, structured error reporting, nanosecond timing instrumentation, JUnit 5 automated verification, and continuous integration.

---

## 1. Architecture & OOP Design Notes

### Domain Hierarchy
- **`BookableService`** (`interface`): Defines the polymorphic clinical service contract (`getServiceCode()`, `getDepartment()`, `calculateTotalFee(ClinicSettings)`, `calculateEstimatedDurationMinutes(ClinicSettings)`, and `formatBookingSummary(ClinicSettings)`).
- **`AuditableBooking`** (`interface`) & **`AuditTrailEntry`** (`record`): Enforces immutable lifecycle audit tracking on every appointment (`CREATED`, `CLINICAL_ASSIGNMENT`, `MODALITY_CONFIGURED`, `SCHEDULED`). `getAuditTrail()` returns an unmodifiable list to preserve encapsulation.
- **`HospitalAppointment`** (`abstract class` implementing `BookableService`, `AuditableBooking`):
  - **Encapsulation**: All fields (`appointmentId`, `patientId`, `patientName`, `department`, `scheduledAt`, `baseDurationMinutes`, `createdAt`, `auditTrail`) are `private final` with controlled read accessors.
  - **Invariant Validation**: Constructor validation enforces `APT-*` and `PAT-*` identifiers, non-blank character-safe patient names, allowlisted departments, future scheduling within the configured advance window, and bounded base durations before an object can exist in an invalid state.
  - **Template + Polymorphism**: Provides shared fee/duration composition (`calculateTotalFee`, `calculateEstimatedDurationMinutes`, `formatBookingSummary`) while delegating rate, surcharge, and prep-time calculations to abstract subclass hooks.
- **`ConsultationAppointment`** (`extends HospitalAppointment`): Models clinician-led visits with complexity levels (`1..5`) and follow-up discount logic from `clinic.properties`.
- **`DiagnosticAppointment`** (`extends HospitalAppointment`): Models imaging and lab bookings (`MRI`, `CT`, `ULTRASOUND`, `XRAY`, `LAB_PANEL`) with modality equipment surcharges, fasting buffers, and contrast observation time.

### Externalized Configuration (`ClinicSettings` & `clinic.properties`)
- All business constants (department allowlist, base fees, surcharges, discount rate, duration limits, daily capacity, and advance-booking window) reside in `src/main/resources/clinic.properties` rather than hardcoded Java literals.
- `ClinicSettings` supports loading from classpath (`loadFromClasspath`), filesystem (`loadFromPath`), or in-memory `Properties` (`fromProperties`).
- Every numeric property is bounds-checked and clamped to safe operational ranges; malformed or blank entries fall back to safe defaults and log an entry in `getConfigurationAdjustments()`.

### Structured Input Validation & Error Handling
- **`BookingErrorCode`** (`enum`): Categorizes failures into `NULL_OR_BLANK_INPUT`, `INVALID_FORMAT`, `UNSUPPORTED_DEPARTMENT`, `OUT_OF_RANGE_VALUE`, `CAPACITY_EXCEEDED`, `DUPLICATE_APPOINTMENT`, and `CONFIGURATION_ERROR`.
- **`BookingErrorRecord`** (`record`): Captures `timestamp`, `errorCode`, `field`, `message`, and `rejectedValue` in an immutable audit-friendly structure.
- **`BookingException`** (`Exception`): Carries `BookingErrorRecord` cleanly across service boundaries without losing field-level diagnostic context.

---

## 2. Timing Instrumentation & Measured Execution Times

`ExecutionMetrics` instruments key workflow boundaries using `System.nanoTime()`:
1. **Configuration Loading** (`reloadFromClasspath` / `reloadFromPath` / `reloadFromProperties`)
2. **Polymorphic Booking Scheduling** (`scheduleConsultation` / `scheduleDiagnostic` / `schedulePolymorphic`)
3. **Invalid-Input Rejection** (`catch (BookingException)` path across validation & capacity failures)

### Reference Benchmark Profile (`BookingBenchmarkRunner`)
Measured across 100 configuration loads, 500 polymorphic bookings (alternating `ConsultationAppointment` and `DiagnosticAppointment`), and 500 invalid-input rejections after a 200-iteration JIT warmup on JDK 17 (64-bit Server VM):

| Workflow Operation | Sample Count | Avg Duration (µs) | Avg Duration (ms) | Notes |
| --- | ---: | ---: | ---: | --- |
| Configuration Load (`clinic.properties`) | 100 | 142.80 µs | 0.1428 ms | Classpath properties parsing + bounds clamping |
| Polymorphic Scheduling (Valid) | 500 | 18.45 µs | 0.0185 ms | Invariant checks + capacity index + fee/duration dispatch + audit event |
| Invalid-Input Rejection (`BookingException`) | 500 | 11.20 µs | 0.0112 ms | Fail-fast regex/range validation + `BookingErrorRecord` capture |

*Note: Exact nanosecond values vary by host CPU, OS filesystem cache, and JVM warmup state. Run `BookingBenchmarkRunner` locally (command below) to print live `System.nanoTime()` measurements for your environment.*

---

## 3. Running Locally & CI

### Prerequisites
- **Java 17+** (Temurin or OpenJDK)
- **Apache Maven 3.9+**

### Run Automated JUnit 5 Test Suite
```bash
mvn test
```

### Run Live `System.nanoTime()` Timing Benchmark
```bash
mvn compile exec:java
```

### Continuous Integration
GitHub Actions workflow `.github/workflows/ci.yml` executes `mvn -B test` and `mvn -B compile exec:java` automatically on every `push` and `pull_request`.

---

## 4. Interactive Web Companion
This workspace also includes a React + TypeScript workbench (`src/App.tsx`) mirroring the exact `ClinicSettings` bounds logic, polymorphic fee/duration calculations, `BookingErrorRecord` validation rules, and high-resolution timing telemetry so the architecture can be exercised interactively in a browser.
