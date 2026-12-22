using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text;
using Application.DTOs;
using Domain.Entities;
using Domain.Enums;
using Infrastructure.Persistence;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace Backend.Tests.Integration;

public class HonorariumIntegrationTests : IClassFixture<CustomWebApplicationFactory>
{
    private readonly CustomWebApplicationFactory _factory;
    private readonly HttpClient _client;

    public HonorariumIntegrationTests(CustomWebApplicationFactory factory)
    {
        _factory = factory;
        _client = factory.CreateClient();
    }

    private static MultipartFormDataContent CreatePdfUploadContent(string fileName = "honorarium.pdf")
    {
        var content = new MultipartFormDataContent();
        var fileBytes = Encoding.UTF8.GetBytes("%PDF-1.4 sample content for honorarium claim");
        var byteContent = new ByteArrayContent(fileBytes);
        byteContent.Headers.ContentType = new MediaTypeHeaderValue("application/pdf");
        content.Add(byteContent, "file", fileName);
        return content;
    }

    private async Task<(Guid studentId, Guid programId, Guid applicationId, Guid? claimId)> SeedApplicationAsync(
        HonorariumClaimStatus? claimStatus = null)
    {
        using var scope = _factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();

        var student = new User
        {
            Id = Guid.NewGuid(),
            FullName = "Honorarium Student",
            Email = $"student-{Guid.NewGuid():N}@siswa.um.edu.my",
            PasswordHash = "hash",
            Role = UserRole.Student
        };
        db.Users.Add(student);

        var program = new MobilityProgram
        {
            Id = Guid.NewGuid(),
            Name = "Global Mobility Program 2026",
            DestinationCountry = "Japan",
            HostUniversity = "Tokyo University",
            DurationType = ProgramDurationType.ShortTerm,
            Quota = 30,
            ApplicationDeadline = DateTime.UtcNow.AddMonths(1)
        };
        db.MobilityPrograms.Add(program);

        var application = new MobilityApplication
        {
            Id = Guid.NewGuid(),
            StudentId = student.Id,
            ProgramId = program.Id,
            Status = ApplicationStatus.Approved,
            SubmittedAt = DateTime.UtcNow
        };
        db.MobilityApplications.Add(application);

        Guid? claimId = null;
        if (claimStatus.HasValue)
        {
            var claim = new HonorariumClaim
            {
                Id = Guid.NewGuid(),
                ApplicationId = application.Id,
                Status = claimStatus.Value,
                ConsolidatedPdfBlobUrl = "https://fakeblob.test/claim.pdf",
                SubmittedAt = DateTime.UtcNow
            };
            db.HonorariumClaims.Add(claim);
            claimId = claim.Id;
        }

        await db.SaveChangesAsync();
        return (student.Id, program.Id, application.Id, claimId);
    }

    [Fact]
    public async Task UploadHonorariumClaim_WhenStatusIsNotSubmitted_Succeeds()
    {
        // Arrange
        var (studentId, _, applicationId, _) = await SeedApplicationAsync(HonorariumClaimStatus.NotSubmitted);
        var token = CustomWebApplicationFactory.GenerateJwtToken(studentId, "student@um.edu.my", "Student");

        using var request = new HttpRequestMessage(
            HttpMethod.Post,
            $"/api/applications/{applicationId}/honorarium/upload");
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        request.Content = CreatePdfUploadContent();

        // Act
        var response = await _client.SendAsync(request);

        // Assert
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }

    [Fact]
    public async Task UploadHonorariumClaim_WhenStatusIsRejected_Succeeds()
    {
        // Arrange
        var (studentId, _, applicationId, _) = await SeedApplicationAsync(HonorariumClaimStatus.Rejected);
        var token = CustomWebApplicationFactory.GenerateJwtToken(studentId, "student@um.edu.my", "Student");

        using var request = new HttpRequestMessage(
            HttpMethod.Post,
            $"/api/applications/{applicationId}/honorarium/upload");
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        request.Content = CreatePdfUploadContent();

        // Act
        var response = await _client.SendAsync(request);

        // Assert
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }

