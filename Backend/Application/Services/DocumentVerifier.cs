using System.Text.RegularExpressions;
using Application.DTOs;
using Application.Interfaces;
using Azure;

namespace Application.Services;

public enum DocumentCategory
{
    LetterOfUndertaking,
    FlightTicket,
    TravelInsurance,
    UmGlobeForm
}

public enum DocumentCheckStatus
{
    Accepted,
    Mismatch,
    Unreadable,
    ServiceUnavailable
}

public sealed record DocumentCheckResult(DocumentCheckStatus Status, string Message)
{
    public bool IsAccepted => Status == DocumentCheckStatus.Accepted;
    public static readonly DocumentCheckResult Accepted = new(DocumentCheckStatus.Accepted, string.Empty);

    public static DocumentCheckResult FromFailure(OcrFailure failure) => failure == OcrFailure.Unreadable
        ? new(DocumentCheckStatus.Unreadable,
            "We could not read this document. Please upload a clear, complete copy that is not password-protected.")
        : new(DocumentCheckStatus.ServiceUnavailable,
            "Document verification is temporarily unavailable. Your file was not saved. Please try again in a few minutes.");
}

/// <summary>
/// Decides whether the text read from a document matches the type the student says it is.
/// To support new wording in a template, add its phrase to the matching profile below.
/// </summary>
public static class DocumentVerifier
{
    private const int StrongWeight = 3;
    private const int SupportingWeight = 1;
    private const int TitleBonus = 6;
    private const int TitleLineCount = 12;
    private const int TitleMaxWords = 10;
    private const int MinimumScore = 4;
    /// <summary>How far another type must lead before the document is treated as that other type.</summary>
    private const int ConflictMargin = 3;

    /// <param name="Label">Name shown to students, with its article.</param>
    /// <param name="Required">At least one must be present.</param>
    /// <param name="Titles">Phrases that settle the type when they appear in the heading.</param>
    private sealed record Profile(
        string Label, string[] Required, string[] Titles, string[] Strong, string[] Supporting);

