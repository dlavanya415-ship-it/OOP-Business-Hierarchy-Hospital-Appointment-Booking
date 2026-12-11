package com.clinic.booking;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDateTime;

/**
 * Concrete consultation appointment with clinician assignment, complexity tier,
 * and follow-up pricing/duration polymorphism.
 */
public class ConsultationAppointment extends HospitalAppointment {

    public static final int MIN_COMPLEXITY_LEVEL = 1;
    public static final int MAX_COMPLEXITY_LEVEL = 5;

    private final String clinicianName;
    private final boolean followUpVisit;
    private final int complexityLevel;

    public ConsultationAppointment(
            String appointmentId,
            String patientId,
            String patientName,
            String department,
            LocalDateTime scheduledAt,
            int baseDurationMinutes,
            String clinicianName,
            boolean followUpVisit,
            int complexityLevel,
            ClinicSettings settings
    ) throws BookingException {
        super(appointmentId, patientId, patientName, department, scheduledAt, baseDurationMinutes, settings);
        this.clinicianName = validateClinicianName(clinicianName);
        this.followUpVisit = followUpVisit;
        this.complexityLevel = validateComplexity(complexityLevel);
        recordAuditEvent(
                "CLINICAL_ASSIGNMENT",
                "SCHEDULER",
                "Assigned clinician " + this.clinicianName + " (complexity=" + this.complexityLevel
                        + ", followUp=" + this.followUpVisit + ")"
        );
    }

    @Override
    public String getAppointmentType() {
        return "CONSULTATION";
    }

    @Override
    protected BigDecimal calculateBaseRate(ClinicSettings settings) {
        BigDecimal base = settings.getConsultationBaseFee();
        if (followUpVisit) {
            BigDecimal multiplier = BigDecimal.ONE.subtract(settings.getFollowUpDiscountRate());
            return base.multiply(multiplier);
        }
        return base;
    }

    @Override
    protected BigDecimal calculateServiceSurcharge(ClinicSettings settings) {
        int extraComplexitySteps = Math.max(0, complexityLevel - 1);
        return settings.getConsultationComplexityStepFee()
                .multiply(BigDecimal.valueOf(extraComplexitySteps));
    }

    @Override
    protected int calculateAdditionalMinutes(ClinicSettings settings) {
        int complexityBuffer = (complexityLevel - 1) * 10;
        return followUpVisit ? Math.max(0, complexityBuffer - 5) : complexityBuffer;
    }

    @Override
    public BigDecimal calculateTotalFee(ClinicSettings settings) {
        return super.calculateTotalFee(settings).setScale(2, RoundingMode.HALF_UP);
    }

    @Override
    public String formatBookingSummary(ClinicSettings settings) {
        return super.formatBookingSummary(settings)
                + String.format(" | Clinician: %s | Complexity: L%d | FollowUp: %s",
                clinicianName, complexityLevel, followUpVisit ? "Yes" : "No");
    }

    public String getClinicianName() {
        return clinicianName;
    }

    public boolean isFollowUpVisit() {
        return followUpVisit;
    }

    public int getComplexityLevel() {
        return complexityLevel;
    }

    private static String validateClinicianName(String rawClinician) throws BookingException {
        String trimmed = requireNonBlank(rawClinician, "clinicianName");
        if (trimmed.length() < 3 || trimmed.length() > 80) {
            throw new BookingException(
                    BookingErrorCode.OUT_OF_RANGE_VALUE,
                    "clinicianName",
                    "Clinician name length must be between 3 and 80 characters",
                    rawClinician
            );
        }
        return trimmed;
    }

    private static int validateComplexity(int level) throws BookingException {
        if (level < MIN_COMPLEXITY_LEVEL || level > MAX_COMPLEXITY_LEVEL) {
            throw new BookingException(
                    BookingErrorCode.OUT_OF_RANGE_VALUE,
                    "complexityLevel",
                    "Complexity level must be between " + MIN_COMPLEXITY_LEVEL + " and " + MAX_COMPLEXITY_LEVEL,
                    level
            );
        }
        return level;
    }
}
