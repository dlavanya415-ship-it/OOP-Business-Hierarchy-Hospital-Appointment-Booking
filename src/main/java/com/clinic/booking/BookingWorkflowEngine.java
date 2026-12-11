package com.clinic.booking;

import java.math.BigDecimal;
import java.nio.file.Path;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Properties;

/**
 * Coordinates externalized settings loading, polymorphic appointment scheduling,
 * daily capacity enforcement, structured rejection logging, and nanosecond timing metrics.
 */
public class BookingWorkflowEngine {

    private ClinicSettings settings;
    private final ExecutionMetrics metrics;
    private final Map<String, HospitalAppointment> scheduledAppointments = new LinkedHashMap<>();
    private final Map<LocalDate, Integer> dailySlotCounts = new LinkedHashMap<>();
    private final List<BookingErrorRecord> rejectedErrorHistory = new ArrayList<>();

    public BookingWorkflowEngine() {
        this.metrics = new ExecutionMetrics();
        reloadFromClasspath(ClinicSettings.DEFAULT_RESOURCE_NAME);
    }

    public BookingWorkflowEngine(Properties customProperties) {
        this.metrics = new ExecutionMetrics();
        reloadFromProperties(customProperties);
    }

    public final ClinicSettings reloadFromClasspath(String resourceName) {
        long startNanos = System.nanoTime();
        ClinicSettings loaded = ClinicSettings.loadFromClasspath(resourceName);
        long elapsedNanos = System.nanoTime() - startNanos;
        this.settings = loaded;
        this.metrics.recordConfigLoadNanos(elapsedNanos);
        return loaded;
    }

    public final ClinicSettings reloadFromPath(Path path) throws BookingException {
        long startNanos = System.nanoTime();
        try {
            ClinicSettings loaded = ClinicSettings.loadFromPath(path);
            this.settings = loaded;
            this.metrics.recordConfigLoadNanos(System.nanoTime() - startNanos);
            return loaded;
        } catch (BookingException ex) {
            this.metrics.recordRejectionNanos(System.nanoTime() - startNanos);
            this.rejectedErrorHistory.add(ex.getErrorRecord());
            throw ex;
        }
    }

    public final ClinicSettings reloadFromProperties(Properties properties) {
        long startNanos = System.nanoTime();
        ClinicSettings loaded = ClinicSettings.fromProperties(properties);
        long elapsedNanos = System.nanoTime() - startNanos;
        this.settings = loaded;
        this.metrics.recordConfigLoadNanos(elapsedNanos);
        return loaded;
    }

    public ConsultationAppointment scheduleConsultation(
            String appointmentId,
            String patientId,
            String patientName,
            String department,
            LocalDateTime scheduledAt,
            int baseDurationMinutes,
            String clinicianName,
            boolean followUpVisit,
            int complexityLevel
    ) throws BookingException {
        long startNanos = System.nanoTime();
        try {
            ConsultationAppointment appointment = new ConsultationAppointment(
                    appointmentId,
                    patientId,
                    patientName,
                    department,
                    scheduledAt,
                    baseDurationMinutes,
                    clinicianName,
                    followUpVisit,
                    complexityLevel,
                    settings
            );
            registerAppointmentInternal(appointment, startNanos);
            return appointment;
        } catch (BookingException ex) {
            metrics.recordRejectionNanos(System.nanoTime() - startNanos);
            rejectedErrorHistory.add(ex.getErrorRecord());
            throw ex;
        }
    }

