namespace Application.Interfaces;

public interface IGeocodingService
{
    Task<(double? Latitude, double? Longitude)> GeocodeVenueAsync(
        string venueName,
        string? countryHint = null,
        CancellationToken cancellationToken = default);
}
