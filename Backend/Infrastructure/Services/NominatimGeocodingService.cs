using System.Collections.Concurrent;
using System.Globalization;
using System.Text.Json;
using System.Text.RegularExpressions;
using Application.Interfaces;
using Microsoft.Extensions.Logging;

namespace Infrastructure.Services;

public class NominatimGeocodingService : IGeocodingService
{
    private const string NominatimUserAgent = "MobilityUM-FYP/1.0 (+https://github.com/aliphuz)";
    private static readonly TimeSpan MinRequestInterval = TimeSpan.FromMilliseconds(1100);
    private static readonly TimeSpan NegativeCacheDuration = TimeSpan.FromMinutes(10);
    private static readonly SemaphoreSlim SharedThrottleLock = new(1, 1);
    private static DateTimeOffset _sharedLastRequestUtc = DateTimeOffset.MinValue;
    private static readonly ConcurrentDictionary<string, CacheEntry> SharedCache = new(StringComparer.OrdinalIgnoreCase);

    // Scoped strictly to Universiti Malaya venues so outbound mobility programs in other countries are never steered to Malaysia.
    private static readonly Regex UniversitiMalayaRegex = new(
        @"\b(?:Universiti|University\s+of)\s+Malaya\b",
        RegexOptions.Compiled | RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);

    private static readonly Regex UniversitiMalayaSuffixRegex = new(
        @",\s*(?:Universiti|University\s+of)\s+Malaya\b",
        RegexOptions.Compiled | RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);

    private static readonly IReadOnlyDictionary<string, string[]> UmAliasOverrides =
        new Dictionary<string, string[]>(StringComparer.OrdinalIgnoreCase)
        {
            ["Faculty of Computer Science and Information Technology"] = new[]
            {
                "FSKTM, Kuala Lumpur, Malaysia",
                "Fakulti Sains Komputer, Kuala Lumpur, Malaysia"
            },
            ["Faculty of Computer Science & Information Technology"] = new[]
            {
                "FSKTM, Kuala Lumpur, Malaysia",
                "Fakulti Sains Komputer, Kuala Lumpur, Malaysia"
            },
            ["Fakulti Sains Komputer dan Teknologi Maklumat"] = new[]
            {
                "FSKTM, Kuala Lumpur, Malaysia",
                "Fakulti Sains Komputer, Kuala Lumpur, Malaysia"
            },
            ["Fakulti Sains Komputer & Teknologi Maklumat"] = new[]
            {
                "FSKTM, Kuala Lumpur, Malaysia",
                "Fakulti Sains Komputer, Kuala Lumpur, Malaysia"
            },
            ["Universiti Malaya Main Library"] = new[]
            {
                "Perpustakaan Utama, Kuala Lumpur, Malaysia",
                "Perpustakaan Utama, Kuala Lumpur"
            },
            ["University of Malaya Main Library"] = new[]
            {
                "Perpustakaan Utama, Kuala Lumpur, Malaysia",
                "Perpustakaan Utama, Kuala Lumpur"
            },
            ["UM Main Library"] = new[]
            {
                "Perpustakaan Utama, Kuala Lumpur, Malaysia",
                "Perpustakaan Utama, Kuala Lumpur"
            },
            ["Main Library"] = new[]
            {
                "Perpustakaan Utama, Kuala Lumpur, Malaysia",
                "Perpustakaan Utama, Kuala Lumpur"
            }
        };

    private sealed record CacheEntry(double? Latitude, double? Longitude, DateTimeOffset? ExpiresAtUtc);

    private readonly HttpClient _httpClient;
    private readonly ILogger<NominatimGeocodingService> _logger;
    private readonly TimeProvider _timeProvider;
    private readonly TimeSpan _minRequestInterval;
    private readonly TimeSpan _negativeCacheDuration;
    private readonly ConcurrentDictionary<string, CacheEntry> _cache;
    private readonly SemaphoreSlim _throttleLock;
    private readonly bool _useSharedState;
    private DateTimeOffset _instanceLastRequestUtc = DateTimeOffset.MinValue;

    public NominatimGeocodingService(HttpClient httpClient, ILogger<NominatimGeocodingService> logger)
        : this(httpClient, logger, TimeProvider.System, MinRequestInterval, NegativeCacheDuration, useSharedState: true)
    {
    }

