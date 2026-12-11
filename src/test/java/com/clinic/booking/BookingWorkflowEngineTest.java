package com.clinic.booking;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.math.BigDecimal;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Properties;

import static org.junit.jupiter.api.Assertions.*;

class BookingWorkflowEngineTest {

    private BookingWorkflowEngine engine;
    private LocalDateTime validFutureTime;

    @BeforeEach
    void setUp() {
        engine = new BookingWorkflowEngine();
        validFutureTime = LocalDateTime.now().plusDays(5).withHour(10).withMinute(30).withSecond(0).withNano(0);
    }

    @Test
    @DisplayName("Normal consultation flow loads clinic.properties and records audit trail")
    void shouldScheduleValidConsultationAndTrackAuditTrail() throws BookingException {
        ConsultationAppointment appointment = engine.scheduleConsultation(
                "apt-1001",
                "pat-44021",
                "Maria Gonzalez",
                "cardiology",
                validFutureTime,
                30,
                "Dr. Elena Rostova",
                false,
                3
        );

        assertEquals("APT-1001", appointment.getAppointmentId());
        assertEquals("PAT-44021", appointment.getPatientId());
        assertEquals("CARDIOLOGY", appointment.getDepartment());
        assertEquals("CONSULTATION-CARDIOLOGY", appointment.getServiceCode());

        // Base 120.00 + (3 - 1) * 35.00 = 190.00
        assertEquals(new BigDecimal("190.00"), appointment.calculateTotalFee(engine.getSettings()));
        // Base 30 + (3 - 1) * 10 = 50 min
        assertEquals(50, appointment.calculateEstimatedDurationMinutes(engine.getSettings()));

        assertEquals(3, appointment.getAuditTrail().size());
        assertThrows(UnsupportedOperationException.class, () ->
                appointment.getAuditTrail().add(new AuditTrailEntry(
                        java.time.Instant.now(), "TAMPER", "TEST", "Should fail"
                ))
        );
    }

    @Test
    @DisplayName("Polymorphic BookableService dispatch computes distinct fees and durations")
    void shouldDemonstratePolymorphicBehaviorAcrossSubclasses() throws BookingException {
        HospitalAppointment followUpConsult = engine.scheduleConsultation(
                "APT-2001",
                "PAT-10001",
                "James Carter",
                "NEUROLOGY",
                validFutureTime,
                30,
                "Dr. Priya Nair",
                true,
                2
        );

        HospitalAppointment mriDiagnostic = engine.scheduleDiagnostic(
                "APT-2002",
                "PAT-10002",
                "Aisha Patel",
                "RADIOLOGY",
                validFutureTime,
                40,
                "mri",
                true,
                true
        );

        List<BookableService> services = List.of(followUpConsult, mriDiagnostic);
        ClinicSettings settings = engine.getSettings();

        // Follow-up consult: 120 * (1 - 0.20) + 35 = 131.00; duration: 30 + (10 - 5) = 35
        assertEquals(new BigDecimal("131.00"), services.get(0).calculateTotalFee(settings));
        assertEquals(35, services.get(0).calculateEstimatedDurationMinutes(settings));
        assertTrue(services.get(0).formatBookingSummary(settings).contains("[CONSULTATION]"));

        // MRI + fasting + contrast: 185 + 140 + 65 = 390.00; duration: 40 + 15 + 20 = 75
        assertEquals(new BigDecimal("390.00"), services.get(1).calculateTotalFee(settings));
        assertEquals(75, services.get(1).calculateEstimatedDurationMinutes(settings));
        assertTrue(services.get(1).formatBookingSummary(settings).contains("[DIAGNOSTIC]"));

        assertEquals(new BigDecimal("521.00"), engine.calculateTotalScheduledRevenue());
        assertEquals(2, engine.generateAllBookingSummaries().size());
    }

    @Test
    @DisplayName("Null, empty, and blank inputs throw BookingException with structured BookingErrorRecord")
    void shouldRejectNullEmptyAndBlankInputs() {
        BookingException blankNameEx = assertThrows(BookingException.class, () ->
                engine.scheduleConsultation(
                        "APT-3001",
                        "PAT-30001",
                        "   ",
                        "CARDIOLOGY",
                        validFutureTime,
                        30,
                        "Dr. Marcus Vance",
                        false,
                        1
                )
        );
        assertEquals(BookingErrorCode.NULL_OR_BLANK_INPUT, blankNameEx.getErrorRecord().errorCode());
        assertEquals("patientName", blankNameEx.getErrorRecord().field());

        BookingException nullDateEx = assertThrows(BookingException.class, () ->
                engine.scheduleDiagnostic(
                        "APT-3002",
                        "PAT-30002",
                        "Liam O'Connor",
                        "RADIOLOGY",
                        null,
                        30,
                        "CT",
                        false,
                        false
                )
        );
        assertEquals(BookingErrorCode.NULL_OR_BLANK_INPUT, nullDateEx.getErrorRecord().errorCode());
        assertEquals("scheduledAt", nullDateEx.getErrorRecord().field());

        BookingException emptyClinicianEx = assertThrows(BookingException.class, () ->
                engine.scheduleConsultation(
                        "APT-3003",
                        "PAT-30003",
                        "Sophia Chen",
                        "PEDIATRICS",
                        validFutureTime,
                        30,
                        "",
                        false,
                        1
                )
        );
        assertEquals(BookingErrorCode.NULL_OR_BLANK_INPUT, emptyClinicianEx.getErrorRecord().errorCode());
        assertEquals(3, engine.getRejectedErrorHistory().size());
    }

