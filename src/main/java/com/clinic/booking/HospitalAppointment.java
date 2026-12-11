package com.clinic.booking;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Locale;
import java.util.regex.Pattern;

/**
 * Abstract base domain entity for all schedulable hospital appointments.
 * Enforces encapsulation, constructor invariant validation, audit trail tracking,
 * and a polymorphic template for fee, duration, and summary calculation.
 */
public abstract class HospitalAppointment implements BookableService, AuditableBooking {

    private static final Pattern APPOINTMENT_ID_PATTERN = Pattern.compile("^APT-[A-Z0-9]{4,12}$");
    private static final Pattern PATIENT_ID_PATTERN = Pattern.compile("^PAT-[0-9]{4,10}$");
    private static final DateTimeFormatter DISPLAY_TIME_FORMAT = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm");

    private final String appointmentId;
    private final String patientId;
    private final String patientName;
    private final String department;
    private final LocalDateTime scheduledAt;
    private final int baseDurationMinutes;
    private final Instant createdAt;
    private final List<AuditTrailEntry> auditTrail;

    protected HospitalAppointment(
            String appointmentId,
            String patientId,
            String patientName,
            String department,
            LocalDateTime scheduledAt,
            int baseDurationMinutes,
            ClinicSettings settings
    ) throws BookingException {
        if (settings == null) {
            throw new BookingException(
                    BookingErrorCode.CONFIGURATION_ERROR,
                    "settings",
                    "ClinicSettings must not be null when constructing an appointment",
                    null
            );
        }

        this.appointmentId = validatePattern(
                appointmentId,
                APPOINTMENT_ID_PATTERN,
                "appointmentId",
                "Appointment ID must match APT-XXXX (4 to 12 alphanumeric characters)"
        );
        this.patientId = validatePattern(
                patientId,
                PATIENT_ID_PATTERN,
                "patientId",
                "Patient ID must match PAT-XXXX (4 to 10 digits)"
        );
        this.patientName = validatePatientName(patientName);
        this.department = validateDepartment(department, settings);
        this.scheduledAt = validateScheduledAt(scheduledAt, settings);
        this.baseDurationMinutes = validateDuration(baseDurationMinutes, settings);
        this.createdAt = Instant.now();
        this.auditTrail = new ArrayList<>();
        this.auditTrail.add(new AuditTrailEntry(
                this.createdAt,
                "CREATED",
                "SYSTEM",
                "Initialized " + getAppointmentType() + " for department " + this.department
        ));
    }

    public abstract String getAppointmentType();

    protected abstract BigDecimal calculateBaseRate(ClinicSettings settings);

    protected abstract BigDecimal calculateServiceSurcharge(ClinicSettings settings);

    protected abstract int calculateAdditionalMinutes(ClinicSettings settings);

    @Override
    public String getServiceCode() {
        return getAppointmentType().toUpperCase(Locale.ROOT) + "-" + department;
    }

    @Override
    public BigDecimal calculateTotalFee(ClinicSettings settings) {
        if (settings == null) {
            throw new IllegalArgumentException("ClinicSettings must not be null");
        }
        BigDecimal total = calculateBaseRate(settings).add(calculateServiceSurcharge(settings));
        return total.max(BigDecimal.ZERO).setScale(2, RoundingMode.HALF_UP);
    }

    @Override
    public int calculateEstimatedDurationMinutes(ClinicSettings settings) {
        if (settings == null) {
            throw new IllegalArgumentException("ClinicSettings must not be null");
        }
        int computed = baseDurationMinutes + calculateAdditionalMinutes(settings);
        return Math.min(computed, settings.getMaxDurationMinutes() + 60);
    }

    @Override
    public String formatBookingSummary(ClinicSettings settings) {
        return String.format(
                "%s [%s] | Patient: %s (%s) | Dept: %s | Time: %s | Est: %d min | Fee: $%s",
                appointmentId,
                getAppointmentType(),
                patientName,
                patientId,
                department,
                scheduledAt.format(DISPLAY_TIME_FORMAT),
                calculateEstimatedDurationMinutes(settings),
                calculateTotalFee(settings).toPlainString()
        );
    }

    @Override
    public String getAuditReferenceId() {
        return appointmentId;
    }

    @Override
    public Instant getCreatedAt() {
        return createdAt;
    }

    @Override
    public List<AuditTrailEntry> getAuditTrail() {
        return Collections.unmodifiableList(auditTrail);
    }

