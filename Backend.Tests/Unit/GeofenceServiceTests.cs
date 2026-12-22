using Application.Services;
using Application.DTOs;
using Application.Converters;
using Domain.Entities;
using System.Text.Json;

namespace Backend.Tests.Unit;

public class GeofenceServiceTests
{
    private readonly GeofenceService _service = new();

    [Theory]
    [InlineData("\"08:00\"", 8, 0, 0)]
    [InlineData("\"08:00:00\"", 8, 0, 0)]
    public void UpsertTentativeSlotDto_DeserializesLenientTimeValues(
        string jsonTime,
        int hour,
        int minute,
        int second)
    {
        var options = new JsonSerializerOptions
        {
            PropertyNameCaseInsensitive = true
        };
        options.Converters.Add(new TimeOnlyJsonConverter());
        var json = $$"""{"slotDate":"2026-12-13","startTime":{{jsonTime}},"endTime":"17:00:00","activityTitle":"Tour","venueName":"Museum"}""";

        var slot = JsonSerializer.Deserialize<UpsertTentativeSlotDto>(json, options);

        Assert.NotNull(slot);
        Assert.Equal(new TimeOnly(hour, minute, second), slot.StartTime);
    }

    [Fact]
    public void TentativeScheduleParser_ParsesTableRowWithTextDate()
    {
        var slots = TentativeScheduleParser.ParseLines(
            Guid.NewGuid(),
            new[]
            {
                "Date | Time | Activity | Venue",
                "13 Dec 2026 | 08:00 - 12:00 | Campus Tour | Universiti Malaya"
            });

        var slot = Assert.Single(slots);
        Assert.Equal(new DateOnly(2026, 12, 13), slot.SlotDate);
        Assert.Equal(new TimeOnly(8, 0), slot.StartTime);
        Assert.Equal(new TimeOnly(12, 0), slot.EndTime);
        Assert.Equal("Campus Tour", slot.ActivityTitle);
        Assert.Equal("Universiti Malaya", slot.VenueName);
    }

    [Fact]
    public void CalculateHaversineDistanceMeters_ReturnsDistanceInMeters()
    {
        var distance = _service.CalculateHaversineDistanceMeters(0, 0, 0, 0.001);

        Assert.InRange(distance, 111.1, 111.3);
    }

    [Fact]
    public void FindActiveSlot_ReturnsOnlySlotContainingCurrentTime()
    {
        var date = new DateOnly(2026, 12, 10);
        var slots = new[]
        {
            NewSlot(date, new TimeOnly(9, 0), new TimeOnly(10, 0), true),
            NewSlot(date, new TimeOnly(10, 0), new TimeOnly(11, 0), true),
            NewSlot(date, new TimeOnly(9, 0), new TimeOnly(11, 0), false)
        };

        var active = _service.FindActiveSlot(slots, date, new TimeOnly(10, 30));
        var outside = _service.FindActiveSlot(slots, date, new TimeOnly(11, 1));

        Assert.Same(slots[1], active);
        Assert.Null(outside);
    }

    [Theory]
    [InlineData(0, 0, false)]
    [InlineData(0, 0.002, true)]
    public void EvaluateCheckIn_ClassifiesLocationAgainstRadius(
        double latitude,
        double longitude,
        bool expectedOutOfBounds)
    {
        var date = new DateOnly(2026, 12, 10);
        var slot = NewSlot(date, new TimeOnly(9, 0), new TimeOnly(10, 0), true);
        slot.Latitude = 0;
        slot.Longitude = 0;
        slot.RadiusMeters = 100;

        var result = _service.EvaluateCheckIn(
            latitude,
            longitude,
            new[] { slot },
            date,
            new TimeOnly(9, 30));

        Assert.Equal(expectedOutOfBounds, result.IsOutOfBounds);
        Assert.Equal(slot.Id, result.MatchedSlot?.Id);
        Assert.NotNull(result.DistanceFromVenueMeters);
    }

    private static ProgramTentativeSlot NewSlot(
        DateOnly date,
        TimeOnly start,
        TimeOnly end,
        bool confirmed) => new()
    {
        Id = Guid.NewGuid(),
        ProgramId = Guid.NewGuid(),
        SlotDate = date,
        StartTime = start,
        EndTime = end,
        ActivityTitle = "Activity",
        VenueName = "Venue",
        IsConfirmed = confirmed
    };
}
