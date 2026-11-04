using System.Collections.Generic;

namespace Application.DTOs;

public class TranscriptOcrResultDto
{
    public bool IsSuccess { get; set; }
    public string ErrorMessage { get; set; } = string.Empty;
    public string? StudentName { get; set; }
    public string? MatricNumber { get; set; }
    public string? Year { get; set; }
    public string? AcademicSession { get; set; }
    public string? Semester { get; set; }
    public decimal? GPA { get; set; }
    public List<TranscriptSemesterDto> Semesters { get; set; } = new();
    public decimal? CGPA { get; set; }
}
