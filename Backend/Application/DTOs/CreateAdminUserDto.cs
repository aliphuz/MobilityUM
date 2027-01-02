using System.ComponentModel.DataAnnotations;

namespace Application.DTOs;

public class CreateAdminUserDto
{
    [Required]
    [StringLength(200, MinimumLength = 1)]
    public string FullName { get; set; } = string.Empty;

    [Required]
    [EmailAddress]
    [StringLength(256)]
    public string Email { get; set; } = string.Empty;

    [Required]
    [MinLength(8)]
    public string Password { get; set; } = string.Empty;

    [Required]
    public string Role { get; set; } = string.Empty; // "AcademicAdvisor", "TdhepAdmin", "MobilityUniversity"
}
