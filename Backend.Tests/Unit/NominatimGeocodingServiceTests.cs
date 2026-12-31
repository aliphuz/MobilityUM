using System.Net;
using System.Text;
using Infrastructure.Services;
using Microsoft.Extensions.Logging;

namespace Backend.Tests.Unit;

public class NominatimGeocodingServiceTests
{
    private sealed class FakeTimeProvider : TimeProvider
    {
        private DateTimeOffset _utcNow;

        public FakeTimeProvider(DateTimeOffset startUtc)
        {
            _utcNow = startUtc;
        }

        public override DateTimeOffset GetUtcNow() => _utcNow;

        public void Advance(TimeSpan delta) => _utcNow = _utcNow.Add(delta);
    }

    private sealed class StubHttpMessageHandler : HttpMessageHandler
    {
        private readonly Func<HttpRequestMessage, HttpResponseMessage> _responder;
        public List<string> RequestedQueries { get; } = new();
        public List<string> UserAgents { get; } = new();

        public StubHttpMessageHandler(Func<HttpRequestMessage, HttpResponseMessage> responder)
        {
            _responder = responder;
        }

        protected override Task<HttpResponseMessage> SendAsync(
            HttpRequestMessage request,
            CancellationToken cancellationToken)
        {
            var query = ExtractQuery(request.RequestUri!);
            RequestedQueries.Add(query);
            UserAgents.Add(request.Headers.TryGetValues("User-Agent", out var values)
                ? string.Join(" ", values)
                : string.Empty);

            return Task.FromResult(_responder(request));
        }

        public static string ExtractQuery(Uri uri)
        {
            var queryString = uri.Query.TrimStart('?').Split('&', StringSplitOptions.RemoveEmptyEntries);
            foreach (var part in queryString)
            {
                var idx = part.IndexOf('=');
                if (idx > 0 && part[..idx] == "q")
                    return Uri.UnescapeDataString(part[(idx + 1)..]);
            }

            return string.Empty;
        }
    }

    private sealed class RecordingLogger<T> : ILogger<T>
    {
        public List<(LogLevel Level, string Message)> Entries { get; } = new();

        public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;

        public bool IsEnabled(LogLevel logLevel) => true;

        public void Log<TState>(
            LogLevel logLevel,
            EventId eventId,
            TState state,
            Exception? exception,
            Func<TState, Exception?, string> formatter)
        {
            Entries.Add((logLevel, formatter(state, exception)));
        }
    }

    private static HttpResponseMessage JsonResponse(string json, HttpStatusCode status = HttpStatusCode.OK) =>
        new(status)
        {
            Content = new StringContent(json, Encoding.UTF8, "application/json")
        };

    [Fact]
    public async Task GeocodeVenueAsync_FsktmUm_FallsBackToFsktmKualaLumpurAliasAndLogsMatch()
    {
        var handler = new StubHttpMessageHandler(req =>
        {
            var q = StubHttpMessageHandler.ExtractQuery(req.RequestUri!);
            if (string.Equals(q, "FSKTM, Kuala Lumpur, Malaysia", StringComparison.OrdinalIgnoreCase))
                return JsonResponse("""[{"lat":"3.1284225","lon":"101.6503388","display_name":"Falkulti Sains Komputer & Teknologi Maklumat"}]""");

            return JsonResponse("[]");
        });
        var logger = new RecordingLogger<NominatimGeocodingService>();
        var timeProvider = new FakeTimeProvider(new DateTimeOffset(2026, 12, 31, 12, 0, 0, TimeSpan.Zero));
        var service = new NominatimGeocodingService(
            new HttpClient(handler),
            logger,
            timeProvider,
            TimeSpan.Zero,
            TimeSpan.FromMinutes(10));

        var result = await service.GeocodeVenueAsync(
            "Faculty of Computer Science and Information Technology, Universiti Malaya",
            "Malaysia");

        Assert.Equal(3.1284225, result.Latitude);
        Assert.Equal(101.6503388, result.Longitude);
        Assert.Equal(
            new[]
            {
                "Faculty of Computer Science and Information Technology, Universiti Malaya",
                "FSKTM, Kuala Lumpur, Malaysia"
            },
            handler.RequestedQueries);
        Assert.All(handler.UserAgents, ua => Assert.Contains("MobilityUM-FYP/1.0", ua));
        Assert.Contains(logger.Entries, e => e.Level == LogLevel.Information && e.Message.Contains("FSKTM, Kuala Lumpur, Malaysia"));
    }

