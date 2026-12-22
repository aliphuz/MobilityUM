using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using Application.DTOs;
using Domain.Entities;
using Domain.Enums;
using Infrastructure.Persistence;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace Backend.Tests.Integration;

public class DailyCheckInIntegrationTests : IClassFixture<CustomWebApplicationFactory>
{
    private readonly CustomWebApplicationFactory _factory;
    private readonly HttpClient _client;

    public DailyCheckInIntegrationTests(CustomWebApplicationFactory factory)
    {
        _factory = factory;
        _client = factory.CreateClient();
    }

    private async Task<(Guid studentId, Guid applicationId)> SeedStudentApplicationAsync(string emailPrefix = "student")
    {
        using var scope = _factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();

        var student = new User
        {
            Id = Guid.NewGuid(),
            FullName = $"{emailPrefix} Name",
            Email = $"{emailPrefix}-{Guid.NewGuid():N}@siswa.um.edu.my",
            PasswordHash = "hash",
            Role = UserRole.Student
        };
        db.Users.Add(student);

        var program = new MobilityProgram
        {
            Id = Guid.NewGuid(),
            Name = "Japan Exchange Program",
            DestinationCountry = "Japan",
            HostUniversity = "Kyoto University",
            DurationType = ProgramDurationType.ShortTerm,
            Quota = 20,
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

        await db.SaveChangesAsync();
        return (student.Id, application.Id);
    }

    [Fact]
    public async Task CreateCheckIn_SavesCoordinates_AndReturnsInDescendingOrder()
    {
        // Arrange
        var (studentId, applicationId) = await SeedStudentApplicationAsync("checkin-owner");
        var token = CustomWebApplicationFactory.GenerateJwtToken(studentId, "owner@um.edu.my", "Student");

        // First check-in
        var checkin1 = new CreateCheckInDto
        {
            CurrentLocation = "Tokyo International Airport",
            Latitude = 35.5494,
            Longitude = 139.7798,
            StatusNote = "Landed at Haneda"
        };

        using var request1 = new HttpRequestMessage(
            HttpMethod.Post,
            $"/api/tracking/applications/{applicationId}/checkin");
        request1.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        request1.Content = JsonContent.Create(checkin1);

        var response1 = await _client.SendAsync(request1);
        Assert.Equal(HttpStatusCode.OK, response1.StatusCode);

        // Wait a brief delay to ensure distinct timestamp
        await Task.Delay(50);

        // Second check-in
        var checkin2 = new CreateCheckInDto
        {
            CurrentLocation = "University of Tokyo Dormitory",
            Latitude = 35.7128,
            Longitude = 139.7620,
            StatusNote = "Checked in to dorm room"
        };

        using var request2 = new HttpRequestMessage(
            HttpMethod.Post,
            $"/api/tracking/applications/{applicationId}/checkin");
        request2.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        request2.Content = JsonContent.Create(checkin2);

        var response2 = await _client.SendAsync(request2);
        Assert.Equal(HttpStatusCode.OK, response2.StatusCode);

        // Act - Fetch check-ins
        using var getRequest = new HttpRequestMessage(
            HttpMethod.Get,
            $"/api/tracking/applications/{applicationId}/checkins");
        getRequest.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);

        var getResponse = await _client.SendAsync(getRequest);

        // Assert
        Assert.Equal(HttpStatusCode.OK, getResponse.StatusCode);
        var checkIns = await getResponse.Content.ReadFromJsonAsync<List<DailyCheckInDto>>();
        Assert.NotNull(checkIns);
        Assert.True(checkIns.Count >= 2);

        // Verify descending order
        Assert.Equal("University of Tokyo Dormitory", checkIns[0].CurrentLocation);
        Assert.Equal(35.7128, checkIns[0].Latitude);
        Assert.Equal(139.7620, checkIns[0].Longitude);

        Assert.Equal("Tokyo International Airport", checkIns[1].CurrentLocation);
        Assert.Equal(35.5494, checkIns[1].Latitude);
        Assert.Equal(139.7798, checkIns[1].Longitude);

        Assert.True(checkIns[0].Timestamp >= checkIns[1].Timestamp);
    }

    [Fact]
    public async Task CreateCheckIn_UnauthorizedStudent_CannotCheckInForAnotherStudent()
    {
        // Arrange
        var (_, appAId) = await SeedStudentApplicationAsync("studentA");
        var (studentBId, _) = await SeedStudentApplicationAsync("studentB");

        var tokenB = CustomWebApplicationFactory.GenerateJwtToken(studentBId, "studentB@um.edu.my", "Student");

        var checkinDto = new CreateCheckInDto
        {
            CurrentLocation = "Kuala Lumpur, Malaysia",
            Latitude = 3.1209,
            Longitude = 101.6538,
            StatusNote = "Unauthorized attempt"
        };

        using var request = new HttpRequestMessage(
            HttpMethod.Post,
            $"/api/tracking/applications/{appAId}/checkin");
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", tokenB);
        request.Content = JsonContent.Create(checkinDto);

        // Act
        var response = await _client.SendAsync(request);

        // Assert - Controller enforces ownership: returns 404 Not Found (or 403 Forbidden)
        Assert.True(
            response.StatusCode == HttpStatusCode.NotFound || response.StatusCode == HttpStatusCode.Forbidden,
            $"Expected 404 or 403 for unauthorized checkin, but received: {response.StatusCode}");
    }
}
