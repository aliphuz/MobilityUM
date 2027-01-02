using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Security.Claims;
using System.Threading.Tasks;
using Application.DTOs;
using Application.Interfaces;
using Application.Services;
using Domain.Entities;
using Domain.Enums;
using Infrastructure.Persistence;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace API.Controllers;

[ApiController]
[Route("api")]
[Authorize]
public class PostApprovalController : ControllerBase
{
    private readonly AppDbContext _db;
    private readonly IBlobService _blob;
    private readonly IOcrService _ocr;
    private readonly INotificationService _notification;
    private readonly ILogger<PostApprovalController> _logger;

    public PostApprovalController(
        AppDbContext db,
        IBlobService blob,
        IOcrService ocr,
        INotificationService notification,
        ILogger<PostApprovalController> logger)
    {
        _db = db;
        _blob = blob;
        _ocr = ocr;
        _notification = notification;
        _logger = logger;
    }

    private Guid CurrentUserId => Guid.Parse(
        User.FindFirstValue(ClaimTypes.NameIdentifier)!);

    private string CurrentUserRole => User.FindFirstValue(ClaimTypes.Role) ?? string.Empty;

    // 1. GET /api/applications/{applicationId}/checklist
    [HttpGet("applications/{applicationId}/checklist")]
    [Authorize(Roles = "Student,TdhepAdmin")]
    public async Task<IActionResult> GetChecklist(Guid applicationId)
    {
        var application = await _db.MobilityApplications
            .Include(a => a.Checklist)
            .FirstOrDefaultAsync(a => a.Id == applicationId);

        if (application == null)
            return NotFound("Application not found.");

        if (CurrentUserRole == "Student" && application.StudentId != CurrentUserId)
            return Forbid();

        var checklist = application.Checklist;
        if (checklist == null)
        {
            checklist = new StudentChecklist
            {
                Id = Guid.NewGuid(),
                ApplicationId = applicationId,
                AssignedRole = StudentProgramRole.Member,
                IsCompleted = false,
                UpdatedAt = DateTime.UtcNow
            };
            _db.StudentChecklists.Add(checklist);
            await _db.SaveChangesAsync();
        }

        var signedLouSas = await _blob.GetPresignedUrlAsync(checklist.SignedLouBlobUrl, 60);
        var outboundFlightSas = await _blob.GetPresignedUrlAsync(checklist.OutboundFlightTicketBlobUrl, 60);
        var returnFlightSas = await _blob.GetPresignedUrlAsync(checklist.ReturnFlightTicketBlobUrl, 60);
        var insuranceSas = await _blob.GetPresignedUrlAsync(checklist.InsuranceDocumentBlobUrl, 60);
        var umGlobeSas = await _blob.GetPresignedUrlAsync(checklist.UmGlobeFormBlobUrl, 60);

        var dto = new StudentChecklistDto
        {
            Id = checklist.Id,
            ApplicationId = checklist.ApplicationId,
            TShirtSize = checklist.TShirtSize,
            AssignedRole = checklist.AssignedRole.ToString(),
            SignedLouBlobUrl = signedLouSas,
            OutboundFlightTicketBlobUrl = outboundFlightSas,
            ReturnFlightTicketBlobUrl = returnFlightSas,
            InsuranceDocumentBlobUrl = insuranceSas,
            UmGlobeFormBlobUrl = umGlobeSas,
            IsCompleted = checklist.IsCompleted,
            CompletedAt = checklist.CompletedAt,
            UpdatedAt = checklist.UpdatedAt
        };

        return Ok(dto);
    }