    [Fact]
    public async Task GeocodeVenueAsync_UmMainLibrary_UsesCommaQualifiedPerpustakaanUtamaAlias()
    {
        var handler = new StubHttpMessageHandler(req =>
        {
            var q = StubHttpMessageHandler.ExtractQuery(req.RequestUri!);
            if (string.Equals(q, "Perpustakaan Utama, Kuala Lumpur, Malaysia", StringComparison.OrdinalIgnoreCase))
                return JsonResponse("""[{"lat":"3.1203959","lon":"101.6540877"}]""");

            return JsonResponse("[]");
        });
        var service = new NominatimGeocodingService(
            new HttpClient(handler),
            new RecordingLogger<NominatimGeocodingService>(),
            new FakeTimeProvider(DateTimeOffset.UtcNow),
            TimeSpan.Zero,
            TimeSpan.FromMinutes(10));

        var result = await service.GeocodeVenueAsync(
            "Universiti Malaya Main Library, Kuala Lumpur",
            "Malaysia");

        Assert.Equal(3.1203959, result.Latitude);
        Assert.Equal(101.6540877, result.Longitude);
        Assert.Equal(
            new[]
            {
                "Universiti Malaya Main Library, Kuala Lumpur",
                "Perpustakaan Utama, Kuala Lumpur, Malaysia"
            },
            handler.RequestedQueries);
    }

    [Fact]
    public async Task GeocodeVenueAsync_DewanTunkuCanselorUm_NormalizesUmSuffixEvenWithoutCountryHint()
    {
        var handler = new StubHttpMessageHandler(req =>
        {
            var q = StubHttpMessageHandler.ExtractQuery(req.RequestUri!);
            if (string.Equals(q, "Dewan Tunku Canselor, Kuala Lumpur, Malaysia", StringComparison.OrdinalIgnoreCase))
                return JsonResponse("""[{"lat":"3.1214914","lon":"101.6565469"}]""");

            return JsonResponse("[]");
        });
        var service = new NominatimGeocodingService(
            new HttpClient(handler),
            new RecordingLogger<NominatimGeocodingService>(),
            new FakeTimeProvider(DateTimeOffset.UtcNow),
            TimeSpan.Zero,
            TimeSpan.FromMinutes(10));

        var result = await service.GeocodeVenueAsync(
            "Dewan Tunku Canselor, Universiti Malaya",
            countryHint: null);

        Assert.Equal(3.1214914, result.Latitude);
        Assert.Equal(101.6565469, result.Longitude);
        Assert.Equal(
            new[]
            {
                "Dewan Tunku Canselor, Universiti Malaya",
                "Dewan Tunku Canselor, Kuala Lumpur, Malaysia"
            },
            handler.RequestedQueries);
    }

    [Fact]
    public void BuildCandidateQueries_NonMalaysiaOutboundVenue_NeverForcesMalaysia()
    {
        var candidates = NominatimGeocodingService.BuildCandidateQueries(
            "Main Library, University of Tokyo",
            "Japan");

        Assert.Equal(
            new[]
            {
                "Main Library, University of Tokyo",
                "Main Library, University of Tokyo, Japan",
                "Main Library, Japan"
            },
            candidates);
        Assert.DoesNotContain(candidates, c => c.Contains("Malaysia", StringComparison.OrdinalIgnoreCase));
        Assert.DoesNotContain(candidates, c => c.Contains("Kuala Lumpur", StringComparison.OrdinalIgnoreCase));
    }

