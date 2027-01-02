using System.Text.Json.Serialization;

namespace Application.DTOs;

public class PassportOcrResultDto
{
    public bool IsSuccess { get; set; }
    public string ErrorMessage { get; set; } = string.Empty;
    public string? FirstName { get; set; }
    public string? LastName { get; set; }
    public string? DocumentNumber { get; set; }
    public string? DateOfBirth { get; set; }
    public string? ExpiryDate { get; set; }
    public string? Country { get; set; }
    public string? Nationality { get; set; }
    public string? Sex { get; set; }

    [JsonIgnore] public bool IsPassport { get; set; }
    [JsonIgnore] public OcrFailure Failure { get; set; }
}