    public DiagnosticAppointment scheduleDiagnostic(
            String appointmentId,
            String patientId,
            String patientName,
            String department,
            LocalDateTime scheduledAt,
            int baseDurationMinutes,
            String modality,
            boolean fastingRequired,
            boolean contrastEnhanced
    ) throws BookingException {
        long startNanos = System.nanoTime();
        try {
            DiagnosticAppointment appointment = new DiagnosticAppointment(
                    appointmentId,
                    patientId,
                    patientName,
                    department,
                    scheduledAt,
                    baseDurationMinutes,
                    modality,
                    fastingRequired,
                    contrastEnhanced,
                    settings
            );
            registerAppointmentInternal(appointment, startNanos);
            return appointment;
        } catch (BookingException ex) {
            metrics.recordRejectionNanos(System.nanoTime() - startNanos);
            rejectedErrorHistory.add(ex.getErrorRecord());
            throw ex;
        }
    }

    public HospitalAppointment schedulePolymorphic(HospitalAppointment appointment) throws BookingException {
        long startNanos = System.nanoTime();
        try {
            if (appointment == null) {
                throw new BookingException(
                        BookingErrorCode.NULL_OR_BLANK_INPUT,
                        "appointment",
                        "Appointment instance must not be null",
                        null
                );
            }
            registerAppointmentInternal(appointment, startNanos);
            return appointment;
        } catch (BookingException ex) {
            metrics.recordRejectionNanos(System.nanoTime() - startNanos);
            rejectedErrorHistory.add(ex.getErrorRecord());
            throw ex;
        }
    }

    private void registerAppointmentInternal(HospitalAppointment appointment, long startNanos)
            throws BookingException {
        String id = appointment.getAppointmentId();
        if (scheduledAppointments.containsKey(id)) {
            throw new BookingException(
                    BookingErrorCode.DUPLICATE_APPOINTMENT,
                    "appointmentId",
                    "An appointment with this ID is already scheduled",
                    id
            );
        }

        LocalDate bookingDate = appointment.getScheduledAt().toLocalDate();
        int currentDailyCount = dailySlotCounts.getOrDefault(bookingDate, 0);
        if (currentDailyCount >= settings.getMaxDailyCapacity()) {
            throw new BookingException(
                    BookingErrorCode.CAPACITY_EXCEEDED,
                    "scheduledAt",
                    "Daily clinic capacity limit of " + settings.getMaxDailyCapacity()
                            + " reached for " + bookingDate,
                    bookingDate
            );
        }

        // Exercise polymorphic service calculations as part of scheduling confirmation
        BigDecimal totalFee = appointment.calculateTotalFee(settings);
        int estimatedMinutes = appointment.calculateEstimatedDurationMinutes(settings);
        appointment.recordAuditEvent(
                "SCHEDULED",
                "WORKFLOW_ENGINE",
                "Confirmed " + appointment.getServiceCode()
                        + " | duration=" + estimatedMinutes + "m | fee=$" + totalFee.toPlainString()
        );

        scheduledAppointments.put(id, appointment);
        dailySlotCounts.put(bookingDate, currentDailyCount + 1);
        metrics.recordBookingScheduleNanos(System.nanoTime() - startNanos);
    }

    public List<String> generateAllBookingSummaries() {
        List<String> summaries = new ArrayList<>(scheduledAppointments.size());
        for (BookableService service : scheduledAppointments.values()) {
            summaries.add(service.formatBookingSummary(settings));
        }
        return summaries;
    }

    public BigDecimal calculateTotalScheduledRevenue() {
        BigDecimal total = BigDecimal.ZERO;
        for (BookableService service : scheduledAppointments.values()) {
            total = total.add(service.calculateTotalFee(settings));
        }
        return total;
    }

    public int getDailySlotUsage(LocalDate date) {
        return dailySlotCounts.getOrDefault(date, 0);
    }

    public ClinicSettings getSettings() {
        return settings;
    }

    public ExecutionMetrics getMetrics() {
        return metrics;
    }

    public List<HospitalAppointment> getScheduledAppointments() {
        return Collections.unmodifiableList(new ArrayList<>(scheduledAppointments.values()));
    }

    public List<BookingErrorRecord> getRejectedErrorHistory() {
        return Collections.unmodifiableList(new ArrayList<>(rejectedErrorHistory));
    }
}
