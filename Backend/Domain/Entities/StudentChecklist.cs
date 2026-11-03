using Domain.Enums;

namespace Domain.Entities;

public class StudentChecklist
{
    public Guid Id { get; set; }
    public Guid ApplicationId { get; set; }
    public string? TShirtSize { get; set; } // XS, S, M, L, XL, XXL, 3XL
    public StudentProgramRole AssignedRole { get; set; } = StudentProgramRole.Member;

    // File blob URLs
    public string? SignedLouBlobUrl { get; set; }
    public string? OutboundFlightTicketBlobUrl { get; set; }
    public string? ReturnFlightTicketBlobUrl { get; set; }
    public string? InsuranceDocumentBlobUrl { get; set; }
    public string? UmGlobeFormBlobUrl { get; set; }

    public bool IsCompleted { get; set; } = false;
    public DateTime? CompletedAt { get; set; }
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;

    public MobilityApplication Application { get; set; } = null!;
}
