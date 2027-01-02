using System.ComponentModel.DataAnnotations;

namespace Application.DTOs;

public class GoogleLoginDto
{
    [Required]
    public string Credential { get; set; } = string.Empty;
}
