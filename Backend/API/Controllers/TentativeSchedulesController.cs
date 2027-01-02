using Application.DTOs;
using Application.Interfaces;
using Application.Services;
using Application.Services;
using Domain.Entities;
using Infrastructure.Persistence;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace API.Controllers;

[ApiController]
[Route("api/programs")]
[Authorize]
public class TentativeSchedulesController : ControllerBase
{
    private const int MinimumRadiusMeters = 25;
    private const int MaximumRadiusMeters = 50_000;

    private readonly AppDbContext _db;
    private readonly IOcrService _ocrService;
    private readonly IGeocodingService _geocodingService;

    public TentativeSchedulesController(
        AppDbContext db,
        IOcrService ocrService,
        IGeocodingService geocodingService)
    {
        _db = db;
        _ocrService = ocrService;
        _geocodingService = geocodingService;
    }

    [HttpPost("{programId:guid}/tentative/parse")]
    [Authorize(Roles = "TdhepAdmin")]
    [Consumes("application/json")]
    public async Task<IActionResult> ParseText(
        Guid programId,
        [FromBody] ParseTentativeTextRequestDto request,
        CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(request.RawText))
            return BadRequest("Schedule text is required.");

        var program = await _db.MobilityPrograms
            .AsNoTracking()
            .FirstOrDefaultAsync(p => p.Id == programId, cancellationToken);
        if (program == null)
            return NotFound("Mobility program not found.");