    [Fact]
    public async Task UploadHonorariumClaim_WhenStatusIsPendingBendahariApproval_ReturnsBadRequest()
    {
        // Arrange
        var (studentId, _, applicationId, _) = await SeedApplicationAsync(HonorariumClaimStatus.PendingBendahariApproval);
        var token = CustomWebApplicationFactory.GenerateJwtToken(studentId, "student@um.edu.my", "Student");

        using var request = new HttpRequestMessage(
            HttpMethod.Post,
            $"/api/applications/{applicationId}/honorarium/upload");
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        request.Content = CreatePdfUploadContent();

        // Act
        var response = await _client.SendAsync(request);

        // Assert
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task UploadHonorariumClaim_WhenStatusIsSucceeded_ReturnsBadRequest()
    {
        // Arrange
        var (studentId, _, applicationId, _) = await SeedApplicationAsync(HonorariumClaimStatus.Succeeded);
        var token = CustomWebApplicationFactory.GenerateJwtToken(studentId, "student@um.edu.my", "Student");

        using var request = new HttpRequestMessage(
            HttpMethod.Post,
            $"/api/applications/{applicationId}/honorarium/upload");
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        request.Content = CreatePdfUploadContent();

        // Act
        var response = await _client.SendAsync(request);

        // Assert
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task ReviewHonorariumClaim_TransitionToRejectedWithoutRemark_ReturnsBadRequest()
    {
        // Arrange
        var (_, _, _, claimId) = await SeedApplicationAsync(HonorariumClaimStatus.Submitted);
        var adminId = Guid.NewGuid();
        var adminToken = CustomWebApplicationFactory.GenerateJwtToken(adminId, "tdhep@um.edu.my", "TdhepAdmin");

        using var request = new HttpRequestMessage(
            HttpMethod.Post,
            $"/api/honorarium/{claimId}/review");
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", adminToken);
        request.Content = JsonContent.Create(new
        {
            status = "Rejected",
            reviewRemark = ""
        });

        // Act
        var response = await _client.SendAsync(request);

        // Assert
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var error = await response.Content.ReadAsStringAsync();
        Assert.Contains("review remark is required", error, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public async Task ReviewHonorariumClaim_TransitionToRejectedWithRemark_Succeeds()
    {
        // Arrange
        var (_, _, _, claimId) = await SeedApplicationAsync(HonorariumClaimStatus.Submitted);
        var adminId = Guid.NewGuid();
        var adminToken = CustomWebApplicationFactory.GenerateJwtToken(adminId, "tdhep@um.edu.my", "TdhepAdmin");

        using var request = new HttpRequestMessage(
            HttpMethod.Post,
            $"/api/honorarium/{claimId}/review");
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", adminToken);
        request.Content = JsonContent.Create(new
        {
            status = "Rejected",
            reviewRemark = "Missing boarding pass page. Please re-upload with complete documents."
        });

        // Act
        var response = await _client.SendAsync(request);

        // Assert
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        // Verify status in DB
        using var scope = _factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var claim = await db.HonorariumClaims.FindAsync(claimId);
        Assert.NotNull(claim);
        Assert.Equal(HonorariumClaimStatus.Rejected, claim.Status);
        Assert.Equal("Missing boarding pass page. Please re-upload with complete documents.", claim.ReviewRemark);
    }

    [Fact]
    public async Task GetChecklistMatrix_WhenClaimStatusIsApproved_ReturnsClaimStatus()
    {
        var (_, programId, _, _) = await SeedApplicationAsync(HonorariumClaimStatus.Approved);
        var adminId = Guid.NewGuid();
        var token = CustomWebApplicationFactory.GenerateJwtToken(adminId, "tdhep@um.edu.my", "TdhepAdmin");

        using var request = new HttpRequestMessage(
            HttpMethod.Get,
            $"/api/programs/{programId}/checklist-matrix");
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);

        var response = await _client.SendAsync(request);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var matrix = await response.Content.ReadFromJsonAsync<List<CohortChecklistMatrixItemDto>>();
        Assert.NotNull(matrix);
        Assert.Single(matrix);
        Assert.Equal("Approved", matrix[0].HonorariumStatus);
    }
}
