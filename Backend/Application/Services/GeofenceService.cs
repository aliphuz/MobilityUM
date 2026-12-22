using Application.Interfaces;
using Domain.Entities;

namespace Application.Services;

public class GeofenceService : IGeofenceService
{
    private const double EarthRadiusMeters = 6_371_000.0;

    public static double ComputeHaversineMeters(double lat1, double lon1, double lat2, double lon2)
    {
        var dLat = ToRadians(lat2 - lat1);
        var dLon = ToRadians(lon2 - lon1);

        var lat1Rad = ToRadians(lat1);
        var lat2Rad = ToRadians(lat2);

        var sinHalfLat = Math.Sin(dLat / 2.0);
        var sinHalfLon = Math.Sin(dLon / 2.0);

        var a = (sinHalfLat * sinHalfLat) +
                (Math.Cos(lat1Rad) * Math.Cos(lat2Rad) * sinHalfLon * sinHalfLon);
        var c = 2.0 * Math.Atan2(Math.Sqrt(a), Math.Sqrt(Math.Max(0.0, 1.0 - a)));

        return EarthRadiusMeters * c;
    }

    public static ProgramTentativeSlot? MatchActiveSlot(
        IEnumerable<ProgramTentativeSlot> confirmedSlots,
        DateOnly date,
        TimeOnly time)
    {
        var sameDaySlots = confirmedSlots
            .Where(s => s.IsConfirmed && s.SlotDate == date)
            .OrderBy(s => s.StartTime)
            .ThenBy(s => s.DisplayOrder)
            .ToList();

        if (sameDaySlots.Count == 0)
            return null;

        var activeSlot = sameDaySlots
            .FirstOrDefault(s => s.StartTime <= time && time <= s.EndTime);

        if (activeSlot != null)
            return activeSlot;

        return null;
    }

    public static GeofenceEvaluationResult Evaluate(
        double? studentLatitude,
        double? studentLongitude,
        IEnumerable<ProgramTentativeSlot> confirmedSlots,
        DateOnly date,
        TimeOnly time)
    {
        var matchedSlot = MatchActiveSlot(confirmedSlots, date, time);
        if (matchedSlot == null ||
            !studentLatitude.HasValue ||
            !studentLongitude.HasValue ||
            !matchedSlot.Latitude.HasValue ||
            !matchedSlot.Longitude.HasValue)
        {
            return new GeofenceEvaluationResult(matchedSlot, false, null);
        }

        var distance = ComputeHaversineMeters(
            studentLatitude.Value,
            studentLongitude.Value,
            matchedSlot.Latitude.Value,
            matchedSlot.Longitude.Value);

        var roundedDistance = Math.Round(distance, 2);
        var isOutOfBounds = distance > matchedSlot.RadiusMeters;

        return new GeofenceEvaluationResult(matchedSlot, isOutOfBounds, roundedDistance);
    }

    public double CalculateHaversineDistanceMeters(double lat1, double lon1, double lat2, double lon2) =>
        ComputeHaversineMeters(lat1, lon1, lat2, lon2);

    public ProgramTentativeSlot? FindActiveSlot(
        IEnumerable<ProgramTentativeSlot> confirmedSlots,
        DateOnly date,
        TimeOnly time) =>
        MatchActiveSlot(confirmedSlots, date, time);

    public GeofenceEvaluationResult EvaluateCheckIn(
        double? studentLatitude,
        double? studentLongitude,
        IEnumerable<ProgramTentativeSlot> confirmedSlots,
        DateOnly date,
        TimeOnly time) =>
        Evaluate(studentLatitude, studentLongitude, confirmedSlots, date, time);

    private static double ToRadians(double degrees) => degrees * (Math.PI / 180.0);

}
