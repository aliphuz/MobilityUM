using System;

namespace Domain.Entities;

public class DailyCheckIn
{
    public Guid Id { get; set; }
    public Guid ApplicationId { get; set; }
    public string CurrentLocation { get; set; } = string.Empty;
    public double? Latitude { get; set; }
    public double? Longitude { get; set; }
    public string? StatusNote { get; set; }
    public DateTime Timestamp { get; set; } = DateTime.UtcNow;

    public bool IsOutOfBounds { get; set; } = false;
    public double? DistanceFromVenueMeters { get; set; }
    public Guid? MatchedSlotId { get; set; }
    public string TriggerType { get; set; } = "MANUAL";

    public MobilityApplication Application { get; set; } = null!;
    public ProgramTentativeSlot? MatchedSlot { get; set; }
}
