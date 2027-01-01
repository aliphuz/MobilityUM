using System.Globalization;
using System.Text.RegularExpressions;
using Application.DTOs;

namespace Application.Services;

public static class TentativeScheduleParser
{
    private static readonly string[] DateFormats =
    {
        "yyyy-MM-dd",
        "yyyy/MM/dd",
        "dd/MM/yyyy",
        "d/M/yyyy",
        "dd-MM-yyyy",
        "d-M-yyyy",
        "dd MMM yyyy",
        "d MMM yyyy",
        "dd MMMM yyyy",
        "d MMMM yyyy",
        "MMM d, yyyy",
        "MMMM d, yyyy",
        "MMM dd, yyyy",
        "MMMM dd, yyyy",
        "dd MMM, yyyy",
        "d MMM, yyyy"
    };

    private static readonly Regex DateExtractRegex = new(
        @"(?<date>\b\d{4}[-/]\d{1,2}[-/]\d{1,2}\b|\b\d{1,2}[-/]\d{1,2}[-/]\d{4}\b|\b\d{1,2}\s+(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?),?\s+\d{4}\b|\b(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+\d{1,2},?\s+\d{4}\b)",
        RegexOptions.Compiled | RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);

    private static readonly Regex TimeRangeRegex = new(
        @"(?<start>(?:\d{1,2}[:.]\d{2}(?:\s*[APap][Mm])?)|(?:\b\d{4}\b))\s*(?:-|–|—|to)\s*(?<end>(?:\d{1,2}[:.]\d{2}(?:\s*[APap][Mm])?)|(?:\b\d{4}\b))",
        RegexOptions.Compiled | RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);

    private static readonly Regex SingleTimeRegex = new(
        @"(?<start>\b\d{1,2}[:.]\d{2}\s*(?:[APap][Mm])?)\b",
        RegexOptions.Compiled | RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);

    private static readonly Regex VenueSuffixRegex = new(
        @"(?:\s+@\s*|\s+at\s+|\s*\|\s*|\s+Venue:\s*)(?<venue>[^|\[\]]+?)$",
        RegexOptions.Compiled | RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);

    private static readonly Regex BracketVenueRegex = new(
        @"[\[(](?<venue>[^)\]]+)[\])]\s*$",
        RegexOptions.Compiled | RegexOptions.CultureInvariant);

    public static IReadOnlyList<ProgramTentativeSlotDto> ParseLines(
        Guid programId,
        IEnumerable<string> rawLines,
        DateOnly? defaultDate = null,
        string? defaultVenue = null)
    {
        var results = new List<ProgramTentativeSlotDto>();
        var currentDate = defaultDate ?? DateOnly.FromDateTime(GetKualaLumpurNow());
        var displayOrder = 1;

        foreach (var rawLine in rawLines)
        {
            var line = NormalizeWhitespace(rawLine);
            if (string.IsNullOrWhiteSpace(line))
                continue;

            var extractedDate = TryExtractDate(line, out var dateMatchSpan);
            if (extractedDate.HasValue)
            {
                currentDate = extractedDate.Value;
            }

            if (IsHeaderRow(line))
                continue;

            var delimitedCells = SplitDelimitedRow(line);
            if (delimitedCells.Count >= 3)
            {
                if (TryParseDelimitedRow(
                    programId,
                    delimitedCells,
                    ref currentDate,
                    defaultVenue,
                    displayOrder,
                    out var rowSlot))
                {
                    results.Add(rowSlot);
                    displayOrder++;
                }
                continue;
            }

            // Free-text or single-line row: check for a time range or single time
            if (TryExtractTimeRange(line, out var startTime, out var endTime, out var timeSpanStart, out var timeSpanLength))
            {
                var remainder = RemoveSpan(line, timeSpanStart, timeSpanLength);
                if (extractedDate.HasValue && dateMatchSpan.Length > 0)
                {
                    // Re-locate date in remainder if it was at the start
                    var remDateMatch = DateExtractRegex.Match(remainder);
                    if (remDateMatch.Success)
                        remainder = RemoveSpan(remainder, remDateMatch.Index, remDateMatch.Length);
                }

                remainder = TrimSeparators(remainder);
                if (string.IsNullOrWhiteSpace(remainder))
                    continue;

                var (activity, venue) = SplitActivityAndVenue(remainder, defaultVenue);
                if (string.IsNullOrWhiteSpace(activity))
                    continue;

                results.Add(new ProgramTentativeSlotDto
                {
                    Id = Guid.Empty,
                    ProgramId = programId,
                    SlotDate = currentDate,
                    StartTime = startTime,
                    EndTime = endTime,
                    ActivityTitle = activity,
                    VenueName = venue,
                    RadiusMeters = 1000,
                    IsConfirmed = false,
                    DisplayOrder = displayOrder++
                });
            }
        }

        return results;
    }

