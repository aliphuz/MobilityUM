using System;
using System.Globalization;
using System.Security.Claims;
using System.Text.Json;
using System.Threading.Tasks;
using Application.DTOs;
using Application.Interfaces;
using Application.Services;
using Domain.Entities;
using Infrastructure.Persistence;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace API.Controllers;

[ApiController]
[Route("api/profile")]
[Authorize(Roles = "Student")]
public class ProfileController : ControllerBase
{
    private readonly AppDbContext _db;
    private readonly IBlobService _blob;
    private readonly IOcrService _ocr;
    private readonly ILogger<ProfileController> _logger;

    public ProfileController(AppDbContext db, IBlobService blob, IOcrService ocr, ILogger<ProfileController> logger)
    {
        _db = db;
        _blob = blob;
        _ocr = ocr;
        _logger = logger;
    }

    private Guid CurrentUserId => Guid.Parse(
        User.FindFirstValue(ClaimTypes.NameIdentifier)!);

    // GET /api/profile
    [HttpGet]
    public async Task<IActionResult> Get()
    {
        var profile = await _db.StudentProfiles
            .FirstOrDefaultAsync(p => p.StudentId == CurrentUserId);

        if (profile == null)
            return Ok(new ExtendedStudentProfileDto());

        User? advisor = null;
        if (!string.IsNullOrEmpty(profile.AdvisorEmail))
        {
            advisor = await _db.Users
                .FirstOrDefaultAsync(u => u.Email.ToLower() == profile.AdvisorEmail.Trim().ToLower() && u.Role == Domain.Enums.UserRole.AcademicAdvisor);
        }

        TranscriptOcrResultDto? transcriptOcrData = null;
        if (profile.TranscriptOcrJson != null)
        {
            try
            {
                transcriptOcrData = JsonSerializer.Deserialize<TranscriptOcrResultDto>(profile.TranscriptOcrJson);
            }
            catch { }
        }

        PassportOcrResultDto? passportOcrData = null;
        if (profile.PassportOcrJson != null)
        {
            try
            {
                passportOcrData = JsonSerializer.Deserialize<PassportOcrResultDto>(profile.PassportOcrJson);
            }
            catch { }
        }

        var passportSas = await _blob.GetPresignedUrlAsync(profile.PassportBlobUrl, 60);
        var visaSas = await _blob.GetPresignedUrlAsync(profile.VisaBlobUrl, 60);
        var transcriptSas = await _blob.GetPresignedUrlAsync(profile.TranscriptBlobUrl, 60);
        var photoSas = await _blob.GetPresignedUrlAsync(profile.ProfilePhotoUrl, 60);

        return Ok(new ExtendedStudentProfileDto
        {
            MatricNumber = profile.MatricNumber,
            PhoneNumber = profile.PhoneNumber,
            Faculty = profile.Faculty,
            Programme = profile.Programme,
            CurrentYear = profile.CurrentYear,
            PassportNumber = profile.PassportNumber,
            PassportNationality = profile.PassportNationality,
            PassportExpiry = profile.PassportExpiry,
            PassportBlobUrl = passportSas,
            PassportUploaded = profile.PassportUploaded,
            VisaType = profile.VisaType,
            VisaExpiry = profile.VisaExpiry,
            VisaBlobUrl = visaSas,
            VisaUploaded = profile.VisaUploaded,
            TranscriptBlobUrl = transcriptSas,
            TranscriptUploaded = profile.TranscriptUploaded,
            ProfilePhotoUrl = photoSas,
            AdvisorEmail = profile.AdvisorEmail,
            AdvisorName = advisor?.FullName,
            AdvisorStatus = profile.AdvisorStatus.ToString(),
            TranscriptOcrData = transcriptOcrData,
            TranscriptOcrConfirmed = profile.TranscriptOcrConfirmed,
            PassportOcrConfirmed = profile.PassportOcrConfirmed,
            PassportOcrData = passportOcrData
        });
    }

    // PUT /api/profile — update basic info
    [HttpPut]
    public async Task<IActionResult> Update(UpdateProfileDto dto)
    {
        var profile = await _db.StudentProfiles
            .FirstOrDefaultAsync(p => p.StudentId == CurrentUserId);

        if (profile == null)
        {
            profile = new StudentProfile
            {
                Id = Guid.NewGuid(),
                StudentId = CurrentUserId
            };
            _db.StudentProfiles.Add(profile);
        }

        var advisorChanged = profile.AdvisorEmail != dto.AdvisorEmail;

        profile.MatricNumber = dto.MatricNumber;
        profile.PhoneNumber = dto.PhoneNumber;
        profile.Faculty = dto.Faculty;
        profile.Programme = dto.Programme;
        profile.CurrentYear = dto.CurrentYear;
        profile.AdvisorEmail = dto.AdvisorEmail;

        if (advisorChanged)
            profile.AdvisorStatus = Domain.Enums.AdvisorStatus.Pending;

        profile.UpdatedAt = DateTime.UtcNow;

        await _db.SaveChangesAsync();
        return Ok(new { message = "Profile updated." });
    }

