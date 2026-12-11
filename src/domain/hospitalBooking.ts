export type BookingErrorCode =
  | 'NULL_OR_BLANK_INPUT'
  | 'INVALID_FORMAT'
  | 'UNSUPPORTED_DEPARTMENT'
  | 'OUT_OF_RANGE_VALUE'
  | 'CAPACITY_EXCEEDED'
  | 'DUPLICATE_APPOINTMENT'
  | 'CONFIGURATION_ERROR';

export interface AuditTrailEntry {
  readonly timestamp: string;
  readonly action: string;
  readonly actor: string;
  readonly details: string;
}

export interface BookingErrorRecord {
  readonly timestamp: string;
  readonly errorCode: BookingErrorCode;
  readonly field: string;
  readonly message: string;
  readonly rejectedValue: string;
}

export class BookingException extends Error {
  public readonly errorRecord: BookingErrorRecord;

  constructor(
    code: BookingErrorCode,
    field: string,
    message: string,
    rejectedValue: unknown
  ) {
    super(message);
    this.name = 'BookingException';
    this.errorRecord = {
      timestamp: new Date().toISOString(),
      errorCode: code,
      field: field.trim() || 'unknown',
      message: message.trim() || 'Validation failed',
      rejectedValue:
        rejectedValue === null || rejectedValue === undefined
          ? '<null>'
          : String(rejectedValue),
    };
  }
}

export interface BookableService {
  getServiceCode(): string;
  getDepartment(): string;
  calculateTotalFee(settings: ClinicSettings): number;
  calculateEstimatedDurationMinutes(settings: ClinicSettings): number;
  formatBookingSummary(settings: ClinicSettings): string;
}

export interface AuditableBooking {
  getAuditReferenceId(): string;
  getCreatedAt(): string;
  getAuditTrail(): readonly AuditTrailEntry[];
  recordAuditEvent(action: string, actor: string, details: string): void;
}

export interface ClinicSettingsData {
  clinicName: string;
  allowedDepartments: readonly string[];
  consultationBaseFee: number;
  consultationComplexityStepFee: number;
  followUpDiscountRate: number;
  diagnosticBaseFee: number;
  diagnosticContrastFee: number;
  diagnosticMriSurcharge: number;
  diagnosticCtSurcharge: number;
  minDurationMinutes: number;
  maxDurationMinutes: number;
  diagnosticFastingBufferMinutes: number;
  diagnosticContrastObservationMinutes: number;
  maxDailyCapacity: number;
  maxAdvanceBookingDays: number;
  configurationAdjustments: readonly string[];
}

const DEFAULT_DEPARTMENTS = [
  'CARDIOLOGY',
  'RADIOLOGY',
  'NEUROLOGY',
  'ORTHOPEDICS',
  'GENERAL_MEDICINE',
  'PEDIATRICS',
];

export class ClinicSettings implements ClinicSettingsData {
  public readonly clinicName: string;
  public readonly allowedDepartments: readonly string[];
  public readonly consultationBaseFee: number;
  public readonly consultationComplexityStepFee: number;
  public readonly followUpDiscountRate: number;
  public readonly diagnosticBaseFee: number;
  public readonly diagnosticContrastFee: number;
  public readonly diagnosticMriSurcharge: number;
  public readonly diagnosticCtSurcharge: number;
  public readonly minDurationMinutes: number;
  public readonly maxDurationMinutes: number;
  public readonly diagnosticFastingBufferMinutes: number;
  public readonly diagnosticContrastObservationMinutes: number;
  public readonly maxDailyCapacity: number;
  public readonly maxAdvanceBookingDays: number;
  public readonly configurationAdjustments: readonly string[];

  private constructor(data: ClinicSettingsData) {
    this.clinicName = data.clinicName;
    this.allowedDepartments = Object.freeze([...data.allowedDepartments]);
    this.consultationBaseFee = data.consultationBaseFee;
    this.consultationComplexityStepFee = data.consultationComplexityStepFee;
    this.followUpDiscountRate = data.followUpDiscountRate;
    this.diagnosticBaseFee = data.diagnosticBaseFee;
    this.diagnosticContrastFee = data.diagnosticContrastFee;
    this.diagnosticMriSurcharge = data.diagnosticMriSurcharge;
    this.diagnosticCtSurcharge = data.diagnosticCtSurcharge;
    this.minDurationMinutes = data.minDurationMinutes;
    this.maxDurationMinutes = data.maxDurationMinutes;
    this.diagnosticFastingBufferMinutes = data.diagnosticFastingBufferMinutes;
    this.diagnosticContrastObservationMinutes =
      data.diagnosticContrastObservationMinutes;
    this.maxDailyCapacity = data.maxDailyCapacity;
    this.maxAdvanceBookingDays = data.maxAdvanceBookingDays;
    this.configurationAdjustments = Object.freeze([
      ...data.configurationAdjustments,
    ]);
  }

  public isDepartmentAllowed(department: string | null | undefined): boolean {
    if (!department) return false;
    return this.allowedDepartments.includes(department.trim().toUpperCase());
  }

  public static fromPropertiesText(rawText: string): ClinicSettings {
    const map: Record<string, string> = {};
    for (const rawLine of rawText.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#') || line.startsWith('!')) continue;
      const eqIndex = line.indexOf('=');
      if (eqIndex <= 0) continue;
      const key = line.slice(0, eqIndex).trim();
      const value = line.slice(eqIndex + 1).trim();
      map[key] = value;
    }
    return ClinicSettings.fromRecord(map);
  }