    // 2. PUT /api/applications/{applicationId}/checklist/info
    [HttpPut("applications/{applicationId}/checklist/info")]
    [Authorize(Roles = "Student")]
    public async Task<IActionResult> UpdateChecklistInfo(Guid applicationId, [FromBody] UpdateChecklistInfoDto dto)
    {
        var application = await _db.MobilityApplications
            .Include(a => a.Checklist)
            .FirstOrDefaultAsync(a => a.Id == applicationId && a.StudentId == CurrentUserId);

        if (application == null)
            return NotFound("Application not found.");

        var checklist = application.Checklist;
        if (checklist == null)
        {
            checklist = new StudentChecklist
            {
                Id = Guid.NewGuid(),
                ApplicationId = applicationId,
                AssignedRole = StudentProgramRole.Member,
                IsCompleted = false
            };
            _db.StudentChecklists.Add(checklist);
        }

        if (!string.IsNullOrWhiteSpace(dto.TShirtSize))
        {
            var validSizes = new[] { "XS", "S", "M", "L", "XL", "XXL", "3XL" };
            if (!validSizes.Contains(dto.TShirtSize.Trim().ToUpperInvariant()))
                return BadRequest("Please select a valid T-shirt size.");

            checklist.TShirtSize = dto.TShirtSize.Trim().ToUpperInvariant();
        }

        if (!string.IsNullOrWhiteSpace(dto.AssignedRole))
        {
            if (Enum.TryParse<StudentProgramRole>(dto.AssignedRole, true, out var role))
            {
                checklist.AssignedRole = role;
            }
            else
            {
                return BadRequest("Please select a valid delegation role.");
            }
        }

        checklist.UpdatedAt = DateTime.UtcNow;
        await _db.SaveChangesAsync();

        return Ok(new
        {
            message = "Checklist information updated successfully.",
            tShirtSize = checklist.TShirtSize,
            assignedRole = checklist.AssignedRole.ToString()
        });
    }

    // 3. POST /api/applications/{applicationId}/checklist/upload
    [HttpPost("applications/{applicationId}/checklist/upload")]
    [Authorize(Roles = "Student")]
    [RequestSizeLimit(30 * 1024 * 1024)]
    public async Task<IActionResult> UploadChecklistDocument(
        Guid applicationId,
        IFormFile? file,
        [FromQuery] string documentType)
    {
        var application = await _db.MobilityApplications
            .Include(a => a.Checklist)
            .FirstOrDefaultAsync(a => a.Id == applicationId && a.StudentId == CurrentUserId);

        if (application == null)
            return NotFound("Application not found.");

        if (application.Status != ApplicationStatus.Approved)
            return BadRequest("Pre-departure documents can only be uploaded for approved applications.");

        var normalizedType = (documentType ?? string.Empty).Trim().ToLowerInvariant();
        (DocumentCategory Category, string Label)? target = normalizedType switch
        {
            "signedlou" => (DocumentCategory.LetterOfUndertaking, "Letter of Undertaking"),
            "outboundflight" => (DocumentCategory.FlightTicket, "Departure flight ticket"),
            "returnflight" => (DocumentCategory.FlightTicket, "Return flight ticket"),
            "insurance" => (DocumentCategory.TravelInsurance, "Travel insurance"),
            "umglobeform" => (DocumentCategory.UmGlobeForm, "UMGlobe Mobility Form"),
            _ => null
        };

        if (target is not { } document)
            return BadRequest("This document type is not part of the pre-departure checklist.");

        var fileError = await UploadValidator.ValidateAsync(file, UploadKind.Document, UploadValidator.DocumentMaxBytes);
        if (fileError != null)
            return this.InvalidFile(fileError);

        // Verify before storing, so a rejected file never replaces an accepted one.
        using (var ocrStream = file!.OpenReadStream())
        {
            var check = await DocumentVerifier.ReadAndVerifyAsync(
                _ocr, ocrStream, file.FileName, lines => DocumentVerifier.Verify(document.Category, lines), _logger);
            if (!check.IsAccepted)
                return this.DocumentRejected(check);
        }

        using var stream = file.OpenReadStream();
        var blobUrl = await _blob.UploadAsync(
            stream,
            file.FileName,
            UploadValidator.ContentTypeFor(file),
            "checklists");

        var checklist = application.Checklist;
        if (checklist == null)
        {
            checklist = new StudentChecklist
            {
                Id = Guid.NewGuid(),
                ApplicationId = applicationId,
                AssignedRole = StudentProgramRole.Member,
                IsCompleted = false
            };
            _db.StudentChecklists.Add(checklist);
        }

        switch (normalizedType)
        {
            case "signedlou":
                checklist.SignedLouBlobUrl = blobUrl;
                break;
            case "outboundflight":
                checklist.OutboundFlightTicketBlobUrl = blobUrl;
                break;
            case "returnflight":
                checklist.ReturnFlightTicketBlobUrl = blobUrl;
                break;
            case "insurance":
                checklist.InsuranceDocumentBlobUrl = blobUrl;
                break;
            case "umglobeform":
                checklist.UmGlobeFormBlobUrl = blobUrl;
                break;
        }

        // Automatic completion verification: All 5 files present
        bool allUploaded =
            !string.IsNullOrEmpty(checklist.SignedLouBlobUrl) &&
            !string.IsNullOrEmpty(checklist.OutboundFlightTicketBlobUrl) &&
            !string.IsNullOrEmpty(checklist.ReturnFlightTicketBlobUrl) &&
            !string.IsNullOrEmpty(checklist.InsuranceDocumentBlobUrl) &&
            !string.IsNullOrEmpty(checklist.UmGlobeFormBlobUrl);

        if (allUploaded)
        {
            checklist.IsCompleted = true;
            checklist.CompletedAt ??= DateTime.UtcNow;
        }

        checklist.UpdatedAt = DateTime.UtcNow;
        await _db.SaveChangesAsync();

        var sasUrl = await _blob.GetPresignedUrlAsync(blobUrl, 60);

        return Ok(new
        {
            message = $"{document.Label} verified and uploaded.",
            documentType,
            blobUrl = sasUrl,
            isCompleted = checklist.IsCompleted,
            completedAt = checklist.CompletedAt
        });
    }

