namespace Application.Interfaces;

public interface IBlobService
{
    Task<string> UploadAsync(Stream fileStream, string fileName, string contentType, string? folder = null);
    Task DeleteAsync(string fileName);
    Task<string?> GetPresignedUrlAsync(string? blobUrl, int expiryMinutes);
}