    @Test
    @DisplayName("Invalid and malformed IDs, modalities, departments, and duplicate IDs are rejected")
    void shouldRejectMalformedValuesAndUnsupportedDepartments() throws BookingException {
        BookingException badIdEx = assertThrows(BookingException.class, () ->
                engine.scheduleConsultation(
                        "INVALID-99",
                        "PAT-40001",
                        "Noah Kim",
                        "CARDIOLOGY",
                        validFutureTime,
                        25,
                        "Dr. Elena Rostova",
                        false,
                        1
                )
        );
        assertEquals(BookingErrorCode.INVALID_FORMAT, badIdEx.getErrorRecord().errorCode());

        BookingException badPatientIdEx = assertThrows(BookingException.class, () ->
                engine.scheduleDiagnostic(
                        "APT-4002",
                        "P-12",
                        "Noah Kim",
                        "RADIOLOGY",
                        validFutureTime,
                        25,
                        "XRAY",
                        false,
                        false
                )
        );
        assertEquals(BookingErrorCode.INVALID_FORMAT, badPatientIdEx.getErrorRecord().errorCode());

        BookingException badDeptEx = assertThrows(BookingException.class, () ->
                engine.scheduleConsultation(
                        "APT-4003",
                        "PAT-40003",
                        "Noah Kim",
                        "ASTROLOGY",
                        validFutureTime,
                        25,
                        "Dr. Elena Rostova",
                        false,
                        1
                )
        );
        assertEquals(BookingErrorCode.UNSUPPORTED_DEPARTMENT, badDeptEx.getErrorRecord().errorCode());

        BookingException badModalityEx = assertThrows(BookingException.class, () ->
                engine.scheduleDiagnostic(
                        "APT-4004",
                        "PAT-40004",
                        "Noah Kim",
                        "RADIOLOGY",
                        validFutureTime,
                        25,
                        "TELEPORT_SCAN",
                        false,
                        false
                )
        );
        assertEquals(BookingErrorCode.INVALID_FORMAT, badModalityEx.getErrorRecord().errorCode());

        // Duplicate ID check
        engine.scheduleDiagnostic(
                "APT-4005",
                "PAT-40005",
                "Noah Kim",
                "RADIOLOGY",
                validFutureTime,
                25,
                "ULTRASOUND",
                false,
                false
        );
        BookingException duplicateEx = assertThrows(BookingException.class, () ->
                engine.scheduleDiagnostic(
                        "APT-4005",
                        "PAT-40006",
                        "Emma Stone",
                        "RADIOLOGY",
                        validFutureTime,
                        25,
                        "ULTRASOUND",
                        false,
                        false
                )
        );
        assertEquals(BookingErrorCode.DUPLICATE_APPOINTMENT, duplicateEx.getErrorRecord().errorCode());
    }

    @Test
    @DisplayName("Very large, negative, past-dated, and over-capacity inputs are rejected cleanly")
    void shouldRejectOutOfRangeAndCapacityExceededInputs() throws BookingException {
        BookingException hugeDurationEx = assertThrows(BookingException.class, () ->
                engine.scheduleConsultation(
                        "APT-5001",
                        "PAT-50001",
                        "Olivia Brooks",
                        "CARDIOLOGY",
                        validFutureTime,
                        999_999,
                        "Dr. Elena Rostova",
                        false,
                        1
                )
        );
        assertEquals(BookingErrorCode.OUT_OF_RANGE_VALUE, hugeDurationEx.getErrorRecord().errorCode());

        BookingException pastDateEx = assertThrows(BookingException.class, () ->
                engine.scheduleConsultation(
                        "APT-5002",
                        "PAT-50002",
                        "Olivia Brooks",
                        "CARDIOLOGY",
                        LocalDateTime.now().minusDays(2),
                        30,
                        "Dr. Elena Rostova",
                        false,
                        1
                )
        );
        assertEquals(BookingErrorCode.OUT_OF_RANGE_VALUE, pastDateEx.getErrorRecord().errorCode());

        BookingException highComplexityEx = assertThrows(BookingException.class, () ->
                engine.scheduleConsultation(
                        "APT-5003",
                        "PAT-50003",
                        "Olivia Brooks",
                        "CARDIOLOGY",
                        validFutureTime,
                        30,
                        "Dr. Elena Rostova",
                        false,
                        Integer.MAX_VALUE
                )
        );
        assertEquals(BookingErrorCode.OUT_OF_RANGE_VALUE, highComplexityEx.getErrorRecord().errorCode());

        // Enforce daily capacity from externalized properties
        Properties tightCapacityProps = new Properties();
        tightCapacityProps.setProperty("clinic.max.daily.capacity", "2");
        BookingWorkflowEngine cappedEngine = new BookingWorkflowEngine(tightCapacityProps);

        cappedEngine.scheduleConsultation(
                "APT-CAP1", "PAT-60001", "Alice One", "CARDIOLOGY",
                validFutureTime, 20, "Dr. House", false, 1
        );
        cappedEngine.scheduleDiagnostic(
                "APT-CAP2", "PAT-60002", "Bob Two", "RADIOLOGY",
                validFutureTime, 20, "CT", false, false
        );

        BookingException capacityEx = assertThrows(BookingException.class, () ->
                cappedEngine.scheduleConsultation(
                        "APT-CAP3", "PAT-60003", "Charlie Three", "CARDIOLOGY",
                        validFutureTime, 20, "Dr. House", false, 1
                )
        );
        assertEquals(BookingErrorCode.CAPACITY_EXCEEDED, capacityEx.getErrorRecord().errorCode());
        assertEquals(2, cappedEngine.getDailySlotUsage(validFutureTime.toLocalDate()));
    }

