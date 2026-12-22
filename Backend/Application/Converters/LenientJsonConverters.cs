using System.Globalization;
using System.Text.Json;
using System.Text.Json.Serialization;

namespace Application.Converters;

public sealed class TimeOnlyJsonConverter : JsonConverter<TimeOnly>
{
    private static readonly string[] Formats =
    {
        "HH:mm",
        "H:mm",
        "HH:mm:ss",
        "H:mm:ss",
        "h:mm tt",
        "hh:mm tt"
    };

    public override TimeOnly Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
    {
        if (reader.TokenType == JsonTokenType.Null)
            throw new JsonException("Time is required and cannot be null.");

        if (reader.TokenType != JsonTokenType.String)
            throw new JsonException("Time must be a string in HH:mm or h:mm tt format.");

        var value = reader.GetString();
        if (string.IsNullOrWhiteSpace(value))
            throw new JsonException("Time is required.");

        if (TimeOnly.TryParseExact(value.Trim(), Formats, CultureInfo.InvariantCulture, DateTimeStyles.AllowWhiteSpaces, out var time))
            return time;

        throw new JsonException($"Invalid time '{value}'. Use HH:mm, HH:mm:ss, or h:mm tt.");
    }

    public override void Write(Utf8JsonWriter writer, TimeOnly value, JsonSerializerOptions options) =>
        writer.WriteStringValue(value.ToString("HH:mm:ss", CultureInfo.InvariantCulture));
}

public sealed class DateOnlyJsonConverter : JsonConverter<DateOnly>
{
    private static readonly string[] Formats =
    {
        "yyyy-MM-dd",
        "dd/MM/yyyy",
        "d/M/yyyy",
        "dd-MM-yyyy",
        "d-M-yyyy",
        "d MMM yyyy",
        "dd MMM yyyy"
    };

    public override DateOnly Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
    {
        if (reader.TokenType == JsonTokenType.Null)
            throw new JsonException("Date is required and cannot be null.");

        if (reader.TokenType != JsonTokenType.String)
            throw new JsonException("Date must be a string.");

        var value = reader.GetString();
        if (string.IsNullOrWhiteSpace(value))
            throw new JsonException("Date is required.");

        if (DateOnly.TryParseExact(value.Trim(), Formats, CultureInfo.InvariantCulture, DateTimeStyles.AllowWhiteSpaces, out var date))
            return date;

        throw new JsonException($"Invalid date '{value}'. Use yyyy-MM-dd, dd/MM/yyyy, dd-MM-yyyy, or d MMM yyyy.");
    }

    public override void Write(Utf8JsonWriter writer, DateOnly value, JsonSerializerOptions options) =>
        writer.WriteStringValue(value.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture));
}
