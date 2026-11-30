import {
  IsBoolean,
  IsDateString,
  IsEmail,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'] as const;
export const AVAILABILITY = [
  'AVAILABLE',
  'TEMPORARILY_UNAVAILABLE',
  'RECOVERY_PERIOD',
  'NOT_ACCEPTING_REQUESTS',
  'INACTIVE',
] as const;
export const REQUEST_STATUSES = [
  'DRAFT', 'PENDING', 'PENDING_VERIFICATION', 'APPROVED', 'SEARCHING',
  'DONOR_FOUND', 'DONOR_ACCEPTED', 'DONATION_ARRANGED', 'COMPLETED',
  'CANCELLED', 'REJECTED', 'EXPIRED',
] as const;
export const REQUEST_TYPES = ['NORMAL', 'URGENT', 'EMERGENCY', 'HOSPITAL', 'ORGANIZATION'] as const;
export const COMPONENTS = ['WHOLE_BLOOD', 'PRBC', 'PLASMA', 'PLATELETS', 'CRYO', 'OTHER'] as const;
export const PRIORITIES = ['NORMAL', 'URGENT', 'EMERGENCY'] as const;
export const CAMP_STATUSES = ['DRAFT', 'PENDING', 'APPROVED', 'PUBLISHED', 'CANCELLED', 'COMPLETED', 'REJECTED'] as const;
export const ORG_STATUSES = ['PENDING', 'VERIFIED', 'SUSPENDED', 'REJECTED'] as const;
export const TRIP_STATUSES = ['REQUESTED', 'ASSIGNED', 'EN_ROUTE', 'PICKED_UP', 'COMPLETED', 'CANCELLED'] as const;

// ---------- Donor ----------

export class UpsertDonorDto {
  @IsString() @IsIn(BLOOD_GROUPS as unknown as string[]) bloodGroup!: string;
  @IsOptional() @IsString() @MaxLength(150) fullName?: string;
  @IsOptional() @IsString() @MaxLength(30) phone?: string;
  @IsOptional() @IsEmail() @MaxLength(255) email?: string;
  @IsOptional() @IsString() @MaxLength(100) division?: string;
  @IsOptional() @IsInt() districtId?: number;
  @IsOptional() @IsInt() upazilaId?: number;
  @IsOptional() @IsString() @MaxLength(150) unionName?: string;
  @IsOptional() @IsString() @MaxLength(300) area?: string;
  @IsOptional() @IsNumber() lat?: number;
  @IsOptional() @IsNumber() lng?: number;
  @IsOptional() @IsDateString() lastDonatedAt?: string;
  @IsOptional() @IsString() @MaxLength(150) emergencyContactName?: string;
  @IsOptional() @IsString() @MaxLength(30) emergencyContactPhone?: string;
  @IsOptional() @IsInt() orgId?: number;
  @IsOptional() @IsString() @MaxLength(1000) notes?: string;
  @IsOptional() @IsBoolean() consentGiven?: boolean;
  @IsOptional() @IsString() @IsIn(AVAILABILITY as unknown as string[]) availability?: string;
}

export class DonorAvailabilityDto {
  @IsString() @IsIn(AVAILABILITY as unknown as string[]) availability!: string;
}

export class DonorPrivacyDto {
  @IsOptional() @IsBoolean() showProfile?: boolean;
  @IsOptional() @IsBoolean() showPhone?: boolean;
  @IsOptional() @IsBoolean() showEmail?: boolean;
  @IsOptional() @IsBoolean() showLocation?: boolean;
  @IsOptional() @IsBoolean() acceptEmergencyAlerts?: boolean;
  @IsOptional() @IsBoolean() showHistory?: boolean;
  @IsOptional() @IsBoolean() showOrg?: boolean;
}

export class DonorSearchQuery {
  @IsOptional() @IsString() @IsIn(BLOOD_GROUPS as unknown as string[]) bloodGroup?: string;
  @IsOptional() @IsInt() districtId?: number;
  @IsOptional() @IsInt() upazilaId?: number;
  @IsOptional() @IsString() division?: string;
  @IsOptional() @IsString() availability?: string;
  @IsOptional() @IsString() status?: string;
  @IsOptional() @IsInt() orgId?: number;
  @IsOptional() @IsInt() page?: number;
  @IsOptional() @IsInt() limit?: number;
  @IsOptional() @IsNumber() lat?: number;
  @IsOptional() @IsNumber() lng?: number;
  @IsOptional() @IsNumber() radiusKm?: number;
}

// ---------- Requests ----------

export class CreateRequestDto {
  @IsString() @MaxLength(150) patientName!: string;
  @IsString() @IsIn(BLOOD_GROUPS as unknown as string[]) bloodGroup!: string;
  @IsOptional() @IsInt() @Min(1) @Max(20) unitsNeeded?: number;
  @IsOptional() @IsString() @IsIn(COMPONENTS as unknown as string[]) component?: string;
  @IsOptional() @IsString() @IsIn(REQUEST_TYPES as unknown as string[]) requestType?: string;
  @IsOptional() @IsInt() hospitalId?: number;
  @IsOptional() @IsString() @MaxLength(200) hospitalName?: string;
  @IsOptional() @IsString() @MaxLength(500) hospitalAddress?: string;
  @IsOptional() @IsString() @MaxLength(100) division?: string;
  @IsOptional() @IsInt() districtId?: number;
  @IsOptional() @IsInt() upazilaId?: number;
  @IsOptional() @IsNumber() lat?: number;
  @IsOptional() @IsNumber() lng?: number;
  @IsOptional() @IsDateString() requiredDate?: string;
  @IsOptional() @IsString() @MaxLength(10) requiredTime?: string;
  @IsOptional() @IsString() @MaxLength(150) contactPerson?: string;
  @IsOptional() @IsString() @MaxLength(30) contactPhone?: string;
  @IsOptional() @IsString() @IsIn(PRIORITIES as unknown as string[]) priority?: string;
  @IsOptional() @IsString() @MaxLength(2000) notes?: string;
  @IsOptional() @IsString() @MaxLength(60) requesterRelation?: string;
  @IsOptional() @IsBoolean() isEmergency?: boolean;
}

export class UpdateRequestDto {
  @IsOptional() @IsString() @MaxLength(150) patientName?: string;
  @IsOptional() @IsString() @IsIn(BLOOD_GROUPS as unknown as string[]) bloodGroup?: string;
  @IsOptional() @IsInt() @Min(1) @Max(20) unitsNeeded?: number;
  @IsOptional() @IsString() @IsIn(COMPONENTS as unknown as string[]) component?: string;
  @IsOptional() @IsString() @IsIn(REQUEST_TYPES as unknown as string[]) requestType?: string;
  @IsOptional() @IsInt() hospitalId?: number;
  @IsOptional() @IsString() @MaxLength(200) hospitalName?: string;
  @IsOptional() @IsString() @MaxLength(500) hospitalAddress?: string;
  @IsOptional() @IsString() @MaxLength(100) division?: string;
  @IsOptional() @IsInt() districtId?: number;
  @IsOptional() @IsInt() upazilaId?: number;
  @IsOptional() @IsNumber() lat?: number;
  @IsOptional() @IsNumber() lng?: number;
  @IsOptional() @IsDateString() requiredDate?: string;
  @IsOptional() @IsString() @MaxLength(10) requiredTime?: string;
  @IsOptional() @IsString() @MaxLength(150) contactPerson?: string;
  @IsOptional() @IsString() @MaxLength(30) contactPhone?: string;
  @IsOptional() @IsString() @IsIn(PRIORITIES as unknown as string[]) priority?: string;
  @IsOptional() @IsString() @MaxLength(2000) notes?: string;
  @IsOptional() @IsString() @MaxLength(60) requesterRelation?: string;
}

export class RespondDto {
  @IsString() @IsIn(['ACCEPTED', 'DECLINED']) response!: string;
  @IsOptional() @IsString() @MaxLength(1000) message?: string;
}

export class AssignDonorDto {
  @IsInt() donorId!: number;
}

export class VerifyRejectDto {
  @IsOptional() @IsString() @MaxLength(1000) notes?: string;
}

// ---------- Donations ----------

export class CreateDonationDto {
  @IsInt() donorId!: number;
  @IsOptional() @IsInt() requestId?: number;
  @IsString() @IsIn(BLOOD_GROUPS as unknown as string[]) bloodGroup!: string;
  @IsOptional() @IsDateString() donatedAt?: string;
  @IsOptional() @IsString() @MaxLength(200) hospitalName?: string;
  @IsOptional() @IsString() @MaxLength(200) donationCenter?: string;
  @IsOptional() @IsString() @IsIn(COMPONENTS as unknown as string[]) component?: string;
  @IsOptional() @IsString() @MaxLength(1000) notes?: string;
}

// ---------- Orgs / camps ----------

export class CreateOrgDto {
  @IsString() @MaxLength(200) name!: string;
  @IsOptional() @IsString() @MaxLength(2000) description?: string;
  @IsOptional() @IsInt() logoMediaId?: number;
  @IsOptional() @IsInt() coverMediaId?: number;
  @IsOptional() @IsString() @MaxLength(30) phone?: string;
  @IsOptional() @IsEmail() @MaxLength(255) email?: string;
  @IsOptional() @IsString() @MaxLength(500) address?: string;
  @IsOptional() @IsString() @MaxLength(100) division?: string;
  @IsOptional() @IsInt() districtId?: number;
  @IsOptional() @IsInt() upazilaId?: number;
  @IsOptional() @IsString() @MaxLength(150) contactPerson?: string;
  @IsOptional() @IsString() @MaxLength(300) website?: string;
}

export class UpdateOrgDto extends CreateOrgDto {}

export class CreateCampDto {
  @IsOptional() @IsInt() orgId?: number;
  @IsString() @MaxLength(200) title!: string;
  @IsOptional() @IsString() @MaxLength(2000) description?: string;
  @IsDateString() campDate!: string;
  @IsOptional() @IsString() @MaxLength(10) startTime?: string;
  @IsOptional() @IsString() @MaxLength(10) endTime?: string;
  @IsOptional() @IsString() @MaxLength(300) venue?: string;
  @IsOptional() @IsString() @MaxLength(500) address?: string;
  @IsOptional() @IsInt() districtId?: number;
  @IsOptional() @IsInt() upazilaId?: number;
  @IsOptional() @IsNumber() lat?: number;
  @IsOptional() @IsNumber() lng?: number;
  @IsOptional() @IsString() @MaxLength(150) contactName?: string;
  @IsOptional() @IsString() @MaxLength(30) contactPhone?: string;
  @IsOptional() @IsInt() @Min(1) capacity?: number;
}

export class UpdateCampDto extends CreateCampDto {}

export class CampActionDto {
  @IsOptional() @IsString() @MaxLength(1000) notes?: string;
}

// ---------- Hospitals / blood banks ----------

export class AddStaffDto {
  @IsInt() userId!: number;
  @IsOptional() @IsString() @IsIn(['ADMIN', 'STAFF']) role?: string;
}

export class CreateBloodBankDto {
  @IsString() @MaxLength(200) name!: string;
  @IsOptional() @IsInt() hospitalId?: number;
  @IsOptional() @IsInt() orgId?: number;
  @IsOptional() @IsString() @MaxLength(500) address?: string;
  @IsOptional() @IsInt() districtId?: number;
  @IsOptional() @IsInt() upazilaId?: number;
  @IsOptional() @IsString() @MaxLength(30) phone?: string;
  @IsOptional() @IsNumber() lat?: number;
  @IsOptional() @IsNumber() lng?: number;
}

export class CreateUnitDto {
  @IsString() @MaxLength(60) unitCode!: string;
  @IsString() @IsIn(BLOOD_GROUPS as unknown as string[]) bloodGroup!: string;
  @IsOptional() @IsString() @IsIn(COMPONENTS as unknown as string[]) component?: string;
  @IsOptional() @IsDateString() collectedAt?: string;
  @IsOptional() @IsDateString() expiryAt?: string;
  @IsOptional() @IsString() @MaxLength(200) storageLocation?: string;
  @IsOptional() @IsString() @MaxLength(500) notes?: string;
}

export class UnitActionDto {
  @IsOptional() @IsString() @MaxLength(500) notes?: string;
  @IsOptional() @IsString() @IsIn(['PENDING', 'PASSED', 'FAILED', 'QUARANTINE']) screeningStatus?: string;
}

// ---------- Ambulance ----------

export class CreateAmbulanceDto {
  @IsString() @MaxLength(200) name!: string;
  @IsString() @MaxLength(30) plateNumber!: string;
  @IsOptional() @IsString() @MaxLength(50) vehicleType?: string;
  @IsOptional() @IsString() @MaxLength(150) driverName?: string;
  @IsOptional() @IsString() @MaxLength(30) driverPhone?: string;
}

export class CreateTripDto {
  @IsInt() ambulanceId!: number;
  @IsOptional() @IsInt() requestId?: number;
  @IsString() @MaxLength(500) pickupAddress!: string;
  @IsString() @MaxLength(500) destAddress!: string;
  @IsOptional() @IsString() @MaxLength(500) patientNote?: string;
  @IsOptional() @IsString() @MaxLength(150) assignedDriver?: string;
  @IsOptional() @IsString() @MaxLength(1000) notes?: string;
}

export class TripStatusDto {
  @IsString() @IsIn(TRIP_STATUSES as unknown as string[]) status!: string;
  @IsOptional() @IsString() @MaxLength(1000) notes?: string;
}

// ---------- Certificates ----------

export class IssueCertificateDto {
  @IsInt() userId!: number;
  @IsString() @IsIn(['DONOR', 'DONATION', 'VOLUNTEER', 'CAMP', 'ORG']) certType!: string;
  @IsString() @MaxLength(200) title!: string;
  @IsOptional() @IsInt() referenceId?: number;
}