        var lines = request.RawText
            .Split(new[] { '\r', '\n' }, StringSplitOptions.RemoveEmptyEntries);
        return Ok(await ParseAndGeocodeAsync(programId, program.DestinationCountry, lines, cancellationToken));
    }

    [HttpPost("{programId:guid}/tentative/parse")]
    [Authorize(Roles = "TdhepAdmin")]
    [Consumes("multipart/form-data")]
    [RequestSizeLimit(50 * 1024 * 1024)]
    public async Task<IActionResult> ParseFile(
        Guid programId,
        [FromForm(Name = "file")] IFormFile? file,
        CancellationToken cancellationToken)
    {
        var fileError = await UploadValidator.ValidateAsync(file, UploadKind.Schedule, 20 * UploadValidator.Megabyte);
        if (fileError != null)
            return this.InvalidFile(fileError);

        var program = await _db.MobilityPrograms
            .AsNoTracking()
            .FirstOrDefaultAsync(p => p.Id == programId, cancellationToken);
        if (program == null)
            return NotFound("Mobility program not found.");

        await using var stream = file!.OpenReadStream();
        var lines = await _ocrService.ExtractLayoutLinesAsync(stream, file.FileName);
        if (lines.Count == 0)
            return BadRequest("No schedule text could be extracted from the uploaded file.");

        return Ok(await ParseAndGeocodeAsync(programId, program.DestinationCountry, lines, cancellationToken));
    }

    [HttpGet("{programId:guid}/tentative")]
    [Authorize(Roles = "Student,TdhepAdmin")]
    public async Task<IActionResult> GetTentativeSlots(Guid programId, CancellationToken cancellationToken)
    {
        if (!await _db.MobilityPrograms.AnyAsync(p => p.Id == programId, cancellationToken))
            return NotFound("Mobility program not found.");

        var isAdmin = User.IsInRole("TdhepAdmin");
        var slots = await _db.ProgramTentativeSlots
            .AsNoTracking()
            .Where(s => s.ProgramId == programId && (isAdmin || s.IsConfirmed))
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
            .ToListAsync(cancellationToken);

        return Ok(slots);
    }

    [HttpPut("{programId:guid}/tentative")]
    [Authorize(Roles = "TdhepAdmin")]
    public async Task<IActionResult> SaveTentativeSlots(
        Guid programId,
        [FromBody] SaveTentativeSlotsRequestDto request,
        CancellationToken cancellationToken)
    {
        if (!await _db.MobilityPrograms.AnyAsync(p => p.Id == programId, cancellationToken))
            return NotFound("Mobility program not found.");
        if (request.Slots == null)
            return BadRequest("Please add at least one schedule entry.");

        var validationError = ValidateSlots(request.Slots);
        if (validationError != null)
            return BadRequest(validationError);

        var existingSlots = await _db.ProgramTentativeSlots
            .Where(s => s.ProgramId == programId)
            .ToListAsync(cancellationToken);
        var existingById = existingSlots.ToDictionary(s => s.Id);
        var requestedIds = request.Slots
            .Where(s => s.Id.HasValue && s.Id.Value != Guid.Empty)
            .Select(s => s.Id!.Value)
            .ToList();

        if (requestedIds.Count != requestedIds.Distinct().Count())
            return BadRequest("The schedule contains a duplicate entry. Please refresh the page and try again.");
        if (requestedIds.Any(id => !existingById.ContainsKey(id)))
            return BadRequest("The schedule has changed since it was opened. Please refresh the page and try again.");

        var retainedIds = requestedIds.ToHashSet();
        _db.ProgramTentativeSlots.RemoveRange(existingSlots.Where(s => !retainedIds.Contains(s.Id)));

        for (var index = 0; index < request.Slots.Count; index++)
        {
            var input = request.Slots[index];
            var isNewSlot = input.Id is not Guid id || id == Guid.Empty;
            var slot = isNewSlot
                ? new ProgramTentativeSlot { Id = Guid.NewGuid(), ProgramId = programId }
                : existingById[input.Id!.Value];

            slot.SlotDate = input.SlotDate!.Value;
            slot.StartTime = input.StartTime!.Value;
            slot.EndTime = input.EndTime!.Value;
            slot.ActivityTitle = input.ActivityTitle.Trim();
            slot.VenueName = input.VenueName.Trim();
            slot.Latitude = input.Latitude;
            slot.Longitude = input.Longitude;
            slot.RadiusMeters = input.RadiusMeters;
            slot.IsConfirmed = true;
            slot.DisplayOrder = input.DisplayOrder >= 0 ? input.DisplayOrder : index;

            if (isNewSlot)
                _db.ProgramTentativeSlots.Add(slot);
        }

        await _db.SaveChangesAsync(cancellationToken);

        var savedSlots = await _db.ProgramTentativeSlots
            .AsNoTracking()
            .Where(s => s.ProgramId == programId)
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
            .ToListAsync(cancellationToken);

        return Ok(savedSlots);
    }

    private async Task<IReadOnlyList<ProgramTentativeSlotDto>> ParseAndGeocodeAsync(
        Guid programId,
        string countryHint,
        IEnumerable<string> lines,
        CancellationToken cancellationToken)
    {
        var slots = TentativeScheduleParser.ParseLines(programId, lines).ToList();
        foreach (var slot in slots)
        {
            var coordinates = await _geocodingService.GeocodeVenueAsync(
                slot.VenueName,
                countryHint,
                cancellationToken);
            slot.Latitude = coordinates.Latitude;
            slot.Longitude = coordinates.Longitude;
        }

        return slots;
    }

    private static string? ValidateSlots(IReadOnlyCollection<UpsertTentativeSlotDto> slots)
    {
        if (slots.Count == 0)
            return "Please add at least one schedule entry.";

        for (var index = 0; index < slots.Count; index++)
        {
            var slot = slots.ElementAt(index);
            var rowNumber = index + 1;
            if (!slot.SlotDate.HasValue)
                return $"Row {rowNumber}: date is required.";
            if (!slot.StartTime.HasValue)
                return $"Row {rowNumber}: start time is required.";
            if (!slot.EndTime.HasValue)
                return $"Row {rowNumber}: end time is required.";
            if (slot.StartTime.Value >= slot.EndTime.Value)
                return $"Row {rowNumber}: end time must be after start time.";
            if (string.IsNullOrWhiteSpace(slot.ActivityTitle) || string.IsNullOrWhiteSpace(slot.VenueName))
                return $"Row {rowNumber}: activity title and venue are required.";
            if (slot.RadiusMeters < MinimumRadiusMeters || slot.RadiusMeters > MaximumRadiusMeters)
                return $"Radius must be between {MinimumRadiusMeters} and {MaximumRadiusMeters} meters.";
            if (slot.Latitude.HasValue != slot.Longitude.HasValue)
                return "Latitude and longitude must both be provided or both be empty.";
            if (slot.Latitude is double latitude &&
                (!double.IsFinite(latitude) || latitude is < -90 or > 90))
                return "Latitude must be between -90 and 90.";
            if (slot.Longitude is double longitude &&
                (!double.IsFinite(longitude) || longitude is < -180 or > 180))
                return "Longitude must be between -180 and 180.";
        }

        return null;
    }
}