    internal NominatimGeocodingService(
        HttpClient httpClient,
        ILogger<NominatimGeocodingService> logger,
        TimeProvider timeProvider,
        TimeSpan minRequestInterval,
        TimeSpan negativeCacheDuration,
        bool useSharedState = false)
    {
        _httpClient = httpClient;
        _logger = logger;
        _timeProvider = timeProvider;
        _minRequestInterval = minRequestInterval;
        _negativeCacheDuration = negativeCacheDuration;
        _useSharedState = useSharedState;
        _cache = useSharedState
            ? SharedCache
            : new ConcurrentDictionary<string, CacheEntry>(StringComparer.OrdinalIgnoreCase);
        _throttleLock = useSharedState ? SharedThrottleLock : new SemaphoreSlim(1, 1);
    }

    public async Task<(double? Latitude, double? Longitude)> GeocodeVenueAsync(
        string venueName,
        string? countryHint = null,
        CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(venueName))
            return (null, null);

        var primaryQuery = venueName.Trim();
        var candidates = BuildCandidateQueries(primaryQuery, countryHint);
        for (var i = 0; i < candidates.Count; i++)
        {
            var candidate = candidates[i];
            var result = await QueryWithCacheAsync(candidate, cancellationToken);
            if (result.Latitude.HasValue && result.Longitude.HasValue)
            {
                if (i > 0)
                {
                    _logger.LogInformation(
                        "Nominatim geocoding resolved venue '{VenueName}' using fallback candidate '{Candidate}' (attempt {Attempt}/{Total}) -> ({Latitude}, {Longitude})",
                        venueName,
                        candidate,
                        i + 1,
                        candidates.Count,
                        result.Latitude.Value,
                        result.Longitude.Value);
                }

                return result;
            }
        }

