namespace Application.Interfaces;

using Application.DTOs;

public class OcrResult
{
    public bool IsSuccess { get; set; }
    /// <summary>True when the file itself was recognised as a passport photo page.</summary>
    public bool IsPassport { get; set; }
    public OcrFailure Failure { get; set; }
    public string ErrorMessage { get; set; } = string.Empty;
    public string? FirstName { get; set; }
    public string? LastName { get; set; }
    public string? DocumentNumber { get; set; }
    public string? DateOfBirth { get; set; }
    public string? ExpiryDate { get; set; }
    public string? Nationality { get; set; }
    public string? Sex { get; set; }
    public string RawJson { get; set; } = string.Empty;
}

public interface IOcrService
{
    Task<PassportOcrResultDto> AnalyzePassportAsync(Stream fileStream);
    Task<OcrResult> ExtractPassportDataAsync(Stream fileStream, string contentType);
    Task<(TranscriptOcrResultDto parsed, string rawJson)> AnalyzeTranscriptAsync(Stream stream);
    Task<IReadOnlyList<string>> ExtractLayoutLinesAsync(Stream fileStream, string? fileName = null);
}