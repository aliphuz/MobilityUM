using System;
using System.ComponentModel.DataAnnotations;
using Domain.Enums;

namespace Application.DTOs;

public class StudentChecklistDto
{
    public Guid Id { get; set; }
    public Guid ApplicationId { get; set; }
    public string? TShirtSize { get; set; }
    public string AssignedRole { get; set; } = StudentProgramRole.Member.ToString();

    public string? SignedLouBlobUrl { get; set; }
    public string? OutboundFlightTicketBlobUrl { get; set; }
    public string? ReturnFlightTicketBlobUrl { get; set; }
    public string? InsuranceDocumentBlobUrl { get; set; }
    public string? UmGlobeFormBlobUrl { get; set; }

    public bool HasSignedLou => !string.IsNullOrEmpty(SignedLouBlobUrl);
    public bool HasOutboundFlight => !string.IsNullOrEmpty(OutboundFlightTicketBlobUrl);
    public bool HasReturnFlight => !string.IsNullOrEmpty(ReturnFlightTicketBlobUrl);
    public bool HasInsurance => !string.IsNullOrEmpty(InsuranceDocumentBlobUrl);
    public bool HasUmGlobeForm => !string.IsNullOrEmpty(UmGlobeFormBlobUrl);

    public bool IsCompleted { get; set; }
    public DateTime? CompletedAt { get; set; }
    public DateTime UpdatedAt { get; set; }
}

public class UpdateChecklistInfoDto
{
    [RegularExpression("^(XS|S|M|L|XL|XXL|3XL)$", ErrorMessage = "T-Shirt Size must be one of: XS, S, M, L, XL, XXL, 3XL")]
    public string? TShirtSize { get; set; }

    public string? AssignedRole { get; set; }
}

public class HonorariumClaimDto
{
    public Guid Id { get; set; }
    public Guid ApplicationId { get; set; }
    public string? ConsolidatedPdfBlobUrl { get; set; }
    public string Status { get; set; } = HonorariumClaimStatus.NotSubmitted.ToString();
    public string? ReviewRemark { get; set; }
    public DateTime? SubmittedAt { get; set; }
    public DateTime? ReviewedAt { get; set; }
    public Guid? ReviewedByActorId { get; set; }
    public string? ReviewedByActorName { get; set; }
}

public class ReviewHonorariumClaimDto
{
    [Required]
    public string Status { get; set; } = string.Empty; // "PendingBendahariApproval", "Succeeded", or "Rejected"

    public string? ReviewRemark { get; set; }
}

public class CohortChecklistMatrixItemDto
{
    public Guid ApplicationId { get; set; }
    public Guid StudentId { get; set; }
    public string StudentName { get; set; } = string.Empty;
    public string StudentEmail { get; set; } = string.Empty;
    public string? MatricNumber { get; set; }
    public string AssignedRole { get; set; } = StudentProgramRole.Member.ToString();
    public string? TShirtSize { get; set; }

    public bool HasSignedLou { get; set; }
    public string? SignedLouBlobUrl { get; set; }

    public bool HasOutboundFlight { get; set; }
    public string? OutboundFlightTicketBlobUrl { get; set; }

    public bool HasReturnFlight { get; set; }
    public string? ReturnFlightTicketBlobUrl { get; set; }

    public bool HasInsurance { get; set; }
    public string? InsuranceDocumentBlobUrl { get; set; }

    public bool HasUmGlobeForm { get; set; }
    public string? UmGlobeFormBlobUrl { get; set; }

    public bool IsCompleted { get; set; }
    public DateTime? CompletedAt { get; set; }

    public string HonorariumStatus { get; set; } = HonorariumClaimStatus.NotSubmitted.ToString();
    public Guid? HonorariumClaimId { get; set; }
    public string? HonorariumPdfBlobUrl { get; set; }
    public string? HonorariumReviewRemark { get; set; }
}

// Daily Check-In DTOs
public class CreateCheckInDto
{
    [Required]
    public string CurrentLocation { get; set; } = string.Empty;

    public double? Latitude { get; set; }
    public double? Longitude { get; set; }
    public string? StatusNote { get; set; }
    public string? TriggerType { get; set; }
    public DateOnly? LocalDate { get; set; }
    public TimeOnly? LocalTime { get; set; }
}

public class DailyCheckInDto
{
    public Guid Id { get; set; }
    public Guid ApplicationId { get; set; }
    public Guid StudentId { get; set; }
    public string StudentName { get; set; } = string.Empty;
    public string? MatricNumber { get; set; }
    public string CurrentLocation { get; set; } = string.Empty;
    public double? Latitude { get; set; }
    public double? Longitude { get; set; }
    public string? StatusNote { get; set; }
    public DateTime Timestamp { get; set; }

    public bool IsOutOfBounds { get; set; }
    public double? DistanceFromVenueMeters { get; set; }
    public Guid? MatchedSlotId { get; set; }
    public string? ExpectedVenueName { get; set; }
    public int? AllowedRadiusMeters { get; set; }
    public string TriggerType { get; set; } = "MANUAL";
}

// Post-Mobility Group Report DTOs
public class ProgramGroupReportDto
{
    public Guid? Id { get; set; }
    public Guid ProgramId { get; set; }
    public string? ProgramName { get; set; }
    public Guid? UploadedByStudentId { get; set; }
    public string? UploadedByStudentName { get; set; }
    public string? ReportPdfBlobUrl { get; set; }
    public DateTime? SubmittedAt { get; set; }
    public bool HasReport => !string.IsNullOrEmpty(ReportPdfBlobUrl);
}