    // POST /api/profile/photo — upload profile picture
    [HttpPost("photo")]
    [HttpPost("picture")]
    public async Task<IActionResult> UploadProfilePhoto(IFormFile? file)
    {
        var fileError = await UploadValidator.ValidateAsync(file, UploadKind.Image, UploadValidator.ImageMaxBytes);
        if (fileError != null)
            return this.InvalidFile(fileError);

        var profile = await GetOrCreateProfile();

        using var stream = file!.OpenReadStream();
        var blobUrl = await _blob.UploadAsync(stream, file.FileName, UploadValidator.ContentTypeFor(file));

        profile.ProfilePhotoUrl = blobUrl;
        profile.UpdatedAt = DateTime.UtcNow;

        await _db.SaveChangesAsync();
        var sasUrl = await _blob.GetPresignedUrlAsync(blobUrl, 60);

        return Ok(new { blobUrl = sasUrl, message = "Profile photo uploaded." });
    }

    // POST /api/profile/passport — verify, read and store a passport
    [HttpPost("passport")]
    public async Task<IActionResult> UploadPassport(IFormFile? file)
    {
        var fileError = await UploadValidator.ValidateAsync(file, UploadKind.Document, UploadValidator.DocumentMaxBytes);
        if (fileError != null)
            return this.InvalidFile(fileError);

        var bytes = await ReadAllBytesAsync(file!);
        var contentType = UploadValidator.ContentTypeFor(file!);

        // Verify before storing, so a rejected file never replaces a valid passport.
        OcrResult ocrResult;
        using (var ocrStream = new MemoryStream(bytes))
            ocrResult = await _ocr.ExtractPassportDataAsync(ocrStream, contentType);

        if (ocrResult.Failure != OcrFailure.None)
            return this.DocumentRejected(DocumentCheckResult.FromFailure(ocrResult.Failure));
        if (!ocrResult.IsPassport)
            return this.DocumentRejected(new DocumentCheckResult(
                DocumentCheckStatus.Mismatch,
                "This file does not appear to be a passport. Please upload a clear copy of your passport photo page, including the two lines of text at the bottom."));

        var profile = await GetOrCreateProfile();
        using var uploadStream = new MemoryStream(bytes);
        var blobUrl = await _blob.UploadAsync(uploadStream, file!.FileName, contentType);

        profile.PassportBlobUrl = blobUrl;
        profile.PassportUploaded = true;
        // Replace every value, so details from a previous passport cannot remain against the new file.
        profile.PassportNumber = ocrResult.DocumentNumber?.Trim();
        profile.PassportNationality = ocrResult.Nationality?.Trim();
        profile.PassportExpiry = TryParseOcrDate(ocrResult.ExpiryDate, out var expiry) ? expiry : null;

        profile.PassportOcrJson = string.IsNullOrWhiteSpace(ocrResult.RawJson) ? null : ocrResult.RawJson;
        profile.PassportOcrConfirmed = false;
        profile.UpdatedAt = DateTime.UtcNow;
        await _db.SaveChangesAsync();
        var sasUrl = await _blob.GetPresignedUrlAsync(blobUrl, 60);

        return Ok(new
        {
            passportBlobUrl = sasUrl,
            message = "Passport uploaded.",
            ocrData = new
            {
                isSuccess = ocrResult.IsSuccess,
                firstName = ocrResult.FirstName,
                lastName = ocrResult.LastName,
                documentNumber = ocrResult.DocumentNumber,
                dateOfBirth = ocrResult.DateOfBirth,
                expiryDate = ocrResult.ExpiryDate,
                countryRegion = ocrResult.Nationality,
                sex = ocrResult.Sex
            }
        });
    }

    private static bool TryParseOcrDate(string? dateString, out DateTime date)
    {
        date = default;
        if (string.IsNullOrWhiteSpace(dateString)) return false;

        var formats = new[]
        {
            "yyyy-MM-dd", "yyyy/MM/dd", "MM/dd/yyyy", "dd/MM/yyyy",
            "MM-dd-yyyy", "dd-MM-yyyy", "ddMMyyyy"
        };

        if (DateTime.TryParseExact(dateString, formats, CultureInfo.InvariantCulture,
            DateTimeStyles.AssumeUniversal | DateTimeStyles.AdjustToUniversal, out date))
        {
            return true;
        }

        return DateTime.TryParse(dateString, CultureInfo.InvariantCulture,
            DateTimeStyles.AssumeUniversal | DateTimeStyles.AdjustToUniversal, out date);
    }

