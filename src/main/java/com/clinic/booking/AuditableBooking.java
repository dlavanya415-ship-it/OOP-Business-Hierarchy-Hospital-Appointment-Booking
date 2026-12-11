package com.clinic.booking;

import java.time.Instant;
import java.util.List;

/**
 * Audit and lifecycle tracking contract implemented by schedulable clinical records.
 */
public interface AuditableBooking {

    String getAuditReferenceId();

    Instant getCreatedAt();

    List<AuditTrailEntry> getAuditTrail();

    void recordAuditEvent(String action, String actor, String details);
}
