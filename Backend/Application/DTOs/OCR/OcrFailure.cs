namespace Application.DTOs;

public enum OcrFailure
{
    None,
    /// <summary>The file cannot be read: damaged, password-protected or too large.</summary>
    Unreadable,
    /// <summary>The OCR provider could not be reached or is over quota.</summary>
    ServiceUnavailable
}