  public static fromRecord(props: Record<string, string>): ClinicSettings {
    const adjustments: string[] = [];

    const parseNonBlank = (
      raw: string | undefined,
      key: string,
      fallback: string
    ): string => {
      if (!raw || !raw.trim()) {
        adjustments.push(`${key} missing or blank; defaulted to '${fallback}'`);
        return fallback;
      }
      return raw.trim();
    };

    const parseBoundedFloat = (
      raw: string | undefined,
      key: string,
      fallback: number,
      min: number,
      max: number
    ): number => {
      if (raw === undefined || !raw.trim()) {
        adjustments.push(`${key} missing; defaulted to ${fallback.toFixed(2)}`);
        return fallback;
      }
      const parsed = Number(raw.trim());
      if (!Number.isFinite(parsed)) {
        adjustments.push(
          `${key} malformed ('${raw}'); defaulted to ${fallback.toFixed(2)}`
        );
        return fallback;
      }
      const rounded = Math.round(parsed * 100) / 100;
      if (rounded < min) {
        adjustments.push(
          `${key} (${rounded}) below minimum ${min}; clamped to ${min.toFixed(2)}`
        );
        return min;
      }
      if (rounded > max) {
        adjustments.push(
          `${key} (${rounded}) above maximum ${max}; clamped to ${max.toFixed(2)}`
        );
        return max;
      }
      return rounded;
    };

    const parseBoundedInt = (
      raw: string | undefined,
      key: string,
      fallback: number,
      min: number,
      max: number
    ): number => {
      if (raw === undefined || !raw.trim()) {
        adjustments.push(`${key} missing; defaulted to ${fallback}`);
        return fallback;
      }
      if (!/^-?\d+$/.test(raw.trim())) {
        adjustments.push(`${key} malformed ('${raw}'); defaulted to ${fallback}`);
        return fallback;
      }
      const parsed = Number.parseInt(raw.trim(), 10);
      if (parsed < min) {
        adjustments.push(
          `${key} (${parsed}) below minimum ${min}; clamped to ${min}`
        );
        return min;
      }
      if (parsed > max) {
        adjustments.push(
          `${key} (${parsed}) above maximum ${max}; clamped to ${max}`
        );
        return max;
      }
      return parsed;
    };

    const clinicName = parseNonBlank(
      props['clinic.name'],
      'clinic.name',
      'Regional General Hospital'
    );

    const rawDepartments = props['clinic.allowed.departments'];
    let allowedDepartments: string[] = [];
    if (rawDepartments && rawDepartments.trim()) {
      const seen = new Set<string>();
      for (const token of rawDepartments.split(',')) {
        const norm = token.trim().toUpperCase();
        if (norm && !seen.has(norm)) {
          seen.add(norm);
          allowedDepartments.push(norm);
        }
      }
    }
    if (allowedDepartments.length === 0) {
      adjustments.push(
        `clinic.allowed.departments missing or empty; defaulted to ${DEFAULT_DEPARTMENTS.join(', ')}`
      );
      allowedDepartments = [...DEFAULT_DEPARTMENTS];
    }

    let minDurationMinutes = parseBoundedInt(
      props['clinic.min.duration.minutes'],
      'clinic.min.duration.minutes',
      10,
      5,
      120
    );
    let maxDurationMinutes = parseBoundedInt(
      props['clinic.max.duration.minutes'],
      'clinic.max.duration.minutes',
      240,
      30,
      480
    );
    if (minDurationMinutes > maxDurationMinutes) {
      adjustments.push(
        `clinic.min.duration.minutes (${minDurationMinutes}) exceeded clinic.max.duration.minutes (${maxDurationMinutes}); clamped to 10..240.`
      );
      minDurationMinutes = 10;
      maxDurationMinutes = 240;
    }

    return new ClinicSettings({
      clinicName,
      allowedDepartments,
      consultationBaseFee: parseBoundedFloat(
        props['clinic.consultation.base.fee'],
        'clinic.consultation.base.fee',
        120,
        0,
        50000
      ),
      consultationComplexityStepFee: parseBoundedFloat(
        props['clinic.consultation.complexity.step.fee'],
        'clinic.consultation.complexity.step.fee',
        35,
        0,
        50000
      ),
      followUpDiscountRate: parseBoundedFloat(
        props['clinic.consultation.followup.discount.rate'],
        'clinic.consultation.followup.discount.rate',
        0.2,
        0,
        0.8
      ),
      diagnosticBaseFee: parseBoundedFloat(
        props['clinic.diagnostic.base.fee'],
        'clinic.diagnostic.base.fee',
        185,
        0,
        50000
      ),
      diagnosticContrastFee: parseBoundedFloat(
        props['clinic.diagnostic.contrast.fee'],
        'clinic.diagnostic.contrast.fee',
        65,
        0,
        50000
      ),
      diagnosticMriSurcharge: parseBoundedFloat(
        props['clinic.diagnostic.mri.surcharge'],
        'clinic.diagnostic.mri.surcharge',
        140,
        0,
        50000
      ),
      diagnosticCtSurcharge: parseBoundedFloat(
        props['clinic.diagnostic.ct.surcharge'],
        'clinic.diagnostic.ct.surcharge',
        110,
        0,
        50000
      ),
      minDurationMinutes,
      maxDurationMinutes,
      diagnosticFastingBufferMinutes: parseBoundedInt(
        props['clinic.diagnostic.fasting.buffer.minutes'],
        'clinic.diagnostic.fasting.buffer.minutes',
        15,
        0,
        60
      ),
      diagnosticContrastObservationMinutes: parseBoundedInt(
        props['clinic.diagnostic.contrast.observation.minutes'],
        'clinic.diagnostic.contrast.observation.minutes',
        20,
        0,
        90
      ),
      maxDailyCapacity: parseBoundedInt(
        props['clinic.max.daily.capacity'],
        'clinic.max.daily.capacity',
        25,
        1,
        500
      ),
      maxAdvanceBookingDays: parseBoundedInt(
        props['clinic.max.advance.booking.days'],
        'clinic.max.advance.booking.days',
        180,
        1,
        365
      ),
      configurationAdjustments: adjustments,
    });
  }
}

