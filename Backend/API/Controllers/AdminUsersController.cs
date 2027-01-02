using Application.DTOs;
using Domain.Entities;
using Domain.Enums;
using Infrastructure.Persistence;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace API.Controllers;

[ApiController]
[Route("api/admin/users")]
[Authorize(Roles = "TdhepAdmin")]
public class AdminUsersController : ControllerBase
{
    private static readonly HashSet<UserRole> AllowedRoles = new()
    {
        UserRole.AcademicAdvisor,
        UserRole.TdhepAdmin,
        UserRole.MobilityUniversity
    };

    private readonly AppDbContext _db;

    public AdminUsersController(AppDbContext db)
    {
        _db = db;
    }

    [HttpPost]
    public async Task<IActionResult> CreateUser(CreateAdminUserDto dto)
    {
        if (!Enum.TryParse<UserRole>(dto.Role, ignoreCase: true, out var role) ||
            !Enum.IsDefined(role) ||
            !AllowedRoles.Contains(role))
        {
            return BadRequest(new
            {
                message = "Invalid role. Allowed values: AcademicAdvisor, TdhepAdmin, MobilityUniversity."
            });
        }

        var normalizedEmail = dto.Email.Trim().ToLowerInvariant();
        if (await _db.Users.AnyAsync(u => u.Email.ToLower() == normalizedEmail))
            return Conflict(new { message = "Email already registered." });

        var user = new User
        {
            Id = Guid.NewGuid(),
            FullName = dto.FullName.Trim(),
            Email = normalizedEmail,
            PasswordHash = BCrypt.Net.BCrypt.HashPassword(dto.Password),
            Role = role
        };

        _db.Users.Add(user);
        await _db.SaveChangesAsync();

        return StatusCode(StatusCodes.Status201Created, new
        {
            id = user.Id,
            fullName = user.FullName,
            email = user.Email,
            role = user.Role.ToString(),
            createdAt = user.CreatedAt
        });
    }
}
