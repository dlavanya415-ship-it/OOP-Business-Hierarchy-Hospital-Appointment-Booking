package com.clinic.booking;

import java.io.IOException;
import java.io.InputStream;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Properties;
import java.util.Set;

/**
 * Externalized clinic configuration loaded from {@code clinic.properties}
 * with safe defaults and explicit numeric/domain bounds checking.
 */
public final class ClinicSettings {

    public static final String DEFAULT_RESOURCE_NAME = "clinic.properties";

    private static final String DEFAULT_CLINIC_NAME = "Regional General Hospital";
    private static final Set<String> DEFAULT_DEPARTMENTS = Set.of(
            "CARDIOLOGY", "RADIOLOGY", "NEUROLOGY", "ORTHOPEDICS", "GENERAL_MEDICINE", "PEDIATRICS"
    );

    private static final BigDecimal MIN_FEE = BigDecimal.ZERO;
    private static final BigDecimal MAX_FEE = new BigDecimal("50000.00");
    private static final BigDecimal MIN_DISCOUNT = BigDecimal.ZERO;
    private static final BigDecimal MAX_DISCOUNT = new BigDecimal("0.80");

    private final String clinicName;
    private final Set<String> allowedDepartments;
    private final BigDecimal consultationBaseFee;
    private final BigDecimal consultationComplexityStepFee;
    private final BigDecimal followUpDiscountRate;
    private final BigDecimal diagnosticBaseFee;
    private final BigDecimal diagnosticContrastFee;
    private final BigDecimal diagnosticMriSurcharge;
    private final BigDecimal diagnosticCtSurcharge;
    private final int minDurationMinutes;
    private final int maxDurationMinutes;
    private final int diagnosticFastingBufferMinutes;
    private final int diagnosticContrastObservationMinutes;
    private final int maxDailyCapacity;
    private final int maxAdvanceBookingDays;
    private final List<String> configurationAdjustments;

    private ClinicSettings(
            String clinicName,
            Set<String> allowedDepartments,
            BigDecimal consultationBaseFee,
            BigDecimal consultationComplexityStepFee,
            BigDecimal followUpDiscountRate,
            BigDecimal diagnosticBaseFee,
            BigDecimal diagnosticContrastFee,
            BigDecimal diagnosticMriSurcharge,
            BigDecimal diagnosticCtSurcharge,
            int minDurationMinutes,
            int maxDurationMinutes,
            int diagnosticFastingBufferMinutes,
            int diagnosticContrastObservationMinutes,
            int maxDailyCapacity,
            int maxAdvanceBookingDays,
            List<String> configurationAdjustments
    ) {
        this.clinicName = clinicName;
        this.allowedDepartments = Collections.unmodifiableSet(new LinkedHashSet<>(allowedDepartments));
        this.consultationBaseFee = consultationBaseFee;
        this.consultationComplexityStepFee = consultationComplexityStepFee;
        this.followUpDiscountRate = followUpDiscountRate;
        this.diagnosticBaseFee = diagnosticBaseFee;
        this.diagnosticContrastFee = diagnosticContrastFee;
        this.diagnosticMriSurcharge = diagnosticMriSurcharge;
        this.diagnosticCtSurcharge = diagnosticCtSurcharge;
        this.minDurationMinutes = minDurationMinutes;
        this.maxDurationMinutes = maxDurationMinutes;
        this.diagnosticFastingBufferMinutes = diagnosticFastingBufferMinutes;
        this.diagnosticContrastObservationMinutes = diagnosticContrastObservationMinutes;
        this.maxDailyCapacity = maxDailyCapacity;
        this.maxAdvanceBookingDays = maxAdvanceBookingDays;
        this.configurationAdjustments = Collections.unmodifiableList(new ArrayList<>(configurationAdjustments));
    }

    public static ClinicSettings loadFromClasspath() {
        return loadFromClasspath(DEFAULT_RESOURCE_NAME);
    }

    public static ClinicSettings loadFromClasspath(String resourceName) {
        Properties props = new Properties();
        List<String> adjustments = new ArrayList<>();
        if (resourceName == null || resourceName.isBlank()) {
            adjustments.add("Blank resource name supplied; using built-in safe defaults.");
            return fromProperties(props, adjustments);
        }
        try (InputStream stream = ClinicSettings.class.getClassLoader().getResourceAsStream(resourceName)) {
            if (stream != null) {
                props.load(stream);
            } else {
                adjustments.add("Resource '" + resourceName + "' not found; using built-in safe defaults.");
            }
        } catch (IOException ex) {
            adjustments.add("Failed reading resource '" + resourceName + "' (" + ex.getMessage() + "); using defaults.");
        }
        return fromProperties(props, adjustments);
    }