    // PUT /api/profile/passport — save confirmed passport details
    [HttpPut("passport")]
    public async Task<IActionResult> UpdatePassport(UpdatePassportDto dto)
    {
        var profile = await GetOrCreateProfile();
        if (!profile.PassportUploaded)
            return BadRequest(new { message = "Please upload your passport before saving its details." });

        var errors = PassportDetailsValidator.Validate(dto, DateTime.UtcNow.Date);
        if (errors.Count > 0)
            return BadRequest(new
            {
                message = "Please complete all passport details correctly before saving.",
                errors
            });

        profile.PassportNumber = dto.PassportNumber!.Trim().ToUpperInvariant();
        profile.PassportNationality = dto.PassportNationality!.Trim().ToUpperInvariant();
        profile.PassportExpiry = dto.PassportExpiry!.Value.Date; // A calendar date: converting time zones would shift it by a day.
        profile.PassportOcrJson = JsonSerializer.Serialize(new PassportOcrResultDto
        {
            IsSuccess = true,
            FirstName = dto.FirstName!.Trim(),
            LastName = dto.LastName!.Trim(),
            DocumentNumber = profile.PassportNumber,
            DateOfBirth = dto.DateOfBirth!.Value.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
            ExpiryDate = dto.PassportExpiry.Value.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
            Country = profile.PassportNationality,
            Nationality = profile.PassportNationality,
            Sex = dto.Sex!.Trim().ToUpperInvariant()
        });
        profile.PassportOcrConfirmed = true;
        profile.UpdatedAt = DateTime.UtcNow;

        await _db.SaveChangesAsync();
        return Ok(new { message = "Passport details saved." });
    }

    // POST /api/profile/visa — verify and store a visa
    [HttpPost("visa")]
    public async Task<IActionResult> UploadVisa(IFormFile? file)
    {
        var fileError = await UploadValidator.ValidateAsync(file, UploadKind.Document, UploadValidator.DocumentMaxBytes);
        if (fileError != null)
            return this.InvalidFile(fileError);

        var bytes = await ReadAllBytesAsync(file!);
        using (var ocrStream = new MemoryStream(bytes))
        {
            var check = await DocumentVerifier.ReadAndVerifyAsync(
                _ocr, ocrStream, file!.FileName, DocumentVerifier.VerifyVisa, _logger);
            if (!check.IsAccepted)
                return this.DocumentRejected(check);
        }

        var profile = await GetOrCreateProfile();
        using var uploadStream = new MemoryStream(bytes);
        var blobUrl = await _blob.UploadAsync(uploadStream, file.FileName, UploadValidator.ContentTypeFor(file));

        // Details entered for a previous visa do not apply to the new file.
        profile.VisaType = null;
        profile.VisaExpiry = null;
        profile.VisaBlobUrl = blobUrl;
        profile.VisaUploaded = true;
        profile.UpdatedAt = DateTime.UtcNow;

        await _db.SaveChangesAsync();
        var sasUrl = await _blob.GetPresignedUrlAsync(blobUrl, 60);

        return Ok(new { blobUrl = sasUrl, message = "Visa uploaded." });
    }

    // PUT /api/profile/visa — save visa details
    [HttpPut("visa")]
    public async Task<IActionResult> UpdateVisa(UpdateVisaDto dto)
    {
        var profile = await GetOrCreateProfile();
        if (!profile.VisaUploaded)
            return BadRequest(new { message = "Please upload your visa before saving its details." });
        if (string.IsNullOrWhiteSpace(dto.VisaType))
            return BadRequest(new { message = "Visa type is required." });
        if (dto.VisaExpiry == null)
            return BadRequest(new { message = "Visa expiry date is required." });
        if (dto.VisaExpiry.Value.Date <= DateTime.UtcNow.Date)
            return BadRequest(new { message = "This visa has expired. Please upload a valid visa." });

        profile.VisaType = dto.VisaType.Trim();
        profile.VisaExpiry = dto.VisaExpiry.Value.Date;
        profile.UpdatedAt = DateTime.UtcNow;

        await _db.SaveChangesAsync();
        return Ok(new { message = "Visa details saved." });
    }

