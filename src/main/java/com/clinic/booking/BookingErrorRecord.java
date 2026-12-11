package com.clinic.booking;

import java.time.Instant;
import java.util.Objects;

/**
 * Structured, immutable error payload attached to {@link BookingException}.
 */
public record BookingErrorRecord(
        Instant timestamp,
        BookingErrorCode errorCode,
        String field,
        String message,
        String rejectedValue
) {
    public BookingErrorRecord {
        Objects.requireNonNull(timestamp, "Error timestamp must not be null");
        Objects.requireNonNull(errorCode, "Error code must not be null");
        field = (field == null || field.isBlank()) ? "unknown" : field.trim();
        message = (message == null || message.isBlank()) ? "Validation failed" : message.trim();
        rejectedValue = rejectedValue == null ? "<null>" : rejectedValue;
    }

    public static BookingErrorRecord of(BookingErrorCode code, String field, String message, Object rejectedValue) {
        String formattedRejected = rejectedValue == null ? "<null>" : String.valueOf(rejectedValue);
        return new BookingErrorRecord(Instant.now(), code, field, message, formattedRejected);
    }

    public String toLogLine() {
        return String.format(
                "[%s] %s | field=%s | rejected=%s | %s",
                timestamp,
                errorCode,
                field,
                rejectedValue,
                message
        );
    }
}