    private static readonly Dictionary<DocumentCategory, Profile> Profiles = new()
    {
        [DocumentCategory.LetterOfUndertaking] = new(
            "a Letter of Undertaking",
            Required: new[] { "UNDERTAKING", "AKU JANJI", "AKUJANJI" },
            Titles: new[] { "LETTER OF UNDERTAKING", "STUDENT UNDERTAKING", "UNDERTAKING LETTER", "AKU JANJI", "AKUJANJI" },
            Strong: new[] { "LETTER OF UNDERTAKING", "STUDENT UNDERTAKING", "UNDERTAKING LETTER", "AKU JANJI", "AKUJANJI" },
            Supporting: new[] { "UNDERTAKE", "HEREBY", "DECLARE", "INDEMNIFY", "AGREE", "SIGNATURE", "WITNESS", "TANDATANGAN", "BERJANJI" }),
        [DocumentCategory.FlightTicket] = new(
            "a flight ticket",
            Required: new[] { "FLIGHT", "FLIGHTS", "AIRLINE", "AIRLINES", "AIRWAYS", "AIRASIA", "AIRPORT", "BOARDING PASS", "PENERBANGAN" },
            Titles: new[] { "E TICKET", "ETICKET", "ELECTRONIC TICKET", "BOARDING PASS", "ITINERARY RECEIPT", "FLIGHT ITINERARY" },
            Strong: new[] { "E TICKET", "ETICKET", "ELECTRONIC TICKET", "BOARDING PASS", "ITINERARY RECEIPT", "FLIGHT ITINERARY", "FLIGHT NUMBER", "FLIGHT NO", "AIRLINE PNR" },
            Supporting: new[] { "FLIGHT", "FLIGHTS", "AIRLINES", "AIRWAYS", "AIRASIA", "AIRPORT", "DEPARTURE", "DEPART", "ARRIVAL", "ARRIVE", "PNR", "BOOKING REFERENCE", "BOOKING CODE", "BOOKING NUMBER", "BAGGAGE", "TERMINAL", "PASSENGER", "PASSENGERS", "ITINERARY", "PENERBANGAN" }),
        [DocumentCategory.TravelInsurance] = new(
            "a travel insurance document",
            Required: new[] { "INSURANCE", "INSURED", "TAKAFUL", "INSURANS" },
            Titles: new[] { "TRAVEL INSURANCE", "CERTIFICATE OF INSURANCE", "INSURANCE CERTIFICATE", "INSURANCE POLICY", "TRAVEL TAKAFUL", "POLICY SCHEDULE" },
            Strong: new[] { "TRAVEL INSURANCE", "CERTIFICATE OF INSURANCE", "INSURANCE CERTIFICATE", "INSURANCE POLICY", "TRAVEL TAKAFUL", "POLICY SCHEDULE", "PERIOD OF INSURANCE", "SUM INSURED", "INSURED PERSON", "SCHEDULE OF BENEFITS" },
            Supporting: new[] { "INSURANCE", "INSURED", "INSURER", "POLICY", "POLICYHOLDER", "COVERAGE", "COVER", "PREMIUM", "TAKAFUL", "BENEFITS", "MEDICAL EXPENSES", "REPATRIATION", "INSURANS" }),
        [DocumentCategory.UmGlobeForm] = new(
            "the UMGlobe Mobility Form",
            Required: new[] { "UMGLOBE", "UM GLOBE", "MOBILITY FORM", "MOBILITY REGISTRATION", "MOBILITY APPLICATION", "MOBILITY PROGRAMME FORM", "MOBILITY PROGRAM FORM" },
            Titles: new[] { "MOBILITY FORM", "MOBILITY REGISTRATION", "MOBILITY APPLICATION", "MOBILITY PROGRAMME FORM", "MOBILITY PROGRAM FORM", "UMGLOBE FORM", "REGISTRATION FORM" },
            Strong: new[] { "UMGLOBE", "UM GLOBE", "MOBILITY FORM", "MOBILITY REGISTRATION", "MOBILITY APPLICATION", "MOBILITY PROGRAMME FORM", "MOBILITY PROGRAM FORM" },
            Supporting: new[] { "STUDENT MOBILITY", "OUTBOUND", "HOST UNIVERSITY", "HOST INSTITUTION", "MATRIC", "FACULTY", "PASSPORT", "APPLICANT", "PROGRAMME" })
    };

    private static readonly string[] TranscriptSignals =
    {
        "TRANSCRIPT", "EXAMINATION RESULT", "EXAMINATION RESULTS", "GPA", "CGPA", "PNG", "PNGK",
        "SEMESTER", "GRADE", "GRADES", "CREDIT", "CREDITS", "COURSE CODE", "KEPUTUSAN PEPERIKSAAN"
    };

    private static readonly string[] VisaSignals =
    {
        "VISA", "ENTRY PERMIT", "RESIDENCE PERMIT", "RESIDENCE CARD", "STUDENT PASS", "STUDENT PERMIT",
        "STUDY PERMIT", "CERTIFICATE OF ELIGIBILITY", "ELECTRONIC TRAVEL AUTHORISATION", "ELECTRONIC TRAVEL AUTHORIZATION", "PAS PELAJAR"
    };

    private static readonly Regex VisaMrzPattern = new(@"^V[A-Z<][A-Z<]{3}[A-Z0-9<]*<<", RegexOptions.Compiled);

