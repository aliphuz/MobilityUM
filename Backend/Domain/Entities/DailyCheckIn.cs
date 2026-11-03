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

    public MobilityApplication Application { get; set; } = null!;
}
