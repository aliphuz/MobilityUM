using Domain.Enums;

namespace Domain.Entities;

public class User
{
    public Guid Id { get; set; }
    public string FullName { get; set; } = string.Empty;
    public string Email { get; set; } = string.Empty;
    public string PasswordHash { get; set; } = string.Empty;
    public UserRole Role { get; set; }
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    /// <summary>When the guided tour was first shown. Null means it has not been shown yet.</summary>
    public DateTime? TutorialSeenAt { get; set; }

    public ICollection<MobilityApplication> Applications { get; set; } = new List<MobilityApplication>();
    public StudentProfile? Profile { get; set; }
}