    public static DocumentCheckResult Verify(DocumentCategory expected, IReadOnlyCollection<string> lines)
    {
        var text = Normalize(string.Join(' ', lines));
        if (string.IsNullOrWhiteSpace(text))
            return DocumentCheckResult.FromFailure(OcrFailure.Unreadable);

        // Only short lines near the top count as headings; body text may mention other documents by name.
        var headings = lines.Take(TitleLineCount)
            .Select(Normalize)
            .Where(line => line.Split(' ', StringSplitOptions.RemoveEmptyEntries).Length is > 0 and <= TitleMaxWords)
            .ToList();
        var scores = Profiles.ToDictionary(p => p.Key, p => Score(p.Value, text, headings));
        var ownScore = scores[expected];
        var closest = scores.Where(s => s.Key != expected).MaxBy(s => s.Value);
        var looksLikeAnother = closest.Value >= MinimumScore && closest.Value >= ownScore + ConflictMargin;

        if (ownScore >= MinimumScore && !looksLikeAnother)
            return DocumentCheckResult.Accepted;

        var expectedLabel = Profiles[expected].Label;
        return new(DocumentCheckStatus.Mismatch, looksLikeAnother
            ? $"This file appears to be {Profiles[closest.Key].Label}, not {expectedLabel}. Please upload the correct document."
            : $"This file does not appear to be {expectedLabel}. Please check the document and upload it again.");
    }

    public static DocumentCheckResult VerifyTranscript(string? text)
    {
        var normalized = Normalize(text);
        if (string.IsNullOrWhiteSpace(normalized))
            return DocumentCheckResult.FromFailure(OcrFailure.Unreadable);

        return TranscriptSignals.Count(signal => Contains(normalized, signal)) >= 3
            ? DocumentCheckResult.Accepted
            : new(DocumentCheckStatus.Mismatch,
                "This file does not appear to be an academic transcript. Please upload your official transcript or examination results.");
    }

    public static DocumentCheckResult VerifyVisa(IReadOnlyCollection<string> lines)
    {
        var normalized = Normalize(string.Join(' ', lines));
        if (string.IsNullOrWhiteSpace(normalized))
            return DocumentCheckResult.FromFailure(OcrFailure.Unreadable);

        var hasVisaMrz = lines.Any(line => VisaMrzPattern.IsMatch(
            Regex.Replace(line, @"\s+", string.Empty).ToUpperInvariant()));
        return hasVisaMrz || VisaSignals.Any(signal => Contains(normalized, signal))
            ? DocumentCheckResult.Accepted
            : new(DocumentCheckStatus.Mismatch,
                "This file does not appear to be a visa. Please upload your visa or entry permit.");
    }

    /// <summary>Reads the document and applies <paramref name="check"/>. Nothing is accepted when reading fails.</summary>
    public static async Task<DocumentCheckResult> ReadAndVerifyAsync(
        IOcrService ocr,
        Stream stream,
        string fileName,
        Func<IReadOnlyCollection<string>, DocumentCheckResult> check,
        ILogger logger)
    {
        try
        {
            return check(await ocr.ExtractLayoutLinesAsync(stream, fileName));
        }
        catch (Exception exception)
        {
            logger.LogError(exception, "Document verification could not read the uploaded file.");
            return DocumentCheckResult.FromFailure(ClassifyFailure(exception));
        }
    }

    /// <summary>A 400 or 413 from the OCR service means the file itself is at fault; anything else is an outage.</summary>
    public static OcrFailure ClassifyFailure(Exception exception) =>
        exception is RequestFailedException { Status: 400 or 413 }
            ? OcrFailure.Unreadable
            : OcrFailure.ServiceUnavailable;

    private static int Score(Profile profile, string text, IReadOnlyCollection<string> headings)
    {
        if (!profile.Required.Any(phrase => Contains(text, phrase)))
            return 0;

        return profile.Strong.Count(phrase => Contains(text, phrase)) * StrongWeight
            + profile.Supporting.Count(phrase => Contains(text, phrase)) * SupportingWeight
            + (profile.Titles.Any(phrase => headings.Any(heading => Contains(heading, phrase))) ? TitleBonus : 0);
    }

    // Text and phrases are both space-padded so "GPA" does not match inside "CGPA".
    private static bool Contains(string normalizedText, string phrase) =>
        normalizedText.Contains($" {phrase} ", StringComparison.Ordinal);

    private static string Normalize(string? text)
    {
        var collapsed = Regex.Replace((text ?? string.Empty).ToUpperInvariant(), @"[^\p{L}\p{N}]+", " ").Trim();
        return collapsed.Length == 0 ? string.Empty : $" {collapsed} ";
    }
}
