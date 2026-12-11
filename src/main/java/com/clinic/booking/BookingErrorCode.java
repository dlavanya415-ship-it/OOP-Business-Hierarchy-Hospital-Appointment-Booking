package com.clinic.booking;

/**
 * Categorized domain error codes for deterministic clinical booking error handling.
 */
public enum BookingErrorCode {
    NULL_OR_BLANK_INPUT,
    INVALID_FORMAT,
    UNSUPPORTED_DEPARTMENT,
    OUT_OF_RANGE_VALUE,
    CAPACITY_EXCEEDED,
    DUPLICATE_APPOINTMENT,
    CONFIGURATION_ERROR
}