        _logger.LogWarning(
            "Nominatim geocoding exhausted all candidates for venue '{VenueName}'. Candidates: {Candidates}",
            venueName,
            string.Join(" | ", candidates));
        return (null, null);
    }

    private DateTimeOffset GetLastRequestUtc() =>
        _useSharedState ? _sharedLastRequestUtc : _instanceLastRequestUtc;

    private void SetLastRequestUtc(DateTimeOffset value)
    {
        if (_useSharedState)
            _sharedLastRequestUtc = value;
        else
            _instanceLastRequestUtc = value;
    }

    private async Task<(double? Latitude, double? Longitude)> QueryWithCacheAsync(
        string query,
        CancellationToken cancellationToken)
    {
        var now = _timeProvider.GetUtcNow();
        if (_cache.TryGetValue(query, out var cached))
        {
            if (!cached.ExpiresAtUtc.HasValue || cached.ExpiresAtUtc.Value > now)
                return (cached.Latitude, cached.Longitude);

            _cache.TryRemove(query, out _);
        }

        await _throttleLock.WaitAsync(cancellationToken);
        try
        {
            now = _timeProvider.GetUtcNow();
            if (_cache.TryGetValue(query, out cached))
            {
                if (!cached.ExpiresAtUtc.HasValue || cached.ExpiresAtUtc.Value > now)
                    return (cached.Latitude, cached.Longitude);

                _cache.TryRemove(query, out _);
            }

            var elapsed = now - GetLastRequestUtc();
            if (elapsed < _minRequestInterval)
            {
                await Task.Delay(_minRequestInterval - elapsed, cancellationToken);
            }

            var url = $"https://nominatim.openstreetmap.org/search?format=json&limit=1&q={Uri.EscapeDataString(query)}";
            using var request = new HttpRequestMessage(HttpMethod.Get, url);
            request.Headers.TryAddWithoutValidation("User-Agent", NominatimUserAgent);
            request.Headers.TryAddWithoutValidation("Accept", "application/json");

            HttpResponseMessage response;
            try
            {
                response = await _httpClient.SendAsync(request, cancellationToken);
            }
            finally
            {
                SetLastRequestUtc(_timeProvider.GetUtcNow());
            }

            using (response)
            {
                if (!response.IsSuccessStatusCode)
                {
                    _logger.LogWarning("Nominatim geocoding returned {StatusCode} for query '{Query}'", response.StatusCode, query);
                    return (null, null);
                }

                await using var stream = await response.Content.ReadAsStreamAsync(cancellationToken);
                using var document = await JsonDocument.ParseAsync(stream, cancellationToken: cancellationToken);
                if (document.RootElement.ValueKind != JsonValueKind.Array)
                {
                    _logger.LogWarning("Nominatim geocoding returned invalid JSON for query '{Query}'", query);
                    return (null, null);
                }
                if (document.RootElement.GetArrayLength() == 0)
                {
                    _logger.LogWarning("Nominatim geocoding returned [] for query '{Query}'", query);
                    _cache[query] = new CacheEntry(null, null, _timeProvider.GetUtcNow().Add(_negativeCacheDuration));
                    return (null, null);
                }

                var first = document.RootElement[0];
                if (first.TryGetProperty("lat", out var latProp) &&
                    first.TryGetProperty("lon", out var lonProp) &&
                    double.TryParse(latProp.GetString(), NumberStyles.Float, CultureInfo.InvariantCulture, out var lat) &&
                    double.TryParse(lonProp.GetString(), NumberStyles.Float, CultureInfo.InvariantCulture, out var lon))
                {
                    var coords = ((double?)lat, (double?)lon);
                    _cache[query] = new CacheEntry(coords.Item1, coords.Item2, null);
                    return coords;
                }

                _logger.LogWarning("Nominatim geocoding could not parse lat/lon for query '{Query}'", query);
                return (null, null);
            }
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
            _throttleLock.Release();
        }
    }

    internal static IReadOnlyList<string> BuildCandidateQueries(string primary, string? countryHint)
    {
        var candidates = new List<string>();
        var seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        var country = countryHint?.Trim();

        void Add(string? query)
        {
            if (candidates.Count >= 5 || string.IsNullOrWhiteSpace(query))
                return;

            var trimmed = query.Trim();
            if (trimmed.Length > 0 && seen.Add(trimmed))
                candidates.Add(trimmed);
        }

        void AddRange(IEnumerable<string> queries)
        {
            foreach (var query in queries)
                Add(query);
        }

        Add(primary);

        var commaIndex = primary.IndexOf(',');
        var segment = commaIndex >= 0 ? primary[..commaIndex].Trim() : primary;
        var isUmVenue = UniversitiMalayaRegex.IsMatch(primary) ||
                        segment.Equals("UM Main Library", StringComparison.OrdinalIgnoreCase);

        if (isUmVenue)
        {
            // Try confirmed OSM-compatible aliases first (e.g., UM's Main Library and FSKTM).
            if (UmAliasOverrides.TryGetValue(primary, out var fullAliases))
                AddRange(fullAliases);
            if (segment != primary && UmAliasOverrides.TryGetValue(segment, out var segmentAliases))
                AddRange(segmentAliases);

            // Nominatim indexes UM buildings under Kuala Lumpur/Bangsar rather than ", Universiti Malaya".
            if (UniversitiMalayaSuffixRegex.IsMatch(primary))
            {
                Add(UniversitiMalayaSuffixRegex.Replace(primary, ", Kuala Lumpur, Malaysia"));
            }
        }

        var normalizedVariant = GetAndVariant(primary);
        if (normalizedVariant != primary)
            Add(normalizedVariant);

        if (!string.IsNullOrEmpty(country) &&
            !primary.Contains(country, StringComparison.OrdinalIgnoreCase))
        {
            Add($"{primary}, {country}");
        }

        if (commaIndex >= 0)
        {
            var segmentVariant = GetAndVariant(segment);
            if (!string.IsNullOrEmpty(country))
            {
                Add(segmentVariant != segment
                    ? $"{segmentVariant}, {country}"
                    : $"{segment}, {country}");
                Add($"{segment}, {country}");
            }
            else if (!isUmVenue)
            {
                Add(segment);
                Add(segmentVariant);
            }
        }

        return candidates;
    }

    private static string GetAndVariant(string value)
    {
        var andMatch = Regex.Match(value, @"\s+and\s+", RegexOptions.IgnoreCase);
        if (andMatch.Success)
            return Regex.Replace(value, @"\s+and\s+", " & ", RegexOptions.IgnoreCase).Trim();

        if (value.Contains('&'))
            return Regex.Replace(value, @"\s*&\s*", " and ", RegexOptions.IgnoreCase).Trim();

        return value;
    }
}