    private static bool TryParseDelimitedRow(
        Guid programId,
        IReadOnlyList<string> cells,
        ref DateOnly currentDate,
        string? defaultVenue,
        int displayOrder,
        out ProgramTentativeSlotDto slot)
    {
        slot = null!;
        var working = cells.ToList();

        // Check if first cell has a date
        var firstDate = TryExtractDate(working[0], out _);
        if (firstDate.HasValue)
        {
            currentDate = firstDate.Value;
            working.RemoveAt(0);
        }

        if (working.Count < 2)
            return false;

        // Find time cell
        var timeIndex = working.FindIndex(c => TryExtractTimeRange(c, out _, out _, out _, out _));
        if (timeIndex < 0)
            return false;

        TryExtractTimeRange(working[timeIndex], out var startTime, out var endTime, out _, out _);
        working.RemoveAt(timeIndex);

        if (working.Count == 0)
            return false;

        string activity;
        string venue;
        if (working.Count >= 2)
        {
            activity = TrimSeparators(working[0]);
            venue = TrimSeparators(working[1]);
            if (string.IsNullOrWhiteSpace(venue))
                venue = string.IsNullOrWhiteSpace(defaultVenue) ? activity : defaultVenue.Trim();
        }
        else
        {
            (activity, venue) = SplitActivityAndVenue(working[0], defaultVenue);
        }

        if (string.IsNullOrWhiteSpace(activity))
            return false;

        slot = new ProgramTentativeSlotDto
        {
            Id = Guid.Empty,
            ProgramId = programId,
            SlotDate = currentDate,
            StartTime = startTime,
            EndTime = endTime,
            ActivityTitle = activity,
            VenueName = venue,
            RadiusMeters = 1000,
            IsConfirmed = false,
            DisplayOrder = displayOrder
        };
        return true;
    }

    private static List<string> SplitDelimitedRow(string line)
    {
        char[] delimiters = line.Contains('|') ? new[] { '|' }
            : line.Contains('\t') ? new[] { '\t' }
            : line.Contains(';') ? new[] { ';' }
            : Array.Empty<char>();

        if (delimiters.Length == 0)
            return new List<string>();

        return line.Split(delimiters, StringSplitOptions.TrimEntries)
            .Where(part => !string.IsNullOrWhiteSpace(part))
            .ToList();
    }

    private static bool IsHeaderRow(string line)
    {
        if (TryExtractTimeRange(line, out _, out _, out _, out _))
            return false;

        var lower = line.ToLowerInvariant();
        return (lower.Contains("activity") && lower.Contains("venue")) ||
               (lower.Contains("time") && (lower.Contains("activity") || lower.Contains("location") || lower.Contains("venue")));
    }

    private static DateOnly? TryExtractDate(string text, out (int Index, int Length) matchSpan)
    {
        matchSpan = (0, 0);
        var match = DateExtractRegex.Match(text);
        if (!match.Success)
            return null;

        var candidate = Regex.Replace(match.Groups["date"].Value.Trim(), @"\s+", " ");
        if (DateOnly.TryParseExact(candidate, DateFormats, CultureInfo.InvariantCulture, DateTimeStyles.AllowWhiteSpaces, out var parsed) ||
            DateOnly.TryParse(candidate, CultureInfo.InvariantCulture, DateTimeStyles.AllowWhiteSpaces, out parsed))
        {
            matchSpan = (match.Index, match.Length);
            return parsed;
        }

        return null;
    }

