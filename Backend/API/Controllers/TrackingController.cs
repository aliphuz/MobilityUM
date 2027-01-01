using System;
using System.Linq;
using System.Security.Claims;
using System.Threading.Tasks;
using Application.DTOs;
using Application.Interfaces;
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
    private readonly IGeofenceService _geofenceService;

    public TrackingController(AppDbContext db, IGeofenceService geofenceService)
    {
        _db = db;
        _geofenceService = geofenceService;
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
        if (dto.Latitude.HasValue != dto.Longitude.HasValue)
            return BadRequest("Latitude and longitude must both be provided or both be empty.");
        if (dto.Latitude is double latitude &&
            (!double.IsFinite(latitude) || latitude is < -90 or > 90))
            return BadRequest("Latitude must be between -90 and 90.");
        if (dto.Longitude is double longitude &&
            (!double.IsFinite(longitude) || longitude is < -180 or > 180))
            return BadRequest("Longitude must be between -180 and 180.");

        var triggerType = string.IsNullOrWhiteSpace(dto.TriggerType)
            ? "MANUAL"
            : dto.TriggerType.Trim().ToUpperInvariant();
        if (triggerType is not ("MANUAL" or "OUT_OF_BOUNDS_AUTO"))
            return BadRequest("TriggerType must be MANUAL or OUT_OF_BOUNDS_AUTO.");

        var application = await _db.MobilityApplications
            .FirstOrDefaultAsync(a => a.Id == id && a.StudentId == CurrentUserId);

        if (application == null)
            return NotFound("Application not found or unauthorized.");

        var now = DateTime.UtcNow;
        var klNow = TimeZoneInfo.ConvertTimeFromUtc(now, ResolveKualaLumpurTimeZone());
        var slotDate = dto.LocalDate ?? DateOnly.FromDateTime(klNow);
        var slotTime = dto.LocalTime ?? TimeOnly.FromDateTime(klNow);
        var confirmedSlots = await _db.ProgramTentativeSlots
            .Where(s => s.ProgramId == application.ProgramId && s.IsConfirmed)
            .ToListAsync();
        var evaluation = _geofenceService.EvaluateCheckIn(
            dto.Latitude,
            dto.Longitude,
            confirmedSlots,
            slotDate,
            slotTime);
        if (triggerType == "OUT_OF_BOUNDS_AUTO" &&
            (evaluation.MatchedSlot == null || !evaluation.IsOutOfBounds))
            return BadRequest("Automatic out-of-bounds check-ins require an active slot and an out-of-bounds location.");

        var checkIn = new DailyCheckIn
        {
            Id = Guid.NewGuid(),
            ApplicationId = id,
            CurrentLocation = dto.CurrentLocation.Trim(),
            Latitude = dto.Latitude,
            Longitude = dto.Longitude,
            StatusNote = dto.StatusNote?.Trim(),
            Timestamp = now,
            IsOutOfBounds = evaluation.IsOutOfBounds,
            DistanceFromVenueMeters = evaluation.DistanceFromVenueMeters,
            MatchedSlotId = evaluation.MatchedSlot?.Id,
            TriggerType = triggerType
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
            Timestamp = checkIn.Timestamp,
            IsOutOfBounds = checkIn.IsOutOfBounds,
            DistanceFromVenueMeters = checkIn.DistanceFromVenueMeters,
            MatchedSlotId = checkIn.MatchedSlotId,
            ExpectedVenueName = evaluation.MatchedSlot?.VenueName,
            AllowedRadiusMeters = evaluation.MatchedSlot?.RadiusMeters,
            TriggerType = checkIn.TriggerType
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
                Timestamp = d.Timestamp,
                IsOutOfBounds = d.IsOutOfBounds,
                DistanceFromVenueMeters = d.DistanceFromVenueMeters,
                MatchedSlotId = d.MatchedSlotId,
                ExpectedVenueName = d.MatchedSlot != null ? d.MatchedSlot.VenueName : null,
                AllowedRadiusMeters = d.MatchedSlot != null ? d.MatchedSlot.RadiusMeters : null,
                TriggerType = d.TriggerType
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
                Timestamp = d.Timestamp,
                IsOutOfBounds = d.IsOutOfBounds,
                DistanceFromVenueMeters = d.DistanceFromVenueMeters,
                MatchedSlotId = d.MatchedSlotId,
                ExpectedVenueName = d.MatchedSlot != null ? d.MatchedSlot.VenueName : null,
                AllowedRadiusMeters = d.MatchedSlot != null ? d.MatchedSlot.RadiusMeters : null,
                TriggerType = d.TriggerType
            })
            .ToListAsync();

        var geofenceZones = await _db.ProgramTentativeSlots
            .AsNoTracking()
            .Where(s => s.ProgramId == programId && s.IsConfirmed)
            .OrderBy(s => s.SlotDate)
            .ThenBy(s => s.StartTime)
            .ThenBy(s => s.DisplayOrder)
            .Select(s => new ProgramTentativeSlotDto
            {
                Id = s.Id,
                ProgramId = s.ProgramId,
                SlotDate = s.SlotDate,
                StartTime = s.StartTime,
                EndTime = s.EndTime,
                ActivityTitle = s.ActivityTitle,
                VenueName = s.VenueName,
                Latitude = s.Latitude,
                Longitude = s.Longitude,
                RadiusMeters = s.RadiusMeters,
                IsConfirmed = s.IsConfirmed,
                DisplayOrder = s.DisplayOrder
            })
            .ToListAsync();

        return Ok(new CohortCheckInsResponseDto
        {
            CheckIns = checkIns,
            GeofenceZones = geofenceZones
        });
    }

    private static TimeZoneInfo ResolveKualaLumpurTimeZone()
    {
        try
        {
            return TimeZoneInfo.FindSystemTimeZoneById("Asia/Kuala_Lumpur");
        }
        catch (TimeZoneNotFoundException)
        {
            return TimeZoneInfo.FindSystemTimeZoneById("Singapore Standard Time");
        }
    }
}
