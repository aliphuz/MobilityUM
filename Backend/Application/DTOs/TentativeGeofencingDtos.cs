using System;
using System.Collections.Generic;
using System.ComponentModel.DataAnnotations;
using System.Text.Json.Serialization;
using Application.Converters;

namespace Application.DTOs;

public class ProgramTentativeSlotDto
{
    public Guid Id { get; set; }
    public Guid ProgramId { get; set; }
    [JsonConverter(typeof(DateOnlyJsonConverter))]
    public DateOnly SlotDate { get; set; }
    [JsonConverter(typeof(TimeOnlyJsonConverter))]
    public TimeOnly StartTime { get; set; }
    [JsonConverter(typeof(TimeOnlyJsonConverter))]
    public TimeOnly EndTime { get; set; }
    public string ActivityTitle { get; set; } = string.Empty;
    public string VenueName { get; set; } = string.Empty;
    public double? Latitude { get; set; }
    public double? Longitude { get; set; }
    public int RadiusMeters { get; set; } = 1000;
    public bool IsConfirmed { get; set; }
    public int DisplayOrder { get; set; }
}

public class UpsertTentativeSlotDto
{
    public Guid? Id { get; set; }
    [JsonConverter(typeof(DateOnlyJsonConverter))]
    public DateOnly? SlotDate { get; set; }
    [JsonConverter(typeof(TimeOnlyJsonConverter))]
    public TimeOnly? StartTime { get; set; }
    [JsonConverter(typeof(TimeOnlyJsonConverter))]
    public TimeOnly? EndTime { get; set; }

    [Required]
    public string ActivityTitle { get; set; } = string.Empty;

    [Required]
    public string VenueName { get; set; } = string.Empty;

    public double? Latitude { get; set; }
    public double? Longitude { get; set; }
    public int RadiusMeters { get; set; } = 1000;
    public int DisplayOrder { get; set; }
}

public class SaveTentativeSlotsRequestDto
{
    public List<UpsertTentativeSlotDto> Slots { get; set; } = new();
}

public class ParseTentativeTextRequestDto
{
    public string? RawText { get; set; }
}

public class CohortCheckInsResponseDto
{
    public List<DailyCheckInDto> CheckIns { get; set; } = new();
    public List<ProgramTentativeSlotDto> GeofenceZones { get; set; } = new();
}