    private static bool TryExtractTimeRange(
        string text,
        out TimeOnly startTime,
        out TimeOnly endTime,
        out int spanStart,
        out int spanLength)
    {
        startTime = default;
        endTime = default;
        spanStart = 0;
        spanLength = 0;

        var rangeMatch = TimeRangeRegex.Match(text);
        if (rangeMatch.Success &&
            TryParseTimeToken(rangeMatch.Groups["start"].Value, out startTime) &&
            TryParseTimeToken(rangeMatch.Groups["end"].Value, out endTime))
        {
            if (endTime < startTime && endTime.Hour < 12 && !rangeMatch.Groups["end"].Value.Contains("am", StringComparison.OrdinalIgnoreCase))
            {
                endTime = endTime.AddHours(12);
            }
            if (endTime <= startTime)
            {
                endTime = startTime.AddHours(1);
            }

            spanStart = rangeMatch.Index;
            spanLength = rangeMatch.Length;
            return true;
        }

        var singleMatch = SingleTimeRegex.Match(text);
        if (singleMatch.Success && TryParseTimeToken(singleMatch.Groups["start"].Value, out startTime))
        {
            endTime = startTime.Hour >= 23 ? new TimeOnly(23, 59) : startTime.AddHours(1);
            spanStart = singleMatch.Index;
            spanLength = singleMatch.Length;
            return true;
        }

        return false;
    }

    private static bool TryParseTimeToken(string token, out TimeOnly time)
    {
        time = default;
        var cleaned = token.Trim().Replace('.', ':');
        if (Regex.IsMatch(cleaned, @"^\d{4}$"))
        {
            cleaned = $"{cleaned[..2]}:{cleaned[2..]}";
        }

        string[] formats = { "H:mm", "HH:mm", "h:mm tt", "hh:mm tt", "h:mmtt", "hh:mmtt" };
        return TimeOnly.TryParseExact(cleaned, formats, CultureInfo.InvariantCulture, DateTimeStyles.AllowWhiteSpaces, out time);
    }

    private static (string Activity, string Venue) SplitActivityAndVenue(string text, string? defaultVenue)
    {
        var bracketMatch = BracketVenueRegex.Match(text);
        if (bracketMatch.Success)
        {
            var activityPart = TrimSeparators(text[..bracketMatch.Index]);
            var venuePart = TrimSeparators(bracketMatch.Groups["venue"].Value);
            venuePart = Regex.Replace(venuePart, @"^Venue:\s*", string.Empty, RegexOptions.IgnoreCase);
            if (!string.IsNullOrWhiteSpace(activityPart) && !string.IsNullOrWhiteSpace(venuePart))
                return (activityPart, venuePart);
        }

        var suffixMatch = VenueSuffixRegex.Match(text);
        if (suffixMatch.Success)
        {
            var activityPart = TrimSeparators(text[..suffixMatch.Index]);
            var venuePart = TrimSeparators(suffixMatch.Groups["venue"].Value);
            if (!string.IsNullOrWhiteSpace(activityPart) && !string.IsNullOrWhiteSpace(venuePart))
                return (activityPart, venuePart);
        }

        var dashParts = text.Split(" - ", 2, StringSplitOptions.TrimEntries);
        if (dashParts.Length == 2 && !string.IsNullOrWhiteSpace(dashParts[0]) && !string.IsNullOrWhiteSpace(dashParts[1]))
        {
            return (dashParts[0], dashParts[1]);
        }

        var cleanedActivity = TrimSeparators(text);
        var fallbackVenue = !string.IsNullOrWhiteSpace(defaultVenue) ? defaultVenue.Trim() : cleanedActivity;
        return (cleanedActivity, fallbackVenue);
    }

    private static string NormalizeWhitespace(string? value) =>
        string.IsNullOrWhiteSpace(value)
            ? string.Empty
            : Regex.Replace(value.Trim(), @"[ \r]+", " ");

    private static string RemoveSpan(string input, int start, int length) =>
        (input[..start] + " " + input[(start + length)..]).Trim();

    private static string TrimSeparators(string input) =>
        input.Trim(' ', '-', '–', '—', '|', ':', ',', '\t');

    private static DateTime GetKualaLumpurNow()
    {
        try
        {
            var tz = TimeZoneInfo.FindSystemTimeZoneById("Asia/Kuala_Lumpur");
            return TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, tz);
        }
        catch (TimeZoneNotFoundException)
        {
            var tz = TimeZoneInfo.FindSystemTimeZoneById("Singapore Standard Time");
            return TimeZoneInfo.ConvertTimeFromUtc(DateTime.UtcNow, tz);
        }
    }
}