    @Override
    public void recordAuditEvent(String action, String actor, String details) {
        auditTrail.add(new AuditTrailEntry(Instant.now(), action, actor, details));
    }

    public String getAppointmentId() {
        return appointmentId;
    }

    public String getPatientId() {
        return patientId;
    }

    public String getPatientName() {
        return patientName;
    }

    @Override
    public String getDepartment() {
        return department;
    }

    public LocalDateTime getScheduledAt() {
        return scheduledAt;
    }

    public int getBaseDurationMinutes() {
        return baseDurationMinutes;
    }

    protected static String requireNonBlank(String value, String fieldName) throws BookingException {
        if (value == null || value.isBlank()) {
            throw new BookingException(
                    BookingErrorCode.NULL_OR_BLANK_INPUT,
                    fieldName,
                    fieldName + " must not be null or blank",
                    value
            );
        }
        return value.trim();
    }

    private static String validatePattern(
            String rawValue,
            Pattern pattern,
            String fieldName,
            String errorMessage
    ) throws BookingException {
        String normalized = requireNonBlank(rawValue, fieldName).toUpperCase(Locale.ROOT);
        if (!pattern.matcher(normalized).matches()) {
            throw new BookingException(
                    BookingErrorCode.INVALID_FORMAT,
                    fieldName,
                    errorMessage,
                    rawValue
            );
        }
        return normalized;
    }

    private static String validatePatientName(String rawName) throws BookingException {
        String trimmed = requireNonBlank(rawName, "patientName");
        if (trimmed.length() < 2 || trimmed.length() > 80) {
            throw new BookingException(
                    BookingErrorCode.OUT_OF_RANGE_VALUE,
                    "patientName",
                    "Patient name length must be between 2 and 80 characters",
                    rawName
            );
        }
        if (!trimmed.matches("^[\\p{L} .'-]+$")) {
            throw new BookingException(
                    BookingErrorCode.INVALID_FORMAT,
                    "patientName",
                    "Patient name contains unsupported characters",
                    rawName
            );
        }
        return trimmed;
    }

    private static String validateDepartment(String rawDepartment, ClinicSettings settings) throws BookingException {
        String normalized = requireNonBlank(rawDepartment, "department").toUpperCase(Locale.ROOT);
        if (!settings.isDepartmentAllowed(normalized)) {
            throw new BookingException(
                    BookingErrorCode.UNSUPPORTED_DEPARTMENT,
                    "department",
                    "Department is not supported by clinic configuration: " + settings.getAllowedDepartments(),
                    rawDepartment
            );
        }
        return normalized;
    }

    private static LocalDateTime validateScheduledAt(LocalDateTime scheduledAt, ClinicSettings settings)
            throws BookingException {
        if (scheduledAt == null) {
            throw new BookingException(
                    BookingErrorCode.NULL_OR_BLANK_INPUT,
                    "scheduledAt",
                    "Scheduled date/time must not be null",
                    null
            );
        }
        LocalDateTime now = LocalDateTime.now();
        if (scheduledAt.isBefore(now.minusMinutes(1))) {
            throw new BookingException(
                    BookingErrorCode.OUT_OF_RANGE_VALUE,
                    "scheduledAt",
                    "Appointment cannot be scheduled in the past",
                    scheduledAt
            );
        }
        LocalDateTime maxAllowed = now.plusDays(settings.getMaxAdvanceBookingDays());
        if (scheduledAt.isAfter(maxAllowed)) {
            throw new BookingException(
                    BookingErrorCode.OUT_OF_RANGE_VALUE,
                    "scheduledAt",
                    "Appointment exceeds max advance booking window of "
                            + settings.getMaxAdvanceBookingDays() + " days",
                    scheduledAt
            );
        }
        return scheduledAt;
    }

    private static int validateDuration(int durationMinutes, ClinicSettings settings) throws BookingException {
        if (durationMinutes < settings.getMinDurationMinutes()
                || durationMinutes > settings.getMaxDurationMinutes()) {
            throw new BookingException(
                    BookingErrorCode.OUT_OF_RANGE_VALUE,
                    "baseDurationMinutes",
                    String.format(
                            "Base duration must be between %d and %d minutes",
                            settings.getMinDurationMinutes(),
                            settings.getMaxDurationMinutes()
                    ),
                    durationMinutes
            );
        }
        return durationMinutes;
    }
}
