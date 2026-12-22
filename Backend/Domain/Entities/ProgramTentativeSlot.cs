using System;

namespace Domain.Entities;

public class ProgramTentativeSlot
{
    public Guid Id { get; set; }
    public Guid ProgramId { get; set; }
    public DateOnly SlotDate { get; set; }
    public TimeOnly StartTime { get; set; }
    public TimeOnly EndTime { get; set; }
    public string ActivityTitle { get; set; } = string.Empty;
    public string VenueName { get; set; } = string.Empty;
    public double? Latitude { get; set; }
    public double? Longitude { get; set; }
    public int RadiusMeters { get; set; } = 1000;
    public bool IsConfirmed { get; set; } = false;
    public int DisplayOrder { get; set; }

    public MobilityProgram Program { get; set; } = null!;
}
