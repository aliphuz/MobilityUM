using System;
using System.Linq;
using System.Security.Claims;
using System.Threading.Tasks;
using Application.DTOs;
using Domain.Entities;
using Infrastructure.Persistence;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace API.Controllers;

[ApiController]
[Route("api/tracking")]
[Authorize]
public class TrackingController : ControllerBase
{
    private readonly AppDbContext _db;

    public TrackingController(AppDbContext db)
    {
        _db = db;
    }

    private Guid CurrentUserId => Guid.Parse(
        User.FindFirstValue(ClaimTypes.NameIdentifier)!);

    private string CurrentUserRole => User.FindFirstValue(ClaimTypes.Role) ?? string.Empty;

    // POST /api/tracking/applications/{id}/checkin (Student)
    [HttpPost("applications/{id}/checkin")]
    [Authorize(Roles = "Student")]
    public async Task<IActionResult> CreateCheckIn(Guid id, [FromBody] CreateCheckInDto dto)
    {
        if (dto == null || string.IsNullOrWhiteSpace(dto.CurrentLocation))
            return BadRequest("Location is required for daily check-in.");

        var application = await _db.MobilityApplications
            .FirstOrDefaultAsync(a => a.Id == id && a.StudentId == CurrentUserId);

        if (application == null)
            return NotFound("Application not found or unauthorized.");

        var checkIn = new DailyCheckIn
        {
            Id = Guid.NewGuid(),
            ApplicationId = id,
            CurrentLocation = dto.CurrentLocation.Trim(),
            Latitude = dto.Latitude,
            Longitude = dto.Longitude,
            StatusNote = dto.StatusNote?.Trim(),
            Timestamp = DateTime.UtcNow
        };

        _db.DailyCheckIns.Add(checkIn);
        await _db.SaveChangesAsync();

        return Ok(new DailyCheckInDto
        {
            Id = checkIn.Id,
            ApplicationId = checkIn.ApplicationId,
            StudentId = CurrentUserId,
            CurrentLocation = checkIn.CurrentLocation,
            Latitude = checkIn.Latitude,
            Longitude = checkIn.Longitude,
            StatusNote = checkIn.StatusNote,
            Timestamp = checkIn.Timestamp
        });
    }

    // GET /api/tracking/applications/{id}/checkins (Student or TDHEP)
    [HttpGet("applications/{id}/checkins")]
    [Authorize(Roles = "Student,TdhepAdmin")]
    public async Task<IActionResult> GetApplicationCheckIns(Guid id)
    {
        var application = await _db.MobilityApplications
            .Include(a => a.Student)
                .ThenInclude(s => s.Profile)
            .FirstOrDefaultAsync(a => a.Id == id);

        if (application == null)
            return NotFound("Application not found.");

        if (CurrentUserRole == "Student" && application.StudentId != CurrentUserId)
            return Forbid();

        var checkIns = await _db.DailyCheckIns
            .Where(d => d.ApplicationId == id)
            .OrderByDescending(d => d.Timestamp)
            .Select(d => new DailyCheckInDto
            {
                Id = d.Id,
                ApplicationId = d.ApplicationId,
                StudentId = application.StudentId,
                StudentName = application.Student.FullName,
                MatricNumber = application.Student.Profile != null ? application.Student.Profile.MatricNumber : null,
                CurrentLocation = d.CurrentLocation,
                Latitude = d.Latitude,
                Longitude = d.Longitude,
                StatusNote = d.StatusNote,
                Timestamp = d.Timestamp
            })
            .ToListAsync();

        return Ok(checkIns);
    }

    // GET /api/tracking/programs/{programId}/checkins (TDHEP only)
    [HttpGet("programs/{programId}/checkins")]
    [Authorize(Roles = "TdhepAdmin")]
    public async Task<IActionResult> GetCohortCheckIns(Guid programId)
    {
        var programExists = await _db.MobilityPrograms.AnyAsync(p => p.Id == programId);
        if (!programExists)
            return NotFound("Mobility program not found.");

        var checkIns = await _db.DailyCheckIns
            .Include(d => d.Application)
                .ThenInclude(a => a.Student)
                    .ThenInclude(s => s.Profile)
            .Where(d => d.Application.ProgramId == programId)
            .OrderByDescending(d => d.Timestamp)
            .Select(d => new DailyCheckInDto
            {
                Id = d.Id,
                ApplicationId = d.ApplicationId,
                StudentId = d.Application.StudentId,
                StudentName = d.Application.Student.FullName,
                MatricNumber = d.Application.Student.Profile != null ? d.Application.Student.Profile.MatricNumber : null,
                CurrentLocation = d.CurrentLocation,
                Latitude = d.Latitude,
                Longitude = d.Longitude,
                StatusNote = d.StatusNote,
                Timestamp = d.Timestamp
            })
            .ToListAsync();

        return Ok(checkIns);
    }
}
