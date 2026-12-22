using Infrastructure.Services;
using Xunit;

namespace Backend.Tests.Unit;

public class OcrServiceTests
{
    [Fact]
    public void SplitMalaysianName_WithBin_SplitsCorrectly()
    {
        // Arrange
        const string fullName = "MUHAMMAD ALIFF HUZAIMAN BIN KAMAL AZWAN";

        // Act
        var (firstName, lastName) = OcrService.SplitMalaysianName(fullName);

        // Assert
        Assert.Equal("MUHAMMAD ALIFF HUZAIMAN", firstName);
        Assert.Equal("BIN KAMAL AZWAN", lastName);
    }

    [Fact]
    public void SplitMalaysianName_WithBinti_SplitsCorrectly()
    {
        // Arrange
        const string fullName = "SITI NURHALIZA BINTI TARUDIN";

        // Act
        var (firstName, lastName) = OcrService.SplitMalaysianName(fullName);

        // Assert
        Assert.Equal("SITI NURHALIZA", firstName);
        Assert.Equal("BINTI TARUDIN", lastName);
    }

    [Fact]
    public void SplitMalaysianName_WithoutBinOrBinti_SplitsFirstAndLastName()
    {
        // Arrange
        const string fullName = "TAN WEI JIE";

        // Act
        var (firstName, lastName) = OcrService.SplitMalaysianName(fullName);

        // Assert
        Assert.Equal("TAN WEI", firstName);
        Assert.Equal("JIE", lastName);
    }

    [Fact]
    public void ParsePassportLines_WithMalaysianMrz_ExtractsPassportData()
    {
        // Arrange
        var lines = new[]
        {
            "P<MYSMUHAMMAD<ALIFF<HUZAIMAN<BIN<KAMAL<AZWAN<<<<<<<<<<<<<",
            "A627680492MYS0404018M2904014<<<<<<<<<<<<<<02"
        };

        // Act
        var result = OcrService.ParsePassportLines(lines);

        // Assert
        Assert.True(result.IsSuccess);
        Assert.Equal("A62768049", result.DocumentNumber);
        Assert.Equal("MUHAMMAD ALIFF HUZAIMAN", result.FirstName);
        Assert.Equal("BIN KAMAL AZWAN", result.LastName);
        Assert.Equal("2004-04-01", result.DateOfBirth);
        Assert.Equal("2029-04-01", result.ExpiryDate);
        Assert.Equal("M", result.Sex);
        Assert.Equal("MYS", result.Nationality);
    }

    [Theory]
    [InlineData("L-M", "M")]
    [InlineData("M", "M")]
    [InlineData("MALE", "M")]
    [InlineData("L", "M")]
    [InlineData("P-F", "F")]
    [InlineData("F", "F")]
    [InlineData("FEMALE", "F")]
    [InlineData("P", "F")]
    public void NormalizePassportSex_ValidInputs_NormalizesToStandardCode(string input, string expected)
    {
        // Act
        var normalized = OcrService.NormalizePassportSex(input);

        // Assert
        Assert.Equal(expected, normalized);
    }

    [Fact]
    public void ParsePassportDateValue_MalaysianPassportFormats_ParsesIsoDate()
    {
        // Act & Assert
        Assert.Equal("2004-04-01", OcrService.ParsePassportDateValue("01 APR 2004"));
        Assert.Equal("2004-04-01", OcrService.ParsePassportDateValue("2004-04-01"));
        Assert.Equal("2004-04-01", OcrService.ParsePassportDateValue("040401"));
    }

    [Fact]
    public void ParseTranscriptText_MultiSemesterResults_ExtractsLatestAcademicSession()
    {
        // Arrange - transcript containing older semesters and the latest semester
        const string rawTranscriptText = @"
UNIVERSITI MALAYA
OFFICIAL ACADEMIC TRANSCRIPT
Name: MUHAMMAD ALIFF HUZAIMAN BIN KAMAL AZWAN
Matric No: 22004123/1

Examination Result for Semester 1, Session 2023/2024
WIA1001 Information Systems A 4.00
WIA1002 Data Structures B+ 3.30
GPA: 3.45 CGPA: 3.45

Examination Result for Semester 2, Session 2024/2025
WIA2001 Database Systems A 4.00
WIA2002 Software Engineering A- 3.70
GPA: 3.85 CGPA: 3.20

Examination Result for Semester 1, Session 2025/2026
WIX3001 Final Year Project 1 A 4.00
WIA3002 Advanced Web Tech A 4.00
GPA: 4.00 CGPA: 3.37
";

        // Act
        var result = OcrService.ParseTranscriptText(rawTranscriptText);

        // Assert
        Assert.True(result.IsSuccess);
        Assert.Equal("2025/2026", result.AcademicSession);
        Assert.Equal("1", result.Semester);
        Assert.Equal(4.00m, result.GPA);
        Assert.Equal(3.37m, result.CGPA);
    }
}
