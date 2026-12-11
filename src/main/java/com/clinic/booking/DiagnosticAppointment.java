package com.clinic.booking;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.Locale;
import java.util.Set;

/**
 * Concrete diagnostic imaging/lab appointment with modality pricing,
 * fasting preparation buffers, and contrast observation timing.
 */
public class DiagnosticAppointment extends HospitalAppointment {

    private static final Set<String> SUPPORTED_MODALITIES = Set.of(
            "MRI", "CT", "ULTRASOUND", "XRAY", "LAB_PANEL"
    );

    private final String modality;
    private final boolean fastingRequired;
    private final boolean contrastEnhanced;

    public DiagnosticAppointment(
            String appointmentId,
            String patientId,
            String patientName,
            String department,
            LocalDateTime scheduledAt,
            int baseDurationMinutes,
            String modality,
            boolean fastingRequired,
            boolean contrastEnhanced,
            ClinicSettings settings
    ) throws BookingException {
        super(appointmentId, patientId, patientName, department, scheduledAt, baseDurationMinutes, settings);
        this.modality = validateModality(modality);
        this.fastingRequired = fastingRequired;
        this.contrastEnhanced = contrastEnhanced;
        recordAuditEvent(
                "MODALITY_CONFIGURED",
                "SCHEDULER",
                "Configured modality " + this.modality
                        + " (fasting=" + this.fastingRequired
                        + ", contrast=" + this.contrastEnhanced + ")"
        );
    }

    @Override
    public String getAppointmentType() {
        return "DIAGNOSTIC";
    }

    @Override
    protected BigDecimal calculateBaseRate(ClinicSettings settings) {
        return settings.getDiagnosticBaseFee();
    }

    @Override
    protected BigDecimal calculateServiceSurcharge(ClinicSettings settings) {
        BigDecimal surcharge = BigDecimal.ZERO;
        if ("MRI".equals(modality)) {
            surcharge = surcharge.add(settings.getDiagnosticMriSurcharge());
        } else if ("CT".equals(modality)) {
            surcharge = surcharge.add(settings.getDiagnosticCtSurcharge());
        }
        if (contrastEnhanced) {
            surcharge = surcharge.add(settings.getDiagnosticContrastFee());
        }
        return surcharge;
    }

    @Override
    protected int calculateAdditionalMinutes(ClinicSettings settings) {
        int additional = 0;
        if (fastingRequired) {
            additional += settings.getDiagnosticFastingBufferMinutes();
        }
        if (contrastEnhanced) {
            additional += settings.getDiagnosticContrastObservationMinutes();
        }
        return additional;
    }

    @Override
    public String formatBookingSummary(ClinicSettings settings) {
        return super.formatBookingSummary(settings)
                + String.format(" | Modality: %s | Fasting: %s | Contrast: %s",
                modality, fastingRequired ? "Required" : "No", contrastEnhanced ? "Yes" : "No");
    }

    public String getModality() {
        return modality;
    }

    public boolean isFastingRequired() {
        return fastingRequired;
    }

    public boolean isContrastEnhanced() {
        return contrastEnhanced;
    }

    private static String validateModality(String rawModality) throws BookingException {
        String normalized = requireNonBlank(rawModality, "modality").toUpperCase(Locale.ROOT);
        if (!SUPPORTED_MODALITIES.contains(normalized)) {
            throw new BookingException(
                    BookingErrorCode.INVALID_FORMAT,
                    "modality",
                    "Unsupported diagnostic modality. Allowed: " + SUPPORTED_MODALITIES,
                    rawModality
            );
        }
        return normalized;
    }
}
