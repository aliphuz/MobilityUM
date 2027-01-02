using Application.DTOs;
using Application.Interfaces;
using Application.Services;
using Azure;
using Azure.AI.FormRecognizer.DocumentAnalysis;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;
using System.Globalization;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace Infrastructure.Services;

public class OcrService : IOcrService
{
    private static readonly string[] PassportDateFormats =
    {
        "dd MMM yyyy",
        "yyyy-MM-dd",
        "yyMMdd"
    };

    private static readonly Regex PassportMrzNamePattern = new(
        @"^P<MYS(?<name>[A-Z<]+)$",
        RegexOptions.Compiled | RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
    private static readonly Regex PassportMrzLinePattern = new(
        @"^P[A-Z<][A-Z]{3}[A-Z<]*<<",
        RegexOptions.Compiled | RegexOptions.CultureInvariant);
    private static readonly Regex PassportWordPattern = new(
        @"\bPAS(?:S)?PORT\b",
        RegexOptions.Compiled | RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
    private static readonly Regex PassportMrzDataPattern = new(
        @"^(?<number>[A-Z0-9<]{9})[A-Z0-9](?<country>[A-Z]{3})(?<dob>\d{6})\d(?<sex>[MF])(?<expiry>\d{6})\d",
        RegexOptions.Compiled | RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
    private static readonly Regex PassportMrzNumberPattern = new(
        @"^(?<number>[A-Z0-9<]{9})[A-Z0-9]MYS",
        RegexOptions.Compiled | RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
    private static readonly Regex SemesterHeaderPattern = new(
        @"Examination\s+Result\s+for\s+Semester\s+(?<semester>\d+)\s*,\s*Session\s+(?<session>\d{4}/\d{4})",
        RegexOptions.Compiled | RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
    private static readonly Regex GpaPattern = new(
        @"\bGPA\s*:\s*(?<value>[0-4]\.\d{2})\b",
        RegexOptions.Compiled | RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
    private static readonly Regex CgpaPattern = new(
        @"\bCGPA\s*[:\s]*?(?<value>[0-4]\.\d{2})\b",
        RegexOptions.Compiled | RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);

    private readonly DocumentAnalysisClient? _client;
    private readonly ILogger<OcrService>? _logger;

    public OcrService()
    {
        _client = null;
        _logger = null;
    }

    public OcrService(DocumentAnalysisClient client, ILogger<OcrService> logger)
    {
        _client = client;
        _logger = logger;
    }

    public OcrService(IConfiguration config, ILogger<OcrService> logger)
    {
        var endpoint = config["Azure:FormRecognizer:Endpoint"];
        var apiKey = config["Azure:FormRecognizer:ApiKey"]
            ?? config["Azure:FormRecognizer:Key"];

        if (!Uri.TryCreate(endpoint, UriKind.Absolute, out var endpointUri) ||
            string.IsNullOrWhiteSpace(apiKey) ||
            apiKey.Equals("SET_IN_USER_SECRETS", StringComparison.OrdinalIgnoreCase))
        {
            throw new InvalidOperationException(
                "Azure Document Intelligence endpoint and key must be configured.");
        }

        _client = new DocumentAnalysisClient(endpointUri, new AzureKeyCredential(apiKey));
        _logger = logger;
    }

    public async Task<PassportOcrResultDto> AnalyzePassportAsync(Stream fileStream)
    {
        if (_client == null)
            throw new InvalidOperationException("Azure Document Intelligence client is not initialized.");

        var parsed = new PassportOcrResultDto();

        try
        {
            if (fileStream.CanSeek)
            {
                fileStream.Position = 0;
            }

            var operation = await _client.AnalyzeDocumentAsync(
                WaitUntil.Completed,
                "prebuilt-idDocument",
                fileStream);
            var result = operation.Value;
            var document = result.Documents.FirstOrDefault();

            var firstNameField = document is null ? null : GetField(document, "FirstName");
            var lastNameField = document is null ? null : GetField(document, "LastName");
            var lines = result.Pages
                .SelectMany(page => page.Lines)
                .Select(line => line.Content)
                .ToList();

            parsed = ParsePassportLines(
                lines,
                firstNameField,
                lastNameField,
                document is null ? null : GetField(document, "DocumentNumber"),
                document is null ? null : GetField(document, "DateOfBirth"),
                document is null ? null : GetField(document, "DateOfExpiration"),
                document is null ? null : GetField(document, "CountryRegion"),
                document is null ? null : GetField(document, "Sex"));
            parsed.IsPassport = IsPassportDocument(document?.DocumentType, parsed.DocumentNumber, lines);

            _logger?.LogInformation(
                "Passport OCR completed. Success: {IsSuccess}",
                parsed.IsSuccess);
        }
        catch (Exception exception)
        {
            parsed.IsSuccess = false;
            parsed.Failure = DocumentVerifier.ClassifyFailure(exception);
            parsed.ErrorMessage = "The document could not be read.";
            _logger?.LogError(exception, "OCR Execution Failed");
        }

        return parsed;
    }

    public async Task<OcrResult> ExtractPassportDataAsync(
        Stream fileStream, string contentType)
    {
        _ = contentType;
        var parsed = await AnalyzePassportAsync(fileStream);

        return new OcrResult
        {
            FirstName = parsed.FirstName,
            LastName = parsed.LastName,
            DocumentNumber = parsed.DocumentNumber,
            DateOfBirth = parsed.DateOfBirth,
            ExpiryDate = parsed.ExpiryDate,
            Nationality = parsed.Country,
            Sex = parsed.Sex,
            IsSuccess = parsed.IsSuccess,
            IsPassport = parsed.IsPassport,
            Failure = parsed.Failure,
            ErrorMessage = parsed.ErrorMessage,
            RawJson = JsonSerializer.Serialize(parsed)
        };
    }

    public async Task<(TranscriptOcrResultDto parsed, string rawJson)> AnalyzeTranscriptAsync(
        Stream stream)
    {
        if (_client == null)
            throw new InvalidOperationException("Azure Document Intelligence client is not initialized.");

        var parsed = new TranscriptOcrResultDto();

        try
        {
            if (stream.CanSeek)
            {
                stream.Position = 0;
            }

            var operation = await _client.AnalyzeDocumentAsync(
                WaitUntil.Completed,
                "prebuilt-layout",
                stream);
            var lines = operation.Value.Pages
                .SelectMany(page => page.Lines)
                .Select(line => line.Content)
                .ToList();
            var text = string.Join(" ", lines);
            parsed = ParseTranscriptText(text);
            parsed.SourceText = text;

            _logger?.LogInformation(
                "Transcript OCR completed. Success: {IsSuccess}, Session: {AcademicSession}, Semester: {Semester}",
                parsed.IsSuccess,
                parsed.AcademicSession,
                parsed.Semester);
        }
        catch (Exception exception)
        {
            parsed.IsSuccess = false;
            parsed.Failure = DocumentVerifier.ClassifyFailure(exception);
            parsed.ErrorMessage = "The document could not be read.";
            _logger?.LogError(exception, "OCR Execution Failed");
        }

        return (parsed, JsonSerializer.Serialize(parsed));
    }

    public async Task<IReadOnlyList<string>> ExtractLayoutLinesAsync(
        Stream fileStream,
        string? fileName = null)
    {
        _ = fileName;
        if (_client == null)
            throw new InvalidOperationException("Azure Document Intelligence client is not initialized.");

        if (fileStream.CanSeek)
            fileStream.Position = 0;

        var operation = await _client.AnalyzeDocumentAsync(
            WaitUntil.Completed,
            "prebuilt-layout",
            fileStream);

        var lines = new List<string>();
        var seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);

        if (!string.IsNullOrWhiteSpace(operation.Value.Content))
        {
            foreach (var contentLine in operation.Value.Content.Split(
                new[] { '\r', '\n' },
                StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries))
            {
                if (seen.Add(contentLine))
                    lines.Add(contentLine);
            }
        }

        foreach (var page in operation.Value.Pages)
        {
            foreach (var line in page.Lines)
            {
                if (seen.Add(line.Content))
                    lines.Add(line.Content);
            }
        }

        foreach (var table in operation.Value.Tables)
        {
            var rows = table.Cells
                .GroupBy(cell => cell.RowIndex)
                .OrderBy(group => group.Key)
                .Select(group => string.Join(
                    " | ",
                    group.OrderBy(cell => cell.ColumnIndex)
                        .Select(cell => Regex.Replace(cell.Content ?? string.Empty, @"\s+", " ").Trim())
                        .Where(content => !string.IsNullOrWhiteSpace(content))));

            foreach (var row in rows)
            {
                if (seen.Add(row))
                    lines.Add(row);
            }
        }

        return lines;
    }

    public static TranscriptOcrResultDto ParseTranscriptText(string text)
    {
        var parsed = new TranscriptOcrResultDto();
        var semesterMatches = SemesterHeaderPattern.Matches(text);

        var latestSemester = semesterMatches
            .Select(match => new
            {
                Match = match,
                StartYear = int.Parse(
                    match.Groups["session"].Value[..4],
                    CultureInfo.InvariantCulture),
                EndYear = int.Parse(
                    match.Groups["session"].Value[5..],
                    CultureInfo.InvariantCulture),
                Semester = int.Parse(
                    match.Groups["semester"].Value,
                    CultureInfo.InvariantCulture)
            })
            .OrderByDescending(item => item.StartYear)
            .ThenByDescending(item => item.EndYear)
            .ThenByDescending(item => item.Semester)
            .FirstOrDefault();

        if (latestSemester is null)
        {
            parsed.ErrorMessage = "No semester result block could be extracted.";
        }
        else
        {
            var match = latestSemester.Match;
            var blockStart = match.Index;
            var nextBlockIndex = semesterMatches
                .Cast<Match>()
                .Where(next => next.Index > blockStart)
                .Select(next => next.Index)
                .DefaultIfEmpty(text.Length)
                .Min();
            var block = text[blockStart..nextBlockIndex];

            parsed.Semester = match.Groups["semester"].Value;
            parsed.AcademicSession = match.Groups["session"].Value;
            parsed.Year = parsed.AcademicSession;

            if (TryParseScore(GpaPattern.Match(block), out var gpa))
                parsed.GPA = gpa;
            if (TryParseScore(CgpaPattern.Match(block), out var cgpa))
                parsed.CGPA = cgpa;

            parsed.Semesters.Add(new TranscriptSemesterDto
            {
                Year = parsed.AcademicSession,
                Semester = parsed.Semester,
                GPA = parsed.GPA
            });
            parsed.IsSuccess = true;
        }

        return parsed;
    }

    public static (string? FirstName, string? LastName) SplitMalaysianName(string? fullName)
    {
        SplitPassportName(fullName, out var firstName, out var lastName);
        return (firstName, lastName);
    }

    public static string? NormalizePassportSex(string? sex) => NormalizeSex(sex);
    public static string? ParsePassportDateValue(string? value) => ParsePassportDate(value);
    public static string? ParseMrzDateValue(string? value, bool isExpiry = false) => ParseMrzDate(value, isExpiry);

    /// <summary>
    /// A passport is recognised by its machine-readable zone. When that zone is unreadable, the OCR model must
    /// have classified the file as a passport, read a document number, and seen the word "passport" on the page.
    /// </summary>
    public static bool IsPassportDocument(
        string? documentType,
        string? documentNumber,
        IReadOnlyCollection<string> lines)
    {
        var hasPassportMrz = lines.Any(line => PassportMrzLinePattern.IsMatch(
            Regex.Replace(line, @"\s+", string.Empty).ToUpperInvariant()));
        if (hasPassportMrz)
            return true;

        return string.Equals(documentType, "idDocument.passport", StringComparison.OrdinalIgnoreCase)
            && !string.IsNullOrWhiteSpace(documentNumber)
            && lines.Any(line => PassportWordPattern.IsMatch(line));
    }

    public static PassportOcrResultDto ParsePassportLines(
        IReadOnlyCollection<string> lines,
        string? docFirstName = null,
        string? docLastName = null,
        string? docNumber = null,
        string? docDob = null,
        string? docExpiry = null,
        string? docCountry = null,
        string? docSex = null)
    {
        var parsed = new PassportOcrResultDto();
        var mrzLines = lines
            .Select(line => Regex.Replace(line, @"\s+", string.Empty).ToUpperInvariant())
            .ToList();
        var mrzName = mrzLines
            .Select(line => PassportMrzNamePattern.Match(line))
            .FirstOrDefault(match => match.Success)?
            .Groups["name"].Value;
        var mrzData = ParseMrzData(mrzLines);
        var mrzNumber = mrzLines
            .Select(line => PassportMrzNumberPattern.Match(line))
            .FirstOrDefault(match => match.Success)?
            .Groups["number"].Value;

        var fullName = CombineNameFields(docFirstName, docLastName);
        fullName = NormalizePassportName(fullName) ?? NormalizePassportName(mrzName);
        SplitPassportName(fullName, out var firstName, out var lastName);
        parsed.FirstName = firstName;
        parsed.LastName = lastName;

        parsed.DocumentNumber = FirstNonEmpty(
            docNumber,
            mrzNumber?.TrimEnd('<'),
            mrzData?.Groups["number"].Value.TrimEnd('<'));

        parsed.DateOfBirth = ParsePassportDate(docDob)
            ?? ParseMrzDate(mrzData?.Groups["dob"].Value, isExpiry: false);
        parsed.ExpiryDate = ParsePassportDate(docExpiry)
            ?? ParseMrzDate(mrzData?.Groups["expiry"].Value, isExpiry: true);

        parsed.Country = NormalizeCountry(
            FirstNonEmpty(docCountry, mrzData?.Groups["country"].Value));
        parsed.Nationality = parsed.Country;
        parsed.Sex = NormalizeSex(docSex)
            ?? NormalizeSex(mrzData?.Groups["sex"].Value);

        parsed.IsSuccess = parsed.FirstName is not null
            || parsed.LastName is not null
            || parsed.DocumentNumber is not null;
        if (!parsed.IsSuccess)
            parsed.ErrorMessage = "No passport fields could be extracted.";

        return parsed;
    }

    private static string? GetField(AnalyzedDocument document, string name)
    {
        return document.Fields.TryGetValue(name, out var field)
            ? NullIfWhiteSpace(field.Content)
            : null;
    }

    private static Match? ParseMrzData(IReadOnlyCollection<string> lines)
    {
        foreach (var line in lines)
        {
            var match = PassportMrzDataPattern.Match(line);
            if (match.Success)
                return match;
        }

        return null;
    }

    private static string? NormalizePassportName(string? name)
    {
        if (string.IsNullOrWhiteSpace(name))
            return null;

        var normalized = name.Replace('<', ' ');
        normalized = Regex.Replace(normalized, @"\s+", " ").Trim();
        return NullIfWhiteSpace(normalized);
    }

    private static string? CombineNameFields(string? firstName, string? lastName)
    {
        if (string.IsNullOrWhiteSpace(firstName))
            return lastName;
        if (string.IsNullOrWhiteSpace(lastName))
            return firstName;
        if (firstName.Contains(lastName, StringComparison.OrdinalIgnoreCase))
            return firstName;
        if (lastName.Contains(firstName, StringComparison.OrdinalIgnoreCase))
            return lastName;

        return $"{firstName} {lastName}";
    }

    private static void SplitPassportName(
        string? fullName, out string? firstName, out string? lastName)
    {
        firstName = null;
        lastName = null;

        if (string.IsNullOrWhiteSpace(fullName))
            return;

        var binMatch = Regex.Match(
            fullName,
            @"\b(BIN|BINTI)\b",
            RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
        if (binMatch.Success)
        {
            firstName = NullIfWhiteSpace(fullName[..binMatch.Index]);
            lastName = NullIfWhiteSpace(fullName[binMatch.Index..]);
            return;
        }

        var words = fullName.Split(' ', StringSplitOptions.RemoveEmptyEntries);
        if (words.Length == 1)
        {
            firstName = words[0];
            return;
        }

        firstName = string.Join(' ', words[..^1]);
        lastName = words[^1];
    }

    private static string? ParsePassportDate(string? value)
    {
        if (string.IsNullOrWhiteSpace(value))
            return null;

        if (!DateTime.TryParseExact(
                value.Trim(),
                PassportDateFormats,
                CultureInfo.InvariantCulture,
                DateTimeStyles.AllowWhiteSpaces,
                out var date))
        {
            return null;
        }

        return date.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
    }

    private static string? ParseMrzDate(string? value, bool isExpiry = false)
    {
        if (string.IsNullOrWhiteSpace(value) ||
            !DateTime.TryParseExact(
                value,
                "yyMMdd",
                CultureInfo.InvariantCulture,
                DateTimeStyles.None,
                out var date))
        {
            return null;
        }

        if (!isExpiry && date > DateTime.UtcNow.Date)
            date = date.AddYears(-100);

        return date.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
    }

    private static string? NormalizeCountry(string? country)
    {
        // Never assume a nationality: when it cannot be read, the student must enter it.
        if (string.IsNullOrWhiteSpace(country))
            return null;

        return country.Trim().Equals("MALAYSIA", StringComparison.OrdinalIgnoreCase)
            ? "MYS"
            : country.Trim().ToUpperInvariant();
    }

    private static string? NormalizeSex(string? sex)
    {
        if (string.IsNullOrWhiteSpace(sex))
            return null;

        return sex.Trim().ToUpperInvariant() switch
        {
            "L-M" or "L" or "M" or "MALE" => "M",
            "P-F" or "P" or "F" or "FEMALE" => "F",
            _ => null
        };
    }

    private static bool TryParseScore(Match match, out decimal score)
    {
        score = default;
        return match.Success && decimal.TryParse(
            match.Groups["value"].Value,
            NumberStyles.AllowDecimalPoint,
            CultureInfo.InvariantCulture,
            out score);
    }

    private static string? FirstNonEmpty(params string?[] values)
    {
        return values.FirstOrDefault(value => !string.IsNullOrWhiteSpace(value))?.Trim();
    }

    private static string? NullIfWhiteSpace(string? value)
    {
        return string.IsNullOrWhiteSpace(value) ? null : value.Trim();
    }
}
