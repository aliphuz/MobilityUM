using System.Security.Claims;
using System.Security.Cryptography;
using Application.DTOs;
using Application.Interfaces;
using Domain.Entities;
using Domain.Enums;
using Google.Apis.Auth;
using Infrastructure.Persistence;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace API.Controllers;

[ApiController]
[Route("api/[controller]")]
public class AuthController : ControllerBase
{
    private const string AllowedGoogleHostedDomain = "siswa.um.edu.my";

    private readonly AppDbContext _db;
    private readonly ITokenService _tokenService;
    private readonly IGoogleTokenValidator _googleTokenValidator;
    private readonly IConfiguration _config;

    public AuthController(
        AppDbContext db,
        ITokenService tokenService,
        IGoogleTokenValidator googleTokenValidator,
        IConfiguration config)
    {
        _db = db;
        _tokenService = tokenService;
        _googleTokenValidator = googleTokenValidator;
        _config = config;
    }

    [HttpPost("google")]
    public async Task<IActionResult> GoogleLogin(GoogleLoginDto dto)
    {
        var clientId = _config["Google:ClientId"];
        if (string.IsNullOrWhiteSpace(clientId) || clientId == "SET_IN_USER_SECRETS")
            return StatusCode(StatusCodes.Status500InternalServerError, new
            {
                message = "Google authentication is not configured."
            });

        if (string.IsNullOrWhiteSpace(dto.Credential))
            return Unauthorized(new { message = "Invalid Google credential." });

        GoogleJsonWebSignature.Payload payload;
        try
        {
            payload = await _googleTokenValidator.ValidateAsync(dto.Credential, clientId);
        }
        catch (InvalidJwtException)
        {
            return Unauthorized(new { message = "Invalid Google token." });
        }

        if (!payload.EmailVerified)
            return Unauthorized(new { message = "Google email address is not verified." });

        var normalizedEmail = (payload.Email ?? string.Empty).Trim().ToLowerInvariant();
        var isAllowedDomain =
            string.Equals(payload.HostedDomain, AllowedGoogleHostedDomain, StringComparison.OrdinalIgnoreCase) &&
            normalizedEmail.EndsWith($"@{AllowedGoogleHostedDomain}", StringComparison.OrdinalIgnoreCase);

        if (!isAllowedDomain)
        {
            return StatusCode(StatusCodes.Status403Forbidden, new
            {
                code = "DOMAIN_NOT_ALLOWED",
                message = "Only @siswa.um.edu.my accounts are allowed."
            });
        }

        var user = await _db.Users.FirstOrDefaultAsync(u => u.Email.ToLower() == normalizedEmail);

        if (user == null)
        {
            var randomPassword = Convert.ToBase64String(RandomNumberGenerator.GetBytes(32));
            var fullName = string.IsNullOrWhiteSpace(payload.Name)
                ? normalizedEmail.Split('@')[0]
                : payload.Name.Trim();

            user = new User
            {
                Id = Guid.NewGuid(),
                FullName = fullName,
                Email = normalizedEmail,
                PasswordHash = BCrypt.Net.BCrypt.HashPassword(randomPassword),
                Role = UserRole.Student
            };

            _db.Users.Add(user);

            var profile = new StudentProfile
            {
                Id = Guid.NewGuid(),
                StudentId = user.Id,
                AdvisorStatus = AdvisorStatus.Pending
            };
            _db.StudentProfiles.Add(profile);

            await _db.SaveChangesAsync();
        }

        var token = _tokenService.GenerateToken(user);

        return Ok(new AuthResponseDto
        {
            Token = token,
            UserId = user.Id,
            FullName = user.FullName,
            Email = user.Email,
            Role = user.Role.ToString()
        });
    }

    [HttpPost("register")]
    public async Task<IActionResult> Register(RegisterDto dto)
    {
        if (!Enum.TryParse<UserRole>(dto.Role, ignoreCase: true, out var role) || !Enum.IsDefined(role))
            return BadRequest(new { message = "Invalid role." });

        // Public self-registration is restricted strictly to Partner University accounts.
        if (role != UserRole.MobilityUniversity)
            return StatusCode(StatusCodes.Status403Forbidden, new
            {
                message = "Public registration is only permitted for Partner University accounts."
            });

        var normalizedEmail = dto.Email.Trim().ToLowerInvariant();
        if (await _db.Users.AnyAsync(u => u.Email.ToLower() == normalizedEmail))
            return BadRequest(new { message = "This email address is already registered." });

        var user = new User
        {
            Id = Guid.NewGuid(),
            FullName = dto.FullName.Trim(),
            Email = normalizedEmail,
            PasswordHash = BCrypt.Net.BCrypt.HashPassword(dto.Password),
            Role = UserRole.MobilityUniversity
        };

        _db.Users.Add(user);
        await _db.SaveChangesAsync();

        var token = _tokenService.GenerateToken(user);

        return Ok(new AuthResponseDto
        {
            Token = token,
            UserId = user.Id,
            FullName = user.FullName,
            Email = user.Email,
            Role = user.Role.ToString()
        });
    }

    [HttpPost("login")]
    public async Task<IActionResult> Login(LoginDto dto)
    {
        var normalizedEmail = dto.Email.Trim().ToLowerInvariant();
        var user = await _db.Users.FirstOrDefaultAsync(u => u.Email.ToLower() == normalizedEmail);

        if (user == null || !BCrypt.Net.BCrypt.Verify(dto.Password, user.PasswordHash))
            return Unauthorized("Invalid email or password.");

        var token = _tokenService.GenerateToken(user);

        return Ok(new AuthResponseDto
        {
            Token = token,
            UserId = user.Id,
            FullName = user.FullName,
            Email = user.Email,
            Role = user.Role.ToString()
        });
    }

    // GET /api/auth/tutorial — whether the guided tour has already been shown to this user
    [HttpGet("tutorial")]
    [Authorize]
    public async Task<IActionResult> GetTutorialStatus()
    {
        var user = await _db.Users.FindAsync(CurrentUserId);
        return user == null ? NotFound() : Ok(new { seen = user.TutorialSeenAt != null });
    }

    // POST /api/auth/tutorial/seen — record the first time the tour is shown
    [HttpPost("tutorial/seen")]
    [Authorize]
    public async Task<IActionResult> MarkTutorialSeen()
    {
        var user = await _db.Users.FindAsync(CurrentUserId);
        if (user == null)
            return NotFound();

        if (user.TutorialSeenAt == null)
        {
            user.TutorialSeenAt = DateTime.UtcNow;
            await _db.SaveChangesAsync();
        }

        return NoContent();
    }

    private Guid CurrentUserId => Guid.Parse(User.FindFirstValue(ClaimTypes.NameIdentifier)!);
}