    // 4. GET /api/programs/{programId}/checklist-matrix
    [HttpGet("programs/{programId}/checklist-matrix")]
    [Authorize(Roles = "TdhepAdmin")]
    public async Task<IActionResult> GetChecklistMatrix(Guid programId)
    {
        var programExists = await _db.MobilityPrograms.AnyAsync(p => p.Id == programId);
        if (!programExists)
            return NotFound("Mobility program not found.");

        var applications = await _db.MobilityApplications
            .Include(a => a.Student)
                .ThenInclude(s => s.Profile)
            .Include(a => a.Checklist)
            .Include(a => a.HonorariumClaim)
            .Where(a => a.ProgramId == programId && a.Status == ApplicationStatus.Approved)
            .ToListAsync();

        var result = new List<CohortChecklistMatrixItemDto>();

        foreach (var app in applications)
        {
            var checklist = app.Checklist;
            var claim = app.HonorariumClaim;

            var signedLouSas = checklist != null ? await _blob.GetPresignedUrlAsync(checklist.SignedLouBlobUrl, 60) : null;
            var outboundFlightSas = checklist != null ? await _blob.GetPresignedUrlAsync(checklist.OutboundFlightTicketBlobUrl, 60) : null;
            var returnFlightSas = checklist != null ? await _blob.GetPresignedUrlAsync(checklist.ReturnFlightTicketBlobUrl, 60) : null;
            var insuranceSas = checklist != null ? await _blob.GetPresignedUrlAsync(checklist.InsuranceDocumentBlobUrl, 60) : null;
            var umGlobeSas = checklist != null ? await _blob.GetPresignedUrlAsync(checklist.UmGlobeFormBlobUrl, 60) : null;

            var claimPdfSas = claim != null ? await _blob.GetPresignedUrlAsync(claim.ConsolidatedPdfBlobUrl, 60) : null;

            result.Add(new CohortChecklistMatrixItemDto
            {
                ApplicationId = app.Id,
                StudentId = app.StudentId,
                StudentName = app.Student.FullName,
                StudentEmail = app.Student.Email,
                MatricNumber = app.Student.Profile?.MatricNumber,
                AssignedRole = checklist?.AssignedRole.ToString() ?? StudentProgramRole.Member.ToString(),
                TShirtSize = checklist?.TShirtSize,

                HasSignedLou = !string.IsNullOrEmpty(checklist?.SignedLouBlobUrl),
                SignedLouBlobUrl = signedLouSas,

                HasOutboundFlight = !string.IsNullOrEmpty(checklist?.OutboundFlightTicketBlobUrl),
                OutboundFlightTicketBlobUrl = outboundFlightSas,

                HasReturnFlight = !string.IsNullOrEmpty(checklist?.ReturnFlightTicketBlobUrl),
                ReturnFlightTicketBlobUrl = returnFlightSas,

                HasInsurance = !string.IsNullOrEmpty(checklist?.InsuranceDocumentBlobUrl),
                InsuranceDocumentBlobUrl = insuranceSas,

                HasUmGlobeForm = !string.IsNullOrEmpty(checklist?.UmGlobeFormBlobUrl),
                UmGlobeFormBlobUrl = umGlobeSas,

                IsCompleted = checklist?.IsCompleted ?? false,
                CompletedAt = checklist?.CompletedAt,

                HonorariumStatus = claim?.Status.ToString() ?? HonorariumClaimStatus.NotSubmitted.ToString(),
                HonorariumClaimId = claim?.Id,
                HonorariumPdfBlobUrl = claimPdfSas,
                HonorariumReviewRemark = claim?.ReviewRemark
            });
        }

        return Ok(result);
    }

