package com.clinic.booking;

import java.time.LocalDateTime;
import java.util.Properties;

/**
 * CLI benchmark runner that exercises configuration loading, polymorphic booking
 * scheduling, and invalid-input rejection paths using {@link System#nanoTime()}.
 */
public final class BookingBenchmarkRunner {

    private BookingBenchmarkRunner() {
    }

    public static void main(String[] args) {
        // Warmup JIT
        BookingWorkflowEngine warmupEngine = new BookingWorkflowEngine();
        LocalDateTime baseTime = LocalDateTime.now().plusDays(3).withHour(10).withMinute(0);
        for (int i = 0; i < 200; i++) {
            try {
                Properties highCap = new Properties();
                highCap.setProperty("clinic.max.daily.capacity", "500");
                warmupEngine.reloadFromProperties(highCap);
                warmupEngine.scheduleConsultation(
                        "APT-W" + String.format("%04d", i),
                        "PAT-10001",
                        "Warmup Patient",
                        "CARDIOLOGY",
                        baseTime.plusDays(i / 50),
                        30,
                        "Dr. Elena Rostova",
                        i % 2 == 0,
                        (i % 5) + 1
                );
            } catch (BookingException ignored) {
                // Warmup cycle
            }
        }

        // Measured benchmark run
        Properties benchProps = new Properties();
        benchProps.setProperty("clinic.max.daily.capacity", "500");
        BookingWorkflowEngine engine = new BookingWorkflowEngine(benchProps);

        for (int i = 0; i < 100; i++) {
            engine.reloadFromClasspath(ClinicSettings.DEFAULT_RESOURCE_NAME);
        }

        Properties unlimitedBenchProps = new Properties();
        unlimitedBenchProps.setProperty("clinic.max.daily.capacity", "500");
        engine.reloadFromProperties(unlimitedBenchProps);

        for (int i = 0; i < 500; i++) {
            try {
                if (i % 2 == 0) {
                    engine.scheduleConsultation(
                            "APT-C" + String.format("%04d", i),
                            "PAT-" + (1000 + i),
                            "Patient Alpha",
                            "CARDIOLOGY",
                            baseTime.plusDays(i / 100),
                            30,
                            "Dr. Marcus Vance",
                            i % 4 == 0,
                            (i % 5) + 1
                    );
                } else {
                    engine.scheduleDiagnostic(
                            "APT-D" + String.format("%04d", i),
                            "PAT-" + (2000 + i),
                            "Patient Beta",
                            "RADIOLOGY",
                            baseTime.plusDays(i / 100),
                            45,
                            i % 3 == 0 ? "MRI" : "CT",
                            true,
                            i % 5 == 0
                    );
                }
            } catch (BookingException ex) {
                System.err.println("Unexpected benchmark booking failure: " + ex.getErrorRecord().toLogLine());
            }
        }

        for (int i = 0; i < 500; i++) {
            try {
                engine.scheduleConsultation(
                        "BAD-ID",
                        "PAT-1001",
                        "   ",
                        "ASTROLOGY",
                        baseTime.minusDays(5),
                        -10,
                        "",
                        false,
                        99
                );
            } catch (BookingException ignored) {
                // Expected structured rejection measured in ExecutionMetrics
            }
        }

        System.out.println("=== Hospital Appointment Booking Benchmark ===");
        System.out.println("Clinic: " + engine.getSettings().getClinicName());
        System.out.println("Scheduled Appointments: " + engine.getScheduledAppointments().size());
        System.out.println("Total Scheduled Revenue: $" + engine.calculateTotalScheduledRevenue());
        System.out.println("Rejected Requests Logged: " + engine.getRejectedErrorHistory().size());
        System.out.println(engine.getMetrics().formatReport());
    }
}
