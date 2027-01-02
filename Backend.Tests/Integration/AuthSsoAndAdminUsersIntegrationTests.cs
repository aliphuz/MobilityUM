using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Application.DTOs;
using Domain.Entities;
using Domain.Enums;
using Google.Apis.Auth;
using Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Moq;

namespace Backend.Tests.Integration;

public class AuthSsoAndAdminUsersIntegrationTests : IClassFixture<CustomWebApplicationFactory>
{
    private readonly CustomWebApplicationFactory _factory;
    private readonly HttpClient _client;

    public AuthSsoAndAdminUsersIntegrationTests(CustomWebApplicationFactory factory)
    {
        _factory = factory;
        _client = factory.CreateClient();
    }

    [Fact]
    public async Task GoogleLogin_InvalidToken_Returns401()
    {
        _factory.MockGoogleTokenValidator
            .Setup(v => v.ValidateAsync("bad-token", CustomWebApplicationFactory.TestGoogleClientId))
            .ThrowsAsync(new InvalidJwtException("Invalid signature"));

        var response = await _client.PostAsJsonAsync("/api/auth/google", new { credential = "bad-token" });

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task GoogleLogin_UnverifiedEmail_Returns401()
    {
        _factory.MockGoogleTokenValidator
            .Setup(v => v.ValidateAsync("unverified-token", CustomWebApplicationFactory.TestGoogleClientId))
            .ReturnsAsync(new GoogleJsonWebSignature.Payload
            {
                Email = "student@siswa.um.edu.my",
                EmailVerified = false,
                HostedDomain = "siswa.um.edu.my",
                Name = "Unverified Student"
            });

        var response = await _client.PostAsJsonAsync("/api/auth/google", new { credential = "unverified-token" });

        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Theory]
    [InlineData("user@gmail.com", null)]
    [InlineData("user@um.edu.my", "um.edu.my")]
    [InlineData("student@siswa.um.edu.my", null)]
    [InlineData("student@siswa.um.edu.my", "other.edu.my")]
    [InlineData("student@evil-siswa.um.edu.my", "siswa.um.edu.my")]
    public async Task GoogleLogin_DisallowedDomainOrHostedDomain_Returns403WithCode(string email, string? hostedDomain)
    {
        var token = $"token-{Guid.NewGuid()}";
        _factory.MockGoogleTokenValidator
            .Setup(v => v.ValidateAsync(token, CustomWebApplicationFactory.TestGoogleClientId))
            .ReturnsAsync(new GoogleJsonWebSignature.Payload
            {
                Email = email,
                EmailVerified = true,
                HostedDomain = hostedDomain,
                Name = "Test User"
            });

        var response = await _client.PostAsJsonAsync("/api/auth/google", new { credential = token });

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
        var json = await response.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("DOMAIN_NOT_ALLOWED", json.GetProperty("code").GetString());
    }

    [Fact]
    public async Task GoogleLogin_NewSiswaStudent_CreatesStudentAndPendingProfile()
    {
        var email = $"NEW.{Guid.NewGuid():N}@SISWA.UM.EDU.MY";
        var normalized = email.ToLowerInvariant();
        var token = $"valid-new-{Guid.NewGuid()}";

        _factory.MockGoogleTokenValidator
            .Setup(v => v.ValidateAsync(token, CustomWebApplicationFactory.TestGoogleClientId))
            .ReturnsAsync(new GoogleJsonWebSignature.Payload
            {
                Email = email,
                EmailVerified = true,
                HostedDomain = "siswa.um.edu.my",
                Name = "Aina Sofea"
            });

        var response = await _client.PostAsJsonAsync("/api/auth/google", new { credential = token });

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var auth = await response.Content.ReadFromJsonAsync<AuthResponseDto>();
        Assert.NotNull(auth);
        Assert.False(string.IsNullOrWhiteSpace(auth.Token));
        Assert.Equal(normalized, auth.Email);
        Assert.Equal("Student", auth.Role);
        Assert.Equal("Aina Sofea", auth.FullName);

        using var scope = _factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var user = await db.Users.Include(u => u.Profile).FirstOrDefaultAsync(u => u.Email == normalized);
        Assert.NotNull(user);
        Assert.Equal(UserRole.Student, user.Role);
        Assert.NotEmpty(user.PasswordHash);
        Assert.StartsWith("$2", user.PasswordHash);
        Assert.NotNull(user.Profile);
        Assert.Equal(AdvisorStatus.Pending, user.Profile.AdvisorStatus);
    }

    [Fact]
    public async Task GoogleLogin_ExistingUser_DoesNotOverwriteRole()
    {
        var email = $"existing.{Guid.NewGuid():N}@siswa.um.edu.my";
        using (var scope = _factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            db.Users.Add(new User
            {
                Id = Guid.NewGuid(),
                FullName = "Existing Advisor",
                Email = email,
                PasswordHash = BCrypt.Net.BCrypt.HashPassword("StrongPassword123!"),
                Role = UserRole.AcademicAdvisor
            });
            await db.SaveChangesAsync();
        }

        var token = $"valid-existing-{Guid.NewGuid()}";
        _factory.MockGoogleTokenValidator
            .Setup(v => v.ValidateAsync(token, CustomWebApplicationFactory.TestGoogleClientId))
            .ReturnsAsync(new GoogleJsonWebSignature.Payload
            {
                Email = email,
                EmailVerified = true,
                HostedDomain = "siswa.um.edu.my",
                Name = "Different Google Name"
            });

        var response = await _client.PostAsJsonAsync("/api/auth/google", new { credential = token });

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var auth = await response.Content.ReadFromJsonAsync<AuthResponseDto>();
        Assert.NotNull(auth);
        Assert.Equal("AcademicAdvisor", auth.Role);
        Assert.False(string.IsNullOrWhiteSpace(auth.Token));
    }

    [Theory]
    [InlineData("Student")]
    [InlineData("AcademicAdvisor")]
    [InlineData("TdhepAdmin")]
    public async Task Register_DisallowedRoles_Returns403(string role)
    {
        var response = await _client.PostAsJsonAsync("/api/auth/register", new RegisterDto
        {
            FullName = "Attempt User",
            Email = $"attempt.{Guid.NewGuid():N}@example.com",
            Password = "Password123!",
            Role = role
        });

        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
    }

    [Fact]
    public async Task Register_PartnerUniversity_Succeeds()
    {
        var email = $"Partner.{Guid.NewGuid():N}@univ.edu";
        var response = await _client.PostAsJsonAsync("/api/auth/register", new RegisterDto
        {
            FullName = "Tokyo Partner",
            Email = email,
            Password = "Password123!",
            Role = "MobilityUniversity"
        });

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var auth = await response.Content.ReadFromJsonAsync<AuthResponseDto>();
        Assert.NotNull(auth);
        Assert.Equal("MobilityUniversity", auth.Role);
        Assert.Equal(email.ToLowerInvariant(), auth.Email);
    }

    [Fact]
    public async Task AdminCreateUser_RequiresTdhepAdminAndRejectsStudent()
    {
        var unauthResponse = await _client.PostAsJsonAsync("/api/admin/users", new CreateAdminUserDto
        {
            FullName = "New Staff",
            Email = $"staff.{Guid.NewGuid():N}@um.edu.my",
            Password = "Password123!",
            Role = "AcademicAdvisor"
        });
        Assert.Equal(HttpStatusCode.Unauthorized, unauthResponse.StatusCode);

        var advisorClient = _factory.CreateClient();
        advisorClient.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue(
            "Bearer",
            CustomWebApplicationFactory.GenerateJwtToken(Guid.NewGuid(), "adv@um.edu.my", "AcademicAdvisor"));
        var forbiddenResponse = await advisorClient.PostAsJsonAsync("/api/admin/users", new CreateAdminUserDto
        {
            FullName = "New Staff",
            Email = $"staff2.{Guid.NewGuid():N}@um.edu.my",
            Password = "Password123!",
            Role = "TdhepAdmin"
        });
        Assert.Equal(HttpStatusCode.Forbidden, forbiddenResponse.StatusCode);

        var adminClient = _factory.CreateClient();
        adminClient.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue(
            "Bearer",
            CustomWebApplicationFactory.GenerateJwtToken(Guid.NewGuid(), "admin@um.edu.my", "TdhepAdmin"));

        var badRoleResponse = await adminClient.PostAsJsonAsync("/api/admin/users", new CreateAdminUserDto
        {
            FullName = "Student Attempt",
            Email = $"stud.{Guid.NewGuid():N}@siswa.um.edu.my",
            Password = "Password123!",
            Role = "Student"
        });
        Assert.Equal(HttpStatusCode.BadRequest, badRoleResponse.StatusCode);

        var createdEmail = $"Created.{Guid.NewGuid():N}@um.edu.my";
        var createResponse = await adminClient.PostAsJsonAsync("/api/admin/users", new CreateAdminUserDto
        {
            FullName = "Dr. Aminah",
            Email = createdEmail,
            Password = "Password123!",
            Role = "AcademicAdvisor"
        });
        Assert.Equal(HttpStatusCode.Created, createResponse.StatusCode);

        var duplicateResponse = await adminClient.PostAsJsonAsync("/api/admin/users", new CreateAdminUserDto
        {
            FullName = "Dr. Aminah Dup",
            Email = createdEmail.ToLowerInvariant(),
            Password = "Password123!",
            Role = "TdhepAdmin"
        });
        Assert.Equal(HttpStatusCode.Conflict, duplicateResponse.StatusCode);
    }
}