    // POST /api/profile/transcript — verify, read and store a transcript
    [HttpPost("transcript")]
    public async Task<IActionResult> UploadTranscript(IFormFile? file)
    {
        var fileError = await UploadValidator.ValidateAsync(file, UploadKind.Document, UploadValidator.DocumentMaxBytes);
        if (fileError != null)
            return this.InvalidFile(fileError);

        var bytes = await ReadAllBytesAsync(file!);
        TranscriptOcrResultDto parsedDto;
        string rawJson;
        using (var ocrStream = new MemoryStream(bytes))
            (parsedDto, rawJson) = await _ocr.AnalyzeTranscriptAsync(ocrStream);

        var check = parsedDto.Failure != OcrFailure.None
            ? DocumentCheckResult.FromFailure(parsedDto.Failure)
            : DocumentVerifier.VerifyTranscript(parsedDto.SourceText);
        if (!check.IsAccepted)
            return this.DocumentRejected(check);

        var profile = await GetOrCreateProfile();
        using var uploadStream = new MemoryStream(bytes);
        var blobUrl = await _blob.UploadAsync(uploadStream, file!.FileName, UploadValidator.ContentTypeFor(file));

        profile.TranscriptBlobUrl = blobUrl;
        profile.TranscriptUploaded = true;
        profile.TranscriptOcrJson = rawJson;
        profile.TranscriptOcrConfirmed = false;
        profile.UpdatedAt = DateTime.UtcNow;
        await _db.SaveChangesAsync();

        var sasUrl = await _blob.GetPresignedUrlAsync(blobUrl, 60);

        return Ok(new { transcriptBlobUrl = sasUrl, ocrData = parsedDto, message = "Transcript uploaded." });
    }

    // PUT /api/profile/transcript — confirm transcript OCR details
    [HttpPut("transcript")]
    public async Task<IActionResult> ConfirmTranscript(ConfirmTranscriptDto dto)
    {
        var profile = await GetOrCreateProfile();
        if (!profile.TranscriptUploaded)
            return BadRequest(new { message = "Please upload your transcript before saving its details." });
        if (string.IsNullOrWhiteSpace(dto.StudentName) || string.IsNullOrWhiteSpace(dto.MatricNumber))
            return BadRequest(new { message = "Student name and matric number are required." });
        if (dto.CGPA is null or < 0 or > 4)
            return BadRequest(new { message = "CGPA must be between 0.00 and 4.00." });
        if (dto.Semesters.Count == 0)
            return BadRequest(new { message = "Please add at least one semester." });
        if (dto.Semesters.Any(s => string.IsNullOrWhiteSpace(s.Year) ||
                                   string.IsNullOrWhiteSpace(s.Semester) ||
                                   s.GPA is null or < 0 or > 4))
            return BadRequest(new { message = "Each semester requires a year, a semester and a GPA between 0.00 and 4.00." });

        profile.TranscriptOcrJson = JsonSerializer.Serialize(dto);
        profile.TranscriptOcrConfirmed = true;
        profile.UpdatedAt = DateTime.UtcNow;
        await _db.SaveChangesAsync();
        return Ok(new { message = "Transcript details saved." });
    }

    // PUT /api/profile/{studentId}/advisor — assign an academic advisor to a student
    [HttpPut("{studentId}/advisor")]
    [Authorize(Roles = "TdhepAdmin")]
    public async Task<IActionResult> AssignAdvisor(Guid studentId, AssignAdvisorDto dto)
    {
        var profile = await _db.StudentProfiles
            .FirstOrDefaultAsync(p => p.StudentId == studentId);

        if (profile == null)
            return NotFound("Student profile not found.");

        var advisor = await _db.Users.FindAsync(dto.AdvisorId);
        if (advisor == null || advisor.Role != Domain.Enums.UserRole.AcademicAdvisor)
            return BadRequest("Advisor not found or invalid role.");

        profile.AdvisorEmail = advisor.Email;
        profile.AdvisorStatus = Domain.Enums.AdvisorStatus.Accepted;
        profile.UpdatedAt = DateTime.UtcNow;
        await _db.SaveChangesAsync();

        return Ok(new { message = "Advisor assigned to student." });
    }

    private static async Task<byte[]> ReadAllBytesAsync(IFormFile file)
    {
        using var buffer = new MemoryStream();
        await file.CopyToAsync(buffer);
        return buffer.ToArray();
    }

    private async Task<StudentProfile> GetOrCreateProfile()
    {
        var profile = await _db.StudentProfiles
            .FirstOrDefaultAsync(p => p.StudentId == CurrentUserId);

        if (profile != null) return profile;

        profile = new StudentProfile
        {
            Id = Guid.NewGuid(),
            StudentId = CurrentUserId
        };
        _db.StudentProfiles.Add(profile);
        return profile;
    }
}

public class ConfirmTranscriptDto
{
    public string? StudentName { get; set; }
    public string? MatricNumber { get; set; }
    public decimal? CGPA { get; set; }
    public List<TranscriptSemesterDto> Semesters { get; set; } = new();
}

public class ExtendedStudentProfileDto : StudentProfileDto
{
    public bool PassportOcrConfirmed { get; set; }
    public PassportOcrResultDto? PassportOcrData { get; set; }
}