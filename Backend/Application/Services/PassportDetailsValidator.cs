using System.Text.RegularExpressions;
using Application.DTOs;

namespace Application.Services;

/// <summary>Every passport field is mandatory. Errors are keyed by the JSON field name.</summary>
public static class PassportDetailsValidator
{
    private static readonly Regex NumberPattern = new("^[A-Za-z0-9]{6,12}$", RegexOptions.Compiled);

    public static Dictionary<string, string[]> Validate(UpdatePassportDto dto, DateTime today)
    {
        var errors = new Dictionary<string, string[]>();
        void Add(string field, string message) => errors[field] = new[] { message };

        if (string.IsNullOrWhiteSpace(dto.FirstName))
            Add("firstName", "First name is required.");
        if (string.IsNullOrWhiteSpace(dto.LastName))
            Add("lastName", "Last name is required.");

        if (string.IsNullOrWhiteSpace(dto.PassportNumber))
            Add("passportNumber", "Passport number is required.");
        else if (!NumberPattern.IsMatch(dto.PassportNumber.Trim()))
            Add("passportNumber", "Passport number must be 6 to 12 letters and digits.");

        if (string.IsNullOrWhiteSpace(dto.PassportNationality))
            Add("passportNationality", "Nationality is required.");

        if (dto.DateOfBirth == null)
            Add("dateOfBirth", "Date of birth is required.");
        else if (dto.DateOfBirth.Value.Date >= today || dto.DateOfBirth.Value.Year < 1900)
            Add("dateOfBirth", "Please enter a valid date of birth.");

        if (dto.PassportExpiry == null)
            Add("passportExpiry", "Expiry date is required.");
        else if (dto.PassportExpiry.Value.Date <= today)
            Add("passportExpiry", "This passport has expired. Please upload a valid passport.");

        if (string.IsNullOrWhiteSpace(dto.Sex))
            Add("sex", "Sex is required.");
        else if (dto.Sex.Trim().ToUpperInvariant() is not ("M" or "F" or "X"))
            Add("sex", "Please select a valid option.");

        return errors;
    }
}
