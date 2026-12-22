using Domain.Entities;

namespace Application.Interfaces;

public sealed record GeofenceEvaluationResult(
    ProgramTentativeSlot? MatchedSlot,
    bool IsOutOfBounds,
    double? DistanceFromVenueMeters);

public interface IGeofenceService
{
    double CalculateHaversineDistanceMeters(double lat1, double lon1, double lat2, double lon2);
    ProgramTentativeSlot? FindActiveSlot(IEnumerable<ProgramTentativeSlot> confirmedSlots, DateOnly date, TimeOnly time);
    GeofenceEvaluationResult EvaluateCheckIn(double? studentLatitude, double? studentLongitude, IEnumerable<ProgramTentativeSlot> confirmedSlots, DateOnly date, TimeOnly time);
}