    public static ClinicSettings loadFromPath(Path path) throws BookingException {
        if (path == null) {
            throw new BookingException(
                    BookingErrorCode.NULL_OR_BLANK_INPUT,
                    "settingsPath",
                    "Configuration file path must not be null",
                    null
            );
        }
        if (!Files.exists(path)) {
            throw new BookingException(
                    BookingErrorCode.CONFIGURATION_ERROR,
                    "settingsPath",
                    "Configuration file does not exist",
                    path.toString()
            );
        }
        Properties props = new Properties();
        try (InputStream stream = Files.newInputStream(path)) {
            props.load(stream);
        } catch (IOException ex) {
            throw new BookingException(
                    BookingErrorRecord.of(
                            BookingErrorCode.CONFIGURATION_ERROR,
                            "settingsPath",
                            "Failed to read configuration properties: " + ex.getMessage(),
                            path.toString()
                    ),
                    ex
            );
        }
        return fromProperties(props, new ArrayList<>());
    }

    public static ClinicSettings fromProperties(Properties props) {
        return fromProperties(props, new ArrayList<>());
    }

    private static ClinicSettings fromProperties(Properties props, List<String> initialAdjustments) {
        Properties safeProps = props == null ? new Properties() : props;
        List<String> adjustments = new ArrayList<>(initialAdjustments);

        String clinicName = parseNonBlankString(
                safeProps.getProperty("clinic.name"),
                "clinic.name",
                DEFAULT_CLINIC_NAME,
                adjustments
        );
        Set<String> departments = parseDepartments(
                safeProps.getProperty("clinic.allowed.departments"),
                adjustments
        );

        BigDecimal consultBase = parseBoundedDecimal(
                safeProps.getProperty("clinic.consultation.base.fee"),
                "clinic.consultation.base.fee",
                new BigDecimal("120.00"),
                MIN_FEE,
                MAX_FEE,
                adjustments
        );
        BigDecimal complexityStep = parseBoundedDecimal(
                safeProps.getProperty("clinic.consultation.complexity.step.fee"),
                "clinic.consultation.complexity.step.fee",
                new BigDecimal("35.00"),
                MIN_FEE,
                MAX_FEE,
                adjustments
        );
        BigDecimal discountRate = parseBoundedDecimal(
                safeProps.getProperty("clinic.consultation.followup.discount.rate"),
                "clinic.consultation.followup.discount.rate",
                new BigDecimal("0.20"),
                MIN_DISCOUNT,
                MAX_DISCOUNT,
                adjustments
        );

        BigDecimal diagBase = parseBoundedDecimal(
                safeProps.getProperty("clinic.diagnostic.base.fee"),
                "clinic.diagnostic.base.fee",
                new BigDecimal("185.00"),
                MIN_FEE,
                MAX_FEE,
                adjustments
        );
        BigDecimal contrastFee = parseBoundedDecimal(
                safeProps.getProperty("clinic.diagnostic.contrast.fee"),
                "clinic.diagnostic.contrast.fee",
                new BigDecimal("65.00"),
                MIN_FEE,
                MAX_FEE,
                adjustments
        );
        BigDecimal mriSurcharge = parseBoundedDecimal(
                safeProps.getProperty("clinic.diagnostic.mri.surcharge"),
                "clinic.diagnostic.mri.surcharge",
                new BigDecimal("140.00"),
                MIN_FEE,
                MAX_FEE,
                adjustments
        );
        BigDecimal ctSurcharge = parseBoundedDecimal(
                safeProps.getProperty("clinic.diagnostic.ct.surcharge"),
                "clinic.diagnostic.ct.surcharge",
                new BigDecimal("110.00"),
                MIN_FEE,
                MAX_FEE,
                adjustments
        );

        int minDuration = parseBoundedInt(
                safeProps.getProperty("clinic.min.duration.minutes"),
                "clinic.min.duration.minutes",
                10,
                5,
                120,
                adjustments
        );
        int maxDuration = parseBoundedInt(
                safeProps.getProperty("clinic.max.duration.minutes"),
                "clinic.max.duration.minutes",
                240,
                30,
                480,
                adjustments
        );
        if (minDuration > maxDuration) {
            adjustments.add("clinic.min.duration.minutes (" + minDuration
                    + ") exceeded clinic.max.duration.minutes (" + maxDuration + "); clamped to 10..240.");
            minDuration = 10;
            maxDuration = 240;
        }

        int fastingBuffer = parseBoundedInt(
                safeProps.getProperty("clinic.diagnostic.fasting.buffer.minutes"),
                "clinic.diagnostic.fasting.buffer.minutes",
                15,
                0,
                60,
                adjustments
        );
        int contrastObs = parseBoundedInt(
                safeProps.getProperty("clinic.diagnostic.contrast.observation.minutes"),
                "clinic.diagnostic.contrast.observation.minutes",
                20,
                0,
                90,
                adjustments
        );
        int maxDailyCapacity = parseBoundedInt(
                safeProps.getProperty("clinic.max.daily.capacity"),
                "clinic.max.daily.capacity",
                25,
                1,
                500,
                adjustments
        );
        int maxAdvanceDays = parseBoundedInt(
                safeProps.getProperty("clinic.max.advance.booking.days"),
                "clinic.max.advance.booking.days",
                180,
                1,
                365,
                adjustments
        );

        return new ClinicSettings(
                clinicName,
                departments,
                consultBase,
                complexityStep,
                discountRate,
                diagBase,
                contrastFee,
                mriSurcharge,
                ctSurcharge,
                minDuration,
                maxDuration,
                fastingBuffer,
                contrastObs,
                maxDailyCapacity,
                maxAdvanceDays,
                adjustments
        );
    }