const APPOINTMENT_ID_PATTERN = /^APT-[A-Z0-9]{4,12}$/;
const PATIENT_ID_PATTERN = /^PAT-[0-9]{4,10}$/;
const PATIENT_NAME_PATTERN = /^[\p{L} .'-]+$/u;
const SUPPORTED_MODALITIES = ['MRI', 'CT', 'ULTRASOUND', 'XRAY', 'LAB_PANEL'] as const;

export abstract class HospitalAppointment
  implements BookableService, AuditableBooking
{
  private readonly appointmentId: string;
  private readonly patientId: string;
  private readonly patientName: string;
  private readonly department: string;
  private readonly scheduledAt: Date;
  private readonly baseDurationMinutes: number;
  private readonly createdAt: string;
  private readonly auditTrail: AuditTrailEntry[] = [];

  protected constructor(
    appointmentId: string,
    patientId: string,
    patientName: string,
    department: string,
    scheduledAtInput: string | Date | null,
    baseDurationMinutes: number,
    settings: ClinicSettings
  ) {
    this.appointmentId = HospitalAppointment.validatePattern(
      appointmentId,
      APPOINTMENT_ID_PATTERN,
      'appointmentId',
      'Appointment ID must match APT-XXXX (4 to 12 alphanumeric characters)'
    );
    this.patientId = HospitalAppointment.validatePattern(
      patientId,
      PATIENT_ID_PATTERN,
      'patientId',
      'Patient ID must match PAT-XXXX (4 to 10 digits)'
    );
    this.patientName = HospitalAppointment.validatePatientName(patientName);
    this.department = HospitalAppointment.validateDepartment(
      department,
      settings
    );
    this.scheduledAt = HospitalAppointment.validateScheduledAt(
      scheduledAtInput,
      settings
    );
    this.baseDurationMinutes = HospitalAppointment.validateDuration(
      baseDurationMinutes,
      settings
    );
    this.createdAt = new Date().toISOString();
    this.auditTrail.push({
      timestamp: this.createdAt,
      action: 'CREATED',
      actor: 'SYSTEM',
      details: `Initialized ${this.getAppointmentType()} for department ${this.department}`,
    });
  }

  public abstract getAppointmentType(): 'CONSULTATION' | 'DIAGNOSTIC';
  protected abstract calculateBaseRate(settings: ClinicSettings): number;
  protected abstract calculateServiceSurcharge(settings: ClinicSettings): number;
  protected abstract calculateAdditionalMinutes(settings: ClinicSettings): number;

  public getServiceCode(): string {
    return `${this.getAppointmentType()}-${this.department}`;
  }

  public calculateTotalFee(settings: ClinicSettings): number {
    const total =
      this.calculateBaseRate(settings) + this.calculateServiceSurcharge(settings);
    return Math.round(Math.max(0, total) * 100) / 100;
  }

  public calculateEstimatedDurationMinutes(settings: ClinicSettings): number {
    const computed =
      this.baseDurationMinutes + this.calculateAdditionalMinutes(settings);
    return Math.min(computed, settings.maxDurationMinutes + 60);
  }

  public formatBookingSummary(settings: ClinicSettings): string {
    const isoMinute = this.scheduledAt.toISOString().slice(0, 16).replace('T', ' ');
    return `${this.appointmentId} [${this.getAppointmentType()}] | Patient: ${this.patientName} (${this.patientId}) | Dept: ${this.department} | Time: ${isoMinute} | Est: ${this.calculateEstimatedDurationMinutes(settings)} min | Fee: $${this.calculateTotalFee(settings).toFixed(2)}`;
  }

  public getAuditReferenceId(): string {
    return this.appointmentId;
  }

  public getCreatedAt(): string {
    return this.createdAt;
  }

  public getAuditTrail(): readonly AuditTrailEntry[] {
    return Object.freeze([...this.auditTrail]);
  }

  public recordAuditEvent(action: string, actor: string, details: string): void {
    this.auditTrail.push({
      timestamp: new Date().toISOString(),
      action,
      actor,
      details,
    });
  }

  public getAppointmentId(): string {
    return this.appointmentId;
  }

  public getPatientId(): string {
    return this.patientId;
  }

  public getPatientName(): string {
    return this.patientName;
  }

  public getDepartment(): string {
    return this.department;
  }

  public getScheduledAt(): Date {
    return new Date(this.scheduledAt.getTime());
  }

  public getScheduledDateKey(): string {
    return this.scheduledAt.toISOString().slice(0, 10);
  }

  public getBaseDurationMinutes(): number {
    return this.baseDurationMinutes;
  }

  protected static requireNonBlank(
    value: string | null | undefined,
    fieldName: string
  ): string {
    if (value === null || value === undefined || !value.trim()) {
      throw new BookingException(
        'NULL_OR_BLANK_INPUT',
        fieldName,
        `${fieldName} must not be null or blank`,
        value
      );
    }
    return value.trim();
  }

  private static validatePattern(
    rawValue: string | null | undefined,
    pattern: RegExp,
    fieldName: string,
    message: string
  ): string {
    const normalized = HospitalAppointment.requireNonBlank(
      rawValue,
      fieldName
    ).toUpperCase();
    if (!pattern.test(normalized)) {
      throw new BookingException('INVALID_FORMAT', fieldName, message, rawValue);
    }
    return normalized;
  }

  private static validatePatientName(rawName: string | null | undefined): string {
    const trimmed = HospitalAppointment.requireNonBlank(rawName, 'patientName');
    if (trimmed.length < 2 || trimmed.length > 80) {
      throw new BookingException(
        'OUT_OF_RANGE_VALUE',
        'patientName',
        'Patient name length must be between 2 and 80 characters',
        rawName
      );
    }
    if (!PATIENT_NAME_PATTERN.test(trimmed)) {
      throw new BookingException(
        'INVALID_FORMAT',
        'patientName',
        'Patient name contains unsupported characters',
        rawName
      );
    }
    return trimmed;
  }

  private static validateDepartment(
    rawDepartment: string | null | undefined,
    settings: ClinicSettings
  ): string {
    const normalized = HospitalAppointment.requireNonBlank(
      rawDepartment,
      'department'
    ).toUpperCase();
    if (!settings.isDepartmentAllowed(normalized)) {
      throw new BookingException(
        'UNSUPPORTED_DEPARTMENT',
        'department',
        `Department is not supported by clinic configuration: ${settings.allowedDepartments.join(', ')}`,
        rawDepartment
      );
    }
    return normalized;
  }

  private static validateScheduledAt(
    input: string | Date | null | undefined,
    settings: ClinicSettings
  ): Date {
    if (input === null || input === undefined || input === '') {
      throw new BookingException(
        'NULL_OR_BLANK_INPUT',
        'scheduledAt',
        'Scheduled date/time must not be null or blank',
        input
      );
    }
    const parsed = input instanceof Date ? new Date(input.getTime()) : new Date(input);
    if (Number.isNaN(parsed.getTime())) {
      throw new BookingException(
        'INVALID_FORMAT',
        'scheduledAt',
        'Scheduled date/time is not a valid ISO timestamp',
        input
      );
    }
    const now = Date.now();
    if (parsed.getTime() < now - 60_000) {
      throw new BookingException(
        'OUT_OF_RANGE_VALUE',
        'scheduledAt',
        'Appointment cannot be scheduled in the past',
        parsed.toISOString()
      );
    }
    const maxMs = now + settings.maxAdvanceBookingDays * 86_400_000;
    if (parsed.getTime() > maxMs) {
      throw new BookingException(
        'OUT_OF_RANGE_VALUE',
        'scheduledAt',
        `Appointment exceeds max advance booking window of ${settings.maxAdvanceBookingDays} days`,
        parsed.toISOString()
      );
    }
    return parsed;
  }

  private static validateDuration(
    durationMinutes: number,
    settings: ClinicSettings
  ): number {
    if (!Number.isFinite(durationMinutes)) {
      throw new BookingException(
        'INVALID_FORMAT',
        'baseDurationMinutes',
        'Base duration must be a finite integer',
        durationMinutes
      );
    }
    if (
      durationMinutes < settings.minDurationMinutes ||
      durationMinutes > settings.maxDurationMinutes
    ) {
      throw new BookingException(
        'OUT_OF_RANGE_VALUE',
        'baseDurationMinutes',
        `Base duration must be between ${settings.minDurationMinutes} and ${settings.maxDurationMinutes} minutes`,
        durationMinutes
      );
    }
    return Math.round(durationMinutes);
  }
}

export class ConsultationAppointment extends HospitalAppointment {
  private readonly clinicianName: string;
  private readonly followUpVisit: boolean;
  private readonly complexityLevel: number;

  constructor(
    appointmentId: string,
    patientId: string,
    patientName: string,
    department: string,
    scheduledAt: string | Date | null,
    baseDurationMinutes: number,
    clinicianName: string,
    followUpVisit: boolean,
    complexityLevel: number,
    settings: ClinicSettings
  ) {
    super(
      appointmentId,
      patientId,
      patientName,
      department,
      scheduledAt,
      baseDurationMinutes,
      settings
    );
    const trimmedClinician = HospitalAppointment.requireNonBlank(
      clinicianName,
      'clinicianName'
    );
    if (trimmedClinician.length < 3 || trimmedClinician.length > 80) {
      throw new BookingException(
        'OUT_OF_RANGE_VALUE',
        'clinicianName',
        'Clinician name length must be between 3 and 80 characters',
        clinicianName
      );
    }
    if (
      !Number.isInteger(complexityLevel) ||
      complexityLevel < 1 ||
      complexityLevel > 5
    ) {
      throw new BookingException(
        'OUT_OF_RANGE_VALUE',
        'complexityLevel',
        'Complexity level must be between 1 and 5',
        complexityLevel
      );
    }
    this.clinicianName = trimmedClinician;
    this.followUpVisit = followUpVisit;
    this.complexityLevel = complexityLevel;
    this.recordAuditEvent(
      'CLINICAL_ASSIGNMENT',
      'SCHEDULER',
      `Assigned clinician ${this.clinicianName} (complexity=${this.complexityLevel}, followUp=${this.followUpVisit})`
    );
  }

  public getAppointmentType(): 'CONSULTATION' {
    return 'CONSULTATION';
  }

  protected calculateBaseRate(settings: ClinicSettings): number {
    if (this.followUpVisit) {
      return settings.consultationBaseFee * (1 - settings.followUpDiscountRate);
    }
    return settings.consultationBaseFee;
  }

  protected calculateServiceSurcharge(settings: ClinicSettings): number {
    return (
      Math.max(0, this.complexityLevel - 1) *
      settings.consultationComplexityStepFee
    );
  }

  protected calculateAdditionalMinutes(): number {
    const buffer = (this.complexityLevel - 1) * 10;
    return this.followUpVisit ? Math.max(0, buffer - 5) : buffer;
  }

  public override formatBookingSummary(settings: ClinicSettings): string {
    return `${super.formatBookingSummary(settings)} | Clinician: ${this.clinicianName} | Complexity: L${this.complexityLevel} | FollowUp: ${this.followUpVisit ? 'Yes' : 'No'}`;
  }

  public getClinicianName(): string {
    return this.clinicianName;
  }

  public isFollowUpVisit(): boolean {
    return this.followUpVisit;
  }

  public getComplexityLevel(): number {
    return this.complexityLevel;
  }
}

export class DiagnosticAppointment extends HospitalAppointment {
  private readonly modality: string;
  private readonly fastingRequired: boolean;
  private readonly contrastEnhanced: boolean;

  constructor(
    appointmentId: string,
    patientId: string,
    patientName: string,
    department: string,
    scheduledAt: string | Date | null,
    baseDurationMinutes: number,
    modality: string,
    fastingRequired: boolean,
    contrastEnhanced: boolean,
    settings: ClinicSettings
  ) {
    super(
      appointmentId,
      patientId,
      patientName,
      department,
      scheduledAt,
      baseDurationMinutes,
      settings
    );
    const normalizedModality = HospitalAppointment.requireNonBlank(
      modality,
      'modality'
    ).toUpperCase();
    if (
      !(SUPPORTED_MODALITIES as readonly string[]).includes(normalizedModality)
    ) {
      throw new BookingException(
        'INVALID_FORMAT',
        'modality',
        `Unsupported diagnostic modality. Allowed: ${SUPPORTED_MODALITIES.join(', ')}`,
        modality
      );
    }
    this.modality = normalizedModality;
    this.fastingRequired = fastingRequired;
    this.contrastEnhanced = contrastEnhanced;
    this.recordAuditEvent(
      'MODALITY_CONFIGURED',
      'SCHEDULER',
      `Configured modality ${this.modality} (fasting=${this.fastingRequired}, contrast=${this.contrastEnhanced})`
    );
  }

  public getAppointmentType(): 'DIAGNOSTIC' {
    return 'DIAGNOSTIC';
  }

  protected calculateBaseRate(settings: ClinicSettings): number {
    return settings.diagnosticBaseFee;
  }

  protected calculateServiceSurcharge(settings: ClinicSettings): number {
    let surcharge = 0;
    if (this.modality === 'MRI') {
      surcharge += settings.diagnosticMriSurcharge;
    } else if (this.modality === 'CT') {
      surcharge += settings.diagnosticCtSurcharge;
    }
    if (this.contrastEnhanced) {
      surcharge += settings.diagnosticContrastFee;
    }
    return surcharge;
  }

  protected calculateAdditionalMinutes(settings: ClinicSettings): number {
    let extra = 0;
    if (this.fastingRequired) {
      extra += settings.diagnosticFastingBufferMinutes;
    }
    if (this.contrastEnhanced) {
      extra += settings.diagnosticContrastObservationMinutes;
    }
    return extra;
  }

  public override formatBookingSummary(settings: ClinicSettings): string {
    return `${super.formatBookingSummary(settings)} | Modality: ${this.modality} | Fasting: ${this.fastingRequired ? 'Required' : 'No'} | Contrast: ${this.contrastEnhanced ? 'Yes' : 'No'}`;
  }

  public getModality(): string {
    return this.modality;
  }

  public isFastingRequired(): boolean {
    return this.fastingRequired;
  }

  public isContrastEnhanced(): boolean {
    return this.contrastEnhanced;
  }
}

export interface MetricSummary {
  count: number;
  avgMicros: number;
  minMicros: number;
  maxMicros: number;
  lastMicros: number;
}

class MetricSeries {
  private readonly samplesMicros: number[] = [];

  record(micros: number): void {
    this.samplesMicros.push(Math.max(0, micros));
  }

  getSummary(): MetricSummary {
    if (this.samplesMicros.length === 0) {
      return { count: 0, avgMicros: 0, minMicros: 0, maxMicros: 0, lastMicros: 0 };
    }
    const sum = this.samplesMicros.reduce((acc, v) => acc + v, 0);
    return {
      count: this.samplesMicros.length,
      avgMicros: sum / this.samplesMicros.length,
      minMicros: Math.min(...this.samplesMicros),
      maxMicros: Math.max(...this.samplesMicros),
      lastMicros: this.samplesMicros[this.samplesMicros.length - 1],
    };
  }
}

export class ExecutionMetrics {
  public readonly configLoad = new MetricSeries();
  public readonly bookingSchedule = new MetricSeries();
  public readonly invalidRejection = new MetricSeries();
}

export class BookingWorkflowEngine {
  private settings: ClinicSettings;
  private readonly metrics = new ExecutionMetrics();
  private readonly appointments = new Map<string, HospitalAppointment>();
  private readonly dailyCounts = new Map<string, number>();
  private readonly rejectedErrors: BookingErrorRecord[] = [];

  constructor(propertiesText: string) {
    const t0 = performance.now();
    this.settings = ClinicSettings.fromPropertiesText(propertiesText);
    this.metrics.configLoad.record((performance.now() - t0) * 1000);
  }

  public reloadFromPropertiesText(propertiesText: string): ClinicSettings {
    const t0 = performance.now();
    this.settings = ClinicSettings.fromPropertiesText(propertiesText);
    this.metrics.configLoad.record((performance.now() - t0) * 1000);
    return this.settings;
  }

  public scheduleConsultation(params: {
    appointmentId: string;
    patientId: string;
    patientName: string;
    department: string;
    scheduledAt: string | Date | null;
    baseDurationMinutes: number;
    clinicianName: string;
    followUpVisit: boolean;
    complexityLevel: number;
  }): ConsultationAppointment {
    const t0 = performance.now();
    try {
      const appointment = new ConsultationAppointment(
        params.appointmentId,
        params.patientId,
        params.patientName,
        params.department,
        params.scheduledAt,
        params.baseDurationMinutes,
        params.clinicianName,
        params.followUpVisit,
        params.complexityLevel,
        this.settings
      );
      this.registerInternal(appointment, t0);
      return appointment;
    } catch (err) {
      this.metrics.invalidRejection.record((performance.now() - t0) * 1000);
      if (err instanceof BookingException) {
        this.rejectedErrors.unshift(err.errorRecord);
      }
      throw err;
    }
  }

  public scheduleDiagnostic(params: {
    appointmentId: string;
    patientId: string;
    patientName: string;
    department: string;
    scheduledAt: string | Date | null;
    baseDurationMinutes: number;
    modality: string;
    fastingRequired: boolean;
    contrastEnhanced: boolean;
  }): DiagnosticAppointment {
    const t0 = performance.now();
    try {
      const appointment = new DiagnosticAppointment(
        params.appointmentId,
        params.patientId,
        params.patientName,
        params.department,
        params.scheduledAt,
        params.baseDurationMinutes,
        params.modality,
        params.fastingRequired,
        params.contrastEnhanced,
        this.settings
      );
      this.registerInternal(appointment, t0);
      return appointment;
    } catch (err) {
      this.metrics.invalidRejection.record((performance.now() - t0) * 1000);
      if (err instanceof BookingException) {
        this.rejectedErrors.unshift(err.errorRecord);
      }
      throw err;
    }
  }

  private registerInternal(
    appointment: HospitalAppointment,
    t0: number
  ): void {
    const id = appointment.getAppointmentId();
    if (this.appointments.has(id)) {
      throw new BookingException(
        'DUPLICATE_APPOINTMENT',
        'appointmentId',
        'An appointment with this ID is already scheduled',
        id
      );
    }
    const dateKey = appointment.getScheduledDateKey();
    const currentDaily = this.dailyCounts.get(dateKey) ?? 0;
    if (currentDaily >= this.settings.maxDailyCapacity) {
      throw new BookingException(
        'CAPACITY_EXCEEDED',
        'scheduledAt',
        `Daily clinic capacity limit of ${this.settings.maxDailyCapacity} reached for ${dateKey}`,
        dateKey
      );
    }

    const totalFee = appointment.calculateTotalFee(this.settings);
    const estMinutes = appointment.calculateEstimatedDurationMinutes(
      this.settings
    );
    appointment.recordAuditEvent(
      'SCHEDULED',
      'WORKFLOW_ENGINE',
      `Confirmed ${appointment.getServiceCode()} | duration=${estMinutes}m | fee=$${totalFee.toFixed(2)}`
    );

    this.appointments.set(id, appointment);
    this.dailyCounts.set(dateKey, currentDaily + 1);
    this.metrics.bookingSchedule.record((performance.now() - t0) * 1000);
  }

  public getSettings(): ClinicSettings {
    return this.settings;
  }

  public getMetrics(): ExecutionMetrics {
    return this.metrics;
  }

  public getScheduledAppointments(): HospitalAppointment[] {
    return Array.from(this.appointments.values());
  }

  public getRejectedErrorHistory(): readonly BookingErrorRecord[] {
    return this.rejectedErrors;
  }

  public getDailySlotUsage(dateKey: string): number {
    return this.dailyCounts.get(dateKey) ?? 0;
  }

  public calculateTotalScheduledRevenue(): number {
    let sum = 0;
    for (const item of this.appointments.values()) {
      sum += item.calculateTotalFee(this.settings);
    }
    return Math.round(sum * 100) / 100;
  }
}

export interface TestCaseResult {
  id: string;
  name: string;
  category: string;
  passed: boolean;
  durationMicros: number;
  assertionSummary: string;
}

export function runMirroredTestSuite(defaultPropsText: string): TestCaseResult[] {
  const futureDate = new Date(Date.now() + 5 * 86_400_000);
  const futureIso = futureDate.toISOString().slice(0, 16);

  const cases: Array<{
    id: string;
    name: string;
    category: string;
    fn: () => string;
  }> = [
    {
      id: 'T1',
      name: 'shouldScheduleValidConsultationAndTrackAuditTrail',
      category: 'Normal Flow',
      fn: () => {
        const eng = new BookingWorkflowEngine(defaultPropsText);
        const appt = eng.scheduleConsultation({
          appointmentId: 'apt-1001',
          patientId: 'pat-44021',
          patientName: 'Maria Gonzalez',
          department: 'cardiology',
          scheduledAt: futureIso,
          baseDurationMinutes: 30,
          clinicianName: 'Dr. Elena Rostova',
          followUpVisit: false,
          complexityLevel: 3,
        });
        if (appt.calculateTotalFee(eng.getSettings()) !== 190) {
          throw new Error('Expected fee $190.00');
        }
        if (appt.calculateEstimatedDurationMinutes(eng.getSettings()) !== 50) {
          throw new Error('Expected duration 50 min');
        }
        if (appt.getAuditTrail().length !== 3) {
          throw new Error('Expected 3 audit trail entries');
        }
        return 'Fee=$190.00 · Est=50m · 3 immutable audit entries';
      },
    },
    {
      id: 'T2',
      name: 'shouldDemonstratePolymorphicBehaviorAcrossSubclasses',
      category: 'Polymorphism',
      fn: () => {
        const eng = new BookingWorkflowEngine(defaultPropsText);
        const s1: BookableService = eng.scheduleConsultation({
          appointmentId: 'APT-2001',
          patientId: 'PAT-10001',
          patientName: 'James Carter',
          department: 'NEUROLOGY',
          scheduledAt: futureIso,
          baseDurationMinutes: 30,
          clinicianName: 'Dr. Priya Nair',
          followUpVisit: true,
          complexityLevel: 2,
        });
        const s2: BookableService = eng.scheduleDiagnostic({
          appointmentId: 'APT-2002',
          patientId: 'PAT-10002',
          patientName: 'Aisha Patel',
          department: 'RADIOLOGY',
          scheduledAt: futureIso,
          baseDurationMinutes: 40,
          modality: 'mri',
          fastingRequired: true,
          contrastEnhanced: true,
        });
        const fee1 = s1.calculateTotalFee(eng.getSettings());
        const fee2 = s2.calculateTotalFee(eng.getSettings());
        if (fee1 !== 131 || fee2 !== 390) {
          throw new Error(`Unexpected fees ${fee1} / ${fee2}`);
        }
        return 'Consult=$131.00 (35m) · MRI=$390.00 (75m) · Total=$521.00';
      },
    },
    {
      id: 'T3',
      name: 'shouldRejectNullEmptyAndBlankInputs',
      category: 'Validation',
      fn: () => {
        const eng = new BookingWorkflowEngine(defaultPropsText);
        let caught = 0;
        try {
          eng.scheduleConsultation({
            appointmentId: 'APT-3001',
            patientId: 'PAT-30001',
            patientName: '   ',
            department: 'CARDIOLOGY',
            scheduledAt: futureIso,
            baseDurationMinutes: 30,
            clinicianName: 'Dr. Marcus Vance',
            followUpVisit: false,
            complexityLevel: 1,
          });
        } catch (err) {
          if (
            err instanceof BookingException &&
            err.errorRecord.errorCode === 'NULL_OR_BLANK_INPUT'
          ) {
            caught++;
          }
        }
        try {
          eng.scheduleDiagnostic({
            appointmentId: 'APT-3002',
            patientId: 'PAT-30002',
            patientName: 'Liam OConnor',
            department: 'RADIOLOGY',
            scheduledAt: null,
            baseDurationMinutes: 30,
            modality: 'CT',
            fastingRequired: false,
            contrastEnhanced: false,
          });
        } catch (err) {
          if (
            err instanceof BookingException &&
            err.errorRecord.errorCode === 'NULL_OR_BLANK_INPUT'
          ) {
            caught++;
          }
        }
        if (caught !== 2) throw new Error('Failed to catch blank/null cases');
        return 'Rejected blank patientName & null scheduledAt with NULL_OR_BLANK_INPUT';
      },
    },
    {
      id: 'T4',
      name: 'shouldRejectMalformedValuesAndUnsupportedDepartments',
      category: 'Validation',
      fn: () => {
        const eng = new BookingWorkflowEngine(defaultPropsText);
        const errors: BookingErrorCode[] = [];
        try {
          eng.scheduleConsultation({
            appointmentId: 'INVALID-99',
            patientId: 'PAT-40001',
            patientName: 'Noah Kim',
            department: 'CARDIOLOGY',
            scheduledAt: futureIso,
            baseDurationMinutes: 25,
            clinicianName: 'Dr. Elena Rostova',
            followUpVisit: false,
            complexityLevel: 1,
          });
        } catch (err) {
          if (err instanceof BookingException) errors.push(err.errorRecord.errorCode);
        }
        try {
          eng.scheduleConsultation({
            appointmentId: 'APT-4003',
            patientId: 'PAT-40003',
            patientName: 'Noah Kim',
            department: 'ASTROLOGY',
            scheduledAt: futureIso,
            baseDurationMinutes: 25,
            clinicianName: 'Dr. Elena Rostova',
            followUpVisit: false,
            complexityLevel: 1,
          });
        } catch (err) {
          if (err instanceof BookingException) errors.push(err.errorRecord.errorCode);
        }
        if (
          errors[0] !== 'INVALID_FORMAT' ||
          errors[1] !== 'UNSUPPORTED_DEPARTMENT'
        ) {
          throw new Error('Unexpected error codes');
        }
        return 'Verified INVALID_FORMAT and UNSUPPORTED_DEPARTMENT payloads';
      },
    },
    {
      id: 'T5',
      name: 'shouldRejectOutOfRangeAndCapacityExceededInputs',
      category: 'Bounds & Capacity',
      fn: () => {
        const eng = new BookingWorkflowEngine('clinic.max.daily.capacity=2');
        eng.scheduleConsultation({
          appointmentId: 'APT-CAP1',
          patientId: 'PAT-60001',
          patientName: 'Alice One',
          department: 'CARDIOLOGY',
          scheduledAt: futureIso,
          baseDurationMinutes: 20,
          clinicianName: 'Dr. House',
          followUpVisit: false,
          complexityLevel: 1,
        });
        eng.scheduleDiagnostic({
          appointmentId: 'APT-CAP2',
          patientId: 'PAT-60002',
          patientName: 'Bob Two',
          department: 'RADIOLOGY',
          scheduledAt: futureIso,
          baseDurationMinutes: 20,
          modality: 'CT',
          fastingRequired: false,
          contrastEnhanced: false,
        });
        let capRejected = false;
        try {
          eng.scheduleConsultation({
            appointmentId: 'APT-CAP3',
            patientId: 'PAT-60003',
            patientName: 'Charlie Three',
            department: 'CARDIOLOGY',
            scheduledAt: futureIso,
            baseDurationMinutes: 20,
            clinicianName: 'Dr. House',
            followUpVisit: false,
            complexityLevel: 1,
          });
        } catch (err) {
          if (
            err instanceof BookingException &&
            err.errorRecord.errorCode === 'CAPACITY_EXCEEDED'
          ) {
            capRejected = true;
          }
        }
        if (!capRejected) throw new Error('Expected CAPACITY_EXCEEDED');
        return 'Enforced clinic.max.daily.capacity=2 and threw CAPACITY_EXCEEDED';
      },
    },
    {
      id: 'T6',
      name: 'shouldClampOutOfBoundsPropertiesAndFallbackSafely',
      category: 'Configuration',
      fn: () => {
        const clamped = ClinicSettings.fromPropertiesText(`
clinic.name=
clinic.consultation.base.fee=-500.00
clinic.diagnostic.base.fee=not-a-number
clinic.max.daily.capacity=999999
        `);
        if (
          clamped.clinicName !== 'Regional General Hospital' ||
          clamped.consultationBaseFee !== 0 ||
          clamped.diagnosticBaseFee !== 185 ||
          clamped.maxDailyCapacity !== 500
        ) {
          throw new Error('Clamping mismatch');
        }
        return `Clamped 4 invalid keys (${clamped.configurationAdjustments.length} adjustments recorded)`;
      },
    },
    {
      id: 'T7',
      name: 'shouldRecordExecutionMetricsAcrossWorkflowPaths',
      category: 'Timing',
      fn: () => {
        const eng = new BookingWorkflowEngine(defaultPropsText);
        eng.scheduleConsultation({
          appointmentId: 'APT-7001',
          patientId: 'PAT-70001',
          patientName: 'Liam Brooks',
          department: 'CARDIOLOGY',
          scheduledAt: futureIso,
          baseDurationMinutes: 30,
          clinicianName: 'Dr. Elena Rostova',
          followUpVisit: false,
          complexityLevel: 2,
        });
        try {
          eng.scheduleConsultation({
            appointmentId: 'BAD',
            patientId: 'PAT-70002',
            patientName: '',
            department: 'UNKNOWN',
            scheduledAt: futureIso,
            baseDurationMinutes: 0,
            clinicianName: '',
            followUpVisit: false,
            complexityLevel: 0,
          });
        } catch {
          // expected
        }
        const m = eng.getMetrics();
        if (
          m.configLoad.getSummary().count < 1 ||
          m.bookingSchedule.getSummary().count !== 1 ||
          m.invalidRejection.getSummary().count !== 1
        ) {
          throw new Error('Metric counts mismatch');
        }
        return 'Recorded configLoad, bookingSchedule, and invalidRejection durations';
      },
    },
  ];

  return cases.map((tc) => {
    const t0 = performance.now();
    try {
      const summary = tc.fn();
      return {
        id: tc.id,
        name: tc.name,
        category: tc.category,
        passed: true,
        durationMicros: (performance.now() - t0) * 1000,
        assertionSummary: summary,
      };
    } catch (err) {
      return {
        id: tc.id,
        name: tc.name,
        category: tc.category,
        passed: false,
        durationMicros: (performance.now() - t0) * 1000,
        assertionSummary: err instanceof Error ? err.message : 'Test failed',
      };
    }
  });
}
