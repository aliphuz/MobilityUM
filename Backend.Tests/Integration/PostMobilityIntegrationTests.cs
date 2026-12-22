using System.Net;
using System.Net.Http.Headers;
using System.Text;
using Domain.Entities;
using Domain.Enums;
using Infrastructure.Persistence;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace Backend.Tests.Integration;

public class PostMobilityIntegrationTests : IClassFixture<CustomWebApplicationFactory>
{
    private readonly CustomWebApplicationFactory _factory;
    private readonly HttpClient _client;

    public PostMobilityIntegrationTests(CustomWebApplicationFactory factory)
    {
        _factory = factory;
        _client = factory.CreateClient();
    }

    private static MultipartFormDataContent CreateFileUploadContent(string fileName, string contentType, string text = "%PDF-1.4 dummy content")
    {
        var content = new MultipartFormDataContent();
        var bytes = Encoding.UTF8.GetBytes(text);
        var byteContent = new ByteArrayContent(bytes);
        byteContent.Headers.ContentType = new MediaTypeHeaderValue(contentType);
        content.Add(byteContent, "file", fileName);
        return content;
    }

    private async Task<(Guid studentId, Guid programId)> SeedCohortStudentAsync(StudentProgramRole role)
    {
        using var scope = _factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();

        var student = new User
        {
            Id = Guid.NewGuid(),
            FullName = $"{role} Student",
            Email = $"cohort-{role.ToString().ToLower()}-{Guid.NewGuid():N}@siswa.um.edu.my",
            PasswordHash = "hash",
            Role = UserRole.Student
        };
        db.Users.Add(student);

        var program = new MobilityProgram
        {
            Id = Guid.NewGuid(),
            Name = "AUN Summer Mobility 2026",
            DestinationCountry = "Thailand",
            HostUniversity = "Chulalongkorn University",
            DurationType = ProgramDurationType.ShortTerm,
            Quota = 15,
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

        var checklist = new StudentChecklist
        {
            Id = Guid.NewGuid(),
            ApplicationId = application.Id,
            AssignedRole = role,
            IsCompleted = true,
            UpdatedAt = DateTime.UtcNow
        };
        db.StudentChecklists.Add(checklist);

        await db.SaveChangesAsync();
        return (student.Id, program.Id);
    }

    [Fact]
    public async Task UploadGroupReport_WhenCohortLeader_WithPdf_Succeeds()
    {
        // Arrange - Leader with valid PDF
        var (studentId, programId) = await SeedCohortStudentAsync(StudentProgramRole.Leader);
        var token = CustomWebApplicationFactory.GenerateJwtToken(studentId, "leader@um.edu.my", "Student");

        using var request = new HttpRequestMessage(
            HttpMethod.Post,
            $"/api/post-mobility/programs/{programId}/report");
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        request.Content = CreateFileUploadContent("Final_Group_Report.pdf", "application/pdf");

        // Act
        var response = await _client.SendAsync(request);

        // Assert
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }

    [Fact]
    public async Task UploadGroupReport_WhenRegularMember_ReturnsForbidden()
    {
        // Arrange - Regular cohort member with valid PDF
        var (studentId, programId) = await SeedCohortStudentAsync(StudentProgramRole.Member);
        var token = CustomWebApplicationFactory.GenerateJwtToken(studentId, "member@um.edu.my", "Student");

        using var request = new HttpRequestMessage(
            HttpMethod.Post,
            $"/api/post-mobility/programs/{programId}/report");
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        request.Content = CreateFileUploadContent("Member_Report.pdf", "application/pdf");

        // Act
        var response = await _client.SendAsync(request);

        // Assert
        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
        var content = await response.Content.ReadAsStringAsync();
        Assert.Contains("Only the Cohort Leader can upload the report", content, StringComparison.OrdinalIgnoreCase);
    }

    [Fact]
    public async Task UploadGroupReport_WhenCohortLeader_WithNonPdfFile_ReturnsBadRequest()
    {
        // Arrange - Leader with non-PDF text file
        var (studentId, programId) = await SeedCohortStudentAsync(StudentProgramRole.Leader);
        var token = CustomWebApplicationFactory.GenerateJwtToken(studentId, "leader@um.edu.my", "Student");

        using var request = new HttpRequestMessage(
            HttpMethod.Post,
            $"/api/post-mobility/programs/{programId}/report");
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        request.Content = CreateFileUploadContent("Report.docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "Sample Word Content");

        // Act
        var response = await _client.SendAsync(request);

        // Assert
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var content = await response.Content.ReadAsStringAsync();
        Assert.Contains("PDF", content, StringComparison.OrdinalIgnoreCase);
    }
}
