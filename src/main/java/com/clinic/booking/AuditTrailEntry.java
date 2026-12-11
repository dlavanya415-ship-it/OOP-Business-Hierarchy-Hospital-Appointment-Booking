package com.clinic.booking;

import java.time.Instant;
import java.util.Objects;

/**
 * Immutable audit trail record capturing lifecycle events for an appointment.
 */
public record AuditTrailEntry(
        Instant timestamp,
        String action,
        String actor,
        String details
) {
    public AuditTrailEntry {
        Objects.requireNonNull(timestamp, "Audit timestamp must not be null");
        if (action == null || action.isBlank()) {
            throw new IllegalArgumentException("Audit action must not be blank");
        }
        if (actor == null || actor.isBlank()) {
            throw new IllegalArgumentException("Audit actor must not be blank");
        }
        details = details == null ? "" : details.trim();
    }
}