    // 5. POST /api/applications/{applicationId}/honorarium/upload
    [HttpPost("applications/{applicationId}/honorarium/upload")]
    [Authorize(Roles = "Student")]
    [RequestSizeLimit(30 * 1024 * 1024)]
    public async Task<IActionResult> UploadHonorariumClaim(Guid applicationId, IFormFile? file)
    {
        var fileError = await UploadValidator.ValidateAsync(file, UploadKind.Pdf, 25 * UploadValidator.Megabyte);
        if (fileError != null)
            return this.InvalidFile(fileError);

        var application = await _db.MobilityApplications
            .Include(a => a.HonorariumClaim)
            .FirstOrDefaultAsync(a => a.Id == applicationId && a.StudentId == CurrentUserId);

        if (application == null)
            return NotFound("Application not found.");

        if (application.Status != ApplicationStatus.Approved)
            return BadRequest("Honorarium claims can only be submitted for approved mobility applications.");

        var claim = application.HonorariumClaim;
        if (claim != null && claim.Status != HonorariumClaimStatus.NotSubmitted && claim.Status != HonorariumClaimStatus.Rejected)
        {
            return BadRequest($"This claim cannot be replaced while its status is \"{claim.Status.ToLabel()}\". A new file can only be submitted if the claim is rejected.");
        }

        var previousBlobUrl = claim?.ConsolidatedPdfBlobUrl;
        using var stream = file!.OpenReadStream();
        var blobUrl = await _blob.UploadAsync(
            stream,
            file.FileName,
            "application/pdf",
            "honorarium-claims");

        if (claim == null)
        {
            claim = new HonorariumClaim
            {
                Id = Guid.NewGuid(),
                ApplicationId = applicationId
            };
            _db.HonorariumClaims.Add(claim);
        }

        claim.ConsolidatedPdfBlobUrl = blobUrl;
        claim.Status = HonorariumClaimStatus.Submitted;
        claim.SubmittedAt = DateTime.UtcNow;
        claim.ReviewRemark = null; // Reset remark on resubmission

        await _db.SaveChangesAsync();

        if (!string.IsNullOrWhiteSpace(previousBlobUrl))
        {
            try
            {
                var previousBlobSegments = new Uri(previousBlobUrl)
                    .AbsolutePath
                    .Split('/', StringSplitOptions.RemoveEmptyEntries);
                if (previousBlobSegments.Length >= 2)
                {
                    var previousBlobName = Uri.UnescapeDataString(
                        string.Join("/", previousBlobSegments.Skip(1)));
                    await _blob.DeleteAsync(previousBlobName);
                }
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "Failed to remove replaced honorarium PDF for claim {ClaimId}.", claim.Id);
            }
        }

        var sasUrl = await _blob.GetPresignedUrlAsync(blobUrl, 60);

