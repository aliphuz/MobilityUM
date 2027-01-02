using Application.DTOs;
using Application.Services;
using Azure;
using Infrastructure.Services;
using Xunit;

namespace Backend.Tests.Unit;

public class DocumentVerifierTests
{
    private static readonly string[] Undertaking =
    {
        "UNIVERSITI MALAYA", "UMGlobe", "LETTER OF UNDERTAKING",
        "I hereby undertake to purchase travel insurance and a flight ticket for the student mobility programme.",
        "Matric No: 22004123", "Faculty: FSKTM", "Signature:"
    };
    private static readonly string[] Ticket =
    {
        "Malaysia Airlines", "Electronic Ticket Receipt", "Booking reference: ABC123",
        "Flight MH 88", "Departure KUL Terminal 1", "Arrival NRT", "Baggage 30kg", "Travel insurance: not purchased"
    };
    private static readonly string[] Insurance =
    {
        "Etiqa", "Certificate of Insurance", "Travel Insurance", "Policy number 123", "Insured person: Aliff",
        "Flight delay benefit", "Lost baggage", "Medical expenses RM 300,000"
    };
    private static readonly string[] MobilityForm =
    {
        "UMGlobe", "STUDENT MOBILITY REGISTRATION FORM", "Matric No", "Faculty", "Passport No", "Host University",
        "Attachments: Letter of Undertaking, flight ticket, travel insurance"
    };
    private static readonly string[] Unrelated = { "Assignment 3", "Data Structures", "Explain how a hash table works." };

    private static string[] Sample(string name) => name switch
    {
        nameof(Undertaking) => Undertaking,
        nameof(Ticket) => Ticket,
        nameof(Insurance) => Insurance,
        nameof(MobilityForm) => MobilityForm,
        _ => Unrelated
    };

    public static TheoryData<DocumentCategory, string, bool> Combinations()
    {
        var matches = new Dictionary<DocumentCategory, string>
        {
            [DocumentCategory.LetterOfUndertaking] = nameof(Undertaking),
            [DocumentCategory.FlightTicket] = nameof(Ticket),
            [DocumentCategory.TravelInsurance] = nameof(Insurance),
            [DocumentCategory.UmGlobeForm] = nameof(MobilityForm)
        };
        var data = new TheoryData<DocumentCategory, string, bool>();
        foreach (var (category, expected) in matches)
            foreach (var sample in matches.Values.Append(nameof(Unrelated)))
                data.Add(category, sample, sample == expected);
        return data;
    }

    [Theory]
    [MemberData(nameof(Combinations))]
    public void Verify_AcceptsOnlyTheMatchingDocument(DocumentCategory category, string sample, bool accepted)
    {
        var result = DocumentVerifier.Verify(category, Sample(sample));

        Assert.Equal(accepted ? DocumentCheckStatus.Accepted : DocumentCheckStatus.Mismatch, result.Status);
    }

    [Fact]
    public void Verify_NamesTheDocumentThatWasUploadedInstead()
    {
        var result = DocumentVerifier.Verify(DocumentCategory.TravelInsurance, Ticket);

        Assert.Equal("This file appears to be a flight ticket, not a travel insurance document. Please upload the correct document.", result.Message);
    }

    [Theory]
    [InlineData("")]
    [InlineData("  --- ")]
    public void Verify_WithoutText_IsUnreadable(string line) =>
        Assert.Equal(DocumentCheckStatus.Unreadable, DocumentVerifier.Verify(DocumentCategory.FlightTicket, new[] { line }).Status);

    [Fact]
    public void Verify_RejectsBusTicket() =>
        Assert.False(DocumentVerifier.Verify(DocumentCategory.FlightTicket,
            new[] { "Bus E-Ticket", "Departure TBS Terminal", "Arrival Penang", "Passenger: Aliff" }).IsAccepted);

    [Fact]
    public void VerifyTranscript_AcceptsResultsAndRejectsOthers()
    {
        Assert.True(DocumentVerifier.VerifyTranscript("Examination Result for Semester 1 GPA: 3.45 CGPA: 3.45").IsAccepted);
        Assert.False(DocumentVerifier.VerifyTranscript("Curriculum vitae. CGPA 3.45").IsAccepted);
    }

    [Fact]
    public void VerifyVisa_AcceptsVisaAndRejectsPassport()
    {
        Assert.True(DocumentVerifier.VerifyVisa(new[] { "V<JPNALIFF<<MUHAMMAD<<<<<<<<<<<<<<<<" }).IsAccepted);
        Assert.True(DocumentVerifier.VerifyVisa(new[] { "JAPAN VISA" }).IsAccepted);
        Assert.False(DocumentVerifier.VerifyVisa(new[] { "PASSPORT MALAYSIA", "P<MYSALIFF<<<<<<<<<" }).IsAccepted);
    }

    [Theory]
    [InlineData("idDocument.passport", "A12345678", "PASPORT MALAYSIA", true)]
    [InlineData(null, null, "P<IDNSARI<<DEWI<<<<<<<<<<<<<<<", true)]
    [InlineData("idDocument.nationalIdentityCard", "040401-10-1234", "MYKAD KAD PENGENALAN", false)]
    [InlineData("idDocument.driverLicense", "1234567", "Passport No. A12345678", false)]
    [InlineData("idDocument.passport", null, "PASSPORT", false)]
    [InlineData(null, null, "V<JPNALIFF<<MUHAMMAD<<<<<<", false)]
    [InlineData(null, null, "My passport is expired, please help", false)]
    public void IsPassportDocument_RecognisesOnlyPassports(string? type, string? number, string line, bool expected) =>
        Assert.Equal(expected, OcrService.IsPassportDocument(type, number, new[] { line }));

    [Fact]
    public void ParsePassportLines_WithoutCountry_DoesNotAssumeMalaysia() =>
        Assert.Null(OcrService.ParsePassportLines(new[] { "text" }, docNumber: "A1234567").Nationality);

    [Theory]
    [InlineData(400, OcrFailure.Unreadable)]
    [InlineData(429, OcrFailure.ServiceUnavailable)]
    [InlineData(500, OcrFailure.ServiceUnavailable)]
    public void ClassifyFailure_SeparatesBadFilesFromOutages(int status, OcrFailure expected) =>
        Assert.Equal(expected, DocumentVerifier.ClassifyFailure(new RequestFailedException(status, "x")));
}
