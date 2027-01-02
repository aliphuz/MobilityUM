using Microsoft.AspNetCore.Http;

namespace Application.Services;

public enum UploadKind
{
    /// <summary>PDF, JPG or PNG.</summary>
    Document,
    Pdf,
    /// <summary>JPG, PNG or WebP.</summary>
    Image,
    /// <summary>Formats accepted for programme schedules.</summary>
    Schedule
}

/// <summary>
/// Checks an uploaded file before it is read or stored. The browser-supplied content type is never trusted:
/// the type is taken from the extension and confirmed against the leading bytes of the file.
/// </summary>
public static class UploadValidator
{
    public const long Megabyte = 1024 * 1024;
    public const long DocumentMaxBytes = 10 * Megabyte;
    public const long ImageMaxBytes = 5 * Megabyte;

    private static readonly Dictionary<string, string> ContentTypes = new(StringComparer.OrdinalIgnoreCase)
    {
        [".pdf"] = "application/pdf",
        [".jpg"] = "image/jpeg",
        [".jpeg"] = "image/jpeg",
        [".png"] = "image/png",
        [".webp"] = "image/webp",
        [".tif"] = "image/tiff",
        [".tiff"] = "image/tiff",
        [".bmp"] = "image/bmp"
    };

    private static (string[] Extensions, string Label) Rules(UploadKind kind) => kind switch
    {
        UploadKind.Pdf => (new[] { ".pdf" }, "PDF"),
        UploadKind.Image => (new[] { ".jpg", ".jpeg", ".png", ".webp" }, "JPG, PNG or WebP"),
        UploadKind.Schedule => (new[] { ".pdf", ".jpg", ".jpeg", ".png", ".tif", ".tiff", ".bmp" }, "PDF, JPG, PNG, TIFF or BMP"),
        _ => (new[] { ".pdf", ".jpg", ".jpeg", ".png" }, "PDF, JPG or PNG")
    };

    /// <summary>Returns a user-facing error, or null when the file is acceptable.</summary>
    public static async Task<string?> ValidateAsync(IFormFile? file, UploadKind kind, long maxBytes)
    {
        if (file == null)
            return "Please select a file to upload.";
        if (file.Length == 0)
            return "The selected file is empty. Please choose another file.";
        if (file.Length > maxBytes)
            return $"The file exceeds the {maxBytes / Megabyte} MB limit. Please upload a smaller file.";

        var (extensions, label) = Rules(kind);
        var extension = Path.GetExtension(file.FileName);
        if (!extensions.Contains(extension, StringComparer.OrdinalIgnoreCase))
            return $"This file type is not supported. Please upload a {label} file.";

        var header = new byte[1024];
        int read;
        await using (var stream = file.OpenReadStream())
            read = await stream.ReadAtLeastAsync(header, header.Length, throwOnEndOfStream: false);

        return MatchesSignature(extension.ToLowerInvariant(), header.AsSpan(0, read))
            ? null
            : $"The file is damaged or is not a valid {extension.TrimStart('.').ToUpperInvariant()} file. Please upload the original document.";
    }

    /// <summary>The content type to store, derived from the validated extension.</summary>
    public static string ContentTypeFor(IFormFile file) =>
        ContentTypes.GetValueOrDefault(Path.GetExtension(file.FileName), "application/octet-stream");

    private static bool MatchesSignature(string extension, ReadOnlySpan<byte> header) => extension switch
    {
        // The PDF specification tolerates leading bytes before the marker.
        ".pdf" => header.IndexOf("%PDF-"u8) >= 0,
        ".jpg" or ".jpeg" => header.StartsWith(new byte[] { 0xFF, 0xD8, 0xFF }),
        ".png" => header.StartsWith(new byte[] { 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A }),
        ".webp" => header.Length >= 12 && header.StartsWith("RIFF"u8) && header.Slice(8, 4).SequenceEqual("WEBP"u8),
        ".tif" or ".tiff" => header.StartsWith(new byte[] { 0x49, 0x49, 0x2A, 0x00 }) ||
                             header.StartsWith(new byte[] { 0x4D, 0x4D, 0x00, 0x2A }),
        ".bmp" => header.StartsWith("BM"u8),
        _ => false
    };
}
