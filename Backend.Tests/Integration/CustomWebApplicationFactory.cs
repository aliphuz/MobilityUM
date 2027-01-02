using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;
using Application.Interfaces;
using Infrastructure.Persistence;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.IdentityModel.Tokens;
using Moq;

namespace Backend.Tests.Integration;

public class CustomWebApplicationFactory : WebApplicationFactory<Program>
{
    public const string TestJwtKey = "YourSuperSecretKeyThatIsAtLeast32CharactersLong!";
    public const string TestIssuer = "MobilitySystem";
    public const string TestAudience = "MobilitySystemUsers";
    public const string TestGoogleClientId = "test-google-client-id.apps.googleusercontent.com";

    public Mock<IBlobService> MockBlobService { get; } = new();
    public Mock<IOcrService> MockOcrService { get; } = new();
    public Mock<INotificationService> MockNotificationService { get; } = new();
    public Mock<IGoogleTokenValidator> MockGoogleTokenValidator { get; } = new();

    private readonly string _databaseName = Guid.NewGuid().ToString();

    public CustomWebApplicationFactory()
    {
        MockBlobService.Setup(b => b.UploadAsync(
            It.IsAny<Stream>(),
            It.IsAny<string>(),
            It.IsAny<string>(),
            It.IsAny<string>()))
            .ReturnsAsync("https://myfypstorage.blob.core.windows.net/mobility-documents/test.pdf");

        MockBlobService.Setup(b => b.GetPresignedUrlAsync(
            It.IsAny<string?>(),
            It.IsAny<int>()))
            .ReturnsAsync((string? url, int mins) => url == null ? null : $"{url}?sas=token");

        MockBlobService.Setup(b => b.DeleteAsync(It.IsAny<string>()))
            .Returns(Task.CompletedTask);

        MockNotificationService.Setup(n => n.SendAsync(
            It.IsAny<string>(),
            It.IsAny<string>(),
            It.IsAny<string>()))
            .Returns(Task.CompletedTask);
    }

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.ConfigureAppConfiguration((context, config) =>
        {
            var inMemoryConfig = new Dictionary<string, string?>
            {
                ["Jwt:Key"] = TestJwtKey,
                ["Jwt:Issuer"] = TestIssuer,
                ["Jwt:Audience"] = TestAudience,
                ["Jwt:ExpiryHours"] = "8",
                ["Google:ClientId"] = TestGoogleClientId
            };
            config.AddInMemoryCollection(inMemoryConfig);
        });

        builder.ConfigureServices(services =>
        {
            // Remove existing AppDbContext registration
            var dbContextDescriptor = services.SingleOrDefault(
                d => d.ServiceType == typeof(DbContextOptions<AppDbContext>));
            if (dbContextDescriptor != null)
            {
                services.Remove(dbContextDescriptor);
            }

            // Register AppDbContext with InMemory database
            services.AddDbContext<AppDbContext>(options =>
            {
                options.UseInMemoryDatabase(_databaseName);
            });

            // Replace IBlobService, IOcrService, and INotificationService with Mocks
            var blobDescriptor = services.SingleOrDefault(d => d.ServiceType == typeof(IBlobService));
            if (blobDescriptor != null) services.Remove(blobDescriptor);
            services.AddScoped(_ => MockBlobService.Object);

            var ocrDescriptor = services.SingleOrDefault(d => d.ServiceType == typeof(IOcrService));
            if (ocrDescriptor != null) services.Remove(ocrDescriptor);
            services.AddScoped(_ => MockOcrService.Object);

            var notificationDescriptor = services.SingleOrDefault(d => d.ServiceType == typeof(INotificationService));
            if (notificationDescriptor != null) services.Remove(notificationDescriptor);
            services.AddScoped(_ => MockNotificationService.Object);

            var googleDescriptor = services.SingleOrDefault(d => d.ServiceType == typeof(IGoogleTokenValidator));
            if (googleDescriptor != null) services.Remove(googleDescriptor);
            services.AddScoped(_ => MockGoogleTokenValidator.Object);
        });
    }

    public static string GenerateJwtToken(Guid userId, string email, string role, string fullName = "Test User")
    {
        var tokenHandler = new JwtSecurityTokenHandler();
        var key = Encoding.UTF8.GetBytes(TestJwtKey);

        var tokenDescriptor = new SecurityTokenDescriptor
        {
            Subject = new ClaimsIdentity(new[]
            {
                new Claim(ClaimTypes.NameIdentifier, userId.ToString()),
                new Claim(ClaimTypes.Email, email),
                new Claim(ClaimTypes.Role, role),
                new Claim(ClaimTypes.Name, fullName)
            }),
            Expires = DateTime.UtcNow.AddHours(2),
            Issuer = TestIssuer,
            Audience = TestAudience,
            SigningCredentials = new SigningCredentials(
                new SymmetricSecurityKey(key),
                SecurityAlgorithms.HmacSha256Signature)
        };

        var token = tokenHandler.CreateToken(tokenDescriptor);
        return tokenHandler.WriteToken(token);
    }
}