    @Test
    @DisplayName("ClinicSettings clamps out-of-bounds properties and falls back safely on malformed values")
    void shouldClampOutOfBoundsPropertiesAndHandleMissingFiles(@TempDir Path tempDir) throws Exception {
        Properties extremeProps = new Properties();
        extremeProps.setProperty("clinic.name", "   ");
        extremeProps.setProperty("clinic.consultation.base.fee", "-500.00");
        extremeProps.setProperty("clinic.diagnostic.base.fee", "not-a-number");
        extremeProps.setProperty("clinic.consultation.followup.discount.rate", "0.99");
        extremeProps.setProperty("clinic.max.daily.capacity", "999999");
        extremeProps.setProperty("clinic.min.duration.minutes", "200");
        extremeProps.setProperty("clinic.max.duration.minutes", "50");

        ClinicSettings clamped = ClinicSettings.fromProperties(extremeProps);
        assertEquals("Regional General Hospital", clamped.getClinicName());
        assertEquals(new BigDecimal("0.00"), clamped.getConsultationBaseFee());
        assertEquals(new BigDecimal("185.00"), clamped.getDiagnosticBaseFee());
        assertEquals(new BigDecimal("0.80"), clamped.getFollowUpDiscountRate());
        assertEquals(500, clamped.getMaxDailyCapacity());
        assertEquals(10, clamped.getMinDurationMinutes());
        assertEquals(240, clamped.getMaxDurationMinutes());
        assertFalse(clamped.getConfigurationAdjustments().isEmpty());

        // External file loading
        Path customFile = tempDir.resolve("custom-clinic.properties");
        Files.writeString(customFile, "clinic.name=Northside Clinic\nclinic.max.daily.capacity=12\n");
        ClinicSettings loadedFromFile = engine.reloadFromPath(customFile);
        assertEquals("Northside Clinic", loadedFromFile.getClinicName());
        assertEquals(12, loadedFromFile.getMaxDailyCapacity());

        Path missingFile = tempDir.resolve("does-not-exist.properties");
        BookingException missingEx = assertThrows(BookingException.class, () -> engine.reloadFromPath(missingFile));
        assertEquals(BookingErrorCode.CONFIGURATION_ERROR, missingEx.getErrorRecord().errorCode());
    }

    @Test
    @DisplayName("ExecutionMetrics records nanoTime durations for config load, scheduling, and rejections")
    void shouldRecordExecutionMetricsAcrossWorkflowPaths() throws BookingException {
        engine.scheduleConsultation(
                "APT-7001", "PAT-70001", "Liam Brooks", "CARDIOLOGY",
                validFutureTime, 30, "Dr. Elena Rostova", false, 2
        );

        assertThrows(BookingException.class, () ->
                engine.scheduleConsultation(
                        "BAD", "PAT-70002", "", "UNKNOWN",
                        validFutureTime, 0, "", false, 0
                )
        );

        ExecutionMetrics metrics = engine.getMetrics();
        assertTrue(metrics.getConfigLoadMetrics().getCount() >= 1);
        assertEquals(1, metrics.getBookingScheduleMetrics().getCount());
        assertEquals(1, metrics.getInvalidRejectionMetrics().getCount());
        assertTrue(metrics.getBookingScheduleMetrics().getLastNanos() >= 0L);
        assertTrue(metrics.getInvalidRejectionMetrics().getLastNanos() >= 0L);

        String report = metrics.formatReport();
        assertTrue(report.contains("Configuration Load"));
        assertTrue(report.contains("Polymorphic Scheduling"));
        assertTrue(report.contains("Invalid-Input Rejection"));
    }
}
