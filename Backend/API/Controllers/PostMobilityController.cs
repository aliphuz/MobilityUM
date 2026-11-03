using System;
using System.IO;
using System.Security.Claims;
using System.Threading.Tasks;
using Application.DTOs;
using Application.Interfaces;
using Domain.Entities;
using Domain.Enums;
using Infrastructure.Persistence;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace API.Controllers;

[ApiController]
[Route("api/post-mobility")]
[Authorize]
public class PostMobilityController : ControllerBase
{
    private readonly AppDbContext _db;
    private readonly IBlobService _blob;

    public PostMobilityController(AppDbContext db, IBlobService blob)
    {
        _db = db;
        _blob = blob;
    }

    private Guid CurrentUserId => Guid.Parse(
        User.FindFirstValue(ClaimTypes.NameIdentifier)!);

    // POST /api/post-mobility/programs/{programId}/report (Cohort Leader only)
    [HttpPost("programs/{programId}/report")]
    [Authorize(Roles = "Student")]
    [RequestSizeLimit(50 * 1024 * 1024)]
    public async Task<IActionResult> UploadGroupReport(Guid programId, IFormFile file)
    {
        if (file == null || file.Length == 0)
            return BadRequest("Please select a file to upload.");

        // MIME & Extension Validation
        if (!string.Equals(file.ContentType, "application/pdf", StringComparison.OrdinalIgnoreCase))
            return BadRequest("Invalid MIME type. Only PDF documents (application/pdf) are accepted.");

        var ext = Path.GetExtension(file.FileName);
        if (!string.Equals(ext, ".pdf", StringComparison.OrdinalIgnoreCase))
            return BadRequest("Invalid file extension. Only .pdf files are accepted.");

        const long maxSizeBytes = 50 * 1024 * 1024;
        if (file.Length > maxSizeBytes)
            return BadRequest($"File size ({file.Length / (1024 * 1024):F1} MB) exceeds maximum limit of 50 MB.");

        // Query the student's approved application for this program
        var application = await _db.MobilityApplications
            .Include(a => a.Checklist)
            .FirstOrDefaultAsync(a => a.ProgramId == programId && a.StudentId == CurrentUserId && a.Status == ApplicationStatus.Approved);

        if (application == null)
            return NotFound("Approved application for this mobility program not found.");

        // Role verification: MUST be Leader
        if (application.Checklist == null || application.Checklist.AssignedRole != StudentProgramRole.Leader)
        {
            return StatusCode(StatusCodes.Status403Forbidden, "Only the Cohort Leader can upload the report.");
        }

        using var stream = file.OpenReadStream();
        var blobUrl = await _blob.UploadAsync(
            stream,
            file.FileName,
            "application/pdf",
            "group-reports");

        var report = await _db.ProgramGroupReports
            .FirstOrDefaultAsync(r => r.ProgramId == programId);

        if (report == null)
        {
            report = new ProgramGroupReport
            {
                Id = Guid.NewGuid(),
                ProgramId = programId
            };
            _db.ProgramGroupReports.Add(report);
        }

        report.UploadedByStudentId = CurrentUserId;
        report.ReportPdfBlobUrl = blobUrl;
        report.SubmittedAt = DateTime.UtcNow;
        report.UpdatedAt = DateTime.UtcNow;

        await _db.SaveChangesAsync();

        var sasUrl = await _blob.GetPresignedUrlAsync(blobUrl, 60);

        return Ok(new
        {
            message = "Post-mobility group report uploaded successfully.",
            reportId = report.Id,
            programId = report.ProgramId,
            submittedAt = report.SubmittedAt,
            reportPdfBlobUrl = sasUrl
        });
    }

    // GET /api/post-mobility/programs/{programId}/report (Student or TDHEP)
    [HttpGet("programs/{programId}/report")]
    [Authorize(Roles = "Student,TdhepAdmin")]
    public async Task<IActionResult> GetGroupReport(Guid programId)
    {
        var program = await _db.MobilityPrograms
            .Include(p => p.GroupReports)
            .FirstOrDefaultAsync(p => p.Id == programId);

        if (program == null)
            return NotFound("Mobility program not found.");

        var report = await _db.ProgramGroupReports
            .Include(r => r.UploadedByStudent)
            .FirstOrDefaultAsync(r => r.ProgramId == programId);

        if (report == null)
        {
            return Ok(new ProgramGroupReportDto
            {
                ProgramId = programId,
                ProgramName = program.Name
            });
        }

        var sasUrl = await _blob.GetPresignedUrlAsync(report.ReportPdfBlobUrl, 60);

        return Ok(new ProgramGroupReportDto
        {
            Id = report.Id,
            ProgramId = report.ProgramId,
            ProgramName = program.Name,
            UploadedByStudentId = report.UploadedByStudentId,
            UploadedByStudentName = report.UploadedByStudent?.FullName,
            ReportPdfBlobUrl = sasUrl,
            SubmittedAt = report.SubmittedAt
        });
    }
}
