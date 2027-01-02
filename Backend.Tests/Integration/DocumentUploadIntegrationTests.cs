using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text;
using Application.DTOs;
using Application.Interfaces;
using Domain.Entities;
using Domain.Enums;
using Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Moq;
using Xunit;

namespace Backend.Tests.Integration;

/// <summary>Each test owns its factory so OCR behaviour and upload counts do not leak between tests.</summary>
public class DocumentUploadIntegrationTests : IDisposable
{
    private static readonly byte[] Pdf = Encoding.ASCII.GetBytes("%PDF-1.4 content");
    private readonly CustomWebApplicationFactory _factory = new();
    private readonly HttpClient _client;
    private readonly Guid _studentId = Guid.NewGuid();

    public DocumentUploadIntegrationTests()
    {
        _client = _factory.CreateClient();
        _client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer",
            CustomWebApplicationFactory.GenerateJwtToken(_studentId, "student@siswa.um.edu.my", "Student"));
    }

    public void Dispose() => _factory.Dispose();

    private async Task<(Guid applicationId, Guid programId)> SeedAsync(
        ApplicationStatus status = ApplicationStatus.Approved, Action<StudentProfile>? profile = null, int deadlineDays = 30)
    {
        using var scope = _factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        db.Users.Add(new User { Id = _studentId, FullName = "Aliff", Email = "student@siswa.um.edu.my", Role = UserRole.Student });
        var studentProfile = new StudentProfile { Id = Guid.NewGuid(), StudentId = _studentId };
        profile?.Invoke(studentProfile);
        db.StudentProfiles.Add(studentProfile);
        var program = new MobilityProgram
        {
            Id = Guid.NewGuid(), Name = "Japan", DestinationCountry = "Japan", HostUniversity = "Tokyo",
            DurationType = ProgramDurationType.ShortTerm, Quota = 5, IsActive = true,
            ApplicationDeadline = DateTime.UtcNow.AddDays(deadlineDays)
        };
        var application = new MobilityApplication { Id = Guid.NewGuid(), StudentId = _studentId, ProgramId = Guid.NewGuid(), Status = status };
        var otherProgram = new MobilityProgram { Id = application.ProgramId, Name = "Korea", ApplicationDeadline = DateTime.UtcNow };
        db.AddRange(program, otherProgram, application);
        await db.SaveChangesAsync();
        return (application.Id, program.Id);
    }

    private async Task<T> QueryAsync<T>(Func<AppDbContext, Task<T>> query)
    {
        using var scope = _factory.Services.CreateScope();
        return await query(scope.ServiceProvider.GetRequiredService<AppDbContext>());
    }

    private Task<HttpResponseMessage> UploadAsync(string url, byte[] bytes, string name = "document.pdf", string type = "application/pdf")
    {
        var content = new ByteArrayContent(bytes);
        content.Headers.ContentType = new MediaTypeHeaderValue(type);
        return _client.PostAsync(url, new MultipartFormDataContent { { content, "file", name } });
    }

    private void OcrReads(params string[] lines) => _factory.MockOcrService
        .Setup(o => o.ExtractLayoutLinesAsync(It.IsAny<Stream>(), It.IsAny<string?>())).ReturnsAsync(lines);

    private void VerifyStored(Times times) => _factory.MockBlobService.Verify(
        b => b.UploadAsync(It.IsAny<Stream>(), It.IsAny<string>(), It.IsAny<string>(), It.IsAny<string>()), times);

    [Fact]
    public async Task Checklist_MatchingDocument_IsStored()
    {
        var (id, _) = await SeedAsync();
        OcrReads("Letter of Undertaking", "I hereby undertake");

        var response = await UploadAsync($"/api/applications/{id}/checklist/upload?documentType=SignedLOU", Pdf);

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.NotNull((await QueryAsync(db => db.StudentChecklists.SingleAsync())).SignedLouBlobUrl);
    }

    [Theory]
    [InlineData("SignedLOU")]
    [InlineData("OutboundFlight")]
    [InlineData("ReturnFlight")]
    [InlineData("Insurance")]
    [InlineData("UmGlobeForm")]
    public async Task Checklist_WrongDocument_IsRejectedAndNotStored(string documentType)
    {
        var (id, _) = await SeedAsync();
        OcrReads("Assignment 3", "Data Structures");

        var response = await UploadAsync($"/api/applications/{id}/checklist/upload?documentType={documentType}", Pdf);

        Assert.Equal(HttpStatusCode.UnprocessableEntity, response.StatusCode);
        Assert.Contains("DOCUMENT_MISMATCH", await response.Content.ReadAsStringAsync());
        VerifyStored(Times.Never());
    }

    [Fact]
    public async Task Checklist_WhenOcrIsDown_Returns503AndStoresNothing()
    {
        var (id, _) = await SeedAsync();
        _factory.MockOcrService.Setup(o => o.ExtractLayoutLinesAsync(It.IsAny<Stream>(), It.IsAny<string?>()))
            .ThrowsAsync(new HttpRequestException("secret endpoint"));

        var response = await UploadAsync($"/api/applications/{id}/checklist/upload?documentType=Insurance", Pdf);

        Assert.Equal(HttpStatusCode.ServiceUnavailable, response.StatusCode);
        Assert.DoesNotContain("secret", await response.Content.ReadAsStringAsync());
        VerifyStored(Times.Never());
    }

    [Fact]
    public async Task Checklist_WhenApplicationIsNotApproved_IsRejected()
    {
        var (id, _) = await SeedAsync(ApplicationStatus.Pending_TDHEP);
        var response = await UploadAsync($"/api/applications/{id}/checklist/upload?documentType=Insurance", Pdf);
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Theory]
    [InlineData("passport")]
    [InlineData("visa")]
    [InlineData("transcript")]
    [InlineData("photo")]
    public async Task Profile_DisguisedEmptyOrMissingFile_IsRejected(string endpoint)
    {
        await SeedAsync();
        var html = Encoding.ASCII.GetBytes("<html><script>alert(1)</script></html>");

        foreach (var response in new[]
        {
            await UploadAsync($"/api/profile/{endpoint}", html, "file.png", "image/png"),
            await UploadAsync($"/api/profile/{endpoint}", html, "file.exe", "image/png"),
            await UploadAsync($"/api/profile/{endpoint}", Array.Empty<byte>(), "file.png", "image/png"),
            await UploadAsync($"/api/profile/{endpoint}", new byte[10 * 1024 * 1024 + 1], "file.png", "image/png"),
            await _client.PostAsync($"/api/profile/{endpoint}", new MultipartFormDataContent { { new StringContent("x"), "other" } })
        })
        {
            Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
            Assert.Contains("INVALID_FILE", await response.Content.ReadAsStringAsync());
        }

        VerifyStored(Times.Never());
    }

    [Fact]
    public async Task Passport_WhenFileIsNotAPassport_KeepsTheExistingOne()
    {
        await SeedAsync(profile: p => { p.PassportUploaded = true; p.PassportNumber = "A11111111"; p.PassportOcrConfirmed = true; });
        _factory.MockOcrService.Setup(o => o.ExtractPassportDataAsync(It.IsAny<Stream>(), It.IsAny<string>()))
            .ReturnsAsync(new OcrResult { IsSuccess = true, FirstName = "SOMEONE", IsPassport = false });

        var response = await UploadAsync("/api/profile/passport", Pdf);

        Assert.Equal(HttpStatusCode.UnprocessableEntity, response.StatusCode);
        var profile = await QueryAsync(db => db.StudentProfiles.SingleAsync());
        Assert.Equal("A11111111", profile.PassportNumber);
        Assert.True(profile.PassportOcrConfirmed);
        VerifyStored(Times.Never());
    }

    [Fact]
    public async Task Passport_ValidUpload_ThenConfirm_SavesAllFields()
    {
        await SeedAsync();
        _factory.MockOcrService.Setup(o => o.ExtractPassportDataAsync(It.IsAny<Stream>(), It.IsAny<string>()))
            .ReturnsAsync(new OcrResult { IsSuccess = true, IsPassport = true, DocumentNumber = "A62768049", RawJson = "{}" });

        var upload = await UploadAsync("/api/profile/passport", Pdf);
        Assert.Equal(HttpStatusCode.OK, upload.StatusCode);

        var blank = await _client.PutAsJsonAsync("/api/profile/passport", new { passportNumber = "A62768049" });
        Assert.Equal(HttpStatusCode.BadRequest, blank.StatusCode);
        var body = await blank.Content.ReadAsStringAsync();
        foreach (var field in new[] { "firstName", "lastName", "passportNationality", "dateOfBirth", "passportExpiry", "sex" })
            Assert.Contains(field, body);

        var saved = await _client.PutAsJsonAsync("/api/profile/passport", new
        {
            firstName = "Muhammad Aliff", lastName = "Bin Kamal", passportNumber = "a62768049", passportNationality = "MYS",
            dateOfBirth = "2004-04-01", passportExpiry = DateTime.UtcNow.AddYears(3).ToString("yyyy-MM-dd"), sex = "M"
        });
        Assert.Equal(HttpStatusCode.OK, saved.StatusCode);
        var profile = await QueryAsync(db => db.StudentProfiles.SingleAsync());
        Assert.True(profile.PassportOcrConfirmed);
        Assert.Equal("A62768049", profile.PassportNumber);
        Assert.Contains("Muhammad Aliff", profile.PassportOcrJson);
        Assert.Equal(DateTime.UtcNow.AddYears(3).Date, profile.PassportExpiry);
    }

    [Fact]
    public async Task Apply_RequiresConfirmedPassport_AndOnlyOnce()
    {
        var (_, programId) = await SeedAsync(profile: p => p.PassportUploaded = true);
        var unconfirmed = await _client.PostAsJsonAsync("/api/applications", new { programId });
        Assert.Equal(HttpStatusCode.BadRequest, unconfirmed.StatusCode);
        Assert.Contains("passport details", await unconfirmed.Content.ReadAsStringAsync());

        await QueryAsync(async db =>
        {
            var p = await db.StudentProfiles.SingleAsync();
            (p.PassportOcrConfirmed, p.PassportNumber, p.PassportNationality, p.PassportExpiry) =
                (true, "A62768049", "MYS", DateTime.UtcNow.AddYears(3));
            return await db.SaveChangesAsync();
        });
        Assert.Equal(HttpStatusCode.OK, (await _client.PostAsJsonAsync("/api/applications", new { programId })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await _client.PostAsJsonAsync("/api/applications", new { programId })).StatusCode);
    }

    [Fact]
    public async Task Apply_AfterDeadline_IsRejected()
    {
        var (_, programId) = await SeedAsync(deadlineDays: -2);
        var response = await _client.PostAsJsonAsync("/api/applications", new { programId });
        Assert.Contains("closed", await response.Content.ReadAsStringAsync());
    }

    [Fact]
    public async Task Tutorial_IsReportedAsSeenAfterFirstShow()
    {
        await SeedAsync();
        Assert.Contains("false", await _client.GetStringAsync("/api/auth/tutorial"));
        Assert.Equal(HttpStatusCode.NoContent, (await _client.PostAsync("/api/auth/tutorial/seen", null)).StatusCode);
        Assert.Contains("true", await _client.GetStringAsync("/api/auth/tutorial"));
    }

    [Fact]
    public async Task ApplicationDocuments_OfAnotherStudent_AreNotReturned()
    {
        var (id, _) = await SeedAsync();
        await QueryAsync(async db =>
        {
            db.ApplicationDocuments.Add(new ApplicationDocument { Id = Guid.NewGuid(), ApplicationId = id, DocumentType = "Visa", BlobUrl = "https://x.test/a/b.pdf" });
            return await db.SaveChangesAsync();
        });
        using var request = new HttpRequestMessage(HttpMethod.Get, $"/api/applications/{id}/documents");
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer",
            CustomWebApplicationFactory.GenerateJwtToken(Guid.NewGuid(), "other@siswa.um.edu.my", "Student"));
        Assert.Equal("[]", await (await _client.SendAsync(request)).Content.ReadAsStringAsync());
    }
}
