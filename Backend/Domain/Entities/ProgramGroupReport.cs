using System;

namespace Domain.Entities;

public class ProgramGroupReport
{
    public Guid Id { get; set; }
    public Guid ProgramId { get; set; }
    public Guid UploadedByStudentId { get; set; }
    public string ReportPdfBlobUrl { get; set; } = string.Empty;
    public DateTime SubmittedAt { get; set; } = DateTime.UtcNow;
    public DateTime UpdatedAt { get; set; } = DateTime.UtcNow;

    public MobilityProgram Program { get; set; } = null!;
    public User UploadedByStudent { get; set; } = null!;
}