        return Ok(new
        {
            message = "Consolidated honorarium claim PDF submitted successfully.",
            claimId = claim.Id,
            status = claim.Status.ToString(),
            submittedAt = claim.SubmittedAt,
            blobUrl = sasUrl
        });
    }

    // 6. GET /api/applications/{applicationId}/honorarium
    [HttpGet("applications/{applicationId}/honorarium")]
    [Authorize(Roles = "Student,TdhepAdmin")]
    public async Task<IActionResult> GetHonorariumClaim(Guid applicationId)
    {
        var application = await _db.MobilityApplications
            .Include(a => a.HonorariumClaim)
                .ThenInclude(c => c!.ReviewedByActor)
            .FirstOrDefaultAsync(a => a.Id == applicationId);

        if (application == null)
            return NotFound("Application not found.");

        if (CurrentUserRole == "Student" && application.StudentId != CurrentUserId)
            return Forbid();

        var claim = application.HonorariumClaim;
        if (claim == null)
        {
            return Ok(new HonorariumClaimDto
            {
                ApplicationId = applicationId,
                Status = HonorariumClaimStatus.NotSubmitted.ToString()
            });
        }

        var sasUrl = await _blob.GetPresignedUrlAsync(claim.ConsolidatedPdfBlobUrl, 60);

        var dto = new HonorariumClaimDto
        {
            Id = claim.Id,
            ApplicationId = claim.ApplicationId,
            ConsolidatedPdfBlobUrl = sasUrl,
            Status = claim.Status.ToString(),
            ReviewRemark = claim.ReviewRemark,
            SubmittedAt = claim.SubmittedAt,
            ReviewedAt = claim.ReviewedAt,
            ReviewedByActorId = claim.ReviewedByActorId,
            ReviewedByActorName = claim.ReviewedByActor?.FullName
        };

        return Ok(dto);
    }

    // 7. POST /api/honorarium/{claimId}/review
    [HttpPost("honorarium/{claimId}/review")]
    [Authorize(Roles = "TdhepAdmin")]
    public async Task<IActionResult> ReviewHonorariumClaim(Guid claimId, [FromBody] ReviewHonorariumClaimDto dto)
    {
        var claim = await _db.HonorariumClaims
            .Include(c => c.Application)
                .ThenInclude(a => a.Student)
            .Include(c => c.Application)
                .ThenInclude(a => a.Program)
            .FirstOrDefaultAsync(c => c.Id == claimId);

        if (claim == null)
            return NotFound("Honorarium claim not found.");

        if (!Enum.TryParse<HonorariumClaimStatus>(dto.Status, true, out var newStatus) ||
            (newStatus != HonorariumClaimStatus.PendingBendahariApproval &&
             newStatus != HonorariumClaimStatus.Succeeded &&
             newStatus != HonorariumClaimStatus.Rejected))
        {
            return BadRequest("Please select a valid review decision.");
        }

        if (newStatus == HonorariumClaimStatus.Rejected && string.IsNullOrWhiteSpace(dto.ReviewRemark))
        {
            return BadRequest("A review remark is required when rejecting a claim.");
        }

        claim.Status = newStatus;
        claim.ReviewRemark = dto.ReviewRemark;
        claim.ReviewedAt = DateTime.UtcNow;
        claim.ReviewedByActorId = CurrentUserId;

        await _db.SaveChangesAsync();

        // Dispatch student email notification
        try
        {
            var studentEmail = claim.Application.Student.Email;
            var studentName = claim.Application.Student.FullName;
            var programName = claim.Application.Program.Name;
            var statusDisplay = newStatus switch
            {
                HonorariumClaimStatus.Rejected => "Rejected (resubmission required)",
                _ => newStatus.ToLabel()
            };

            await _notification.SendAsync(
                studentEmail,
                $"Honorarium Claim Update: {statusDisplay}",
                $"<p>Dear {studentName},</p>" +
                $"<p>Your consolidated honorarium claim for <b>{programName}</b> has been reviewed by TDHEP.</p>" +
                $"<p><b>Status:</b> {statusDisplay}</p>" +
                (string.IsNullOrWhiteSpace(dto.ReviewRemark) ? "" : $"<p><b>Feedback / Remark:</b> {dto.ReviewRemark}</p>") +
                $"<p>Please log in to the MobilityUM portal to view details.</p>");
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Failed to send honorarium review notification for claim {ClaimId}.", claim.Id);
        }

        return Ok(new
        {
            message = $"Claim status updated to {newStatus.ToLabel()}.",
            claimId = claim.Id,
            status = claim.Status.ToString(),
            reviewRemark = claim.ReviewRemark,
            reviewedAt = claim.ReviewedAt
        });
    }
}
