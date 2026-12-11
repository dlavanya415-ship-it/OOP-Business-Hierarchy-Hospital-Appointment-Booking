package com.clinic.booking;

import java.util.Objects;

/**
 * Checked domain exception carrying a structured {@link BookingErrorRecord}.
 */
public class BookingException extends Exception {

    private final BookingErrorRecord errorRecord;

    public BookingException(BookingErrorRecord errorRecord) {
        super(Objects.requireNonNull(errorRecord, "errorRecord must not be null").message());
        this.errorRecord = errorRecord;
    }

    public BookingException(BookingErrorCode code, String field, String message, Object rejectedValue) {
        this(BookingErrorRecord.of(code, field, message, rejectedValue));
    }

    public BookingException(BookingErrorRecord errorRecord, Throwable cause) {
        super(Objects.requireNonNull(errorRecord, "errorRecord must not be null").message(), cause);
        this.errorRecord = errorRecord;
    }

    public BookingErrorRecord getErrorRecord() {
        return errorRecord;
    }
}