    private static String parseNonBlankString(
            String raw,
            String key,
            String defaultVal,
            List<String> adjustments
    ) {
        if (raw == null || raw.isBlank()) {
            adjustments.add(key + " missing or blank; defaulted to '" + defaultVal + "'");
            return defaultVal;
        }
        return raw.trim();
    }

    private static Set<String> parseDepartments(String raw, List<String> adjustments) {
        if (raw == null || raw.isBlank()) {
            adjustments.add("clinic.allowed.departments missing or blank; defaulted to " + DEFAULT_DEPARTMENTS);
            return DEFAULT_DEPARTMENTS;
        }
        Set<String> parsed = new LinkedHashSet<>();
        Arrays.stream(raw.split(","))
                .map(String::trim)
                .filter(s -> !s.isEmpty())
                .map(s -> s.toUpperCase(Locale.ROOT))
                .forEach(parsed::add);
        if (parsed.isEmpty()) {
            adjustments.add("clinic.allowed.departments contained no valid entries; defaulted to " + DEFAULT_DEPARTMENTS);
            return DEFAULT_DEPARTMENTS;
        }
        return parsed;
    }

    private static BigDecimal parseBoundedDecimal(
            String raw,
            String key,
            BigDecimal defaultVal,
            BigDecimal min,
            BigDecimal max,
            List<String> adjustments
    ) {
        if (raw == null || raw.isBlank()) {
            adjustments.add(key + " missing; defaulted to " + defaultVal);
            return defaultVal;
        }
        try {
            BigDecimal parsed = new BigDecimal(raw.trim()).setScale(2, RoundingMode.HALF_UP);
            if (parsed.compareTo(min) < 0) {
                adjustments.add(key + " (" + parsed + ") below minimum " + min + "; clamped to " + min);
                return min;
            }
            if (parsed.compareTo(max) > 0) {
                adjustments.add(key + " (" + parsed + ") above maximum " + max + "; clamped to " + max);
                return max;
            }
            return parsed;
        } catch (NumberFormatException ex) {
            adjustments.add(key + " malformed ('" + raw + "'); defaulted to " + defaultVal);
            return defaultVal;
        }
    }

    private static int parseBoundedInt(
            String raw,
            String key,
            int defaultVal,
            int min,
            int max,
            List<String> adjustments
    ) {
        if (raw == null || raw.isBlank()) {
            adjustments.add(key + " missing; defaulted to " + defaultVal);
            return defaultVal;
        }
        try {
            int parsed = Integer.parseInt(raw.trim());
            if (parsed < min) {
                adjustments.add(key + " (" + parsed + ") below minimum " + min + "; clamped to " + min);
                return min;
            }
            if (parsed > max) {
                adjustments.add(key + " (" + parsed + ") above maximum " + max + "; clamped to " + max);
                return max;
            }
            return parsed;
        } catch (NumberFormatException ex) {
            adjustments.add(key + " malformed ('" + raw + "'); defaulted to " + defaultVal);
            return defaultVal;
        }
    }

    public boolean isDepartmentAllowed(String department) {
        return department != null && allowedDepartments.contains(department.trim().toUpperCase(Locale.ROOT));
    }

    public String getClinicName() {
        return clinicName;
    }

    public Set<String> getAllowedDepartments() {
        return allowedDepartments;
    }

    public BigDecimal getConsultationBaseFee() {
        return consultationBaseFee;
    }

    public BigDecimal getConsultationComplexityStepFee() {
        return consultationComplexityStepFee;
    }

    public BigDecimal getFollowUpDiscountRate() {
        return followUpDiscountRate;
    }

    public BigDecimal getDiagnosticBaseFee() {
        return diagnosticBaseFee;
    }

    public BigDecimal getDiagnosticContrastFee() {
        return diagnosticContrastFee;
    }

    public BigDecimal getDiagnosticMriSurcharge() {
        return diagnosticMriSurcharge;
    }

    public BigDecimal getDiagnosticCtSurcharge() {
        return diagnosticCtSurcharge;
    }

    public int getMinDurationMinutes() {
        return minDurationMinutes;
    }

    public int getMaxDurationMinutes() {
        return maxDurationMinutes;
    }

    public int getDiagnosticFastingBufferMinutes() {
        return diagnosticFastingBufferMinutes;
    }

    public int getDiagnosticContrastObservationMinutes() {
        return diagnosticContrastObservationMinutes;
    }

    public int getMaxDailyCapacity() {
        return maxDailyCapacity;
    }

    public int getMaxAdvanceBookingDays() {
        return maxAdvanceBookingDays;
    }

    public List<String> getConfigurationAdjustments() {
        return configurationAdjustments;
    }
}
