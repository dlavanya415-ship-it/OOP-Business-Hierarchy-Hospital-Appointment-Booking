package com.clinic.booking;

import java.math.BigDecimal;

/**
 * Primary service contract for any schedulable clinical offering.
 */
public interface BookableService {

    /**
     * Returns the unique service classification code (e.g., CONSULT-CARDIOLOGY).
     */
    String getServiceCode();

    /**
     * Returns the normalized clinical department responsible for delivering this service.
     */
    String getDepartment();

    /**
     * Computes the total patient fee using externalized {@link ClinicSettings}.
     */
    BigDecimal calculateTotalFee(ClinicSettings settings);

    /**
     * Computes total estimated room/clinician time in minutes.
     */
    int calculateEstimatedDurationMinutes(ClinicSettings settings);

    /**
     * Produces a human-readable summary suitable for scheduling ledgers and receipts.
     */
    String formatBookingSummary(ClinicSettings settings);
}
