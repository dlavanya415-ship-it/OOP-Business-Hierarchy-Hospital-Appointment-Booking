package com.clinic.booking;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

/**
 * High-resolution timing instrumentation backed by {@link System#nanoTime()}.
 * Tracks configuration loading, polymorphic booking scheduling, and invalid-input rejection durations.
 */
public final class ExecutionMetrics {

    public static final class MetricSeries {
        private final List<Long> samplesNanos = new ArrayList<>();
        private long totalNanos = 0L;
        private long minNanos = Long.MAX_VALUE;
        private long maxNanos = 0L;

        public synchronized void record(long durationNanos) {
            long safeDuration = Math.max(0L, durationNanos);
            samplesNanos.add(safeDuration);
            totalNanos += safeDuration;
            if (safeDuration < minNanos) {
                minNanos = safeDuration;
            }
            if (safeDuration > maxNanos) {
                maxNanos = safeDuration;
            }
        }

        public synchronized int getCount() {
            return samplesNanos.size();
        }

        public synchronized long getTotalNanos() {
            return totalNanos;
        }

        public synchronized long getMinNanos() {
            return samplesNanos.isEmpty() ? 0L : minNanos;
        }

        public synchronized long getMaxNanos() {
            return maxNanos;
        }

        public synchronized double getAverageNanos() {
            return samplesNanos.isEmpty() ? 0.0 : (double) totalNanos / samplesNanos.size();
        }

        public synchronized double getAverageMicros() {
            return getAverageNanos() / 1_000.0;
        }

        public synchronized double getAverageMillis() {
            return getAverageNanos() / 1_000_000.0;
        }

        public synchronized long getLastNanos() {
            return samplesNanos.isEmpty() ? 0L : samplesNanos.get(samplesNanos.size() - 1);
        }

        public synchronized List<Long> getSamplesNanos() {
            return Collections.unmodifiableList(new ArrayList<>(samplesNanos));
        }
    }

    private final MetricSeries configLoadMetrics = new MetricSeries();
    private final MetricSeries bookingScheduleMetrics = new MetricSeries();
    private final MetricSeries invalidRejectionMetrics = new MetricSeries();

    public void recordConfigLoadNanos(long durationNanos) {
        configLoadMetrics.record(durationNanos);
    }

    public void recordBookingScheduleNanos(long durationNanos) {
        bookingScheduleMetrics.record(durationNanos);
    }

    public void recordRejectionNanos(long durationNanos) {
        invalidRejectionMetrics.record(durationNanos);
    }

    public MetricSeries getConfigLoadMetrics() {
        return configLoadMetrics;
    }

    public MetricSeries getBookingScheduleMetrics() {
        return bookingScheduleMetrics;
    }

    public MetricSeries getInvalidRejectionMetrics() {
        return invalidRejectionMetrics;
    }

    public String formatReport() {
        return String.join(System.lineSeparator(),
                "ExecutionMetrics (System.nanoTime())",
                formatSeries("Configuration Load", configLoadMetrics),
                formatSeries("Polymorphic Scheduling", bookingScheduleMetrics),
                formatSeries("Invalid-Input Rejection", invalidRejectionMetrics)
        );
    }

    private static String formatSeries(String label, MetricSeries series) {
        return String.format(
                "  %-24s | count=%4d | avg=%9.2f us (%.4f ms) | min=%7d ns | max=%8d ns",
                label,
                series.getCount(),
                series.getAverageMicros(),
                series.getAverageMillis(),
                series.getMinNanos(),
                series.getMaxNanos()
        );
    }
}
