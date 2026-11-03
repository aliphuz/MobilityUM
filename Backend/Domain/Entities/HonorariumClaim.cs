using Domain.Enums;

namespace Domain.Entities;

public class HonorariumClaim
{
    public Guid Id { get; set; }
    public Guid ApplicationId { get; set; }
    public string? ConsolidatedPdfBlobUrl { get; set; }
    public HonorariumClaimStatus Status { get; set; } = HonorariumClaimStatus.NotSubmitted;
    public string? ReviewRemark { get; set; }
    public DateTime? SubmittedAt { get; set; }
    public DateTime? ReviewedAt { get; set; }
    public Guid? ReviewedByActorId { get; set; }

    public MobilityApplication Application { get; set; } = null!;
    public User? ReviewedByActor { get; set; }
}