    [Fact]
    public async Task GeocodeVenueAsync_NegativeCacheExpiresAfterTtl()
    {
        var callCount = 0;
        var handler = new StubHttpMessageHandler(_ =>
        {
            callCount++;
            return callCount == 1
                ? JsonResponse("[]")
                : JsonResponse("""[{"lat":"35.6595","lon":"139.7004"}]""");
        });
        var timeProvider = new FakeTimeProvider(new DateTimeOffset(2026, 12, 31, 12, 0, 0, TimeSpan.Zero));
        var logger = new RecordingLogger<NominatimGeocodingService>();
        var service = new NominatimGeocodingService(
            new HttpClient(handler),
            logger,
            timeProvider,
            TimeSpan.Zero,
            TimeSpan.FromMinutes(10));

        // First call caches empty [] for 10 minutes.
        var first = await service.GeocodeVenueAsync("Shibuya Crossing", countryHint: null);
        Assert.Null(first.Latitude);
        Assert.Null(first.Longitude);
        Assert.Equal(1, callCount);

        // Within TTL, negative cache prevents another HTTP request.
        timeProvider.Advance(TimeSpan.FromMinutes(9));
        var cachedMiss = await service.GeocodeVenueAsync("Shibuya Crossing", countryHint: null);
        Assert.Null(cachedMiss.Latitude);
        Assert.Equal(1, callCount);

        // After TTL expires, service retries Nominatim and caches the positive result.
        timeProvider.Advance(TimeSpan.FromMinutes(2));
        var retryHit = await service.GeocodeVenueAsync("Shibuya Crossing", countryHint: null);
        Assert.Equal(35.6595, retryHit.Latitude);
        Assert.Equal(139.7004, retryHit.Longitude);
        Assert.Equal(2, callCount);

        // Positive result stays cached even well after TTL.
        timeProvider.Advance(TimeSpan.FromHours(24));
        var cachedHit = await service.GeocodeVenueAsync("Shibuya Crossing", countryHint: null);
        Assert.Equal(35.6595, cachedHit.Latitude);
        Assert.Equal(139.7004, cachedHit.Longitude);
        Assert.Equal(2, callCount);
    }

    [Fact]
    public async Task GeocodeVenueAsync_OperationCanceledException_IsRethrown()
    {
        var handler = new StubHttpMessageHandler(_ => throw new OperationCanceledException("canceled"));
        var service = new NominatimGeocodingService(
            new HttpClient(handler),
            new RecordingLogger<NominatimGeocodingService>(),
            new FakeTimeProvider(DateTimeOffset.UtcNow),
            TimeSpan.Zero,
            TimeSpan.FromMinutes(10));

        await Assert.ThrowsAsync<OperationCanceledException>(() =>
            service.GeocodeVenueAsync("KL Sentral, Kuala Lumpur", "Malaysia"));
    }

    [Fact]
    public async Task GeocodeVenueAsync_NonSuccessStatus_LogsWarningAndDoesNotThrow()
    {
        var handler = new StubHttpMessageHandler(_ => JsonResponse("too many requests", HttpStatusCode.TooManyRequests));
        var logger = new RecordingLogger<NominatimGeocodingService>();
        var service = new NominatimGeocodingService(
            new HttpClient(handler),
            logger,
            new FakeTimeProvider(DateTimeOffset.UtcNow),
            TimeSpan.Zero,
            TimeSpan.FromMinutes(10));

        var result = await service.GeocodeVenueAsync("KL Sentral", countryHint: null);

        Assert.Null(result.Latitude);
        Assert.Null(result.Longitude);
        Assert.Contains(logger.Entries, e => e.Level == LogLevel.Warning && e.Message.Contains("TooManyRequests"));
    }
}
