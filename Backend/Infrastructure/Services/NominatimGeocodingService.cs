using System.Collections.Concurrent;
using System.Globalization;
using System.Text.Json;
using Application.Interfaces;
using Microsoft.Extensions.Logging;

namespace Infrastructure.Services;

public class NominatimGeocodingService : IGeocodingService
{
    private const string NominatimUserAgent = "MobilityUM-FYP/1.0";
    private static readonly TimeSpan MinRequestInterval = TimeSpan.FromMilliseconds(1100);
    private static readonly SemaphoreSlim ThrottleLock = new(1, 1);
    private static DateTime _lastRequestUtc = DateTime.MinValue;
    private static readonly ConcurrentDictionary<string, (double? Lat, double? Lon)> Cache = new(StringComparer.OrdinalIgnoreCase);

    private readonly HttpClient _httpClient;
    private readonly ILogger<NominatimGeocodingService> _logger;

    public NominatimGeocodingService(HttpClient httpClient, ILogger<NominatimGeocodingService> logger)
    {
        _httpClient = httpClient;
        _logger = logger;
    }

    public async Task<(double? Latitude, double? Longitude)> GeocodeVenueAsync(
        string venueName,
        string? countryHint = null,
        CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(venueName))
            return (null, null);

        var primaryQuery = venueName.Trim();
        var result = await QueryWithCacheAsync(primaryQuery, cancellationToken);
        if (result.Latitude.HasValue && result.Longitude.HasValue)
            return result;

        if (!string.IsNullOrWhiteSpace(countryHint) &&
            !primaryQuery.Contains(countryHint.Trim(), StringComparison.OrdinalIgnoreCase))
        {
            var qualifiedQuery = $"{primaryQuery}, {countryHint.Trim()}";
            return await QueryWithCacheAsync(qualifiedQuery, cancellationToken);
        }

        return (null, null);
    }

    private async Task<(double? Latitude, double? Longitude)> QueryWithCacheAsync(
        string query,
        CancellationToken cancellationToken)
    {
        if (Cache.TryGetValue(query, out var cached))
            return cached;

        await ThrottleLock.WaitAsync(cancellationToken);
        try
        {
            if (Cache.TryGetValue(query, out cached))
                return cached;

            var elapsed = DateTime.UtcNow - _lastRequestUtc;
            if (elapsed < MinRequestInterval)
            {
                await Task.Delay(MinRequestInterval - elapsed, cancellationToken);
            }

            var url = $"https://nominatim.openstreetmap.org/search?format=json&limit=1&q={Uri.EscapeDataString(query)}";
            using var request = new HttpRequestMessage(HttpMethod.Get, url);
            request.Headers.TryAddWithoutValidation("User-Agent", NominatimUserAgent);
            request.Headers.TryAddWithoutValidation("Accept", "application/json");

            _lastRequestUtc = DateTime.UtcNow;
            using var response = await _httpClient.SendAsync(request, cancellationToken);
            if (!response.IsSuccessStatusCode)
            {
                _logger.LogWarning("Nominatim geocoding returned {StatusCode} for query '{Query}'", response.StatusCode, query);
                return (null, null);
            }

            await using var stream = await response.Content.ReadAsStreamAsync(cancellationToken);
            using var document = await JsonDocument.ParseAsync(stream, cancellationToken: cancellationToken);
            if (document.RootElement.ValueKind != JsonValueKind.Array || document.RootElement.GetArrayLength() == 0)
            {
                Cache[query] = (null, null);
                return (null, null);
            }

            var first = document.RootElement[0];
            if (first.TryGetProperty("lat", out var latProp) &&
                first.TryGetProperty("lon", out var lonProp) &&
                double.TryParse(latProp.GetString(), NumberStyles.Float, CultureInfo.InvariantCulture, out var lat) &&
                double.TryParse(lonProp.GetString(), NumberStyles.Float, CultureInfo.InvariantCulture, out var lon))
            {
                var coords = ((double?)lat, (double?)lon);
                Cache[query] = coords;
                return coords;
            }

            return (null, null);
        }
        catch (OperationCanceledException)
        {
            throw;
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Nominatim geocoding failed for query '{Query}'", query);
            return (null, null);
        }
        finally
        {
            ThrottleLock.Release();
        }
    }
}
